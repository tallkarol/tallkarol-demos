// Private Daedalus adapter. No credentials, project context or tools are passed in.
const { spawn } = require("node:child_process")
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path")
const empty = fs.mkdtempSync(path.join(os.tmpdir(), "edi-review-"))
process.on("exit", () => {
  try {
    fs.rmdirSync(empty)
  } catch {
    /* Leave non-empty directories alone. */
  }
})
const flags = [
  "shell_tool",
  "unified_exec",
  "apps",
  "hooks",
  "plugins",
  "multi_agent",
  "computer_use",
  "browser_use",
  "image_generation",
  "view_image",
  "skill_search",
  "shell_snapshot",
]
const env = Object.fromEntries(
  ["PATH", "HOME", "TMPDIR", "LANG", "USER", "LOGNAME"]
    .filter((k) => process.env[k])
    .map((k) => [k, process.env[k]]),
)
const fable = "claude-fable-5-1",
  astra = "gpt-6.3-astra"
function command(model, prompt, signal) {
  if (model !== astra && model !== fable) throw Error("Unknown model")
  if (signal?.aborted || prompt.length > 100000) throw Error("Invalid request")
  const isClaude = model === fable
  const bundled = "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"
  const exe = isClaude
    ? path.join(os.homedir(), ".local/bin/claude")
    : fs.existsSync(bundled)
      ? bundled
      : "codex"
  const args = isClaude
    ? [
        "--print",
        "--model",
        model,
        "--effort",
        "medium",
        "--output-format",
        "json",
        "--no-session-persistence",
        "--restricted",
        "--tools",
        "",
        "--strict-mcp-config",
        "--disable-slash-commands",
        "--no-chrome",
        "--system-prompt",
        "Return only valid JSON. Read-only data verification. No external actions.",
      ]
    : [
        "exec",
        "--ignore-user-config",
        "--ignore-rules",
        "--ephemeral",
        "--skip-git-repo-check",
        "--sandbox",
        "read-only",
        "--model",
        model,
        "-c",
        'model_reasoning_effort="medium"',
        "-c",
        'forced_login_method="chatgpt"',
        "-c",
        'web_search="disabled"',
        ...flags.flatMap((k) => ["-c", "features." + k + "=false"]),
        "--json",
        "-",
      ]
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, {
      cwd: empty,
      env,
      signal,
      timeout: 140000,
      stdio: ["pipe", "pipe", "pipe"],
    })
    let data = "",
      err = ""
    child.stdout.on("data", (chunk) => {
      data += chunk
      if (data.length > 1500000) child.kill()
    })
    child.stderr.on("data", (chunk) => {
      err = (err + chunk).slice(-2000)
    })
    child.on("error", reject)
    child.stdin.on("error", () => {})
    child.on("close", (code) => {
      try {
        if (code !== 0)
          throw Error(
            "model exit " +
              code +
              (/usage limit|reached your|resets|rate limit/i.test(err + data) ? " (limit)" : ""),
          )
        if (isClaude) {
          const response = JSON.parse(data)
          if (
            response.is_error ||
            !Object.hasOwn(response.modelUsage || {}, model) ||
            Object.keys(response.modelUsage).some((k) => k !== model)
          )
            throw Error("Unexpected Claude model or failure")
          resolve(response.result)
        } else {
          const events = data
            .trim()
            .split("\n")
            .map((line) => JSON.parse(line))
          const final = events
            .filter(
              (e) =>
                e.type === "item.completed" &&
                e.item.type === "agent_message" &&
                e.item.phase === "final_answer",
            )
            .at(-1)
          if (!final || !events.some((e) => e.type === "turn.completed")) throw Error("Missing Codex result")
          resolve(final.item.text)
        }
      } catch (e) {
        reject(Error(model + ": " + (e instanceof SyntaxError ? "malformed transport" : e.message)))
      }
    })
    child.stdin.end(prompt)
  })
}

module.exports = { command, astra, fable }
