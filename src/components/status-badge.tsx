import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import type { JobStatus } from "@/lib/api"

const STYLES: Record<JobStatus, string> = {
  queued: "bg-muted text-muted-foreground",
  running: "bg-blue-600 text-white",
  paused: "bg-amber-500 text-white",
  done: "bg-emerald-600 text-white",
  failed: "bg-destructive text-white",
  cancelled: "bg-muted text-muted-foreground line-through",
}

export function StatusBadge({ status }: { status: JobStatus }) {
  return <Badge className={cn("border-transparent capitalize", STYLES[status])}>{status}</Badge>
}
