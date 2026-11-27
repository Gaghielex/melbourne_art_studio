import { useCallback, useEffect, useState } from 'react'
import App from './App.jsx'
import GridTool from './GridTool.jsx'
import { ToolDrawer } from './ToolDrawer.jsx'

const fromHash = () => (window.location.hash === '#grid' ? 'grid' : 'mockup')

// Hosts the tools. Each stays mounted once opened (just hidden), so switching
// away from the mockup never loses the pieces you've loaded.
export default function Shell() {
  const [tool, setTool] = useState(fromHash)
  const [visited, setVisited] = useState(() => new Set([fromHash()]))
  const [drawerOpen, setDrawerOpen] = useState(false)

  const select = useCallback((key) => {
    setTool(key)
    setVisited((prev) => (prev.has(key) ? prev : new Set(prev).add(key)))
    setDrawerOpen(false)
    const url = key === 'grid' ? '#grid' : window.location.pathname + window.location.search
    window.history.replaceState(null, '', url)
  }, [])

  useEffect(() => {
    const onHash = () => select(fromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [select])

  const openDrawer = useCallback(() => setDrawerOpen(true), [])
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  return (
    <>
      <div className="tool-pane" hidden={tool !== 'mockup'}>
        <App onOpenTools={openDrawer} />
      </div>
      {visited.has('grid') && (
        <div className="tool-pane" hidden={tool !== 'grid'}>
          <GridTool onOpenTools={openDrawer} />
        </div>
      )}
      <ToolDrawer open={drawerOpen} tool={tool} onSelect={select} onClose={closeDrawer} />
    </>
  )
}
