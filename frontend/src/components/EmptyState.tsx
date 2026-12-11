import type { ReactNode, SVGProps } from 'react'

export type EmptyIllustration =
  | 'clients'
  | 'search'
  | 'renewals'
  | 'policies'
  | 'notifications'
  | 'reminders'
  | 'resources'
  | 'families'
  | 'agencies'
  | 'reports'
  | 'missing'

type Props = {
  illustration: EmptyIllustration
  title: string
  children?: ReactNode
  action?: { label: string; onClick: () => void }
  secondaryAction?: { label: string; onClick: () => void }
  compact?: boolean
}

const ILLU: Record<EmptyIllustration, (p: SVGProps<SVGSVGElement>) => JSX.Element> = {
  clients: IlluClients,
  search: IlluSearch,
  renewals: IlluRenewals,
  policies: IlluPolicies,
  notifications: IlluNotifications,
  reminders: IlluReminders,
  resources: IlluResources,
  families: IlluFamilies,
  agencies: IlluAgencies,
  reports: IlluReports,
  missing: IlluMissing,
}

export function EmptyState({ illustration, title, children, action, secondaryAction, compact }: Props) {
  const Illu = ILLU[illustration]
  return (
    <div className={`empty-state${compact ? ' compact' : ''}`}>
      <Illu className="empty-illu" aria-hidden="true" />
      <h2 className="empty-title">{title}</h2>
      {children && <p className="empty-copy">{children}</p>}
      {action && (
        <button type="button" className="empty-cta" onClick={action.onClick}>
          {action.label}
        </button>
      )}
      {secondaryAction && (
        <button type="button" className="empty-cta" onClick={secondaryAction.onClick}>
          {secondaryAction.label}
        </button>
      )}
    </div>
  )
}

function Frame({ children, ...rest }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 240 180" width="200" height="150" fill="none" {...rest}>
      <ellipse cx="120" cy="164" rx="58" ry="7" fill="#000" opacity="0.06" />
      <path d="M74 168h92" stroke="#E0E0E0" strokeWidth="1.5" strokeLinecap="round" />
      {children}
    </svg>
  )
}

function IlluClients(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      <path d="M40 78h16M36 90h14M42 102h12" stroke="#D5D5D5" strokeWidth="2" strokeLinecap="round" />
      <rect x="50" y="64" width="144" height="92" rx="14" fill="#C6C6C6" />
      <rect x="62" y="46" width="54" height="26" rx="8" fill="#0070FA" />
      <rect x="50" y="70" width="144" height="86" rx="14" fill="#DEDEDE" />
      <rect x="62" y="84" width="120" height="58" rx="8" fill="#D0D0D0" />
      <g transform="rotate(-10 132 98)">
        <rect x="88" y="64" width="96" height="70" rx="10" fill="#fff" stroke="#E8E8E8" />
        <circle cx="116" cy="96" r="13" fill="#E8F2FF" />
        <circle cx="116" cy="91" r="5" fill="#7AA8E0" />
        <path d="M104 108c2.2-8.5 21.8-8.5 24 0" stroke="#7AA8E0" strokeWidth="3.2" strokeLinecap="round" />
        <rect x="136" y="88" width="36" height="5.5" rx="2.75" fill="#D6D6D6" />
        <rect x="136" y="100" width="26" height="4.5" rx="2.25" fill="#E6E6E6" />
      </g>
      <circle cx="176" cy="148" r="15" fill="#32DA82" />
      <path d="M176 141.5v13M169.5 148h13" stroke="#fff" strokeWidth="2.25" strokeLinecap="round" />
    </Frame>
  )
}

