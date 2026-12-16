"use client"

import {
  CopyIcon,
  DownloadIcon,
  Loader2Icon,
  RefreshCwIcon,
  SaveIcon,
  SparklesIcon,
  SquareIcon,
  TriangleAlertIcon,
  Undo2Icon,
} from "lucide-react"
import { Fragment, useEffect, useState } from "react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { usePoll } from "@/hooks/use-poll"
import { api, type ClaudeModel, type ClaudeRun, type Job } from "@/lib/api"
import { errorText, formatNumber, formatTime } from "@/lib/format"

// "[V3.C2](https://…)" as written by the backend.
const LINK = /\[(V\d+(?:\.[CR]\d+)*)\]\((https?:\/\/[^\s)]+)\)/g

// Radix Select can't hold "" as a value, so the default model is "default" here.
const MODELS: { value: string; label: string }[] = [
  { value: "default", label: "Claude Code's default model" },
  { value: "opus", label: "Opus" },
  { value: "sonnet", label: "Sonnet" },
  { value: "haiku", label: "Haiku" },
]
const toSelect = (m: ClaudeModel) => m || "default"
const toApi = (v: string) => (v === "default" ? "" : v) as ClaudeModel

/** Text with "[ID](url)" links shown as clickable IDs. */
function LinkedText({ markdown }: { markdown: string }) {
  const parts: React.ReactNode[] = []
  let last = 0
  for (const m of markdown.matchAll(LINK)) {
    parts.push(markdown.slice(last, m.index))
    parts.push(
      <a
        key={m.index}
        href={m[2]}
        target="_blank"
        rel="noreferrer"
        title="Open the video on TikTok"
        className="font-medium text-primary underline underline-offset-2"
      >
        [{m[1]}]
      </a>,
    )
    last = (m.index ?? 0) + m[0].length
  }
  parts.push(markdown.slice(last))
  return (
    <div className="whitespace-pre-wrap break-words rounded-md border bg-muted/30 p-4 text-sm leading-relaxed">
      {parts.map((p, i) => (
        <Fragment key={i}>{p}</Fragment>
      ))}
    </div>
  )
}

/** "2:05" since `since` (Unix seconds), ticking every second while `since` is set. */
function useElapsed(since: number | null): string {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (since === null) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [since])
  if (since === null) return ""
  const s = Math.max(0, Math.floor(now / 1000 - since))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

function progressText(run: ClaudeRun): string {
  if (run.phase === "combining") return `Combining the answers for ${run.parts} parts…`
  if (run.phase === "reading" && run.parts && run.parts > 1) return `Reading part ${run.part} of ${run.parts}…`
  if (run.phase === "reading") return "Claude is reading…"
  return "Starting…"
}

function autoText(job: Job, run: ClaudeRun | null): string {
  const auto = job.claude_auto
  if (!auto) return "Off. Switch it on to send the saved prompt as soon as the job is done."
  switch (auto.state) {
    case "waiting":
      return job.status === "done"
        ? "On."
        : "On. Sends the saved prompt and model as soon as the job is done. You can still change them."
    case "queued":
      return run?.busy_with_job
        ? `Job done. Waiting for Claude Code to finish job #${run.busy_with_job} first.`
        : "Job done. Sending to Claude Code…"
    case "sent":
      return `Sent automatically${auto.at ? ` at ${formatTime(auto.at)}` : ""}.`
    case "skipped":
      return `Not sent: ${auto.reason ?? "unknown reason"}`
  }
}

