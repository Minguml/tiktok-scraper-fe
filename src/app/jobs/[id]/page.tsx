import { Suspense } from "react"

import { JobView } from "@/components/job-view"
import { Skeleton } from "@/components/ui/skeleton"

export default function JobPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <JobView />
    </Suspense>
  )
}
