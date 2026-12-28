# You paid for the lead. What actually happened?

**WhereDidMyLeadsGo · Easy Does It Moving Co.**

[Start the investigation](https://demos.tallkarol.com/easy-does-it) · [See the double count](https://demos.tallkarol.com/easy-does-it?week=16&weeks=1&market=0&campaign=0&view=4&filter=1&id=DEMO-2-002&finding=events) · [Run a live quote](https://demos.tallkarol.com/easy-does-it?source=google&case=crm)

## The first 90 seconds

**Which number would you take to Monday’s meeting?** The conversion report shows a 20% gain. Bookings fell 20%. The advertised $50 cost per conversion never moved.

1. Open **Repeat events**. Select DEMO-2-002. Two triggers counted one Express request. Open **Changes** to see how the second trigger came in with v18. Count distinct request IDs and both weeks have 100 inquiries and 100 CRM receipts.
2. Ask **Which market lost the most bookings?** Raleigh accounts for seven of eight fewer bookings. Follow with **What about Raleigh?** The same 35 inquiries yielded 24 qualified leads before and 10 after. Out-of-area requests went from 4 to 23. Review ZIP coverage before changing the budget. The targeting change merits investigation. It cannot by itself prove causation.
3. Return to all markets. Ask **Did slow routing cost us bookings?** On-time and late groups booked at 31.9% and 32.1%. The CRM shows time to assignment. First contact is unknown.
4. Open **Funnel**. Spend rose 20%, cost per unique lead rose 20% and cost per qualified lead rose 50%. Both groups booked half their qualified leads. The team can correct the count immediately. Investigate territory fit before cutting spend.
5. Ask **Why did we spend more last month and book fewer jobs?** The demo uses equal 28-day periods. Spend rose from $20,000 to $24,000 while bookings went from 152 to 140. **Report** opens a printable brief. **Share view** includes the selected window, market, campaign, evidence tab, record and the case queries when Analysis is selected. Recipients recalculate the tables. Questions, AI prose, scenarios, live readings and session history stay out of the link. The report follows the dashboard filters. A question can have a narrower scope, shown under Inspect calculations.

**Checks** shows exceptions and the next verification for each owner. **Requests** and **Spend** export the selected comparison as CSV. Use the date controls or select a week on the chart to examine another close. The first week is the comparison baseline.

## Keep the evidence separate

The read-only case contains 1,551 fictional requests and 144 media rows over 16 weeks, Aug 31–Dec 20, 2026. All requests have seven days of follow-up through Dec 27. The original 200-row sample supplies counts, routing and booking dates for the last two weeks. The earlier history, media, markets, eligibility, attribution and change log are synthetic. Run `node scripts/edi/generate.mjs` to rebuild from the fixed seed. No historical event is sent to Google. A qualification needs a valid contact, eligible origin and supported move. Spend and visits are grouped by market, campaign and week. A reservation carries no proof of payment.

The public link is a fictional example. There is no enterprise sign-in or scheduled monitoring. Use it to propose a read-only comparison for one market, one source and two reporting closes. Measure time spent preparing the report, verified discrepancies and unresolved IDs. Agree on qualification rules, data access and retention before using any customer records.

## Optional live proof

**Start with a decision.** “Your agency says the ad worked. Your CRM says this lead has no click ID. Would you cut the campaign?”

1. Open **Run a live quote**. Leave Google Search and **CRM drops the click ID** selected. For an opt-in Google test, check **Allow Google Analytics for this test visit**. Click **Launch test visit**.
2. On the mover's site, choose **Get a free quote** and **See my estimate**. Pause here. The visitor saw a price. The business still has zero new leads.
3. Choose **Send test lead to CRM**, then **Investigate this lead**. Ask **Did the click ID survive?** Open the numbered **Quote form** and **Demo CRM** sources. One lead ID links both records. The submitted quote has a click ID. The original CRM receipt lacks it.
4. Choose **Restore ID on this record**, then ask **What changed on this record?** Open the new CRM citation. The comparison now says **Match**. The first answer still shows the original evidence. No second lead was created. Ask whether the next lead will be fixed. Repeat the test to see why a single corrected field proves nothing about prevention.
5. In **Demo CRM**, show the single request. Optionally select it and mark it qualified, then booked. Ask “How many submissions, qualified leads and bookings came from Google in my tests?”

**Close with the question.** “If we ran this check on one of your campaigns, which numbers would you want us to reconcile first?”

## Give them the controls

**Share demo** copies a fresh example for the selected scenario. Recipients need no account. The share link leaves out your run ID, questions, consent and CRM history. Use the share button instead of copying a private investigation address. On the same browser, previous runs remain visible in Demo CRM.

| Start a test | Ask Daedalus | What to check |
| --- | --- | --- |
| [Facebook delivery failure](https://demos.tallkarol.com/easy-does-it?source=facebook&case=lost) | Where did my lead go? | The form succeeded. The CRM has no receipt. Retry delivery and compare the ID. |
| [Two events, one request](https://demos.tallkarol.com/easy-does-it?source=google&case=duplicate) | How many leads did we actually get on this visit? | Look for two browser events, one submission and one receipt. |
| [Bing control](https://demos.tallkarol.com/easy-does-it?source=bing&case=full) | Did the click ID survive? | Find the same ID at arrival, submission and receipt. |
| [Redirect loss](https://demos.tallkarol.com/easy-does-it?source=google&case=redirect) | At which step did the ID disappear? | Compare the landing and redirect records with the quote. |
| [Marketing declined](https://demos.tallkarol.com/easy-does-it?source=instagram&case=denied) | Why are the campaign fields empty? | Google tags stay off. The lead can still arrive. |

## Before a live pitch

1. Send the [fresh walkthrough](https://demos.tallkarol.com/easy-does-it?source=google&case=crm) or choose **Share demo**. Anyone with the link can run the demo. Google reporting runs in the cloud on demand. No sign-in, installation or open studio computer is required.
2. Open **Sources** and choose **Refresh**. Check **Verified** and the UTC timestamps for each integration. Allow about a minute for GA4 to process the test visit and refresh again. **Snapshot** means the demo is showing an earlier successful read for that source. Check its timestamp before citing the figures. Other sources, chat and the live trace can keep working independently.
3. For the Google portion, check **GTM loaded** on the mover page after opting in. If the browser reports GTM unavailable, the first-party trace still works. Use a presentation browser that permits Google tags if you need to show collection.
4. Use only fictional questions. For the investigation the model receives the question, dashboard filters, up to two prior questions and their queries, then selected case data and any requested demo Google readings. The live test uses its own previous question. Never enter client or personal information.

## What the sources prove

- **Website and demo CRM** record a real test transaction. The ad channel, UTMs, click IDs, failure modes, estimates and sales stages are simulated. No ads are bought and no customer is contacted. Repairs change the selected test only. The site uses the existing moving company build on the demos project. It has no connection to a client CMS.
- **GA4 Realtime** reports the demo property's last 30 minutes across visitors. Ask “What did GA4 actually count?” The lead event is `generate_lead`. A `quote_start` is a form opening. Totals can lag, and a count cannot identify a person. Match the submission to the receipt with the lead ID in the first-party records.
- **Tag Manager** shows the published configuration. Ask “Which GTM tag and trigger handle a submitted quote?” A configured tag, a loaded container and a processed GA4 event are separate checks.
- **Search Console** reads the exact mover page. Ask “Why doesn't a paid test show up in organic Search Console clicks?” The site requests no indexing. An empty result means no rows were returned for that date range.
- **Investigation** uses Vercel AI Gateway. Each analyst can query more records after reading the first results. The server validates filters, computes figures and checks numeric references. Look for the provider label on each reply. A shared link recreates historical tables only. It carries no model endorsement. The separate live quote walkthrough uses guided record checks.
- **Limits** are four steps, six record queries and six calculations per analyst, plus one review step per reviewer. The hosted demo allows 30 questions per visitor and 150 model calls across the demo per day. Providers have separate quotas. If a review fails, inspect the records or retry later. The analyst cannot change records, execute arbitrary code or select another account.

## How to tell which version is running

**Presenter on Karol's Mac.** Open [Present Easy Does It](scripts/edi/Present-Easy-Does-It.command) once in Finder. Allow local network access for the demo in Chrome if prompted. Look for **Daedalus on this Mac · Astra × Fable**. Bookmark the ordinary [public URL](https://demos.tallkarol.com/easy-does-it). The paired browser remembers the connection. The share controls only copy the normal public URL and case filters. **Use public mode** disconnects that browser. Opening the shortcut again pairs a new session and revokes the previous one.

**Guest experience.** Other browsers run the hosted demo. They cannot use the Mac or its subscriptions. A paired tab that loses the Mac asks you to reconnect. It never silently sends a private question through the hosted gateway. On the Mac the analyst checks the historical case and the three scoped Google reports. Live test uses two independent checks of statements derived from the current browser's test records and scoped reports. The reviews need to agree. No model can issue a quote or change the CRM.

**Local operation.** The helper starts at sign-in and listens only on 127.0.0.1:47831. A single-use pairing code expires after three minutes. The browser removes it from the address before sharing. Only the exact production origin and paired browser key are accepted. The key is local to the presenter, separate from the model credentials. Pair only your own browser. The helper accepts one question at once and up to 30 per rolling hour. Existing subscription limits still apply. The model CLIs run in a separate empty directory with tools disabled. The on-screen question and selected fictional records go to the corresponding providers. The app does not collect subscription credentials.

**Mac setup and updates.** The signed-in Mac user needs Node, Claude Code at `~/.local/bin/claude`, Codex from the ChatGPT app or PATH, and a working login for each model. From this repo run `npm ci`, `node scripts/edi/verify-presenter.cjs` and `/usr/bin/python3 -I -B scripts/edi/install-presenter.py`. The installer copies only the local adapter, its case modules, the fictional ledger and jiti under `~/Library/Application Support/Daedalus/Easy Does It`. Rerun the installer when updating that code. Use `launchctl bootout gui/$(id -u)/com.tallkarol.daedalus-easy-does-it` to stop the service for this login. The launcher can start it again. The Mac must be awake. There is no inbound remote connection or relay to another computer.

**Hosted settings.** The following modes apply to the unpaired investigation only. The public live walkthrough uses guided checks.

| Server environment | What a successful review shows | What runs |
| --- | --- | --- |
| `EDI_VERIFICATION=gemini` or unset | Gemini · second review | Gemini 2.5 Flash and Flash-Lite investigate. Flash checks the answer in a fresh context. Up to five calls. |
| `EDI_VERIFICATION=astra-fable` | Astra × Fable | GPT-6.3 Astra and Claude Fable 5.1 investigate separately. Both review the candidates. Up to ten calls. Both models require gateway access. |

Each review starts with the question, selected filters, limited follow-up context, evidence coverage, draft answers and server-recomputed records including counts and denominators. A live read is shared within the question. Reviewers must support the same candidate with valid references. If the review fails or the reviewers disagree, the conclusion is withheld. Dual mode never substitutes Gemini. Under **Inspect calculations**, expand **What the review checked** to see each reviewer's sources. Agreement can still miss a misleading interpretation. Check the evidence before making a decision.

For private evaluation, run `node scripts/edi/review.cjs questions.json results-directory` from the demo repository using signed-in local Codex and Claude CLIs. Supply a JSON array of pairs such as `[["Which market had the most requests?",false],["How many of those booked?",true]]` and an unused output path. Use fictional questions only. Default batch size is one. An optional final argument from 1 to 8 groups independent transcripts by model and role for synthetic evaluations. Grouping and local timeouts differ from a hosted request. Grade the first saved responses, including any outages. Keep retries separate. This adapter is excluded from deployment. Never copy subscription credentials to a server.

Run `node scripts/edi/verify-review.cjs` for offline agreement and failure checks and `node scripts/edi/verify-queries.cjs` for independent calculation checks. Validate an actual answer and its reviewer references through the intended hosted endpoint before describing dual review as live.

## Operator notes

The browser cookie lasts 24 hours. The existing cleanup route removes demo events older than seven days. The [Railway reader](scripts/easy-reader/README.md) returns only the approved moving company reports. The studio credential stays on Railway. The app keeps dated snapshots in the demo database.

Run `node scripts/check-easy-google.mjs --isolation --refresh` to test the public link and compare two live reads. The schema is in `scripts/easy-does-it.sql`. With Playwright available, run `npm run typecheck`, `EDI_LIVE=1 node scripts/edi/check.cjs` and `EDI_LIVE=1 node scripts/check-easy.cjs blocked crm lost duplicate denied full`. This creates fictional demo records and sends opt-in test events to the isolated property.
