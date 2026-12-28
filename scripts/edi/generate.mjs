// Run from demos/ with node scripts/edi/generate.mjs. All data is fictional.
// Preserve the original two-week example, including the seven-day observation window.
import { readFileSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"
const anchor = readFileSync("scripts/edi/sample.csv", "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((s) => s.split(","))
let seed = 12142026
function int(n) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return Math.floor((seed / 4294967296) * n)
}
function mix(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = int(i + 1)
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}
const counts = [
  // Unique requests, qualified, booked, media spend
  [78, 54, 27, 3700],
  [86, 62, 29, 4200],
  [91, 68, 33, 4400],
  [84, 59, 28, 4000],
  [90, 65, 33, 4390],
  [97, 71, 35, 4600],
  [91, 65, 30, 4430],
  [103, 73, 36, 4900],
  [96, 72, 37, 4780],
  [99, 75, 38, 5010],
  [101, 73, 36, 5080],
  [104, 81, 41, 5130],
  [113, 69, 33, 6600],
  [118, 71, 35, 6400],
  [100, 80, 40, 5000],
  [100, 64, 32, 6000],
]
const weeks = counts.map(([n, q, b, spend], w) => {
  const rows = Array.from({ length: n }, (_, i) => {
    const a = w >= 14 ? anchor[(w - 14) * 100 + i] : undefined
    const booked = a ? Number(a[5]) : i < b ? 1 + int(7) : 0
    const receipt = a ? Number(a[3]) : i > n - 2 && [3, 5, 9, 12].includes(w) ? 0 : 1
    const minutes = a ? Number(a[4]) : receipt ? (int(100) < 8 ? 62 + int(180) : 4 + int(56)) : 0
    return { id: a?.[1], events: a ? Number(a[2]) : 1, receipt, minutes, booked }
  })
  const buckets = [
    rows.filter((r) => r.booked),
    rows.filter((r) => !r.booked && r.receipt),
    rows.filter((r) => !r.receipt),
  ]
  for (const [j, group] of buckets.entries()) {
    mix(group)
    const good = j === 0 ? b : j === 1 ? q - b : 0
    for (const [i, r] of group.entries()) {
      r.fit = i < good ? 1 : r.receipt ? 2 + int(3) : 0
      r.market = int(10) < 5 ? 0 : 1 + int(2)
      r.campaign = r.fit > 1 && w >= 12 ? (int(10) < 8 ? 1 : int(3)) : int(10) < 5 ? 0 : int(3)
      r.express = w === 15 ? Number(r.events === 2) : Number(int(5) === 0)
      r.lost = Number(r.receipt && (w === 15 ? r.market === 2 && int(2) === 0 : int(100) < 3))
    }
  }
  if (w >= 14) {
    // Isolate the volume change in one market. Keep the qualified-to-booked rate flat.
    const allocation = w === 14 ? [20, 12, 8] : [20, 5, 7]
    for (const group of [buckets[0], buckets[1].slice(0, b)]) {
      group.forEach((r, i) => {
        r.market = i < allocation[0] ? 0 : i < allocation[0] + allocation[1] ? 1 : 2
      })
    }
    const remainder = [5, w === 14 ? 11 : 25, w === 14 ? 4 : 6]
    buckets[1].slice(b).forEach((r, i) => {
      r.market = i < remainder[0] ? 0 : i < remainder[0] + remainder[1] ? 1 : 2
      r.fit = w === 15 && r.market === 1 && i < 24 ? 2 : 2 + int(3)
    })
    for (const r of rows) r.lost = Number(r.market === 2 && int(10) < (w === 15 ? 5 : 1))
  } else mix(rows)
  const requests = rows.map((r, i) => [
    r.id || "EDI-" + String(w + 1).padStart(2, "0") + "-" + String(i + 1).padStart(3, "0"),
    Math.floor((i * 7) / n),
    r.market,
    r.campaign,
    r.events,
    r.receipt,
    r.minutes,
    r.fit,
    r.booked,
    r.express,
    r.lost,
  ])
  const traffic = Array.from({ length: 9 }, (_, i) => {
    const m = Math.floor(i / 3),
      c = i % 3
    const weight = [0.46, 0.34, 0.2][m] * (w === 15 ? [0.42, 0.39, 0.19] : [0.52, 0.26, 0.22])[c]
    const dollars = Math.floor(weight * spend)
    return [m, c, dollars, Math.round(dollars / (3.2 + int(18) / 10))]
  })
  traffic[0][2] += spend - traffic.reduce((s, t) => s + t[2], 0)
  assert.equal(requests.filter((r) => r[7] === 1).length, q)
  assert.equal(requests.filter((r) => r[8] > 0).length, b)
  return { requests, traffic }
})
const all = weeks.flatMap((w) => w.requests)
assert.equal(all.length, new Set(all.map((r) => r[0])).size)
assert.deepEqual(
  all.slice(-200).map((r) => [r[0], r[4], r[5], r[6], r[8]]),
  anchor.map((a) => [a[1], +a[2], +a[3], +a[4], +a[5]]),
)
writeFileSync("data/easy-history.json", JSON.stringify(weeks) + "\n")
console.log(all.length + " synthetic requests and " + weeks.length * 9 + " media rows")
