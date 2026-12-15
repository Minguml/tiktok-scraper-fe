"use client"

import { useState } from "react"

import { useLocalStorage } from "@/hooks/use-local-storage"

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const
export const DEFAULT_PAGE_SIZE = 25

/**
 * Page + rows-per-page state for one table.
 *
 * Rows per page is saved in localStorage per `tableKey` (e.g. "jobs",
 * "videos"), so every table remembers its own choice. The current page is not
 * saved and resets to the first page when the page size changes or when
 * `resetKey` changes (e.g. a different job or search).
 */
export function usePagination(tableKey: string, resetKey: unknown = null) {
  const [pageSize, setPageSizeStored] = useLocalStorage<number>(`pageSize:${tableKey}`, DEFAULT_PAGE_SIZE)
  const [state, setState] = useState({ page: 0, resetKey: JSON.stringify(resetKey), pageSize })

  // Derive "back to page 1" without an effect when inputs change.
  const currentKey = JSON.stringify(resetKey)
  const page = state.resetKey === currentKey && state.pageSize === pageSize ? state.page : 0

  return {
    page,
    pageSize,
    offset: page * pageSize,
    setPage: (p: number) => setState({ page: Math.max(0, p), resetKey: currentKey, pageSize }),
    setPageSize: (size: number) => {
      setPageSizeStored(size)
      setState({ page: 0, resetKey: currentKey, pageSize: size })
    },
  }
}
