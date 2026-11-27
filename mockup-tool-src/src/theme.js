import { useSyncExternalStore } from 'react'

// One theme shared by every tool, so switching tools keeps light/dark in sync.
let theme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
const listeners = new Set()
document.documentElement.dataset.theme = theme

export function setTheme(next) {
  const value = typeof next === 'function' ? next(theme) : next
  if (value === theme) return
  theme = value
  document.documentElement.dataset.theme = value
  listeners.forEach((fn) => fn())
}

export function useTheme() {
  const current = useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => theme,
  )
  return [current, setTheme]
}
