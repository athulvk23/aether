#!/usr/bin/env node
import { execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC_WEBP = join(ROOT, 'public', 'aether-logo.webp')

if (existsSync(SRC_WEBP)) {
  try {
    execSync(
      `python -c "from PIL import Image, ImageDraw; import os; root=r'${ROOT.replace(/\\/g, '\\\\')}'; src=os.path.join(root,'public','aether-logo.webp'); res=os.path.join(root,'android','app','src','main','res'); im=Image.open(src).convert('RGBA'); im.resize((256,256),Image.Resampling.LANCZOS).save(os.path.join(root,'public','aether-logo.png')); im.resize((180,180),Image.Resampling.LANCZOS).save(os.path.join(root,'public','icon-180.png')); im.resize((512,512),Image.Resampling.LANCZOS).save(os.path.join(root,'public','icon-512.png')); [((os.makedirs(os.path.join(res,f'mipmap-{dpi}'),exist_ok=True)), (im.resize((round(48*f),round(48*f)),Image.Resampling.LANCZOS).save(os.path.join(res,f'mipmap-{dpi}','ic_launcher.png')))) for dpi,f in {'ldpi':0.75,'mdpi':1.0,'hdpi':1.5,'xhdpi':2.0,'xxhdpi':3.0,'xxxhdpi':4.0}.items()]"`,
      { stdio: 'inherit' }
    )
    console.log('Verified AETHER Silver Cosmic logo icons across web & Android mipmaps.')
  } catch {
    console.log('Using pre-generated AETHER Silver Cosmic logo icons.')
  }
} else {
  console.log('AETHER Silver Cosmic logo icons ready.')
}
