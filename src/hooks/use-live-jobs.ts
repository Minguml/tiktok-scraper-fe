"use client"

import { useEffect, useRef, useState } from "react"

import { usePoll } from "@/hooks/use-poll"
import { api, type Job } from "@/lib/api"
import { subscribeJobEvents, type JobEventHandlers } from "@/lib/job-events"

/** Subscribe to live job updates for as long as the component is mounted. */
export function useJobEvents(handlers: JobEventHandlers) {
  const ref = useRef(handlers)
  useEffect(() => {
    ref.current = handlers
  })
  useEffect(
    () =>
      subscribeJobEvents({
        onSnapshot: (jobs) => ref.current.onSnapshot?.(jobs),
        onJobs: (jobs, deleted) => ref.current.onJobs?.(jobs, deleted),
      }),
    [],
  )
}

const newestFirst = (a: Job, b: Job) => b.id - a.id

function merge(jobs: Job[], changed: Job[], deleted: number[]): Job[] {
  const byId = new Map(jobs.map((j) => [j.id, j]))
  for (const j of changed) byId.set(j.id, j)
  for (const id of deleted) byId.delete(id)
  return [...byId.values()].sort(newestFirst)
}

/**
 * The jobs list, loaded once and then kept up to date from server-sent events:
 * new jobs appear, status and progress change in place, deleted jobs
 * disappear. No polling.
 */
export function useLiveJobs() {
  const { data, error, loading, refresh } = usePoll(() => api.jobs(), null)
  // Live changes on top of the last loaded list. `base` says which load they belong to.
  const [live, setLive] = useState<{ base: Job[] | null; jobs: Job[] }>({ base: null, jobs: [] })
  const dataRef = useRef(data)
  useEffect(() => {
    dataRef.current = data
  })

  const edit = (fn: (jobs: Job[]) => Job[]) =>
    setLive((s) => {
      const base = dataRef.current
      if (!base) return s
      return { base, jobs: fn(s.base === base ? s.jobs : base) }
    })

  useJobEvents({
    // The snapshot only holds the latest 100 jobs, so merge it instead of replacing.
    onSnapshot: (jobs) => edit((current) => merge(current, jobs, [])),
    onJobs: (jobs, deleted) => edit((current) => merge(current, jobs, deleted)),
  })

  const jobs = data && live.base === data ? live.jobs : data
  return { data: jobs, error, loading, refresh }
}

/** One job, kept up to date from server-sent events. `deleted` turns true if it goes away. */
export function useLiveJob(jobId: number) {
  const { data, error, refresh } = usePoll(() => api.job(jobId), null, [jobId])
  const [live, setLive] = useState<{ base: Job | null; job: Job | null; deleted: boolean }>({
    base: null,
    job: null,
    deleted: false,
  })
  const dataRef = useRef(data)
  useEffect(() => {
    dataRef.current = data
  })

  const take = (jobs: Job[], deleted: number[] = []) => {
    const base = dataRef.current
    if (!base) return
    const job = jobs.find((j) => j.id === jobId)
    if (job) setLive({ base, job, deleted: false })
    else if (deleted.includes(jobId)) setLive((s) => ({ base, job: s.base === base ? s.job : base, deleted: true }))
  }

  useJobEvents({ onSnapshot: (jobs) => take(jobs), onJobs: take })

  const current = data && live.base === data
  return { data: current ? live.job : data, deleted: current && live.deleted, error, refresh }
}
