// Read-only operations over the immutable moving-company case. The model never emits code or SQL.
import {
  campaigns,
  changes,
  date,
  describe,
  fit,
  markets,
  money,
  period,
  records,
  traffic,
  type Scope,
  type Row,
} from "./history"

export const channels = campaigns.map((c) => c.split(" · ")[0])
const bool = ["yes", "no"]
export const dimensions = {
  market: markets,
  campaign: channels,
  weekday: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  month: [...new Set(records.map((r) => date(r.day).slice(0, 7)))],
  form: ["Standard", "Express"],
  quality: fit,
  receipt: bool,
  booked: bool,
  qualified: bool,
  repeated: bool,
  missingClick: bool,
  routing: ["Within hour", "Over hour", "Unreceived"],
}
export const metrics = {
  requests: "Unique requests",
  events: "Conversion events",
  extra: "Extra events",
  duplicates: "Repeated requests",
  receipts: "CRM receipts",
  unmatched: "No CRM receipt",
  missingClick: "Missing CRM click IDs",
  qualified: "Qualified",
  rejected: "Unqualified",
  outside: "Outside area",
  invalid: "Invalid contact",
  unsupported: "Unsupported move",
  booked: "Bookings",
  unbooked: "No booking",
  late: "Over 60 minutes",
  onTime: "Within 60 minutes",
  avgMinutes: "Mean routing minutes",
  medianMinutes: "Median routing minutes",
  avgBookingDay: "Mean days to book",
  deliveryRate: "Receipts / requests",
  qualificationRate: "Qualified / requests",
  bookingRate: "Bookings / requests",
  closeRate: "Bookings / qualified",
  lateRate: "Late / receipts",
  outsideRate: "Outside / requests",
  spend: "Spend",
  visits: "Paid visits",
  costPerLead: "Cost / request",
  costPerEvent: "Cost / event",
  costPerQualified: "Cost / qualified",
  costPerBooking: "Cost / booking",
  costPerVisit: "Cost / visit",
  visitRate: "Requests / visits",
  ids: "Request IDs",
  details: "Submission details",
}
type Dimension = keyof typeof dimensions
type Group = Dimension | "week" | "date" | "bookingDay" | "id"
type Metric = keyof typeof metrics
type Where = Partial<Record<Dimension | "id", string[]>>
export type Query = {
  start: string
  end: string
  compare: boolean
  by: Group[]
  metrics: Metric[]
  where: Where
  exclude: Where
  minMinutes?: number
  maxMinutes?: number
  minBookingDay?: number
  maxBookingDay?: number
}
export type Scalar = number | string | null
type Values = Partial<Record<Metric, Scalar>>
export type Cell = {
  label: string
  now: Values
  prior?: Values
  rows: Row[]
  before: Row[]
  ads: typeof traffic
  priorAds: typeof traffic
}
const first = date(0),
  last = date(111)
