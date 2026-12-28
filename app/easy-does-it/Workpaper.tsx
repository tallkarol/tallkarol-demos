"use client"
import { useState } from "react"
import { ChevronRight, Download } from "lucide-react"
import { type Analysis, makeSheet, letter } from "@/lib/journey/edi/workbook"
import { metrics, display, change, releases } from "@/lib/journey/edi/cube"
import { columns, describe, period, scopes, sources } from "@/lib/journey/edi/history"

function save(filename: string, rows: (number | string)[][]) {
  const csv = rows
    .map((row) => row.map((field) => '"' + String(field).replaceAll('"', '""') + '"').join(","))
    .join("\r\n")
  const a = document.createElement("a")
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
  a.download = filename + ".csv"
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function Workpaper({ analysis }: { analysis: Analysis }) {
  const { book } = analysis
  const sheet = makeSheet(book)
  const review = analysis.verification
  const readings = Object.fromEntries(
    (analysis.live ?? []).map((line) => {
      const split = line.indexOf(" · ")
      return [line.slice(0, split), line.slice(split + 3)]
    }),
  )
  const [selected, select] = useState("A1")
  const [prior, showPrior] = useState(false)
  return (
    <section className="workpaper">
      <div className="rowtools">
        <h3>Investigation evidence</h3>
        <span>Case records · Read only</span>
      </div>
      {review && (
        <details className="raw verification">
          <summary>
            {review.status === "agreed" ? "What the review checked" : "Why the conclusion was withheld"}
          </summary>
          {review.status !== "agreed" ? (
            <p>
              {review.status === "offline"
                ? "A required check did not finish."
                : "The reviewers could not support a common answer."}{" "}
              The rows below are available for inspection.
            </p>
          ) : (
            <>
              <p>
                The server recalculated the figures.{" "}
                {review.reviewers.length === 2
                  ? "Both models reviewed the same conclusion independently."
                  : "A separate Gemini pass compared the draft with the evidence."}{" "}
                Confirm the filters and definitions before acting.
              </p>
              {review.references.map((refs, i) => (
                <div key={i}>
                  <strong>{review.reviewers[i]}</strong>
                  <ul>
                    {refs.map((ref, k) => (
                      <li key={k}>
                        {ref === "coverage"
                          ? "Data coverage and missing records"
                          : ref + " · " + (sheet.values[ref] ?? readings[ref] ?? "Scenario input")}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          )}
        </details>
      )}
      {sheet.formulas.length > 0 && (
        <div className="arithmetic">
          {sheet.formulas.map((f) => (
            <p key={f}>{f}</p>
          ))}
        </div>
      )}
      {sheet.blocks.map(({ caption, cells: groups, total, extremes }, index) => {
        const cells = total ? [...groups, total] : groups
        const cellId = (i: number) => letter(index) + (cells[i] === total ? "" : i + 1)
        const q = book.reads[index]
        const chosen = cells.findIndex((_, i) => cellId(i) === selected)
        const cell = cells[chosen]
        const before = prior && q.compare
        const rows = cell && (before ? cell.before : cell.rows)
        const ads = cell && (before ? cell.priorAds : cell.ads)
        return (
          <article key={index}>
            <h4>
              <b>{letter(index)}</b> {caption}
            </h4>
            {!!extremes.length && (
              <details className="raw">
                <summary>Compare highs and lows</summary>
                {extremes.map((line) => (
                  <p key={line} className="logentry">
                    {line}
                  </p>
                ))}
              </details>
            )}
            {cells.length ? (
              <div className="tbl">
                <table>
                  <thead>
                    <tr>
                      <th>Group</th>
                      {q.metrics.map((key) => (
                        <th key={key}>{metrics[key]}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cells.map((c, i) => {
                      const ref = cellId(i)
                      return (
                        <tr key={ref} className={selected === ref ? "chosen" : ""}>
                          <td>
                            <button
                              className="itext"
                              aria-pressed={selected === ref}
                              onClick={() => {
                                select(ref)
                                showPrior(false)
                              }}
                            >
                              {ref} · {c.label}
                              <ChevronRight size={14} />
                            </button>
                          </td>
                          {q.metrics.map((k) => {
                            const a = c.now[k] ?? null,
                              b = c.prior?.[k] ?? null
                            const share = sheet.values[ref + ".share_" + k],
                              earlier = sheet.values[ref + ".prior_share_" + k]
                            return (
                              <td key={k} className={k === "ids" || k === "details" ? "longtext" : ""}>
                                {q.compare && <span>{display(k, b)} → </span>}
                                <strong>{display(k, a)}</strong>
                                {q.compare && typeof a === "number" && typeof b === "number" && (
                                  <small>{change(k, a, b)}</small>
                                )}
                                {(share || earlier) && (
                                  <small>
                                    Share of total · {q.compare && (earlier || "—") + " → "}
                                    {share || "—"}
                                  </small>
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No records matched these filters.</p>
            )}
            {book.log &&
              releases(q).map((line) => (
                <p className="logentry" key={line}>
                  {line}
                </p>
              ))}
            {cell && (
              <div className="rowtools support">
                <strong>
                  {selected} · {cell.label}
                </strong>
                {q.compare && (
                  <select
                    value={before ? "prior" : "current"}
                    aria-label="Inspect source period"
                    onChange={(e) => showPrior(e.target.value === "prior")}
                  >
                    <option value="current">Current period</option>
                    <option value="prior">Previous period</option>
                  </select>
                )}
                <button
                  className="itext"
                  disabled={!rows.length}
                  onClick={() => save("requests-" + selected, [columns, ...rows.map(describe)])}
                >
                  <Download size={15} />
                  {rows.length} requests
                </button>
                {!!ads.length && (
                  <button
                    className="itext"
                    onClick={() =>
                      save("media-" + selected, [
                        ["Week", "Market", "Campaign", "Spend (USD)", "Paid visits"],
                        ...ads.map((r) => [period(r.week), scopes[r.m], sources[r.c], r.dollars, r.visits]),
                      ])
                    }
                  >
                    <Download size={15} />
                    {ads.length} media rows
                  </button>
                )}
              </div>
            )}
            {cell && !!rows.length && (
              <details className="raw">
                <summary>Inspect matching requests</summary>
                <div className="tbl">
                  <table>
                    <thead>
                      <tr>
                        {columns.map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.id}>
                          {describe(r).map((v, j) => (
                            <td key={j}>{v || "—"}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </article>
        )
      })}
      {!!analysis.live?.length && (
        <article>
          <h4>Google reports · Separate from case history</h4>
          {analysis.live.map((line) => (
            <p className="logentry" key={line}>
              {line}
            </p>
          ))}
        </article>
      )}
      <p className="explain">
        Arrows compare the prior period with the current one. Select a group for the exact rows. Spend is
        recorded weekly by market and campaign. Bookings use seven days of follow-up. Shared views recalculate
        the historical tables and omit prompts, assumptions and live reports.
      </p>
    </section>
  )
}
