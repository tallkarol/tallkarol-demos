"use client"
import { useEffect, useRef, useState } from "react"

const local = "http://127.0.0.1:47831/"
const store = "edi.presenter.1"
const code = /^[0-9a-f]{64}$/
type Mode = "initial" | "checking" | "public" | "paired" | "offline"

async function post(path: string, key: string, body: object, signal: AbortSignal) {
  const response = await fetch(local + path, {
    method: "POST",
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json", "X-EDI-Presenter": key },
    signal,
    body: JSON.stringify(body),
  })
  if (!response.ok) throw Error(String(response.status))
  return response
}

export function usePresenter() {
  const [mode, set] = useState<Mode>("initial")
  const [stage, show] = useState("")
  const started = useRef(false)
  const key = useRef("")
  const ticket = useRef("")
  const busy = useRef(false)
  async function connect() {
    if (!key.current && !ticket.current) {
      set("public")
      return
    }
    set("checking")
    try {
      if (ticket.current) {
        const paired = await (await post("pair", ticket.current, {}, AbortSignal.timeout(90000))).json()
        if (!code.test(paired.key)) throw Error()
        ticket.current = ""
        key.current = paired.key
        localStorage.setItem(store, key.current)
      }
      const ok = await (await post("status", key.current, {}, AbortSignal.timeout(4500))).json()
      if (!ok.online) throw Error()
      set("paired")
    } catch {
      set("offline")
    }
  }
  useEffect(() => {
    if (started.current) return
    started.current = true
    ticket.current = location.hash.match(/^#edi-pair=([a-f0-9]{64})$/)?.[1] || ""
    if (ticket.current) window.history.replaceState(null, "", location.pathname + location.search)
    try {
      key.current = localStorage.getItem(store) || ""
    } catch {
      /* Guests can block browser storage. */
    }
    void connect()
  }, [])
  async function disconnect() {
    if (busy.current) return
    set("checking")
    if (key.current) await post("disconnect", key.current, {}, AbortSignal.timeout(2000)).catch(() => {})
    key.current = ticket.current = ""
    try {
      localStorage.removeItem(store)
    } catch {}
    location.reload()
  }
  async function ask(input: object, signal: AbortSignal) {
    if (mode !== "paired" || !key.current || busy.current) throw Error("Presenter unavailable")
    busy.current = true
    show("Astra and Fable are reading the records…")
    try {
      const res = await post(
        "ask",
        key.current,
        input,
        AbortSignal.any([signal, AbortSignal.timeout(185000)]),
      )
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
      let text = ""
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        text += chunk.value
        const lines = text.split("\n")
        text = lines.pop()!
        for (const line of lines) {
          const event = JSON.parse(line)
          if (event.result) return event.result
          if (event.error) throw Error("model")
          if (event.stage === "review") show("Astra and Fable are checking the evidence…")
        }
      }
      throw Error()
    } catch (e) {
      if (signal.aborted) throw e
      const msg = e instanceof Error ? e.message : ""
      if (msg === "409") throw Error("Daedalus is still working on another question. Try again shortly.")
      if (msg === "429") throw Error("The presenter has reached its hourly limit. Try again later.")
      if (msg === "400" || msg === "413")
        throw Error("The request could not be read. Start over and try a shorter question.")
      if (msg === "model") throw Error("Both checks could not finish. Check the Mac sign-ins and retry.")
      set("offline")
      throw Error("The Mac connection stopped. Reconnect and retry your question.")
    } finally {
      busy.current = false
      show("")
    }
  }
  return { mode, stage, ask, connect, disconnect, ready: mode === "public" || mode === "paired" }
}
export type Presenter = ReturnType<typeof usePresenter>
