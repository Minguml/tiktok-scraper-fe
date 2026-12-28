// Browser-side client. Every call goes through the /api/backend proxy.

export type JobSource = "keyword" | "hashtag"
export type JobStatus = "queued" | "running" | "paused" | "done" | "failed" | "cancelled"

export interface JobParams {
  /** Words a video must contain. Keyword jobs default to the search words. */
  keywords: string | null
  match_caption: boolean
  match_hashtags: boolean
  /** "YYYY-MM-DD" */
  date_from: string | null
  date_to: string | null
  min_views: number | null
  /** How many videos to look at before stopping. */
  max_videos: number
  /** Stop early after this many matches. */
  max_results: number | null
  include_comments: boolean
  /** Per video; replies count toward it. */
  comment_limit: number
}

export interface Job {
  id: number
  status: JobStatus
  source: JobSource
  query: string
  params: JobParams
  /** Videos looked at. */
  scanned: number
  /** Videos that passed the filter. */
  matched: number
  /** Comments and replies saved. */
  comments: number
  error: string | null
  created_at: number
  started_at: number | null
  finished_at: number | null
  /** "Send to Claude Code when the job is done", or null when off. */
  claude_auto: ClaudeAuto | null
}

export type NewJob = { source: JobSource; query: string; ask_claude?: boolean } & Partial<JobParams>

/** Saved settings for the new-job form. null = left empty. */
export type PresetSettings = Omit<JobParams, "max_videos" | "comment_limit"> & {
  source: JobSource
  /** May be "" in a preset. */
  query: string
  max_videos: number | null
  comment_limit: number | null
  ask_claude: boolean
}

export interface Preset {
  id: number
  name: string
  settings: PresetSettings
  created_at: number
  updated_at: number
}

/**
 * waiting: job not done yet (also while paused/failed/cancelled) · queued: done, waiting for Claude Code
 * to be free · sent: handed to Claude Code · skipped: not sent, see `reason`.
 */
export interface ClaudeAuto {
  state: "waiting" | "queued" | "sent" | "skipped"
  reason: string | null
  at?: number
}

/** "" = Claude Code's default model. */
export type ClaudeModel = "" | "opus" | "sonnet" | "haiku"

export interface ClaudeStatus {
  ready: boolean
  installed: boolean
  logged_in: boolean
  auth_method: string | null
  /** What to do to make it ready. */
  problem: string | null
  models: Record<string, string>
  busy_with_job: number | null
}

export interface ClaudeSettings {
  /** The saved prompt; "{query}" becomes the job's search term or hashtag. */
  prompt: string
  model: ClaudeModel
}

export interface ClaudeAnswer {
  job_id: number
  prompt: string
  model: ClaudeModel
  model_used: string | null
  auto: boolean
  answer: string
  /** The answer with every [V3.C2] ID turned into a Markdown link to the TikTok video. */
  markdown: string
  /** How many parts the comments were sent in (1 = all at once). */
  part_count: number
  part_answers: string[]
  videos: number
  comments: number
  created_at: number
  duration_s: number
}

export interface ClaudeRun {
  running: boolean
  /** Claude Code is working on another job. */
  busy_with_job: number | null
  started_at: number | null
  prompt: string | null
  model: ClaudeModel | null
  auto: boolean | null
  phase: "starting" | "reading" | "combining" | null
  part: number | null
  parts: number | null
  error: { code: string; message: string; at: number } | null
  answer: ClaudeAnswer | null
}

export interface Video {
  id: string
  desc: string
  /** Unix seconds. */
  createTime: number
  textLanguage: string | null
  hashtags: string[]
  author: { uniqueId: string; nickname: string | null; signature: string | null; verified: boolean }
  stats: {
    playCount: number
    diggCount: number
    commentCount: number
    shareCount: number
    collectCount: number
  }
  poi: { name: string | null; address: string | null; city: string | null } | null
  music: string | null
  link: string
  /** Comments and replies saved for this video. */
  stored_comments: number
  comments_fetched_at: number | null
}

export interface Comment {
  cid: string
  video_id: string
  /** Set on a reply: the comment it answers. */
  parent_cid: string | null
  text: string
  create_time: number
  digg_count: number
  reply_total: number
  author_unique_id: string | null
  author_nickname: string | null
}

export interface ThreadComment extends Comment {
  replies: Comment[]
}

export interface JobComment extends Comment {
  video_link: string
}

export interface Page<T> {
  items: T[]
  total: number
  offset: number
  limit: number
}

export interface Health {
  ok: boolean
  running_job: number | null
  /** A TikTok re-login is running; jobs wait for it. */
  logging_in: boolean
}

/** The TikTok account from the pytok pool (no secrets). */
export interface TikTokAccount {
  /** Login email / phone. */
  username: string
  /** TikTok @handle, known after the first login. */
  handle: string | null
  /** False once pytok decided the session is expired or broken. */
  active: boolean
  in_use: boolean
  /** Why pytok marked it inactive. */
  error: string | null
  last_used: number | null
  has_cookies: boolean
  /** False when it was added by signing in by hand; logging in again is then by hand too. */
  has_password: boolean
}

export type LoginState = "idle" | "pausing" | "running" | "succeeded" | "failed" | "cancelled"

export interface LoginStatus {
  state: LoginState
  /** Signing in by hand in the browser window, rather than with the saved password. */
  manual: boolean
  /** A new account is being added, rather than the current one signed in again. */
  adding: boolean
  message: string | null
  started_at: number | null
  finished_at: number | null
  /** When the login gives up (Unix seconds). */
  deadline: number | null
}

