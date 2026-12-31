// Refreshes the bundled fallback data: bun run sync
// Set GITHUB_TOKEN to lift GitHub's 60 requests/hour limit (optional).
import { fetchContributions, fetchEvents, fetchProfile, fetchRepos, fetchUser, type Snapshot } from "../src/api";
import { config } from "../src/config";

const token = process.env.GITHUB_TOKEN;
const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

const [profile, user, repos, events, contributions] = await Promise.all([
  fetchProfile(`https://www.pronouns.sbs/api/users/${config.pronounsUser}`),
  fetchUser(headers),
  fetchRepos(headers),
  fetchEvents(headers),
  fetchContributions(),
]);

const snapshot: Snapshot = { savedAt: new Date().toISOString(), profile, user, repos, events, contributions };
await Bun.write(new URL("../src/data/snapshot.json", import.meta.url), JSON.stringify(snapshot, null, 1) + "\n");
console.log(`Saved ${repos.length} repos, ${events.length} events, ${contributions.total} contributions.`);
