// Playwright smoke & buyer checks for the public read-only investigation.
const assert = require("node:assert/strict")
const { chromium } = require("playwright")
const origin = process.env.EDI_LIVE ? "https://demos.tallkarol.com" : "http://127.0.0.1:3281"
const home = origin + "/easy-does-it"
;(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  })
  try {
    const errors = []
    const p = await b.newPage({ viewport: { width: 1440, height: 940 } })
    p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)))
    p.on("console", (e) => {
      if (e.type() === "error") console.log("browser", e.text().slice(0, 90))
    })
    p.setDefaultTimeout(15500)
    await p.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (s) => (window.shared = s) },
      }),
    )
    await p.goto(home, { waitUntil: "domcontentloaded", timeout: 60000 })
    await p.locator(".analyst").waitFor()
    await p.waitForFunction(() => document.fonts.status === "loaded")
    await p.waitForResponse((r) => r.url().endsWith("/api/easy-does-it"), { timeout: 2200 }).catch(() => {})
    const shot = async (name) => {
      await p.screenshot({ path: "/private/tmp/invest-" + name + ".png", fullPage: true })
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        name + " overflow",
      )
    }
    const click = (s) => p.locator(s).first().click()
    const resize = async (width, height = 900) => p.setViewportSize({ width, height })
    const choose = (x, y) => p.getByLabel(x, { exact: true }).selectOption(String(y))
    const text = async (s) => p.locator(s).first().innerText()
    await shot("desktop")
    console.log(await text(".intro h1"))
    assert.match(await text("h1"), /Conversions rose 20%.\s*Bookings fell 20%/)
    assert.match(await text(".cost"), /\$93.75/)
    await click(".actions button")
    await p.locator(".paper[open]").waitFor()
    await p.pdf({ path: "/private/tmp/edi-acquisition.pdf", preferCSSPageSize: true, printBackground: true })
    await p.keyboard.press("Escape")
    for (const w of [390, 320, 768, 930, 1130]) {
      await resize(w)
      await shot("screen" + w)
    }
    if (process.argv.includes("--preview")) return
    await resize(1440)
    async function ask(q, regex) {
      await p.locator(".analyst input").fill(q)
      const response = p.waitForResponse(
        (r) => r.request().method() === "POST" && r.url().endsWith("/api/easy-does-it"),
      )
      await p.locator(".analyst input").press("Enter")
      const r = await response
      assert.ok(r.ok(), r.status() + " chat")
      const a = await r.json()
      await p.locator(".turn").last().getByText(q, { exact: true }).waitFor()
      const t = await p.locator(".turn").last().innerText()
      console.log(q, a, t.slice(0, 280))
      assert.match(t, regex)
    }
    await ask(
      "Why did reported conversions rise 20% while bookings fell 20%?",
      /20 extra events.*80 → 64.*40 → 32/,
    )
    await ask("Which campaign should I cut? What did each qualified lead actually cost?", /Meta.*\$[0-9]/)
    await ask("What did a qualified lead actually cost?", /\$93.75/)
    await ask("Which market lost the most bookings?", /Raleigh 12 → 5/)
    await ask("What about Raleigh?", /24 → 10.*4 → 23/)
    assert.equal(await p.getByLabel("Market", { exact: true }).inputValue(), "2")
    await choose("Market", 0)
    await ask(
      "Can you tell me what changed in GTM on the day the problem started, and show your source?",
      /GTM v18/,
    )
    await ask("Did late routing cause the drop?", /9 of 28/)
    await ask("What was our revenue?", /unknown/)
    await ask("Are we double counting leads?", /20 extra events/)
    await p.locator(".turn").last().locator(".refs button").first().click()
    await click(".tbl tbody button")
    assert.match(await text(".recorddetail"), /express_complete/)
    await shot("proof")
    await click(".share")
    const url = await p.evaluate(() => window.shared)
    console.log("Share", url)
    assert.ok(
      url.includes("finding=events") &&
        url.includes("id=DEMO-2") &&
        !url.includes("Are") &&
        !url.includes("run="),
    )
    const other = await b.newPage()
    await other.goto(url)
    await other.locator(".recorddetail").waitFor()
    assert.match(await other.locator(".turn").innerText(), /Shared finding/)
    assert.ok(!(await other.locator(".turn").innerText()).includes("Are we"))
    await other.close()
    await choose("Period", 4)
    assert.match(await text(".funnelgrid"), /24,000/)
    await ask("Why did we spend more last month and book fewer jobs?", /\+\$4,000.*152 → 140/)
    await choose("Period", 1)
    await choose("Market", 3)
    await choose("Campaign", 2)
    await resize(360)
    for (const i of [1, 2, 3, 4, 5, 6, 0]) {
      await p.locator(".tabs button").nth(i).click()
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        "mobile panel " + i,
      )
    }
    await p.getByRole("button", { name: "Live test", exact: true }).click()
    await p.locator(".launcher").waitFor()
    await p.getByRole("button", { name: "Investigation", exact: true }).click()
    await p.locator(".intro").waitFor()
    assert.deepEqual(errors, [])
    console.log("Passed investigation, desktop/mobile, filters, questions, private share and live entry.")
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
