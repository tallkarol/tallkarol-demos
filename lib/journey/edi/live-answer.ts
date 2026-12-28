import type { Answer, Report } from "./model"

export const liveTopics = [
  "visit",
  "crm",
  "ga4",
  "gtm",
  "search",
  "funnel",
  "settings",
  "prevention",
  "unsupported",
  "unknown",
]

export function liveAnswer(question: string, report: Report, topic: string, engine: string): Answer {
  function answer(text: string): Answer {
    const refs = [...new Set(Array.from(text.matchAll(/\[([a-z0-9]+)\]/g), (m) => m[1]))]
    return { text, refs, engine }
  }
  const q = question.toLowerCase(),
    { visit, lead, crm, ga4, gtm, search, funnel } = report
  const v = crm.values,
    f = funnel.values,
    id = lead.values["Lead submitted · id"]
  const restored = v["Record corrected · click"],
    retried = v["CRM receipt · retried"]
  const prefix = id ? "Request " + id + " [lead]. " : ""
  const stamp = (key: string) =>
    (report[key].status === "Snapshot" ? "Saved snapshot" : "Checked") +
    " at " +
    report[key].values["Checked (UTC)"] +
    " UTC. "
  const duplicate = lead.values["Second tag event · event"] !== undefined
  const counts = id
    ? (duplicate ? "Two" : "One") +
      " browser generate_lead " +
      (duplicate ? "events" : "event") +
      ", one submitted request [lead] and " +
      (v["CRM receipt · id"] ? "one CRM receipt" : "no CRM receipt") +
      " [crm]. "
    : ""
  const prevention =
    /next (lead|quote|request)|guarantee|permanen|prevent|won.t happen|happen again|fixed|after the fix|changed .*integration|change the integration|after .*correction|repaired/.test(
      q,
    )
  if (
    prevention ||
    topic === "prevention" ||
    ((restored || retried) && /chang|restor|correct|retry|fix|integration/.test(q))
  )
    return answer(
      prefix +
        (restored
          ? "Only this CRM record was corrected. Its original receipt lacked the click ID. The restored value " +
            restored +
            " matches the quote [lead] [crm]. "
          : retried
            ? "Retrying the original request produced one CRM receipt [crm]. "
            : visit.summary + " [visit] ") +
        "This test made no integration change. It cannot establish what happens to the next lead. Replay the same path with a fresh ID to check recurrence [settings].",
    )
  if (/spend|cost per|campaign .*cut|budget|roas|revenue|profit|payment/.test(q) || topic === "unsupported")
    return answer(
      "This live test contains no paid media costs, invoices or payments [funnel]. Use Investigation to compare fictional campaign spend and cost per qualified lead.",
    )
  if (/search console|organic|index|seo/.test(q) || topic === "search") {
    const rows = search.values
    return answer(
      stamp("search") +
        "Search Console · " +
        rows["Dates (PT)"] +
        " PT. " +
        (rows.Clicks === "No rows"
          ? "No rows. Click and impression counts and the reason for the absence are unknown."
          : rows.Clicks + " clicks and " + rows.Impressions + " impressions.") +
        " Paid test visits are outside this report [search]. The page requests no indexing [settings].",
    )
  }
  if (/tag manager|gtm|trigger/.test(q) || (topic === "gtm" && !duplicate))
    return answer(
      stamp("gtm") +
        "Published GTM v" +
        gtm.values.Version +
        " · " +
        gtm.values["Event tag → trigger"] +
        ". The trigger matches " +
        gtm.values["Quote steps only"] +
        ". This snapshot alone cannot establish what changed, when a problem started or whether a hit arrived [gtm]. Use Investigation for the fictional version history.",
    )
  if (/ga4|google analytics|realtime/.test(q) || (topic === "ga4" && !duplicate))
    return answer(
      stamp("ga4") +
        "Across all demo visitors in this 30-minute window, GA4 reports " +
        ga4.values.generate_lead +
        " generate_lead and " +
        ga4.values.crm_received +
        " crm_received events. A quote_start is only an opening. Aggregate counts cannot verify one request [ga4]. " +
        (id
          ? "For this visit, " + counts
          : "This browser has " + f["Unique submissions"] + " submissions in 24 hours [funnel]."),
    )
  if (
    /all (runs|tests|visits)|my tests|my runs|24 hours|this browser/.test(q) ||
    (!duplicate && topic === "funnel" && !/this (lead|quote|request|visit)/.test(q))
  ) {
    const key = Object.keys(f).find((k) => k.startsWith("UTM · ") && q.includes(k.slice(6)))
    return answer(
      "This browser only, last 24 hours. " +
        (key
          ? key + " · " + f[key]
          : f["Browser lead events"] +
            " browser lead events, " +
            f["Unique submissions"] +
            " submissions, " +
            f["CRM receipts"] +
            " receipts, " +
            f.Qualified +
            " qualified and " +
            f.Booked +
            " booked") +
        ". These are demo stages [funnel].",
    )
  }
  if (topic === "settings" || /consent|privacy|settings/.test(q))
    return answer(
      report.settings.summary +
        " " +
        report.settings.values.Marketing +
        " [settings] " +
        visit.summary +
        " [visit]",
    )
  if (
    (topic === "unknown" || !topic) &&
    !/lead|request|quote|crm|click|source|book|qualif|event|utm|redirect|arrive|deliver/.test(q)
  )
    return answer(
      "I can’t verify that from a demo visit. Ask about the submitted quote, CRM receipt or Google reports [settings].",
    )
  const click = lead.values["Submitted click ID"]
  const comparison = click
    ? " Submitted click ID · " +
      click +
      " [lead]. Current CRM value · " +
      (v["Current click ID"] || "no receipt") +
      " [crm]."
    : ""
  if (duplicate)
    return answer(
      prefix + counts + "The double fire is visible in the browser trace. GA4 totals cover everyone [ga4].",
    )
  const stages = /status|qualif|book|current stage/.test(q)
  if (stages && id) return answer(prefix + crm.summary + " [crm]. " + counts)
  if (v["Submitted ID comparison"] === "Missing in CRM")
    return answer(
      prefix +
        "The submitted click ID " +
        click +
        " [lead] is missing from the matching CRM receipt [crm]. Restore the ID on this record, then repeat the test to check the integration.",
    )
  return answer(
    prefix + visit.summary + " [visit] " + (id ? comparison : "") + (id && !click ? " " + counts : ""),
  )
}
