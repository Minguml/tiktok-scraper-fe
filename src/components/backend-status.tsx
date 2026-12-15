"use client"

import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { usePoll } from "@/hooks/use-poll"
import { api } from "@/lib/api"

/** Header badge: is the backend reachable, and which job is it running. */
export function BackendStatus() {
  const { data, error } = usePoll(api.health, 15_000)

  if (error) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="destructive">Backend offline</Badge>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">{error}</TooltipContent>
      </Tooltip>
    )
  }
  if (!data) return <Badge variant="outline">Checking backend…</Badge>
  if (data.running_job) {
    return (
      <Badge asChild className="border-transparent bg-blue-600 text-white">
        <Link href={`/jobs/${data.running_job}`}>Running job #{data.running_job}</Link>
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className="gap-1.5">
      <span className="size-2 rounded-full bg-emerald-500" />
      Backend online
    </Badge>
  )
}
