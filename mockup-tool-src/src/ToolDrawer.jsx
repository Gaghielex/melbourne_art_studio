import { useEffect, useRef } from 'react'

export const TOOLS = [
  {
    key: 'mockup',
    label: 'Artwork Mockup',
    description: 'Place your artwork on a wall, in a frame, and export it.',
    icon: 'fa-image',
  },
  {
    key: 'grid',
    label: 'Grid Tool',
    description: 'Lay a grid over a reference image to transfer it to paper.',
    icon: 'fa-table-cells',
  },
]

// The header button that opens the tool switcher.
export function ToolsButton({ onClick }) {
  return (
    <button
      type="button"
      className="theme-toggle tools-btn"
      aria-label="Switch tool"
      title="Switch tool"
      onClick={onClick}
    >
      <i className="fa-solid fa-grip" aria-hidden="true" />
    </button>
  )
}

// Side panel for switching between tools.
export function ToolDrawer({ open, tool, onSelect, onClose }) {
  const closeRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    closeRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <div className={'tool-drawer-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="tool-drawer-backdrop" onClick={onClose} />
      <aside className="tool-drawer" role="dialog" aria-label="Tools" inert={!open}>
        <div className="tool-drawer-head">
          <h2 className="tool-drawer-title">Tools</h2>
          <button ref={closeRef} type="button" className="picker-close" aria-label="Close" onClick={onClose}>
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>
        <nav className="tool-list" aria-label="Tools">
          {TOOLS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={'tool-item' + (tool === t.key ? ' active' : '')}
              aria-current={tool === t.key ? 'page' : undefined}
              onClick={() => onSelect(t.key)}
            >
              <span className="tool-item-icon">
                <i className={`fa-solid ${t.icon}`} aria-hidden="true" />
              </span>
              <span className="tool-item-text">
                <span className="tool-item-name">{t.label}</span>
                <span className="tool-item-desc">{t.description}</span>
              </span>
              {tool === t.key && <i className="fa-solid fa-check tool-item-check" aria-hidden="true" />}
            </button>
          ))}
        </nav>
        <a className="tool-drawer-foot" href="https://melbourneartstudio.com/">
          <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true" /> melbourneartstudio.com
        </a>
      </aside>
    </div>
  )
}
