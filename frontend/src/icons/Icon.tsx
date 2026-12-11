import type { CSSProperties } from 'react'
import { SOLAR, type SolarIconName } from './solar.gen'

export type { SolarIconName }

/**
 * The only way to draw an icon in Insurewise. Solar icon set, Bold and Linear styles only.
 * Convention: "-linear" for default/inactive, "-bold" for active/selected.
 * Pass the full Solar name as a string literal (e.g. "home-2-linear") so scripts/solar-icons.mjs can bundle it.
 */
export function Icon({ name, size = 20, className, style, title }: {
  name: SolarIconName
  size?: number
  className?: string
  style?: CSSProperties
  title?: string
}) {
  const d = SOLAR[name]
  const label = title ? `<title>${title.replace(/[<&>]/g, '')}</title>` : ''
  return (
    <svg
      className={`solar-icon${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox={`0 0 ${d.w} ${d.h}`}
      style={style}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
      data-icon={name}
      dangerouslySetInnerHTML={{ __html: label + d.body }}
    />
  )
}
