"use client"

import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { toast } from "sonner"

import { ClaudePromptFields, useClaudePrompt } from "@/components/claude-prompt"
import { JobPresets } from "@/components/job-presets"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useLocalStorage } from "@/hooks/use-local-storage"
import { api, type JobSource, type NewJob, type Preset } from "@/lib/api"
import { digitsOnly, errorText, formatDigits } from "@/lib/format"

/** Text fields are kept as typed; empty number fields mean "use the backend default". */
interface FormState {
  source: JobSource
  query: string
  keywords: string
  match_caption: boolean
  match_hashtags: boolean
  date_from: string
  date_to: string
  min_views: string
  max_videos: string
  max_results: string
  include_comments: boolean
  comment_limit: string
  /** Send the comments to Claude Code with the saved prompt when the job is done. */
  ask_claude?: boolean
}

const DEFAULTS: FormState = {
  source: "keyword",
  query: "",
  keywords: "",
  match_caption: true,
  match_hashtags: true,
  date_from: "",
  date_to: "",
  min_views: "",
  max_videos: "",
  max_results: "",
  include_comments: true,
  comment_limit: "",
  ask_claude: false,
}

const num = (s: string) => (s.trim() === "" ? undefined : Number(s))

function toJob(f: FormState): NewJob {
  return {
    source: f.source,
    query: f.query.trim(),
    keywords: f.keywords.trim() || undefined,
    match_caption: f.match_caption,
    match_hashtags: f.match_hashtags,
    date_from: f.date_from || undefined,
    date_to: f.date_to || undefined,
    min_views: num(f.min_views),
    max_videos: num(f.max_videos),
    max_results: num(f.max_results),
    include_comments: f.include_comments,
    comment_limit: num(f.comment_limit),
    ask_claude: f.include_comments && !!f.ask_claude,
  }
}

function fromPreset({ settings: s }: Preset): FormState {
  const text = (v: string | number | null) => (v === null ? "" : String(v))
  return {
    source: s.source,
    query: s.query,
    keywords: text(s.keywords),
    match_caption: s.match_caption,
    match_hashtags: s.match_hashtags,
    date_from: text(s.date_from),
    date_to: text(s.date_to),
    min_views: text(s.min_views),
    max_videos: text(s.max_videos),
    max_results: text(s.max_results),
    include_comments: s.include_comments,
    comment_limit: text(s.comment_limit),
    ask_claude: s.ask_claude,
  }
}

const sameSettings = (a: FormState, b: FormState) => JSON.stringify(toJob(a)) === JSON.stringify(toJob(b))

