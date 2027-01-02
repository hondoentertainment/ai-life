# AI Life

Decide what to do today, look back in the evening, and see your week.

- **Today:** set your energy, mood and free time. The app puts your tasks in order, says why each one is where it is, and plans only what fits. Two short questions close the day.
- **Timer:** time a task, or type in what it took. After two timings of the same task, three in an area or five in all, the plan uses the time things really take you instead of your guess.
- **Week:** tasks done, time per area, average energy and mood, what you wrote, and a few suggestions. You can page back to earlier weeks.
- **System map:** the original coverage tracker for the tools behind the system, with status, self-ratings and gaps. Its project list is a snapshot from March 23, 2026.

Everything stays in this browser. There is no account and no server. **Export** saves one file with your log and the map, and **Import JSON** brings it back or moves it to another device.

The order comes from plain rules (due dates, effort against energy, areas you have not touched lately), not from an AI model. They are in [`src/daily/daily.ts`](src/daily/daily.ts).

## Local development

```bash
npm install
npm run dev
```

```bash
npm run build
npm run preview
```

```bash
npm run test:unit
npm run test:e2e   # set CHROMIUM_PATH to use a Chrome you already have
```

## GitHub Pages

The repo includes [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml). After the first push to `main`:

1. Open **Settings → Pages** on GitHub.
2. Under **Build and deployment**, set **Source** to **GitHub Actions** (not “Deploy from a branch”).

The workflow builds with `GITHUB_PAGES_BASE=/ai-life/` so assets load correctly at:

**https://hondoentertainment.github.io/ai-life/**

(If you rename the repository, the workflow uses `github.event.repository.name` automatically; the site URL path matches the repo name.)

## Vercel

The project is linked to Vercel with [`vercel.json`](vercel.json) (Vite build → `dist`, SPA rewrite). Production:

**https://ai-life-nu.vercel.app**

Pushes to the connected GitHub repo deploy automatically. Local CLI: `npx vercel` (preview) or `npx vercel deploy --prod`.

## Tech stack

React 19, TypeScript, Vite 8.
