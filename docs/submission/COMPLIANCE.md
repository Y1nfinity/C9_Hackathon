# Compliance checklist (official rules, checked Dec 26)

Sources: https://cloud9.devpost.com/rules, https://cloud9.devpost.com/details/submission-specifics,
Riot's developer policies, and the GRID license summary in `.agents/skills/grid-data/SKILL.md`.
"Done" items were verified on the date above; re-check the open ones before submitting.

| Rule | Status | Evidence or what's left |
| --- | --- | --- |
| Category: enter exactly one | Category 2 (LoL macro scouting and draft management), Modular Draft Organizer with Fearless | Select it on the form |
| Built or significantly updated in the period (from Nov 17, 2026) | Done | First commit Nov 27, 2026 |
| Uses at least one JetBrains tool, "reasonably applied" (pass/fail stage) | **Weakest point** | `.idea/` committed; METHODOLOGY tool table. Every claim there must be true. Do real Junie and IDE work and log it (`BUILD_LOG.md`, `Agent: Junie (...)`); commit `.junie/` |
| Public repo with all source, assets, run instructions | Done | github.com/Y1nfinity/C9_Hackathon is public; README Setup |
| Open source license visible in the About section | Done | MIT, detected by GitHub |
| Working demo link, free and unrestricted through judging (Jan 27 - Feb 3) | **Open** | Deploy (`docs/submission/DEPLOY.md`). Needs the tldraw licence key decision: production use needs a key under tldraw's licence |
| Installs and runs consistently; works as shown | Open | Try-out on the deployed build; video shows only what the build does |
| Text description: features and JetBrains tools, what each did | Draft, **out of date** | `docs/submission/devpost-description.md` lacks T10-T13 |
| Methodology write-up | Draft, out of date | `METHODOLOGY.md` lacks T10-T13 |
| Demo video: under 3:00, public YouTube, target device, no unlicensed music or third-party trademarks | Open | `docs/submission/video-script.md` (checks at the end) |
| English | Done | All materials |
| Third-party SDKs, APIs and data used within their terms | Done, one open | GRID: no raw or per-game data committed or shipped (`pnpm check-data`; example drafts are invented, checked against all 1,737 GRID games). Riot: notice shown in the app and README; Data Dragon is an approved asset source. tldraw: licence key (above). Apache-2.0 skills credited in README |
| Riot policies: notice visible to players | Done | `LegalNote` in the first-run dialog, Planner sidebar and shared view |
| Original work, solely owned | Done | Your repo; AI assistance isn't restricted by the rules |
| No support or contracts from Cloud9, Devpost, JetBrains or GRID | Done | None |
| Bonus (optional): direct URL to a write-up of JetBrains IDE / Junie / Air use | Draft | `docs/submission/workflow-story.md`. It's judged on how clearly it shows JetBrains tools, and today it mostly tells the agent-workflow story: add the Junie and IDE work |
| After submission | Note | Only infringing or personal material may be changed after Jan 12, 11:00 am PT. GRID data use is limited to the hackathon: take the deployed site down after winners are announced (Feb 8) |
