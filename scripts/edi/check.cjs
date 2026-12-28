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
    if (process.env.EDI_LIVE) {
      async function ask(q, regex) {
        await p.locator(".analyst input").fill(q)
        const response = p.waitForResponse(
          (r) => r.request().method() === "POST" && r.url().endsWith("/api/easy-does-it"),
          { timeout: 55000 },
        )
        await p.locator(".analyst input").press("Enter")
        const r = await response
        assert.ok(r.ok(), r.status() + " chat")
        const a = await r.json()
        await p.locator(".turn").last().getByText(q, { exact: true }).waitFor()
        const t = await p.locator(".turn").last().innerText()
        console.log(t.slice(0, 350))
        assert.equal(a.status, "answered")
        assert.match(a.answer, regex)
        assert.ok(a.book.reads.length > 0)
        await p.locator(".turn").last().locator(".refs button").first().click()
        await p.locator(".workpaper").waitFor()
      }
      await ask(
        "Across every market, give me the count of distinct qualified requests in the selected week.",
        /\b64\b/,
      )
      await ask("Restrict that count to Charlotte only.", /\b40\b/)
      const work = await p.locator(".workpaper article").allInnerTexts()
      assert.match(work.join(" "), /Charlotte/)
      assert.match(work.join(" "), /\b40\b/)
      await click(".workpaper .verification summary")
      assert.match(await text(".workpaper .verification"), /What the review checked/)
      await click(".workpaper article details summary")
      await shot("proof")
      await click(".share")
      const url = await p.evaluate(() => window.shared)
      assert.ok(
        url.includes("analysis=") &&
          !url.includes("Restrict") &&
          !url.includes("context") &&
          !url.includes("run="),
      )
      const other = await b.newPage({ viewport: { width: 375, height: 852 } })
      await other.goto(url)
      await other.locator(".workpaper").waitFor()
      assert.deepEqual(await other.locator(".workpaper article").allInnerTexts(), work)
      assert.equal(await other.locator(".workpaper .verification").count(), 0)
      assert.match(await other.locator(".turn").innerText(), /Shared analysis/)
      assert.ok(!(await other.locator(".turn").innerText()).includes("Restrict"))
      assert(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      await other.close()
    }
    const legacy = await b.newPage()
    await legacy.goto(
      home + "?week=16&weeks=1&market=0&campaign=0&view=4&filter=1&id=DEMO-2-002&finding=events",
    )
    await legacy.locator(".recorddetail").waitFor()
    assert.match(await legacy.locator(".recorddetail").innerText(), /express_complete/)
    assert.match(await legacy.locator(".turn").innerText(), /Shared finding/)
    await legacy.close()
    await choose("Period", 4)
    assert.match(await text(".funnelgrid"), /24,000/)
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
    console.log(
      "Passed investigation layout, filters, legacy share and live entry.",
      process.env.EDI_LIVE ? "Live chat, follow-up and private share passed." : "Live AI skipped locally.",
    )
  } finally {
    await b.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
