# You paid for the lead. What actually happened?

**WhereDidMyLeadsGo · Easy Does It Moving Co.**

[Start the pitch](https://demos.tallkarol.com/easy-does-it?source=google&case=crm) · [Open the investigation](https://demos.tallkarol.com/easy-does-it) · [Visit the moving company](https://demos.tallkarol.com/easy-does-it/index.html)

## The 90-second walkthrough

**Start with a decision.** “Your agency says the ad worked. Your CRM says this lead has no click ID. Would you cut the campaign?”

1. Open **Start the pitch**. Leave Google Search and **CRM drops the click ID** selected. For an opt-in Google test, check **Allow Google Analytics for this test visit**. Click **Launch test visit**.
2. On the mover's site, choose **Get a free quote** and **See my estimate**. Pause here. The visitor saw a price. The business still has zero new leads.
3. Choose **Send test lead to CRM**, then **Investigate this lead**. Ask **Did the click ID survive?** Open the numbered **Quote form** and **Demo CRM** sources. One lead ID links both records. The submitted quote has a click ID. The original CRM receipt lacks it.
4. Choose **Restore missing click ID**, then ask **What changed after the fix?** Open the new CRM citation. The comparison now says **Match**. The first answer still shows the original evidence. No second lead was created.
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

1. On the studio Mac, open **Live Google reports.command** in this folder and keep the window open. The reader responds to requests for this demo only. A guest needs only the public link. There is no login or software install for them.
2. Open **Sources** and choose **Refresh**. Check **Verified** and the UTC timestamps for each integration. Reports can take a few seconds. Give GA4 time to process events, then refresh after about a minute. If a Google report shows **Snapshot**, it is the last successful read. Reopen the launcher if disconnected. Chat and the website-to-CRM trace still work with snapshots.
3. For the Google portion, check **GTM loaded** on the mover page after opting in. If the browser reports GTM unavailable, the first-party trace still works. Use a presentation browser that permits Google tags if you need to show collection.
4. Use only fictional questions. The app sends questions and the selected demo evidence to the model. Never enter client or personal information.

## What the sources prove

- **Website and demo CRM** record a real test transaction. The ad channel, UTMs, click IDs, failure modes, estimates and sales stages are simulated. No ads are bought and no customer is contacted. Repairs change the selected test only. The site uses the existing moving company build on the demos project. It has no connection to a client CMS.
- **GA4 Realtime** reports the demo property's last 30 minutes across visitors. Ask “What did GA4 actually count?” The lead event is `generate_lead`. A `quote_start` is a form opening. Totals can lag, and a count cannot identify a person. Match the submission to the receipt with the lead ID in the first-party records.
- **Tag Manager** shows the published configuration. Ask “Which GTM tag and trigger handle a submitted quote?” A configured tag, a loaded container and a processed GA4 event are separate checks.
- **Search Console** reads the exact mover page. Ask “Why doesn't a paid test show up in organic Search Console clicks?” The site requests no indexing. An empty result means no rows were returned for that date range.
- **AI** uses Gemini 2.5 Flash-Lite through Vercel AI Gateway. The visible engine label distinguishes AI from a verified count, delivery check or source summary. The demo limits AI calls to 30 per visitor and 150 overall per day. Check citations before acting on an answer.

## Operator notes

The browser cookie lasts 24 hours. The existing cleanup route removes demo events older than seven days. The hosted app only receives filtered reports from the studio reader. Direct Google access using the dedicated cloud identity still needs property permissions. No studio Google key is deployed. The report reader listens for empty refresh notifications, never for visitor-supplied queries.

The local reader uses Node 22+, the studio tracking adapter and the unpooled demos database connection in the ignored local environment. The schema is in `scripts/easy-does-it.sql`. To verify with Playwright available, run `npm run typecheck` and `EDI_LIVE=1 node scripts/check-easy.cjs blocked crm lost duplicate denied full`. This creates fictional demo records and sends opt-in test events to the isolated demo property.
