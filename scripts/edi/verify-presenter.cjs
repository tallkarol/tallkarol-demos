// Local component checks. No model or Google calls.
const assert = require("node:assert/strict")
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os")
const { once } = require("node:events")
const { createPresenter, host, origin, access } = require("./presenter.cjs")
const { task } = require("./daedalus.cjs")
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edi-proof-"))
const auth = access(dir)
let n = 0
const server = createPresenter(auth, {
  task,
  async investigate(t, signal, emit) {
    n++
    emit("review")
    return { verified: t.question }
  },
})
;(async () => {
  server.listen(0, host)
  await once(server, "listening")
  const endpoint = "http://" + host + ":" + server.address().port
  const post = (path, key, data = {}, from = origin) =>
    fetch(endpoint + path, {
      method: "POST",
      headers: { origin: from, "X-EDI-Presenter": key, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })
  const first = auth.issue()
  assert.equal((await post("/pair", first, {}, "https://example.org")).status, 403)
  assert.equal((await post("/ask", first)).status, 403)
  const { key } = await (await post("/pair", first)).json()
  assert.ok(key)
  assert.equal((await post("/pair", first)).status, 403)
  const body = {
    history: "weekly",
    context: "[]",
    question: "Question from presenter",
    scope: JSON.stringify({ market: 0, campaign: 0, size: 1, end: 15 }),
  }
  for (const test of [
    { ...body, property: "other" },
    { ...body, scope: "{}" },
    { ...body, context: "[{}]" },
    { ...body, question: "x".repeat(351) },
    { ...body, model: "other" },
  ]) {
    assert.equal((await post("/ask", key, test)).status, 400)
  }
  assert.equal(n, 0)
  const r = await post("/ask", key, body)
  assert.equal(r.status, 200)
  assert.equal(r.headers.get("access-control-allow-origin"), origin)
  assert.deepEqual(
    (await r.text())
      .trim()
      .split("\n")
      .map((x) => JSON.parse(x)),
    [{ stage: "investigate" }, { stage: "review" }, { result: { verified: body.question } }],
  )
  assert.equal(n, 1)
  const second = auth.issue()
  const other = await (await post("/pair", second)).json()
  assert.equal((await post("/status", key)).status, 403)
  assert.equal((await post("/disconnect", other.key)).status, 200)
  assert.equal((await post("/status", other.key)).status, 403)
  console.log(
    "Passed local-only session, pairing, origin, model and account isolation, input limits, progress, key rotation and disconnect.",
  )
})()
  .catch((err) => {
    console.error(err.message)
    process.exitCode = 1
  })
  .finally(() => server.close())
