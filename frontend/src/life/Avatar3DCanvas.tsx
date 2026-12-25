import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { CharacterAppearance, RpgCharacterClass } from '../database/types.ts'
import type { PhysiqueMorphParams } from '../database/physiqueEngine.ts'
import {
  getEvolutionForm,
  isEvolutionFormUnlocked,
  resolveEffectiveEvolutionForm,
  type EvolutionFormMeta,
} from '../database/evolutionTree.ts'
import {
  RPG_CHARACTER_CLASSES,
  type RpgGearProgressionSummary,
} from '../database/rpgLoadoutEngine.ts'

// Module-level caches so switching screens or previewing forms never re-fetches GLB/FBX assets
const gltfCache = new Map<string, Promise<GLTF>>()
const fbxClipCache = new Map<string, Promise<THREE.AnimationClip | null>>()
let cachedAuraRadialTex: THREE.CanvasTexture | null = null

function getAuraCoronaTexture(): THREE.CanvasTexture | null {
  if (cachedAuraRadialTex) return cachedAuraRadialTex
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const grad = ctx.createRadialGradient(128, 136, 10, 128, 136, 122)
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)')
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.52)')
  grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.16)')
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)
  const tex = new THREE.CanvasTexture(canvas)
  cachedAuraRadialTex = tex
  return tex
}

function loadCachedGltf(url: string): Promise<GLTF> {
  const existing = gltfCache.get(url)
  if (existing) return existing
  const loader = new GLTFLoader()
  const p = new Promise<GLTF>((resolve, reject) => {
    loader.load(url, resolve, undefined, reject)
  })
  p.catch(() => gltfCache.delete(url))
  gltfCache.set(url, p)
  return p
}

function loadCachedFbxClip(url: string): Promise<THREE.AnimationClip | null> {
  const existing = fbxClipCache.get(url)
  if (existing) return existing
  const loader = new FBXLoader()
  const p = new Promise<THREE.AnimationClip | null>(resolve => {
    loader.load(
      url,
      group => {
        const clip = group.animations?.[0] ?? null
        resolve(clip)
      },
      undefined,
      () => resolve(null)
    )
  })
  fbxClipCache.set(url, p)
  return p
}

function canUseWebGL(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  try {
    const probe = document.createElement('canvas')
    const gl = probe.getContext('webgl2') || probe.getContext('webgl')
    return Boolean(gl)
  } catch {
    return false
  }
}

function canonicalBoneKey(raw: string): string {
  return raw
    .replace(/^.*\|/, '')
    .replace(/^mixamorig:?/i, '')
    .replace(/[:_.\-\s]/g, '')
    .toLowerCase()
}

function retargetFbxClipToModel(clip: THREE.AnimationClip, modelRoot: THREE.Object3D, newName: string): THREE.AnimationClip | null {
  const boneNameByKey = new Map<string, string>()
  modelRoot.traverse(obj => {
    if (obj.name) {
      boneNameByKey.set(canonicalBoneKey(obj.name), obj.name)
    }
  })

  const tracks: THREE.KeyframeTrack[] = []
  for (const tr of clip.tracks) {
    const dotIdx = tr.name.lastIndexOf('.')
    if (dotIdx <= 0) continue
    const rawNode = tr.name.slice(0, dotIdx)
    const prop = tr.name.slice(dotIdx + 1)
    if (prop !== 'quaternion') continue
    const key = canonicalBoneKey(rawNode)
    if (key === 'hips') continue
    const mapped = boneNameByKey.get(key)
    if (!mapped) continue
    const cloned = tr.clone()
    cloned.name = `${mapped}.${prop}`
    tracks.push(cloned)
  }

  if (tracks.length < 8) return null
  return new THREE.AnimationClip(newName, clip.duration, tracks)
}

function buildRunicSwordProp(
  runeSwordGltf: GLTF,
  variant: 'greatsword' | 'arcane_blade' | 'monarch_fang' | 'phantom_wing' | 'celestial_blade',
  desiredMeters: number,
  unitPerMeter: number,
  accentHex: string,
  weaponMaterialsOut: THREE.MeshStandardMaterial[],
  gripRatio = 0.76
): THREE.Group {
  const meshCluster = new THREE.Group()
  runeSwordGltf.scene.traverse(obj => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    const cloned = new THREE.Mesh(mesh.geometry)
    cloned.name = mesh.name
    cloned.castShadow = variant !== 'phantom_wing'
    const n = (mesh.name || '').toLowerCase()

    if (variant === 'phantom_wing') {
      cloned.material = new THREE.MeshStandardMaterial({
        color: n.includes('hilt') ? 0x1e1b4b : 0xe9d5ff,
        emissive: new THREE.Color(accentHex),
        emissiveIntensity: n.includes('gem') ? 2.1 : 1.05,
        roughness: 0.14,
        metalness: 0.9,
        transparent: true,
        opacity: 0.92,
      })
    } else if (variant === 'monarch_fang') {
      if (n.includes('gem')) {
        cloned.material = new THREE.MeshStandardMaterial({
          color: 0xf3e8ff,
          emissive: new THREE.Color(accentHex),
          emissiveIntensity: 1.9,
          roughness: 0.12,
          metalness: 0.3,
        })
      } else if (n.includes('hilt')) {
        cloned.material = new THREE.MeshStandardMaterial({
          color: 0x161224,
          roughness: 0.24,
          metalness: 0.9,
        })
      } else {
        const bladeMat = new THREE.MeshStandardMaterial({
          color: 0x4c1d95,
          emissive: new THREE.Color(accentHex),
          emissiveIntensity: 0.45,
          roughness: 0.14,
          metalness: 0.95,
        })
        weaponMaterialsOut.push(bladeMat)
        cloned.material = bladeMat
      }
    } else if (variant === 'arcane_blade' || variant === 'celestial_blade') {
      const isCelestial = variant === 'celestial_blade'
      if (n.includes('gem')) {
        cloned.material = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: new THREE.Color(accentHex),
          emissiveIntensity: 2.0,
          roughness: 0.1,
          metalness: 0.3,
        })
      } else if (n.includes('hilt')) {
        cloned.material = new THREE.MeshStandardMaterial({
          color: isCelestial ? 0xf59e0b : 0x94a3b8,
          roughness: 0.2,
          metalness: 0.94,
        })
      } else {
        const bladeMat = new THREE.MeshStandardMaterial({
          color: isCelestial ? 0xfef3c7 : 0xe0f2fe,
          emissive: new THREE.Color(accentHex),
          emissiveIntensity: 0.55,
          roughness: 0.12,
          metalness: 0.96,
        })
        weaponMaterialsOut.push(bladeMat)
        cloned.material = bladeMat
      }
    } else {
      if (n.includes('gem')) {
        cloned.material = new THREE.MeshStandardMaterial({
          color: 0xffedd5,
          emissive: new THREE.Color(accentHex),
          emissiveIntensity: 1.5,
          roughness: 0.12,
          metalness: 0.25,
        })
      } else if (n.includes('hilt')) {
        cloned.material = new THREE.MeshStandardMaterial({
          color: 0xdfc496,
          roughness: 0.22,
          metalness: 0.92,
        })
      } else {
        const bladeMat = new THREE.MeshStandardMaterial({
          color: 0xf1f5f9,
          roughness: 0.14,
          metalness: 0.96,
        })
        weaponMaterialsOut.push(bladeMat)
        cloned.material = bladeMat
      }
    }
    meshCluster.add(cloned)
  })

  meshCluster.updateMatrixWorld(true)
  const sb = new THREE.Box3().setFromObject(meshCluster)
  const swordLen = Math.max(0.2, sb.max.y - sb.min.y)
  const gripY = sb.min.y + swordLen * gripRatio
  meshCluster.position.set(-(sb.min.x + sb.max.x) * 0.5, -gripY, -(sb.min.z + sb.max.z) * 0.5)

  const pivot = new THREE.Group()
  pivot.add(meshCluster)
  const s = (desiredMeters / swordLen) * unitPerMeter
  pivot.scale.setScalar(s)
  return pivot
}

function buildVoidScytheProp(
  desiredMeters: number,
  unitPerMeter: number,
  accentHex: string,
  weaponMaterialsOut: THREE.MeshStandardMaterial[]
): THREE.Group {
  const group = new THREE.Group()
  const shaftMat = new THREE.MeshStandardMaterial({
    color: 0x181326,
    metalness: 0.88,
    roughness: 0.24,
  })
  const shaftLen = desiredMeters * unitPerMeter
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014 * unitPerMeter, 0.017 * unitPerMeter, shaftLen, 12),
    shaftMat
  )
  shaft.position.y = -shaftLen * 0.18
  group.add(shaft)

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xf5d0fe,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.95,
    metalness: 0.94,
    roughness: 0.12,
  })
  weaponMaterialsOut.push(bladeMat)

  // Sweeping crescent reaper arc at top of scythe shaft
  const crescent = new THREE.Mesh(
    new THREE.TorusGeometry(0.34 * unitPerMeter, 0.022 * unitPerMeter, 10, 28, Math.PI * 0.78),
    bladeMat
  )
  crescent.position.set(0.14 * unitPerMeter, -shaftLen * 0.62, 0)
  crescent.rotation.z = Math.PI * 0.68
  crescent.scale.set(1.25, 0.72, 0.35)
  group.add(crescent)

  const coreGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.042 * unitPerMeter, 0),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 2.2,
      roughness: 0.1,
    })
  )
  coreGem.position.set(0, -shaftLen * 0.64, 0)
  group.add(coreGem)

  return group
}

