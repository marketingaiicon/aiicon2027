# AI ICON 2027: Sched integration runbook

Branch 2 (`feature/build-your-schedule-inline`, PR #2) embeds the assessment on the homepage and uses the same server-side schedule for the trainer directory. Sched remains the source of truth for public program data and attendee registration. Never commit secrets or collect attendee Sched passwords.

## Data and refresh policy

- The refresh retrieves the speaker list plus session CSV and JSON exports/list in parallel via server-to-server POST. The CSV must explicitly verify published, non-secret General Admission/ICON access; volunteer, private, and unpublished rows are excluded. JSON only enriches the verified rows, joined by ID/hash or an unambiguous title/time/access composite with consistent room. Every verified public row must match; workshop level/interest coverage must be present. Invalid or conflicting imports cannot replace the last verified cache. Counts are diagnostics, not fixed targets.
- Profiles are limited to speakers attached to verified public sessions. The full snapshot is replaced, not appended, so deleted workshops/trainers and updated descriptions, photos, filters, and links flow through on successful refreshes. Organizer-confirmed LinkedIn URLs remain in the separately maintained trainer-link mapping.
- Netlify's currently published production context uses site-wide Blobs store `aiicon-sched-production-v1` (region `us-east-2`, strong consistency), persisting across production deployments. Preview, branch, and non-published deployments use a separate deploy-specific store `aiicon-sched-cache`. The trusted Netlify function context selects the store; request parameters/hostnames do not. A conditional write prevents a competing refresh overwriting newer verified data.
- Published production runs `aiicon-sched-hourly` (legacy function name) at 04:00, 12:00 and 20:00 UTC daily (10 PM, 6 AM and 2 PM Central Standard Time; one hour later during daylight saving time). Netlify does not run scheduled functions automatically on Deploy Previews or branch deploys; manually prime each new preview. Scheduled and manual refresh share validation.
- The endpoint `/.netlify/functions/aiicon-schedule` returns only the verified normalized public projection; no raw Sched data or credentials. Fresh cache responses can be HTTP-cached for up to five minutes, without crossing the stale threshold. At ten hours the cache is labeled delayed/last verified; at eighteen hours or on missing/invalid data the endpoint returns 503, no-store. Both user views offer Retry and the official Sched link rather than silently reverting to an old static timetable. Regression fixtures are test-only and blocked from public HTTP access; no static fallback is used.
- Refresh failures leave the prior data unchanged. Review function logs for sanitized diagnostics. A newly private/deleted workshop is removed on the next successful refresh; an extended upstream outage may temporarily show the last verified public data (up to eighteen hours). Manually refresh immediately for urgent changes, withdrawals or visibility corrections rather than waiting up to eight hours for the next scheduled refresh. The successful-update timestamp is a quiet footer on both views; delayed/unavailable alerts remain prominent.

## Secure manual refresh

Configure `SCHED_API_KEY` and `AIICON_REFRESH_TOKEN` as secret, Functions-scoped environment variables; `AIICON_SCHED_LIVE_ENABLED=true` as a Functions-scoped switch. Use context-specific values. For branch review populate Deploy Previews only (already configured). Never disclose the token in chat, URL, logs or Git. Rebuild after context configuration changes.

Run in a trusted local terminal, with the exact preview deployment URL:

```sh
printf 'Refresh Token: '
read -r -s REFRESH_TOKEN
printf '\n'
curl -sS -X POST -H "Authorization: Bearer $REFRESH_TOKEN" \
  'https://deploy-preview-2--aiicon2027.netlify.app/.netlify/functions/aiicon-sched-refresh'
unset REFRESH_TOKEN
```

Confirm `ok:true`, `validationOnly:false`, `cacheUpdated:true`, `cacheScope:"deploy"` in preview, and a current `updatedAt`. Check zero conflicts, unmatched, and unverified visibility; the returned counts should agree with Sched. Visit the public schedule endpoint and confirm both views use the new timestamp, trainers, public sessions and links. Unauthorized POST returns 401; non-POST returns 405. Do not paste credentials in a support request. Share only the sanitized JSON.

## Launch (explicit RJ approval required)

1. Complete a fresh Branch 2 preview refresh and final walkthrough; reconcile `TODO.md`.
2. Only with approval, configure the same three variables for **Production** context; keep secrets Functions-scoped and keep preview settings separate. No independent Stripe checkout or Sched password collection.
3. Merge approved PR #2, confirm the published deploy, then immediately manually refresh using the production domain `https://aiicon.org/.netlify/functions/aiicon-sched-refresh` with the production token. First production cache must be populated; verify `cacheScope:"production"`. In the brief interval before priming, data-dependent views safely link to official Sched.
4. Verify fresh timestamp and public data on the website, ticket registration tab, trainer links, copy/print, mobile/dark mode, and unavailable-data behavior in preview. Confirm the next scheduled run updates the production timestamp in Netlify logs and public endpoint. After routine production redeploys, the published context continues using the durable verified cache.
5. Keep the existing production rollback option available. If Sched is temporarily unavailable, the bounded verified-cache policy applies; never substitute fixture data.

## Tests

Run `npm test` (engine, Sched normalization, theme, cache policy). Use the Netlify deploy preview for end-to-end verification. Fixture data and simulated atomic stores do not prove the actual Netlify cache is populated or the published scheduled function has fired. Verify those separately.
