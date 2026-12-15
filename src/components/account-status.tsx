"use client"

import { CircleAlertIcon, LoaderCircleIcon, LogInIcon } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { usePoll } from "@/hooks/use-poll"
import { api, type LoginState } from "@/lib/api"
import { errorText, formatTime } from "@/lib/format"

const BUSY: LoginState[] = ["pausing", "running"]

/**
 * Header button for the TikTok account: shows whether its session works and
 * signs it in again (in a browser window on the backend's computer) when
 * TikTok has expired it. Jobs pause for the login and carry on after.
 */
export function AccountStatus() {
  const [open, setOpen] = useState(false)
  const [manual, setManual] = useState(false)
  const [sending, setSending] = useState(false)
  const switchId = useId()

  // Poll fast only while a login runs.
  const [fast, setFast] = useState(false)
  const { data, error, refresh } = usePoll(api.account, fast ? 2_000 : 30_000)
  const busy = !!data && BUSY.includes(data.login.state)
  if (data && busy !== fast) setFast(busy)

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
  const label = busy
    ? "Logging in…"
    : !account
      ? "No TikTok account"
      : account.active
        ? `@${account.handle ?? account.username}`
        : "TikTok login needed"

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant={needsLogin && !busy ? "destructive" : "outline"} size="sm" className="gap-1.5">
          {busy ? (
            <LoaderCircleIcon className="animate-spin" />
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
                ) : (
                  <span className="text-destructive">expired or signed out</span>
                )}
              </div>
              {!account.active && account.error && <div className="break-words">{account.error}</div>}
              {account.last_used && <div>Last used {formatTime(account.last_used)}</div>}
            </div>
          ) : (
            <p className="text-muted-foreground">
              {data.account_error ??
                "No account found in the pytok pool. Add one with the pytok CLI (see backend/README.md)."}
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
        ) : (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <Label htmlFor={switchId}>Sign in by hand</Label>
                <p className="text-xs text-muted-foreground">
                  Type the password and solve the captcha yourself in the window that opens. Use this if the
                  automatic login gets stuck on a captcha.
                </p>
              </div>
              <Switch id={switchId} checked={manual} onCheckedChange={setManual} />
            </div>
            <Button className="w-full" disabled={sending || !account} onClick={() => run(() => api.login(manual))}>
              <LogInIcon />
              {sending ? "Starting…" : "Log in to TikTok again"}
            </Button>
            <p className="text-xs text-muted-foreground">
              A TikTok window opens on the computer running the backend. A running job pauses until the login
              ends.
            </p>
          </div>
        )}
      </PopoverContent>
    </Popover>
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