/** The job page's Claude tab: the saved prompt, Ask Claude Code, progress and the latest answer. */
export function ClaudeAnalysis({ job }: { job: Job }) {
  const status = usePoll(api.claudeStatus, null)
  const settings = usePoll(api.claudeSettings, null)
  // What's in the box; null = untouched, so it shows the saved prompt.
  const [draft, setDraft] = useState<{ prompt: string; model: ClaudeModel } | null>(null)
  const [saving, setSaving] = useState(false)
  const [asking, setAsking] = useState(false)
  const [toggling, setToggling] = useState(false)

  const [polling, setPolling] = useState(false)
  // Poll every 2 s only while Claude works (also after a page reload mid-run).
  const run = usePoll(
    async () => {
      const r = await api.claudeRun(job.id)
      setPolling(r.running || job.claude_auto?.state === "queued")
      return r
    },
    polling ? 2000 : null,
    [job.id],
  )
  const running = run.data?.running ?? false
  const elapsed = useElapsed(running ? (run.data?.started_at ?? null) : null)
  const answer = run.data?.answer ?? null

  // Sent automatically (the job updates live): follow Claude's progress like after a click.
  const autoState = job.claude_auto?.state ?? null
  const [seenAuto, setSeenAuto] = useState(autoState)
  if (seenAuto !== autoState) {
    setSeenAuto(autoState)
    if (autoState === "queued" || autoState === "sent") setPolling(true)
  }

  const saved = settings.data
  const prompt = draft?.prompt ?? saved?.prompt ?? ""
  const model = draft?.model ?? saved?.model ?? ""
  const changed = !!saved && (prompt.trim() !== saved.prompt || model !== saved.model)
  const hasComments = job.comments > 0
  const jobOpen = job.status !== "done"
  const autoOn = !!job.claude_auto && job.claude_auto.state !== "skipped"

  async function save() {
    setSaving(true)
    try {
      await api.saveClaudeSettings({ prompt: prompt.trim(), model })
      await settings.refresh()
      setDraft(null)
      toast.success("Prompt saved")
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      setSaving(false)
    }
  }

  async function ask() {
    setAsking(true)
    try {
      await api.askClaude(job.id, prompt.trim(), model)
      setPolling(true)
      await run.refresh()
    } catch (e) {
      toast.error(errorText(e))
      status.refresh() // maybe it was just logged out or uninstalled
    } finally {
      setAsking(false)
    }
  }

  async function stop() {
    try {
      await api.cancelClaude(job.id)
      await run.refresh()
    } catch (e) {
      toast.error(errorText(e))
    }
  }

  async function toggleAuto(on: boolean) {
    setToggling(true)
    try {
      await api.setClaudeAuto(job.id, on)
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      setToggling(false)
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.success("Answer copied as Markdown")
    } catch {
      toast.error("The browser blocked copying. Select the text and copy it by hand.")
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="text-base">Prompt</CardTitle>
          <CardDescription>
            Saved for every job. Write it in the language you want the answer in. {"{query}"} becomes this job&apos;s
            search term or hashtag.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            id="claude-prompt"
            rows={10}
            value={prompt}
            disabled={!saved}
            onChange={(e) => setDraft({ prompt: e.target.value, model })}
            placeholder={
              saved
                ? "e.g. What do people complain about in these comments about {query}? Group the complaints and " +
                  "say how many comments mention each one."
                : "Loading the saved prompt…"
            }
          />
          <div className="space-y-2">
            <Label htmlFor="claude-model">Model</Label>
            <Select value={toSelect(model)} onValueChange={(v) => setDraft({ prompt, model: toApi(v) })}>
              <SelectTrigger id="claude-model" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MODELS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={save} disabled={saving || !changed}>
              <SaveIcon /> {saving ? "Saving…" : "Save prompt"}
            </Button>
            {changed && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)} disabled={saving}>
                <Undo2Icon /> Back to saved
              </Button>
            )}
          </div>
          {settings.error && <p className="text-sm text-destructive">{settings.error}</p>}

          {(job.claude_auto || jobOpen) && (
            <div className="flex items-center justify-between gap-4 rounded-md border p-3">
              <div>
                <Label htmlFor="claude-auto">Send to Claude Code when the job is done</Label>
                <p className="text-sm text-muted-foreground">{autoText(job, run.data)}</p>
              </div>
              <Switch
                id="claude-auto"
                checked={autoOn}
                disabled={toggling || !jobOpen || job.claude_auto?.state === "sent"}
                onCheckedChange={toggleAuto}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle className="text-base">Ask Claude Code</CardTitle>
          <CardDescription>
            Sends all {formatNumber(job.comments)} comments and replies of this job, with each video&apos;s caption,
            to Claude Code on this computer, using its own Claude subscription login (no API key). Claude only reads
            the comments: it can&apos;t open files, run commands or browse. Big jobs are read in parts and the
            answers combined, which can take several minutes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {status.loading ? (
            <p className="text-sm text-muted-foreground">Checking Claude Code on this computer…</p>
          ) : status.data && !status.data.ready ? (
            <Alert>
              <TriangleAlertIcon />
              <AlertTitle>Claude Code can&apos;t be used yet</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>{status.data.problem}</p>
                <Button type="button" variant="outline" size="sm" onClick={status.refresh}>
                  <RefreshCwIcon /> Check again
                </Button>
              </AlertDescription>
            </Alert>
          ) : status.error ? (
            <p className="text-sm text-destructive">{status.error}</p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            {running ? (
              <>
                <Button type="button" disabled>
                  <Loader2Icon className="animate-spin" /> {progressText(run.data!)} {elapsed}
                </Button>
                <Button type="button" variant="outline" onClick={stop}>
                  <SquareIcon /> Stop
                </Button>
              </>
            ) : (
              <Button
                type="button"
                onClick={ask}
                disabled={
                  asking || !status.data?.ready || !hasComments || !prompt.trim() || !!run.data?.busy_with_job
                }
              >
                <SparklesIcon /> {asking ? "Starting…" : answer ? "Ask again" : "Ask Claude Code"}
              </Button>
            )}
          </div>
          {!running && (
            <p className="text-sm text-muted-foreground">
              {!hasComments
                ? "This job has no saved comments yet."
                : !prompt.trim()
                  ? "Write a prompt first."
                  : run.data?.busy_with_job
                    ? `Claude Code is busy with job #${run.data.busy_with_job} right now.`
                    : jobOpen
                      ? "The job isn't done yet, so only the comments saved so far are sent."
                      : changed
                        ? "Sends the prompt as it is in the box, even if you haven't saved it."
                        : null}
            </p>
          )}

          {run.data?.error && !running && (
            <Alert variant="destructive">
              <TriangleAlertIcon />
              <AlertTitle>{run.data.error.code === "cancelled" ? "Stopped" : "Claude Code didn't answer"}</AlertTitle>
              {run.data.error.code !== "cancelled" && (
                <AlertDescription className="break-words">{run.data.error.message}</AlertDescription>
              )}
            </Alert>
          )}

          {answer && (
            <div className="space-y-2">
              <div className="text-sm text-muted-foreground">
                {answer.auto ? "Sent automatically" : "Asked"} {formatTime(answer.created_at)}
                {answer.model_used ? ` · ${answer.model_used}` : ""} · {formatNumber(answer.comments)} comments
                {answer.part_count > 1 ? ` read in ${answer.part_count} parts` : ""} · “{answer.prompt}”
              </div>
              <LinkedText markdown={answer.markdown} />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" asChild>
                  <a href={api.claudeAnswerUrl(job.id)} download>
                    <DownloadIcon /> Download Markdown
                  </a>
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => copy(answer.markdown)}>
                  <CopyIcon /> Copy as Markdown
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                [V3] is the job&apos;s 3rd video, [V3.C2] its 2nd comment and [V3.C2.R1] a reply. Each opens the video
                on TikTok.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
