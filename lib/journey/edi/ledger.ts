import { sql } from "@/lib/journey/db"
import { cases, channels, find, type Channel, type JourneyEvent, type Mode } from "./model"

export const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
export async function records(v: string) {
  return (await sql()`select run,step,at,detail from edi_journey where visitor=${v} and at > now()-interval '24 hours' order by at`) as JourneyEvent[]
}
export async function allow(key: string, limit: number) {
  const rows = await sql()`insert into edi_quota(bucket) values(${key})
    on conflict(bucket,day) do update set calls=edi_quota.calls+1 where edi_quota.calls<${limit} returning calls`
  return Array.isArray(rows) && rows.length > 0
}
const cities =
  "Charlotte Raleigh Asheville Greensboro Charleston Columbia Greenville Atlanta Savannah Knoxville Nashville Richmond Norfolk Jacksonville".split(
    " ",
  )
const sizes = ["small", "apt", "house", "office"]
type Fields = Record<string, string>
function marketing(d: Fields) {
  return Object.fromEntries(
    ["source", "medium", "campaign", "content", "term", "click", "key"]
      .filter((k) => d[k])
      .map((k) => [k, d[k]]),
  )
}
export async function write(v: string, data: Fields) {
  const { run, step } = data
  if (!uuid.test(run)) return false
  const past = (await records(v)).filter((e) => e.run === run)
  if (find(past, step)) return true
  const current = (s: string) => find(past, s)?.detail
  const visit = current("visit"),
    estimate = current("estimate_view"),
    lead = current("generate_lead"),
    receipt = current("crm_received")
  const rows: { step: string; detail: Fields }[] = []
  const add = (name: string, detail: Fields = {}) => rows.push({ step: name, detail })
  const mode = visit?.mode || (data.mode as Mode)
  if (step === "visit") {
    if (!Object.hasOwn(cases, mode) || !Object.hasOwn(channels, data.channel)) return false
    if (!(await allow(v + "-visit", 60)) || !(await allow("visits", 1500))) return false
    const [label, medium, campaign, key, content, term] = channels[data.channel as Channel]
    const denied = mode === "denied"
    const tags: Fields = {}
    if (!denied && data.channel !== "direct" && mode !== "id") {
      const conflict = mode === "conflict"
      const src = conflict ? (data.channel === "google" ? "facebook" : "google") : data.channel
      if (
        data.source !== src ||
        data.medium !== (conflict ? (src === "google" ? "cpc" : "paid_social") : medium) ||
        data.campaign !== campaign ||
        data.content !== content ||
        (data.term || "") !== term
      )
        return false
      Object.assign(tags, { source: src, medium: data.medium, campaign, content, term })
    }
    if (!denied && data.channel !== "direct" && mode !== "utm") {
      if (data.click !== "DEMO_" + key + "_" + run.slice(0, 8)) return false
      Object.assign(tags, { click: data.click, key })
    }
    add("visit", {
      ...tags,
      mode,
      channel: denied ? "Withheld" : label,
      analytics: !denied && data.analytics === "yes" ? "Allowed" : "Off",
    })
    const redirected = { ...tags }
    if (mode === "redirect") {
      delete redirected.click
      delete redirected.key
    }
    add("redirect", redirected)
  } else if (!visit) return false
  else if (step === "tag" && visit.analytics === "Allowed")
    add("tag", { script: data.loaded === "yes" ? "Loaded" : "Unavailable" })
  else if (step === "quote_start") add(step)
  else if (step === "estimate_view" && current("quote_start")) {
    if (
      !cities.includes(data.from) ||
      !cities.includes(data.to) ||
      !sizes.includes(data.size) ||
      !/^\d{3,4}$/.test(data.low) ||
      !/^\d{3,4}$/.test(data.high)
    )
      return false
    add(step, {
      from: data.from,
      to: data.to,
      size: data.size,
      packing: data.packing === "yes" ? "Yes" : "No",
      estimate: "$" + data.low + " – $" + data.high,
    })
  } else if (step === "generate_lead" && estimate) {
    const fromForm = marketing(data)
    if (JSON.stringify(fromForm) !== JSON.stringify(marketing(current("redirect")!))) return false
    const submitted = { ...fromForm, ...estimate, id: "EDI-" + run.slice(0, 8).toUpperCase() }
    add(step, submitted)
    if (mode === "duplicate") add("duplicate", { event: "generate_lead" })
    if (mode === "lost") add("delivery_failed", { error: "Simulated delivery interruption" })
    else {
      const mapped: Fields = { ...submitted }
      if (mode === "crm") {
        delete mapped.click
        delete mapped.key
      }
      add("crm_received", mapped)
    }
  } else if (step === "crm_received" && lead && current("delivery_failed"))
    add(step, { ...lead, retried: "Yes" })
  else if (step === "repair" && receipt && lead?.click && !receipt.click)
    add(step, { id: receipt.id, click: lead.click, key: lead.key })
  else if (step === "qualified" && receipt) add(step, { id: receipt.id })
  else if (step === "booked" && current("qualified")) add(step, { id: receipt!.id })
  else return false
  const db = sql()
  await db.transaction(
    rows.map(
      (row) =>
        db`insert into edi_journey(visitor,run,step,detail) values(${v},${run},${row.step},${JSON.stringify(row.detail)}::jsonb) on conflict do nothing`,
    ),
  )
  return true
}
