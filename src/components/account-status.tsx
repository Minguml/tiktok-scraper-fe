"use client"

import { CircleAlertIcon, LoaderCircleIcon, LogInIcon } from "lucide-react"
import { useEffect, useId, useRef, useState, type FormEvent } from "react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { usePoll } from "@/hooks/use-poll"
import { api, type LoginState } from "@/lib/api"
import { errorText, formatTime } from "@/lib/format"

const BUSY: LoginState[] = ["pausing", "running"]

/**
 * Header button for the TikTok account: adds it, shows whether its session
 * works, and signs it in again (in a browser window on the backend's computer) when
 * TikTok has expired it. Jobs pause for the login and carry on after.
 */
export function AccountStatus() {
  const [open, setOpen] = useState(false)
  const [manual, setManual] = useState(false)
  const [sending, setSending] = useState(false)
  // Filling in a different account to replace the current one.
  const [switching, setSwitching] = useState(false)
  // Kept here so a failed login doesn't lose it.
  const [username, setUsername] = useState("")

  // Poll fast only while a login runs.
  const [fast, setFast] = useState(false)
  const { data, error, refresh } = usePoll(api.account, fast ? 2_000 : 30_000)
  const busy = !!data && BUSY.includes(data.login.state)
  if (data && busy !== fast) setFast(busy)

  // Leave the form once the account it added is signed in.
  const [addedAt, setAddedAt] = useState<number | null>(null)
  const lastAdded = data?.login.adding && data.login.state === "succeeded" ? data.login.finished_at : null
  if (lastAdded && lastAdded !== addedAt) {
    setAddedAt(lastAdded)
    setSwitching(false)
    setUsername("")
  }

  // Tell the user how a login ended, even with the popover closed.
  const lastState = useRef<LoginState | null>(null)
  useEffect(() => {
    const state = data?.login.state
    if (!state) return
    const prev = lastState.current
    lastState.current = state
    if (!prev || !BUSY.includes(prev) || BUSY.includes(state)) return
    if (state === "succeeded") toast.success(data.login.message ?? "Signed in to TikTok")
    else if (state === "failed") toast.error(data.login.message ?? "TikTok login failed")
    else if (state === "cancelled") toast(data.login.message ?? "Login cancelled")
  }, [data])

  const run = async (call: () => Promise<unknown>) => {
    setSending(true)
    try {
      await call()
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      await refresh()
      setSending(false)
    }
  }

  if (error && !data) return null // The backend badge already says it's offline.
  if (!data) return <Badge variant="outline">Checking TikTok…</Badge>

  const account = data.account
  const needsLogin = !account || !account.active
  const byHand = manual || account?.has_password === false
  const label = busy
    ? "Logging in…"
    : !account
      ? data.account_error
        ? "TikTok account problem"
        : "Log in to TikTok"
      : account.active
        ? `@${account.handle ?? account.username}`
        : "TikTok login needed"

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant={busy || !needsLogin ? "outline" : account || data.account_error ? "destructive" : "default"} size="sm" className="gap-1.5">
          {busy ? (
            <LoaderCircleIcon className="animate-spin" />
          ) : !account && !data.account_error ? (
            <LogInIcon />
          ) : needsLogin ? (
            <CircleAlertIcon />
          ) : (
            <span className="size-2 rounded-full bg-emerald-500" />
          )}
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3 text-sm">
        <div className="space-y-1">
          <div className="font-medium">TikTok account</div>
          {account ? (
            <div className="space-y-0.5 text-muted-foreground">
              <div>
                {account.handle ? `@${account.handle}` : "Handle not known yet"} · {account.username}
              </div>
              <div>
                Session:{" "}
                {account.active ? (
                  <span className="text-emerald-600">working</span>
                ) : !account.has_cookies ? (
                  "not signed in yet"
                ) : (
                  <span className="text-destructive">expired or signed out</span>
                )}
              </div>
              {!account.active && account.error && <div className="break-words">{account.error}</div>}
              {account.last_used && <div>Last used {formatTime(account.last_used)}</div>}
            </div>
          ) : (
            <p className="text-muted-foreground">
              {data.account_error ?? "Add the account to scrape with. You only need to do this once."}
            </p>
          )}
        </div>

        {data.login.state !== "idle" && data.login.message && (
          <Alert variant={data.login.state === "failed" ? "destructive" : "default"}>
            {busy && <LoaderCircleIcon className="animate-spin" />}
            <AlertTitle>{LOGIN_TITLE[data.login.state]}</AlertTitle>
            <AlertDescription className="break-words">
              <p>{data.login.message}</p>
              {busy && data.jobs_suspended && <p>Jobs are paused and carry on when this ends.</p>}
              {busy && data.login.deadline && <p>Gives up at {formatTime(data.login.deadline)}.</p>}
            </AlertDescription>
          </Alert>
        )}

        <Separator />

        {busy ? (
          <Button variant="outline" className="w-full" disabled={sending} onClick={() => run(api.cancelLogin)}>
            Cancel login
          </Button>
        ) : data.account_error ? null : !account || switching ? (
          <AddAccountForm
            username={username}
            onUsernameChange={setUsername}
            manual={manual}
            onManualChange={setManual}
            sending={sending}
            replaces={account ? (account.handle ? `@${account.handle}` : account.username) : null}
            onSubmit={(password) => run(() => api.addAccount(username, password))}
            onBack={account ? () => setSwitching(false) : undefined}
          />
        ) : (
          <div className="space-y-3">
            <ManualSwitch checked={byHand} onCheckedChange={setManual} disabled={!account.has_password} />
            <Button className="w-full" disabled={sending} onClick={() => run(() => api.login(byHand))}>
              <LogInIcon />
              {sending ? "Starting…" : "Log in to TikTok again"}
            </Button>
            <Button variant="outline" className="w-full" disabled={sending} onClick={() => setSwitching(true)}>
              Use a different account
            </Button>
            <WindowNote />
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

function AddAccountForm({
  username,
  onUsernameChange,
  manual,
  onManualChange,
  sending,
  replaces,
  onSubmit,
  onBack,
}: {
  username: string
  onUsernameChange: (value: string) => void
  manual: boolean
  onManualChange: (value: boolean) => void
  sending: boolean
  /** The current account, which the new one takes the place of. */
  replaces: string | null
  /** `null`: sign in by hand. */
  onSubmit: (password: string | null) => void
  onBack?: () => void
}) {
  const usernameId = useId()
  const passwordId = useId()
  const [password, setPassword] = useState("")

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit(manual ? null : password)
  }

  return (
    <form className="space-y-3" onSubmit={submit}>
      <div className="space-y-1.5">
        <Label htmlFor={usernameId}>TikTok email or username</Label>
        <Input
          id={usernameId}
          value={username}
          onChange={(e) => onUsernameChange(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          required
        />
      </div>
      {!manual && (
        <div className="space-y-1.5">
          <Label htmlFor={passwordId}>Password</Label>
          <Input
            id={passwordId}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            maxLength={256}
            required
          />
          <p className="text-xs text-muted-foreground">
            Saved unencrypted on the backend&apos;s computer, so it can log in again later. Sign in by hand to
            not save it.
          </p>
        </div>
      )}
      <ManualSwitch checked={manual} onCheckedChange={onManualChange} />
      <Button type="submit" className="w-full" disabled={sending}>
        <LogInIcon />
        {sending ? "Starting…" : "Log in to TikTok"}
      </Button>
      {onBack && (
        <Button type="button" variant="outline" className="w-full" disabled={sending} onClick={onBack}>
          Back
        </Button>
      )}
      {replaces && (
        <p className="text-xs text-muted-foreground">
          Replaces {replaces}, which stays in use if this login fails.
        </p>
      )}
      <WindowNote />
    </form>
  )
}

function ManualSwitch({
  checked,
  onCheckedChange,
  disabled,
}: {
  checked: boolean
  onCheckedChange: (value: boolean) => void
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-0.5">
        <Label htmlFor={id}>Sign in by hand</Label>
        <p className="text-xs text-muted-foreground">
          {disabled
            ? "This account has no saved password, so you sign in yourself in the window that opens."
            : "Type the password and solve the captcha yourself in the window that opens. Use this if the automatic login gets stuck on a captcha."}
        </p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
    </div>
  )
}

function WindowNote() {
  return (
    <p className="text-xs text-muted-foreground">
      A TikTok window opens on the computer running the backend. A running job pauses until the login ends.
    </p>
  )
}

const LOGIN_TITLE: Record<LoginState, string> = {
  idle: "",
  pausing: "Pausing jobs…",
  running: "Waiting for TikTok login…",
  succeeded: "Logged in",
  failed: "Login failed",
  cancelled: "Login cancelled",
}
