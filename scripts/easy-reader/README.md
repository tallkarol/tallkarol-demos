# Easy Does It cloud reporting

The live app currently uses the original reader in `lib/journey/edi/google.ts`. The two files here are a tested local candidate for replacing it. The operator launcher and original code stay available until the hosted read passes.

The studio service account already has access to other properties. Putting its existing variable references in a separate function would give that function access to the same credential. The fixed report filters are an application safeguard. They do not narrow the rights of that account. The dedicated demo account is currently rejected by all three Google permission screens. If those grants start working, prefer using that account directly.

## Release and verification

1. Confirm the studio credential may be referenced in a separate function. Deploy `reader.mjs` as a single-file Railway Function inside the studio project. Use only references to the existing service email and key. Never copy either secret to the demo app. No scheduled refresh or Mac process is needed.
2. Give the reader an HTTPS service domain. Verify a plain `GET /report` is refused with 403 and a query string or a POST with 404. Only accept Google-issued tokens for the production demo identity and the fixed audience. The function issues the same allowlisted requests for every authenticated call.
3. Replace `lib/journey/edi/google.ts` with `google.ts` from this folder, then set the production-only `EDI_GOOGLE_READER_HOST` to the exact Railway hostname without a scheme, port or path. The file in this folder is excluded from Vercel. Run `npm run typecheck` and deploy tallkarol-demos.
4. With the Mac listener off, run `node scripts/check-easy-google.mjs --refresh`. It must get all three verified assets and newer timestamps on the second request. Complete a new test quote and verify the cited answers in an unsigned browser. Check the original CRM and scheduler services are unchanged. If a Google read fails, only that source should become a dated snapshot.
5. Update the presenter instructions after verification. Retire the local launcher and the previous refresh pathway. If checks fail, restore the previous Vercel deployment while investigating.
