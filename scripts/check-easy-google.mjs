// End-to-end public-link check. No local Google account or database credentials.
import assert from "node:assert/strict"

const endpoint = "https://demos.tallkarol.com/api/easy-does-it"
const names = ["ga4", "gtm", "search"]
const times = {}
async function check() {
  const res = await fetch(endpoint + "?sources=1", { cache: "no-store", signal: AbortSignal.timeout(24000) })
  assert.equal(res.status, 200)
  const { sources } = await res.json()
  assert.deepEqual(Object.keys(sources).sort(), names)
  for (const name of names) {
    const current = sources[name]
    assert.equal(current.status, "Verified", name + " is not live")
    const at = Date.parse(current.values["Checked (UTC)"].replace(" ", "T") + "Z")
    const age = Date.parse(res.headers.get("date")) - at
    assert.ok(age >= -5000 && age < 60000, name + " returned an old or invalid timestamp")
    if (times[name]) assert.ok(at > times[name], name + " did not refresh")
    times[name] = at
  }
  const geo = sources.search.values
  assert.equal(geo.Page, "https://demos.tallkarol.com/easy-does-it/index.html")
  assert.equal(sources.ga4.values.Property, "571785493")
  assert.equal(sources.ga4.values.Stream, "G-5FMVPB1Z24")
  for (const event of ["page_view", "quote_start", "estimate_view", "generate_lead", "crm_received"])
    assert.ok(Number.isInteger(sources.ga4.values[event]) && sources.ga4.values[event] >= 0)
  assert.equal(sources.gtm.values.Container, "GTM-TJ3HKKQK")
  assert.match(sources.gtm.values["Event tag → trigger"], /quote and CRM events → Quote steps only/)
  console.log(
    "Verified",
    sources.ga4.values["Checked (UTC)"],
    "UTC · GA4 leads",
    sources.ga4.values.generate_lead,
    "· GTM version",
    sources.gtm.values.Version,
    "· Search clicks",
    geo.Clicks,
  )
}
await check()
if (process.argv.includes("--refresh")) {
  await new Promise((resolve) => setTimeout(resolve, 45000))
  await check()
  console.log("All three reports refreshed on a second unauthenticated request.")
}
