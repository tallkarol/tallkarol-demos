import { sql } from "@/lib/journey/db"
import verified from "./verified.json"
import { getVercelOidcTokenSync } from "@vercel/oidc"
import { checked, names } from "./scope-check"
export { checked } from "./scope-check"
import { type Report, type Evidence } from "@/lib/journey/edi/model"

const identity = "edi-demo@tallkarol-analytics-bridge.iam.gserviceaccount.com"
const audience =
  "//iam.googleapis.com/projects/501735723002/locations/global/workloadIdentityPools/edi-vercel/providers/demos"
async function api(url: string, token?: string, body?: object) {
  const res = await fetch(url, {
    redirect: "error",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(token && !body ? 15000 : 4500),
  })
  if (!res.ok) throw new Error(new URL(url).hostname + " " + res.status)
  return res.json()
}
export function runtimeIdentity() {
  if (process.env.VERCEL_ENV !== "production") return ""
  try {
    return getVercelOidcTokenSync()
  } catch {
    return ""
  }
}
let credential: { value: string; until: number } | undefined
async function auth() {
  if (credential && credential.until > Date.now()) return credential.value
  const oidc = runtimeIdentity()
  if (!oidc)
    throw new Error(
      process.env.VERCEL_ENV === "production" ? "Runtime identity unavailable" : "Production only",
    )
  const result = await api("https://sts.googleapis.com/v1/token", undefined, {
    grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
    audience,
    scope: "https://www.googleapis.com/auth/cloud-platform",
    requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
    subjectTokenType: "urn:ietf:params:oauth:token-type:jwt",
    subjectToken: oidc,
  })
  const id = await api(
    "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/" + identity + ":generateIdToken",
    result.access_token,
    { audience: "https://demos.tallkarol.com/api/easy-does-it/google-reader", includeEmail: true },
  )
  if (!id.token) throw Error("No identity token")
  credential = { value: id.token, until: Date.now() + 300000 }
  return credential.value
}

// No inbound fields or browser headers are forwarded to Railway.
const reader = "https://edi-google-reader-production.up.railway.app/report"

async function saved(): Promise<Report> {
  try {
    const db = sql()
    const [row] = (await db`select report from edi_google_reports where id=1`) as { report: Report }[]
    if (row?.report) return row.report
  } catch {
    console.warn("Demo report cache unavailable")
  }
  return verified
}

async function refresh(): Promise<Report> {
  const prior = await saved()
  const result: Report = {}
  let changed = false
  let response: Record<string, Evidence["values"]> = {}
  try {
    response = await api(reader, await auth())
  } catch (e) {
    console.warn("Demo reports unavailable", e instanceof Error ? e.message.slice(0, 70) : "unknown")
  }
  const snapshots: Report = {}
  for (const key of names) {
    const current = checked(key, response?.[key])
    if (current) changed = true
    const original = current || checked(key, prior[key]?.values, true) || verified[key]
    const snapshot = {
      ...original,
      status: "Snapshot",
      summary: key === "search" ? original.summary : verified[key].summary,
    }
    snapshots[key] = snapshot
    result[key] = current || snapshot
  }
  if (changed) {
    try {
      const db = sql()
      await db`insert into edi_google_reports (id,report) values (1,${JSON.stringify(snapshots)}::jsonb)
        on conflict(id) do update set report=excluded.report,checked=clock_timestamp()`
    } catch {
      console.warn("Could not save demo snapshot")
    }
  }
  return result
}

// The reader also coalesces requests across Vercel instances.
let pending: Promise<Report> | undefined,
  until = 0
export async function google(): Promise<Report> {
  if (!pending || Date.now() > until) {
    until = Date.now() + 15000
    pending = refresh()
  }
  const data = await pending
  const ga4 = data.ga4
  return {
    ...data,
    ga4: {
      ...ga4,
      summary:
        ga4.summary +
        " Reported lead events (generate_lead) · " +
        ga4.values.generate_lead +
        ". A form opening (quote_start) is a separate event.",
    },
  }
}
