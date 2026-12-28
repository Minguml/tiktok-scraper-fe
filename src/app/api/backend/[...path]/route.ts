/**
 * Server-side proxy to the Python backend.
 *
 * The browser only ever talks to /api/backend/*. This handler forwards the
 * request to BACKEND_URL and adds the X-API-Key header from
 * BACKEND_API_TOKEN, so the token never reaches the browser.
 *
 * Responses are streamed through, not buffered, so the live job updates at
 * /api/backend/jobs/events (server-sent events) arrive as they happen.
 */
import type { NextRequest } from "next/server"

const BACKEND_URL = (process.env.BACKEND_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "")
const API_TOKEN = process.env.BACKEND_API_TOKEN

// Only these top-level backend paths may be reached through the proxy.
const ALLOWED_ROOTS = new Set(["health", "jobs", "videos", "account", "claude", "presets"])

// Response headers worth passing back (downloads need the last two).
const PASS_HEADERS = ["content-type", "content-disposition", "cache-control"]

async function proxy(request: NextRequest, ctx: RouteContext<"/api/backend/[...path]">) {
  const { path } = await ctx.params
  if (!path?.length || !ALLOWED_ROOTS.has(path[0])) {
    return Response.json({ detail: "Not found" }, { status: 404 })
  }

  const target = `${BACKEND_URL}/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`

  const headers = new Headers()
  const contentType = request.headers.get("content-type")
  if (contentType) headers.set("content-type", contentType)
  if (API_TOKEN) headers.set("x-api-key", API_TOKEN)

  const hasBody = !["GET", "HEAD"].includes(request.method)

  let upstream: Response
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      // Closing the browser tab (or EventSource) also closes the backend stream.
      signal: request.signal,
    })
  } catch {
    return Response.json(
      { detail: `Can't reach the backend at ${BACKEND_URL}. Is it running? (uv run backend)` },
      { status: 502 },
    )
  }

  const out = new Headers()
  for (const h of PASS_HEADERS) {
    const v = upstream.headers.get(h)
    if (v) out.set(h, v)
  }
  if (out.get("content-type")?.startsWith("text/event-stream")) {
    out.set("cache-control", "no-cache, no-transform")
    out.set("x-accel-buffering", "no")
  }
  return new Response(upstream.body, { status: upstream.status, headers: out })
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE }
