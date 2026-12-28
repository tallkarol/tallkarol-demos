// Only the checked-in demo endpoint is reachable. No URL or selector comes from chat.
const load = require("jiti")(process.cwd() + "/package.json", { alias: { "@": process.cwd() } })
const { checked } = load("./lib/journey/edi/scope-check.ts")
let last
async function google() {
  if (!last || Date.now() - last.time > 20000) {
    last = {
      time: Date.now(),
      data: (async () => {
        const r = await fetch("https://demos.tallkarol.com/api/easy-does-it?sources=1", {
          redirect: "error",
          signal: AbortSignal.timeout(20000),
        })
        if (!r.ok) throw Error("Reader unavailable")
        const { sources } = await r.json()
        const report = {}
        for (const k of ["ga4", "gtm", "search"]) {
          const snap = sources[k].status === "Snapshot"
          const record = checked(k, sources[k].values, snap)
          if (!record) throw Error("Unexpected reporting scope")
          report[k] = { ...record, status: snap ? "Snapshot" : "Verified" }
        }
        return report
      })(),
    }
  }
  return last.data
}
module.exports = { google }
