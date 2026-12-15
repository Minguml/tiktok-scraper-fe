"use client"

import Link from "next/link"

import { JobsTable } from "@/components/jobs-table"
import { useLiveJobs } from "@/hooks/use-live-jobs"

export function RecentJobs() {
  const { data, error, loading } = useLiveJobs()
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold tracking-tight">Recent jobs</h2>
        <Link href="/jobs" className="text-sm text-muted-foreground hover:underline">
          All jobs →
        </Link>
      </div>
      <JobsTable tableKey="recent-jobs" jobs={(data ?? []).slice(0, 50)} error={error} loading={loading} />
    </section>
  )
}
