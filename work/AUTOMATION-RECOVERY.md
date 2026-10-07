# Market monitor automation recovery — 2026-10-07

## Entry points

Run from the dashboard workspace, not the newly created scheduled-chat directory.

- 07:55 Asia/Seoul: `node work/automated-refresh.mjs --mode=morning`
- 15:55 Asia/Seoul: `node work/automated-refresh.mjs --mode=afternoon`
- Manual full collection: `node work/automated-refresh.mjs --mode=full`
- 08:40 research: retrieve new Gmail raw messages using the connector, then run `work/import-research-original.py` with the bundled Python runtime.
- Build from the `site` directory: `node build.cjs`.

The runner does not send messages, fetch Gmail, trigger schedules, or deploy. It independently collects and composes sections. Scheduling and deployment remain separate steps in the existing app automations. Failed sections retain their verified prior snapshots and real observation dates. The 88% coverage rule remains enforced.

## Receipts

- `runtime-market-bot/report-data/automated-refresh-status.json`: collection results, original observation dates, and composition result. Composition is not deployment.
- `research-import-status.json`: accepted/rejected mail counts and filenames. Invalid messages never receive an invented report date.

## Unresolved deployment boundary

The source helper's hidden credential stdin call was denied on 2026-10-07 with `approval required by policy, but AskForApproval::Granular.sandbox_approval is false`, even after explicit network and deployment `.git` write permission grants. No new hosted deployment was made during this repair. Do not route credentials through files, arguments, or another mechanism to circumvent this denial.

Resume through the supported Sites source workflow only when the session can authorize it. Obtain a new short-lived source credential; never reuse an old token or store credentials in this document. Preserve the public audience. Only a successful native deployment response proves publication; a local build does not.

Full unattended readiness remains unverified until a fresh scheduled execution can obtain required source/network permissions, collect data, publish, and verify the deployment without intervention. Existing schedules remain enabled with Luna low. Do not create duplicate schedules.
