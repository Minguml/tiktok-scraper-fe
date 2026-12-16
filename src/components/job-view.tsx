"use client"

import { DownloadIcon } from "lucide-react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { ClaudeAnalysis } from "@/components/claude-analysis"
import { CommentsTable } from "@/components/comments-table"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { StatusBadge } from "@/components/status-badge"
import { VideosTable } from "@/components/videos-table"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useLiveJob } from "@/hooks/use-live-jobs"
import { useThrottled } from "@/hooks/use-throttled"
import { api, type Job } from "@/lib/api"
import { errorText, formatNumber, formatTime, jobTitle, SOURCE_LABEL } from "@/lib/format"

const LIVE: Job["status"][] = ["queued", "running"]

/** Errors that mean the TikTok session needs a new login. */
const LOGIN_ERROR = /log ?in|session|account|captcha|verify|Could not start TikTok/i

function statusText(job: Job): string {
  switch (job.status) {
    case "queued":
      return "Waiting for the current job to finish."
    case "running":
      return job.scanned === 0 ? "Opening the browser and TikTok. This can take a minute." : "Looking at videos…"
    case "paused":
      return "Paused. Resume to carry on where it stopped."
    case "cancelled":
      return "Cancelled. You can still resume it."
    case "failed":
      return "Stopped with an error. Resume to try again from where it stopped."
    case "done":
      return job.finished_at ? `Finished ${formatTime(job.finished_at)}.` : "Finished."
  }
}

/** The filter and limits the job was started with, as label/value rows. */
function filterRows(job: Job): [string, string][] {
  const p = job.params
  const where = [p.match_caption && "caption", p.match_hashtags && "hashtags"].filter(Boolean).join(" and ")
  const rows: [string, string][] = [
    ["Keywords", p.keywords ? `${p.keywords}${where ? ` (in ${where})` : ""}` : "None"],
  ]
  if (p.date_from || p.date_to) rows.push(["Posted", `${p.date_from ?? "any time"} to ${p.date_to ?? "now"}`])
  if (p.min_views !== null) rows.push(["Min views", formatNumber(p.min_views)])
  rows.push(["Look at", `${formatNumber(p.max_videos)} videos`])
  if (p.max_results !== null) rows.push(["Stop after", `${formatNumber(p.max_results)} matches`])
  rows.push(["Comments", p.include_comments ? `Up to ${formatNumber(p.comment_limit)} per video` : "Off"])
  return rows
}

