import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "node:crypto"
import { ask } from "@/lib/journey/edi/ask"
import { allow, records, uuid, write } from "@/lib/journey/edi/ledger"
import { localReport } from "@/lib/journey/edi/model"
import { google, runtimeIdentity } from "@/lib/journey/edi/google"

import { hosted } from "@/lib/journey/edi/verification"
import { readMemory, unavailable } from "@/lib/journey/edi/analyst"
import { keys } from "@/lib/journey/edi/cube"
import { normalize, type Scope } from "@/lib/journey/edi/history"

export const maxDuration = 55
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
    Number(req.headers.get("content-length")) > 12000
  )
    return reply({ error: "Invalid request" }, 403)
  const data = await req.json().catch(() => null)
  if (
    !data ||
    typeof data !== "object" ||
    JSON.stringify(data).length > (data.history === "weekly" ? 10800 : 3000) ||
    Object.values(data).some((x) => typeof x !== "string")
  )
    return reply({ error: "Invalid request" }, 400)
  const id = req.cookies.get(cookie)?.value
  const v = id && uuid.test(id) ? id : randomUUID()
  if (data.question?.trim()) {
    if (
      Object.keys(data).some(
        (key) =>
          !(
            data.history === "weekly"
              ? ["question", "history", "scope", "context"]
              : ["question", "previous", "run"]
          ).includes(key),
      )
    )
      return reply({ error: "Unknown demo request" }, 400)
    if (v !== id || data.question.length > 350 || data.previous?.length > 350)
      return reply({ error: "Refresh the demo and use a shorter question." }, 400)
    if ("history" in data) {
      if (data.history !== "weekly" || "run" in data) return reply({ error: "Unknown demo request" }, 400)
      let scope: Scope, context: ReturnType<typeof readMemory>
      try {
        const supplied = JSON.parse(data.scope)
        keys(supplied, ["market", "campaign", "end", "size"])
        scope = normalize(supplied)
        if (Object.entries(scope).some(([k, n]) => n !== supplied[k])) throw Error()
        context = readMemory(data.context || "")
      } catch {
        return reply({ error: "Invalid analysis context" }, 400)
      }
      try {
        if (!(await allow(v + "-ask", 30)))
          return reply({
            ...unavailable(),
            answer: "This session has reached its daily AI limit. The ledgers and reports remain available.",
          })
        return reply(
          await hosted(data.question, scope, context, {
            token: runtimeIdentity(),
            google,
            budget: () => allow("AI", 150),
            signal: AbortSignal.any([req.signal, AbortSignal.timeout(47000)]),
          }),
        )
      } catch {
        return reply(unavailable())
      }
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