function IlluSearch(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      <rect x="42" y="40" width="100" height="118" rx="12" fill="#C8C8C8" />
      <rect x="42" y="36" width="100" height="118" rx="12" fill="#E8E8E8" />
      <path d="M122 36h8a12 12 0 0 1 12 12v8L122 36Z" fill="#D0D0D0" />
      <path d="M122 36v10a10 10 0 0 0 10 10h10L122 36Z" fill="#F2F2F2" />
      <rect x="58" y="72" width="66" height="6" rx="3" fill="#D4D4D4" />
      <rect x="58" y="88" width="66" height="6" rx="3" fill="#D4D4D4" />
      <rect x="58" y="104" width="46" height="6" rx="3" fill="#DDDDDD" />
      <rect x="58" y="120" width="56" height="5" rx="2.5" fill="none" stroke="#D0D0D0" strokeWidth="1.5" strokeDasharray="4 3" />
      <rect x="168" y="126" width="13" height="40" rx="6.5" fill="#B0B0B0" transform="rotate(42 174.5 146)" />
      <circle cx="150" cy="108" r="34" fill="#F4F8FF" stroke="#C0C0C0" strokeWidth="8" />
      <circle cx="150" cy="108" r="22" fill="none" stroke="#E3EEFB" strokeWidth="1.5" />
      <path d="M134 96a16 16 0 0 1 20-13" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </Frame>
  )
}

function IlluRenewals(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      <rect x="96" y="28" width="9" height="18" rx="4.5" fill="#C0C0C0" />
      <rect x="135" y="28" width="9" height="18" rx="4.5" fill="#C0C0C0" />
      <rect x="66" y="44" width="108" height="112" rx="16" fill="#C8C8C8" />
      <rect x="66" y="40" width="108" height="112" rx="16" fill="#E8E8E8" />
      <path d="M82 40h76a16 16 0 0 1 16 16v22H66V56A16 16 0 0 1 82 40Z" fill="#0070FA" />
      <rect x="96" y="32" width="9" height="14" rx="4.5" fill="#E8E8E8" />
      <rect x="135" y="32" width="9" height="14" rx="4.5" fill="#E8E8E8" />
      <g fill="#D6E8FF">
        <rect x="80" y="66" width="8" height="3" rx="1.5" />
        <rect x="93" y="66" width="8" height="3" rx="1.5" />
        <rect x="106" y="66" width="8" height="3" rx="1.5" />
        <rect x="119" y="66" width="8" height="3" rx="1.5" />
        <rect x="132" y="66" width="8" height="3" rx="1.5" />
        <rect x="145" y="66" width="8" height="3" rx="1.5" />
        <rect x="158" y="66" width="8" height="3" rx="1.5" />
      </g>
      <g fill="#D4D4D4">
        <rect x="80" y="84" width="8" height="8" rx="2" />
        <rect x="93" y="84" width="8" height="8" rx="2" />
        <rect x="106" y="84" width="8" height="8" rx="2" />
        <rect x="119" y="84" width="8" height="8" rx="2" />
        <rect x="132" y="84" width="8" height="8" rx="2" />
        <rect x="145" y="84" width="8" height="8" rx="2" />
        <rect x="158" y="84" width="8" height="8" rx="2" />
        <rect x="80" y="100" width="8" height="8" rx="2" />
        <rect x="93" y="100" width="8" height="8" rx="2" />
        <rect x="106" y="100" width="8" height="8" rx="2" />
        <rect x="119" y="100" width="8" height="8" rx="2" />
        <rect x="132" y="100" width="8" height="8" rx="2" />
        <rect x="145" y="100" width="8" height="8" rx="2" />
        <rect x="158" y="100" width="8" height="8" rx="2" />
        <rect x="80" y="116" width="8" height="8" rx="2" />
        <rect x="93" y="116" width="8" height="8" rx="2" />
        <rect x="106" y="116" width="8" height="8" rx="2" />
        <rect x="119" y="116" width="8" height="8" rx="2" />
        <rect x="132" y="116" width="8" height="8" rx="2" />
        <rect x="145" y="116" width="8" height="8" rx="2" />
        <rect x="158" y="116" width="8" height="8" rx="2" />
      </g>
      <rect x="106" y="100" width="8" height="8" rx="2" fill="#D6E8FF" />
      <circle cx="168" cy="144" r="15" fill="#32DA82" />
      <path d="M161.5 144.2 166.2 149l8.6-10" stroke="#fff" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
    </Frame>
  )
}

