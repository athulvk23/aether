import type { CSSProperties } from 'react'
import aetherSilverLogoUrl from '../assets/aether-logo.webp'

export type AetherIconName =
  | 'home'
  | 'gym'
  | 'life'
  | 'finance'
  | 'settings'
  | 'habits'
  | 'tasks'
  | 'goals'
  | 'nutrition'
  | 'learning'
  | 'journal'
  | 'memories'
  | 'network'
  | 'calendar'
  | 'focus'
  | 'insights'
  | 'plus'
  | 'check'
  | 'trash'
  | 'edit'
  | 'flame'
  | 'clock'
  | 'lock'
  | 'unlock'
  | 'search'
  | 'download'
  | 'upload'
  | 'chevronLeft'
  | 'chevronRight'
  | 'star'
  | 'water'
  | 'mapPin'
  | 'play'
  | 'pause'
  | 'reset'
  | 'alert'
  | 'sparkles'
  | 'back'
  | 'bell'
  | 'shield'
  | 'trophy'
  | 'more'
  | 'cart'
  | 'helm'
  | 'armor'
  | 'bolt'
  | 'sun'
  | 'moon'
  | 'command'
  | 'arrowUpRight'
  | 'scale'
  | 'battle'
  | 'qr'
  | 'barcode'
  | 'user'

