import { sql } from "@/lib/journey/db"
import verified from "./verified.json"
import { getVercelOidcTokenSync } from "@vercel/oidc"
import { tracking as t, type Report, type Evidence } from "./model"

const identity = "edi-demo@tallkarol-analytics-bridge.iam.gserviceaccount.com"
const audience =
  "//iam.googleapis.com/projects/501735723002/locations/global/workloadIdentityPools/edi-vercel/providers/demos"
async function api(url: string, token?: string, body?: object) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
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
  const access = await api(
    "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/" +
      identity +
      ":generateAccessToken",
    result.access_token,
    {
      scope: ["analytics.readonly", "tagmanager.readonly", "webmasters.readonly"].map(
        (s) => "https://www.googleapis.com/auth/" + s,
      ),
      lifetime: "1800s",
    },
  )
  credential = { value: access.accessToken, until: Date.now() + 1500000 }
  return credential.value
}
const memo = new Map<string, { until: number; result: Promise<Evidence> }>()
function source(title: string, seconds: number, read: (token: string) => Promise<Omit<Evidence, "title">>) {
  const cached = memo.get(title)
  if (cached && cached.until > Date.now()) return cached.result
  const result = auth()
    .then(read)
    .then((x) => ({
      ...x,
      title,
      status: "Verified",
      values: { ...x.values, "Checked (UTC)": new Date().toISOString().slice(0, 19).replace("T", " ") },
    }))
    .catch((e) => {
      console.warn("EDI reporting", title, e.message?.slice(0, 72))
      const pending = memo.get(title)
      if (pending) pending.until = Date.now() + 30000
      return {
        title,
        status: "Unavailable",
        summary: "No verified API response. Counts are unknown.",
        values: {},
      } as Evidence
    })
  memo.set(title, { until: Date.now() + seconds * 1000, result })
  return result
}
// Ask for a refresh when needed. The listener only sees an empty notification.
// While offline, the last actual read remains dated and switches to Snapshot.
async function studio(): Promise<Report> {
  const db = sql()
  const poll = async () =>
    (await db`select report,extract(epoch from now()-checked)::int as age from edi_google_reports where id=1`) as {
      report: Report
      age: number
    }[]
  let [row] = await poll()
  if (!row || row.age > 30) {
    await db`select pg_notify('edi_google_refresh', '')`
    for (let i = 0; i < 3 && (!row || row.age > 60); i++) {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      ;[row] = await poll()
    }
  }
  if (!row) return verified
  if (row.age <= 60) for (const e of Object.values(row.report)) e.status = "Verified"
  if (row.age <= 60)
    row.report.ga4.summary =
      "Last 30 minutes across all demo visitors. Event totals cannot identify an individual lead."
  return row.report
}
export async function google(): Promise<Report> {
  const data = await getSources()
  const leadCount = data.ga4.values.generate_lead
  const summary =
    data.ga4.summary +
    " Reported lead events (generate_lead) · " +
    leadCount +
    ". A form opening (quote_start) is a separate event."
  return { ...data, ga4: { ...data.ga4, summary } }
}
async function getSources(): Promise<Report> {
  const cached = await studio().catch(() => verified)
  if (cached.ga4.status === "Verified") return cached
  const [ga4, gtm, search] = await Promise.all([
    source("GA4 Realtime", 15, async (token) => {
      const r = await api(
        "https://analyticsdata.googleapis.com/v1beta/properties/" + t.ga + ":runRealtimeReport",
        token,
        {
          dimensions: [{ name: "eventName" }],
          metrics: [{ name: "eventCount" }],
          dimensionFilter: {
            filter: {
              fieldName: "eventName",
              inListFilter: {
                values: ["page_view", "quote_start", "estimate_view", "generate_lead", "crm_received"],
              },
            },
          },
        },
      )
      const values: Evidence["values"] = { Property: t.ga }
      for (const name of ["page_view", "quote_start", "estimate_view", "generate_lead", "crm_received"]) {
        const row = r.rows?.find(
          (x: { dimensionValues: { value: string }[] }) => x.dimensionValues[0].value === name,
        )
        values[name] = Number(row?.metricValues?.[0]?.value || 0)
      }
      return {
        summary: "Last 30 minutes across all demo visitors. Event totals cannot identify an individual lead.",
        values,
      }
    }),
    source("Tag Manager", 180, async (token) => {
      const c = await api(
        "https://tagmanager.googleapis.com/tagmanager/v2/accounts/" + t.container + "/versions:live",
        token,
      )
      const values: Evidence["values"] = { Container: t.gtm, "Live version": c.containerVersionId }
      for (const tag of c.tag || []) {
        const id = tag.parameter?.find((p: { key: string }) =>
          ["tagId", "destinationId", "measurementIdOverride"].includes(p.key),
        )?.value
        if (id === t.measurement) values[tag.name] = tag.paused ? "Paused" : id
      }
      for (const trigger of c.trigger || []) {
        const pattern = trigger.customEventFilter?.[0]?.parameter?.find(
          (p: { key: string }) => p.key === "arg1",
        )?.value
        if (pattern) values[trigger.name] = pattern
        for (const tag of c.tag || [])
          if (tag.type === "gaawe" && tag.firingTriggerId?.includes(trigger.triggerId))
            values["Event tag → trigger"] = tag.name + " → " + trigger.name
      }
      return {
        summary:
          "Published container settings. A configured trigger alone cannot prove GA4 received an event.",
        values,
      }
    }),
    source("Search Console", 900, async (token) => {
      const date = (n: number) => new Date(Date.now() - 86400000 * n).toISOString().slice(0, 10)
      const startDate = date(30),
        endDate = date(3)
      const data = await api(
        "https://www.googleapis.com/webmasters/v3/sites/" +
          encodeURIComponent(t.site) +
          "/searchAnalytics/query",
        token,
        {
          startDate,
          endDate,
          dimensions: ["page"],
          dimensionFilterGroups: [
            { filters: [{ dimension: "page", operator: "equals", expression: t.site + "index.html" }] },
          ],
        },
      )
      const row = data.rows?.[0]
      return {
        summary: row
          ? "Organic Google Search only. Simulated ad visits are excluded."
          : "No organic search rows for this noindex page. Paid test visits do not create organic search clicks.",
        values: {
          Page: t.site + "index.html",
          "Dates (PT)": startDate + " to " + endDate,
          Clicks: row?.clicks ?? "No rows",
          Impressions: row?.impressions ?? "No rows",
        },
      }
    }),
  ])
  return {
    ga4: ga4.status === "Verified" ? ga4 : cached.ga4,
    gtm: gtm.status === "Verified" ? gtm : cached.gtm,
    search: search.status === "Verified" ? search : cached.search,
  }
}