function IlluPolicies(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      <g transform="rotate(-8 78 100)">
        <rect x="28" y="40" width="88" height="112" rx="10" fill="#C8C8C8" />
        <rect x="28" y="36" width="88" height="112" rx="10" fill="#E8E8E8" />
        <path d="M98 36h8a10 10 0 0 1 10 10v8L98 36Z" fill="#D0D0D0" />
        <path d="M98 36v8a8 8 0 0 0 8 8h8L98 36Z" fill="#F2F2F2" />
        <rect x="42" y="70" width="56" height="5.5" rx="2.75" fill="#D4D4D4" />
        <rect x="42" y="84" width="56" height="5.5" rx="2.75" fill="#D4D4D4" />
        <rect x="42" y="98" width="36" height="5.5" rx="2.75" fill="#DDDDDD" />
      </g>
      <path d="M128 36.5c18 6.5 40 8.5 48 9.5v62c0 26-22 44.5-48 56.5-26-12-48-30.5-48-56.5v-62c8-1 30-3 48-9.5Z" fill="#C8C8C8" />
      <path d="M128 34c18 6.5 40 8.5 48 9.5v62c0 26-22 44.5-48 56.5-26-12-48-30.5-48-56.5v-62c8-1 30-3 48-9.5Z" fill="#EEF3F8" />
      <path d="M128 34c18 6.5 40 8.5 48 9.5V64c-14-2.2-32-6.2-48-12.2C112 57.8 94 61.8 80 64V43.5c8-1 30-3 48-9.5Z" fill="#0070FA" />
      <path d="M128 72c12 4 28 5.5 34 6.2V106c0 16-16 28-34 36.5-18-8.5-34-20.5-34-36.5V78.2C100 77.5 116 76 128 72Z" fill="#fff" stroke="#DCE3EA" strokeWidth="1.5" />
      <circle cx="168" cy="148" r="15" fill="#32DA82" />
      <path d="M168 141.5v13M161.5 148h13" stroke="#fff" strokeWidth="2.25" strokeLinecap="round" />
    </Frame>
  )
}

function IlluNotifications(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      <rect x="112" y="118" width="16" height="46" rx="3" fill="#C0C0C0" />
      <rect x="106" y="158" width="28" height="6" rx="2" fill="#D0D0D0" />
      <rect x="68" y="60" width="104" height="66" rx="14" fill="#C8C8C8" />
      <rect x="68" y="54" width="104" height="66" rx="14" fill="#DEDEDE" />
      <rect x="88" y="76" width="64" height="10" rx="5" fill="#C0C0C0" />
      <rect x="90" y="78" width="60" height="6" rx="3" fill="#B0B0B0" />
      <path d="M86 108h68" stroke="#C8C8C8" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="170" y="72" width="16" height="5" rx="2.5" fill="#B0B0B0" />
      <circle cx="172.5" cy="74.5" r="3.2" fill="#A0A0A0" />
      <rect x="180" y="72" width="10" height="28" rx="2.5" fill="#0070FA" />
      <g transform="translate(44 118) rotate(-8)">
        <rect width="36" height="24" rx="3" fill="#F4F4F4" stroke="#D8D8D8" />
        <path d="M1.5 3.5 18 14 34.5 3.5" stroke="#32DA82" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <circle cx="76" cy="56" r="14" fill="#32DA82" />
      <path d="M69.8 56.2 74.2 60.8l8.4-9.4" stroke="#fff" strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round" />
    </Frame>
  )
}