/** The new-scrape form. Your last settings are remembered in this browser. */
export function NewJobForm() {
  const router = useRouter()
  const [form, setForm] = useLocalStorage<FormState>("new-job-form", DEFAULTS)
  const [presetId, setPresetId] = useLocalStorage<number | null>("new-job-preset", null)
  const [submitting, setSubmitting] = useState(false)
  const claudePrompt = useClaudePrompt()
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }))

  const hashtag = form.source === "hashtag"
  const keywordCheck = Boolean(form.keywords.trim()) || !hashtag

  function loadPreset(preset: Preset) {
    const before = { form, presetId }
    const next = fromPreset(preset)
    setForm(next)
    setPresetId(preset.id)
    if (sameSettings(form, next)) return
    toast(`Form filled from "${preset.name}"`, {
      action: {
        label: "Undo",
        onClick: () => {
          setForm(before.form)
          setPresetId(before.presetId)
        },
      },
    })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    try {
      // The job sends the saved prompt, so save a prompt that was changed here but not saved.
      if (toJob(form).ask_claude && claudePrompt.changed && !(await claudePrompt.save())) return
      const job = await api.createJob(toJob(form))
      toast.success(`Job #${job.id} queued`)
      router.push(`/jobs/${job.id}`)
    } catch (err) {
      toast.error(errorText(err))
    } finally {
      // Always clear, also on success: with cacheComponents this page stays
      // mounted after router.push, so a leftover "busy" would greet you on return.
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <Card>
        <CardHeader>
          <CardTitle>New scrape</CardTitle>
          <CardDescription>
            Find TikTok videos by search or hashtag, keep the ones that pass your filter, and save their comments.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <JobPresets
            settings={toJob(form)}
            selectedId={presetId}
            onSelect={setPresetId}
            onLoad={loadPreset}
            isChanged={(preset) => !sameSettings(form, fromPreset(preset))}
          />

          <Separator />

          <section className="space-y-3">
            <Tabs value={form.source} onValueChange={(v) => set("source", v as JobSource)}>
              <TabsList>
                <TabsTrigger value="keyword">Search</TabsTrigger>
                <TabsTrigger value="hashtag">Hashtag</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="space-y-2">
              <Label htmlFor="query">{hashtag ? "Hashtag" : "Search for"}</Label>
              <Input
                id="query"
                required
                maxLength={200}
                placeholder={hashtag ? "#reviewphim" : "review phim hay"}
                value={form.query}
                onChange={(e) => set("query", e.target.value)}
              />
            </div>
          </section>

          <Separator />

          <section className="space-y-4">
            <h3 className="text-sm font-medium">Filter</h3>
            <div className="space-y-2">
              <Label htmlFor="keywords">Keywords</Label>
              <Input
                id="keywords"
                maxLength={500}
                placeholder={hashtag ? "Empty: no keyword check" : "Empty: use the search words"}
                value={form.keywords}
                onChange={(e) => set("keywords", e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                A video matches when every word appears. Accents and capitals are ignored.
              </p>
            </div>
            <div className="flex flex-wrap gap-6">
              <Label className="font-normal">
                <Checkbox
                  checked={form.match_caption}
                  disabled={!keywordCheck}
                  onCheckedChange={(v) => set("match_caption", v === true)}
                />
                Look in the caption
              </Label>
              <Label className="font-normal">
                <Checkbox
                  checked={form.match_hashtags}
                  disabled={!keywordCheck}
                  onCheckedChange={(v) => set("match_hashtags", v === true)}
                />
                Look in the hashtags
              </Label>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="date_from">Posted from</Label>
                <Input
                  id="date_from"
                  type="date"
                  value={form.date_from}
                  max={form.date_to || undefined}
                  onChange={(e) => set("date_from", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="date_to">Posted until</Label>
                <Input
                  id="date_to"
                  type="date"
                  value={form.date_to}
                  min={form.date_from || undefined}
                  onChange={(e) => set("date_to", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="min_views">Minimum views</Label>
                <Input
                  id="min_views"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="No minimum"
                  // Stored as plain digits; shown with thousands separators.
                  value={formatDigits(form.min_views)}
                  onChange={(e) => set("min_views", digitsOnly(e.target.value))}
                />
              </div>
            </div>
          </section>

          <Separator />

          <section className="space-y-4">
            <h3 className="text-sm font-medium">Limits</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="max_videos">Videos to look at</Label>
                <Input
                  id="max_videos"
                  type="number"
                  min={1}
                  max={5000}
                  placeholder="Default (200)"
                  value={form.max_videos}
                  onChange={(e) => set("max_videos", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="max_results">Stop after this many matches</Label>
                <Input
                  id="max_results"
                  type="number"
                  min={1}
                  placeholder="Don't stop early"
                  value={form.max_results}
                  onChange={(e) => set("max_results", e.target.value)}
                />
              </div>
            </div>
          </section>

          <Separator />

          <section className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-medium">Comments</h3>
                <p className="text-xs text-muted-foreground">Save the comments and replies of every matching video.</p>
              </div>
              <Switch
                aria-label="Save comments"
                checked={form.include_comments}
                onCheckedChange={(v) => set("include_comments", v)}
              />
            </div>
            {form.include_comments && (
              <div className="space-y-2 sm:w-1/2">
                <Label htmlFor="comment_limit">Comments per video</Label>
                <Input
                  id="comment_limit"
                  type="number"
                  min={1}
                  max={5000}
                  placeholder="Default (100)"
                  value={form.comment_limit}
                  onChange={(e) => set("comment_limit", e.target.value)}
                />
                <p className="text-xs text-muted-foreground">Replies count toward this.</p>
              </div>
            )}
            {form.include_comments && (
              <div className="space-y-3 rounded-md border p-4">
                <Label className="items-start font-normal">
                  <Checkbox
                    className="mt-0.5"
                    checked={!!form.ask_claude}
                    onCheckedChange={(v) => set("ask_claude", v === true)}
                  />
                  <span>
                    Send the comments to Claude Code when the job is done
                    <span className="block text-xs text-muted-foreground">
                      Uses the saved prompt below. It&apos;s the same prompt as on the job page&apos;s Claude tab, and
                      unsaved changes are saved when you start the job.
                    </span>
                  </span>
                </Label>
                <div className="space-y-2">
                  <Label htmlFor="new-job-claude-prompt">Claude prompt</Label>
                  <p className="text-xs text-muted-foreground">
                    Saved for every job. Write it in the language you want the answer in. {"{query}"} becomes the
                    job&apos;s search term or hashtag.
                  </p>
                  <ClaudePromptFields state={claudePrompt} idPrefix="new-job-claude" rows={6} />
                </div>
              </div>
            )}
          </section>
        </CardContent>
        <CardFooter className="justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={submitting}
            onClick={() => {
              setForm(DEFAULTS)
              setPresetId(null)
            }}
          >
            Reset
          </Button>
          <Button type="submit" disabled={submitting || !form.query.trim()}>
            {submitting ? "Starting…" : "Start scraping"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  )
}
