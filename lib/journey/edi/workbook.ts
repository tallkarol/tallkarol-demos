import {
  type Cell,
  type Query,
  boundaries,
  change,
  display,
  keys,
  metrics,
  parseQuery,
  releases,
  run,
  scopeText,
} from "./cube"
import { describe, columns } from "./history"
export type Operation = { a: string | number; op: "+" | "-" | "*" | "/" | "share"; b: string | number }
export type Book = { reads: Query[]; math: Operation[]; log: boolean }
export type Analysis = {
  book: Book
  answer: string
  engine: string
  rounds: number
  citations?: string[]
  verification?: { status: "agreed" | "withheld" | "offline"; reviewers: string[]; references: string[][] }
  live?: string[]
  status: "answered" | "limited" | "unavailable"
}
export const blank = (): Book => ({ reads: [], math: [], log: false })
export const letter = (i: number) => "ABCDEF"[i]
export function parseBook(x: unknown): Book {
  keys(x, ["reads", "math", "log"])
  if (
    !Array.isArray(x.reads) ||
    x.reads.length > 6 ||
    !Array.isArray(x.math) ||
    x.math.length > 6 ||
    typeof x.log !== "boolean"
  )
    throw Error("Read or calculation limit reached.")
  const reads = x.reads.map(parseQuery)
  const math = x.math.map((item) => {
    keys(item, ["a", "op", "b"])
    const valid = (v: unknown) =>
      typeof v === "number"
        ? Number.isFinite(v) && Math.abs(v) < 1e9
        : typeof v === "string" && /^(?:[A-F][1-9]\d?\.[a-zA-Z_]{1,28}|M[1-6])$/.test(v)
    if (
      !valid(item.a) ||
      !valid(item.b) ||
      typeof item.op !== "string" ||
      !["+", "-", "*", "/", "share"].includes(item.op)
    )
      throw Error("Invalid arithmetic. Use cell references or scenario amounts.")
    return item as Operation
  })
  return { reads, math, log: x.log }
}
export function makeSheet(book: Book) {
  const values: Record<string, string> = {},
    raw = new Map<string, number>()
  const groups = book.reads.map((q) => run(q))
  function facts(cell: Cell, id: string, cells: Cell[]) {
    const put = (name: string, text: string, v?: unknown) => {
      const ref = id + "." + name
      values[ref] = text
      if (typeof v === "number" && isFinite(v)) raw.set(ref, v)
    }
    put("group", cell.label)
    if (cell.rows.length === 1 && cell.now.details) {
      describe(cell.rows[0]).forEach((value, i) => {
        const key = columns[i].toLowerCase().replace(/[^a-z]+/g, "_")
        put("record_" + key, String(value === "" ? "Not recorded" : value), value)
      })
    }
    for (const [k, v] of Object.entries(cell.now)) {
      put(k, display(k, v), v)
      const metric = k as keyof Cell["now"]
      const p = cell.prior?.[metric]
      // Only additive measures can be combined across disjoint groups.
      if (cells.length > 1 && typeof v === "number" && !/Rate$|^cost|^avg|^median/.test(k)) {
        for (const previous of [false, true]) {
          const part = previous ? p : v
          if (typeof part !== "number") continue
          const total = cells.reduce((sum, c) => sum + Number((previous ? c.prior : c.now)?.[metric]), 0)
          if (total > 0)
            put(
              (previous ? "prior_share_" : "share_") + k,
              display("Rate", part / total) + " (" + display(k, part) + " of " + display(k, total) + ")",
              part / total,
            )
        }
      }
      if (p === undefined) continue
      put("prior_" + k, display(k, p), p)
      if (typeof v === "number" && typeof p === "number") {
        put("delta_" + k, change(k, v, p), v - p)
      }
    }
    if (cell.rows.length) put("example", cell.rows[0].id)
  }
  const blocks = groups.map((cells, i) => {
    const q = book.reads[i]
    const caption = scopeText(q)
    values[letter(i) + ".scope"] = caption
    const days = boundaries(q).length
    values[letter(i) + ".days"] = String(days)
    if (days % 7 === 0) values[letter(i) + ".weeks"] = String(days / 7)
    cells.forEach((g, j) => facts(g, letter(i) + (j + 1), cells))
    // Keep the full filtered population addressable beside the breakdown.
    // Recompute rates, medians and unit costs from the original rows.
    const total = q.by.length && cells.length > 1 ? run({ ...q, by: [] })[0] : undefined
    if (total) facts(total, letter(i), [total])
    // Rank unrounded numbers, not formatted strings. Keep all ties and skip
    // undefined rates. Negative movement and low current value are distinct.
    const extremes: string[] = []
    if (cells.length > 1) {
      for (const metric of q.metrics) {
        for (const prefix of q.compare ? ["", "delta_"] : [""]) {
          const field = prefix + metric
          const rows = cells
            .map((cell, j) => {
              const ref = letter(i) + (j + 1) + "." + field
              return { cell, value: raw.get(ref), text: values[ref] }
            })
            .filter((row) => row.value !== undefined)
          if (rows.length < 2) continue
          rows.sort((a, b) => a.value! - b.value!)
          const low = rows[0],
            high = rows.at(-1)!
          const tied = low.value === high.value
          const show = (target: typeof low) => {
            const names = rows.filter((r) => r.value === target.value).map((r) => r.cell.label)
            return (tied ? "All measured groups" : names.join(", ")) + " (" + target.text + ")"
          }
          const line =
            (prefix ? "Change in " : "") +
            metrics[metric] +
            " · " +
            (tied ? "Equal across groups · " + show(low) : "Highest " + show(high) + " · Lowest " + show(low))
          extremes.push(line)
          values[letter(i) + ".range_" + field] = line
        }
      }
    }
    if (book.log)
      releases(q).forEach((r, j) => {
        values[letter(i) + ".log" + (j + 1)] = r
      })
    return { caption, cells, total, extremes }
  })
  const operand = (v: string | number) => {
    if (typeof v === "number") return v
    const x = raw.get(v)
    if (x === undefined)
      throw Error("Arithmetic needs a known numeric reference. Check the returned cell names.")
    return x
  }
  const formulas = book.math.map(({ a, b, op }, i) => {
    const x = operand(a),
      y = operand(b)
    if (!y && (op === "/" || op === "share")) throw Error("Cannot divide by zero.")
    const value = op === "+" ? x + y : op === "-" ? x - y : op === "*" ? x * y : x / y
    if (!Number.isFinite(value) || Math.abs(value) > 1e12) throw Error("Arithmetic out of range.")
    const ref = "M" + (i + 1)
    values[ref] = display(op === "share" ? "Rate" : "", value)
    raw.set(ref, value)
    const term = (v: number | string) => (typeof v === "number" ? v : values[v])
    return ref + " · " + term(a) + " " + (op === "share" ? "÷" : op) + " " + term(b) + " = " + values[ref]
  })
  return { values, blocks, formulas }
}
// Sharing uses a data-only recipe. Free text, private chat, live sources and hypothetical values never enter a URL.
export function shareRecipe(book: Book) {
  if (!book.reads.length) return ""
  const normalized = parseBook({
    ...book,
    math: book.math.some((m) => typeof m.a === "number" || typeof m.b === "number") ? [] : book.math,
  })
  const s = JSON.stringify(normalized)
  return s.length <= 3600 ? s : ""
}
export function sharedBook(s: string) {
  try {
    if (!s || s.length > 3600) return
    const book = parseBook(JSON.parse(s))
    if (!book.reads.length || book.math.some((m) => typeof m.a === "number" || typeof m.b === "number"))
      return
    makeSheet(book)
    return book
  } catch {
    return
  }
}
