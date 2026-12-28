// Run with Playwright available on NODE_PATH. Use only our fictional demo.
const assert = require("node:assert/strict")
const { chromium } = require("playwright")
const origin = process.env.EDI_LIVE ? "https://demos.tallkarol.com" : "http://127.0.0.1:3281"
const home = origin + "/easy-does-it"
async function check(browser, mode, mobile = false) {
  const blocked = mode === "blocked"
  if (blocked) mode = "full"
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1400, height: 910 },
  })
  page.setDefaultTimeout(16000)
  if (blocked) await page.route("https://www.googletagmanager.com/**", (r) => r.abort())
  // Capture the share URL without replacing the presenter's clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (s) => (window.copiedUrl = s) },
    })
  })
  const hits = [],
    names = []
  page.on("request", (req) => {
    if (!req.url().includes("google-analytics.com/g/collect")) return
    const u = new URL(req.url())
    const events = [
      u.searchParams.get("en"),
      ...(req.postData() || "").split(/\r?\n/).map((x) => new URLSearchParams(x).get("en")),
    ].filter(Boolean)
    assert.equal(u.searchParams.get("tid"), "G-5FMVPB1Z24")
    names.push(...events)
    console.log("GA4 request", u.searchParams.get("tid"), events, u.searchParams.get("gcs"))
  })
  page.on("pageerror", (e) => console.log("JS", e.message.slice(0, 100)))
  page.on("console", (e) => {
    if (e.type() === "error") console.log("console", e.text().slice(0, 95))
  })
  page.on("response", (r) => {
    if (r.url().includes("/api/easy-does-it") && !r.ok()) console.log("API", r.status())
    if (r.url().includes("google-analytics.com/g/collect")) {
      const u = new URL(r.url())
      hits.push([r.status(), u.searchParams.get("tid"), u.searchParams.get("en")])
    }
  })
  const sn = async (name) => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2))
    await page.screenshot({
      path: "/private/tmp/edi-" + (mobile ? "m" : "d") + name + ".png",
      fullPage: true,
    })
  }
  const click = (s) => page.locator(s).first().click()
  const crm = async () =>
    await page.evaluate(async () => (await (await fetch("/api/easy-does-it")).json()).events)
  try {
    await page.goto(home + "?case=" + mode + "&source=" + (mobile ? "facebook" : "google"))
    await page.locator(".primary:enabled").waitFor()
    await page
      .locator(".controls select")
      .last()
      .getByRole("option", { selected: true })
      .waitFor({ state: "attached" })
    assert.equal((await crm()).length, 0)
    if (process.env.EDI_LIVE && mode !== "denied") await page.locator(".consent input").check()
    await sn("start")
    await click(".primary")
    await page.waitForURL(/index.html/)
    await sn("site")
    await click("[data-quote]")
    await click("#plan button")
    await page.locator("#send:enabled").waitFor()
    assert.equal((await crm()).filter((e) => e.step === "generate_lead").length, 0)
    await click("#send")
    await page.locator("#result").waitFor()
    if (process.env.EDI_LIVE && mode !== "denied" && !blocked)
      await page
        .waitForResponse(
          (r) =>
            r.url().includes("google-analytics.com/g/collect") &&
            (r.request().postData() || r.url()).includes("crm_received"),
          { timeout: 4800 },
        )
        .catch(() => {})
    await sn("receipt")
    const events = await crm()
    console.log(mode, events.map((e) => e.step).join(" → "), hits)
    const get = (k) => events.find((e) => e.step === k)?.detail
    assert(get("generate_lead")?.id)
    if (mode === "lost") assert(!get("crm_received"))
    else assert.equal(get("generate_lead").id, get("crm_received").id)
    if (mode === "crm") {
      assert(get("generate_lead").click)
      assert(!get("crm_received").click)
    }
    if (mode === "denied") {
      assert.equal(hits.length, 0)
      assert(!get("visit").click)
      assert(!get("generate_lead").source)
    }
    if (mode === "duplicate") assert(get("duplicate"))
    if (mode === "redirect") assert(get("visit").click && !get("generate_lead").click)
    if (mode === "id") assert(!get("visit").source && get("crm_received").click)
    if (mode === "utm") assert(get("visit").source && !get("crm_received").click)
    if (mode === "conflict") assert.equal(get("visit").source, "facebook")
    if (blocked) {
      assert.equal(hits.length, 0)
      assert.equal(get("tag").script, "Unavailable")
    } else if (process.env.EDI_LIVE && mode !== "denied") {
      assert(names.includes("quote_start") && names.includes("estimate_view"))
      assert.equal(names.filter((n) => n === "generate_lead").length, mode === "duplicate" ? 2 : 1)
      assert.equal(names.includes("crm_received"), mode !== "lost")
      assert(hits.length && hits.every(([n]) => n === 204))
    }
    await click("#result")
    await page.locator(".trace").waitFor()
    if (blocked) await page.locator(".trace").getByText("GTM unavailable in this browser").waitFor()
    if (mode === "full" || mode === "crm") {
      await click(".share")
      const url = await page.evaluate(() => window.copiedUrl)
      assert.equal(url, home + "?source=google&case=" + mode)
      const guest = await browser.newPage()
      try {
        await guest.goto(url)
        await guest.locator(".launcher .primary:enabled").waitFor()
        assert.equal(await guest.locator(".controls select").last().inputValue(), mode)
        assert.equal(await guest.locator(".consent input").isChecked(), false)
        assert.deepEqual(
          await guest.evaluate(async () => (await (await fetch("/api/easy-does-it")).json()).events),
          [],
        )
        console.log("New visitor, private history, consent off", url)
      } finally {
        await guest.close()
      }
    }
    await sn("trace")
    if (blocked) return
    const verifyAnswer = async (q, expected) => {
      const count = await page.locator(".exchange").count()
      await page.locator(".compose input").fill(q)
      await page.locator(".compose input").press("Enter")
      const entry = page.locator(".exchange").nth(count)
      await entry.waitFor({ timeout: 41000 })
      const reply = await entry.locator("p").first().innerText()
      assert.match(reply, expected)
      assert.doesNotMatch(reply, /will not have|mapping was repaired|permanently fixed/i)
      console.log("Evidence check", mode, reply.slice(0, 320))
    }
    if (mode === "duplicate")
      await verifyAnswer(
        "How many leads did we actually get on this visit?",
        /Two browser generate_lead events, one submitted request.*one CRM receipt/,
      )
    if (["full", "crm", "lost"].includes(mode)) {
      await click(".hints button")
      await page.waitForSelector(".exchange", { timeout: 41000 })
      console.log(mode, (await page.locator(".exchange").innerText()).slice(0, 420))
      await click(".cites button")
      await sn("answer")
      if (mode !== "full") {
        await click(".trace .primary")
        await page.locator(".trace .primary").waitFor({ state: "hidden" })
        assert((await crm()).some((e) => e.step === (mode === "crm" ? "repair" : "crm_received")))
      }
      if (mode === "crm") {
        await verifyAnswer(
          "Will the next lead have the same issue? Did we change the integration?",
          /Only this CRM record was corrected.*no integration change.*cannot establish/,
        )
        assert.match(await page.locator(".compareid").innerText(), /1 receipt/)
      }
      if (mode === "lost")
        await verifyAnswer(
          "What changed after the fix?",
          /original request produced one CRM receipt.*no integration change/,
        )
      await click(".trace .secondary")
      await page.getByText("Mark as booked").click()
      await page.locator(".trace .secondary").waitFor({ state: "hidden" })
      await click(".links button")
      await sn("crm")
      assert.equal((await crm()).filter((e) => e.step === "booked").length, 1)
      await page.getByRole("button", { name: "Sources", exact: true }).click()
      await sn("sources")
      console.log((await page.locator(".sources section").first().innerText()).slice(0, 755))
    }
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(-520))
    throw e
  } finally {
    await page.close()
  }
}
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  })
  try {
    for (const m of process.argv.slice(2)) await check(browser, m, ["lost", "denied"].includes(m))
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e.message.slice(0, 510))
  process.exitCode = 1
})
