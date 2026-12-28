"use strict"
const byId = (id) => document.getElementById(id)
const services = [
  [
    "Local moves",
    "From a single couch to a house full of boxes, our local crews can load, drive and unload in the same city. Tell the crew which room each piece belongs in.",
    "For a local estimate, pick the same city at both ends.",
  ],
  [
    "Long distance",
    "Move between any two of our 14 cities. We’ll plan the truck, the route and the order to load so your first-night essentials come off first.",
    "Choose two different cities for a long-distance estimate.",
  ],
  [
    "Office moves",
    "We can move a single desk or an entire office. Our crew labels each workstation, packs its cables with it and puts the desk in the right spot at the new address.",
    "A floor plan and desk numbers make the first morning easier.",
  ],
  [
    "Packing & storage",
    "We can wrap dishes, protect furniture and pack the whole place. Between leases? We can also arrange storage until you have the keys.",
    "The sample estimate includes a packing option. Storage is quoted separately.",
  ],
]
const markets = {
  "North Carolina": ["Charlotte", "Raleigh", "Asheville", "Greensboro"],
  "South Carolina": ["Charleston", "Columbia", "Greenville"],
  Georgia: ["Atlanta", "Savannah"],
  Tennessee: ["Knoxville", "Nashville"],
  Virginia: ["Richmond", "Norfolk"],
  Florida: ["Jacksonville"],
}
const menu = byId("menu"),
  nav = byId("navigation")
function toggleMenu(open) {
  menu.setAttribute("aria-expanded", String(open))
  nav.classList.toggle("open", open)
}
menu.onclick = () => {
  const open = !nav.classList.contains("open")
  toggleMenu(open)
  if (open) nav.querySelector("a").focus()
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && nav.classList.contains("open")) {
    toggleMenu(false)
    menu.focus()
  }
})
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) toggleMenu(false)
})
const quote = byId("quote"),
  service = byId("service"),
  form = byId("plan")
const from = byId("from"),
  to = byId("to"),
  size = byId("size"),
  pack = byId("pack")
let previous
function editEstimate() {
  form.hidden = false
  byId("estimate").hidden = true
  byId("estimate-title").textContent = "Plan your move."
}
function openQuote(trigger, index, city) {
  previous = trigger
  if (priced) {
    quote.showModal()
    return
  }
  editEstimate()
  form.reset()
  if (city) from.value = city
  if (index === 2) size.value = "office"
  if (index === 3) pack.checked = true
  if (!from.value) from.value = "Charlotte"
  if (!to.value) to.value = "Raleigh"
  if (!started) {
    started = true
    record("quote_start")
  }
  quote.showModal()
}
quote.addEventListener("close", () => previous?.focus({ preventScroll: true }))
document.querySelectorAll("[data-quote]").forEach((b) => (b.onclick = () => openQuote(b)))
document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => b.closest("dialog").close()))
for (const modal of [quote, service])
  modal.addEventListener("click", (ev) => {
    const r = modal.getBoundingClientRect()
    if (
      ev.target === modal &&
      (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom)
    )
      modal.close()
  })
document.querySelectorAll("[data-service]").forEach(
  (b) =>
    (b.onclick = () => {
      const index = Number(b.dataset.service)
      const [title, description, tip] = services[index]
      byId("service-title").textContent = title
      byId("service-description").textContent = description
      byId("service-tip").textContent = tip
      byId("start-service").onclick = () => {
        service.close()
        openQuote(b, index)
      }
      service.showModal()
    }),
)
const stateOf = new Map()
for (const [state, cities] of Object.entries(markets)) {
  const section = document.createElement("div")
  section.className = "market"
  const h = document.createElement("h3")
  h.textContent = state
  section.append(h)
  const group = document.createElement("optgroup")
  group.label = state
  for (const city of cities) {
    stateOf.set(city, state)
    const button = document.createElement("button")
    button.textContent = city
    button.setAttribute("aria-label", "Get a quote from " + city)
    button.onclick = () => openQuote(button, null, city)
    section.append(button)
    group.append(new Option(city, city))
  }
  byId("markets").append(section)
  from.append(group)
  to.append(group.cloneNode(true))
}
const money = (n) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
form.addEventListener("submit", (e) => {
  e.preventDefault()
  const local = from.value === to.value,
    sameState = stateOf.get(from.value) === stateOf.get(to.value)
  const [load, packing] = { small: [225, 75], apt: [495, 160], house: [950, 375], office: [1250, 440] }[
    size.value
  ]
  const travel = local ? 0 : sameState ? 500 : 1200
  const subtotal = load + travel + (pack.checked ? packing : 0)
  byId("price").textContent = money(subtotal) + " – " + money(Math.ceil((subtotal * 1.25) / 25) * 25)
  byId("trip").textContent =
    (local ? "Within " + from.value : from.value + " to " + to.value) + " · " + size.selectedOptions[0].text
  byId("breakdown").textContent =
    "Starting estimate includes " +
    money(load) +
    " for the crew and truck" +
    (travel ? ", " + money(travel) + " for travel" : "") +
    (pack.checked ? " and " + money(packing) + " for packing" : "") +
    ". The upper end allows for extra time. Storage is separate."
  byId("estimate-title").textContent = "Your sample quote"
  if (priced) return
  priced = true
  byId("send").disabled = true
  const info = {
    from: from.value,
    to: to.value,
    size: size.value,
    packing: pack.checked ? "yes" : "no",
    low: String(subtotal),
    high: String(Math.ceil((subtotal * 1.25) / 25) * 25),
  }
  record("estimate_view", info)
    .then(() => {
      byId("send").disabled = false
    })
    .catch(fail)
  form.hidden = true
  byId("estimate").hidden = false
  byId("edit").focus({ preventScroll: true })
  quote.scrollTop = 0
})
byId("edit").onclick = () => {
  const clean = new URLSearchParams({ source: channel, case: mode })
  location.assign("/easy-does-it?" + clean)
}

