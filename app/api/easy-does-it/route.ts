import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { ask, plan } from "@/lib/journey/edi/ask"
import { records, uuid, write } from "@/lib/journey/edi/ledger"
import { localReport } from "@/lib/journey/edi/model"
import { google } from "@/lib/journey/edi/google"

export const maxDuration = 40
export const dynamic = "force-dynamic"
const cookie = "edi_demo"
function reply(body: object, status = 200, visitor?: string) {
  const res = NextResponse.json(body, { status, headers: { "Cache-Control": "private,no-store" } })
  if (visitor)
    res.cookies.set(cookie, visitor, {
      path: "/api/easy-does-it",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 86400,
    })
  return res
}
export async function GET(req: NextRequest) {
  const v = req.cookies.get(cookie)?.value
  if (req.nextUrl.search) {
    if (req.nextUrl.search !== "?sources=1") return reply({ error: "Unknown demo request" }, 400)
    return reply({ sources: await google() })
  }
  return v && uuid.test(v) ? reply({ events: await records(v) }) : reply({ events: [] }, 200, randomUUID())
}
export async function POST(req: NextRequest) {
  if (
    req.headers.get("origin") !== req.nextUrl.protocol + "//" + req.headers.get("host") ||
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 3500
  )
    return reply({ error: "Invalid request" }, 403)
  const data = await req.json().catch(() => null)
  if (
    !data ||
    typeof data !== "object" ||
    JSON.stringify(data).length > 3000 ||
    Object.values(data).some((x) => typeof x !== "string")
  )
    return reply({ error: "Invalid request" }, 400)
  const id = req.cookies.get(cookie)?.value
  const v = id && uuid.test(id) ? id : randomUUID()
  if (data.question?.trim()) {
    if (Object.keys(data).some((key) => !["question", "previous", "run", "history"].includes(key)))
      return reply({ error: "Unknown demo request" }, 400)
    if (v !== id || data.question.length > 350 || data.previous?.length > 350)
      return reply({ error: "Refresh the demo and use a shorter question." }, 400)
    if ("history" in data) {
      if (data.history !== "weekly" || "run" in data) return reply({ error: "Unknown demo request" }, 400)
      return reply(await plan(v, data.question, data.previous || "", true))
    }
    const [events, sources] = await Promise.all([records(v), google()])
    const report = { ...localReport(events, data.run), ...sources }
    const answer = await ask(v, data.question, data.previous || "", report)
    return reply({ answer, report })
  }
  if (!(await write(v, data)))
    return reply({ error: "This step is unavailable. Reopen the demo and start a fresh visit." }, 409)
  return reply({ events: await records(v) }, 200, v === id ? undefined : v)
}
