# Scheduled monitoring operations

## Current manual-refresh procedure (2026-09-15)

The original site/.git directory rejected writes even after a scoped permission grant. The validated deployment checkout is now work/publish-research-sep15, for the same Site and source repository. Source edits still live in site/. Before a later publish, inspect both states and carry current site changes into the deployment checkout without overwriting unrelated changes. Never change filesystem ACLs or delete the original repository metadata to resolve this issue. The September 15 research and flow deployments succeeded from the deployment checkout.

Manual dashboard refresh runs `node work/manual-refresh.mjs`, then `node work/sync-dashboard.cjs`, then builds from the site folder and publishes the validated result. Do not invoke pipeline jobs, schedule.mjs, automation runs, or delivery commands for a manual request. Existing recurring jobs remain unchanged. The preparation and delivery examples below describe scheduled operations only.

Current thresholds: Korea KRW 500 billion; all other supported markets KRW 5 trillion. Taiwan excluded. Pullbacks require 1–5 actual trading sessions after the latest 52-week high and a negative correction. Keep them in the separate pullback tab. Do not substitute calendar days.

Gmail research uses original titles and research bodies, without summaries; follow RESEARCH-UPDATE.md. Dashboard heartbeat remains at 07:55 and 15:55 KST. Mailbox and data collection failures preserve prior verified data and its actual dates.

Workspace: C:/Users/an937/Documents/Codex/2026-09-09/https-global-52-week-highs-paullee0618-3
Bot: C:/Users/an937/market-bot/integrated
Runtime: C:/Users/an937/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe
Site checkout: workspace/site
Site project: appgprj_6aa0fc8845888191a188bdf4000375e6
Site URL: https://global-highs-tracker-copy.hangkicoin.chatgpt.site

The Telegram bot now owns scheduled delivery at 07:45 and 15:40 Asia/Seoul, using schedule.mjs. Morning price prefetch begins at 06:10. Codex heartbeat 7 is paused pending dashboard publication approval. Do not create duplicate Telegram delivery schedules. Never create a duplicate scheduler. Never run getUpdates from another process or delete the webhook to test sending.

Morning preparation: node BOT/pipeline.mjs --job=morning
Korea preparation: node BOT/pipeline.mjs --job=kr
Export allowlisted public report data: node BOT/export-dashboard.mjs SITE
Build from SITE cwd: node build.cjs
Read the Sites skills and publish the validated static build through the existing Site. Do not change access. Never copy .env, kis-demo-token.json, logs, telegram offsets or full report-data directories to the Site.
After successful publication, deliver the already prepared report:
node BOT/pipeline.mjs --job=morning --deliver
or node BOT/pipeline.mjs --job=kr --deliver

The pipeline uses per-job process locks and persistent daily delivery records. An uncertain Telegram send is not automatically retried, to avoid duplicates. Report an uncertain delivery for human review. Do not clear delivery state automatically.

Daily reporting uses actual observation dates; on holidays clearly retain the last trading date. Do not fabricate new highs or update dates on old datasets. Korea cap threshold is KRW 500 billion, abroad KRW 300 billion. Taiwan excluded. Korean ETFs excluded. Private-fund percentile is stock-specific net purchase/turnover compared with the prior year, minimum 200 past observations and 300 calendar days. Same price/flow date required for ranking.

The high scanner validates market coverage before replacing last-good files. On failure preserve the prior snapshot and notify the owner with the failure, without labeling old data as new. KR 15:40 always refreshes Korean prices even if morning caches exist. The report flags flows as potentially provisional/revised.

Original Python bot code is backed up under market-bot/backups/before-integration-20260909 and retired modules under market-bot/retired. bot.py is only a compatibility launcher. No Goldman Sachs, Gemini or legacy timed jobs are imported by the new bot.

Reports now render structured PNG cards via render_cards.py and sendImages. Morning: 5 image cards in an album. Korea: 3 ranked stocks per page, automatically paginated. Text is optional through /text; status/help remain text. Image generation reads only report JSON locally. Uncertain image delivery is recorded before the network request and is not automatically retried. The 2026-09-09 requested six-image test succeeded; routine jobs resume next day.

2026-09-10: Unified dashboard deployed successfully to the existing shared Site. Existing audience authorized by the user's repeated integration instruction. Heartbeat 7 now synchronizes the dashboard daily at 07:55 KST via work/sync-dashboard.cjs, which reads bot report data without modifying the bot folder. Telegram remains owned by the local bot. Outlook ingestion remains unconnected and excluded from publication.
