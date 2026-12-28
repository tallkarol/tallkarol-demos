"use client"
import { useEffect, useRef, useState } from "react"
import {
  ArrowUp,
  ArrowUpRight,
  ArrowRight,
  FileText,
  Download,
  ChevronRight,
  ChevronLeft,
  Printer,
  X,
  Check,
  ShieldCheck,
  RefreshCw,
  AlertCircle,
} from "lucide-react"
import {
  initial,
  normalize,
  totals,
  compare,
  short,
  period,
  delta,
  direction,
  money,
  num,
  pct,
  scopes,
  sources,
  panels,
  filters,
  topics,
  breakdown,
  changes,
  fit,
  checks,
  checkNames,
  costRows,
  metricRows,
  describe,
  columns,
  matches,
  records,
  date,
  type Row,
  type Scope,
} from "@/lib/journey/edi/history"
import { finding, type Ref } from "@/lib/journey/edi/findings"
import { Workpaper } from "./Workpaper"
import type { Presenter } from "./presenter"
import { type Analysis, shareRecipe, sharedBook, blank } from "@/lib/journey/edi/workbook"
import { scopeText } from "@/lib/journey/edi/cube"
import { home } from "@/lib/journey/edi/model"

type Turn = { q: string; scope: Scope; topic?: string; id?: string; engine: string; analysis?: Analysis }
const label = (s: Scope) => [period(s.end, s.size), scopes[s.market], sources[s.campaign]].join(" · ")

const weeks = Array.from({ length: 16 }, (_, i) => i)
const pick = (n: number, list: unknown[]) => (Number.isInteger(n) && n >= 0 && n < list.length ? n : 0)
function download(name: string, rows: (string | number)[][]) {
  const csv = rows
    .map((row) => row.map((cell) => '"' + String(cell).replaceAll('"', '""') + '"').join(","))
    .join("\r\n")
  const a = document.createElement("a")
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
  a.download = "easy-does-it-" + name + ".csv"
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function Trend({ s, choose }: { s: Scope; choose: (i: number) => void }) {
  const [hover, setHover] = useState<number>()
  const series = weeks.map((end) => totals({ ...s, end, size: 1 }))
  const max = Math.max(...series.map((t) => t.events), 1)
  const x = (i: number) => 14 + i * 36,
    y = (v: number) => 125 - (105 * v) / max
  const line = (metric: "events" | "booked" | "requests") =>
    series.map((t, i) => (i ? "L" : "M") + x(i) + " " + y(t[metric])).join(" ")
  const focus = hover ?? s.end
  const t = series[focus]
  return (
    <div className="trend">
      <div className="legend">
        <span>Conversions</span>
        <span>Requests</span>
        <span>Booked</span>
      </div>
      <div className="plot" onMouseLeave={() => setHover(undefined)}>
        <svg viewBox="0 0 568 136" preserveAspectRatio="none" width="100%" aria-hidden="true">
          <defs>
            <linearGradient id="tint" x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="#0d9385" stopOpacity=".15" />
              <stop offset="1" stopColor="#0d9385" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[20, 55, 90, 125].map((v) => (
            <path key={v} d={"M0 " + v + "h568"} stroke="#d3dcd4" strokeDasharray="3 4" />
          ))}
          <rect
            x={Math.max(0, x(s.end - s.size + 1) - 14)}
            y={5}
            width={36 * s.size - 8}
            height={127}
            rx={7}
            fill="#006965"
            opacity=".065"
          />
          <path d={line("events") + " L554 125 H14 Z"} fill="url(#tint)" />
          <path d={line("events")} fill="none" stroke="#006965" strokeWidth="3.1" strokeLinejoin="round" />
          <path d={line("requests")} fill="none" stroke="#657870" strokeWidth="2" strokeDasharray="3 4" />
          <path d={line("booked")} fill="none" stroke="#c05d2e" strokeWidth="3" strokeLinejoin="round" />
          <path d={"M" + x(focus) + " 7 V130"} stroke="#79918b" strokeDasharray="3 4" />
          {(["events", "requests", "booked"] as const).map((metric, i) => (
            <circle
              key={metric}
              cx={x(focus)}
              cy={y(t[metric])}
              r={metric === "requests" && t.requests === t.events ? 0 : 5}
              fill={["#006965", "#657870", "#c05d2e"][i]}
              stroke="#fffefa"
              strokeWidth={2}
            />
          ))}
        </svg>
        <div className="targets">
          {series.map((item, i) => (
            <button
              key={i}
              aria-label={
                item.label +
                ", " +
                item.events +
                " events, " +
                item.requests +
                " requests, " +
                item.booked +
                " booked"
              }
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(undefined)}
              onClick={() => choose(i)}
              title={i === 0 ? "Show as prior week" : undefined}
            />
          ))}
        </div>
        {hover !== undefined && (
          <div className="peek" style={{ left: "clamp(0px, " + (hover * 6.25 - 9) + "%, 100% - 143px)" }}>
            <strong>{t.label}</strong>
            {t.events} events
            <br />
            {t.requests} requests
            <br />
            {t.booked} booked
          </div>
        )}
      </div>
      <div className="dates">
        <span>Aug 31</span>
        <span>Sep 28</span>
        <span>Oct 26</span>
        <span>Nov 23</span>
        <span>Dec 20</span>
      </div>
    </div>
  )
}
function Summary({ s, choose }: { s: Scope; choose: (i: number) => void }) {
  const [n, p] = compare(s)
  return (
    <section className="intro">
      <div className="kicker">
        <span className="signal" />
        {n.label} vs {p.label} · 2026
      </div>
      <h1>
        Conversions {direction(n.events, p.events)}.<br />
        <em>Bookings {direction(n.booked, p.booked)}.</em>
      </h1>
      <p>
        {n.duplicates > 0
          ? n.events + " conversion events came from " + n.requests + " unique requests. "
          : n.requests + " unique requests produced " + n.events + " conversion events. "}
        {n.qualified === p.qualified
          ? "Qualified volume held at " + n.qualified + "."
          : "Qualified leads " +
            (n.qualified > p.qualified ? "rose" : "fell") +
            " from " +
            p.qualified +
            " to " +
            n.qualified +
            "."}{" "}
        {n.rate === p.rate && n.rate !== "—"
          ? "In both periods, " + n.rate + " of qualified leads booked (" + p.booked + " → " + n.booked + ")."
          : n.booked + " booked within seven days."}
      </p>
      <Trend s={s} choose={choose} />
    </section>
  )
}

