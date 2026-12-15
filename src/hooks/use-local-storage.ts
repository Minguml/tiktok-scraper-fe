"use client"

import { useCallback, useMemo, useSyncExternalStore } from "react"

// Same-tab updates don't fire the "storage" event, so we send our own.
const LOCAL_EVENT = "local-storage-change"

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange)
  window.addEventListener(LOCAL_EVENT, onChange)
  return () => {
    window.removeEventListener("storage", onChange)
    window.removeEventListener(LOCAL_EVENT, onChange)
  }
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null // storage disabled (private mode etc.)
  }
}

/**
 * Like useState, but the value is kept in localStorage under `key`, so it
 * survives reloads and leaving the page. `initial` is used until something
 * is saved; it must be JSON-serializable.
 */
export function useLocalStorage<T>(key: string, initial: T) {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null, // server render: always the default
  )

  // Keep `initial` stable even if the caller passes a new object each render.
  const initialJson = JSON.stringify(initial)
  const value = useMemo<T>(() => {
    const fallback = JSON.parse(initialJson) as T
    if (raw === null) return fallback
    try {
      const parsed = JSON.parse(raw)
      // Merge objects so newly added settings get their default value.
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && typeof fallback === "object") {
        return { ...fallback, ...parsed }
      }
      return parsed as T
    } catch {
      return fallback
    }
  }, [raw, initialJson])

  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prevRaw = read(key)
      let prev: T
      try {
        prev = prevRaw === null ? (JSON.parse(initialJson) as T) : (JSON.parse(prevRaw) as T)
      } catch {
        prev = JSON.parse(initialJson) as T
      }
      const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next
      try {
        window.localStorage.setItem(key, JSON.stringify(resolved))
      } catch {
        /* storage full or disabled: keep working without persistence */
      }
      window.dispatchEvent(new Event(LOCAL_EVENT))
    },
    [key, initialJson],
  )

  const reset = useCallback(() => {
    try {
      window.localStorage.removeItem(key)
    } catch {}
    window.dispatchEvent(new Event(LOCAL_EVENT))
  }, [key])

  return [value, setValue, reset] as const
}
