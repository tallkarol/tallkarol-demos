import weeks from "../../../data/easy-history.json"

export const markets = ["Charlotte", "Raleigh", "Greensboro"]
export const campaigns = ["Google · Local moves", "Meta · Packing", "Bing · Interstate"]
export const fit = ["No receipt", "Qualified", "Outside area", "Invalid contact", "Unsupported move"]
export const scopes = ["All markets", ...markets]
export const sources = ["All campaigns", ...campaigns]
export const panels = ["Funnel", "Campaigns", "Markets", "Changes", "Requests", "Spend", "Checks"]
export const filters = [
  "All requests",
  "Repeat events",
  "Unqualified",
  "Outside area",
  "Missing click ID",
  "Late routing",
  "No receipt",
  "Qualified",
  "Booked",
  "Routed in 60 min",
]
export const topics = [
  "overview",
  "events",
  "quality",
  "markets",
  "campaigns",
  "cost",
  "changes",
  "routing",
  "delivery",
  "attribution",
  "bookings",
  "spend",
  "revenue",
  "traffic",
  "limits",
  "next",
  "unknown",
  "request",
  "trend",
  "segment",
]
export type Scope = { end: number; size: number; market: number; campaign: number }
export const initial: Scope = { end: 15, size: 1, market: 0, campaign: 0 }
export function normalize(input: Partial<Scope>): Scope {
  const valid = (n: unknown, min: number, max: number): n is number =>
    typeof n === "number" && Number.isInteger(n) && n >= min && n <= max
  const size = input.size === 4 || input.size === 8 ? input.size : 1
  return {
    end: valid(input.end, size * 2 - 1, 15) ? input.end : 15,
    size,
    market: valid(input.market, 0, 3) ? input.market : 0,
    campaign: valid(input.campaign, 0, 3) ? input.campaign : 0,
  }
}
export const date = (day: number) => new Date(Date.UTC(2026, 7, 31 + day)).toISOString().slice(0, 10)
export const short = (day: number) =>
  new Date(date(day)).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" })
export function period(end: number, size = 1) {
  const l = short((end + 1 - size) * 7),
    r = short(end * 7 + 6)
  return l + "–" + (l.slice(0, 3) === r.slice(0, 3) ? r.slice(4) : r)
}
export const num = (n: number) => n.toLocaleString("en-US")
export const money = (n: number) =>
  Number.isFinite(n)
    ? "$" +
      n.toLocaleString("en-US", {
        minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
        maximumFractionDigits: 2,
      })
    : "—"
export const pct = (n: number, d: number) => (d ? +((100 * n) / d).toFixed(1) + "%" : "—")
export const delta = (n: number, p: number) =>
  n === p ? "flat" : !p ? "new" : (n > p ? "+" : "−") + pct(Math.abs(n - p), p)
export const direction = (n: number, p: number) =>
  n === p ? "held steady" : !p ? "rose to " + num(n) : (n > p ? "rose " : "fell ") + pct(Math.abs(n - p), p)
