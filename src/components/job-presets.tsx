"use client"

import { PencilIcon, SaveIcon, Trash2Icon, Undo2Icon } from "lucide-react"
import { useId, useState, type FormEvent, type ReactNode } from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/confirm-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { usePoll } from "@/hooks/use-poll"
import { api, type NewJob, type Preset } from "@/lib/api"
import { errorText } from "@/lib/format"

interface Props {
  /** What's in the form now. */
  settings: NewJob
  /** The preset the form was filled from, or null. */
  selectedId: number | null
  onSelect: (id: number | null) => void
  /** Fill the form with a preset. */
  onLoad: (preset: Preset) => void
  /** Whether the form differs from the preset. */
  isChanged: (preset: Preset) => boolean
}

/** Pick, save, update, rename and delete named settings for the new-job form. */
export function JobPresets({ settings, selectedId, onSelect, onLoad, isChanged }: Props) {
  const selectId = useId()
  const { data, error, refresh } = usePoll(api.presets, null)
  const [updating, setUpdating] = useState(false)
  const selected = data?.find((p) => p.id === selectedId) ?? null
  const changed = !!selected && isChanged(selected)

  async function saveNew(name: string) {
    const preset = await api.createPreset(name, settings)
    await refresh()
    onSelect(preset.id)
    toast.success(`Preset "${preset.name}" saved`)
  }

  async function rename(preset: Preset, name: string) {
    // Only the name: changes in the form stay unsaved until "Update preset".
    await api.updatePreset(preset.id, name, preset.settings)
    await refresh()
  }

  async function update(preset: Preset) {
    setUpdating(true)
    try {
      await api.updatePreset(preset.id, preset.name, settings)
      await refresh()
      toast.success(`Preset "${preset.name}" updated`)
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      setUpdating(false)
    }
  }

  async function remove(preset: Preset) {
    try {
      await api.deletePreset(preset.id)
      onSelect(null)
      toast.success(`Preset "${preset.name}" deleted`)
    } catch (e) {
      toast.error(errorText(e))
    }
    await refresh()
  }

  return (
    <section className="space-y-2">
      <Label htmlFor={selectId}>Preset</Label>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          // "" shows the placeholder.
          value={selected ? String(selected.id) : ""}
          onValueChange={(v) => {
            const preset = data?.find((p) => String(p.id) === v)
            if (preset) onLoad(preset)
          }}
          onOpenChange={(open) => {
            if (open) refresh()
          }}
          disabled={!data?.length}
        >
          <SelectTrigger id={selectId} className="min-w-0 flex-1 basis-48">
            <SelectValue placeholder={data && !data.length ? "No presets yet" : "Choose a preset"} />
          </SelectTrigger>
          <SelectContent position="popper">
            {data?.map((p) => (
              <SelectItem key={p.id} value={String(p.id)}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selected && (
          <>
            <PresetNameDialog
              trigger={
                <Button type="button" variant="ghost" size="icon" aria-label="Rename preset" title="Rename preset">
                  <PencilIcon />
                </Button>
              }
              title="Rename preset"
              description="The settings in the preset stay the same."
              initialName={selected.name}
              submitLabel="Rename"
              onSubmit={(name) => rename(selected, name)}
            />
            <ConfirmDialog
              trigger={
                <Button type="button" variant="ghost" size="icon" aria-label="Delete preset" title="Delete preset">
                  <Trash2Icon />
                </Button>
              }
              title={`Delete the preset "${selected.name}"?`}
              description="Jobs you started with it and what's in the form now are not affected."
              confirmLabel="Delete preset"
              destructive
              onConfirm={() => remove(selected)}
            />
          </>
        )}
        <PresetNameDialog
          trigger={
            <Button type="button" variant="outline" disabled={!data}>
              <SaveIcon /> {selected ? "Save as new" : "Save as preset"}
            </Button>
          }
          title="Save as preset"
          description="Saves everything in the form except the Claude prompt, which is shared by every job."
          initialName=""
          submitLabel="Save preset"
          onSubmit={saveNew}
        />
      </div>
      {selected && changed && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-muted-foreground">The form differs from this preset.</p>
          <Button type="button" variant="outline" size="sm" disabled={updating} onClick={() => update(selected)}>
            <SaveIcon /> {updating ? "Updating…" : "Update preset"}
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={updating} onClick={() => onLoad(selected)}>
            <Undo2Icon /> Back to preset
          </Button>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </section>
  )
}

function PresetNameDialog({
  trigger,
  title,
  description,
  initialName,
  submitLabel,
  onSubmit,
}: {
  trigger: ReactNode
  title: string
  description: string
  initialName: string
  submitLabel: string
  /** The dialog stays open and shows the error when this rejects. */
  onSubmit: (name: string) => Promise<void>
}) {
  const nameId = useId()
  const errorId = useId()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onOpenChange = (next: boolean) => {
    if (busy) return
    if (next) {
      setName(initialName)
      setError(null)
    }
    setOpen(next)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    // React events bubble through the dialog's portal, so without this the new-job form would start a job.
    e.stopPropagation()
    setBusy(true)
    setError(null)
    try {
      await onSubmit(name)
      setOpen(false)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent showCloseButton={false}>
        <form className="grid gap-4" onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor={nameId}>Name</Label>
            <Input
              id={nameId}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              autoComplete="off"
              required
              aria-invalid={!!error}
              aria-describedby={error ? errorId : undefined}
            />
            {error && (
              <p id={errorId} role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy ? "Saving…" : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
