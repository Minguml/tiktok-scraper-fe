"use client"

import { SaveIcon, Undo2Icon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { usePoll } from "@/hooks/use-poll"
import { api, type ClaudeModel } from "@/lib/api"
import { errorText } from "@/lib/format"

// Radix Select can't hold "" as a value, so the default model is "default" here.
const MODELS: { value: string; label: string }[] = [
  { value: "default", label: "Claude Code's default model" },
  { value: "opus", label: "Opus" },
  { value: "sonnet", label: "Sonnet" },
  { value: "haiku", label: "Haiku" },
]
const toSelect = (m: ClaudeModel) => m || "default"
const toApi = (v: string) => (v === "default" ? "" : v) as ClaudeModel

// Pages stay mounted (cacheComponents), so a save on one page tells the others to reload.
const SAVED_EVENT = "claude-settings-saved"

/** The saved Claude prompt and model, plus what's typed in the box but not saved yet. */
export function useClaudePrompt() {
  const settings = usePoll(api.claudeSettings, null)
  // What's in the box; null = untouched, so it shows the saved prompt.
  const [draft, setDraft] = useState<{ prompt: string; model: ClaudeModel } | null>(null)
  const [saving, setSaving] = useState(false)

  const { refresh } = settings
  useEffect(() => {
    const onSaved = () => refresh()
    window.addEventListener(SAVED_EVENT, onSaved)
    return () => window.removeEventListener(SAVED_EVENT, onSaved)
  }, [refresh])

  const saved = settings.data
  const prompt = draft?.prompt ?? saved?.prompt ?? ""
  const model = draft?.model ?? saved?.model ?? ""
  const changed = !!saved && (prompt.trim() !== saved.prompt || model !== saved.model)

  /** Save what's in the box. Returns false when saving failed (a toast says why). */
  async function save(): Promise<boolean> {
    setSaving(true)
    try {
      await api.saveClaudeSettings({ prompt: prompt.trim(), model })
      await refresh()
      setDraft(null)
      window.dispatchEvent(new Event(SAVED_EVENT))
      toast.success("Prompt saved")
      return true
    } catch (e) {
      toast.error(errorText(e))
      return false
    } finally {
      setSaving(false)
    }
  }

  return {
    loaded: !!saved,
    error: settings.error,
    prompt,
    model,
    changed,
    saving,
    setPrompt: (p: string) => setDraft({ prompt: p, model }),
    setModel: (m: ClaudeModel) => setDraft({ prompt, model: m }),
    reset: () => setDraft(null),
    save,
  }
}

export type ClaudePrompt = ReturnType<typeof useClaudePrompt>

/** Prompt box, model picker and Save / Back to saved. Used on the job page and the main page. */
export function ClaudePromptFields({ state, idPrefix, rows = 10 }: { state: ClaudePrompt; idPrefix: string; rows?: number }) {
  const { loaded, error, prompt, model, changed, saving } = state
  return (
    <div className="space-y-3">
      <Textarea
        id={`${idPrefix}-prompt`}
        aria-label="Claude prompt"
        rows={rows}
        value={prompt}
        disabled={!loaded}
        onChange={(e) => state.setPrompt(e.target.value)}
        placeholder={
          loaded
            ? "e.g. What do people complain about in these comments about {query}? Group the complaints and " +
              "say how many comments mention each one."
            : "Loading the saved prompt…"
        }
      />
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-model`}>Model</Label>
        <Select value={toSelect(model)} onValueChange={(v) => state.setModel(toApi(v))}>
          <SelectTrigger id={`${idPrefix}-model`} className="w-full">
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
        <Button type="button" variant="outline" size="sm" onClick={state.save} disabled={saving || !changed}>
          <SaveIcon /> {saving ? "Saving…" : "Save prompt"}
        </Button>
        {changed && (
          <Button type="button" variant="ghost" size="sm" onClick={state.reset} disabled={saving}>
            <Undo2Icon /> Back to saved
          </Button>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
