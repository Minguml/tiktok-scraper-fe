"use client"

import { useEffect, useRef, useState } from "react"

/**
 * `value`, but changing at most once every `ms` milliseconds (the latest
 * value always arrives at the end). `ms = 0` passes changes straight through.
 */
export function useThrottled<T>(value: T, ms: number): T {
  const [shown, setShown] = useState(value)
  const last = useRef(0)

  useEffect(() => {
    if (Object.is(value, shown)) return
    const wait = ms ? Math.max(0, last.current + ms - Date.now()) : 0
    const t = setTimeout(() => {
      last.current = Date.now()
      setShown(value)
    }, wait)
    return () => clearTimeout(t)
  }, [value, shown, ms])

  return shown
}
