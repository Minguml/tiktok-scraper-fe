import { Suspense } from "react"

import { JobsView } from "@/components/jobs-view"
import { Skeleton } from "@/components/ui/skeleton"

export default function JobsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-40 w-full" />}>
      <JobsView />
    </Suspense>
  )
}
