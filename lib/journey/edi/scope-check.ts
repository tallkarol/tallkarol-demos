import { tracking as t, type Evidence } from "./model"
import verified from "./verified.json"

export const names = ["ga4", "gtm", "search"] as const
const stamp = "Checked (UTC)"
const timestamp = (e?: Evidence) => Date.parse(String(e?.values[stamp]).replace(" ", "T") + "Z")
const summary = {
  ga4: "Last 30 minutes across all demo visitors. Event totals cannot identify an individual lead.",
  gtm: "Published container settings. A configured trigger alone cannot prove GA4 received an event.",
  search: "Organic Google Search only. Simulated ad visits are excluded.",
}

// A fresh response from a different property must never replace a demo snapshot.
export function checked(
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
