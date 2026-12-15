"use client"

import { useCallback, useEffect, useRef, useState } from "react"

interface State<T> {
  key: string
  data: T | null
  error: string | null
}

/**
 * Load data and optionally keep refreshing it every `intervalMs`.
 * Pass `intervalMs = null` to stop polling.
 * `deps` works like an effect's dependency list: when it changes, the data
 * is reloaded and stale results from the old deps are ignored.
 * `refreshOn`: when this value changes, reload in the background while
 * keeping the current data on screen (no loading flash).
 */
export function usePoll<T>(
  load: () => Promise<T>,
  intervalMs: number | null,
  deps: unknown[] = [],
  refreshOn?: unknown,
) {
  const key = JSON.stringify(deps)
  const [state, setState] = useState<State<T>>({ key, data: null, error: null })
  const loadRef = useRef(load)
  const keyRef = useRef(key)

  useEffect(() => {
    loadRef.current = load
    keyRef.current = key
  })

  const refresh = useCallback(async () => {
    const k = keyRef.current
    try {
      const data = await loadRef.current()
      if (keyRef.current === k) setState({ key: k, data, error: null })
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e)
      if (keyRef.current === k) setState((s) => ({ key: k, data: s.key === k ? s.data : null, error }))
    }
  }, [])

  useEffect(() => {
    keyRef.current = key
    refresh()
  }, [key, refresh])

  const firstRefreshOn = useRef(true)
  useEffect(() => {
    if (firstRefreshOn.current) {
      firstRefreshOn.current = false
      return
    }
    refresh()
  }, [refreshOn, refresh])

  useEffect(() => {
    if (intervalMs === null) return
    const t = setInterval(refresh, intervalMs)
    return () => clearInterval(t)
  }, [intervalMs, refresh])

  const current = state.key === key
  const data = current ? state.data : null
  const error = current ? state.error : null
  return { data, error, loading: data === null && error === null, refresh }
}
