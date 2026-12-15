// Live job updates from the backend (server-sent events via /api/backend/jobs/events).
//
// One EventSource per browser tab, shared by every component that listens.
// It opens when the first listener subscribes and closes when the last one
// leaves. The backend sends a "snapshot" of the latest jobs each time the
// stream (re)connects, then "jobs" messages with only what changed. If the
// backend is down (the proxy answers 502), we retry every few seconds.

import type { Job } from "@/lib/api"

export interface JobEventHandlers {
  /** The latest jobs, sent on every (re)connect. Replaces what you had. */
  onSnapshot?: (jobs: Job[]) => void
  /** Jobs that were created or changed, and ids of deleted jobs. */
  onJobs?: (jobs: Job[], deleted: number[]) => void
}

const URL = "/api/backend/jobs/events"
const RETRY_MS = 5000

const listeners = new Set<JobEventHandlers>()
let source: EventSource | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
let lostConnection = false

function each(fn: (h: JobEventHandlers) => void) {
  for (const h of [...listeners]) {
    try {
      fn(h)
    } catch (e) {
      console.error("[job-events] listener failed", e)
    }
  }
}

function open() {
  if (source || typeof window === "undefined") return
  const es = new EventSource(URL)
  source = es

  es.addEventListener("snapshot", (e) => {
    lostConnection = false
    const { jobs } = JSON.parse((e as MessageEvent<string>).data) as { jobs: Job[] }
    each((h) => h.onSnapshot?.(jobs))
  })
  es.addEventListener("jobs", (e) => {
    const { jobs, deleted } = JSON.parse((e as MessageEvent<string>).data) as { jobs: Job[]; deleted: number[] }
    each((h) => h.onJobs?.(jobs, deleted))
  })
  es.onerror = () => {
    if (!lostConnection) console.warn("[job-events] lost connection to live job updates, retrying")
    lostConnection = true
    // CLOSED means the browser gave up (e.g. backend down, proxy sent 502): retry ourselves.
    if (es.readyState === EventSource.CLOSED) {
      es.close()
      source = null
      if (listeners.size && !retryTimer) {
        retryTimer = setTimeout(() => {
          retryTimer = null
          if (listeners.size) open()
        }, RETRY_MS)
      }
    }
  }
}

function close() {
  if (retryTimer) clearTimeout(retryTimer)
  retryTimer = null
  source?.close()
  source = null
  lostConnection = false
}

/** Listen for job updates. Returns an unsubscribe function. */
export function subscribeJobEvents(handlers: JobEventHandlers): () => void {
  listeners.add(handlers)
  open()
  return () => {
    listeners.delete(handlers)
    if (!listeners.size) close()
  }
}
