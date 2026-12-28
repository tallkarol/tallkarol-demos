// Single-file reader. The only request data used is a Google-issued identity token.
// Never accept property IDs, date ranges, URLs, filters, questions or lead records.
import { createRemoteJWKSet, jwtVerify, SignJWT, importPKCS8 } from "jose@6.1.3"

const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"))
const identity = "edi-demo@tallkarol-analytics-bridge.iam.gserviceaccount.com"
const audience = "https://demos.tallkarol.com/api/easy-does-it/google-reader"
const provider = "https://oauth2.googleapis.com/token"
const scope = ["analytics.readonly", "tagmanager.readonly", "webmasters.readonly"]
  .map((s) => "https://www.googleapis.com/auth/" + s)
  .join(" ")
const page = "https://demos.tallkarol.com/easy-does-it/index.html"
const ga = "571785493"
const mid = "G-5FMVPB1Z24"
const events = ["page_view", "quote_start", "estimate_view", "generate_lead", "crm_received"]
const triggerName = "Quote steps only"
const tagName = "Easy Does It - quote and CRM events"
const streamName = "Easy Does It - GA4 stream"

async function authorized(header) {
  if (!header || !header.startsWith("Bearer ") || header.length > 4096) return false
  try {
    const { payload } = await jwtVerify(header.slice(7), jwks, {
      issuer: "https://accounts.google.com",
      audience,
      subject: "117431793729346526094",
      algorithms: ["RS256"],
      requiredClaims: ["iat", "exp"],
      maxTokenAge: "10m",
      clockTolerance: 5,
    })
    return payload.email === identity && payload.email_verified === true
  } catch {
    return false
  }
}

let credential,
  validUntil = 0
async function bearer() {
  if (credential && Date.now() < validUntil) return credential
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL
  if (email !== "tk-crm@tallkarol-analytics-bridge.iam.gserviceaccount.com") throw Error("identity")
  const key = await importPKCS8(process.env.GOOGLE_SERVICE_ACCOUNT_KEY.replace(/\\n/g, "\n"), "RS256")
  const assertion = await new SignJWT({ scope })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(email)
    .setAudience(provider)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key)
  const response = await fetch(provider, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(4500),
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  })
  if (!response.ok) throw Error("auth")
  const { access_token, expires_in } = await response.json()
  if (!access_token) throw Error("auth")
  validUntil = Date.now() + (expires_in - 120) * 1000
  credential = access_token
  return credential
}

async function read(token, url, body = undefined) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(4500),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    if (response.status === 401) validUntil = 0
    throw Error("report")
  }
  return response.json()
}

async function realtime(token) {
  const props = "https://analyticsadmin.googleapis.com/v1beta/properties/571785493"
  // Realtime totals cover the whole property. Stop if a second stream ever appears.
  const [property, list] = await Promise.all([
    read(token, props),
    read(token, props + "/dataStreams?pageSize=2"),
  ])
  const stream = list.dataStreams?.[0]
  if (
    property.displayName !== "Easy Does It Moving Co. - Demo" ||
    list.nextPageToken ||
    list.dataStreams?.length !== 1 ||
    stream?.name !== "properties/571785493/dataStreams/16642325524" ||
    stream.webStreamData?.measurementId !== mid ||
    stream.webStreamData?.defaultUri + "/index.html" !== page
  )
    throw Error("stream")
  const result = await read(
    token,
    "https://analyticsdata.googleapis.com/v1beta/properties/571785493:runRealtimeReport",
    {
      dimensions: [{ name: "eventName" }],
      metrics: [{ name: "eventCount" }],
      dimensionFilter: { filter: { fieldName: "eventName", inListFilter: { values: events } } },
    },
  )
  const values = { Property: ga, Stream: mid }
  for (const name of events) {
    const row = result.rows?.find((x) => x.dimensionValues[0].value === name)
    const n = row ? Number(row.metricValues[0].value) : 0
    if (!Number.isSafeInteger(n) || n < 0) throw Error("counts")
    values[name] = n
  }
  return values
}

async function tags(token) {
  const v = await read(
    token,
    "https://tagmanager.googleapis.com/tagmanager/v2/accounts/6305433139/containers/329890792/versions:live",
  )
  if (v.container?.publicId !== "GTM-TJ3HKKQK" || !/^\d+$/.test(v.containerVersionId))
    throw Error("container")
  const find = (name) => v.tag.find((t) => t.name === name && t.parameter?.some((x) => x.value === mid))
  const event = find(tagName),
    stream = find(streamName)
  const trigger = v.trigger.find((t) => t.name === triggerName)
  if (!stream || !trigger || event?.type !== "gaawe" || !event.firingTriggerId?.includes(trigger.triggerId))
    throw Error("mapping")
  const pattern = trigger.customEventFilter?.[0]?.parameter?.find((p) => p.key === "arg1")?.value
  if (pattern !== "^(quote_start|estimate_view|generate_lead|crm_received)$") throw Error("pattern")
  return {
    Container: v.container.publicId,
    Version: String(v.containerVersionId),
    [streamName]: stream.paused ? "Paused" : mid,
    [tagName]: event.paused ? "Paused" : mid,
    "Event tag → trigger": tagName + " → " + triggerName,
    "Stream initialization": streamName,
    [triggerName]: pattern,
  }
}

async function organic(token) {
  const date = (n) =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Los_Angeles" }).format(Date.now() - n * 86400000)
  const startDate = date(30),
    endDate = date(3)
  const result = await read(
    token,
    "https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Atallkarol.com/searchAnalytics/query",
    {
      startDate,
      endDate,
      dimensions: ["page"],
      dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "equals", expression: page }] }],
    },
  )
  const row = result.rows?.find((x) => x.keys?.[0] === page)
  if (
    result.rows?.length &&
    (result.rows.length !== 1 ||
      !row ||
      !Number.isSafeInteger(row.clicks) ||
      !Number.isSafeInteger(row.impressions))
  )
    throw Error("page")
  return {
    Page: page,
    "Dates (PT)": startDate + " to " + endDate,
    Clicks: row?.clicks ?? "No rows",
    Impressions: row?.impressions ?? "No rows",
  }
}

async function gather() {
  const token = await bearer()
  const results = await Promise.allSettled([realtime(token), tags(token), organic(token)])
  const report = {}
  const stamp = new Date().toISOString().slice(0, 19).replace("T", " ")
  results.forEach((result, i) => {
    const name = ["ga4", "gtm", "search"][i]
    if (result.status === "fulfilled") report[name] = { ...result.value, "Checked (UTC)": stamp }
    else console.warn("Unavailable", name)
  })
  if (!Object.keys(report).length) throw Error("unavailable")
  return report
}

let pending,
  expires = 0
export default {
  port: Number(process.env.PORT || 3000),
  async fetch(request) {
    const url = new URL(request.url)
    if (request.method !== "GET" || url.pathname !== "/report" || url.search || request.body)
      return new Response(null, { status: 404 })
    if (!(await authorized(request.headers.get("authorization")))) return new Response(null, { status: 403 })
    if (!pending || expires < Date.now()) {
      expires = Date.now() + 30000
      pending = gather()
    }
    try {
      return Response.json(await pending, { headers: { "Cache-Control": "private, no-store" } })
    } catch {
      return new Response(null, { status: 503 })
    }
  },
}
