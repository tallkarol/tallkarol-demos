// Local, offline regression checks. Vercel excludes this directory. No model or evaluation prompts.
const assert = require("node:assert/strict")
const load = require("jiti")(process.cwd() + "/package.json", { alias: { "@": process.cwd() } })
const { records, traffic, date, markets, changes } = load("./lib/journey/edi/history.ts")
const { parseQuery, run, channels, dimensions, releases } = load("./lib/journey/edi/cube.ts")
const { parseBook, makeSheet, sharedBook, shareRecipe } = load("./lib/journey/edi/workbook.ts")
const { readMemory } = load("./lib/journey/edi/analyst.ts")
const windowFor = (w, n = 1) => ({ start: date((w - n + 1) * 7), end: date(w * 7 + 6), compare: false })
const base = {
  ...windowFor(15),
  metrics: ["qualified", "requests", "extra", "booked", "spend", "late", "costPerQualified", "receipts"],
}
const query = (patch) => parseQuery({ ...base, ...patch })
let comparisons = 0
for (let w = 0; w < 16; w++) {
  const sliced = run(query({ ...windowFor(w), by: ["market", "campaign"] }))
  assert.equal(sliced.length, 9)
  for (const cell of sliced) {
    const [office, source] = cell.label.split(" / ")
    const match = (r) =>
      r.week === w && r.m === markets.indexOf(office) + 1 && r.c === channels.indexOf(source) + 1
    const rs = records.filter(match)
    const { dollars } = traffic.find(match)
    const q = rs.filter((r) => r.status === 1).length
    assert.deepEqual(cell.now, {
      requests: rs.length,
      booked: rs.filter((r) => r.booked > 0).length,
      qualified: q,
      late: rs.filter((r) => r.mins > 60).length,
      extra: rs.reduce((a, r) => a + r.events - 1, 0),
      receipts: rs.filter((r) => r.crm).length,
      spend: dollars,
      costPerQualified: q ? dollars / q : null,
    })
    comparisons++
  }
}
for (let w = 1; w < 16; w++) {
  const prepared = query({
    ...windowFor(w),
    compare: true,
    metrics: ["requests", "costPerVisit", "spend"],
    by: ["market"],
  })
  const {
    blocks: [{ cells, total }],
    values,
  } = makeSheet({ reads: [prepared], log: false, math: [] })
  for (const prior of [false, true]) {
    const rows = traffic.filter((r) => r.week === w - Number(prior))
    const spend = rows.reduce((n, r) => n + r.dollars, 0)
    const visits = rows.reduce((n, r) => n + r.visits, 0)
    const population = prior ? total.prior : total.now
    assert.equal(population.spend, spend)
    assert.equal(population.costPerVisit, spend / visits)
    assert.equal(population.requests, records.filter((r) => r.week === w - Number(prior)).length)
    assert.equal(values[prior ? "A.prior_requests" : "A.requests"], String(population.requests))
  }
  for (const k of prepared.metrics) {
    for (const delta of [false, true]) {
      const range = values["A.range_" + (delta ? "delta_" : "") + k]
      const ordered = cells
        .map((c) => [c.label, c.now[k] - (delta ? c.prior[k] : 0)])
        .sort((a, b) => a[1] - b[1])
      if (ordered[0][1] === ordered.at(-1)[1]) assert.match(range, /Equal across groups/)
      else {
        assert.ok(range.split("Highest ")[1].split(" (")[0].includes(ordered.at(-1)[0]))
        assert.ok(range.split("Lowest ")[1].includes(ordered[0][0]))
      }
    }
  }
}
for (const by of Object.keys(dimensions)) {
  const rows = run(query({ ...windowFor(15, 16), metrics: ["requests"], by: [by] }))
  assert.equal(
    rows.reduce((a, r) => a + r.now.requests, 0),
    records.length,
  )
  for (const row of rows) {
    const keep = run(query({ ...windowFor(15, 16), metrics: ["requests"], where: { [by]: row.label } }))[0]
    const drop = run(query({ ...windowFor(15, 16), metrics: ["requests"], exclude: { [by]: row.label } }))[0]
    assert.equal(keep.now.requests, row.now.requests)
    assert.equal(drop.now.requests + keep.now.requests, records.length)
    comparisons++
  }
}
const range = {
  ...windowFor(15, 8),
  compare: true,
  metrics: ["requests", "booked"],
  where: { form: "Standard" },
  exclude: { campaign: channels[1] },
  minMinutes: 25,
  maxMinutes: 103,
}
const selected = run(query(range))[0]
for (const prev of [false, true]) {
  const check = records.filter(
    (r) => r.crm && r.mins >= 25 && r.mins <= 103 && !r.express && r.c !== 2 && r.week < 8 === prev,
  )
  assert.deepEqual(
    (prev ? selected.before : selected.rows).map((r) => r.id),
    check.map((r) => r.id),
  )
}
const multi = query({ ...windowFor(15, 4), compare: true, metrics: ["spend", "booked"] })
const totals = run(multi)[0]
assert.deepEqual(
  [totals.prior.spend, totals.now.spend, totals.prior.booked, totals.now.booked],
  [20000, 24000, 152, 140],
)
const current = run(query({ compare: true }))[0]
assert.deepEqual(
  [current.now.extra, current.now.qualified, current.prior.qualified, current.now.costPerQualified],
  [20, 64, 80, 93.75],
)
assert.equal(releases(query(windowFor(15, 16))).length, changes.length)
const book = parseBook({ reads: [multi], log: true, math: [{ a: "A1.spend", op: "/", b: "A1.booked" }] })
const saved = shareRecipe(book)
assert.deepEqual(sharedBook(saved), book)
const before = makeSheet(book).values.M1
// Change a single input in this test process, then replay an unchanged analysis.
const ad = traffic.at(-1),
  dollars = ad.dollars
