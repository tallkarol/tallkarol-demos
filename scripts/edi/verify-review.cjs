// No network. These are protocol and evidence invariants, not the buyer questions.
const assert = require("node:assert/strict")
const load = require("jiti")(process.cwd() + "/package.json", { alias: { "@": process.cwd() } })
const { crossCheck, hosted } = load("./lib/journey/edi/verification.ts")
const { initial } = load("./lib/journey/edi/history.ts")
const { defaultSlice, parseQuery, run } = load("./lib/journey/edi/cube.ts")
const view = { ...initial, end: 8, campaign: 1 }
const read = { ...defaultSlice(view), metrics: ["qualified", "requests", "qualificationRate"] }
const result = run(parseQuery(read))[0].now
const references = ["A1.qualificationRate", "A1.qualified", "A1.requests"]
const both = { a: references, b: references },
  onlyA = { a: references, b: [] },
  onlyB = { a: [], b: references }
const ctx = {
  token: "",
  google: async () => require("../../lib/journey/edi/verified.json"),
  budget: async () => false,
  signal: AbortSignal.timeout(2000),
}
function investigator(name, vote, answer = "Rate {A1.qualificationRate}") {
  let count = 0
  return {
    name,
    ask: async (messages) => {
      const prompt = JSON.parse(messages.at(-1).content)
      if (messages[0].content.startsWith("Audit")) {
        assert.equal(prompt.a.basis.A1.now.requests, result.requests)
        assert.equal(prompt.b.basis.A1.now.qualified, result.qualified)
        if (vote === "fail") throw Error("offline")
        return JSON.stringify(vote)
      }
      count++
      if (count === 1) {
        assert(!messages.some((m) => m.content.includes("draft response")))
        return JSON.stringify({ reads: [read] })
      }
      return JSON.stringify({ answer })
    },
  }
}
async function trial(x, y) {
  return crossCheck("Synthetic check", view, [], ctx, [
    investigator("Astra", x),
    investigator("Fable", y, "Verified rate {A1.qualificationRate}"),
  ])
}
;(async () => {
  const answer = await trial(both, both)
  assert.equal(answer.verification.status, "agreed")
  assert.equal(answer.status, "answered")
  assert.equal(answer.verification.references.length, 2)
  const alternate = await trial(onlyB, both)
  assert.match(alternate.answer, /Verified rate/)
  for (const [x, y] of [
    [onlyA, onlyB],
    [both, { a: [], b: [] }],
    [both, { a: ["A1.madeUp"], b: [] }],
    [both, { a: ["A1.qualified"], b: [] }],
    [both, { a: ["coverage"], b: ["A.scope"] }],
    [both, "fail"],
    [both, { a: references, b: [], extra: true }],
  ]) {
    const no = await trial(x, y)
    assert.equal(no.status, "unavailable")
    assert.equal(no.verification.references.length, 0)
    assert(!no.answer.includes("%"))
  }
  process.env.EDI_VERIFICATION = "astra-fable"
  const limited = await hosted("Synthetic check", view, [], ctx)
  assert.equal(limited.status, "unavailable")
  assert.deepEqual(limited.verification.reviewers, ["Astra", "Fable"])
  console.log(
    "Passed independent drafts, recalculated source totals, agreement, dissent, alternate selection, invalid references, missing reviewer and no provider substitution.",
  )
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