export interface AccountStatus {
  /** null: no account yet, or see account_error. */
  account: TikTokAccount | null
  /** Set when the pool couldn't be read, or has several accounts and none chosen. */
  account_error: string | null
  login: LoginStatus
  /** The job queue is held for the login. */
  jobs_suspended: boolean
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

const BASE = "/api/backend"

function errorMessage(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown })?.detail
  if (typeof detail === "string") return detail
  if (Array.isArray(detail)) {
    // FastAPI validation errors
    return detail
      .map((d: { loc?: unknown[]; msg?: string }) =>
        [d.loc?.slice(1).join("."), d.msg?.replace(/^Value error, /, "")].filter(Boolean).join(": "),
      )
      .join("; ")
  }
  return `Request failed (${status})`
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    ...init,
    headers: init?.body ? { "content-type": "application/json", ...init.headers } : init?.headers,
    cache: "no-store",
  })
  const text = await res.text()
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  if (!res.ok) throw new ApiError(res.status, errorMessage(body, res.status))
  return body as T
}

function query(params: Record<string, string | number | null | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && v !== "") q.set(k, String(v))
  }
  const s = q.toString()
  return s ? `?${s}` : ""
}

export type ExportFormat = "json" | "csv"

export const api = {
  health: () => request<Health>("/health"),

  account: () => request<AccountStatus>("/account"),
  /**
   * Add a TikTok account and sign it in, in a browser window on the backend's computer. It replaces
   * the current account once signed in. Without a password you sign in by hand in that window.
   */
  addAccount: (username: string, password: string | null) =>
    request<AccountStatus>("/account", {
      method: "POST",
      body: JSON.stringify({ username, password, manual: password === null }),
    }),
  /** Pause the jobs and sign the TikTok account in again in a browser window on the backend's computer. */
  login: (manual: boolean) =>
    request<AccountStatus>("/account/login", { method: "POST", body: JSON.stringify({ manual }) }),
  cancelLogin: () => request<AccountStatus>("/account/login/cancel", { method: "POST" }),

  createJob: (job: NewJob) => request<Job>("/jobs", { method: "POST", body: JSON.stringify(job) }),
  jobs: (limit = 500) => request<Job[]>(`/jobs?limit=${limit}`),
  job: (id: number) => request<Job>(`/jobs/${id}`),
  pauseJob: (id: number) => request(`/jobs/${id}/pause`, { method: "POST" }),
  resumeJob: (id: number) => request(`/jobs/${id}/resume`, { method: "POST" }),
  cancelJob: (id: number) => request(`/jobs/${id}/cancel`, { method: "POST" }),
  deleteJob: (id: number) => request(`/jobs/${id}`, { method: "DELETE" }),

  /** By name. */
  presets: () => request<Preset[]>("/presets"),
  createPreset: (name: string, settings: NewJob | PresetSettings) =>
    request<Preset>("/presets", { method: "POST", body: JSON.stringify({ name, settings }) }),
  /** Replaces the name and all settings. */
  updatePreset: (id: number, name: string, settings: NewJob | PresetSettings) =>
    request<Preset>(`/presets/${id}`, { method: "PUT", body: JSON.stringify({ name, settings }) }),
  deletePreset: (id: number) => request(`/presets/${id}`, { method: "DELETE" }),

  jobVideos: (id: number, offset: number, limit: number) =>
    request<Page<Video>>(`/jobs/${id}/videos${query({ offset, limit })}`),
  /** All comments and replies of the job as one flat list; `q` ignores accents and case. */
  jobComments: (id: number, opts: { offset: number; limit: number; q?: string; videoId?: string }) =>
    request<Page<JobComment>>(
      `/jobs/${id}/comments${query({ offset: opts.offset, limit: opts.limit, q: opts.q, video_id: opts.videoId })}`,
    ),
  /** A page of top-level comments, oldest first, each with all its replies. */
  videoComments: (videoId: string, offset: number, limit: number) =>
    request<Page<ThreadComment> & { total_with_replies: number }>(
      `/videos/${encodeURIComponent(videoId)}/comments${query({ offset, limit })}`,
    ),

  claudeStatus: () => request<ClaudeStatus>("/claude/status"),
  claudeSettings: () => request<ClaudeSettings>("/claude/settings"),
  saveClaudeSettings: (settings: ClaudeSettings) =>
    request<ClaudeSettings>("/claude/settings", { method: "PUT", body: JSON.stringify(settings) }),
  claudeRun: (id: number) => request<ClaudeRun>(`/jobs/${id}/claude`),
  /** Send all the job's comments and the prompt to Claude Code; poll claudeRun for the answer. */
  askClaude: (id: number, prompt: string, model: ClaudeModel) =>
    request<ClaudeRun>(`/jobs/${id}/claude`, { method: "POST", body: JSON.stringify({ prompt, model }) }),
  cancelClaude: (id: number) => request(`/jobs/${id}/claude/cancel`, { method: "POST" }),
  setClaudeAuto: (id: number, enabled: boolean) =>
    request<Job>(`/jobs/${id}/claude/auto`, { method: "PUT", body: JSON.stringify({ enabled }) }),
  claudeAnswerUrl: (id: number) => `${BASE}/jobs/${id}/claude/answer.md`,

  exportUrl: (id: number, format: ExportFormat, comments = true) =>
    `${BASE}/jobs/${id}/export${query({ format, comments: String(comments) })}`,
  commentsExportUrl: (id: number, format: ExportFormat, q?: string) =>
    `${BASE}/jobs/${id}/comments/export${query({ format, q })}`,
}