const labels = Array.from({ length: 16 }, (_, i) => period(i))
const day = (iso: string) => Math.round((Date.parse(iso) - Date.parse(first)) / 86400000)
export const plain = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype
export function keys(x: unknown, allowed: string[]): asserts x is Record<string, unknown> {
  if (!plain(x) || Object.keys(x).some((k) => !allowed.includes(k)))
    throw Error("Unknown field. Allowed keys are " + allowed.join(", "))
}
function member<T extends string>(x: unknown, allowed: readonly T[]): T {
  const item = allowed.find((a) => typeof x === "string" && x.toLowerCase() === a.toLowerCase())
  if (!item)
    throw Error(
      "Value outside the data dictionary. Choose " + allowed.slice(0, 12).join(", ") + " or state the limit.",
    )
  return item
}
function array<T>(x: unknown, parse: (item: unknown) => T, max = 12) {
  if (!Array.isArray(x) || x.length > max) throw Error("Expected an array of at most " + max + " items.")
  return [...new Set(x.map(parse))]
}
const dims = Object.keys(dimensions) as Dimension[]
const groups: Group[] = [...dims, "week", "date", "bookingDay", "id"]
const ids = records.map((r) => r.id)
function where(x: unknown): Where {
  keys(x, [...dims, "id"])
  const out: Where = {}
  for (const [k, v] of Object.entries(x)) {
    const key = k as keyof Where
    const allowed = key === "id" ? ids : dimensions[key]
    const values = array(Array.isArray(v) ? v : [v], (a) => member(a, allowed))
    if (!values.length) throw Error("Empty filter")
    out[key] = values
  }
  return out
}
function iso(x: unknown) {
  if (
    typeof x !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(x) ||
    x < first ||
    x > last ||
    isNaN(Date.parse(x)) ||
    date(day(x)) !== x
  )
    throw Error("Use ISO dates between " + first + " and " + last)
  return x
}
const ranges = ["minMinutes", "maxMinutes", "minBookingDay", "maxBookingDay"] as const
const media = new Set([
  "spend",
  "visits",
  "costPerLead",
  "costPerEvent",
  "costPerQualified",
  "costPerBooking",
  "visitRate",
  "costPerVisit",
])
export function parseQuery(x: unknown): Query {
  keys(x, ["start", "end", "compare", "where", "exclude", "by", "metrics", ...ranges])
  const q: Query = {
    start: iso(x.start),
    end: iso(x.end),
    compare: x.compare === true,
    by: array(x.by ?? [], (v) => member(v, groups), 2),
    metrics: array(x.metrics, (v) => member(v, Object.keys(metrics) as Metric[])),
    where: where(x.where ?? {}),
    exclude: where(x.exclude ?? {}),
  }
  if (typeof x.compare !== "boolean" || !q.metrics.length || q.start > q.end)
    throw Error("Provide metrics, compare true/false, and an ordered date range.")
  const start = day(q.start),
    end = day(q.end)
  if (q.compare && start - (end - start + 1) < 0)
    throw Error("Prior period outside history. Use compare false for the available range.")
  for (const field of ranges) {
    const n = x[field]
    if (n === undefined) continue
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 100000)
      throw Error("Use nonnegative whole range bounds.")
    q[field] = n
  }
  if (
    (q.minMinutes ?? 0) > (q.maxMinutes ?? Infinity) ||
    (q.minBookingDay ?? 0) > (q.maxBookingDay ?? Infinity)
  )
    throw Error("Range bounds reversed.")
  const fields = [...Object.keys(q.where), ...Object.keys(q.exclude), ...q.by]
  if (q.compare && q.by.some((k) => k === "month" || k === "id"))
    throw Error(
      "Absolute months and unique IDs do not align across periods. Request separate reads with compare false.",
    )
  if (q.by.includes("week") && (start % 7 !== 0 || end % 7 !== 6))
    throw Error("Weekly groupings require whole Monday to Sunday periods.")
  if (
    q.metrics.some((k) => media.has(k)) &&
    (start % 7 !== 0 ||
      end % 7 !== 6 ||
      ranges.some((k) => q[k] !== undefined) ||
      fields.some((k) => !["week", "market", "campaign"].includes(k)))
  )
    throw Error(
      "Media exists only for complete Mon–Sun weeks by campaign and market. Never allocate spend to individual people, dates, forms or outcomes. Read broader spend separately only if relevant.",
    )
  for (const key of Object.keys(q.where) as (keyof Where)[]) {
    if (q.where[key]?.some((v) => q.exclude[key]?.includes(v)))
      throw Error("Conflicting inclusion and exclusion.")
  }
  return q
}
export function defaultSlice(s: Scope) {
  return {
    start: date((s.end - s.size + 1) * 7),
    end: date(s.end * 7 + 6),
    compare: true,
    where: {
      ...(s.market ? { market: [markets[s.market - 1]] } : {}),
      ...(s.campaign ? { campaign: [channels[s.campaign - 1]] } : {}),
    },
  }
}
export function boundaries(q: Query) {
  const start = day(q.start),
    end = day(q.end),
    length = end - start + 1
  return { start, end, prior: start - length, length }
}
export function scopeText(q: Query) {
  const { start, prior } = boundaries(q)
  return [
    q.start + " – " + q.end,
    q.compare ? "vs " + date(prior) + " – " + date(start - 1) : "",
    ...[q.where, q.exclude].flatMap((f, i) =>
      Object.entries(f).map(([k, v]) => (i ? "exclude " : "") + k + " = " + v.join(" or ")),
    ),
    ...ranges.map((k) => (q[k] !== undefined ? k + " " + q[k] : "")),
    q.by.length ? "by " + q.by.join(" × ") : "",
  ]
    .filter(Boolean)
    .join(" · ")
}
const yes = (v: unknown) => (v ? "yes" : "no")
function dimension(r: Row, k: Group): string {
  switch (k) {
    case "weekday":
      return dimensions.weekday[r.day % 7]
    case "month":
      return date(r.day).slice(0, 7)
    case "market":
      return markets[r.m - 1]
    case "campaign":
      return channels[r.c - 1]
    case "form":
      return r.express ? "Express" : "Standard"
    case "quality":
      return fit[r.status]
    case "receipt":
      return yes(r.crm)
    case "booked":
      return yes(r.booked)
    case "qualified":
      return yes(r.status === 1)
    case "repeated":
      return yes(r.events > 1)
    case "missingClick":
      return yes(r.lost)
    case "routing":
      return !r.crm ? "Unreceived" : r.mins > 60 ? "Over hour" : "Within hour"
    case "bookingDay":
      return r.booked ? "Booked on follow-up day " + r.booked : "No booking"
    case "date":
      return date(r.day)
    case "week":
      return labels[r.week]
    case "id":
      return r.id
  }
}
const ratio = (a: number, b: number) => (b ? a / b : null)
const mean = (ns: number[]) =>
  ratio(
    ns.reduce((a, b) => a + b, 0),
    ns.length,
  )