function IlluReminders(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      <rect x="62" y="44" width="100" height="116" rx="14" fill="#C8C8C8" />
      <rect x="62" y="40" width="100" height="116" rx="14" fill="#E8E8E8" />
      <path d="M76 40h72a14 14 0 0 1 14 14v16H62V54A14 14 0 0 1 76 40Z" fill="#0070FA" />
      <circle cx="90" cy="56" r="5" fill="#D6E8FF" />
      <circle cx="134" cy="56" r="5" fill="#D6E8FF" />
      <rect x="78" y="86" width="68" height="6" rx="3" fill="#D4D4D4" />
      <rect x="78" y="102" width="68" height="6" rx="3" fill="#D4D4D4" />
      <rect x="78" y="118" width="44" height="6" rx="3" fill="#DDDDDD" />
      {/* bell accent */}
      <g transform="translate(148 96)">
        <path d="M28.7 16.2V15.3C28.7 9.6 24.4 5 19 5s-9.7 4.6-9.7 10.3v.9c0 1.2-.3 2.4-1 3.4L6.8 22.1c-1.4 2.2-.3 5.2 2.2 5.9 6.4 1.8 13.2 1.8 19.6 0 2.5-.7 3.6-3.7 2.2-5.9l-1.5-2.4c-.7-1-.1-2.2-1-3.4Z" stroke="#B8B8B8" strokeWidth="0" fill="#DEDEDE" />
        <path d="M19 5c5.4 0 9.7 4.6 9.7 10.3v.9c0 1.2.3 2.4 1 3.4l1.5 2.4c1.4 2.2.3 5.2-2.2 5.9-6.4 1.8-13.2 1.8-19.6 0-2.5-.7-3.6-3.7-2.2-5.9l1.5-2.4c.7-1 1-2.2 1-3.4v-.9C9.3 9.6 13.6 5 19 5Z" fill="#E8E8E8" stroke="#C8C8C8" strokeWidth="1.5" />
        <path d="M14 29.5c.9 2.4 3.3 4 6 4s5.1-1.6 6-4" stroke="#C0C0C0" strokeWidth="1.5" strokeLinecap="round" fill="none" />
      </g>
      <circle cx="176" cy="148" r="15" fill="#32DA82" />
      <path d="M176 141.5v13M169.5 148h13" stroke="#fff" strokeWidth="2.25" strokeLinecap="round" />
    </Frame>
  )
}

function IlluResources(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      {/* back file */}
      <g transform="rotate(-8 86 96)">
        <rect x="46" y="40" width="92" height="112" rx="10" fill="#C8C8C8" />
        <rect x="46" y="36" width="92" height="112" rx="10" fill="#D8D8D8" />
      </g>
      {/* front file */}
      <g transform="rotate(6 130 108)">
        <rect x="86" y="50" width="96" height="116" rx="12" fill="#C4C4C4" />
        <rect x="86" y="46" width="96" height="116" rx="12" fill="#E8E8E8" />
        <rect x="86" y="46" width="96" height="22" rx="12" fill="#0070FA" />
        <rect x="86" y="58" width="96" height="10" fill="#0070FA" />
        <rect x="102" y="86" width="64" height="6" rx="3" fill="#D4D4D4" />
        <rect x="102" y="102" width="64" height="6" rx="3" fill="#D4D4D4" />
        <rect x="102" y="118" width="44" height="6" rx="3" fill="#DDDDDD" />
      </g>
      <circle cx="176" cy="148" r="15" fill="#32DA82" />
      <path d="M176 141.5v13M169.5 148h13" stroke="#fff" strokeWidth="2.25" strokeLinecap="round" />
    </Frame>
  )
}

