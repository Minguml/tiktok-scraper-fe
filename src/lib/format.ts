import type { Job, JobSource } from "@/lib/api"

export function formatTime(ts?: number | null): string {
  if (!ts) return "—"
  return new Date(ts * 1000).toLocaleString()
}

export function formatDate(ts?: number | null): string {
  if (!ts) return "—"
  return new Date(ts * 1000).toLocaleDateString()
}

export function formatNumber(n?: number | null): string {
  if (n === null || n === undefined) return "—"
  return n.toLocaleString()
}

/** Keeps only the digits of what was typed: "1,234abc" -> "1234". */
export function digitsOnly(text: string): string {
  return text.replace(/\D/g, "")
}

/**
 * Shows a typed whole number with thousands separators, for number inputs
 * that format as you type: "1234567" -> "1,234,567" (separator follows the
 * browser's locale). Anything that isn't a digit is dropped; empty stays empty.
 */
export function formatDigits(text: string): string {
  const digits = digitsOnly(text).replace(/^0+(?=\d)/, "")
  return digits ? Number(digits).toLocaleString() : ""
}

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 })

/** 1234567 -> "1.2M" */
export function formatCompact(n?: number | null): string {
  if (n === null || n === undefined) return "—"
  return compact.format(n)
}

export function truncate(text: string | undefined | null, max = 140): string {
  if (!text) return ""
  return text.length > max ? text.slice(0, max - 1) + "…" : text
}

export const SOURCE_LABEL: Record<JobSource, string> = {
  keyword: "Search",
  hashtag: "Hashtag",
}

/** "#cooking" for a hashtag job, the search words for a keyword job. */
export function jobTitle(job: Pick<Job, "source" | "query">): string {
  return job.source === "hashtag" ? `#${job.query}` : job.query
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${formatNumber(n)} ${n === 1 ? word : many}`
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