interface ActiveModelController {
  formMeta: EvolutionFormMeta
  wrapper: THREE.Group
  modelRoot: THREE.Object3D
  coreBodyMeshes: THREE.Mesh[]
  mixer: THREE.AnimationMixer
  clips: Map<string, THREE.AnimationClip>
  currentAction: THREE.AnimationAction | null
  namedNodes: Map<string, THREE.Object3D>
  weaponMaterials: THREE.MeshStandardMaterial[]
  armorMaterials: THREE.MeshStandardMaterial[]
  mainhandProp: THREE.Group | null
  offhandProp: THREE.Group | null
  headCrownProp: THREE.Group | null
  astralWingsProp: THREE.Group | null
  centerBones: {
    hips: THREE.Object3D | null
    leftFoot: THREE.Object3D | null
    rightFoot: THREE.Object3D | null
    leftToe: THREE.Object3D | null
    rightToe: THREE.Object3D | null
  }
  upperBodyBones: {
    chest: THREE.Object3D | null
    leftShoulder: THREE.Object3D | null
    rightShoulder: THREE.Object3D | null
  }
}

export function Avatar3DCanvas({
  appearance,
  morph,
  level,
  rankTier,
  gear,
  height = 340,
  compact = false,
  celebrateTrigger = 0,
  previewFormId,
  hideClassPills = false,
  onSelectClass,
  onOpenFullscreen,
}: {
  appearance: CharacterAppearance
  morph: PhysiqueMorphParams
  level: number
  rankTier: string
  gear?: RpgGearProgressionSummary
  height?: number
  compact?: boolean
  celebrateTrigger?: number
  previewFormId?: RpgCharacterClass | null
  hideClassPills?: boolean
  onSelectClass?: (cls: RpgCharacterClass) => void
  onOpenFullscreen?: () => void
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const sceneRefs = useRef<{
    characterStage: THREE.Group
    relicGroup: THREE.Group
    outerSigil: THREE.Mesh
    innerSigil: THREE.Mesh
    ascendantSigil: THREE.Mesh
    auraCoronaOuter: THREE.Mesh
    auraCoronaInner: THREE.Mesh
    auraCoronaMatOuter: THREE.MeshBasicMaterial
    auraCoronaMatInner: THREE.MeshBasicMaterial
    rimLight: THREE.PointLight
    underGlow: THREE.PointLight
    trimRingMat: THREE.MeshStandardMaterial
    auraMat: THREE.MeshBasicMaterial
    particles: THREE.Points
    particlesGeo: THREE.BufferGeometry
    particlesMat: THREE.PointsMaterial
  } | null>(null)
  const controllerRef = useRef<ActiveModelController | null>(null)

  const rotYRef = useRef<number>(0)
  const userDraggedRef = useRef<boolean>(false)
  const autoSpinRef = useRef<boolean>(false)
  const draggingRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 })
  const cameraTraumaRef = useRef<number>(0)
  const morphRef = useRef<PhysiqueMorphParams>(morph)
  morphRef.current = morph

  const [webglReady, setWebglReady] = useState<boolean>(() => canUseWebGL())
  const [loadingModel, setLoadingModel] = useState<boolean>(true)
  const [modelMissing, setModelMissing] = useState(false)
  const [previewMax, setPreviewMax] = useState<boolean>(false)
  const [internalLockedPreview, setInternalLockedPreview] = useState<RpgCharacterClass | null>(null)
  const [activeAnimLabel, setActiveAnimLabel] = useState<string>('Idle')

  const earnedFormId: RpgCharacterClass = resolveEffectiveEvolutionForm(
    appearance.rpgClass ?? gear?.rpgClass ?? 'initiate',
    level
  )

  useEffect(() => {
    if (internalLockedPreview && isEvolutionFormUnlocked(internalLockedPreview, level)) {
      setInternalLockedPreview(null)
    }
  }, [level, internalLockedPreview])

  const activeFormId: RpgCharacterClass = previewFormId ?? internalLockedPreview ?? earnedFormId
  const formMeta = getEvolutionForm(activeFormId)
  const isLockedPreview = !isEvolutionFormUnlocked(activeFormId, level)

  // Effective gear & visual aura state
  const forcePreviewGear = previewMax || isLockedPreview || formMeta.stage >= 2
  const effWeaponTier =
    formMeta.visual3D.weaponMode === 'unarmed' && !previewMax
      ? 0
      : forcePreviewGear
        ? Math.max(2, gear?.weaponTier ?? 2)
        : (gear?.weaponTier ?? 0)
  const effShieldTier =
    formMeta.visual3D.shieldMode === 'none'
      ? 0
      : forcePreviewGear
        ? Math.max(1, gear?.shieldTier ?? 1)
        : (gear?.shieldTier ?? 0)
  const effArmorTier = previewMax ? 4 : Math.max(1, Math.min(4, Math.ceil(formMeta.stage / 4)))
  const effHelmUnlocked = formMeta.visual3D.headgearMode !== 'human_bare'
  const effRelicCount = previewMax
    ? 3
    : formMeta.stage === 1
      ? 0
      : formMeta.stage >= 13
        ? 3
        : formMeta.stage >= 7
          ? Math.max(2, gear?.relicCount ?? 0)
          : (gear?.relicCount ?? 0)

  const showWeapon = appearance.showWeapon !== false
  const showShield = appearance.showShield !== false
  const showHelmet = appearance.showHelmet !== false
  const showCloak = appearance.showCloak !== false

  const activeAccentHex = formMeta.visual3D.accentHex || '#a855f7'

  const runtimeRef = useRef({
    formMeta,
    effWeaponTier,
    effShieldTier,
    showWeapon,
    showShield,
    auraIntensity: formMeta.visual3D.auraIntensity,
    particleCount: formMeta.visual3D.particleCount,
  })
  runtimeRef.current = {
    formMeta,
    effWeaponTier,
    effShieldTier,
    showWeapon,
    showShield,
    auraIntensity: formMeta.visual3D.auraIntensity,
    particleCount: formMeta.visual3D.particleCount,
  }

  const triggerAnimation = (intent: 'idle' | 'attack' | 'guard' | 'cheer') => {
    const ctrl = controllerRef.current
    if (!ctrl || ctrl.clips.size === 0) return

    const pickClip = (candidates: string[]): THREE.AnimationClip | null => {
      for (const name of candidates) {
        const exact = ctrl.clips.get(name)
        if (exact) return exact
      }
      for (const [k, v] of ctrl.clips.entries()) {
        if (candidates.some(c => k.toLowerCase().includes(c.toLowerCase()))) return v
      }
      return null
    }

    const rig = ctrl.formMeta.visual3D.baseRig
    let chosen: THREE.AnimationClip | null = null
    let loopOnce = false

    if (intent === 'attack') {
      chosen = pickClip(
        rig === 'shadow_rogue'
          ? ['Dual_Weapon_Combo', 'Great_Sword_Attack', 'Run']
          : rig === 'crusader'
            ? ['Great_Sword_High_Spin_Attack', 'Great_Sword_Attack', 'Run']
            : ['Great_Sword_Attack', 'Great_Sword_High_Spin_Attack', 'Dual_Weapon_Combo', 'Run']
      )
      loopOnce = true
      cameraTraumaRef.current = 0.3
      setActiveAnimLabel('Strike')
    } else if (intent === 'guard') {
      chosen = pickClip(['Block', 'Blocking', 'Fight_Idle', 'Walk'])
      loopOnce = true
      cameraTraumaRef.current = 0.16
      setActiveAnimLabel('Guard')
    } else if (intent === 'cheer') {
      chosen = pickClip(['Great_Sword_Power_Up', 'Cheer', 'Great_Sword_Attack', 'Run'])
      loopOnce = true
      cameraTraumaRef.current = 0.25
      setActiveAnimLabel('Ascend')
    }

    if (!chosen) {
      const isCalmHuman = ctrl.formMeta.id === 'initiate'
      const hasShield = runtimeRef.current.effShieldTier >= 1 && runtimeRef.current.showShield
      chosen = pickClip(
        isCalmHuman || hasShield
          ? ['Breathing_Idle', 'Idle', 'Great_Sword_Idle']
          : rig === 'shadow_rogue'
            ? ['Fight_Idle', 'Breathing_Idle', 'Idle']
            : ['Great_Sword_Idle', 'Breathing_Idle', 'Idle']
      )
      loopOnce = false
      setActiveAnimLabel('Idle')
    }

    if (!chosen) return

    const nextAction = ctrl.mixer.clipAction(chosen)
    nextAction.reset()
    if (loopOnce) {
      nextAction.setLoop(THREE.LoopOnce, 1)
      nextAction.clampWhenFinished = true
    } else {
      nextAction.setLoop(THREE.LoopRepeat, Infinity)
    }

    if (ctrl.currentAction && ctrl.currentAction !== nextAction) {
      ctrl.currentAction.fadeOut(0.2)
    }
    nextAction.fadeIn(0.2).play()
    ctrl.currentAction = nextAction
  }

  useEffect(() => {
    if (celebrateTrigger > 0) {
      triggerAnimation('attack')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrateTrigger])

  // 1. Initialize Three.js Dark Cosmic Studio, Grounded Pedestal, Volumetric Aura Corona & Render Loop
  useEffect(() => {
    const host = containerRef.current
    if (!host || !canUseWebGL()) {
      setWebglReady(false)
      return
    }

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    } catch {
      setWebglReady(false)
      return
    }

    setWebglReady(true)
    const initW = Math.max(240, host.clientWidth || 340)
    const initH = Math.max(220, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(initW, initH)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.18
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    host.innerHTML = ''
    host.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmremGenerator = new THREE.PMREMGenerator(renderer)
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex
    pmremGenerator.dispose()

    // Optically centered full-body camera framing: pedestal top at y=0, character 0..1.54m, halo at ~1.72m
    const baseCamZ = compact ? 4.24 : 4.08
    const baseCamY = 0.86
    const lookTargetY = 0.80
    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.1, 50)
    camera.position.set(0, baseCamY, baseCamZ)
    camera.lookAt(0, lookTargetY, 0)

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x0f172a, 1.18)
    scene.add(hemi)

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.9)
    keyLight.position.set(2.4, 4.1, 3.6)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    scene.add(keyLight)

    const fillLight = new THREE.DirectionalLight(0xc7d2fe, 0.9)
    fillLight.position.set(-2.6, 1.9, 2.5)
    scene.add(fillLight)

    const rimLight = new THREE.PointLight(activeAccentHex, 2.6, 11)
    rimLight.position.set(0, 2.2, -2.1)
    scene.add(rimLight)

    const underGlow = new THREE.PointLight(activeAccentHex, 0.85, 4.4)
    underGlow.position.set(0, 0.18, 0.65)
    scene.add(underGlow)

    // Pedestal top sits at exact y = 0.00 so grounded boot vertices stand flush with zero gap
    const stageGroup = new THREE.Group()
    stageGroup.position.set(0, 0, 0)
    scene.add(stageGroup)

    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x05070f,
      roughness: 0.56,
      metalness: 0.38,
    })
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.98, 0.08, 56), plinthMat)
    plinth.position.y = -0.04
    plinth.receiveShadow = true
    stageGroup.add(plinth)

    const trimRingMat = new THREE.MeshStandardMaterial({
      color: activeAccentHex,
      emissive: new THREE.Color(activeAccentHex),
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.88,
    })
    const trimRing = new THREE.Mesh(new THREE.TorusGeometry(0.87, 0.015, 14, 72), trimRingMat)
    trimRing.rotation.x = Math.PI / 2
    trimRing.position.y = 0.001
    stageGroup.add(trimRing)

    const auraMat = new THREE.MeshBasicMaterial({
      color: activeAccentHex,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })

    const outerSigil = new THREE.Mesh(new THREE.RingGeometry(0.91, 0.955, 48), auraMat)
    outerSigil.rotation.x = -Math.PI / 2
    outerSigil.position.y = 0.004
    stageGroup.add(outerSigil)

    const innerSigil = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.575, 40), auraMat)
    innerSigil.rotation.x = -Math.PI / 2
    innerSigil.position.y = 0.005
    stageGroup.add(innerSigil)

    const ascendantSigil = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.055, 6), auraMat)
    ascendantSigil.rotation.x = -Math.PI / 2
    ascendantSigil.position.y = 0.003
    stageGroup.add(ascendantSigil)

    // Volumetric Additive Power Aura Corona behind the character
    const coronaTex = getAuraCoronaTexture()
    const auraCoronaMatOuter = new THREE.MeshBasicMaterial({
      map: coronaTex,
      color: activeAccentHex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const auraCoronaOuter = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.55), auraCoronaMatOuter)
    auraCoronaOuter.position.set(0, 0.96, -0.42)
    stageGroup.add(auraCoronaOuter)

    const auraCoronaMatInner = new THREE.MeshBasicMaterial({
      map: coronaTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const auraCoronaInner = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.05), auraCoronaMatInner)
    auraCoronaInner.position.set(0, 0.92, -0.35)
    stageGroup.add(auraCoronaInner)

    // Dynamic Ascending Power Particles Pool (up to 120 motes)
    const maxParticles = 120
    const pPositions = new Float32Array(maxParticles * 3)
    for (let i = 0; i < maxParticles; i++) {
      const ang = (i / maxParticles) * Math.PI * 2 * 2.3
      const rad = 0.3 + (i % 8) * 0.085
      pPositions[i * 3] = Math.cos(ang) * rad
      pPositions[i * 3 + 1] = ((i * 17) % 195) / 100
      pPositions[i * 3 + 2] = Math.sin(ang) * rad
    }
    const pGeo = new THREE.BufferGeometry()
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3))
    const particlesMat = new THREE.PointsMaterial({
      color: activeAccentHex,
      size: 0.038,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const particles = new THREE.Points(pGeo, particlesMat)
    stageGroup.add(particles)

    const characterStage = new THREE.Group()
    stageGroup.add(characterStage)

    const relicGroup = new THREE.Group()
    relicGroup.position.y = 1.18
    stageGroup.add(relicGroup)

    const relicCoreMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: new THREE.Color(activeAccentHex),
      emissiveIntensity: 0.95,
      roughness: 0.15,
      metalness: 0.9,
    })
    for (let i = 0; i < 3; i++) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), relicCoreMat)
      crystal.scale.set(0.72, 1.38, 0.72)
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.006, 8, 24), auraMat)
      const holder = new THREE.Group()
      holder.add(crystal, halo)
      holder.visible = false
      relicGroup.add(holder)
    }

    sceneRefs.current = {
      characterStage,
      relicGroup,
      outerSigil,
      innerSigil,
      ascendantSigil,
      auraCoronaOuter,
      auraCoronaInner,
      auraCoronaMatOuter,
      auraCoronaMatInner,
      rimLight,
      underGlow,
      trimRingMat,
      auraMat,
      particles,
      particlesGeo: pGeo,
      particlesMat,
    }

    const onResize = () => {
      if (!host) return
      const w = Math.max(200, host.clientWidth || 320)
      const h = Math.max(200, height)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null
    ro?.observe(host)
    window.addEventListener('resize', onResize)

    const timer = new THREE.Timer()
    renderer.setAnimationLoop(time => {
      timer.update(time)
      const dt = Math.min(0.05, Math.max(0.001, timer.getDelta()))
      const elapsed = timer.getElapsed()
      const rt = runtimeRef.current

      const ctrl = controllerRef.current
      if (ctrl) {
        ctrl.mixer.update(dt)

        const m = morphRef.current
        if (ctrl.upperBodyBones.chest) {
          const chestS = 0.95 + (m.shoulderWidth - 1) * 0.28 + m.muscleTone * 0.07
          ctrl.upperBodyBones.chest.scale.set(chestS, 1, 0.95 + (m.chestDepth - 1) * 0.24)
        }

        for (const wMat of ctrl.weaponMaterials) {
          if (wMat.userData.enchanted) {
            const baseE = typeof wMat.userData.baseEmissive === 'number' ? wMat.userData.baseEmissive : 0.3
            wMat.emissiveIntensity = baseE + Math.sin(elapsed * 3.4) * 0.12
          }
        }

        if (ctrl.astralWingsProp && ctrl.astralWingsProp.visible) {
          ctrl.astralWingsProp.children.forEach((wing, idx) => {
            const baseY = typeof wing.userData.baseY === 'number' ? wing.userData.baseY : 1.18
            const baseZRot = typeof wing.userData.baseZRot === 'number' ? wing.userData.baseZRot : 0.38
            const sign = idx % 2 === 0 ? -1 : 1
            wing.position.y = baseY + Math.sin(elapsed * 2.4 + idx * 0.9) * 0.04
            wing.rotation.z = baseZRot + sign * Math.sin(elapsed * 1.9 + idx) * 0.04
          })
        }

        if (ctrl.headCrownProp && ctrl.headCrownProp.visible && ctrl.headCrownProp.userData.spinHalo) {
          ctrl.headCrownProp.rotation.y = elapsed * 0.9
        }
      }

      // Keep character heroically centered (yaw 0) unless user drags or enables auto-orbit
      if (!draggingRef.current.active) {
        if (autoSpinRef.current) {
          rotYRef.current += dt * 0.48
        } else if (!userDraggedRef.current) {
          rotYRef.current = Math.sin(elapsed * 0.5) * 0.045
        }
      }
      characterStage.rotation.y = rotYRef.current

      // Pulse Volumetric Power Aura Corona with Rank Intensity
      const intensity = rt.auraIntensity
      if (intensity > 0) {
        const pulse = 1 + Math.sin(elapsed * (1.8 + intensity * 0.45)) * 0.06
        const baseOuterOp = [0, 0.18, 0.34, 0.54, 0.72, 0.9][intensity] ?? 0.3
        const baseInnerOp = [0, 0.05, 0.14, 0.28, 0.42, 0.58][intensity] ?? 0.15
        auraCoronaMatOuter.opacity = baseOuterOp * pulse
        auraCoronaMatInner.opacity = baseInnerOp * pulse
        const sScale = 0.78 + intensity * 0.1
        auraCoronaOuter.scale.set(sScale * pulse, (0.82 + intensity * 0.08) * pulse, 1)
        auraCoronaInner.scale.set(sScale * 0.85, 0.85 + intensity * 0.07, 1)
      } else {
        auraCoronaMatOuter.opacity = 0
        auraCoronaMatInner.opacity = 0
      }

      outerSigil.rotation.z = elapsed * 0.25
      innerSigil.rotation.z = -elapsed * 0.4
      ascendantSigil.rotation.z = elapsed * 0.55

      // Rising Rank Sparks
      pGeo.setDrawRange(0, Math.min(maxParticles, rt.particleCount))
      const posAttr = pGeo.getAttribute('position') as THREE.BufferAttribute
      const speed = 0.14 + intensity * 0.09
      for (let i = 0; i < rt.particleCount; i++) {
        let py = posAttr.getY(i) + dt * speed
        if (py > 1.98) py = 0.02
        posAttr.setY(i, py)
      }
      posAttr.needsUpdate = true

      const visibleRelics = relicGroup.children.filter(c => c.visible)
      visibleRelics.forEach((holder, idx) => {
        const ang = elapsed * 1.2 + (idx * Math.PI * 2) / Math.max(1, visibleRelics.length)
        holder.position.set(Math.cos(ang) * 0.66, Math.sin(elapsed * 2.2 + idx) * 0.06, Math.sin(ang) * 0.66)
        holder.rotation.y = -ang
        const ring = holder.children[1]
        if (ring) ring.rotation.x = elapsed * 1.9
      })

      if (cameraTraumaRef.current > 0) {
        cameraTraumaRef.current = Math.max(0, cameraTraumaRef.current - dt * 1.7)
        const shake = cameraTraumaRef.current * cameraTraumaRef.current
        camera.position.x = Math.sin(elapsed * 36) * 0.05 * shake
        camera.position.y = baseCamY + Math.cos(elapsed * 42) * 0.035 * shake
      } else {
        camera.position.x = 0
        camera.position.y = baseCamY
      }
      camera.lookAt(0, lookTargetY, 0)

      renderer.render(scene, camera)
    })

    return () => {
      renderer.setAnimationLoop(null)
      ro?.disconnect()
      window.removeEventListener('resize', onResize)
      envTex.dispose()
      pGeo.dispose()
      particlesMat.dispose()
      plinthMat.dispose()
      trimRingMat.dispose()
      auraMat.dispose()
      auraCoronaMatOuter.dispose()
      auraCoronaMatInner.dispose()
      relicCoreMat.dispose()
      renderer.dispose()
      sceneRefs.current = null
      controllerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height, compact])

  /**
   * Computes exact posed skinned-mesh vertex bounds so every character's boot soles rest flush
   * at y = 0.00 on the pedestal (zero floating!) and torso/ankles align dead-center at (0, 0).
   */
  const recenterAndGroundCharacter = (ctrl: ActiveModelController, normalizeHeightPass = false) => {
    const activeRefs = sceneRefs.current
    if (!activeRefs) return

    const prevRot = activeRefs.characterStage.rotation.y
    activeRefs.characterStage.rotation.y = 0
    ctrl.wrapper.position.set(0, 0, 0)
    activeRefs.characterStage.updateMatrixWorld(true)

    const vTmp = new THREE.Vector3()
    let minY = Infinity
    let maxY = -Infinity
    let minX = Infinity
    let maxX = -Infinity
    let minZ = Infinity
    let maxZ = -Infinity
    let sampled = 0

    for (const mesh of ctrl.coreBodyMeshes) {
      if (!mesh.visible) continue
      const pos = mesh.geometry?.attributes?.position
      if (!pos || pos.count === 0) continue
      const skinned = mesh as THREE.SkinnedMesh
      const isSkinned = Boolean(skinned.isSkinnedMesh && typeof skinned.getVertexPosition === 'function')
      const stride = Math.max(1, Math.floor(pos.count / 240))
      for (let i = 0; i < pos.count; i += stride) {
        if (isSkinned) {
          skinned.getVertexPosition(i, vTmp)
        } else {
          vTmp.fromBufferAttribute(pos, i)
        }
        vTmp.applyMatrix4(mesh.matrixWorld)
        activeRefs.characterStage.worldToLocal(vTmp)
        if (Number.isFinite(vTmp.y)) {
          if (vTmp.y < minY) minY = vTmp.y
          if (vTmp.y > maxY) maxY = vTmp.y
          if (vTmp.x < minX) minX = vTmp.x
          if (vTmp.x > maxX) maxX = vTmp.x
          if (vTmp.z < minZ) minZ = vTmp.z
          if (vTmp.z > maxZ) maxZ = vTmp.z
          sampled++
        }
      }
    }

    if (normalizeHeightPass && sampled > 10 && maxY - minY > 0.05) {
      const targetBodyHeight = 1.54
      const scaleAdjust = targetBodyHeight / (maxY - minY)
      if (scaleAdjust > 0.25 && scaleAdjust < 4.0) {
        ctrl.modelRoot.scale.multiplyScalar(scaleAdjust)
        activeRefs.characterStage.updateMatrixWorld(true)
        recenterAndGroundCharacter(ctrl, false)
        activeRefs.characterStage.rotation.y = prevRot
        activeRefs.characterStage.updateMatrixWorld(true)
        return
      }
    }

    const toStageLocal = (bone: THREE.Object3D | null): THREE.Vector3 | null => {
      if (!bone) return null
      const wp = new THREE.Vector3()
      bone.getWorldPosition(wp)
      return activeRefs.characterStage.worldToLocal(wp)
    }

    const hipsL = toStageLocal(ctrl.centerBones.hips)
    const lfL = toStageLocal(ctrl.centerBones.leftFoot)
    const rfL = toStageLocal(ctrl.centerBones.rightFoot)

    let cx = sampled > 0 ? (minX + maxX) * 0.5 : 0
    let cz = sampled > 0 ? (minZ + maxZ) * 0.5 : 0
    if (hipsL && lfL && rfL) {
      cx = hipsL.x * 0.5 + ((lfL.x + rfL.x) * 0.5) * 0.5
      cz = hipsL.z * 0.5 + ((lfL.z + rfL.z) * 0.5) * 0.5
    } else if (hipsL) {
      cx = hipsL.x
      cz = hipsL.z
    }

    const floorY = sampled > 0 && Number.isFinite(minY) ? minY : 0
    ctrl.wrapper.position.set(-cx, -floorY + 0.002, -cz)
    activeRefs.characterStage.rotation.y = prevRot
    activeRefs.characterStage.updateMatrixWorld(true)
  }

  // 2. Load & Mount Selected Evolution Form (from our 5 compatible rigged GLBs + modular 3D attachments)
  useEffect(() => {
    const refs = sceneRefs.current
    if (!refs || !webglReady) return

    let cancelled = false
    setLoadingModel(true)
    setModelMissing(false)

    const mountCharacter = async () => {
      try {
        const v3d = formMeta.visual3D
        const needsRuneSword =
          v3d.weaponMode === 'hunter_dirk' ||
          v3d.weaponMode === 'arcane_blade' ||
          v3d.weaponMode === 'templar_greatsword' ||
          v3d.weaponMode === 'twin_fangs' ||
          v3d.weaponMode === 'celestial_greatsword' ||
          v3d.wingBlades > 0

        const [gltf, runeSwordGltf] = await Promise.all([
          loadCachedGltf(v3d.modelUrl),
          needsRuneSword ? loadCachedGltf('models/rune-sword.glb').catch(() => null) : Promise.resolve(null),
        ])
        if (cancelled || !sceneRefs.current) return

        while (refs.characterStage.children.length > 0) {
          const prev = refs.characterStage.children.pop()
          if (prev) refs.characterStage.remove(prev)
        }

        const clonedRoot = SkeletonUtils.clone(gltf.scene)
        const wrapper = new THREE.Group()
        wrapper.add(clonedRoot)

        const namedNodes = new Map<string, THREE.Object3D>()
        const coreBodyMeshes: THREE.Mesh[] = []
        const weaponMaterials: THREE.MeshStandardMaterial[] = []
        const armorMaterials: THREE.MeshStandardMaterial[] = []

        let hipsBone: THREE.Object3D | null = null
        let headTopBone: THREE.Object3D | null = null
        let headBone: THREE.Object3D | null = null
        let rightHandBone: THREE.Object3D | null = null
        let leftHandBone: THREE.Object3D | null = null
        let leftForeArmBone: THREE.Object3D | null = null
        let leftArmBone: THREE.Object3D | null = null
        let rightArmBone: THREE.Object3D | null = null
        let leftFootBone: THREE.Object3D | null = null
        let rightFootBone: THREE.Object3D | null = null
        let leftToeBone: THREE.Object3D | null = null
        let rightToeBone: THREE.Object3D | null = null
        let chestBone: THREE.Object3D | null = null

        clonedRoot.traverse(obj => {
          if (obj.name) namedNodes.set(obj.name, obj)
          const key = canonicalBoneKey(obj.name || '')
          if (key === 'hips' || key === 'pelvis') hipsBone = obj
          if (key === 'headtopend') headTopBone = obj
          if (key === 'head') headBone = obj
          if (key === 'righthand' || key === 'handr' || key === 'handslotr') rightHandBone = obj
          if (key === 'lefthand' || key === 'handl' || key === 'handslotl') leftHandBone = obj
          if (key === 'leftforearm' || key === 'lowerarml') leftForeArmBone = obj
          if (key === 'leftarm' || key === 'upperarml') leftArmBone = obj
          if (key === 'rightarm' || key === 'upperarmr') rightArmBone = obj
          if (key === 'leftfoot' || key === 'footl') leftFootBone = obj
          if (key === 'rightfoot' || key === 'footr') rightFootBone = obj
          if (key === 'lefttoebase' || key === 'toel') leftToeBone = obj
          if (key === 'righttoebase' || key === 'toer') rightToeBone = obj
          if (key === 'spine2' || key === 'chest') chestBone = obj

          const mesh = obj as THREE.Mesh
          if (mesh.isMesh) {
            mesh.castShadow = true
            mesh.receiveShadow = true
            const mats = Array.isArray(mesh.material)
              ? mesh.material.map(m => m.clone())
              : mesh.material
                ? [mesh.material.clone()]
                : []
            mesh.material = Array.isArray(mesh.material) ? mats : (mats[0] ?? mesh.material)

            const exactName = mesh.name || obj.parent?.name || ''
            const parentName = obj.parent?.name || ''
            const lowerName = `${exactName} ${parentName}`.toLowerCase()
            const isHeadwearFedora =
              v3d.baseRig === 'initiate' &&
              (exactName === 'Mesh' || exactName === 'Wolf3D_Headwear' || parentName === 'Wolf3D_Headwear')
            const isBuiltInWeapon =
              v3d.baseRig === 'paladin'
                ? exactName === 'Paladin_J_Nordstrom'
                : lowerName.includes('sword') || lowerName.includes('knife') || lowerName.includes('blade')

            if (!isBuiltInWeapon && !isHeadwearFedora) {
              coreBodyMeshes.push(mesh)
            }

            for (const m of mats) {
              const std = m as THREE.MeshStandardMaterial
              if (std && std.isMeshStandardMaterial) {
                const matName = (std.name || exactName || '').toLowerCase()
                std.userData.matName = matName
                std.userData.baseColorHex = std.color.getHex()
                std.userData.hasAuthoredEmissiveMap = Boolean(std.emissiveMap)
                std.userData.isHumanSkinOrFace =
                  matName.includes('skin') ||
                  matName.includes('eye') ||
                  matName.includes('teeth') ||
                  matName.includes('beard') ||
                  matName.includes('body') ||
                  matName.includes('head_hands')
                if (isBuiltInWeapon) weaponMaterials.push(std)
                else armorMaterials.push(std)
              }
            }
          }
        })

        // Hide initiate.glb's pink-suit fedora hat immediately so Normal Human & Initiate Hunter look clean!
        if (v3d.baseRig === 'initiate') {
          const hw = namedNodes.get('Wolf3D_Headwear')
          if (hw) hw.visible = false
          const meshHat = namedNodes.get('Mesh')
          if (meshHat) meshHat.visible = false
        }

        // Initial coarse scale before posed vertex grounding pass
        wrapper.updateMatrixWorld(true)
        const initBox = new THREE.Box3().setFromObject(clonedRoot)
        const initSize = new THREE.Vector3()
        initBox.getSize(initSize)
        if (initSize.y > 0.01) {
          clonedRoot.scale.multiplyScalar(1.56 / initSize.y)
        }

        // Ensure anatomical front-facing orientation (+Z toward camera)
        wrapper.updateMatrixWorld(true)
        if (leftArmBone && rightArmBone) {
          const lPos = new THREE.Vector3()
          const rPos = new THREE.Vector3()
          ;(leftArmBone as THREE.Object3D).getWorldPosition(lPos)
          ;(rightArmBone as THREE.Object3D).getWorldPosition(rPos)
          if (lPos.x < rPos.x) {
            wrapper.rotation.y = Math.PI
          }
        }
        wrapper.updateMatrixWorld(true)

        const boneUnitsPerMeter = (bone: THREE.Object3D | null): number => {
          if (!bone) return 1
          const ws = new THREE.Vector3()
          bone.getWorldScale(ws)
          return 1 / Math.max(0.0001, Math.abs(ws.y))
        }

        // Attach Modular 3D Weapons, Shields, Hoods, Sovereign Horns, Halos & Astral Wing-Blades
        let mainhandProp: THREE.Group | null = null
        let offhandProp: THREE.Group | null = null
        let headCrownProp: THREE.Group | null = null
        let astralWingsProp: THREE.Group | null = null

        if (rightHandBone) {
          const upm = boneUnitsPerMeter(rightHandBone)
          if (v3d.weaponMode === 'hunter_dirk' && runeSwordGltf) {
            mainhandProp = buildRunicSwordProp(runeSwordGltf, 'greatsword', 0.72, upm, activeAccentHex, weaponMaterials, 0.75)
            mainhandProp.rotation.set(0.05, 0.04, Math.PI / 2)
            mainhandProp.position.set(0.015 * upm, 0.085 * upm, 0.02 * upm)
            ;(rightHandBone as THREE.Object3D).add(mainhandProp)
          } else if (v3d.weaponMode === 'kinetic_blade' || (v3d.weaponMode === 'arcane_blade' && !runeSwordGltf)) {
            mainhandProp = new THREE.Group()
            const hilt = new THREE.Mesh(
              new THREE.CylinderGeometry(0.016 * upm, 0.018 * upm, 0.22 * upm, 12),
              new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.88, roughness: 0.22 })
            )
            const bladeMat = new THREE.MeshStandardMaterial({
              color: 0xf8fafc,
              emissive: new THREE.Color(activeAccentHex),
              emissiveIntensity: v3d.weaponMode === 'arcane_blade' ? 1.15 : 0.65,
              metalness: 0.92,
              roughness: 0.14,
            })
            bladeMat.userData.baseEmissive = v3d.weaponMode === 'arcane_blade' ? 1.0 : 0.55
            weaponMaterials.push(bladeMat)
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.013 * upm, 0.84 * upm, 0.046 * upm), bladeMat)
            blade.position.y = 0.5 * upm
            mainhandProp.add(hilt, blade)
            mainhandProp.rotation.x = Math.PI / 2
            mainhandProp.position.set(0, 0.08 * upm, 0.02 * upm)
            ;(rightHandBone as THREE.Object3D).add(mainhandProp)
          } else if (v3d.weaponMode === 'arcane_blade' && runeSwordGltf) {
            mainhandProp = buildRunicSwordProp(runeSwordGltf, 'arcane_blade', 1.02, upm, activeAccentHex, weaponMaterials, 0.75)
            mainhandProp.rotation.set(0.05, 0.04, Math.PI / 2)
            mainhandProp.position.set(0.015 * upm, 0.09 * upm, 0.02 * upm)
            ;(rightHandBone as THREE.Object3D).add(mainhandProp)
          } else if ((v3d.weaponMode === 'templar_greatsword' || v3d.weaponMode === 'celestial_greatsword') && runeSwordGltf) {
            mainhandProp = buildRunicSwordProp(
              runeSwordGltf,
              v3d.weaponMode === 'celestial_greatsword' ? 'celestial_blade' : 'greatsword',
              1.14,
              upm,
              activeAccentHex,
              weaponMaterials,
              0.74
            )
            mainhandProp.rotation.set(0.05, 0.04, Math.PI / 2)
            mainhandProp.position.set(0.015 * upm, 0.095 * upm, 0.022 * upm)
            ;(rightHandBone as THREE.Object3D).add(mainhandProp)
          } else if (v3d.weaponMode === 'twin_fangs' && runeSwordGltf) {
            mainhandProp = buildRunicSwordProp(runeSwordGltf, 'monarch_fang', 0.72, upm, activeAccentHex, weaponMaterials, 0.78)
            mainhandProp.rotation.set(0.1, 0, -Math.PI / 2 + 0.14)
            mainhandProp.position.set(-0.01 * upm, 0.085 * upm, 0.02 * upm)
            ;(rightHandBone as THREE.Object3D).add(mainhandProp)
          } else if (v3d.weaponMode === 'void_scythe') {
            mainhandProp = buildVoidScytheProp(1.42, upm, activeAccentHex, weaponMaterials)
            mainhandProp.rotation.set(0.08, 0, Math.PI / 2 - 0.12)
            mainhandProp.position.set(0.01 * upm, 0.08 * upm, 0.02 * upm)
            ;(rightHandBone as THREE.Object3D).add(mainhandProp)
          }
        }

        // Offhand Shield or Twin Fang
        if (v3d.weaponMode === 'twin_fangs' && leftHandBone && runeSwordGltf) {
          const upm = boneUnitsPerMeter(leftHandBone)
          offhandProp = buildRunicSwordProp(runeSwordGltf, 'monarch_fang', 0.68, upm, activeAccentHex, weaponMaterials, 0.78)
          offhandProp.rotation.set(0.1, 0, Math.PI / 2 - 0.14)
          offhandProp.position.set(0.01 * upm, 0.085 * upm, 0.02 * upm)
          ;(leftHandBone as THREE.Object3D).add(offhandProp)
        } else if (leftForeArmBone && (v3d.shieldMode === 'buckler' || v3d.shieldMode === 'hex_aegis' || v3d.shieldMode === 'tower_bastion')) {
          const upm = boneUnitsPerMeter(leftForeArmBone)
          offhandProp = new THREE.Group()
          if (v3d.shieldMode === 'tower_bastion') {
            const plateMat = new THREE.MeshStandardMaterial({ color: 0x161822, metalness: 0.9, roughness: 0.22 })
            const trimMat = new THREE.MeshStandardMaterial({
              color: 0xfde68a,
              emissive: new THREE.Color(activeAccentHex),
              emissiveIntensity: 0.35,
              metalness: 0.95,
              roughness: 0.16,
            })
            const body = new THREE.Mesh(new THREE.BoxGeometry(0.028 * upm, 0.56 * upm, 0.35 * upm), plateMat)
            const frameV = new THREE.Mesh(new THREE.BoxGeometry(0.036 * upm, 0.59 * upm, 0.032 * upm), trimMat)
            const frameH = new THREE.Mesh(new THREE.BoxGeometry(0.036 * upm, 0.036 * upm, 0.37 * upm), trimMat)
            frameH.position.y = 0.06 * upm
            const cluster = new THREE.Group()
            cluster.add(body, frameV, frameH)
            cluster.position.set(0.042 * upm, 0.13 * upm, 0.02 * upm)
            cluster.rotation.y = -0.48
            offhandProp.add(cluster)
          } else {
            const sides = v3d.shieldMode === 'hex_aegis' ? 6 : 24
            const rad = (v3d.shieldMode === 'hex_aegis' ? 0.22 : 0.17) * upm
            const plate = new THREE.Mesh(
              new THREE.CylinderGeometry(rad, rad, 0.022 * upm, sides),
              new THREE.MeshStandardMaterial({
                color: 0x171a26,
                emissive: new THREE.Color(activeAccentHex),
                emissiveIntensity: 0.28,
                metalness: 0.85,
                roughness: 0.24,
              })
            )
            plate.rotation.z = Math.PI / 2
            plate.position.set(0.058 * upm, 0.12 * upm, 0)
            offhandProp.add(plate)
          }
          ;(leftForeArmBone as THREE.Object3D).add(offhandProp)
        }

        // Modular Headgear: Natural Hair Cap (for initiate.glb), Sovereign Horns, Solar Halo, or EX Ascendant Crown Halo
        const crownParent = headTopBone ?? headBone
        if (v3d.baseRig === 'initiate' && headBone) {
          const hUpm = boneUnitsPerMeter(headBone)
          const hairCap = new THREE.Mesh(
            new THREE.SphereGeometry(0.111 * hUpm, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
            new THREE.MeshStandardMaterial({
              color: 0x221b17,
              roughness: 0.88,
              metalness: 0.02,
            })
          )
          hairCap.scale.set(0.95, 0.98, 1.06)
          hairCap.position.set(0, 0.048 * hUpm, -0.015 * hUpm)
          hairCap.rotation.x = -0.36
          ;(headBone as THREE.Object3D).add(hairCap)
        }
        if (crownParent) {
          const upm = boneUnitsPerMeter(crownParent)
          if (v3d.headgearMode === 'sovereign_horns') {
            headCrownProp = new THREE.Group()
            const hornMat = new THREE.MeshStandardMaterial({
              color: 0x1e1b4b,
              emissive: new THREE.Color(activeAccentHex),
              emissiveIntensity: 0.75,
              metalness: 0.92,
              roughness: 0.18,
            })
            const leftHorn = new THREE.Mesh(new THREE.ConeGeometry(0.026 * upm, 0.19 * upm, 8), hornMat)
            leftHorn.position.set(-0.085 * upm, (headTopBone ? 0.07 : 0.22) * upm, 0.01 * upm)
            leftHorn.rotation.z = 0.34
            const rightHorn = new THREE.Mesh(new THREE.ConeGeometry(0.026 * upm, 0.19 * upm, 8), hornMat)
            rightHorn.position.set(0.085 * upm, (headTopBone ? 0.07 : 0.22) * upm, 0.01 * upm)
            rightHorn.rotation.z = -0.34
            headCrownProp.add(leftHorn, rightHorn)
            ;(crownParent as THREE.Object3D).add(headCrownProp)
          } else if (v3d.headgearMode === 'solar_halo' || v3d.headgearMode === 'ascendant_crown_halo') {
            const isEx = v3d.headgearMode === 'ascendant_crown_halo'
            headCrownProp = new THREE.Group()
            headCrownProp.userData.spinHalo = true
            const haloColor = isEx ? 0xfef08a : activeAccentHex
            const haloMat = new THREE.MeshStandardMaterial({
              color: haloColor,
              emissive: new THREE.Color(haloColor),
              emissiveIntensity: isEx ? 1.8 : 1.3,
              metalness: 0.95,
              roughness: 0.12,
            })
            const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.18 * upm, 0.011 * upm, 12, 48), haloMat)
            outerRing.rotation.x = Math.PI / 2
            headCrownProp.add(outerRing)
            if (isEx) {
              const innerRing = new THREE.Mesh(
                new THREE.TorusGeometry(0.12 * upm, 0.008 * upm, 10, 36),
                new THREE.MeshStandardMaterial({
                  color: 0xffffff,
                  emissive: new THREE.Color(activeAccentHex),
                  emissiveIntensity: 2.0,
                })
              )
              innerRing.rotation.x = Math.PI / 2
              headCrownProp.add(innerRing)
            }
            const rayCount = isEx ? 8 : 4
            for (let i = 0; i < rayCount; i++) {
              const ang = (i * Math.PI * 2) / rayCount
              const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.024 * upm, 0), haloMat)
              spike.scale.set(0.55, 1.85, 0.55)
              spike.position.set(Math.cos(ang) * 0.18 * upm, 0.02 * upm, Math.sin(ang) * 0.18 * upm)
              headCrownProp.add(spike)
            }
            headCrownProp.position.y = (headTopBone ? 0.13 : 0.28) * upm
            ;(crownParent as THREE.Object3D).add(headCrownProp)
          }
        }

        // Levitating Astral / Phantom Wing-Blades (2, 4, or 6 symmetrical wing blades!)
        if (v3d.wingBlades > 0 && runeSwordGltf) {
          astralWingsProp = new THREE.Group()
          const pairs = v3d.wingBlades / 2
          for (let p = 0; p < pairs; p++) {
            const yOff = 1.28 - p * 0.22
            const xOff = 0.38 + p * 0.14
            const tilt = 0.36 + p * 0.24
            const bladeLen = 1.04 - p * 0.08

            const leftWing = buildRunicSwordProp(runeSwordGltf, 'phantom_wing', bladeLen, 1, activeAccentHex, [])
            leftWing.rotation.set(0.12, 0, -tilt)
            leftWing.position.set(-xOff, yOff, -0.26 - p * 0.03)
            leftWing.userData.baseY = yOff
            leftWing.userData.baseZRot = -tilt

            const rightWing = buildRunicSwordProp(runeSwordGltf, 'phantom_wing', bladeLen, 1, activeAccentHex, [])
            rightWing.rotation.set(0.12, Math.PI, tilt)
            rightWing.position.set(xOff, yOff, -0.26 - p * 0.03)
            rightWing.userData.baseY = yOff
            rightWing.userData.baseZRot = tilt

            astralWingsProp.add(leftWing, rightWing)
          }
          refs.characterStage.add(astralWingsProp)
        }

        const mixer = new THREE.AnimationMixer(clonedRoot)
        const clips = new Map<string, THREE.AnimationClip>()
        for (const clip of gltf.animations) {
          clips.set(clip.name, clip)
        }

        const needsMixamoFbx = clips.size === 0
        if (needsMixamoFbx && leftArmBone && rightArmBone && v3d.baseRig !== 'initiate') {
          ;(leftArmBone as THREE.Object3D).rotation.z -= 1.18
          ;(rightArmBone as THREE.Object3D).rotation.z += 1.18
        }

        refs.characterStage.add(wrapper)

        const controller: ActiveModelController = {
          formMeta,
          wrapper,
          modelRoot: clonedRoot,
          coreBodyMeshes,
          mixer,
          clips,
          currentAction: null,
          namedNodes,
          weaponMaterials,
          armorMaterials,
          mainhandProp,
          offhandProp,
          headCrownProp,
          astralWingsProp,
          centerBones: {
            hips: hipsBone,
            leftFoot: leftFootBone,
            rightFoot: rightFootBone,
            leftToe: leftToeBone,
            rightToe: rightToeBone,
          },
          upperBodyBones: {
            chest: chestBone,
            leftShoulder: leftArmBone,
            rightShoulder: rightArmBone,
          },
        }
        controllerRef.current = controller

        mixer.addEventListener('finished', () => {
          triggerAnimation('idle')
        })

        userDraggedRef.current = false
        rotYRef.current = 0
        applyEquipmentAndShaders(controller)
        triggerAnimation('idle')
        mixer.update(0.016)
        recenterAndGroundCharacter(controller, true)
        setLoadingModel(false)

        if (needsMixamoFbx) {
          const rig = v3d.baseRig
          const [idleFbx, swordIdleFbx, fightIdleFbx, attackFbx, dualComboFbx, spinAttackFbx, powerUpFbx] =
            await Promise.all([
              loadCachedFbxClip('models/Breathing_Idle.fbx'),
              rig !== 'initiate' ? loadCachedFbxClip('models/Great_Sword_Idle.fbx') : Promise.resolve(null),
              rig === 'shadow_rogue' ? loadCachedFbxClip('models/Fight_Idle.fbx') : Promise.resolve(null),
              loadCachedFbxClip('models/Great_Sword_Attack.fbx'),
              rig === 'shadow_rogue' ? loadCachedFbxClip('models/Dual_Weapon_Combo.fbx') : Promise.resolve(null),
              rig === 'crusader' ? loadCachedFbxClip('models/Great_Sword_High_Spin_Attack.fbx') : Promise.resolve(null),
              loadCachedFbxClip('models/Great_Sword_Power_Up.fbx'),
            ])
          if (!cancelled && controllerRef.current === controller) {
            if (leftArmBone && rightArmBone && rig !== 'initiate') {
              ;(leftArmBone as THREE.Object3D).rotation.z += 1.18
              ;(rightArmBone as THREE.Object3D).rotation.z -= 1.18
            }
            const registerFbx = (rawClip: THREE.AnimationClip | null, clipName: string) => {
              if (!rawClip) return
              const rc = retargetFbxClipToModel(rawClip, clonedRoot, clipName)
              if (rc) clips.set(clipName, rc)
            }
            registerFbx(idleFbx, 'Breathing_Idle')
            registerFbx(swordIdleFbx, 'Great_Sword_Idle')
            registerFbx(fightIdleFbx, 'Fight_Idle')
            registerFbx(attackFbx, 'Great_Sword_Attack')
            registerFbx(dualComboFbx, 'Dual_Weapon_Combo')
            registerFbx(spinAttackFbx, 'Great_Sword_High_Spin_Attack')
            registerFbx(powerUpFbx, 'Great_Sword_Power_Up')

            triggerAnimation('idle')
            mixer.update(0.032)
            // Re-ground & re-center after Mixamo skeletal pose settles so feet NEVER float!
            recenterAndGroundCharacter(controller, true)
          }
        }
      } catch {
        // The 3D models are optional: without them the hero artwork is shown instead
        if (!cancelled) {
          setLoadingModel(false)
          setModelMissing(true)
        }
      }
    }

    void mountCharacter()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFormId, formMeta.modelUrl, webglReady])

  // 3. Apply Per-Form Armor Palettes, Basic Human Clothing Fix, Weapon/Aura Visibility & Rank Lighting
  const applyEquipmentAndShaders = (ctrl: ActiveModelController | null) => {
    const refs = sceneRefs.current
    const v3d = formMeta.visual3D
    const accent = v3d.accentHex || '#a855f7'

    if (refs) {
      refs.auraMat.color.set(accent)
      refs.trimRingMat.color.set(accent)
      refs.trimRingMat.emissive.set(accent)
      refs.trimRingMat.emissiveIntensity = v3d.auraIntensity === 0 ? 0.25 : 0.7 + v3d.auraIntensity * 0.22
      refs.auraCoronaMatOuter.color.set(accent)
      refs.auraCoronaMatInner.color.set(v3d.auraIntensity >= 4 ? '#fef08a' : accent)
      refs.particlesMat.color.set(accent)
      refs.particlesMat.size = 0.028 + v3d.auraIntensity * 0.006
      refs.particlesMat.opacity = v3d.auraIntensity === 0 ? 0.22 : 0.55 + v3d.auraIntensity * 0.08
      refs.rimLight.color.set(v3d.auraIntensity >= 2 ? accent : '#e2e8f0')
      refs.rimLight.intensity = 1.8 + v3d.auraIntensity * 0.45
      refs.underGlow.color.set(accent)
      refs.underGlow.intensity = 0.25 + v3d.auraIntensity * 0.32
      refs.innerSigil.visible = true
      refs.outerSigil.visible = v3d.auraIntensity >= 1
      refs.ascendantSigil.visible = v3d.auraIntensity >= 4
      refs.relicGroup.children.forEach((child, idx) => {
        child.visible = idx < effRelicCount
      })
    }

    if (!ctrl) return
    const setNodeVis = (name: string, vis: boolean) => {
      const n = ctrl.namedNodes.get(name)
      if (n) n.visible = vis
    }

    const rig = ctrl.formMeta.visual3D.baseRig
    if (rig === 'initiate') {
      // Keep fedora hat permanently hidden so Normal Human & Initiate Hunter look authentic
      setNodeVis('Wolf3D_Headwear', false)
      setNodeVis('Mesh', false)
    } else if (rig === 'paladin') {
      setNodeVis('Paladin_J_Nordstrom_Sword', true)
      setNodeVis('Paladin_J_Nordstrom', effWeaponTier >= 1 && showWeapon)
      setNodeVis('Paladin_J_Nordstrom_Helmet', effShieldTier >= 1 && showShield)
      setNodeVis('Paladin_J_Nordstrom_Shield', effHelmUnlocked && showHelmet)
    } else if (rig === 'vanguard') {
      setNodeVis('vanguard_visor', effHelmUnlocked && showHelmet)
    }

    if (ctrl.mainhandProp) ctrl.mainhandProp.visible = showWeapon && effWeaponTier >= 1
    if (ctrl.offhandProp) {
      ctrl.offhandProp.visible =
        v3d.weaponMode === 'twin_fangs'
          ? showWeapon && effWeaponTier >= 1
          : showShield && effShieldTier >= 1
    }
    if (ctrl.headCrownProp) ctrl.headCrownProp.visible = showHelmet && effHelmUnlocked
    if (ctrl.astralWingsProp) ctrl.astralWingsProp.visible = showCloak && v3d.wingBlades > 0

    for (const mat of ctrl.armorMaterials) {
      const matName = String(mat.userData.matName || '')
      const isHumanSkin = Boolean(mat.userData.isHumanSkinOrFace)

      if (rig === 'initiate') {
        // Re-shade initiate.glb's pink tuxedo into realistic everyday basic human clothing (Lv.1) or ranger leather (Lv.5)!
        if (matName.includes('outfit_top')) {
          mat.map = null
          mat.color.setHex(v3d.armorTintHex ?? 0x4a453e)
          mat.roughness = v3d.roughnessOverride ?? 0.82
          mat.metalness = v3d.metalnessScale
          mat.needsUpdate = true
        } else if (matName.includes('outfit_bottom')) {
          mat.map = null
          mat.color.setHex(v3d.secondaryTintHex ?? 0x1d2532)
          mat.roughness = 0.86
          mat.metalness = 0.04
          mat.needsUpdate = true
        } else if (matName.includes('outfit_footwear')) {
          mat.map = null
          mat.color.setHex(0x16181f)
          mat.roughness = 0.7
          mat.metalness = 0.08
          mat.needsUpdate = true
        }
        continue
      }

      if (!isHumanSkin && v3d.armorTintHex !== null) {
        const baseColor = new THREE.Color(mat.userData.baseColorHex ?? 0xffffff)
        const targetTint = new THREE.Color(v3d.armorTintHex)
        mat.color.copy(baseColor).lerp(targetTint, 0.58)
      } else if (typeof mat.userData.baseColorHex === 'number') {
        mat.color.setHex(mat.userData.baseColorHex)
      }

      if (!isHumanSkin && v3d.roughnessOverride !== null) {
        mat.roughness = v3d.roughnessOverride
      }

      if (mat.userData.hasAuthoredEmissiveMap) {
        mat.emissive.set(v3d.auraIntensity >= 3 ? accent : '#ffffff')
        mat.emissiveIntensity = 1.0 + v3d.auraIntensity * 0.35
      } else if (!isHumanSkin && v3d.auraIntensity >= 4) {
        mat.emissive.set(accent)
        mat.emissiveIntensity = v3d.auraIntensity === 5 ? 0.16 : 0.09
      } else {
        mat.emissive.setHex(0x000000)
        mat.emissiveIntensity = 0
      }

      mat.envMapIntensity = 1.0 + Math.min(1.1, v3d.metalnessScale * 0.55)
    }

    for (const wMat of ctrl.weaponMaterials) {
      if (v3d.auraIntensity >= 2 || effWeaponTier >= 3) {
        wMat.emissive.set(accent)
        const baseE = 0.22 + v3d.auraIntensity * 0.12
        wMat.emissiveIntensity = baseE
        wMat.userData.baseEmissive = baseE
        wMat.envMapIntensity = 1.7
        wMat.userData.enchanted = true
      } else {
        wMat.emissive.setHex(0x000000)
        wMat.emissiveIntensity = 0
        wMat.envMapIntensity = 1.25
        wMat.userData.enchanted = false
      }
    }
  }

  useEffect(() => {
    applyEquipmentAndShaders(controllerRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeFormId,
    effWeaponTier,
    effShieldTier,
    effArmorTier,
    effHelmUnlocked,
    effRelicCount,
    showWeapon,
    showShield,
    showHelmet,
    showCloak,
    previewMax,
  ])

  const displayRank = isLockedPreview ? formMeta.requiredRank : rankTier
  const displayLevel = isLockedPreview ? formMeta.minLevel : level

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height,
        borderRadius: 'var(--ae-radius-lg)',
        background: `radial-gradient(95% 80% at 50% 36%, rgba(88, 28, 135, ${0.12 + formMeta.visual3D.auraIntensity * 0.06}) 0%, #090c18 58%, #04060c 100%)`,
        border: `1px solid ${isLockedPreview ? 'rgba(251, 191, 36, 0.38)' : 'rgba(168, 85, 247, 0.34)'}`,
        boxShadow:
          'inset 0 1px 0 rgba(255,255,255,0.08), 0 16px 40px rgba(0, 0, 0, 0.55)',
        overflow: 'hidden',
        touchAction: 'pan-y',
        userSelect: 'none',
      }}
      onPointerDown={e => {
        draggingRef.current = { active: true, lastX: e.clientX }
        userDraggedRef.current = true
        autoSpinRef.current = false
      }}
      onPointerMove={e => {
        if (!draggingRef.current.active) return
        const dx = e.clientX - draggingRef.current.lastX
        draggingRef.current.lastX = e.clientX
        rotYRef.current += dx * 0.015
      }}
      onPointerUp={() => {
        draggingRef.current.active = false
      }}
      onPointerCancel={() => {
        draggingRef.current.active = false
      }}
    >
      {webglReady ? (
        <div ref={containerRef} data-testid="avatar-3d-stage" style={{ width: '100%', height: '100%' }} />
      ) : (
        <div
          data-testid="avatar-fallback-stage"
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: 16,
          }}
        >
          <svg width="112" height="172" viewBox="0 0 120 185" aria-label="RPG Character Crest">
            <path d="M60 12 L94 28 L90 82 C90 120 74 148 60 164 C46 148 30 120 30 82 L26 28 Z" fill="#0d111f" stroke={activeAccentHex} strokeWidth="3" />
            <path d="M60 32 L64 88 L76 88 L60 138 L44 88 L56 88 Z" fill="#e9d5ff" />
          </svg>
          <span style={{ fontSize: '0.76rem', color: '#cbd5e1', fontWeight: 600 }}>
            {formMeta.name} · {morph.categoryLabel}
          </span>
        </div>
      )}

      {modelMissing && webglReady && (
        <img
          src={`evolutions/hero/${formMeta.id}.webp`}
          alt={formMeta.name}
          data-testid="avatar-hero-art"
          draggable={false}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
        />
      )}

      {loadingModel && webglReady && (
        <div
          className="ae-mono"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '0.74rem',
            color: '#e9d5ff',
            background: 'rgba(5, 7, 13, 0.52)',
            pointerEvents: 'none',
          }}
        >
          Summoning {formMeta.name}...
        </div>
      )}

      {/* CENTER-TOP RANK & LEVEL CAPSULE (Matches Blueprint Screen 2) */}
      <div
        className="ae-mono"
        style={{
          position: 'absolute',
          top: 12,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          padding: '5px 13px',
          borderRadius: 999,
          background: 'rgba(8, 11, 22, 0.88)',
          border: `1px solid ${isLockedPreview ? 'rgba(251, 191, 36, 0.45)' : 'rgba(168, 85, 247, 0.42)'}`,
          color: '#f8fafc',
          fontSize: '0.7rem',
          fontWeight: 700,
          letterSpacing: '0.04em',
          backdropFilter: 'blur(10px)',
          whiteSpace: 'nowrap',
        }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            background: isLockedPreview ? '#fbbf24' : activeAccentHex,
            boxShadow: `0 0 8px ${isLockedPreview ? '#fbbf24' : activeAccentHex}`,
          }}
        />
        <span>{displayRank}-RANK</span>
        <span style={{ opacity: 0.45 }}>/</span>
        <span>LV.{displayLevel}</span>
        {!compact && (
          <>
            <span style={{ opacity: 0.45 }}>·</span>
            <span style={{ color: '#e9d5ff' }}>
              {formMeta.name}
              {isLockedPreview ? ' (LOCKED PREVIEW)' : ''}
            </span>
          </>
        )}
      </div>

      {/* FLOATING RIGHT-EDGE VERTICAL 3D CONTROLS ([3D / Strike] [↻ Orbit] [⤢ Detail / Max]) */}
      <div
        style={{
          position: 'absolute',
          top: 52,
          right: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
        }}
      >
        <button
          type="button"
          onClick={e => {
            e.stopPropagation()
            triggerAnimation('attack')
          }}
          title="Trigger 3D weapon strike"
          className="ae-mono"
          style={{
            width: 34,
            height: 34,
            borderRadius: 9,
            border: '1px solid rgba(196, 181, 253, 0.25)',
            background: 'rgba(10, 14, 26, 0.84)',
            color: '#f8fafc',
            fontSize: '0.64rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          3D
        </button>
        <button
          type="button"
          aria-label="Reset rotation"
          title="Toggle 360° auto-orbit"
          onClick={e => {
            e.stopPropagation()
            userDraggedRef.current = false
            autoSpinRef.current = !autoSpinRef.current
          }}
          style={{
            width: 34,
            height: 34,
            borderRadius: 9,
            border: '1px solid rgba(196, 181, 253, 0.25)',
            background: 'rgba(10, 14, 26, 0.84)',
            color: '#f8fafc',
            fontSize: '0.88rem',
            cursor: 'pointer',
          }}
        >
          ↻
        </button>
        {onOpenFullscreen ? (
          <button
            type="button"
            aria-label="Open full character detail"
            title="Inspect full character evolution detail"
            onClick={e => {
              e.stopPropagation()
              onOpenFullscreen()
            }}
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              border: '1px solid rgba(168, 85, 247, 0.45)',
              background: 'rgba(88, 28, 135, 0.48)',
              color: '#f8fafc',
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            ⤢
          </button>
        ) : (
          <button
            type="button"
            onClick={e => {
              e.stopPropagation()
              setPreviewMax(v => !v)
            }}
            title="Toggle max gear aura preview"
            className="ae-mono"
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              border: `1px solid ${previewMax ? '#a855f7' : 'rgba(196, 181, 253, 0.25)'}`,
              background: previewMax ? 'rgba(168, 85, 247, 0.5)' : 'rgba(10, 14, 26, 0.84)',
              color: '#f8fafc',
              fontSize: '0.62rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            MAX
          </button>
        )}
      </div>

      {/* OPTIONAL LEGACY COMPACT PILL SWITCHER (Only when hideClassPills is false and onSelectClass provided) */}
      {!hideClassPills && onSelectClass && (
        <div
          style={{
            position: 'absolute',
            bottom: 8,
            left: 10,
            right: 10,
            display: 'flex',
            gap: 4,
            overflowX: 'auto',
            scrollbarWidth: 'none',
          }}
        >
          {RPG_CHARACTER_CLASSES.map(cls => {
            const unlocked = isEvolutionFormUnlocked(cls.id, level)
            const active = cls.id === activeFormId
            return (
              <button
                key={cls.id}
                type="button"
                onClick={e => {
                  e.stopPropagation()
                  if (unlocked) {
                    setInternalLockedPreview(null)
                    onSelectClass(cls.id)
                  } else {
                    setInternalLockedPreview(prev => (prev === cls.id ? null : cls.id))
                  }
                }}
                className="ae-mono"
                style={{
                  height: 24,
                  padding: '0 8px',
                  borderRadius: 6,
                  border: `1px solid ${active ? '#a855f7' : 'rgba(255,255,255,0.14)'}`,
                  background: active ? 'rgba(168, 85, 247, 0.35)' : 'rgba(8, 11, 22, 0.84)',
                  color: active ? '#ffffff' : unlocked ? '#cbd5e1' : '#64748b',
                  fontSize: '0.62rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {cls.shortName} · Lv.{cls.minLevel}
              </button>
            )
          })}
        </div>
      )}

      {/* SUBTLE BOTTOM-LEFT TELEMETRY WATERMARK */}
      {hideClassPills && (
        <div
          className="ae-mono"
          style={{
            position: 'absolute',
            bottom: 10,
            left: 12,
            right: 12,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.64rem',
            color: 'rgba(226, 232, 240, 0.72)',
            pointerEvents: 'none',
          }}
        >
          <span>{formMeta.rewards.armorSet} · {formMeta.rewards.weapon}</span>
          <span>{activeAnimLabel} · Stage {formMeta.stage}/17</span>
        </div>
      )}
    </div>
  )
}