function IlluFamilies(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      {/* back card */}
      <g transform="rotate(-12 96 100)">
        <rect x="48" y="58" width="92" height="72" rx="10" fill="#C8C8C8" />
        <rect x="48" y="54" width="92" height="72" rx="10" fill="#E4E4E4" />
        <circle cx="76" cy="88" r="12" fill="#E8F8F0" />
        <circle cx="76" cy="84" r="4.5" fill="#5BBF8C" />
        <path d="M65 100c2-8 20-8 22 0" stroke="#5BBF8C" strokeWidth="3" strokeLinecap="round" />
        <rect x="96" y="80" width="30" height="5" rx="2.5" fill="#D0D0D0" />
        <rect x="96" y="92" width="22" height="4" rx="2" fill="#DCDCDC" />
      </g>
      {/* front card */}
      <g transform="rotate(8 148 108)">
        <rect x="102" y="64" width="96" height="76" rx="10" fill="#fff" stroke="#E8E8E8" />
        <circle cx="130" cy="100" r="13" fill="#E8F2FF" />
        <circle cx="130" cy="95" r="5" fill="#7AA8E0" />
        <path d="M118 112c2.2-8.5 21.8-8.5 24 0" stroke="#7AA8E0" strokeWidth="3.2" strokeLinecap="round" />
        <rect x="150" y="92" width="34" height="5.5" rx="2.75" fill="#D6D6D6" />
        <rect x="150" y="104" width="24" height="4.5" rx="2.25" fill="#E6E6E6" />
      </g>
      <circle cx="176" cy="148" r="15" fill="#32DA82" />
      <path d="M176 141.5v13M169.5 148h13" stroke="#fff" strokeWidth="2.25" strokeLinecap="round" />
    </Frame>
  )
}

function IlluAgencies(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      <rect x="70" y="70" width="100" height="90" rx="8" fill="#C8C8C8" />
      <rect x="70" y="66" width="100" height="90" rx="8" fill="#E4E4E4" />
      <path d="M62 80l58-36 58 36" fill="#0070FA" />
      <path d="M76 72l52-32 52 32v8L128 48 76 80V72Z" fill="#0070FA" />
      {/* windows */}
      <g fill="#F4F8FF">
        <rect x="86" y="92" width="16" height="14" rx="2" />
        <rect x="112" y="92" width="16" height="14" rx="2" />
        <rect x="138" y="92" width="16" height="14" rx="2" />
        <rect x="86" y="114" width="16" height="14" rx="2" />
        <rect x="138" y="114" width="16" height="14" rx="2" />
      </g>
      <rect x="110" y="114" width="20" height="42" rx="3" fill="#D0D0D0" />
      <circle cx="176" cy="148" r="15" fill="#32DA82" />
      <path d="M176 141.5v13M169.5 148h13" stroke="#fff" strokeWidth="2.25" strokeLinecap="round" />
    </Frame>
  )
}

function IlluReports(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      <rect x="52" y="44" width="136" height="116" rx="16" fill="#C8C8C8" />
      <rect x="52" y="40" width="136" height="116" rx="16" fill="#E8E8E8" />
      {/* empty bars */}
      <rect x="74" y="108" width="18" height="28" rx="4" fill="#D4D4D4" />
      <rect x="104" y="84" width="18" height="52" rx="4" fill="#D4D4D4" />
      <rect x="134" y="70" width="18" height="66" rx="4" fill="#D6E8FF" />
      <rect x="164" y="96" width="18" height="40" rx="4" fill="#D4D4D4" />
      <path d="M70 136h116" stroke="#D0D0D0" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="176" cy="148" r="15" fill="#32DA82" />
      <path d="M176 141.5v13M169.5 148h13" stroke="#fff" strokeWidth="2.25" strokeLinecap="round" />
    </Frame>
  )
}

function IlluMissing(props: SVGProps<SVGSVGElement>) {
  return (
    <Frame {...props}>
      <rect x="62" y="40" width="116" height="120" rx="16" fill="#C8C8C8" />
      <rect x="62" y="36" width="116" height="120" rx="16" fill="#E8E8E8" />
      <circle cx="120" cy="86" r="22" fill="#EEF3F8" stroke="#D5DCE3" strokeWidth="1.5" strokeDasharray="4 3" />
      <circle cx="120" cy="79" r="7" fill="#C5D0DB" />
      <path d="M104 102c4-12 28-12 32 0" stroke="#C5D0DB" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="88" y="122" width="64" height="6" rx="3" fill="#D4D4D4" />
      <rect x="98" y="136" width="44" height="5" rx="2.5" fill="#DDDDDD" />
    </Frame>
  )
}