export function JobView() {
  const { id } = useParams<{ id: string }>()
  const jobId = Number(id)
  const router = useRouter()
  // Loaded once, then updated live from server-sent events (no polling).
  const { data: job, deleted, error, refresh } = useLiveJob(jobId)
  const [busy, setBusy] = useState(false)
  // Reload the tables at most every 3 s while the job is saving videos and comments.
  const version = useThrottled(job ? `${job.matched}:${job.comments}` : "", 3000)

  async function act(fn: () => Promise<unknown>, msg: string) {
    setBusy(true)
    try {
      await fn()
      toast.success(msg)
      await refresh()
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  if (error && !job) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Couldn&apos;t load job #{id}</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    )
  }
  if (!job) return <Skeleton className="h-64 w-full" />

  const running = LIVE.includes(job.status)
  const max = job.params.max_videos
  const showComments = job.params.include_comments || job.comments > 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link href="/jobs" className="text-sm text-muted-foreground hover:underline">
            ← All jobs
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Badge variant="secondary">{SOURCE_LABEL[job.source]}</Badge>
            {jobTitle(job)}
          </h1>
          <p className="text-sm text-muted-foreground">
            Job #{job.id} · created {formatTime(job.created_at)}
            {job.started_at && ` · started ${formatTime(job.started_at)}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={job.status} />
          {running && (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => act(() => api.pauseJob(jobId), "Pausing…")}>
              Pause
            </Button>
          )}
          {["paused", "failed", "cancelled"].includes(job.status) && (
            <Button size="sm" disabled={busy} onClick={() => act(() => api.resumeJob(jobId), "Resumed")}>
              Resume
            </Button>
          )}
          {(running || job.status === "paused") && (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => act(() => api.cancelJob(jobId), "Cancelling…")}>
              Cancel
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <DownloadIcon /> Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Videos</DropdownMenuLabel>
              <DropdownMenuItem asChild>
                <a href={api.exportUrl(jobId, "csv")} download>
                  CSV (opens in Excel)
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={api.exportUrl(jobId, "json")} download>
                  JSON, with comments
                </a>
              </DropdownMenuItem>
              {showComments && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Comments</DropdownMenuLabel>
                  <DropdownMenuItem asChild>
                    <a href={api.commentsExportUrl(jobId, "csv")} download>
                      CSV (opens in Excel)
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a href={api.commentsExportUrl(jobId, "json")} download>
                      JSON
                    </a>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {!running && (
            <ConfirmDialog
              trigger={
                <Button variant="ghost" size="sm" className="text-destructive" disabled={busy}>
                  Delete
                </Button>
              }
              title={`Delete job #${job.id}?`}
              description="The job and its list of videos are removed. This can't be undone."
              confirmLabel="Delete job"
              destructive
              onConfirm={async () => {
                try {
                  await api.deleteJob(jobId)
                  toast.success("Job deleted")
                  router.push("/jobs")
                } catch (e) {
                  toast.error(errorText(e))
                }
              }}
            />
          )}
        </div>
      </div>

      {deleted && (
        <Alert>
          <AlertTitle>This job was deleted</AlertTitle>
          <AlertDescription>It was removed in another tab or window.</AlertDescription>
        </Alert>
      )}

      {job.error && (
        <Alert variant={job.status === "failed" ? "destructive" : "default"}>
          <AlertTitle>{job.status === "failed" ? "Error" : "Note"}</AlertTitle>
          <AlertDescription className="break-words">
            <p>{job.error}</p>
            {job.status === "failed" && LOGIN_ERROR.test(job.error) && (
              <p>
                TikTok may have signed the account out. Use the account button at the top right to log in again,
                then resume this job.
              </p>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Progress</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <Stat label="Matching videos" value={job.matched} />
              <Stat label="Videos looked at" value={job.scanned} suffix={`of ${formatNumber(max)}`} />
              <Stat label="Comments saved" value={job.params.include_comments ? job.comments : null} />
            </div>
            <Progress value={Math.min(100, (job.scanned / max) * 100)} className={running ? "animate-pulse" : undefined} />
            <p className="text-sm text-muted-foreground">{statusText(job)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Filter</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-1.5 text-sm">
              {filterRows(job).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="videos">
        <TabsList>
          <TabsTrigger value="videos">Videos ({formatNumber(job.matched)})</TabsTrigger>
          {showComments && <TabsTrigger value="comments">Comments ({formatNumber(job.comments)})</TabsTrigger>}
          {showComments && <TabsTrigger value="claude">Ask Claude</TabsTrigger>}
        </TabsList>
        <TabsContent value="videos" className="mt-4">
          <VideosTable jobId={jobId} version={version} />
        </TabsContent>
        {showComments && (
          <TabsContent value="comments" className="mt-4">
            <CommentsTable jobId={jobId} version={version} />
          </TabsContent>
        )}
        {showComments && (
          <TabsContent value="claude" className="mt-4">
            <ClaudeAnalysis job={job} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}

function Stat({ label, value, suffix }: { label: string; value: number | null; suffix?: string }) {
  return (
    <div>
      <div className="text-2xl font-semibold tabular-nums">{value === null ? "—" : formatNumber(value)}</div>
      <div className="text-xs text-muted-foreground">
        {label}
        {suffix && ` ${suffix}`}
      </div>
    </div>
  )
}