function Report({ s, close }: { s: Scope; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const [n, p] = compare(s),
    market = breakdown(s, "market")
  const drop = [...market].sort((a, b) => a.now.booked - a.prev.booked - (b.now.booked - b.prev.booked))[0]
  return (
    <dialog ref={ref} aria-label="Acquisition Performance Report" onCancel={close} className="paper">
      <div className="paperbar">
        <button className="ibtn" onClick={() => window.print()}>
          <Printer size={15} /> Print / Save PDF
        </button>
        <button aria-label="Close report" onClick={close}>
          <X size={20} />
        </button>
      </div>
      <article>
        <div className="kicker">WhereDidMyLeadsGo &nbsp; / &nbsp; Fictional investigation</div>
        <h2>Acquisition Performance Report</h2>
        <p>
          Easy Does It Moving Co. · {label(s)} · 2026 vs {p.label}
        </p>
        <h3>
          Conversions {direction(n.events, p.events)}. Bookings {direction(n.booked, p.booked)}.
        </h3>
        <p>
          {n.duplicates ? "Use " + n.requests + " unique requests for planning. " : ""}
          {n.qualified && p.qualified
            ? "Cost per qualified lead moved from " + money(p.cpq) + " to " + money(n.cpq) + ". "
            : ""}
          {n.rate === p.rate && n.rate !== "—"
            ? "Both groups booked at " + n.rate + " of qualified leads. "
            : ""}
          {!s.market && n.booked < p.booked
            ? drop.label +
              " saw the largest drop, from " +
              drop.prev.booked +
              " bookings to " +
              drop.now.booked +
              "."
            : ""}
        </p>
        <table>
          <thead>
            <tr>
              <th>Measure</th>
              <th>{p.label}</th>
              <th>{n.label}</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            {metricRows.map(([name, key]) => (
              <tr key={key}>
                <td>{name}</td>
                <td>{key === "cost" ? money(p.cost) : num(p[key])}</td>
                <td>{key === "cost" ? money(n.cost) : num(n[key])}</td>
                <td>{delta(n[key], p[key])}</td>
              </tr>
            ))}
            {costRows.map(([name, key]) => (
              <tr key={key}>
                <td>Cost per {name.toLowerCase()}</td>
                <td>{money(p[key])}</td>
                <td>{money(n[key])}</td>
                <td>{isFinite(p[key] + n[key]) ? delta(n[key], p[key]) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h4>What the records show</h4>
        <p>
          {n.duplicates
            ? n.duplicates +
              " excess events match Express forms after GTM v18 introduced overlapping triggers. "
            : "No additional events per request. "}
          {n.crm - n.qualified} receipts failed qualification, including {n.outside} outside the service area.{" "}
          {n.lost} receipts lack a submitted click ID.
        </p>
        {!s.market && (
          <p>
            {market.map((m) => m.label + " " + m.prev.booked + " → " + m.now.booked).join("  /  ")} bookings.
          </p>
        )}
        <h4>What to check next</h4>
        {checks(n).some(([a]) => a) ? (
          checks(n).map(
            ([active, note, owner, action], i) =>
              active && (
                <p key={i}>
                  <strong>{owner} · </strong>
                  {action}
                </p>
              ),
          )
        ) : (
          <p>No open checks. Reconcile again at the next close.</p>
        )}
        <div className="footnote">
          Sources · Fictional paid media ledger, form events, CRM and deployment log. Joined by request ID.
          Same-length submission windows with seven days for each booking. Paid visits and spend use campaign
          and market totals. No invoices or margins. The data cannot establish lost revenue or the cause of a
          booking change.
        </div>
        <div className="printrefs">
          {[
            [4, "Requests"],
            [5, "Spend"],
            [3, "Changes"],
            [6, "Checks"],
          ].map(([key, title]) => (
            <a key={key} href={location.origin + home + "?" + params(s) + "&view=" + key}>
              {title} ↗
            </a>
          ))}
        </div>
      </article>
    </dialog>
  )
}
function params(s: Scope) {
  return new URLSearchParams({
    week: String(s.end + 1),
    weeks: String(s.size),
    market: String(s.market),
    campaign: String(s.campaign),
  })
}
function Detail({ r }: { r: Row }) {
  return (
    <div className="recorddetail">
      <div>
        <small>Form · {date(r.day)}</small>
        <b>{r.id}</b>
        {r.express ? "Express" : "Standard"} · {sources[r.c]}
      </div>
      <div>
        <small>Event log · {r.events} × generate_lead</small>
        <b>quote_success</b>
        {r.events > 1 ? "express_complete also fired" : "One matching trigger"}
      </div>
      <div>
        <small>CRM · {r.crm} receipt</small>
        <b>{r.crm ? r.id : "No matching ID"}</b>
        {r.crm
          ? (r.lost ? "Click ID missing" : "Click ID matches") + " · " + r.mins + " min to team"
          : "Delivery unverified"}
      </div>
      <div>
        <small>Outcome · 7 days</small>
        <b>{fit[r.status]}</b>
        {r.booked ? "Booked on day " + r.booked : "No booking recorded"}
      </div>
    </div>
  )
}
type Nav = (ref: Ref, scope?: Scope) => void
function Ledger({ s, f, id, open }: { s: Scope; f: number; id: string; open: Nav }) {
  const [n, p] = compare(s)
  const [query, search] = useState("")
  const [page, go] = useState(0)
  const rows = [...n.rows, ...p.rows].filter(
    (r) => matches(r, f) && r.id.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const selected = rows.find((r) => r.id === id)
  const pages = Math.ceil(rows.length / 8)
  return (
    <>
      <div className="rowtools">
        <select
          aria-label="Filter requests"
          value={f}
          onChange={(e) => {
            open({ label: "", panel: 4, filter: +e.target.value })
            go(0)
            search("")
          }}
        >
          {filters.map((name, i) => (
            <option value={i} key={name}>
              {name}
            </option>
          ))}
        </select>
        <input
          aria-label="Search request ID"
          placeholder="Find request ID"
          value={query}
          onChange={(e) => {
            go(0)
            search(e.target.value)
          }}
        />
        <button
          className="itext"
          disabled={!rows.length}
          onClick={() => download("requests", [columns, ...rows.map(describe)])}
        >
          <Download size={15} /> CSV · {num(rows.length)}
        </button>
      </div>
      <p className="explain">
        Both periods · {rows.filter((r) => r.week > s.end - s.size).length} current and{" "}
        {rows.filter((r) => r.week <= s.end - s.size).length} previous. Select an ID to compare source
        records.
      </p>
      {selected && <Detail r={selected} />}
      <div className="tbl">
        <table>
          <thead>
            <tr>
              {["Request ID", "Date", "Market", "Form", "Events", "CRM", "To team", "Quality", "Booked"].map(
                (h) => (
                  <th key={h}>{h}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * 8, (page + 1) * 8).map((r) => (
              <tr key={r.id} className={r.id === id ? "chosen" : ""}>
                <td>
                  <button
                    className="itext"
                    onClick={() => open({ label: "", panel: 4, filter: f, id: r.id === id ? "" : r.id })}
                  >
                    {r.id} <ChevronRight size={13} />
                  </button>
                </td>
                <td>{short(r.day)}</td>
                <td>{scopes[r.m]}</td>
                <td>{r.express ? "Express" : "Standard"}</td>
                <td>{r.events}</td>
                <td>{r.crm}</td>
                <td>{r.crm ? r.mins + "m" : "—"}</td>
                <td>{fit[r.status]}</td>
                <td>{r.booked ? "Day " + r.booked : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 ? (
        <div className="pager">
          <button aria-label="Previous page" disabled={!page} onClick={() => go(page - 1)}>
            <ChevronLeft size={17} />
          </button>
          {page + 1} of {pages}
          <button aria-label="Next page" disabled={page + 1 >= pages} onClick={() => go(page + 1)}>
            <ChevronRight size={17} />
          </button>
        </div>
      ) : (
        !rows.length && <p className="explain">No matching requests in either period.</p>
      )}
    </>
  )
}
function Evidence({
  s,
  panel,
  f,
  id,
  open,
  update,
}: {
  s: Scope
  panel: number
  f: number
  id: string
  open: Nav
  update: (s: Scope) => void
}) {
  const [n, p] = compare(s)
  const format = (key: string, value: number) => (key === "cost" ? money(value) : num(value))
  if (panel === 4) return <Ledger key={label(s) + f} s={s} f={f} id={id} open={open} />
  if (panel === 5) {
    const rows = [...n.ads, ...p.ads].map((r) => [
      period(r.week),
      scopes[r.m],
      sources[r.c],
      r.dollars,
      r.visits,
    ])
    const header = ["Week", "Market", "Campaign", "Spend (USD)", "Paid visits"]
    return (
      <>
        <div className="rowtools">
          <b>Weekly media ledger</b>
          <button className="itext" onClick={() => download("media", [header, ...rows])}>
            <Download size={15} /> CSV · {rows.length}
          </button>
        </div>
        <div className="tbl">
          <table>
            <thead>
              <tr>
                {header.map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j}>{j === 3 ? money(+v) : v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )
  }
  if (panel === 1 || panel === 2) {
    const key = panel === 1 ? "campaign" : "market"
    return (
      <>
        <p className="explain">
          Compare all {key}s · {panel === 1 ? scopes[s.market] : sources[s.campaign]} · {n.label}. Select a
          name to narrow the investigation. Arrows run from previous to current.
        </p>
        <div className="tbl">
          <table>
            <thead>
              <tr>
                {[
                  panel === 1 ? "Campaign" : "Market",
                  "Spend",
                  "Requests",
                  "Qualified",
                  "Outside area",
                  "Bookings",
                  "Per qualified",
                  "Per booking",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {breakdown(s, key).map(({ label, now: a, prev: b, id }) => (
                <tr key={id} className={s[key] === id ? "chosen" : ""}>
                  <td>
                    <button className="itext" onClick={() => update({ ...s, [key]: id })}>
                      {label} <ArrowUpRight size={14} />
                    </button>
                  </td>
                  <td>{money(a.cost)}</td>
                  {(["requests", "qualified", "outside", "booked"] as const).map((k) => (
                    <td key={k}>
                      <span>{b[k]} → </span>
                      {a[k]}
                    </td>
                  ))}
                  <td>{money(a.cpq)}</td>
                  <td>{money(a.cpb)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="explain">
          Campaigns follow the source submitted on the quote. A dash means no qualifying records. Bookings
          carry no payment or margin data.
        </p>
      </>
    )
  }
  if (panel === 3)
    return (
      <>
        <p className="explain">
          Company-wide fictional release history through {short(s.end * 7 + 6)}. Live Google settings appear
          separately under Sources.
        </p>
        {[...changes]
          .reverse()
          .filter(([w]) => w <= s.end)
          .map(([w, title, note, team]) => (
            <div key={title} className="logrow">
              <span>{short(w * 7)}</span>
              <strong>{title}</strong>
              <p>{note}</p>
              <small>{team}</small>
            </div>
          ))}
        {n.duplicates > 0 && (
          <button className="itext" onClick={() => open({ label: "", panel: 4, filter: 1 })}>
            Inspect requests with two events <ArrowRight size={15} />
          </button>
        )}
      </>
    )
  if (panel === 6)
    return (
      <>
        <p className="explain">
          Five checks on each weekly close. Select a row to verify the evidence. No background alerts are
          sent.
        </p>
        {checks(n).map(([active, note, owner, action], i) => (
          <button
            key={i}
            className="checkrow"
            onClick={() => open({ label: "", panel: 4, filter: [1, 2, 5, 6, 4][i] })}
          >
            <strong>
              {active ? <AlertCircle color="#a24a19" size={17} /> : <Check size={17} color="#006965" />}
              {checkNames[i]}
            </strong>
            <span>
              {note}
              <small>
                {
                  [
                    "Any extra event",
                    "Under 70% qualified",
                    "Over 10% late",
                    "Any missing receipt",
                    "Any missing click ID",
                  ][i]
                }
              </small>
            </span>
            <p>{action}</p>
            <small>{owner}</small>
            <ChevronRight size={16} />
          </button>
        ))}
        <div className="boundary">
          <ShieldCheck size={20} />
          <p>
            <strong>Read-only investigation.</strong> Anyone with this link can inspect and export the same
            fictional records. Links include the selected view and finding, never private questions or test
            visits. The AI receives your question, up to two prior questions and their filters, and selected
            demo evidence. The server calculates the figures. Live tests use a separate 24-hour browser
            session. Google reports are restricted to Easy Does It and aggregate across visitors.
          </p>
        </div>
      </>
    )
  return (
    <div className="funnelgrid">
      <div>
        <h3>From spend to booking</h3>
        <div className="frow fhead">
          <span>Funnel stage</span>
          <span>{p.label}</span>
          <span>{n.label}</span>
          <span>Change</span>
          <span />
        </div>
        {metricRows.map(([name, key, target, filter]) => (
          <button
            key={key}
            className="frow"
            onClick={() =>
              open({ label: "", panel: target, filter: key === "events" && !n.duplicates ? 0 : filter })
            }
          >
            <span>{name}</span>
            <span>{format(key, p[key])}</span>
            <strong>{format(key, n[key])}</strong>
            <span>{delta(n[key], p[key])}</span>
            <ChevronRight size={14} />
          </button>
        ))}
        <p className="explain">
          One request per form ID. Qualified leads have valid contact details, a supported move and an
          eligible location. Bookings use seven days from submission.
        </p>
      </div>
      <div className="cost">
        <h3>What each result cost</h3>
        {costRows.map(([name, key]) => (
          <div key={key}>
            <span>{name}</span>
            <span>{money(p[key])}</span>
            <ArrowRight size={14} />
            <strong>{money(n[key])}</strong>
          </div>
        ))}
        <p>
          Spend ÷ results in each period. A dash indicates no results. A booking is a reservation, with
          payment still unverified.
        </p>
        <button className="itext" onClick={() => open({ panel: 1, label: "" })}>
          Compare campaigns <ArrowRight size={15} />
        </button>
      </div>
    </div>
  )
}

export default function Investigation({
  presenter,
  active,
  live,
  readyToAsk,
}: {
  presenter: Presenter
  active: boolean
  live: () => void
  readyToAsk: boolean
}) {
  const [work, setWork] = useState<Analysis>()
  const [s, set] = useState(initial),
    [panel, setPanel] = useState(0),
    [filter, setFilter] = useState(0),
    [id, setId] = useState("")
  const [turns, chat] = useState<Turn[]>([]),
    [busy, wait] = useState(false),
    [question, type] = useState(""),
    [report, print] = useState(false)
  const [ready, load] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const history = useRef<HTMLDivElement>(null),
    evidence = useRef<HTMLElement>(null),
    sequence = useRef(0)
  const last = turns.at(-1),
    [n, p] = compare(s)
  useEffect(() => {
    const a = new URLSearchParams(location.search)
    if (a.has("week")) {
      const scope = normalize({
        end: Number(a.get("week")) - 1,
        size: Number(a.get("weeks")),
        market: Number(a.get("market")),
        campaign: Number(a.get("campaign")),
      })
      set(scope)
      setPanel(pick(Number(a.get("view")), panels))
      setFilter(pick(Number(a.get("filter")), filters))
      const record = records.find((r) => r.id === a.get("id"))?.id || ""
      setId(record)
      const topic = a.get("finding") || ""
      const book = sharedBook(a.get("analysis") || "")
      if (book) {
        const analysis: Analysis = {
          book,
          answer:
            "This view uses the original filters and recalculates the figures from the case records. Inspect the analysis below. Questions, commentary, assumptions and live reports stay private.",
          engine: "Recalculated",
          rounds: 0,
          status: "answered",
        }
        setWork(analysis)
        setPanel(7)
        chat([{ q: "Shared analysis", scope, engine: analysis.engine, analysis }])
      } else if (topics.includes(topic))
        chat([
          {
            q: "Shared finding",
            scope,
            topic,
            id: records.find((r) => r.id === a.get("request"))?.id,
            engine: "Recalculated",
          },
        ])
    }
    load(true)
  }, [])
  useEffect(() => {
    if (!active || !ready) return
    const a = params(s)
    if (panel && panel !== 7) a.set("view", String(panel))
    if (panel === 4 && filter) a.set("filter", String(filter))
    if (panel === 4 && id) a.set("id", id)
    if (panel === 7 && work) {
      const recipe = shareRecipe(work.book)
      if (recipe) a.set("analysis", recipe)
    } else if (last?.topic && label(last.scope) === label(s)) {
      a.set("finding", last.topic)
      if (last.id) a.set("request", last.id)
    }
    window.history.replaceState(null, "", home + (a.toString() === params(initial).toString() ? "" : "?" + a))
  }, [s, panel, filter, id, last, ready, active, work])
  useEffect(() => {
    const box = history.current
    if (box) box.scrollTop = box.scrollHeight
  }, [busy, turns])
  const open: Nav = (ref, scope) => {
    if (scope) set(scope)
    setPanel(ref.panel)
    setFilter(ref.filter || 0)
    setId(ref.id || "")
    requestAnimationFrame(() => evidence.current?.scrollIntoView({ block: "start" }))
  }
  function update(scope: Scope) {
    pending.current?.abort()
    ++sequence.current
    wait(false)
    setWork(undefined)
    set(normalize(scope))
    setId("")
    setPanel(0)
    setFilter(0)
    chat([])
    window.scrollTo({ top: 0 })
  }
  async function ask(raw: string) {
    const q = raw.trim()
    if (!q || busy || !readyToAsk) return
    const serial = ++sequence.current
    wait(true)
    type("")
    const previous = turns
      .filter((t) => t.analysis && t.analysis.status !== "unavailable" && t.q !== "Shared analysis")
      .slice(-2)
      .map((t) => ({ question: t.q, book: t.analysis!.book }))
    while (JSON.stringify(previous).length > 8500) previous.shift()
    let analysis: Analysis
    const controller = new AbortController()
    pending.current = controller
    try {
      const input = {
        question: q,
        history: "weekly",
        scope: JSON.stringify(s),
        context: JSON.stringify(previous),
      }
      if (presenter.mode === "paired") {
        analysis = await presenter.ask(input, controller.signal)
      } else {
        const response = await fetch("/api/easy-does-it", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(52000)]),
        })
        if (!response.ok) throw Error()
        analysis = await response.json()
      }
      if (!analysis.book) throw Error()
    } catch (e) {
      analysis = {
        book: blank(),
        answer:
          presenter.mode === "paired" && e instanceof Error
            ? e.message
            : "I couldn’t reach the analyst. Please retry. No conclusion was verified.",
        engine: "Connection interrupted",
        rounds: 0,
        status: "unavailable",
      }
    }
    if (serial !== sequence.current) return
    chat((h) => [...h.slice(-11), { q, scope: s, analysis, engine: analysis.engine }])
    const hasEvidence = analysis.book.reads.length || analysis.book.math.length || analysis.live?.length
    setWork(hasEvidence ? analysis : undefined)
    setPanel(hasEvidence ? 7 : 0)
    setFilter(0)
    setId("")
    wait(false)
  }
  const flags = checks(n).filter(([a]) => a).length
  const prompts = [
    "Which market lost the most bookings?",
    "Did slow routing cost us bookings?",
    "What changed in Tag Manager?",
  ]
  return (
    <div className="invest" hidden={!active}>
      <div className="itop">
        <div className="eyeline">
          <img src={home + "/images/signet.svg"} alt="" />
          Easy Does It Moving Co. <i /> <span>Fictional data</span>
        </div>
        <div className="actions">
          <select
            aria-label="Period"
            value={s.size}
            onChange={(e) => update({ ...s, size: +e.target.value })}
          >
            <option value={1}>7 days</option>
            <option value={4}>28 days</option>
            <option value={8}>56 days</option>
          </select>
          <select
            aria-label="Ending week"
            value={s.end}
            onChange={(e) => update({ ...s, end: +e.target.value })}
          >
            {weeks
              .slice(s.size * 2 - 1)
              .reverse()
              .map((w) => (
                <option key={w} value={w}>
                  To {short(w * 7 + 6)}
                </option>
              ))}
          </select>
          <select
            aria-label="Market"
            value={s.market}
            onChange={(e) => update({ ...s, market: +e.target.value })}
          >
            {scopes.map((m, i) => (
              <option value={i} key={m}>
                {m}
              </option>
            ))}
          </select>
          <select
            aria-label="Campaign"
            value={s.campaign}
            onChange={(e) => update({ ...s, campaign: +e.target.value })}
          >
            {sources.map((m, i) => (
              <option value={i} key={m}>
                {m}
              </option>
            ))}
          </select>
          <button className="ibtn" onClick={() => print(true)}>
            <FileText size={15} />
            Report
          </button>
        </div>
      </div>
      <div className="leadgrid">
        <Summary s={s} choose={(end) => update({ ...s, end: Math.max(1, end), size: 1 })} />
        <section className="analyst">
          <div className="ahead">
            <b>
              <span className="spark">✳</span>Ask Daedalus
            </b>
            {turns.length ? (
              <button className="itext" onClick={() => update(initial)}>
                Start over
              </button>
            ) : (
              <small>{presenter.mode === "public" ? "Gemini" : "AI analyst"}</small>
            )}
          </div>
          <div ref={history} className="dialogue" aria-live="polite">
            {!turns.length && !busy ? (
              <div className="opening">
                <p>
                  {n.duplicates ? (
                    <>
                      <strong>
                        {n.duplicates} extra {n.duplicates === 1 ? "event" : "events"}
                      </strong>{" "}
                      came from double-counting Express quotes.{" "}
                    </>
                  ) : (
                    <>No duplicate lead events appeared in this period. </>
                  )}
                  {n.qualified && p.qualified ? (
                    <>
                      Cost per qualified lead{" "}
                      {n.cpq === p.cpq
                        ? "held at " + money(n.cpq)
                        : (n.cpq > p.cpq ? "rose" : "fell") + " from " + money(p.cpq) + " to "}
                      <strong>{n.cpq !== p.cpq ? money(n.cpq) : ""}</strong>.
                    </>
                  ) : (
                    "Qualified lead cost is unavailable in one or both periods."
                  )}
                </p>
                <div className="refs">
                  <button onClick={() => open({ label: "", panel: 4, filter: n.duplicates ? 1 : 0 })}>
                    01 &nbsp; {n.duplicates ? "Repeat events" : "Requests"} ↗
                  </button>
                  <button onClick={() => open({ label: "", panel: 5 })}>02 &nbsp; Media ledger ↗</button>
                </div>
                <div className="prompts">
                  {prompts.map((q) => (
                    <button key={q} disabled={!readyToAsk} onClick={() => ask(q)}>
                      {q}
                      <ArrowUpRight size={16} />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              turns.map((turn, i) => {
                if (turn.analysis) {
                  const a = turn.analysis
                  const evidence = a.book.reads.length || a.book.math.length || a.live?.length
                  return (
                    <div key={i} className="turn">
                      <strong>{turn.q}</strong>
                      <small>
                        {a.engine}
                        {a.status === "limited" ? " · Evidence limit" : ""}
                        {a.book.reads.length === 1
                          ? " · " + scopeText(a.book.reads[0])
                          : a.book.reads.length > 1
                            ? " · " + a.book.reads.length + " record queries"
                            : ""}
                      </small>
                      <p>{a.answer}</p>
                      <div className="refs">
                        {!!evidence && (
                          <button
                            onClick={() => {
                              setWork(a)
                              open({ panel: 7, label: "Analysis" })
                            }}
                          >
                            Inspect calculations ↗
                          </button>
                        )}
                        {a.status === "unavailable" && (
                          <button className="more" onClick={() => ask(turn.q)} disabled={busy || !readyToAsk}>
                            Retry question
                          </button>
                        )}
                      </div>
                    </div>
                  )
                }
                const reply = finding(turn.scope, turn.topic!, turn.id)
                return (
                  <div className="turn" key={i}>
                    <strong>{turn.q}</strong>
                    <small>
                      {turn.engine} · {label(turn.scope)} vs{" "}
                      {period(turn.scope.end - turn.scope.size, turn.scope.size)}
                    </small>
                    <p>{reply.text}</p>
                    <div className="refs">
                      {reply.refs.map((ref, i) => (
                        <button key={ref.label} onClick={() => open(ref, turn.scope)}>
                          0{i + 1} &nbsp; {ref.label} ↗
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })
            )}
            {busy && (
              <div className="working">
                <RefreshCw size={18} /> {presenter.stage || "Investigating and checking the evidence…"}
              </div>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              ask(question)
            }}
          >
            <input
              placeholder="Ask about leads, costs or bookings…"
              value={question}
              aria-label="Ask about the investigation"
              maxLength={350}
              onChange={(e) => type(e.target.value)}
            />
            <button aria-label="Ask Daedalus" disabled={busy || !readyToAsk || !question.trim()}>
              <ArrowUp size={19} />
            </button>
          </form>
          <small className="aihelp">Fictional questions only · Review the evidence</small>
        </section>
      </div>
      <section className="evidence" ref={evidence}>
        <div className="tabs">
          {work && (
            <button aria-pressed={panel === 7} onClick={() => open({ panel: 7, label: "Analysis" })}>
              Analysis
            </button>
          )}
          {panels.map((name, i) => (
            <button key={i} aria-pressed={i === panel} onClick={() => open({ label: name, panel: i })}>
              {name}
              {i === 6 && flags > 0 ? <b>{flags}</b> : null}
            </button>
          ))}
        </div>
        <div className="inside">
          {panel === 7 && work ? (
            <Workpaper key={JSON.stringify(work.book)} analysis={work} />
          ) : (
            <Evidence {...{ s, panel, id, open, update }} f={filter} />
          )}
        </div>
      </section>
      <div className="try">
        <div>
          <h3>Trace a new quote yourself.</h3>
          <p>
            Follow a simulated ad click through the moving site and demo CRM. Check live Google reports
            separately.
          </p>
        </div>
        <button className="ibtn" onClick={live}>
          Start a live test <ArrowRight size={16} />
        </button>
      </div>
      {active && report && <Report s={s} close={() => print(false)} />}
    </div>
  )
}
