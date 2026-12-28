import {
  type Scope,
  breakdown,
  compare,
  changes,
  fit,
  markets,
  campaigns,
  money,
  pct,
  num,
  short,
  date,
  records,
  checks,
  checkNames,
} from "./history"

export type Ref = { label: string; panel: number; filter?: number; id?: string }
export type Finding = { text: string; refs: Ref[] }
const funnel = { label: "Funnel", panel: 0 },
  media = { label: "Media ledger", panel: 5 },
  crm = { label: "Request IDs", panel: 4 },
  log = { label: "Change log", panel: 3 }
const repeat = { label: "Repeat events", panel: 4, filter: 1 },
  rejects = { label: "Rejected leads", panel: 4, filter: 2 }
const result = (text: string, ...refs: Ref[]): Finding => ({ text, refs })
const pair = (p: number, n: number) => num(p) + " → " + num(n)
const dollars = (p: number, n: number) => money(p) + " → " + money(n)
// Backward compatibility only for pre-existing finding links. New questions run through analyst.ts.
export function finding(s: Scope, topic: string, id?: string): Finding {
  const [n, p] = compare(s)
  const cost =
    "Media spend " +
    dollars(p.cost, n.cost) +
    ". Cost per event " +
    dollars(p.cpe, n.cpe) +
    ", per unique request " +
    dollars(p.cpl, n.cpl) +
    ", per qualified lead " +
    dollars(p.cpq, n.cpq) +
    " and per booking " +
    dollars(p.cpb, n.cpb) +
    "."
  const volume =
    "Reported events " +
    pair(p.events, n.events) +
    ". Unique requests " +
    pair(p.requests, n.requests) +
    ", CRM receipts " +
    pair(p.crm, n.crm) +
    "."
  const wins =
    "Qualified leads " +
    pair(p.qualified, n.qualified) +
    ". Bookings " +
    pair(p.booked, n.booked) +
    ". The share of qualified leads booked within seven days " +
    (p.rate === n.rate && n.rate !== "—" ? "held at " + n.rate : "went from " + p.rate + " to " + n.rate) +
    "."
  const eventFact = n.duplicates
    ? n.duplicates +
      " extra " +
      (n.duplicates === 1
        ? "event came from an Express form. Both events share a request ID."
        : "events came from Express forms, each with two events under one request ID.")
    : "There are no repeat events in this selection."
  const geo = breakdown(s, "market").sort(
    (a, b) => a.now.booked - a.prev.booked - (b.now.booked - b.prev.booked),
  )
  const worst = geo[0],
    change = worst.prev.booked - worst.now.booked
  const geoDrop = p.booked - n.booked
  const outsideChange = "Outside-area requests " + pair(p.outside, n.outside) + "."
  const branch =
    !s.market && change > 0
      ? " " +
        worst.label +
        " had " +
        change +
        " fewer bookings. Outside-area leads there went from " +
        worst.prev.outside +
        " to " +
        worst.now.outside +
        "."
      : ""
  const quality =
    "Of " +
    n.crm +
    " CRM receipts, " +
    n.qualified +
    " qualified. " +
    n.outside +
    " were outside the service area, " +
    n.invalid +
    " had invalid contact details and " +
    n.unsupported +
    " requested unsupported moves."
  switch (topic) {
    case "request": {
      const r = records.find((r) => r.id === id)
      return r
        ? result(
            r.id +
              " · " +
              date(r.day) +
              " · " +
              markets[r.m - 1] +
              " · " +
              campaigns[r.c - 1] +
              ". " +
              r.events +
              " event(s), " +
              r.crm +
              " CRM receipt(s). " +
              fit[r.status] +
              ". " +
              (r.booked ? "Booked on day " + r.booked + "." : "No booking recorded by day seven."),
            { ...crm, label: r.id, id: r.id },
          )
        : result("I can’t match that ID to a fictional request. Check the request ledger.", crm)
    }
    case "events":
      return result(volume + " " + eventFact, n.duplicates ? repeat : crm, funnel, log)
    case "changes": {
      const edits = changes.filter(([w]) => w <= s.end && w > s.end - s.size)
      return result(
        (edits.map(([w, v, d]) => short(w * 7) + " · " + v + ". " + d).join(" ") ||
          "No deployment was logged in this period.") +
          " " +
          eventFact +
          " The log covers the fictional business. Live Google settings are under Sources.",
        log,
        n.duplicates ? repeat : crm,
      )
    }
    case "quality":
      return result(
        quality +
          " Outside-area requests " +
          pair(p.outside, n.outside) +
          ". Cost per qualified lead " +
          dollars(p.cpq, n.cpq) +
          ".",
        rejects,
        { label: "Markets", panel: 2 },
        media,
      )
    case "segment":
      return result(
        "Unique requests " +
          pair(p.requests, n.requests) +
          ". " +
          wins +
          " " +
          outsideChange +
          (n.outside > p.outside
            ? " Check service ZIPs against the targeting history before changing spend."
            : ""),
        { label: "Outside area", panel: 4, filter: 3 },
        funnel,
        log,
      )
    case "markets":
      return result(
        (change > 0 && geoDrop >= change
          ? worst.label +
            " accounts for " +
            change +
            " of " +
            geoDrop +
            " fewer bookings. Outside-area leads there went from " +
            worst.prev.outside +
            " to " +
            worst.now.outside +
            ". "
          : "Bookings by market. ") +
          geo
            .map(
              (g) =>
                g.label +
                " " +
                pair(g.prev.booked, g.now.booked) +
                " (" +
                pair(g.prev.qualified, g.now.qualified) +
                " qualified)",
            )
            .join(". ") +
          ". These totals compare all three markets for the selected campaign scope.",
        { label: "Markets", panel: 2 },
        rejects,
      )
    case "campaigns": {
      const groups = breakdown(s, "campaign").sort(
        (a, b) => (a.now.cpq || Infinity) - (b.now.cpq || Infinity),
      )
      return result(
        "Cost per qualified lead across campaigns. " +
          groups
            .map(
              (g) =>
                g.label +
                " " +
                money(g.now.cpq) +
                " (" +
                g.now.qualified +
                " qualified, " +
                g.now.booked +
                " booked)",
            )
            .join(". ") +
          ". A dash means no qualifying leads. Check service eligibility and margins before cutting spend. The records cannot establish incremental return.",
        { label: "Campaigns", panel: 1 },
        media,
        rejects,
      )
    }
    case "spend":
      return result(
        "Spend " +
          dollars(p.cost, n.cost) +
          " (" +
          (n.cost >= p.cost ? "+" : "−") +
          money(Math.abs(n.cost - p.cost)) +
          "). " +
          wins +
          branch +
          " Cost per booking " +
          dollars(p.cpb, n.cpb) +
          ".",
        media,
        funnel,
        { label: "Markets", panel: 2 },
      )
    case "cost":
      return result(
        cost +
          " " +
          (n.qualified
            ? money(n.cost) + " ÷ " + n.qualified + " qualified = " + money(n.cpq) + "."
            : "No qualified leads, so that cost is undefined.") +
          (n.cost > p.cost && n.qualified < p.qualified ? " Spend rose while fewer requests qualified." : ""),
        funnel,
        media,
        { label: "Qualified IDs", panel: 4, filter: 7 },
      )
    case "routing":
      return result(
        "Over 60 minutes to the assigned team " +
          pair(p.late, n.late) +
          ". " +
          (n.booked - n.slowWins) +
          " of " +
          n.onTime +
          " on-time leads booked (" +
          pct(n.booked - n.slowWins, n.onTime) +
          ") and " +
          n.slowWins +
          " of " +
          n.late +
          " late leads booked (" +
          pct(n.slowWins, n.late) +
          "). Timing alone cannot establish cause or first-contact time.",
        { label: "Late requests", panel: 4, filter: 5 },
        crm,
      )
    case "delivery":
      return result(
        volume +
          " " +
          (n.requests - n.crm) +
          " requests have no receipt. " +
          n.late +
          " received requests took over an hour to route. A late handoff still counts as delivered.",
        { label: "No receipt", panel: 4, filter: 6 },
        { label: "Late requests", panel: 4, filter: 5 },
      )
    case "attribution":
      return result(
        "Missing CRM click IDs " +
          pair(p.lost, n.lost) +
          " across " +
          n.crm +
          " current receipts. Campaign counts use the submitted source tied to the request ID. A missing CRM field does not prove a lost request.",
        { label: "Missing IDs", panel: 4, filter: 4 },
        crm,
      )
    case "bookings":
      return result(
        wins +
          branch +
          (s.market ? " " + outsideChange : "") +
          " A booking is a reservation. Payment is unverified.",
        { label: "Booked requests", panel: 4, filter: 8 },
        funnel,
        { label: "Markets", panel: 2 },
      )
    case "traffic":
      return result(
        "Paid visits " +
          pair(p.visits, n.visits) +
          ". Unique requests per visit " +
          pct(p.requests, p.visits) +
          " → " +
          pct(n.requests, n.visits) +
          ". " +
          volume,
        media,
        funnel,
      )
    case "trend": {
      const [recent, early] = compare({ ...s, size: 8, end: 15 })
      return result(
        "Over 16 weeks, comparing the first eight to the last eight, spend went from " +
          money(early.cost) +
          " to " +
          money(recent.cost) +
          ". Requests " +
          pair(early.requests, recent.requests) +
          ", qualified " +
          pair(early.qualified, recent.qualified) +
          ", bookings " +
          pair(early.booked, recent.booked) +
          ". This window alone cannot establish seasonality.",
        funnel,
        media,
      )
    }
    case "next":
      return result(
        (checks(n)
          .map(([alert, , , action], i) => (alert ? checkNames[i] + ". " + action : ""))
          .filter(Boolean)
          .slice(0, 2)
          .join(" ") || "None of the five checks flagged this period.") +
          " This review is read-only. No configuration change or future outcome is verified.",
        { label: "Checks", panel: 6 },
        log,
      )
    case "revenue":
      return result(
        "No invoices, payments, customer history or margins are connected. Revenue, profit, true CAC and ROAS are unknown. " +
          money(n.cost) +
          " in media spend produced " +
          n.booked +
          " recorded bookings, or " +
          money(n.cpb) +
          " per booking.",
        media,
        { label: "Bookings", panel: 4, filter: 8 },
      )
    case "overview":
      return result(
        volume + " " + eventFact + " " + wins + branch,
        n.duplicates ? repeat : crm,
        { label: "Markets", panel: 2 },
        funnel,
      )
    case "limits":
      return result(
        "I can check the fictional weekly records from Aug 31 to Dec 20, 2026. Choose a week or a 28- or 56-day window above. Live Google reports are separate under Sources. I can’t query other accounts.",
        { label: "Data scope", panel: 6 },
      )
    default:
      return result(
        "I can’t verify that from the available records. Ask about paid visits, lead quality, campaign costs, bookings, routing, or the tag changes.",
        { label: "Data scope", panel: 6 },
      )
  }
}
