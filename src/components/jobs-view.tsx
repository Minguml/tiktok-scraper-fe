"use client"

import { JobsTable } from "@/components/jobs-table"
import { useLiveJobs } from "@/hooks/use-live-jobs"

export function JobsView() {
  const { data, error, loading } = useLiveJobs()
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Jobs</h1>
      <JobsTable tableKey="jobs" jobs={data ?? []} error={error} loading={loading} />
    </div>
  )
}
