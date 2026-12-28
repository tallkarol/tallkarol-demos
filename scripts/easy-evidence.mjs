// Local studio-only snapshot. Reads Google using the existing studio adapter.
// Nothing except the narrow, allowlisted output below is deployed.
import { homedir } from "node:os"
import { writeFileSync } from "node:fs"
import { resolve } from "node:path"
const { loadEnv, serviceAccount, accessToken, call, SCOPES } = await import(
  resolve(homedir(), "Work/daedalus-hive-mind/skills/tracking-audit/scripts/tagpull.mjs")
)
const date = (n) => new Date(Date.now() - 86400000 * n).toISOString().slice(0, 10)
async function gather() {
  const startDate = date(30),
    endDate = date(3)
  let sa = serviceAccount(loadEnv().env)
  async function read(s, path, body) {
    return call(await accessToken(sa, SCOPES[s]), path, { body })
  }
  const props = "https://analyticsadmin.googleapis.com/v1beta/properties/571785493"
  const host = "https://demos.tallkarol.com/easy-does-it"
  const tag = await read(
    "tagmanager",
    "https://tagmanager.googleapis.com/tagmanager/v2/accounts/6305433139/containers/329890792/versions:live",
  )
  if (tag.container?.publicId !== "GTM-TJ3HKKQK") throw Error("wrong container")
  const search = await read(
    "search",
    "https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Atallkarol.com/searchAnalytics/query",
    {
      startDate,
      endDate,
      dimensions: ["page"],
      dimensionFilterGroups: [
        { filters: [{ dimension: "page", operator: "equals", expression: host + "/index.html" }] },
      ],
    },
  )

  const property = await read("analytics", props)
  const stream = await read("analytics", props + "/dataStreams/16642325524")
  if (
    property.displayName !== "Easy Does It Moving Co. - Demo" ||
    stream.webStreamData?.measurementId !== "G-5FMVPB1Z24" ||
    stream.webStreamData?.defaultUri !== host
  )
    throw Error("wrong demo stream")

  const r = await read(
    "analytics",
    "https://analyticsdata.googleapis.com/v1beta/properties/571785493:runRealtimeReport",
    {
      dimensions: [{ name: "eventName" }],
      metrics: [{ name: "eventCount" }],
      dimensionFilter: {
        filter: {
          fieldName: "eventName",
          inListFilter: {
            values: ["quote_start", "estimate_view", "generate_lead", "crm_received", "page_view"],
          },
        },
      },
    },
  )

  const stamp = { "Checked (UTC)": new Date().toISOString().slice(0, 19).replace("T", " ") }
  const exact = search.rows?.find((x) => x.keys?.[0] === host + "/index.html")
  const eventValues = Object.fromEntries(
    ["page_view", "quote_start", "estimate_view", "generate_lead", "crm_received"].map((name) => [
      name,
      Number(r.rows?.find((x) => x.dimensionValues[0].value === name)?.metricValues[0]?.value || 0),
    ]),
  )
  const safe = {}
  for (const t of tag.tag) {
    if (t.name.startsWith("Easy Does It - ") && t.parameter.some((x) => x.value === "G-5FMVPB1Z24"))
      safe[t.name] = t.paused ? "Paused" : "G-5FMVPB1Z24"
  }
  const eventTag = tag.tag.find((t) => t.type === "gaawe" && t.name === "Easy Does It - quote and CRM events")
  const quoteTrigger = tag.trigger.find((t) => t.name === "Quote steps only")
  if (!eventTag?.firingTriggerId?.includes(quoteTrigger?.triggerId))
    throw Error("Review changed trigger mapping")
  safe["Event tag → trigger"] = eventTag.name + " → " + quoteTrigger.name
  safe["Stream initialization"] = "Easy Does It - GA4 stream"
  const pattern = tag.trigger
    .find((t) => t.name === "Quote steps only")
    ?.customEventFilter?.[0]?.parameter.find((p) => p.key === "arg1")?.value
  if (!pattern || !safe["Easy Does It - GA4 stream"]) throw Error("Review changed configuration first")
  const payload = {
    ga4: {
      title: "GA4 Realtime",
      status: "Snapshot",
      summary:
        "Saved 30-minute window ending at the UTC time below. Includes all demo visitors. Use the live trace for this visit.",
      values: { Property: "571785493", Stream: stream.webStreamData.measurementId, ...eventValues, ...stamp },
    },
    gtm: {
      title: "Tag Manager",
      status: "Snapshot",
      summary:
        "Published configuration at the time checked. A configured trigger alone cannot prove delivery.",
      values: {
        Container: tag.container.publicId,
        Version: tag.containerVersionId,
        ...safe,
        "Quote steps only": pattern,
        ...stamp,
      },
    },
    search: {
      title: "Search Console",
      status: "Snapshot",
      summary: exact
        ? "Organic Google Search only. Simulated ad visits are excluded."
        : "No organic search rows for this noindex page. Paid test visits do not create organic search clicks.",
      values: {
        Page: host + "/index.html",
        "Dates (PT)": startDate + " to " + endDate,
        Clicks: exact?.clicks ?? "No rows",
        Impressions: exact?.impressions ?? "No rows",
        ...stamp,
      },
    },
  }
  return payload
}

if (!process.argv.includes("--listen")) {
  const payload = await gather()
  writeFileSync(
    new URL("../lib/journey/edi/verified.json", import.meta.url),
    JSON.stringify(payload, null, 2) + "\n",
  )
  console.log(payload)
} else {
  // A notification carries no request parameters. Only fixed report queries are run.
  const { Client, neonConfig } = await import("@neondatabase/serverless")
  neonConfig.webSocketConstructor = WebSocket
  const db = new Client({ connectionString: process.env.DATABASE_URL_UNPOOLED })
  db.on("error", () => {
    console.error("Demo reporting disconnected. Reopen the live reports launcher.")
    process.exit(1)
  })
  await db.connect()
  let next = 0,
    running = false
  async function refresh() {
    if (running || Date.now() < next) return
    running = true
    try {
      const report = await gather()
      await db.query(
        "insert into edi_google_reports (id,report) values (1,$1) on conflict(id) do update set report=excluded.report,checked=clock_timestamp()",
        [JSON.stringify(report)],
      )
      console.log("Verified", report.ga4.values)
    } catch (e) {
      console.error("Refresh failed", e.status || e.name)
    } finally {
      running = false
      next = Date.now() + 30000
    }
  }
  await db.query("LISTEN edi_google_refresh")
  db.on("notification", () => void refresh())
  await refresh()
  console.log(
    "Live reports are ready for demo requests. Keep this window open during the presentation. Press Control+C to close.",
  )
  process.on("SIGINT", async () => {
    await db.end()
    process.exit(0)
  })
}
