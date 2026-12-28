"use client"
import Investigation from "./Investigation"
import { usePresenter } from "./presenter"
import { useEffect, useRef, useState } from "react"
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  Database,
  Link2,
  RefreshCw,
  Search,
  Waypoints,
  MessageCircle,
  Activity,
  Plus,
  ChevronRight,
} from "lucide-react"
import {
  type Channel,
  type Mode,
  type Evidence,
  type JourneyEvent,
  type Report,
  type Answer,
  channels,
  cases,
  home,
  link,
  localReport,
  inspect,
  find,
  labels,
  steps,
} from "@/lib/journey/edi/model"

const api = "/api/easy-does-it"
const names = ["Live test", "Demo CRM", "Sources", "Investigation"]
const icons = [MessageCircle, Database, Waypoints, Activity]
const entries = <T extends object>(x: T) => Object.keys(x) as (keyof T)[]
const time = (s: string) =>
  new Date(s).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })
const questions = [
  "Where did my lead go?",
  "Did the click ID survive?",
  "What did GA4 actually count?",
  "How is GTM configured?",
  "What does Search Console show?",
]
async function request(data?: object, suffix = "") {
  const res = await fetch(
    api + suffix,
    data
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }
      : { cache: "no-store" },
  )
  if (!res.ok) throw Error("Unavailable")
  return res.json()
}
function EvidenceCard({ item, open = false }: { item: Evidence; open?: boolean }) {
  return (
    <details className="proof" open={open || undefined}>
      <summary>
        <ChevronDown size={16} />
        <strong>{item.title}</strong>
        {item.status && <small className={item.status === "Verified" ? "good" : "warn"}>{item.status}</small>}
      </summary>
      <p>{item.summary}</p>
      <dl>
        {Object.entries(item.values).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
type Exchange = { question: string; answer: Answer; report: Report }
function Reply({ entry }: { entry: Exchange }) {
  const [picked, pick] = useState("")
  const { answer, report } = entry
  return (
    <div className="exchange">
      <div className="bubble">{entry.question}</div>
      <div className="respond">
        <span className="spark">✳</span>
        <strong>Daedalus</strong>
        <small>{answer.engine}</small>
      </div>
      <p>
        {answer.text.split(/(\[[a-z0-9]+\])/gi).map((part, i) => {
          const key = part.slice(1, -1)
          return part.startsWith("[") && answer.refs.includes(key) ? (
            <button
              key={i}
              className="citation"
              aria-label={"Show " + report[key].title}
              onClick={() => pick(picked === key ? "" : key)}
            >
              {answer.refs.indexOf(key) + 1}
            </button>
          ) : (
            part
          )
        })}
      </p>
      <div className="cites">
        {answer.refs.map((k, i) => (
          <button key={k} onClick={() => pick(picked === k ? "" : k)} aria-pressed={picked === k}>
            {i + 1} · {report[k].title}
          </button>
        ))}
      </div>
      {picked && <EvidenceCard key={picked} item={report[picked]} open />}
    </div>
  )
}
export default function Lab() {
  const presenter = usePresenter()
  const [tab, setTab] = useState(3),
    [events, setEvents] = useState<JourneyEvent[]>([]),
    [run, setRun] = useState("")
  const [source, setSource] = useState<Channel>("google"),
    [mode, setMode] = useState<Mode>("full"),
    [analytics, setAnalytics] = useState(false)
  const [sources, setSources] = useState<Report>({}),
    [history, chat] = useState<Exchange[]>([]),
    [question, type] = useState("")
  const [busy, asking] = useState(false),
    [error, setError] = useState(""),
    [copied, copy] = useState(false),
    [loading, load] = useState(true),
    [sync, setSync] = useState(false)
  const [newTest, create] = useState(false),
    [updating, update] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const selected = events.filter((e) => e.run === run),
    visits = events.filter((e) => e.step === "visit").reverse()
  const visit = find(selected, "visit"),
    script = find(selected, "tag")?.detail.script,
    lead = find(selected, "generate_lead"),
    receipt = find(selected, "crm_received"),
    repaired = find(selected, "repair")
  const answerRun = useRef(run)
  answerRun.current = run
  const current = visit && !newTest
  const report = { ...localReport(events, run || "none"), ...sources }
  const change = (id: string) => {
    setRun(id)
    chat([])
    type("")
    setTab(0)
    create(false)
    window.history.replaceState(null, "", home + "?run=" + id)
  }
  async function retrieve() {
    setSync(true)
    try {
      setSources((await request(undefined, "?sources=1")).sources)
    } catch {
      setError("Couldn’t load the Google reports. Refresh to try again.")
    } finally {
      setSync(false)
    }
  }
  useEffect(() => {
    let stopped = false,
      active = false
    const p = new URLSearchParams(location.search)
    const src = p.get("source") as Channel,
      scenario = p.get("case") as Mode
    if (Object.hasOwn(channels, src)) setSource(src)
    if (Object.hasOwn(cases, scenario)) setMode(scenario)
    const fresh = p.has("case")
    create(fresh)
    if (fresh || p.has("run") || p.has("source")) setTab(0)
    async function poll(first = false) {
      if (active || (document.hidden && !first)) return
      active = true
      try {
        const data: JourneyEvent[] = (await request()).events
        if (stopped) return
        setEvents(data)
        if (first && !fresh) setRun(data.find((e) => e.run === p.get("run"))?.run || data.at(-1)?.run || "")
      } catch {
        if (!stopped) setError("Can’t reach the demo CRM. Reload to reconnect.")
      } finally {
        active = false
        load(false)
      }
    }
    poll(true)
    retrieve()
    const tick = setInterval(() => {
        if (!document.hidden && document.hasFocus()) void poll()
      }, 12000),
      refresh = () => {
        poll()
        retrieve()
      }
    window.addEventListener("focus", refresh)
    window.addEventListener("pageshow", refresh)
    return () => {
      stopped = true
      clearInterval(tick)
      window.removeEventListener("focus", refresh)
      window.removeEventListener("pageshow", refresh)
    }
  }, [])
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [history, busy, tab])
  async function send(q: string) {
    if (!q.trim() || busy || loading || !presenter.ready) return
    asking(true)
    setError("")
    type("")
    try {
      const input = {
        question: q.trim(),
        previous: history.at(-1)?.question || "",
        run: run || "none",
      }
      const exchange =
        presenter.mode === "paired"
          ? await presenter.ask({ ...input, events: (await request()).events }, AbortSignal.timeout(190000))
          : await request(input)
      if (answerRun.current !== run) return
      chat((h) => [...h, { ...exchange, question: q.trim() }])
      setSources(Object.fromEntries(["ga4", "gtm", "search"].map((k) => [k, exchange.report[k]])))
    } catch (e) {
      setError(
        presenter.mode === "paired" && e instanceof Error
          ? e.message
          : "No answer received. Check your connection and try again.",
      )
      type(q)
    } finally {
      asking(false)
    }
  }
  async function advance(step: string) {
    update(true)
    try {
      const r = await request({ step, run })
      setEvents(r.events)
    } catch {
      setError("The CRM couldn’t verify that change. Reload to see its latest state.")
    } finally {
      update(false)
    }
  }
  async function share() {
    const sharedSource = current
      ? entries(channels).find((k) => channels[k][0] === visit.detail.channel) || "google"
      : source
    const url =
      tab === 3
        ? location.origin + location.pathname + location.search
        : location.origin +
          home +
          "?source=" +
          sharedSource +
          "&case=" +
          (current ? visit.detail.mode : source === "direct" ? "full" : mode)
    try {
      await navigator.clipboard.writeText(url)
      copy(true)
      setTimeout(() => copy(false), 2400)
    } catch {
      window.prompt(tab === 3 ? "Share this finding" : "Share a fresh walkthrough", url)
    }
  }
  function launch() {
    const url = link(source, mode)
    if (analytics && mode !== "denied" && source !== "direct")
      sessionStorage.setItem("edi-track", new URL(url, location.origin).search)
    else sessionStorage.removeItem("edi-track")
    location.assign(url)
  }
  const fixed = !!repaired || !!(receipt && find(selected, "delivery_failed"))
  const hints = current
    ? [fixed ? "What changed on this record?" : questions[0], ...questions.slice(1, 3)]
    : questions.slice(2)
  const next = receipt
    ? !find(selected, "qualified")
      ? "qualified"
      : !find(selected, "booked")
        ? "booked"
        : ""
    : ""
  function view(i: number) {
    setTab(i)
    if (i === 0)
      window.history.replaceState(
        null,
        "",
        home + (run && !newTest ? "?run=" + run : "?case=" + mode + "&source=" + source),
      )
    window.scrollTo({ top: 0 })
    if (i === 2 && !sync) void retrieve()
  }
  const reset = () => {
    create(true)
    setTab(0)
    setRun("")
    chat([])
    setMode("full")
    setAnalytics(false)
    type("")
    window.history.replaceState(null, "", home + "?case=full&source=" + source)
  }
  return (
    <main className="edi">
      <header className="bar">
        <div className="bound">
          <a className="word" href={home}>
            <span className="mark">
              <Search size={20} strokeWidth={3} />
            </span>
            WhereDid<span>MyLeads</span>Go
          </a>
          <nav>
            {[3, 0, 1, 2].map((i) => {
              const n = names[i]
              const Icon = icons[i]
              return (
                <button
                  key={n}
                  aria-pressed={tab === i}
                  onClick={() => view(i)}
                  className={tab === i ? "on" : ""}
                >
                  <Icon size={16} />
                  {n}
                </button>
              )
            })}
          </nav>
          <button className="share" onClick={share}>
            {copied ? <Check size={16} /> : <Link2 size={16} />}{" "}
            {copied ? "Link copied" : tab === 3 ? "Share view" : "Share demo"}
          </button>
        </div>
      </header>
      <div className="bound pad">
        {presenter.mode !== "public" && presenter.mode !== "initial" && (
          <div className="presenter" role="status">
            <span>
              {presenter.mode === "paired"
                ? "Daedalus on this Mac · Astra × Fable"
                : presenter.mode === "checking"
                  ? "Connecting to Daedalus…"
                  : "Mac offline or unpaired. Allow local network access and reopen the presenter shortcut."}
            </span>
            {presenter.mode === "offline" && <button onClick={presenter.connect}>Reconnect</button>}
            {presenter.mode !== "checking" && (
              <button onClick={presenter.disconnect} disabled={!!presenter.stage}>
                Use public mode
              </button>
            )}
          </div>
        )}
        <Investigation
          presenter={presenter}
          readyToAsk={!loading && presenter.ready}
          active={tab === 3}
          live={() => view(0)}
        />
        {tab !== 3 && (
          <>
            <div className="heading">
              <div>
                <div className="eyeline">
                  <img src={home + "/images/signet.svg"} alt="" />
                  Easy Does It Moving Co. <i /> Fictional demo
                </div>
                <h1>
                  {tab === 0 ? (
                    <>
                      You paid for the lead. <em>What actually happened?</em>
                    </>
                  ) : tab === 1 ? (
                    "Follow every request."
                  ) : (
                    "Check the evidence."
                  )}
                </h1>
              </div>
              {visits.length > 0 && (
                <div className="switch">
                  <select
                    aria-label="Select a previous visit"
                    value={run}
                    onChange={(e) => (e.target.value ? change(e.target.value) : reset())}
                  >
                    <option value="">New test</option>
                    {visits.map((v) => (
                      <option key={v.run} value={v.run}>
                        {v.detail.channel} · {time(v.at)}
                      </option>
                    ))}
                  </select>
                  <button title="New test" aria-label="New test" onClick={reset}>
                    <Plus size={19} />
                  </button>
                </div>
              )}
            </div>
            {error && (
              <button className="error" onClick={() => setError("")}>
                {error} ×
              </button>
            )}
            {tab === 0 ? (
              <div className="desk">
                <section className="chat card">
                  <div className="line">
                    <div className="bold">
                      <span className="spark">✳</span> Ask Daedalus
                    </div>
                    <button className="quiet" onClick={() => view(2)}>
                      <Activity size={15} />
                      {sync
                        ? "Checking sources…"
                        : Object.values(sources).every((x) => x.status === "Verified") && sources.ga4
                          ? "3 live Google sources"
                          : "Google evidence"}{" "}
                      <ChevronRight size={14} />
                    </button>
                  </div>
                  <div className="scroll" ref={box} aria-live="polite">
                    {!history.length && !busy ? (
                      <div className="welcome">
                        <div className="tiny">{current ? "Your latest evidence" : "AI investigation"}</div>
                        <h2>
                          {current
                            ? lead
                              ? receipt
                                ? "The lead made it."
                                : "One lead is missing."
                              : "A visit is in progress."
                            : "Ask a question. See the proof."}
                        </h2>
                        <p>
                          {current
                            ? inspect(selected)
                            : "Ask about the Google setup now, or launch a test visit and follow your own quote into the CRM. Open any citation to check the answer."}
                        </p>
                        <div className="hints">
                          {hints.map((q) => (
                            <button key={q} disabled={loading || !presenter.ready} onClick={() => send(q)}>
                              {q}
                              <ArrowUpRight size={15} />
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      history.map((h, i) => <Reply key={i + run} entry={h} />)
                    )}
                    {busy && (
                      <div className="working">
                        <RefreshCw size={17} /> {presenter.stage || "Checking the records…"}
                      </div>
                    )}
                  </div>
                  <div className="compose">
                    {history.length > 0 && (
                      <button
                        className="follow"
                        onClick={() =>
                          send(fixed ? "What changed on this record?" : "Which sources support that?")
                        }
                        disabled={busy || !presenter.ready}
                      >
                        {fixed ? "What changed on this record?" : "Which sources support that?"}{" "}
                        <ArrowUpRight size={14} />
                      </button>
                    )}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        send(question)
                      }}
                    >
                      <input
                        placeholder="Ask about traffic, tags or a lead…"
                        aria-label="Ask Daedalus"
                        maxLength={350}
                        value={question}
                        onChange={(e) => type(e.target.value)}
                      />
                      <button
                        aria-label="Send question"
                        disabled={busy || loading || !presenter.ready || !question.trim()}
                      >
                        <ArrowUp size={21} />
                      </button>
                    </form>
                    <small>Demo questions only. Leave out personal or client details.</small>
                  </div>
                </section>
                {!current ? (
                  <aside className="launcher card">
                    <div className="photo">
                      <img
                        alt="Easy Does It moving truck in Charlotte"
                        src={home + "/images/moving-day.png"}
                      />
                    </div>
                    <div className="setup">
                      <div className="tiny">Start a walkthrough</div>
                      <h2>Try a moving quote.</h2>
                      <p>Choose an entry point. On the site, get an estimate and send a test lead.</p>
                      <div className="controls">
                        <label>
                          Traffic source
                          <select value={source} onChange={(e) => setSource(e.target.value as Channel)}>
                            {entries(channels).map((k) => (
                              <option key={k} value={k}>
                                {channels[k][0]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Scenario
                          <select
                            disabled={source === "direct"}
                            value={source === "direct" ? "full" : mode}
                            onChange={(e) => setMode(e.target.value as Mode)}
                          >
                            {entries(cases).map((k) => (
                              <option key={k} value={k}>
                                {cases[k]}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      {source !== "direct" && mode !== "denied" ? (
                        <label className="consent">
                          <input
                            type="checkbox"
                            checked={analytics}
                            onChange={(e) => setAnalytics(e.target.checked)}
                          />
                          Allow Google Analytics for this test visit
                        </label>
                      ) : (
                        <p className="consent">Google tags off for this scenario.</p>
                      )}
                      <button className="primary" onClick={launch} disabled={loading}>
                        Launch test visit <ArrowRight size={19} />
                      </button>
                      <small>Simulated traffic · No ad spend · No real booking</small>
                    </div>
                  </aside>
                ) : (
                  <aside className="trace card">
                    <div className="line">
                      <div className="bold">
                        <Waypoints size={20} /> Live trace
                      </div>
                      <button className="quiet" onClick={reset}>
                        New test <Plus size={15} />
                      </button>
                    </div>
                    <div className="tracebody">
                      <div className="tiny">
                        {visit.detail.channel} · {time(visit.at)}
                      </div>
                      <h2>{lead?.detail.id || "Test in progress"}</h2>
                      <p>
                        {visit.detail.campaign || "No campaign"} ·{" "}
                        {visit.detail.analytics === "Off" ? (
                          "Google tags off"
                        ) : script === "Loaded" ? (
                          "GTM loaded"
                        ) : script === "Unavailable" ? (
                          <span className="warn">GTM unavailable in this browser</span>
                        ) : (
                          "GTM load unconfirmed"
                        )}
                      </p>
                      {lead && (
                        <div className="compareid">
                          <div>
                            <small>Quote form · {find(selected, "duplicate") ? "2 events" : "1 event"}</small>
                            <b>{lead.detail.click || "No click ID"}</b>
                          </div>
                          <div>
                            <small>CRM · {receipt ? "1 receipt" : "No receipt"}</small>
                            <b>
                              {repaired?.detail.click ||
                                receipt?.detail.click ||
                                (receipt ? "No click ID" : "No match")}
                            </b>
                          </div>
                        </div>
                      )}
                      <ol>
                        {steps.map((s, i) => {
                          const ev = find(selected, s)
                          const fail = s === "crm_received" && lead && !receipt
                          return (
                            <li key={s} className={ev ? "done" : fail ? "broken" : ""}>
                              <b>{ev ? <Check size={14} /> : fail ? "!" : i + 1}</b>
                              <span>{labels[s]}</span>
                              <small>{ev ? time(ev.at) : fail ? "Missing" : "Pending"}</small>
                            </li>
                          )
                        })}
                      </ol>
                      {lead && !receipt && (
                        <button
                          className="primary"
                          disabled={updating}
                          onClick={() => advance("crm_received")}
                        >
                          Retry delivery <RefreshCw size={16} />
                        </button>
                      )}
                      {receipt && lead?.detail.click && !receipt.detail.click && !repaired && (
                        <button className="primary" disabled={updating} onClick={() => advance("repair")}>
                          Restore ID on this record <ArrowRight size={16} />
                        </button>
                      )}
                      {fixed && (
                        <button
                          className="quiet"
                          onClick={() => {
                            setMode(visit.detail.mode as Mode)
                            setSource(
                              entries(channels).find((k) => channels[k][0] === visit.detail.channel) ||
                                "google",
                            )
                            setAnalytics(false)
                            create(true)
                            chat([])
                            type("")
                            setRun("")
                            window.history.replaceState(
                              null,
                              "",
                              home +
                                "?case=" +
                                visit.detail.mode +
                                "&source=" +
                                (visit.detail.source || "google"),
                            )
                          }}
                        >
                          Repeat this test with a new quote <ArrowRight size={14} />
                        </button>
                      )}
                      {next && (
                        <button className="secondary" disabled={updating} onClick={() => advance(next)}>
                          Mark as {next} <Check size={16} />
                        </button>
                      )}
                      <div className="links">
                        <button onClick={() => setTab(1)}>
                          Open CRM <ArrowUpRight size={14} />
                        </button>
                        <button onClick={() => view(2)}>
                          Inspect records <ArrowUpRight size={14} />
                        </button>
                      </div>
                    </div>
                  </aside>
                )}
              </div>
            ) : tab === 1 ? (
              <section className="crm card">
                <div className="line">
                  <strong>This browser · Last 24 hours</strong>
                  <button className="quiet" onClick={reset}>
                    New test <Plus size={16} />
                  </button>
                </div>
                <div className="counts">
                  {["Visits", "Unique submissions", "CRM receipts", "Qualified", "Booked"].map((k) => (
                    <div key={k}>
                      <small>{k}</small>
                      <strong>{report.funnel.values[k]}</strong>
                    </div>
                  ))}
                </div>
                {visits.length > 0 && <EvidenceCard item={report.funnel} />}
                {visits.length === 0 && (
                  <div className="empty">
                    No requests yet. <button onClick={reset}>Start a test visit →</button>
                  </div>
                )}
                {visits.map((v) => {
                  const rows = events.filter((e) => e.run === v.run),
                    l = find(rows, "generate_lead"),
                    r = find(rows, "crm_received"),
                    fix = find(rows, "repair")
                  return (
                    <button key={v.run} className="row" onClick={() => change(v.run)}>
                      <span>
                        <strong>{l?.detail.id || "Visitor"}</strong>
                        <small>{time(v.at)}</small>
                      </span>
                      <span>
                        {v.detail.channel}
                        <small>{v.detail.campaign}</small>
                      </span>
                      <span>
                        {l ? l.detail.from + " → " + l.detail.to : "No lead"}
                        <small>{l?.detail.estimate}</small>
                      </span>
                      <span>
                        {r ? (fix ? "ID restored" : r.detail.click ? "ID retained" : "No click ID") : "—"}
                        <small>{r?.detail.source}</small>
                      </span>
                      <b className={r ? "good" : "warn"}>
                        {r
                          ? find(rows, "booked")
                            ? "Booked"
                            : find(rows, "qualified")
                              ? "Qualified"
                              : "New"
                          : l
                            ? "Missing"
                            : "Visit"}
                      </b>
                      <ChevronRight size={17} />
                    </button>
                  )
                })}
              </section>
            ) : (
              <div className="sources">
                {[
                  ["Google integrations", ["ga4", "gtm", "search"]],
                  ["First-party records", ["visit", "lead", "crm", "funnel", "settings"]],
                ].map(([heading, keys], i) => (
                  <section className="card" key={i}>
                    <div className="line">
                      <strong>{heading}</strong>
                      {!i && (
                        <button className="quiet" onClick={retrieve} disabled={sync}>
                          <RefreshCw size={15} />
                          {sync ? "Checking…" : "Refresh"}
                        </button>
                      )}
                    </div>
                    {(keys as string[]).map(
                      (k) => report[k] && <EvidenceCard key={k} item={report[k]} open />,
                    )}
                  </section>
                ))}
              </div>
            )}
          </>
        )}
        <footer>
          <span>WhereDidMyLeadsGo · A Tall Karol demo</span>
          <span>
            {tab === 3
              ? "Read-only demo · Shared views exclude private chat and test runs."
              : "Shared links open a new test. Your CRM stays private to this browser."}
          </span>
        </footer>
      </div>
    </main>
  )
}
