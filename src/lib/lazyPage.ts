import { lazy, type ComponentType } from 'react'

const KEY = 'goose.chunkReload'

/**
 * React.lazy for a page. After a new deploy, a phone that kept the old page
 * open asks for code files that no longer exist; reload once to get the new
 * version instead of showing an error.
 */
export function lazyPage<T extends ComponentType>(load: () => Promise<T>) {
  return lazy(async () => {
    try {
      const mod = await load()
      try {
        sessionStorage.removeItem(KEY)
      } catch {
        /* storage unavailable */
      }
      return { default: mod }
    } catch (e) {
      let reloaded = false
      try {
        reloaded = sessionStorage.getItem(KEY) === '1'
        if (!reloaded) sessionStorage.setItem(KEY, '1')
      } catch {
        reloaded = true
      }
      if (!reloaded) {
        window.location.reload()
        return new Promise<never>(() => {})
      }
      throw e
    }
  })
}