export function AetherIcon({
  name,
  size = 19,
  style,
}: {
  name: AetherIconName
  size?: number
  style?: CSSProperties
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    style: { flexShrink: 0, ...style },
    'aria-hidden': true,
  }

  switch (name) {
    case 'home':
      return <svg {...common}><path d="M3.5 10.5 12 3.5l8.5 7M6 9.5V19.5a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.5" /><path d="M10 20.5v-5.5h4v5.5" /></svg>
    case 'gym':
      return <svg {...common}><rect x="5.5" y="7.5" width="3" height="9" rx="1" /><rect x="15.5" y="7.5" width="3" height="9" rx="1" /><path d="M8.5 12h7M3 9.5v5M21 9.5v5" /></svg>
    case 'life':
      return <svg {...common}><rect x="3.5" y="3.5" width="7.2" height="7.2" rx="1.8" /><rect x="13.3" y="3.5" width="7.2" height="7.2" rx="1.8" /><rect x="3.5" y="13.3" width="7.2" height="7.2" rx="1.8" /><circle cx="16.9" cy="16.9" r="3.6" /></svg>
    case 'finance':
      return <svg {...common}><rect x="3" y="5.5" width="18" height="13" rx="2.2" /><path d="M3 10h18M7.5 14.5h3" /><circle cx="16.5" cy="14.2" r="1.5" /></svg>
    case 'settings':
      return <svg {...common}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2.2" /><circle cx="10" cy="17" r="2.2" /></svg>
    case 'habits':
      return <svg {...common}><path d="M12 21a9 9 0 1 0-9-9" /><path d="m8.5 12.2 2.5 2.5 5-5.2" /><path d="M3 16.5v4h4" /></svg>
    case 'tasks':
      return <svg {...common}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8.5 12.2 2.3 2.3 4.8-4.8" /></svg>
    case 'goals':
      return <svg {...common}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.8" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /></svg>
    case 'nutrition':
      return <svg {...common}><path d="M12 7c-1.6-1.1-3.5-1.3-5-.5-2.4 1.2-3.2 4.4-2 7.8 1.1 3.1 3.1 5.5 5 5.5.8 0 1.3-.3 2-.3s1.2.3 2 .3c1.9 0 3.9-2.4 5-5.5 1.2-3.4.4-6.6-2-7.8-1.5-.8-3.4-.6-5 .5Z" /><path d="M12 7c0-1.8.7-3.2 2-4" /></svg>
    case 'learning':
      return <svg {...common}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22.5V5.5Z" /><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M8.5 8h7M8.5 11.5h5" /></svg>
    case 'journal':
      return <svg {...common}><path d="M6 3.5h11A2.5 2.5 0 0 1 19.5 6v13.5A1.5 1.5 0 0 1 18 21H6a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2Z" /><path d="M8.5 8.5h7M8.5 12.5h7M8.5 16.5h4.5" /></svg>
    case 'memories':
      return <svg {...common}><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><circle cx="8.8" cy="10" r="1.6" /><path d="m4.5 17 4.8-4.5 3.6 3.2 3.2-2.7 3.9 4" /></svg>
    case 'network':
      return <svg {...common}><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0" /><circle cx="17" cy="9.5" r="2.3" /><path d="M16 14.5a4.5 4.5 0 0 1 4.5 4.5" /></svg>
    case 'calendar':
      return <svg {...common}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M8 3.2v3.6M16 3.2v3.6M3.5 10h17" /></svg>
    case 'focus':
      return <svg {...common}><path d="M13 3 5.5 13.5H11l-.5 7.5L18.5 10.5H13L13 3Z" /></svg>
    case 'insights':
      return <svg {...common}><path d="M4 19.5h16M6.5 16V11M11.5 16V6.5M16.5 16V9" /></svg>
    case 'plus':
      return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>
    case 'check':
      return <svg {...common}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
    case 'trash':
      return <svg {...common}><path d="M4.5 6.5h15M9.5 6.5V4.8a1.3 1.3 0 0 1 1.3-1.3h2.4a1.3 1.3 0 0 1 1.3 1.3v1.7M6.8 6.5l.8 12.5a1.6 1.6 0 0 0 1.6 1.5h5.6a1.6 1.6 0 0 0 1.6-1.5l.8-12.5" /></svg>
    case 'edit':
      return <svg {...common}><path d="M16.8 4.2a2.1 2.1 0 0 1 3 3L9.5 17.5l-4 1 1-4L16.8 4.2Z" /></svg>
    case 'flame':
      return <svg {...common}><path d="M12 20.5c3.3 0 5.5-2.2 5.5-5.2 0-3.8-3.4-5.6-2.6-9.8-2.5.8-4 2.9-4 5.1 0 1-.5 1.6-1.2 1.6-.8 0-1.2-.7-1.2-1.8-1.1 1.2-1.9 2.9-1.9 4.9 0 3 2.2 5.2 5.4 5.2Z" /></svg>
    case 'clock':
      return <svg {...common}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3.2 2" /></svg>
    case 'lock':
      return <svg {...common}><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7" /></svg>
    case 'unlock':
      return <svg {...common}><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.2 10.5V7.5a3.8 3.8 0 0 1 7.2-1.5" /></svg>
    case 'search':
      return <svg {...common}><circle cx="11" cy="11" r="6.8" /><path d="m20 20-4.2-4.2" /></svg>
    case 'download':
      return <svg {...common}><path d="M12 4v11M7.8 11.2 12 15.4l4.2-4.2M4.5 19.5h15" /></svg>
    case 'upload':
      return <svg {...common}><path d="M12 15.5v-11M7.8 8.2 12 4l4.2 4.2M4.5 19.5h15" /></svg>
    case 'chevronLeft':
      return <svg {...common}><path d="m14.5 6-6 6 6 6" /></svg>
    case 'chevronRight':
      return <svg {...common}><path d="m9.5 6 6 6-6 6" /></svg>
    case 'star':
      return <svg {...common}><path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.8 6.9 19.5l1-5.7-4.1-4 5.7-.8L12 3.8Z" /></svg>
    case 'water':
      return <svg {...common}><path d="M12 3.5c-3.8 4.8-6 8-6 11.2a6 6 0 0 0 12 0c0-3.2-2.2-6.4-6-11.2Z" /></svg>
    case 'mapPin':
      return <svg {...common}><path d="M12 21s-6.5-5.6-6.5-10.8a6.5 6.5 0 1 1 13 0C18.5 15.4 12 21 12 21Z" /><circle cx="12" cy="10.2" r="2.2" /></svg>
    case 'play':
      return <svg {...common}><path d="M8 5.5 18.5 12 8 18.5V5.5Z" /></svg>
    case 'pause':
      return <svg {...common}><path d="M9.2 5.8v12.4M14.8 5.8v12.4" /></svg>
    case 'reset':
      return <svg {...common}><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.2 4.4v4.2h4.2" /></svg>
    case 'alert':
      return <svg {...common}><path d="M12 4 3.2 19.5h17.6L12 4Z" /><path d="M12 10v4.2M12 17.2h.01" /></svg>
    case 'sparkles':
      return <svg {...common}><path d="m9 4 1.4 3.6L14 9l-3.6 1.4L9 14l-1.4-3.6L4 9l3.6-1.4L9 4Z" /><path d="m17.5 13.5.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z" /></svg>
    case 'back':
      return <svg {...common}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
    case 'bell':
      return <svg {...common}><path d="M6 9.5a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5Z" /><path d="M10 19a2 2 0 0 0 4 0" /></svg>
    case 'shield':
      return <svg {...common}><path d="M12 3 5 6v5.5c0 4.6 3 8.6 7 9.8 4-1.2 7-5.2 7-9.8V6l-7-3Z" /></svg>
    case 'trophy':
      return <svg {...common}><path d="M7 4h10v4a5 5 0 0 1-10 0V4Z" /><path d="M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17M12 13v4M8.5 20h7" /></svg>
    case 'more':
      return <svg {...common}><circle cx="6" cy="12" r="1.4" fill="currentColor" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /><circle cx="18" cy="12" r="1.4" fill="currentColor" /></svg>
    case 'cart':
      return <svg {...common}><circle cx="9" cy="19.5" r="1.4" /><circle cx="17.5" cy="19.5" r="1.4" /><path d="M3 4.5h2.4l2.2 10.5h10.6l2-7.5H6.2" /></svg>
    case 'helm':
      return <svg {...common}><path d="M5 13a7 7 0 0 1 14 0v5l-3.5-1.5L12 18.5l-3.5-2L5 18v-5Z" /><path d="M9 13h6M12 6V4" /></svg>
    case 'armor':
      return <svg {...common}><path d="m8 4 4 2 4-2 4 3-2 4v9H6v-9L4 7l4-3Z" /><path d="M12 6v14M8.5 11h7" /></svg>
    case 'bolt':
      return <svg {...common}><path d="M13 2.5 5.5 13h5.5l-1 8.5L18.5 11H13l0-8.5Z" /></svg>
    case 'sun':
      return <svg {...common}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" /></svg>
    case 'moon':
      return <svg {...common}><path d="M20.2 14.8A8.2 8.2 0 0 1 9.2 3.8a8.2 8.2 0 1 0 11 11Z" /></svg>
    case 'command':
      return <svg {...common}><path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 0 0 0-6Z" /></svg>
    case 'arrowUpRight':
      return <svg {...common}><path d="M7 17 17 7M9 7h8v8" /></svg>
    case 'scale':
      return <svg {...common}><rect x="4" y="4" width="16" height="16" rx="3.5" /><path d="M8.5 9.5a4.8 4.8 0 0 1 7 0M12 11.5l1.8-2.2" /></svg>
    case 'battle':
      return <svg {...common}><path d="m14.5 17.5-11-11V3.5h3l11 11M13 19l6-6M16 16l4 4M19 21l2-2" /><path d="m9.5 17.5 11-11V3.5h-3l-11 11M11 19l-6-6M8 16l-4 4M5 21l-2-2" /></svg>
    case 'qr':
      return <svg {...common}><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 18.5h1.5M18.5 14v1.5" /></svg>
    case 'barcode':
      return <svg {...common}><path d="M4 6v12M7.5 6v12M10.5 6v12M14 6v12M17 6v12M20 6v12" /><path d="M2.5 9V5.5A1.5 1.5 0 0 1 4 4h2.5M21.5 9V5.5A1.5 1.5 0 0 0 20 4h-2.5M2.5 15v3.5A1.5 1.5 0 0 0 4 20h2.5M21.5 15v3.5A1.5 1.5 0 0 1 20 20h-2.5" /></svg>
    case 'user':
      return <svg {...common}><circle cx="12" cy="8.2" r="3.6" /><path d="M5 19.5a7 7 0 0 1 14 0" /></svg>
  }
}

/**
 * Renders the uploaded AETHER 4-point celestial star mark with optical blending
 * so its black canvas dissolves naturally on dark surfaces and sits inside a
 * precision obsidian enamel medallion on light surfaces.
 */
export function AetherLogoMark({ size = 30 }: { size?: number }) {
  return (
    <span
      className="ae-logo-wrap"
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(7, Math.round(size * 0.24)),
      }}
    >
      <img
        className="ae-logo-img"
        src={aetherSilverLogoUrl}
        alt="AETHER"
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
        }}
      />
    </span>
  )
}
