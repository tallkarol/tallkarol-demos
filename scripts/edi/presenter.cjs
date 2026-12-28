// Out of the public bundle. Only an explicitly paired browser on this host
// may ask the Easy Does It investigator. No proxy to a general assistant.
const { createServer } = require("node:http")
const { randomBytes, timingSafeEqual, createHash } = require("node:crypto")
const { execFileSync } = require("node:child_process")
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os")
const origin = "https://demos.tallkarol.com"
const port = 47831,
  host = "127.0.0.1"
const home = path.join(os.homedir(), "Library", "Application Support", "Daedalus", "Easy Does It")
const token = () => randomBytes(32).toString("hex")
const digest = (k) => createHash("sha256").update(k).digest()
function access(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const pending = path.join(dir, "pair"),
    paired = path.join(dir, "browser")
  const save = (file, k) => fs.writeFileSync(file, digest(k), { mode: 0o600 })
  const valid = (file, k) => {
    if (!/^[a-f0-9]{64}$/.test(k)) return false
    try {
      return timingSafeEqual(fs.readFileSync(file), digest(k))
    } catch {
      return false
    }
  }
  return {
    issue() {
      const ticket = token()
      save(pending, ticket)
      return ticket
    },
    redeem(ticket) {
      if (!valid(pending, ticket) || Date.now() - fs.statSync(pending).mtimeMs > 180000) return
      fs.unlinkSync(pending)
      const k = token()
      save(paired, k)
      return k
    },
    check: (k) => valid(paired, k),
    forget() {
      fs.unlinkSync(paired)
    },
  }
}
function createPresenter(auth, worker) {
  let active = false
  let starts = []
  const server = createServer({ maxHeaderSize: 4096 }, async (req, res) => {
    res.setHeader("Cache-Control", "no-store")
    res.setHeader("Content-Type", "application/json")
    const reply = (status, obj = {}) => {
      res.writeHead(status)
      res.end(JSON.stringify(obj))
    }
    if (
      req.socket.remoteAddress !== host ||
      req.headers.host !== host + ":" + server.address().port ||
      req.headers.origin !== origin ||
      !["/pair", "/status", "/ask", "/disconnect"].includes(req.url)
    )
      return reply(403)
    res.setHeader("Access-Control-Allow-Origin", origin)
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "POST")
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-EDI-Presenter")
      res.setHeader("Access-Control-Allow-Private-Network", "true")
      return reply(204)
    }
    if (req.method !== "POST" || req.headers["content-type"] !== "application/json") return reply(403)
    const k = req.headers["x-edi-presenter"]
    if (req.url === "/pair") {
      const key = auth.redeem(k)
      return key ? reply(200, { key }) : reply(403)
    }
    if (!auth.check(k)) return reply(403)
    if (req.url === "/status") return reply(200, { online: true })
    if (req.url === "/disconnect") {
      auth.forget()
      return reply(200)
    }
    const len = Number(req.headers["content-length"])
    if (!Number.isInteger(len) || len <= 0 || len > 240000) return reply(413)
    let t
    try {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"))
      if (body.history === "weekly" && len > 12500) return reply(413)
      t = worker.task(body)
    } catch {
      return reply(400)
    }
    if (!auth.check(k)) return reply(403)
    if (active) return reply(409)
    starts = starts.filter((t) => t > Date.now() - 3600000)
    if (starts.length >= 30) return reply(429)
    starts.push(Date.now())
    active = true
    const stop = new AbortController()
    const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(175000)])
    res.on("close", () => stop.abort())
    res.setHeader("Content-Type", "application/x-ndjson")
    const emit = (data) => {
      if (!res.destroyed) res.write(JSON.stringify(data) + "\n")
    }
    try {
      emit({ stage: "investigate" })
      const result = await worker.investigate(t, signal, (stage) => emit({ stage }))
      emit({ result })
    } catch {
      emit({ error: "unavailable" })
    } finally {
      active = false
      stop.abort()
      res.end()
    }
  })
  server.requestTimeout = 12000
  server.headersTimeout = 8000
  server.maxConnections = 12
  return server
}
module.exports = { access, createPresenter, host, port, origin }
if (require.main === module) {
  process.umask(0o077)
  const auth = access(home)
  if (process.argv[2] === "pair") {
    // A short-lived fragment is removed before the regular share controls mount.
    // The permanent local credential never enters a URL, a log, or Vercel.
    execFileSync(
      "/usr/bin/open",
      ["-a", "Google Chrome", origin + "/easy-does-it#edi-pair=" + auth.issue()],
      { stdio: "ignore" },
    )
  } else if (process.argv[2] === "start") {
    createPresenter(auth, require("./daedalus.cjs")).listen(port, host)
  } else throw Error("Use start or pair")
}