export const records = weeks.flatMap(({ requests }, week) =>
  requests.map(([id, day, m, c, events, crm, mins, status, booked, express, lost]) => ({
    id: String(id),
    week,
    day: week * 7 + Number(day),
    m: Number(m) + 1,
    c: Number(c) + 1,
    events: Number(events),
    crm: Number(crm),
    mins: Number(mins),
    status: Number(status),
    booked: Number(booked),
    express: Boolean(express),
    lost: Boolean(lost),
  })),
)
export type Row = (typeof records)[number]
export const traffic = weeks.flatMap(({ traffic }, week) =>
  traffic.map(([m, c, dollars, visits]) => ({ week, m: m + 1, c: c + 1, dollars, visits })),
)
export function matches(r: Row, f: number) {
  return (
    [
      true,
      r.events > 1,
      r.status > 1,
      r.status === 2,
      r.lost,
      r.mins > 60,
      !r.crm,
      r.status === 1,
      Boolean(r.booked),
      r.crm === 1 && r.mins <= 60,
    ][f] || false
  )
}
export function totals(s: Scope) {
  const test = (r: { week: number; m: number; c: number }) =>
    r.week <= s.end &&
    r.week > s.end - s.size &&
    (!s.market || s.market === r.m) &&
    (!s.campaign || s.campaign === r.c)
  const rows = records.filter(test),
    ads = traffic.filter(test)
  const count = (f: number) => rows.filter((r) => matches(r, f)).length
  const cost = ads.reduce((a, r) => a + r.dollars, 0),
    visits = ads.reduce((a, r) => a + r.visits, 0)
  const requests = rows.length,
    events = rows.reduce((a, r) => a + r.events, 0)
  const qualified = count(7),
    booked = count(8),
    late = count(5),
    crm = requests - count(6),
    slowWins = rows.filter((r) => r.booked && r.mins > 60).length
  return {
    rows,
    ads,
    cost,
    visits,
    requests,
    events,
    crm,
    qualified,
    booked,
    late,
    slowWins,
    lost: count(4),
    outside: count(3),
    invalid: rows.filter((r) => r.status === 3).length,
    unsupported: rows.filter((r) => r.status === 4).length,
    duplicates: events - requests,
    onTime: crm - late,
    cpq: cost / qualified,
    cpl: cost / requests,
    cpe: cost / events,
    cpb: cost / booked,
    rate: pct(booked, qualified),
    label: period(s.end, s.size),
  }
}
export type Totals = ReturnType<typeof totals>
export function compare(s: Scope) {
  return [totals(s), totals({ ...s, end: s.end - s.size })] as const
}
export function breakdown(s: Scope, key: "market" | "campaign") {
  return (key === "market" ? markets : campaigns).map((label, i) => {
    const [now, prev] = compare({ ...s, [key]: i + 1 })
    return { label, now, prev, id: i + 1 }
  })
}
export const changes = [
  [0, "GTM v15", "Quote success sends generate_lead once per confirmed request.", "Measurement"],
  [4, "Website 3.6", "Express quote launches alongside the standard form. Both send quote_success.", "Web"],
  [8, "GTM v16", "Add estimate_view to the price step. No change to lead triggers.", "Measurement"],
  [12, "GTM v17", "Add service market to the existing quote_success tag.", "Measurement"],
  [13, "CRM routes 4.1", "Split dispatch by origin ZIP. Track minutes to the assigned team.", "Operations"],
  [
    15,
    "GTM v18",
    "Add a lead tag on express_complete. Express also sends quote_success, still matched by the existing tag.",
    "Measurement",
  ],
  [
    15,
    "Raleigh · Meta",
    "Expand packing campaign targeting beyond the prior ZIP list. Eligibility rules stay the same.",
    "Paid media",
  ],
] as const
export const checkNames = ["Event count", "Lead quality", "Routing time", "CRM delivery", "Attribution"]
export function checks(t: Totals) {
  return [
    [
      t.duplicates > 0,
      t.duplicates + " extra events",
      "Measurement",
      "Replay both form types with one ID each and check for a single event per ID.",
    ],
    [
      t.crm > 0 && t.qualified / t.crm < 0.7,
      t.qualified + " of " + t.crm + " qualify",
      "Paid media",
      "Compare the rejected ZIPs with campaign targeting and the service map.",
    ],
    [
      t.crm > 0 && t.late / t.crm > 0.1,
      t.late + " over 60 min",
      "Operations",
      "Check assignment timestamps against the dispatch rules.",
    ],
    [
      t.crm < t.requests,
      t.requests - t.crm + " unmatched",
      "Integrations",
      "Reconcile the receipt log against unique form IDs before any retries.",
    ],
    [
      t.lost > 0,
      t.lost + " missing IDs",
      "Integrations",
      "Compare the submitted click ID with the stored field on each receipt.",
    ],
  ] as const
}
export const metricRows = [
  ["Media spend", "cost", 5, 0],
  ["Paid visits", "visits", 5, 0],
  ["Reported conversions", "events", 4, 1],
  ["Unique requests", "requests", 4, 0],
  ["CRM receipts", "crm", 4, 0],
  ["Routed in 60 min", "onTime", 4, 9],
  ["Qualified leads", "qualified", 4, 7],
  ["Bookings within 7 days", "booked", 4, 8],
] as const
export const costRows = [
  ["Reported conversion", "cpe"],
  ["Unique lead", "cpl"],
  ["Qualified lead", "cpq"],
  ["Booking", "cpb"],
] as const
export function describe(r: Row) {
  return [
    r.id,
    date(r.day),
    scopes[r.m],
    sources[r.c],
    r.express ? "Express" : "Standard",
    r.events,
    r.crm,
    r.crm ? r.mins : "",
    fit[r.status],
    r.booked || "",
    r.crm ? (r.lost ? "Missing" : "Match") : "No receipt",
  ]
}
export const columns = [
  "Request ID",
  "Date",
  "Market",
  "Campaign",
  "Form",
  "Events",
  "Receipts",
  "Route minutes",
  "CRM status",
  "Booked day",
  "Click ID",
]
