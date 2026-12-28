export const home = "/easy-does-it"
export const landing = home + "/index.html"
export const channels = {
  direct: ["Direct visit", "", "", "", "", ""],
  google: ["Google Search", "cpc", "local_moves", "gclid", "quote_search_a", "local_movers"],
  facebook: ["Facebook", "paid_social", "packing_services", "fbclid", "packing_video_a", ""],
  instagram: ["Instagram", "paid_social", "packing_services", "fbclid", "packing_video_a", ""],
  bing: ["Bing", "cpc", "interstate_moves", "msclkid", "quote_search_b", "long_distance_movers"],
  linkedin: ["LinkedIn", "paid_social", "office_relocation", "li_fat_id", "office_move_guide", ""],
} as const
export const cases = {
  full: "Everything works",
  crm: "CRM drops the click ID",
  lost: "Lead never reaches the CRM",
  redirect: "Redirect strips the ID",
  duplicate: "Tag fires twice",
  utm: "UTMs only",
  denied: "Marketing declined",
  conflict: "Conflicting source",
  id: "Click ID only",
}
export type Channel = keyof typeof channels
export type Mode = keyof typeof cases
export function link(source: Channel, mode: Mode) {
  if (source === "direct") return landing
  const [, medium, campaign, , content, term] = channels[source]
  const p = new URLSearchParams({
    wd_demo: "1",
    wd_case: mode,
    utm_source: source,
    utm_medium: medium,
    utm_campaign: campaign,
    utm_content: content,
  })
  if (term) p.set("utm_term", term)
  return landing + "?" + p
}
export type JourneyEvent = { run: string; step: string; at: string; detail: Record<string, string> }
export type Evidence = {
  title: string
  summary: string
  values: Record<string, string | number>
  status?: string
}
export type Report = Record<string, Evidence>
export type Answer = { text: string; refs: string[]; engine: string }
export const tracking = {
  ga: "571785493",
  stream: "16642325524",
  measurement: "G-5FMVPB1Z24",
  gtm: "GTM-TJ3HKKQK",
  container: "6305433139/containers/329890792",
  site: "https://demos.tallkarol.com" + home + "/",
}
export const steps = [
  "visit",
  "quote_start",
  "estimate_view",
  "generate_lead",
  "crm_received",
  "qualified",
  "booked",
]
export const labels: Record<string, string> = {
  visit: "Landing page",
  quote_start: "Quote opened",
  estimate_view: "Estimate shown",
  generate_lead: "Lead submitted",
  crm_received: "CRM receipt",
  qualified: "Qualified",
  booked: "Booked",
  delivery_failed: "Delivery failed",
  tag: "Tag Manager",
  duplicate: "Second tag event",
  redirect: "After redirect",
  repair: "Record corrected",
}
export const find = (events: JourneyEvent[], step: string) => events.find((e) => e.step === step)
export function inspect(events: JourneyEvent[]) {
  const visit = find(events, "visit"),
    lead = find(events, "generate_lead"),
    received = find(events, "crm_received"),
    repair = find(events, "repair")
  const r = received?.detail,
    l = lead?.detail,
    v = visit?.detail
  if (!visit) return "Launch a visit to follow a quote through the website and CRM."
  if (!lead)
    return find(events, "estimate_view")
      ? "The visitor saw a price. No lead was submitted."
      : "This visit has no submitted lead yet."
  if (!received)
    return "The website accepted a lead. The CRM has no matching receipt. Retry delivery with the original lead ID."
  if (find(events, "delivery_failed"))
    return "Delivery failed on the first attempt. The retry produced one receipt for the original lead ID."
  if (repair)
    return "The original CRM record lacked a click ID. Only this record was corrected. The integration is unchanged."
  if (v?.mode === "denied") return "The CRM received the lead without advertising fields, as requested."
  if (v?.click && !find(events, "redirect")?.detail.click)
    return "The redirect dropped the click ID before the form loaded. The CRM received the lead."
  if (l?.click && !r?.click)
    return "The lead arrived, but the CRM dropped the click ID. The submitted quote still has it."
  if (find(events, "duplicate"))
    return "Two lead events entered the data layer for one submitted lead and one CRM receipt."
  if (v?.mode === "conflict")
    return "The UTM source and the click ID point to different platforms. The CRM kept both."
  if (v?.channel === "Direct visit") return "The CRM received a direct visit without campaign tags."
  if (!v?.click) return "The CRM received the lead. Only campaign labels are available for this visit."
  if (!v?.source) return "The click ID reached the CRM. No campaign label arrived."
  return "The same click ID appears on the visit, submitted quote and CRM receipt."
}
export function localReport(events: JourneyEvent[], run?: string): Report {
  const group = events.filter((e) => e.run === (run || events.at(-1)?.run))
  const latest = (step: string) => find(group, step)?.detail
  const visit = latest("visit"),
    lead = latest("generate_lead"),
    receipt = latest("crm_received")
  function details(keys: string[]) {
    const out: Record<string, string> = {}
    for (const ev of group.filter((e) => keys.includes(e.step))) {
      const prefix = labels[ev.step]
      out[prefix + " · UTC"] = new Date(ev.at).toISOString().slice(11, 19)
      for (const [k, v] of Object.entries(ev.detail)) if (v) out[prefix + " · " + k] = v
    }
    return out
  }
  const effectiveClick = latest("repair")?.click || receipt?.click
  const tally = (step: string) => events.filter((e) => e.step === step).length
  const bySource: Record<string, string> = {}
  for (const entry of events.filter((e) => e.step === "visit")) {
    const key = entry.detail.source || "Untagged"
    if ("UTM · " + key in bySource) continue
    const runs = new Set(
      events.filter((e) => e.step === "visit" && (e.detail.source || "Untagged") === key).map((e) => e.run),
    )
    const n = (s: string) => events.filter((e) => runs.has(e.run) && e.step === s).length
    bySource["UTM · " + key] = [
      "Visits " + runs.size,
      "Leads " + n("generate_lead"),
      "Receipts " + n("crm_received"),
      "Qualified " + n("qualified"),
      "Booked " + n("booked"),
    ].join(" · ")
  }
  return {
    visit: {
      title: "Website",
      summary: visit ? inspect(group) : "No visit selected.",
      values: details(["visit", "redirect", "tag"]),
    },
    lead: {
      title: "Quote form",
      summary: lead
        ? "One submitted request. Estimates and submissions are counted separately."
        : "No submitted lead for this visit.",
      values: {
        ...details(["quote_start", "estimate_view", "generate_lead", "duplicate"]),
        ...(lead ? { "Submitted click ID": lead.click || "Absent" } : {}),
      },
    },
    crm: {
      title: "Demo CRM",
      summary: receipt
        ? "Receipt " +
          receipt.id +
          " · " +
          (latest("booked") ? "Booked" : latest("qualified") ? "Qualified" : "New")
        : lead
          ? "No matching CRM receipt."
          : "Waiting for a submission.",
      values: {
        ...details(["delivery_failed", "crm_received", "repair", "qualified", "booked"]),
        ...(receipt
          ? {
              "Current click ID": effectiveClick || "Absent",
              "Submitted ID comparison": lead?.click
                ? effectiveClick === lead.click
                  ? "Match"
                  : "Missing in CRM"
                : "No click ID submitted",
            }
          : {}),
      },
    },
    funnel: {
      title: "Your test runs",
      summary: "This browser’s demo journeys over the last 24 hours. No ad costs, invoices or payments.",
      values: {
        Visits: tally("visit"),
        Estimates: tally("estimate_view"),
        "Unique submissions": tally("generate_lead"),
        "Browser lead events": tally("generate_lead") + tally("duplicate"),
        "CRM receipts": tally("crm_received"),
        "Missing receipts": tally("generate_lead") - tally("crm_received"),
        Qualified: tally("qualified"),
        Booked: tally("booked"),
        ...bySource,
      },
    },
    settings: {
      title: "Site settings",
      summary:
        "Easy Does It Moving Co. • fictional estimates in USD. Only explicit submissions count as leads. Paid clicks are simulated.",
      values: {
        "Landing page": tracking.site + "index.html",
        Indexing: "noindex, nofollow",
        "GTM target": tracking.gtm,
        "GA4 target": tracking.measurement,
        "Demo actions": "Restore and retry apply only to this request. Neither changes integration settings.",
        Marketing: "Google tags require opt-in. Ad personalization and ad storage disabled.",
        "Quote steps": "quote_start → estimate_view → generate_lead → crm_received",
        CRM: "One record per run. Qualification and booking are manual demo actions.",
      },
    },
  }
}