const median = (ns: number[]) => {
  const a = [...ns].sort((a, b) => a - b)
  return a.length ? (a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2 : null
}
function measure(keys: Metric[], rows: Row[], ads: typeof traffic): Values {
  const requests = rows.length,
    events = rows.reduce((n, r) => n + r.events, 0)
  const receipts = rows.filter((r) => r.crm),
    times = receipts.map((r) => r.mins)
  const count = (fn: (r: Row) => boolean) => rows.filter(fn).length
  const winners = rows.filter((r) => r.booked),
    qualified = count((r) => r.status === 1),
    booked = winners.length
  const late = count((r) => r.mins > 60),
    outside = count((r) => r.status === 2)
  const spend = ads.reduce((n, t) => n + t.dollars, 0),
    visits = ads.reduce((n, t) => n + t.visits, 0)
  const values: Record<Metric, Scalar> = {
    requests,
    events,
    extra: events - requests,
    duplicates: count((r) => r.events > 1),
    receipts: receipts.length,
    unmatched: requests - receipts.length,
    missingClick: count((r) => r.lost),
    qualified,
    rejected: receipts.length - qualified,
    outside,
    invalid: count((r) => r.status === 3),
    unsupported: count((r) => r.status === 4),
    booked,
    unbooked: requests - booked,
    late,
    onTime: receipts.length - late,
    avgMinutes: mean(times),
    medianMinutes: median(times),
    avgBookingDay: mean(winners.map((r) => r.booked)),
    deliveryRate: ratio(receipts.length, requests),
    qualificationRate: ratio(qualified, requests),
    bookingRate: ratio(booked, requests),
    closeRate: ratio(booked, qualified),
    lateRate: ratio(late, receipts.length),
    outsideRate: ratio(outside, requests),
    spend,
    visits,
    costPerLead: ratio(spend, requests),
    costPerEvent: ratio(spend, events),
    costPerQualified: ratio(spend, qualified),
    costPerBooking: ratio(spend, booked),
    costPerVisit: ratio(spend, visits),
    visitRate: ratio(requests, visits),
    ids:
      rows
        .slice(0, 20)
        .map((r) => r.id)
        .join(", ") + (rows.length > 20 ? " (first 20)" : "") || "None",
    details:
      rows
        .slice(0, 3)
        .map((r) => describe(r).join(" | "))
        .join(" / ") || "None",
  }
  return Object.fromEntries(keys.map((k) => [k, values[k]]))
}
export function run(q: Query): Cell[] {
  const { start, end, length } = boundaries(q)
  const bins = new Map<string, Cell>()
  const collect = (name: string) => {
    let b = bins.get(name)
    if (!b) {
      b = { label: name, now: {}, rows: [], before: [], ads: [], priorAds: [] }
      bins.set(name, b)
    }
    return b
  }
  const rowFields =
    [...Object.keys(q.where), ...Object.keys(q.exclude), ...q.by].some(
      (k) => k !== "market" && k !== "campaign" && k !== "week",
    ) || ranges.some((k) => q[k] !== undefined)
  function eligible(get: (key: keyof Where) => string) {
    return [q.where, q.exclude].every((f, i) =>
      Object.entries(f).every(([k, vs]) => vs.includes(get(k as keyof Where)) === !i),
    )
  }
  for (const prev of q.compare ? [true, false] : [false]) {
    const offset = prev ? length : 0
    for (const r of records) {
      if (r.day + offset < start || r.day + offset > end || !eligible((k) => dimension(r, k))) continue
      if (
        (q.minMinutes != null || q.maxMinutes != null) &&
        (!r.crm || r.mins < (q.minMinutes ?? 0) || r.mins > (q.maxMinutes ?? Infinity))
      )
        continue
      if (
        (q.minBookingDay != null || q.maxBookingDay != null) &&
        (!r.booked || r.booked < (q.minBookingDay ?? 1) || r.booked > (q.maxBookingDay ?? 7))
      )
        continue
      const label =
        q.by
          .map((k) =>
            k === "week"
              ? labels[Math.floor((r.day + offset) / 7)]
              : k === "date"
                ? date(r.day + offset)
                : dimension(r, k),
          )
          .join(" / ") || "Total"
      collect(label)[prev ? "before" : "rows"].push(r)
    }
    if (!rowFields && start % 7 === 0 && end % 7 === 6) {
      for (const a of traffic) {
        const w = a.week + offset / 7
        if (
          7 * w < start ||
          7 * w > end ||
          !eligible((k) => (k === "market" ? markets[a.m - 1] : channels[a.c - 1]))
        )
          continue
        const name =
          q.by
            .map((k) => (k === "week" ? labels[w] : k === "market" ? markets[a.m - 1] : channels[a.c - 1]))
            .join(" / ") || "Total"
        collect(name)[prev ? "priorAds" : "ads"].push(a)
      }
    }
  }
  if (!bins.size && !q.by.length) collect("Total")
  if (bins.size > 40) throw Error("Over 40 groups. Narrow the date range or remove a grouping.")
  return [...bins.values()].map((b) => ({
    ...b,
    now: measure(q.metrics, b.rows, b.ads),
    prior: q.compare ? measure(q.metrics, b.before, b.priorAds) : undefined,
  }))
}
export function display(key: string, v: Scalar) {
  if (v === null) return "n/a"
  if (typeof v === "string") return v
  if (key === "spend" || key.startsWith("cost")) return money(v)
  if (key.endsWith("Rate")) return +(v * 100).toFixed(2) + "%"
  return (+v.toFixed(2)).toLocaleString("en-US")
}
export function change(key: string, a: Scalar, b: Scalar) {
  if (typeof a !== "number" || typeof b !== "number") return "n/a"
  const n = a - b
  return (n > 0 ? "+" : "") + (key.endsWith("Rate") ? +(n * 100).toFixed(2) + " pp" : display(key, n))
}
export function releases(q: Query) {
  const { start, end } = boundaries(q)
  return changes
    .filter(([w]) => w * 7 >= start && w * 7 <= end)
    .map(([w, title, note, team]) => [date(w * 7), title, note, team].join(" · "))
}