try {
  ad.dollars += 317
  const after = makeSheet(sharedBook(saved)).values.M1
  assert.notEqual(after, before)
  assert.equal(+after, +((totals.now.spend + 317) / totals.now.booked).toFixed(2))
} finally {
  ad.dollars = dollars
}
assert.equal(makeSheet(book).values.M1, before)
const hypo = { ...book, math: [{ a: "A1.spend", op: "/", b: 137 }] }
assert.equal(sharedBook(JSON.stringify(hypo)), undefined)
assert.equal(sharedBook(shareRecipe(hypo)).math.length, 0)
assert.throws(() => makeSheet({ ...book, math: [{ a: "A1.spend", op: "/", b: 0 }] }))
assert.throws(() => readMemory(JSON.stringify([{ book, question: "x", extra: "x" }])))
assert.throws(() => parseBook({ ...book, reads: Array(7).fill(multi) }))
assert.throws(() => run(query({ ...windowFor(15, 16), metrics: ["requests"], by: ["date"] })))
for (const bad of [
  { start: "2026-11-31" },
  { by: ["form"] },
  { end: date(110) },
  { maxMinutes: 51 },
  { where: { quality: "Qualified" } },
  { where: { market: "unknown" } },
  { exclude: { region: "test" } },
  { metrics: ["profit"] },
  { join: "unexpected" },
  { where: { market: markets[0] }, exclude: { market: markets[0] } },
  { ...windowFor(0), compare: true },
]) {
  assert.throws(() => query(bad))
}
console.log(
  "Passed",
  comparisons,
  "independent slices plus time windows, combined conditions, privacy, altered spend, invalid scopes and arithmetic.",
)
// Exercise all model boundaries with a local transport double, no network or private records.
const { investigate } = load("./lib/journey/edi/analyst.ts")
const { initial } = load("./lib/journey/edi/history.ts")
const snapshot = require("../../lib/journey/edi/verified.json")
async function scripted(steps, question = "Synthetic protocol test") {
  const old = global.fetch
  let calls = 0
  global.fetch = async (url, options) => {
    assert.equal(url, "https://ai-gateway.vercel.sh/v1/chat/completions")
    const step = steps[Math.min(calls++, steps.length - 1)]
    const action = typeof step === "function" ? step(JSON.parse(options.body).messages) : step
    return Response.json({ choices: [{ message: { content: JSON.stringify(action) } }] })
  }
  try {
    return await investigate(question, initial, [], {
      token: "offline",
      budget: async () => true,
      google: async () => snapshot,
      signal: AbortSignal.timeout(3000),
    })
  } finally {
    global.fetch = old
  }
}
;(async () => {
  const group = query({ ...windowFor(11), compare: true, metrics: ["qualified"], by: ["campaign"] })
  const extra = query({ ...windowFor(11), metrics: ["qualified"], where: { campaign: channels[1] } })
  const response = await scripted(
    [
      { reads: [group] },
      (m) => {
        const returned = JSON.parse(m.at(-1).content).cells
        assert.match(returned["A1.share_qualified"], /% \(\d+ of \d+\)/)
        assert.ok(returned["A1.prior_share_qualified"])
        assert.equal(returned["A1.pct_qualified"], undefined)
        return { reads: [extra] }
      },
      { math: [{ a: "B1.qualified", op: "*", b: 17 }] },
      { answer: "Scenario {M1}" },
    ],
    "Synthetic multiplier 17",
  )
  assert.equal(response.answer, "Scenario " + run(extra)[0].now.qualified * 17)
  assert.equal(response.rounds, 4)
  assert.equal(response.book.reads.length, 2)
  const fail = await scripted([{ reads: [group] }, { answer: "Unfounded 152311.81%" }])
  assert.equal(fail.status, "unavailable")
  assert(!fail.answer.includes("152311"))
  const unsupported = await scripted([{ reads: [{ ...group, where: { unknown: "value" } }] }])
  assert.equal(unsupported.status, "unavailable")
  assert.equal(unsupported.book.reads.length, 0)
  const wrongInput = await scripted([{ math: [{ a: 7654321, op: "*", b: 1 }] }])
  assert.equal(wrongInput.status, "unavailable")
  const invalid = await scripted([{ reads: [group] }, { answer: "{A1.nonexistent}" }])
  assert.equal(invalid.status, "unavailable")
  const live = await scripted([
    { live: true },
    { answer: "Snapshot {ga4.checked}, count {ga4.generate_lead}" },
  ])
  assert.equal(live.status, "answered")
  assert(live.live.some((s) => s.includes("Snapshot")))
  assert(!live.live.some((s) => s.includes(snapshot.ga4.values.Property)))
  assert.equal(shareRecipe(live.book), "")
  const reconsidered = await scripted([
    { limit: "I can't see any connected data." },
    (messages) => {
      const { cells } = JSON.parse(messages.at(-1).content)
      assert.match(cells["ga4.checked"], /Snapshot/)
      assert.ok(cells["gtm.trigger"])
      assert.ok(cells["search.organic"])
      return { answer: "Saved {search.checked} · {search.organic}" }
    },
  ])
  assert.equal(reconsidered.status, "answered")
  assert.equal(reconsidered.rounds, 2)
  assert.ok(reconsidered.live.some((s) => s.includes("Snapshot")))
  const missing = await scripted([{ limit: "The requested dimension is unavailable." }])
  assert.equal(missing.status, "limited")
  assert.equal(missing.rounds, 2)
  assert.deepEqual(missing.live, [])
  console.log(
    "Passed read → follow-up → calculation → answer, missing evidence, unsupported data, external amounts and isolated Google snapshots.",
  )
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
