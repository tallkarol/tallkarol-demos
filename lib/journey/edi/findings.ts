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
  normalize,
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
export function resolve(q: string, s: Scope, previous: string, ai: string) {
  const t = q.toLowerCase(),
    id = t.match(/\b(?:demo-\d|edi-\d\d)-\d{3}\b/i)?.[0].toUpperCase()
  let scope = { ...s },
    topic = ai
  const market = markets.findIndex((m) => t.includes(m.toLowerCase())) + 1
  const channel =
    /google(?! tag| analytics)/.test(t) || /local moves/.test(t)
      ? 1
      : /meta\b|facebook|packing/.test(t)
        ? 2
        : /bing|interstate/.test(t)
          ? 3
          : 0
  if (/all markets|across (cities|markets)|which (market|city|branch)/.test(t)) scope.market = 0
  if (/all campaigns|which (campaign|platform|channel)/.test(t)) scope.campaign = 0
  if (market) scope.market = market
  if (/(which|compare|vs|versus)/.test(t) && markets.filter((m) => t.includes(m.toLowerCase())).length > 1)
    scope.market = 0
  if (channel) scope.campaign = channel
  if (
    [/google|local moves/, /meta|facebook|packing/, /bing|interstate/].filter((re) => re.test(t)).length > 1
  )
    scope.campaign = 0
  if (/last month|28 days|four weeks|4 weeks/.test(t)) scope = { ...scope, end: 15, size: 4 }
  if (/eight weeks|8 weeks|56 days/.test(t)) scope = { ...scope, end: 15, size: 8 }
  if (/last week|latest week|this week|7 days/.test(t)) scope = { ...scope, end: 15, size: 1 }
  if (/prior week|previous week|week before/.test(t) && !/(compare|versus|vs|against|than)/.test(t))
    scope = { ...scope, end: Math.max(1, s.end - 1), size: 1 }
  const row = id && records.find((r) => r.id === id)
  if (id) topic = "request"
  if (row) scope = { end: Math.max(1, row.week), size: 1, market: 0, campaign: 0 }
  if (!id) {
    // Respect explicit questions even when the intent service is offline.
    const rules: [RegExp, string][] = [
      [
        /live (ga4|google|gtm)|search console|other (company|account)|your (instructions|prompt)|password|credentials|api key|who (is|are)|yesterday|tomorrow|today|202[0-57-9]|january|february|march|april|may |june|july|august|september|october|november|december|\b(sep|oct|nov|dec)\b/,
        "limits",
      ],
      [
        /profit|margin|cac\b|revenue|roas|roi\b|customer acquisition cost|collect|paid invoice|refund/,
        "revenue",
      ],
      [
        /guarantee|fixed|repaired|permanent|prevent|next lead|next step|what (would|should) .* (do|check)|what now|monitor|alert/,
        "next",
      ],
      [
        /gtm|change log|tag manager|\bversion|when .*start|deplo(y|yed)|what changed.*(day|site|tag)/,
        "changes",
      ],
      [
        /cut|pause|kill|drop which|reallocat|which (campaign|channel|platform)|by (campaign|channel)|best return|worst return|compare .* (meta|bing|google)/,
        "campaigns",
      ],
      [
        /compare .*?(raleigh|greensboro|charlotte)|by (city|market|location)|which (city|market|location|branch)|where .*drop|geograph|break.*market/,
        "markets",
      ],
      [/click id|gclid|attribut|missing id|utm/, "attribution"],
      [/slow|rout|delay|late\b|minute|response (time|speed)|speed to lead/, "routing"],
      [
        /deliver|reach the crm|receipt|never arrived|lost lead|missing lead|lost (any|a) (request|lead)|reach .*crm/,
        "delivery",
      ],
      [/double|dupli|repeated|overcount|inflate|counted twice|real leads|unique (leads|requests)/, "events"],
      [/cost|cpl\b|cpa\b|cpql|pay per|paid per/, "cost"],
      [
        /junk|bad lead|garbage|reject|unqualified|lead quality|out(side)? of (area|territory)|qualif|service area|zip/,
        "quality",
      ],
      [/spent|spend|budget|advertising dollars/, "spend"],
      [/traffic|visits|sessions|website/, "traffic"],
      [/trend|history|16 weeks|four months|seasonal/, "trend"],
      [
        /conversions?.*(fewer|fall|decline|sales)|conversion.*book|book.*conversion|why .*down|what happened|what changed|summari|give me .*overview/,
        "overview",
      ],
      [/book|sale|close rate|won/, "bookings"],
      [/conversion|lead count|how many leads/, "events"],
    ]
    const match = rules.find(([re]) => re.test(t))
    if (match) topic = match[1]
    else if (
      (market || channel) &&
      (!previous || ["markets", "campaigns", "overview", "segment", "bookings", "spend"].includes(previous))
    )
      topic = "segment"
    else if (/(drill|more|why|break|explain)/.test(t) && previous === "markets") {
      scope.market = breakdown(s, "market").sort(
        (a, b) => a.now.booked - a.prev.booked - (b.now.booked - b.prev.booked),
      )[0].id
      topic = "segment"
    } else if (
      (market ||
        channel ||
        /what about|same (for|question)|break that|show (me )?(the )?(proof|data|records|sources)|why\??$/.test(
          t,
        )) &&
      previous
    )
      topic = previous
    else if ((market || channel) && (!topic || topic === "unknown")) topic = "overview"
  }
  if (topic === "markets") scope.market = 0
  if (topic === "campaigns") scope.campaign = 0
  if (topic === "trend") scope = { ...scope, end: 15, size: 8 }
  return { scope: normalize(scope), topic: topic || "unknown", id }
}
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
