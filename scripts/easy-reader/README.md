# Easy Does It cloud reporting

The [public demo](https://demos.tallkarol.com/easy-does-it?source=google&case=crm) requests reports on page load, when a visitor asks a question and when they open or refresh Sources. No Mac listener or scheduled job is involved.

## Access boundary

- The production server in `tallkarol-demos` uses its project-bound workload identity to obtain a short-lived Google ID token for this reader. The URL and audience are fixed in `lib/journey/edi/google.ts`. The browser never receives an identity token.
- In the Tall Karol production Railway environment, `edi-google-reader` runs the single file [reader.mjs](reader.mjs). Only an authenticated GET to `/report` without parameters is supported. It checks the signature, issuer, intended audience, subject, service email, age and expiration. No visitor question, CRM record, destination or filter goes to Railway.
- The function references the existing studio Google service account email and key within Railway. That account has wider read access. The restriction to Easy Does It comes from fixed queries and response filters in both services. Keep edit access to the function and its environment limited to trusted operators. Never put the key on Vercel or send it to the browser or model.
- GA4 must match the dedicated property and its sole web stream. Only five aggregate event counts are returned. GTM must match the published container, destination, named tags and trigger. Search Console uses an exact match for the moving site's index page. An empty response stays **No rows**.
- Railway shares fresh reads for 30 seconds. Vercel reuses a response for up to 15 seconds. On failure each source independently falls back to a timestamped snapshot. Vercel also validates the selected property, stream, container and page when reading saved evidence.

## Verification

Run `node scripts/check-easy-google.mjs --isolation --refresh` from the demos root. The test needs no Google credentials. It verifies rejected requests, reads all three sources twice and checks for advancing timestamps. For a live browser test, use the [presenter guide](../../EASY-DOES-IT.md).

If a source stays on **Snapshot**, check its UTC timestamp and the reader deployment. A changed Google tag, additional stream or renamed property may require a deliberate update to both allowlists. Keep the two existing Railway variable references in place when deploying a new reader revision. Verify its deployed source against this file.
