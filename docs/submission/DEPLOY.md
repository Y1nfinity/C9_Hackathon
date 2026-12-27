# Deploying the demo

The app is a static site: no server, no accounts. `pnpm build` writes it to `apps/web/dist`, including the aggregate stats bundles, the first-run example and the fonts. Nothing licensed ships (`pnpm check-data`). Target address: **https://draftgraph.vercel.app**.

## 1. Get everything onto `main`

Vercel builds the production site from `main`, and every merge to `main` redeploys it.

1. Commit or stash any local edits on your current branch.
2. Push the branches in order: `t11-readouts`, `t12-review`, `t13-polish`, `t14-compliance`, `t15-voice-brand`. Each one is stacked on the one before.
3. Merge their pull requests in that order. Or open one pull request from `t15-voice-brand` into `main`, which carries all of them at once.

## 2. Create the Vercel project and claim the name

1. Sign in at vercel.com with GitHub. The free Hobby plan is enough; it's for non-commercial use, which a hackathon entry is.
2. **Add New → Project → Import** `Y1nfinity/C9_Hackathon`. Allow the Vercel GitHub app access to that repository when asked.
3. **Project Name: `draftgraph`.** The name becomes the address: `draftgraph.vercel.app`. If it's taken, Vercel adds a suffix; pick another name, such as `draftgraph-c9`.
4. Root Directory: the repo root (`./`). Leave the build settings alone: `vercel.json` sets them, and Node 22 comes from `package.json`. Vercel's import screen detects the Python folder and asks for a services config; `vercel.json` already has one with a single service, `web` (pnpm install, `pnpm build`, output `apps/web/dist`), and one catch-all rewrite to it. The pipeline is deliberately not a service: it's a local batch job over the licensed data, and its aggregate output is already committed under `apps/web/public/bundles`.
5. **Deploy.** The first deploy has no tldraw key yet, so the Lab won't work in production. That's expected: this step only claims the address and proves the build.
6. Check **Settings → Domains** shows `draftgraph.vercel.app`.

## 3. Get the tldraw licence key

tldraw needs a key in production and none in development. Keys are tied to a domain, so do this after step 2.

1. **Hobby licence** (free, non-commercial, shows a "made with tldraw" watermark, approved by tldraw): https://tldraw.dev/get-a-license/hobby. Domain: `draftgraph.vercel.app`. Suggested description: "Student entry in the Cloud9 x JetBrains Sky's the Limit hackathon. Free, non-commercial, open-source repo, no revenue. A draft-preparation tool for League of Legends coaches."
2. **Trial key** the same day, as a backup while the hobby request is reviewed. Free, 100 days, sent by email immediately, one per project. From the trial form linked on https://tldraw.dev/pricing. A trial taken now lasts until early April, past judging (Jan 27 - Feb 3).
3. Use whichever key arrives first. When the hobby key arrives, swap it in (step 4) and redeploy.

## 4. Add the key and redeploy

1. Vercel → the project → **Settings → Environment Variables**. Add `VITE_TLDRAW_LICENSE_KEY` = your key, for **Production**. Never commit it (`.env` is git-ignored; only `.env.example` is tracked). The key ends up in the public page anyway, which tldraw allows.
2. Vite builds the key into the page, so a running deployment doesn't pick it up. Go to **Deployments**, open the latest, choose **Redeploy**.

## 5. Make sure judges can open it

- **Settings → Deployment Protection:** the production address must open without a Vercel login. The default protection covers preview links only. Check anyway in a private window while signed out.
- Leave the project up through judging and winner announcements (Feb 8). After that, delete it or turn it off: the GRID data licence covers the hackathon only.

## 6. Check the deployed site (private window)

- [ ] The first-run offer appears; "Load the example" fills the Lab and the Planner (Cloud9 vs Team Liquid, 1-1).
- [ ] Champion icons load (Riot Data Dragon), and no "Get a license for production" notice shows. A "made with tldraw" watermark with a hobby key is expected.
- [ ] Planner: game 3's playbook opens as a tree; "Start live draft" works by keyboard; the Review tab appears after the game.
- [ ] Scouting opens on Team Liquid; Share produces a link that opens read-only in another private window.
- [ ] Reload keeps everything; Back up → Download backup gives a file.
- [ ] No red errors in the browser console (F12).

## 7. Put the link everywhere

- README: the **Demo** line at the top.
- GitHub: the repository's **About → Website** field.
- Devpost: the demo link field on the submission form.

Netlify works the same way with `netlify.toml`, if Vercel is ever a problem.
