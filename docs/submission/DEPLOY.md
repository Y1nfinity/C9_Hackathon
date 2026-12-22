# Deploying the demo

The app is a static site: no server, no accounts. `pnpm build` writes it to `apps/web/dist`, including the aggregate stats bundles and the first-run example. Nothing licensed ships (`pnpm check-data`).

## Before deploying: the tldraw key

tldraw needs no key in development, but a deployed site shows "Get a license for production" without one. Options (open question in `docs/STATUS.md`):

- **Hobby key** (free; shows a "made with tldraw" watermark): https://tldraw.dev/get-a-license/hobby. Read its terms first: the question is whether a hackathon entry with cash prizes counts as hobby use.
- **Trial key** (100 days, no watermark): from tldraw.dev. Lasts past the Feb 2027 judging window if taken in January.

Put the key in the host's environment settings as `VITE_TLDRAW_LICENSE_KEY`. Never commit it (`.env` is git-ignored; only `.env.example` is tracked).

## Vercel (recommended; `vercel.json` is ready)

1. vercel.com → Add New → Project → import `Y1nfinity/C9_Hackathon`.
2. Root directory: the repo root. Vercel reads `vercel.json` (pnpm install, `pnpm build`, output `apps/web/dist`) and Node 22 from `package.json`.
3. Environment Variables: `VITE_TLDRAW_LICENSE_KEY` = your key, for Production.
4. Deploy. Production branch: `main`, so merge T05-T08 first.

Netlify works the same way with `netlify.toml`.

## Check the deployed site (fresh browser profile or a private window)

- [ ] The first-run offer appears; "Load the example" fills the Lab and the Planner (Cloud9 vs Team Liquid, 1-1).
- [ ] Champion icons load (Riot Data Dragon) and no tldraw license notice shows.
- [ ] Planner: game 3's playbook opens as a tree; "Start live draft" works by keyboard.
- [ ] Reload keeps everything; Export downloads a file.
- [ ] No red errors in the browser console.
