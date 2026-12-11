import { useEffect, useRef } from 'react'

/** Get Started tile stage: 3 columns matching Figma frame 319:1133 (376x376). */

type Tile = { id: string; label: string; art: string }

const COLUMNS: { id: string; dir: 'up' | 'down'; left: number; pad: number; tiles: Tile[] }[] = [
  {
    id: 'left',
    dir: 'up',
    left: -8,
    pad: 14,
    tiles: [
      { id: 'life', label: 'Life', art: '/assets/categories/life.svg' },
      { id: 'home', label: 'Home', art: '/assets/categories/home.svg' },
      { id: 'pa-l', label: 'P.A.', art: '/assets/categories/pa.svg' },
    ],
  },
  {
    id: 'mid',
    dir: 'down',
    left: 128,
    pad: 34,
    tiles: [
      { id: 'fire', label: 'Fire', art: '/assets/categories/fire.svg' },
      { id: 'health', label: 'Health', art: '/assets/categories/health.svg' },
      { id: 'motor', label: 'Motor', art: '/assets/categories/motor.svg' },
    ],
  },
  {
    id: 'right',
    dir: 'up',
    left: 264,
    pad: 14,
    tiles: [
      { id: 'pa-r', label: 'P.A.', art: '/assets/categories/pa.svg' },
      { id: 'warehouse', label: 'Warehouse', art: '/assets/categories/warehouse.svg' },
      { id: 'travel', label: 'Travel', art: '/assets/categories/travel.svg' },
    ],
  },
]

function TileCard({ tile }: { tile: Tile }) {
  return (
    <div className="w-tile">
      <img src={tile.art} alt="" width={28} height={28} draggable={false} />
      <span>{tile.label}</span>
    </div>
  )
}

function Column({ dir, left, pad, tiles }: { dir: 'up' | 'down'; left: number; pad: number; tiles: Tile[] }) {
  return (
    <div className={`tiles-col tiles-col-${dir}`} style={{ left, paddingTop: pad }}>
      <div className="tiles-col-track">
        {[0, 1].map((copy) => (
          <div className="tiles-col-set" key={copy}>
            {tiles.map((tile) => (
              <TileCard key={tile.id} tile={tile} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function WelcomeTiles() {
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const sync = () => {
      const w = el.clientWidth
      el.style.setProperty('--tiles-scale', String(w > 0 ? w / 376 : 1))
    }
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div className="tiles-wrap" aria-hidden ref={wrapRef}>
      <div className="tiles-sizer" />
      <div className="tiles-stage">
        <img className="tiles-glow" src="/assets/welcome-tiles/glow@2x.png" width={376} height={376} alt="" draggable={false} />
        {COLUMNS.map((col) => (
          <Column key={col.id} dir={col.dir} left={col.left} pad={col.pad} tiles={col.tiles} />
        ))}
        <img className="tiles-veil" src="/assets/welcome-tiles/veil@2x.png" width={376} height={376} alt="" draggable={false} />
        <div className="tiles-fade" />
      </div>
    </div>
  )
}
