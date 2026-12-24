# T08: Deploy, demo, write-ups, submission

**Where:** all · **Agent:** any, plus Alex for the video and the submission form · **Status:** prepared Dec 21 on `t08-ship`; deploy, video and submission are Alex's · **Window:** Jan 9-12; submission closes **Jan 12, 2027, 11:00 am PT**

## Goal
Everything the judges need, working from a link with no setup: a hosted app, a video under 3 minutes, a methodology write-up, and the workflow story for the bonus prize.

## Read first
- Devpost rules: https://cloud9.devpost.com/rules (re-check the submission list before submitting)
- `docs/STATUS.md` (open questions), `METHODOLOGY.md`, `BUILD_LOG.md`, `README.md`

## What the submission needs (from the Devpost page, Dec 2026)
- Public repo with source, run instructions, a LICENSE at the root; `.idea` and `.junie` committed (both are)
- Working project: a hosted demo link
- Text description: features, and which JetBrains tools were used for what
- Methodology write-up
- Demo video, up to 3 minutes, public on YouTube
- Optional: Best AI-Powered Workflow Story ($1,000), a written case study or short video with its own URL

## Build
1. **Decide the open questions** in STATUS first: tldraw key (hobby or 100-day trial) and whether live mode is in the video.
2. **Deploy.** Static build (`pnpm build`, output `apps/web/dist`) to Vercel or Netlify, with `VITE_TLDRAW_LICENSE_KEY` set there, not in git. Check on the deployed URL in a fresh browser profile: icons load from Data Dragon, bundles load, nothing in the console. Only aggregate bundles ship (`pnpm check-data`).
3. **First run.** A judge must not land on an empty canvas. On first visit (nothing saved), offer "Load the Cloud9 example": the Lab example canvas from T04, a Bo3 series vs a real LCS opponent with game 1 recorded, and a promoted playbook for game 2. Built from the JSON import (T05), so it's one file in the repo.
4. **Video (Alex).** Script around the night-before story: Lab sketch, reading, Promote, series budget, live mode for game 2 (if decided). Record, cut to under 3:00, upload to YouTube as public.
5. **Write-ups.**
   - `METHODOLOGY.md`: fill "How we built it" from `BUILD_LOG.md` and "Limitations" (inferred roles, thin per-team samples, 2026 data only for LEC and LCS, top/bot role swaps about 5%).
   - `README.md`: replace "Scaffold in place" with what it does, the demo link, the video link, screenshots.
   - Devpost text description: features plus the JetBrains tools table (WebStorm, PyCharm, DataGrip, Junie, Air), each with what it did.
   - Bonus: a short case study (repo section or blog post) built from `BUILD_LOG.md`: the agent workflow, the skills and STATUS system, what agents got wrong and how it was caught.
6. **Submit** on Devpost by Jan 11 if possible, leaving a day of margin.

## Done when
- [ ] Demo URL works in a fresh browser with no console errors, and the example loads
- [ ] Video public, under 3:00
- [ ] METHODOLOGY, README and the bonus write-up done; repo public with LICENSE
- [ ] Submitted on Devpost, confirmation saved
- [ ] `BUILD_LOG.md` entry and `docs/STATUS.md` updated

## As built (Dec 21)

- **First run:** `FirstRun.tsx` offers "Load the example" while nothing has been made; dismissing is remembered. The example is `apps/web/public/example/draftgraph-example.json` (28 KB): the Lab example canvas plus a Bo3 against Team Liquid, game 1 won, game 2 lost, game 3 with a promoted playbook. It's made by driving the real app and exporting: `scripts/make_example.py` (instructions at its top); regenerate it if the store format changes. An import now ends with the canvas zoomed to fit.
- **Deploy:** `vercel.json` (and `netlify.toml` as an alternative); steps and a post-deploy checklist in `docs/submission/DEPLOY.md`. A clean clone installs and builds with `pnpm build` into `apps/web/dist`.
- **Write-ups:** `METHODOLOGY.md` (approach, how we built it, limitations), `README.md`, and drafts in `docs/submission/`: `devpost-description.md`, `video-script.md`, `workflow-story.md`. **[Alex]** marks what only Alex can write.
- **Checked:** 9 browser checks of the first visit (offer, load, Lab, Planner at 1-1, game 3 locks, playbook tree, live draft, no offer after reload), and the 35 earlier checks still pass with the offer in place.

## Left for Alex
1. Decide the tldraw key (hobby or trial), deploy, and run the checklist in `DEPLOY.md`.
2. Fill the **[Alex]** parts of the Devpost text and the workflow story, especially how you used the JetBrains IDEs and Junie yourself.
3. Record the video from `video-script.md`, upload it publicly, and put both links in the README.
4. Submit on Devpost by Jan 11.
