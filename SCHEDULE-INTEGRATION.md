# AI ICON 2027 schedule review
This branch preserves the existing static website and adds the approved schedule builder and trainer directory. The December 11 preview snapshot is the data source for this review. It is not the official Sched schedule.

## Before enabling live synchronization
Confirm API access and validate actual Sched responses, published/secret flags, ticket tags, speaker records, session URLs and time zones. Set SCHED_API_KEY and AIICON_REFRESH_TOKEN as server-only Netlify secrets; use a context-specific cache key. Set aiicon-schedule/config.json liveEndpoint to /.netlify/functions/aiicon-schedule only when the cache and endpoint have been verified. The existing normalization, hourly refresh and protected manual refresh functions are provided for that next step. Do not put credentials in Git.

Run npm test to check the recommendation engine, access, non-overlap, alternatives and normalization.
