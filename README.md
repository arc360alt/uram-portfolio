# uram-portfolio

Portfolio built with TypeScript, Vite and Bun. No framework; the UI uses [Material Web](https://github.com/material-components/material-web) components.

```sh
bun install
bun run dev      # local dev server
bun run build    # type-check and build to dist/
bun run theme    # rebuild the color scheme from the images
bun run sync     # refresh the saved fallback data
```

## Where the content comes from

- **pronouns.sbs**: name, bio, pronouns, facts, flags, links, known languages, PC setup. Edit the profile there and the site follows.
- **GitHub API**: repos, languages, stars, followers, recent activity.
- **github-contributions-api.jogruber.de**: the contribution calendar, which GitHub's API doesn't offer without a login.

All of it loads live in the visitor's browser. GitHub data is cached for 10 minutes. If a source is down or rate-limited, the page uses `src/data/snapshot.json`.

pronouns.sbs sends no CORS headers, so the profile is requested through `/api/pronouns`. Vite proxies that locally and `vercel.json` does it on Vercel. On another host, add the same rewrite, or the page will use the saved profile.

## Hosting on GitHub Pages

`.github/workflows/pages.yml` builds the site and pushes it to the `gh-pages` branch on every push to `main`, every 6 hours, and when run by hand from the Actions tab. After the first run, go to Settings > Pages, choose **Deploy from a branch**, then `gh-pages` and `/ (root)`.

Pages can't proxy pronouns.sbs, so there the profile comes from the latest build instead of loading live. GitHub data is still live.

The images in `src/assets` are copies; replace the files to change them, then run `bun run theme`. Hide facts or repos, or rename labels, in `src/config.ts`. Don't edit `snapshot.json` by hand: live data replaces it, and `bun run sync` overwrites it.
