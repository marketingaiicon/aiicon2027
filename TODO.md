# AI ICON Website Revision Checklist 

## 12/28/26 -- Presenter publication hold and Ticket API research

- [ ] Temporarily hide Justin Burns from the AI ICON website's trainer directory and presenter bylines, per RJ. Keep both published Day 1 events (Opening Ceremony/Keynote and The Future Is Now) and their access rules. The server-side public projection removes the held identity on each cache read; verified Sched snapshot and refresh remain unchanged. Local regression tests pass; verify the production deployment.
- [ ] When the keynote presenter is confirmed, remove the temporary hold in `netlify/lib/cache-policy.mjs` and restore the organizer-approved LinkedIn mapping in `aiicon-schedule/trainer-links.mjs`; verify directory and both Day 1 bylines. The official Sched listing/embedded schedule is independently managed; organizers should update Sched there too if appropriate.
- [x] done: Review [Sched Ticket API reference](https://sched.com/ticketapi). Beta, requires Sched support to enable per event and a server-side read/write API key. POST requests (including get) with JSON payloads; ticket/get returns type keys and assigned counts; ticket/user/get reads ticket assignments by email or username; ticket/user/put assigns ticket keys and optionally creates a missing account by email; ticket/user/delete and ticket/user/transfer support removal and transfer. The ticket/put section documents type creation/editing but usage notes contradict its availability; ask support. No documented payment processing, coupon handling, checkout-link generation, inventory enforcement, or attendee authentication handoff. Keep existing Sched registration links.
- [ ] Ask Sched support to enable/confirm Ticket API access and whether it supports existing native ticket keys, invites for newly created attendees, capacity/discount enforcement, ticket upgrade/refund reconciliation, and attendee-authorized password-free schedule handoff. Never expose read/write credentials or allow unauthenticated entitlement writes. If external Stripe checkout is approved later, verify payment events server-side, deduplicate by order/line item, reconcile tickets and refunds, and test in a separate environment before production.

## 12/24/26 Email -- Final 2027 Website & Schedule Builder Punch List

*Reconciled and updated 12/27/26.*

**Release branch:** `main` (Branch 2 / PR #2 merged Dec 27, 2026)  
**Review:** [Embedded assessment](https://deploy-preview-2--aiicon2027.netlify.app/#assessment) · [Trainer directory](https://deploy-preview-2--aiicon2027.netlify.app/trainers/)  
**Launch status:** RJ approved the Branch 2 production release Dec 27, 2026. Production deploy is published and the verified production cache is populated; live assessment and trainer directory passed the launch smoke test. The first automatic refresh remains to be confirmed under the newly approved three-times-daily cadence. Branch 1 (panel > panel) is inactive. Obtain explicit approval for future material production changes. Keep the established sponsor compliance notice below in effect; do not expose Sched credentials or private/unpublished/volunteer sessions.

### Post-launch refinement — Dec 27

- [x] RJ approved distinct locked upgrade benefits: show public ICON Reception and ICON Luncheons at their actual times as “Also included with ICON & Premier ICON” only for GA attendees with an upgrade recommendation. Workshops retain the recommendation heading. Benefits remain non-selectable, not exported, and absent from no-upgrade results. Existing ICON/Premier preview and luncheon opt-out preserved. All regression tests passed.
- [x] done: PR #5 merged (`00229af`), Netlify production deploy `6b31d0fd0d63b26e0ea1f71a` ready. Live GA advanced qualifying plan shows all three chronological networking benefits with the distinct heading, zero interactive controls; actual Copy my plan excludes both reception and luncheons, ICON preview includes one reception and two luncheons with zero locked cards. Existing production cache retained.
- [x] Correct small selected-checkbox checkmark centering using a CSS-drawn indicator instead of a font-dependent glyph; no changes to assessment logic. Regression tests passed.
- [x] done: PR #6 merged (`2c765ee`), production Netlify deploy `6b31d1a7f26a6f210a4473be` ready. Visually verified centered two selected multi-choice checkmarks in the live embedded assessment in light and dark mode; theme toggle preserved selections, original green square remained 19×19. Automatic refresh verification remains pending at 10:05 PM CT.

- [x] Fix Day 1 locked workshop suggestion in review: the unlevelled opening masterclass (currently The Future Is Now) appears beneath Digital Readiness for GA only when ICON or Premier ICON is recommended. It remains non-selectable and absent from copy/print; no unrelated reception, private or unpublished sessions; ICON/Premier swap unchanged. Regression tests passed.
- [x] done: RJ approved; PR #4 merged (`cb85a5e`), production Netlify deploy `6b31cf7843ae95ec7539b4dd` ready Dec 27. Live GA advanced plan with qualifying goals showed non-selectable The Future Is Now below Digital Readiness; ICON preview selected the masterclass and had zero locked cards; editing goals to remove upgrade yielded zero locked cards. First scheduled refresh verification remains pending at 10:05 PM CT.

- [x] Implement proposed three-times-daily refresh (04:00, 12:00, 20:00 UTC) with 10-hour freshness and 18-hour expiration; move successful update time to a small gray footer in the assessment and trainer directory, supporting both themes and excluding print. Delay/error notices remain prominent. Automated regression tests passed.
- [x] RJ approved the three-times-daily refresh and final footer refinements Dec 27, including a centered legend and lunch note, 20px vertical spacing, and a linked Sched descriptions page. All automated regression tests passed.
- [x] done: PR #3 merged (`5dc398f`); Netlify production deploy `6b31cdd968d57d1f7d61e64f` ready Dec 27, 8:48 PM CT. Verified existing live cache retained 8:32 PM CT timestamp, embedded GA beginner plan generates, legend and two-line note center with 20px vertical and 0px additional horizontal padding, Sched descriptions link opens in a new tab, quiet timestamp is bottommost on both views, dark trainer directory loads all 12 trainers. All automated tests passed. Manually refresh immediately for urgent withdrawals or schedule changes; first 10 PM automatic refresh verification remains open.

### Release -- completed Branch 2 and verify production

- [x] done: Populate the preview's Sched cache with a protected manual refresh. Dec 27 successful response: `validationOnly: false`, 30 public sessions (24 GA, 6 ICON), 30 exact composite matches, zero conflicts/unmatched records, 13 trainers, 12 bios and 12 photo URLs, 21 mapped learning tracks, 22 sessions with interests, and 21 with tools. The CSV remains authoritative for public content; private and volunteer records excluded. These are validation-time counts, not permanent targets. Re-prime a new deploy as needed.
- [x] done: Confirm both the embedded assessment and trainer directory use current Sched data. Dec 27, verified the populated deploy 6b3154ba2138163205ab276e (30 public sessions, 12 trainer profiles, timestamp 12:33 PM CT). Re-prime future deploys as needed; bounded verified-cache fallback is now implemented below.
- [x] done: Prepare a temporary, verified 12:33 PM CT Dec 27 public Sched snapshot for the mobile-header-corrected Branch 2 review, with a clear timestamp and preview-only label. Historical review step; superseded by removal of all static runtime fallbacks below.
- [x] done: Dec 27 finalize cache code for Branch 2: remove both static runtime snapshot paths; relocate historical schedule data into blocked test-only fixtures for regression. Use only normalized verified Sched cache in both assessment and directory, with Retry/Open official Sched schedule when unavailable. Use strong, isolated per-deploy preview cache and a distinct durable production store only for the trusted currently published production context. Hourly refresh, protected manual refresh, atomic compare-and-set, strict public schema, full replacement, complete session joins, and bounded freshness (fresh <2 hours; labeled delayed 2–6 hours; unavailable at 6 hours) are documented in SCHEDULE-INTEGRATION.md. Local engine, normalization, theme and cache-policy tests pass. No production configuration or merge.
- [x] done: Dec 27 prior deploy 6b31b528d8de4a1e26dd48fb protected refresh succeeded at 7:07 PM CT (30 public sessions, 12 trainers, cacheUpdated:true, cacheScope:deploy, zero conflicts/unmatched/unverified; 6 nonpublic and 7 volunteer rows excluded). Both populated views, 12 headshots, profile sample and profile-to-assessment link verified. Unprimed fallback verified for both views before refresh.
- [x] done: Dec 27 protected refresh of deploy 6b31b9b29fce0581c2bda8cc at 7:26 PM CT succeeded (30 public sessions, 12 trainers, cacheUpdated:true, cacheScope:deploy, all 30 composite matches, no conflicts or unmatched records); Premier registration link opened the correct trainer group in dark mode.
- [x] done/superseded: Protected preview refreshes and populated assessment/directory verified before release. Production now uses its own persistent store; no need to refresh the old review deploy. Unprimed production returned the intended verified-data-unavailable response before priming. Regression tests verify static snapshot/fixture paths are blocked; preview refreshes remain manual.
- [ ] Verify current public sessions against Sched: dates/times (Central), venues, ticket access, learning tracks, interests, tools, direct session links, and the latest workshop/panel/luncheon changes. Confirm private, unpublished, and volunteer sessions are excluded.
- [x] done: Test the assessment from start to finish for GA, ICON, and Premier ICON at beginner, intermediate, and advanced levels. Dec 27: all nine desktop browser combinations on populated deploy 6b3154ba2138163205ab276e passed with natural learning-track recommendations, current Sched data, ranked AI app-building interests, non-overlapping three-day plans, nine successful session swaps with no resulting overlap, all selected sessions linked to Sched, GA-only access restrictions (six locked ICON sessions visible, zero selectable), ICON/Premier access, Premier private workshop explanation, appropriate ICON/Premier recommendations, upgrade preview/return, keyboard Start over, optional ICON lunch on/off (no conflicts), and a beginner-to-advanced manual track override with Back navigation retaining the learning level and three ranked goals. 144 engine scenarios and 556 fixture swaps also passed.
- [x] done: Desktop keyboard/scroll and mobile responsive QA against the populated Branch 2 preview. Headless Chromium touch-emulated runs at 390 and 430 px passed unmodified. 320 px exposed existing homepage-header overflow (355 px scroll width, clipped menu). Corrected compact-header CSS in style.css; isolated QA run 52155428218 with the exact candidate CSS applied passed at 320, 360, 390, and 430 px (correct viewport widths, no horizontal overflow, menu accessible/open/close, assessment through results, successful swaps, start over, trainer directory and profile open/close). Scroll delta zero on answer selections and swaps. No production merge.
  - [x] done: Include tested compact-header CSS in Branch 2 for RJ’s physical-phone review.
  - [x] done: Refine the gold focus-visible indicator across the assessment and trainer views: 2 px outline, 1 px offset, retain keyboard focus visibility and all button hit areas.
  - [x] done: Dec 27: Schedule results card readability pass. Use consistent time/room, prominent titles, trainer and level byline, up to three capitalized checkmarked reasons (no internal interest ranking; use the actual interest labels), separate small regular mid-gray “Uses:” text, more whitespace, and separated detail/Sched actions across selected, alternative, and locked cards. Preserve ticket access, recommendation data, swaps, and print behavior.
  - [x] done: Dec 27 desktop browser spot-check of the initial readability revision: GA beginner schedule rendered selected, alternative, and locked cards; Rethink workshop details displayed boldly formatted headings; a session swap succeeded.
  - [x] done: Dec 27 RJ reviewed the current Branch 2 mobile view and approved the final schedule-card presentation, including the simplified results, Digital Playground placement and prior readability refinements. Desktop expansion/formatting was spot-checked earlier. This records visual approval, not production launch authorization.
  - [x] done: Dec 27 RJ decision: remove individual View / add on Sched links from schedule-builder result cards, so attendees can finish and print/copy their plan without leaving. Keep an optional, secondary Open Sched button in the results toolbar, preserve actual session URLs in copied plans, and keep direct session links in trainer profiles. Non-workshop cards without details no longer have an empty action footer.
  - [x] done: Place Digital Playground hours (with room) directly below the applicable day header, before workshop choices; mirror that order in printed and copied plans. Treat it as an all-day resource, not a scheduled workshop.
  - [x] done: Dec 27 dark-mode implementation: move shared site color variables to theme-colors.css; synchronize embedded assessment with the homepage theme using validated same-origin messages and pre-paint initialization; convert card, controls, results, tags, locked/selected states, descriptions, notices and trainer dialogs to semantic theme variables; carry explicit theme between internal links without browser storage; standalone theme toggle; print keeps the light palette. Theme behavior and existing engine/normalizer tests pass.
  - [x] done: Dec 27 RJ decision: goals are optional (zero to three ranked interests). Continue remains enabled, selections may be removed/re-ranked, and the existing three-interest limit remains. Plans work with ticket and learning level alone, with optional tool preferences and private-workshop interest. Regression coverage includes every ticket tier and learning level with zero through three interests.
  - [x] done: Final dark/light desktop deploy-preview walkthrough passed: parent and embedded form switch themes without resetting answers; selected and locked accents, results, trainer directory/profile, homepage links verified. Isolated browser QA run 52182114130 passed 390 px mobile dark mode (embedded results and trainer profile with no horizontal overflow, return to homepage #assessment retaining theme). RJ previously approved the physical mobile light view.
  - [x] done: Dec 27 Branch 2 deploy-preview desktop walkthrough: built a GA plan with no goals or tools, swapped a workshop, clicked Copy my plan and inspected actual browser clipboard text (9 selected sessions and links, correct three days, Digital Playground hours, no excluded ICON or unselected workshops). Refined plain-text export to one line for time/room/title/trainer, an indented “Session link:” URL, and a blank line between sessions; add an immediate “Copied!” button confirmation and retain manual fallback. Formatter regression tests pass.
  - [x] done: Dec 27 homepage navigation smoke test: all homepage hash targets exist; homepage Meet the Trainers opens the 12-profile directory, directory Build My Schedule and individual trainer profile panel return directly to homepage #assessment, preserving dark mode. Trainer dialog dark palette verified. Full Schedule teaser opened the legacy full-agenda page; its Learning Path link returned to the embedded homepage assessment in light mode. Open Sched opens the official event in a new tab.
  - [x] done: Dec 27 latest formatted copy verification on deployed preview: ICON/intermediate, one optional interest, actual clipboard shows every selected session with indented “Session link:” URLs and blank lines, both Digital Playground time ranges, included lunch and official schedule link. Immediate Copied! button state confirmed.
  - [x] done: Dec 27 native Chromium kiosk Save as PDF of embedded assessment baseline proved the button correctly printed the frame, but printed screen-only instructions and split the three-column card layout. Replaced the print content with a chronological, white-paper itinerary: dates, times (Central), rooms, selected sessions, trainer names, clickable session titles in PDF, Digital Playground hours, appropriate Premier note, and official schedule. All formatter tests pass.
  - [x] done: Final export browser regression using the public Sched snapshot and actual embedded Copy my plan, clipboard paste into a separate textarea, and native Chromium kiosk Save as PDF. GA beginner (0 goals, 9 sessions after swap) and ICON intermediate (1 goal, 10 sessions after swap and lunch disabled): QA run 52181849666; both exports passed, then QA navigation needed a fresh page for the Premier case. Premier advanced (2 goals, 12 sessions, luncheon included, two private workshops note): QA run 52182114130 passed. Every copied session URL and every clickable PDF session title verified; all three PDF outputs rendered as readable, ink-friendly single US Letter pages with both Playground hours, correct selected sessions, no excluded or unselected sessions, no interactive controls or homepage chrome. Visually inspected all three actual rendered PDFs.
  - [x] done: Add “Edit my answers” to the completed schedule, with direct ticket, experience/track, goals and tools editing; allow Cancel without changes or Update my schedule while preserving other answers and compatible manually selected workshops. Keep Start over as a secondary text action. Automated delegated-event regression passed; final preview interaction/visual check pending.
  - [x] done: Refine GA results: no ICON-only cards or related upgrade-access note when an upgrade is not recommended. When an upgrade is recommended, display only the relevant locked workshop matches, labeled as not included; keep nonmatching exclusive events out of the plan. Re-evaluate on edits and upgrade preview/return. Included ICON/Premier events, ticket access restrictions and exports remain unchanged. Regression tests cover all paths.
  - [ ] Optional final physical-device/Safari spot-check of dark mode and the native copy/print dialog; Chromium desktop, actual clipboard paste, native Save as PDF, and 390 px mobile emulation verified. Keep this as a final launch review, not a known defect.
- [x] done: Verified the trainer directory against the normalized Sched public projection (12 profiles, biographies, headshots, organizer-approved professional links, workshop associations and Premier designation); earlier preview all-profile walkthrough and final populated live directory/sample profile passed. Missing data has safe fallback; attendees and private details are excluded.
  - [x] done: Fix hidden lazy-loading headshots, resolve comma-delimited co-trainers against verified individual profiles, retain paragraph/list breaks from CSV before sanitizing, and expose the public website URL supplied by Sched. Normalizer tests pass.
  - [x] done: Implement approved bio-first profile treatment (Dec 27): larger portrait, complete bio, one generic external-link icon beside the name (Sched URL only, opens in new tab, none when missing), subtle Premier designation, and compact session excerpts linking directly to Sched. No generic speaker badge or extra preview step.
  - [x] done: Dec 27 12:33 PM CT: re-primed deploy 6b3154ba2138163205ab276e; current Sched data loaded in the embedded assessment and trainer directory; visually/browser verified all 12 trainer profiles, bios/photos, direct session links, one website icon on each of the two profiles with links, and Divine Devon/Staci Williams co-taught session under both profiles.
  - [x] done: Add a matching green-outline “Build My Schedule” pill in the trainer directory introduction, and a dedicated green-accented call-to-action panel below each trainer profile session list; both return directly to the homepage embedded assessment.
  - [x] done: Dec 27 RJ decision (superseded by organizer-supplied LinkedIn list below): stop social-specific enrichment. Use only the Sched-provided URL, with one generic external-link icon next to the trainer name, opening in a new tab (target="_blank", rel="noopener noreferrer"); no icon when the URL is absent or unsafe. Speaker-role export returned only the URL field, public-directory lookup was blocked (403), and three profiles supplied URLs. Removed the social lookup/export probe and LinkedIn-specific styling; tests cover website and LinkedIn destinations from the same URL field and missing/invalid URLs. Presenters manage their own links in Sched.
  - [x] done: Dec 27 RJ/Tamica supplied 12 public LinkedIn profile URLs for the keynote and trainers. Use a separate organizer-maintained mapping in aiicon-schedule/trainer-links.mjs, matched to verified Sched trainer ID and approved display name; one LinkedIn icon next to each matched trainer name, opening in a new tab. Prefer supplied links over Sched's website URL and retain safe generic URL fallback for future/unmatched trainers. No new social API scraping or cache writes. Tests confirm each expected URL and fallback behavior; the destinations are supplied by the organizers, not independently authenticated.
  - [x] done: Dec 27: Format recognizable Sched workshop description headings (e.g. Who It’s For, What You’ll Learn, Summary, Learning Outcomes, Tools) as separate bold headings; restore obvious missing punctuation spacing and explicit bullet lists; escape all presenter text rather than rendering arbitrary HTML. Remove leading Summary/Overview labels from compact trainer excerpts and repair joined text. Added unit tests for known labels, collapsed source text, lists, safe rendering, URLs, and ordinary prose.
  - [x] done: Desktop spot-check of Rethink workshop heading formatting passed; RJ approved the current mobile presentation. Recheck compact trainer excerpts during final populated-directory QA. Ambiguous missing spaces inside words are not guessed or rewritten; presenters retain control over source text in Sched.
  - [x] done: Mobile Chromium touch-emulation walkthrough at 320, 360, 390, 430 px. Trainer directory/profile rendered with no horizontal overflow; portrait, bio, professional icon, session list, and dialog open/close passed. Desktop keyboard focus checks passed; physical-device/Safari spot-check remains in mobile follow-up.
- [x] done: Dec 27 source review: confirmed START/APPLY/BUILD levels and exact requested descriptions on homepage and, following RJ follow-up, synchronized the complete wording in assessment track recommendations as well; 2027 sponsor tiers (HEB Silver; Grow with Google/Meta Community; only filled tiers; no Verizon placeholder or 2026 row; five referenced light/dark sponsor image files exist), Why Attend paragraph, Road to AI ICON webinar copy and supplied Eventbrite registration URL, and footer #AIICON2027. Final rendered homepage/link/dark-mode smoke test remains open.
- [x] done: Dec 27 source comparison against the Dec 21 live ticket revision: General Admission, ICON and Premier ICON prices/benefits and Limited Tickets label are unchanged, including the two private 90-minute workshops and Lone Star bullet; only the three approved registration destinations differ (Sched registration instead of event homepage).
- [x] done: Dec 27 RJ decision: use the native Sched registration tab for all external ticket-purchase CTAs so discounts, hidden-ticket codes, attendee registration and ticket access remain in Sched. Keep website links for comparing passes and viewing the official schedule unchanged. No independent/captured Stripe checkout links; direct checkout exploration is deferred below.
  - [x] done: Point all three cards at the verified Sched registration page instead of the event homepage. Confirmed Sched currently displays $249/$399/$699 plus its fees and requires login to select a ticket.
  - [x] done: Dec 27 checkout research: [Sched native Stripe registration](https://sched.com/guide/setting-up-paid-registration-stripe-configuration/) preserves attendee/payment records; [guest checkout](https://support.sched.com/knowledge/how-to-register-using-guest-checkout-in-sched) removes upfront account creation but still starts with ticket selection before redirecting to Stripe. No documented reusable, tier-specific native Stripe checkout entry point was found. [Sched Ticket API](https://sched.com/guide/registration-and-ticketing/) supports external ticket sales syncing to attendee accounts and permissions; [Stripe Payment Links](https://stripe.com/checkout/payment-links) are reusable, but independently created links are not verified to sync through Sched's native payments integration.
  - [x] done: RJ checked AIICON's event-specific API method list: it matches the public REST list and does not separately list Ticket API methods. RJ started an email to Sched support. The [Sched ticketing guide](https://sched.com/guide/sched-ticketing/) confirms ticket-level/order coupons and codes to reveal hidden tickets; this supports retaining the registration tab for launch.
- [x] done: Dec 27 content revision: Premier ICON card now uses the email's new headline, description, five checkmarked benefits and italic closing line; the two-trainer/same-trainer sentence is smaller gray supporting text below the private-workshop benefit. Preserve prices and Limited Tickets label. ICON card refers to the ICON Room and ends with access to the private ICON Luncheon. GA unchanged; align assessment marketing language to ICON Room without overriding Sched venue data.
- [x] done: Dec 27 Tamica email follow-up: bright theme-aware “Meet the Premier Trainers” text link below Premier ICON purchase button, direct landing at the Premier Trainers group. Introduce trainer expertise and workshops without offering a pre-registration booking/picker; use workshop terminology for actual workshops and distinct event labels for keynote and other non-workshop appearances. No change to Sched registration, ticket pricing or booking authority.
- [x] done: Dec 27 RJ revised Premier Trainers introduction to mirror registration card wording exactly, including two private 90-minute workshops, “Premier ICON meets you where you are,” and the two-trainers/same-trainer option.
- [ ] Follow-on: confirm with Sched support/organizers how registered Premier ICON attendees select up to two private workshops and trainer availability (including same trainer twice). No website booking/picker until verified post-registration workflow is agreed.
- [x] done: Dec 27 sponsor/partner redesign supersedes tier-based layout: Sponsors heading and larger H-E-B logo at top; Verizon only when supplied. Below, logo-only Meta, Grow with Google, Mini Drama Production Studio, NeuralEdgeAI Consulting, Omai Inc., Anchor Group Advisory, RJ Lewis Digital, Your Business Problem Solver, B. A. Flirt Coaching, and AI Consultant Pros. Initially used a fixed white section background and full-color logos in light/dark mode; superseded by the revised headings and themed outer section below. No sponsor tiers or visible individual names; descriptive alt text. Preserve sponsor compliance notice.
- [x] done: Dec 27 latest RJ decision: main heading 2027 AI ICON Sponsors & Partners, subheadings Sponsors and Partners, no Past Supporters or financial level names. Outer section follows light/dark theme; white logo-only panels remain fixed white to preserve original brand colors. Swap AI Consultant Pros and NeuralEdgeAI Consulting positions; keep all other logos and accessibility labels.
- [ ] Add Verizon logo when supplied; verify placement alongside H-E-B in the Sponsors row.
- [x] done: Dec 27 RJ approved revised sponsor/partner presentation and supplied LinkedIn icons; latest Premier/ICON copy was incorporated from the email.
- [ ] Tamica final visual sign-off or any additional feedback on revised Premier/ICON cards, sponsor/partner layout and trainer profile treatment; RJ approval recorded separately.
- [x] done: RJ clarified the public agenda destination: use https://aiicon2027.sched.com/list/descriptions for general Sched agenda links, the on-site full-agenda iframe and fallback, schedule-builder/trainer footer and results links, and official agenda links in copy/print exports. Per Tamica’s exact checklist, also point Full Schedule in the menu, Full Sched Agenda in the footer, and Open Full Schedule directly to the descriptions view in a new tab. Keep the on-site /schedule page available with the descriptions iframe; Sched registration links and individual workshop URLs unchanged.
- [ ] Follow-on (not a launch blocker): wait for Sched support confirmation of stable tier-specific entry links with coupons; supported Ticket API endpoints/permissions, mapping, inventory, purchase/upgrade/revocation/refund behavior; and whether admin `user/mod` / `role/add` safely enforce ticket eligibility, capacity, and waitlists for schedule transfer. Separate Stripe Payment Links would require explicit approval and verified payment webhook, paid status, ticket mapping, deduplication, inventory, invites, registration/reconciliation and refund handling before any live use.
- [x] done: RJ approved the current assessment/mobile design and launch Dec 27 after iterative preview reviews; automated regression and previous populated preview walkthroughs passed. The reconciled preview contains the identical approved file tree. Final checks against the newly primed production cache remain open below.
- [x] done: RJ explicitly approved merging Branch 2 to main and enabling Production on Dec 27, 2026.
- [x] done: Confirmed Production and Deploy Preview Functions-only Sched secrets and live-feed switches are configured, without reading or exposing secret values. Resolved the Dec 21 ticket-card merge conflict by preserving the newer organizer-approved Branch 2 copy and both histories; the reconciled branch has exactly the same file tree as the approved preview. All automated tests passed and Netlify preview built successfully.
- [x] done: PR #2 merged into main (`0e3cc0a`); Netlify production deploy `6b31c9e477d48776a1792d66` published Dec 27, 8:31 PM CT. Verified published homepage embeds the assessment, uses the new sponsor and Premier copy, direct Sched descriptions link, and all three registration links. All three server functions deployed; the hourly function is registered. Secret scan reported zero matches.
- [x] done: RJ successfully primed the production cache at Dec 27, 2026, 8:32 PM CT (`2026-12-28T02:32:44.862Z`): cacheUpdated:true, cacheScope:production, verifiedCsv+exportJson, 30 public events (24 GA / 6 ICON), 22 workshops, 12 trainers with bios and photos, 21 mapped levels, 30 composite matches, all 30 event links and rooms, zero unmatched/conflicts/unverified/unmapped. Six nonpublic and seven volunteer rows excluded. Both live views displayed the same 8:32 PM timestamp.
- [ ] Confirm the first automatic scheduled Sched refresh advances the production timestamp after the 10:00 PM CT scheduled run (supersedes the previously planned 9:00 PM hourly check). Verify only public normalized data remains available and no errors appeared. No manual refresh needed for this check.
- [x] done: Live desktop homepage and embedded assessment smoke test Dec 27: GA beginner, optional goals/tools skipped, nine selected events, no upgrade or locked ICON cards, both Digital Playground blocks, actual Copy my plan produced nine direct session links and descriptions-view official agenda; Edit my answers opened with retained values. Parent/iframe synchronized dark mode without losing the edit state. Print itinerary rendered; native PDF and mobile proven on the identical preview tree. Live trainer directory loaded all 12 headshots and three named Premier trainers with approved introduction; Divine Devon bio, one provided LinkedIn icon in new tab, direct Sched event links and Build My Schedule return link verified. All three registration links lead to Sched registration. Optional physical mobile/Safari spot-check and scheduled-refresh confirmation remain open.

### Exploration -- attendee plan continuity / password-free Sched handoff (Dec 27)

- [ ] Ask Sched whether an external conference planner can obtain an attendee-authorized session token through OAuth, hosted authorization, SSO callback, or another supported password-free handoff. Public API documentation confirms `going/add` and `auth/login`, but documents username/password authentication rather than a delegated callback; Sched-hosted social sign-in does not by itself authorize AI ICON's server. Do not collect, transmit, or store attendee Sched passwords.
- [ ] Explore a saved personalized schedule: retain the attendee's recommended/selected session IDs securely, provide a private, unguessable return link (no sensitive details in the URL), and optionally email that link only at their request. Define expiration, minimal data retention, and preview-only testing. Allow the attendee to resume before or after registering without redoing the assessment.
- [ ] Explore an explicit "Add My Schedule to Sched" action after verified Sched registration/authorization; revalidate current session existence, ticket eligibility, capacity/waitlists and overlaps, preserve existing attendee selections, and require review/confirmation before changing their official schedule. If no supported authentication handoff exists, use direct links to the current selected workshops and let Sched handle login/enrollment. Decide with RJ whether this is needed for launch or a follow-on enhancement.

### Completed -- Dec 21 review and integration

- [x] done: Refine assessment into a progressive, less overwhelming experience; use attendee-friendly AI tool language and include building apps with AI.
- [x] done: Include ticket selection when applicable and recommend an upgrade with a reason where appropriate; refine the results hierarchy, Premier ICON callout, green selection states, lock-out/upgrade recommendations and ICON session styling.
- [x] done: Create review branches for panel > panel and embedded assessment > panel; choose the embedded assessment (Branch 2), discontinue work on Branch 1.
- [x] done: Publish shareable, non-indexed Deploy Previews for review; preserve existing production site.
- [x] done: Implement assessment scroll-position fix on Branch 2; final regression test remains open above.
- [x] done: Update the Premier ICON card (two private 90-minute workshops; book two Premier trainers or the same trainer twice) and ICON-only workshop bullet; deploy these approved ticket-tier changes to production on Dec 21.
- [x] done: Implement learning-track descriptions and levels, sponsor tier layout, Why Attend paragraph, webinar banner and footer hashtag on Branch 2 (not yet merged to production).
- [x] done: Build trainer directory and shared assessment/schedule data structure; connect Sched API using Functions-scoped Deploy Preview secrets.
- [x] done: Verify authenticated Sched API access; confirm initial CSV export returned 30 public sessions (24 GA, 6 ICON), seven secret volunteer sessions excluded, and 13 associated trainers. These were validation-time counts, not permanent targets.
- [x] done: Build verified CSV visibility + JSON stable-ID join, custom track/interest/tool mapping, trainer photo URL handling, direct session links, isolated deploy cache and protected refresh. Local tests passed.
- [x] done: Enable Branch 2 live-feed endpoint and preview-only switch; deploy ready. Actual cache population and end-to-end verification are still open above.


## 11/18/26 Email -- AIICON 2027 | Travel & Accommodations

**Venue:** Killeen Civic & Conference Center (KCCC)
3601 S. W.S. Young Drive, Killeen, TX 76542

### Hotels

- [x] done: Courtyard by Marriott Killeen
	- **Address:** 1721 E. Central Texas Expressway (US 190), Killeen, TX 76541
	- **Booking Link:** https://app.marriott.com/resview2?id=1793725492526&key=GRP&app=resvlink
	- **Booking Code:** Direct group reservation link
	- **Distance to KCCC:** ~1.4 miles / 4 min driving
	- **Distance to GRK:** 10.0 miles (hotel-reported)

- [x] done: Hawthorn Extended Stay by Wyndham (formerly Shilo Inn)
	- **Booking Link:** https://www.wyndhamhotels.com/hawthorn-extended-stay/killeen-texas/hawthorn-extended-stay-killeen/overview?checkInDate=02/08/2027&checkOutDate=02/10/2027&groupCode=020827AII
	- **Booking Code:** 020827AII
	- **Group Name:** AIICON
	- **Phone:** 254-699-0999
	- **Distance to KCCC:** ~0.2 miles / 4 min walking

- [x] done: Hampton Inn Harker Heights
	- **Booking Link:** https://www.hilton.com/en/book/reservation/rooms/?ctyhocn=ILEHXHX&arrivalDate=2027-02-08&departureDate=2027-02-10&groupCode=aic&room1NumAdults=1
	- **Booking Code:** AIC
	- **Distance to KCCC:** ~5.8 miles / 9 min driving

### Airports

- [x] done: Add Killeen Regional Airport (GRK)
	- **Distance to KCCC:** ~9–11 miles / 15–20 min driving (area estimate)

- [x] done: Add Austin-Bergstrom International Airport (AUS)
	- **Distance to KCCC:** ~76–80 miles / 1 hr 20–30 min driving (area estimate)




## 11/03/26 Chat
- [x] done: remove "prior seating..." from the midle tier
- [x] done: updated schedule page consistent with evthing else

## 10/27/26 Email
- [x] done: The Link Preview Image to be updated as it has the old dates and Temple as the location.
- [x] done: "Get in Touch.  Reach the Right Team" section, under the input of contact info, add the following:  Help educators, professionals, and students build real-world AI skills.  Submit Your Trainer Application: https://forms.gle/Twdk3Hv44gdviaCD8
- [x] done: Update to the "Pick Your Access Level". Take away the word "Tier" after ICON and Premier ICON
- [x] done: General Admission - Add Access to Digital Playground
- [x] done: ICON - update description:  Premier Access.  Everything in General Admission, plus exclusive access to Masterclass, catered networking events, and leadership discussions.


## 10/15/26 Mtg
- [x] done: Update dark mode on the partners section
- [x] done: general policies page (?) -- also consider sales are non-transferrable update


# AI ICON Website Revision Checklist
> [!CAUTION]
> **CRITICAL SPONSOR COMPLIANCE NOTICE:** Under no circumstances should Navy Federal (NavyFed) be listed, badged, or referenced anywhere in the sponsor carousel, partner logos, or site footer assets.

## 🌅 Phase 1: Header, Hero & Core Branding Layout
- [x] done: 1. Remove the picture carousel background and replace it with a solid white background.
  - *Note: Use solid white `#FFFFFF` across the full container. Ensure high-contrast readability for overlay text.*
- [x] done: 2. For the homepage index refresh logo, increase the font size for "AI & Innovation Conference".
  - *Note: Check legibility scaling across desktop, tablet, and mobile layouts.*
- [x] done: 3. Remove the black background from the AI ICON mascot image to make it stand out.
  - *Note: Deliver as a transparent PNG / SVG clipping path.*
- [x] done: 4. Remove the black strip behind the "500+", "15+", and "10+" sections so the three boxes appear to float.
  - *Note: Add clean drop-shadows or border cards to the three cards over the base background.*

## 🛠️ Phase 2: Content Modules, Media & Grid Alignment
- [x] done: 5. In the "AI Look Bank" section, change "LOOKS" so it is no longer capitalized.
  - *Note: Update heading and body copy formatting cleanly to sentence/title case ("AI Look Bank" or "Look").*
- [x] done: 6. Convert the three static images into a carousel and allow for additional images.
  - *Note: Ensure it is touch-friendly with left/right navigation arrows, dot indicators, and modular code/CMS compatibility.*
- [x] done: 9. In the START/APPLY/BUILD section, have two pictures to align with the three boxes, and fix the line alignment on the BUILD box to match START and APPLY.
  - *Note: Correct the structural box line alignment and vertical top/bottom baseline padding on the BUILD card.*

## 💳 Phase 3: Pricing, Lead Generation & Conversion Features
- [x] done: 7. Under "Pick Your Access Level", remove the text: "Higher tiers add Day One access and one-on-one implemetnation time."
- [x] done: 8. Update pricing display: strike out \$399 for General Admission, \$699 for ICON Tier, and \$999 for Premier ICON Tier.
  - *Note: Visibly display the original rate with a strikethrough next to the active price. (Check doc spec if GA active tier math matches `$499 $249`).*
- [x] done: 10. Add a skill assessment (Beginner, Intermediate, Advanced) and integrate Google Analytics and FB pixel for ad retargeting.
  - *Note: Integrate Google Analytics (GA4) and Facebook (Meta) Pixel specifically for assessment completion tracking.*
- [x] done: 11. In the "Reach the Right Team" section, set all fields as required, add a CAPTCHA, and add a "Partner" button that routes to partnership@aiicon.org.
  - *Note: Use Google reCAPTCHA v3 or Cloudflare Turnstile. Configure the button link as `mailto:partnership@aiicon.org`.*

## 🌐 Phase 4: Navigation, Social, Footer & Accessibility QA
- [x] done: 12. Remove all em dashes across the site.
  - *Note: Sweep all page templates, headings, paragraphs, and metadata. Replace with hyphens, colons, commas, or periods.*
- [x] done: 13. Update the location to: Killeen Civic & Conference Center.
  - *Note: Update footers, maps, and schema data strings to `Killeen Civic & Conference Center (Killeen, Texas)`.*
- [x] done: 14. Ensure all social media icons link to the correct AI ICON pages and add any missing channels.
  - *Note: Verify Facebook, LinkedIn, Instagram, and TikTok icons are styled and open in new tabs (`target="_blank" rel="noopener"`).*
- [x] done: 15. Add a scroll-to-top button while scrolling, as well as a "Back to Top" button at the bottom of the page.
  - *Note: Set floating button to trigger past 300px. Use smooth scroll behavior (`window.scrollTo({ top: 0, behavior: 'smooth' })`).*
- [x] done: 16. Review the site in dark/night view after these changes to ensure visibility.
  - *Note: Ensure the text contrast against the white hero transition meets WCAG AA standards. Audit borders on floating elements.*
- [x] done: 17. Add a scrolling logo bar right above the footer using the assets in the "logo" folder on the Marketing drive.
  - *Note: Configure an infinite horizontal scrolling marquee animation. Verify NavyFed is omitted from the file list.*
