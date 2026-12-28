import { sql } from "@/lib/journey/db"
import verified from "@/lib/journey/edi/verified.json"
import { getVercelOidcTokenSync } from "@vercel/oidc"
import { tracking as t, type Report, type Evidence } from "@/lib/journey/edi/model"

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
const names = ["ga4", "gtm", "search"] as const
const stamp = "Checked (UTC)"
const timestamp = (e?: Evidence) => Date.parse(String(e?.values[stamp]).replace(" ", "T") + "Z")
const summary = {
  ga4: "Last 30 minutes across all demo visitors. Event totals cannot identify an individual lead.",
  gtm: "Published container settings. A configured trigger alone cannot prove GA4 received an event.",
  search: "Organic Google Search only. Simulated ad visits are excluded.",
}

// A fresh response from a different property must never replace a demo snapshot.
function checked(
  k: (typeof names)[number],
  raw: Evidence["values"] | undefined,
  saved = false,
): Evidence | undefined {
  if (!raw) return
  const values: Evidence["values"] = {}
  for (const key of Object.keys(verified[k].values)) {
    const value = raw[key]
    if (typeof value !== "string" && typeof value !== "number") return
    values[key] = value
  }
  const count = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0
  if (
    k === "ga4" &&
    (values.Property !== t.ga ||
      values.Stream !== t.measurement ||
      !["page_view", "quote_start", "estimate_view", "generate_lead", "crm_received"].every((name) =>
        count(values[name]),
      ))
  )
    return
  if (k === "gtm") {
    if (values.Container !== t.gtm || !/^\d+$/.test(String(values.Version))) return
    for (const [name, value] of Object.entries(verified.gtm.values)) {
      if (name === stamp || name === "Version") continue
      if (values[name] !== value && !(value === t.measurement && values[name] === "Paused")) return
    }
  }
  if (
    k === "search" &&
    (values.Page !== t.site + "index.html" ||
      !/^\d{4}-\d{2}-\d{2} to \d{4}-\d{2}-\d{2}$/.test(String(values["Dates (PT)"])) ||
      !(
        (values.Clicks === "No rows" && values.Impressions === "No rows") ||
        (count(values.Clicks) && count(values.Impressions))
      ))
  )
    return
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(String(values[stamp]))) return
  const item: Evidence = {
    title: verified[k].title,
    status: "Verified",
    values,
    summary: k === "search" && values.Clicks === "No rows" ? verified.search.summary : summary[k],
  }
  const age = Date.now() - timestamp(item)
  return age >= -5000 && (saved || age < 60000) ? item : undefined
}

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