// The launcher sets a one-use preference. A shared URL never grants consent.
const params = new URLSearchParams(location.search)
const run = crypto.randomUUID()
const channel = params.get("wd_demo") === "1" ? params.get("utm_source") : "direct"
const mode = channel === "direct" ? "full" : params.get("wd_case") || "full"
const key = {
  google: "gclid",
  facebook: "fbclid",
  instagram: "fbclid",
  bing: "msclkid",
  linkedin: "li_fat_id",
}[channel]
const arrival = {}
const target = "/easy-does-it?run=" + run
byId("follow").href = byId("result").href = target
let started = false,
  priced = false,
  submitted = false
const consent = sessionStorage.getItem("edi-track") === location.search && mode !== "denied" && !!key
sessionStorage.removeItem("edi-track")
if (key && mode !== "denied") {
  if (mode !== "id") {
    for (const name of ["source", "medium", "campaign", "term", "content"]) {
      const value = params.get("utm_" + name)
      if (value && /^[a-z0-9_]{1,48}$/.test(value)) arrival[name] = value
    }
    if (mode === "conflict") {
      arrival.source = channel === "google" ? "facebook" : "google"
      arrival.medium = channel === "google" ? "paid_social" : "cpc"
    }
  }
  if (mode !== "utm") Object.assign(arrival, { key, click: "DEMO_" + key + "_" + run.slice(0, 8) })
}
const submittedTags = { ...arrival }
if (mode === "redirect") {
  delete submittedTags.key
  delete submittedTags.click
}
const outbound = new URLSearchParams()
for (const name of ["source", "medium", "campaign", "term", "content"])
  if (submittedTags[name]) outbound.set("utm_" + name, submittedTags[name])
// Strip unexpected identifiers and fragments before loading any Google script.
if (consent) history.replaceState(null, "", location.pathname + (outbound.size ? "?" + outbound : ""))
byId("demo-mode").textContent =
  "Test visit · " + (arrival.source || "No UTM") + " · " + (consent ? "Loading GTM…" : "Google tags off")
window.dataLayer = []
function push(event) {
  window.dataLayer.push({ event })
}
async function post(step, fields) {
  const r = await fetch("/api/easy-does-it", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ run, step, ...fields }),
    keepalive: true,
  })
  if (!r.ok) throw Error("Unavailable")
  return (await r.json()).events.filter((e) => e.run === run)
}
function fail() {
  byId("note").textContent = "Could not confirm this step. Check the live trace or relaunch from the demo."
  byId("demo-mode").textContent = "Trace interrupted · reopen the demo"
  byId("result").hidden = false
}
let queue = post("visit", { channel, mode, ...arrival, analytics: consent ? "yes" : "no" })
queue.catch(fail)
function record(step, fields = {}) {
  queue = queue
    .then(() => post(step, fields))
    .then((events) => {
      push(step)
      return events
    })
  queue.catch(fail)
  return queue
}
if (consent && location.hostname === "demos.tallkarol.com") {
  function gtag() {
    window.dataLayer.push(arguments)
  }
  gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_personalization: "denied",
    ad_user_data: "denied",
  })
  gtag("set", {
    cookie_domain: "demos.tallkarol.com",
    cookie_prefix: "edi",
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  })
  window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" })
  const script = document.createElement("script")
  script.src = "https://www.googletagmanager.com/gtm.js?id=GTM-TJ3HKKQK"
  script.async = true
  const initial = queue
  function loaded(status) {
    byId("demo-mode").textContent =
      "Test visit · " +
      (arrival.source || "No UTM") +
      " · " +
      (status === "yes" ? "GTM loaded" : "GTM unavailable in this browser")
    initial.then(() => post("tag", { loaded: status })).catch(() => {})
  }
  script.onload = () => loaded("yes")
  script.onerror = () => loaded("no")
  document.head.append(script)
}
byId("send").onclick = async () => {
  if (submitted) return
  submitted = true
  byId("send").disabled = true
  byId("send").textContent = "Checking the CRM…"
  try {
    const log = await record("generate_lead", submittedTags)
    if (mode === "duplicate") push("generate_lead")
    const receipt = log.find((e) => e.step === "crm_received")
    if (receipt) push("crm_received")
    byId("note").textContent = receipt
      ? "Demo CRM received " + receipt.detail.id + ". Check which campaign fields made it through."
      : "Lead accepted. No CRM receipt. Follow the trace to retry delivery."
    byId("result").hidden = false
    byId("send").hidden = true
    byId("result").focus()
    quote.scrollTop = quote.scrollHeight
  } catch {
    fail()
  }
}
