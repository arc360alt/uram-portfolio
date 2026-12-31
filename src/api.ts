import { config } from "./config";

export interface Profile {
  username: string;
  display_name: string;
  bio: string;
  pronouns: string | null;
  location: string | null;
  occupation: string | null;
  birthday: string | null;
  timezone: string | null;
  created_at: string;
  names: { name: string }[];
  flags: { flag_name: string }[];
  links: { link_label: string; link_url: string }[];
  custom_fields: { field_name: string; entries: { value: string }[] }[];
}

export interface User {
  followers: number;
  public_repos: number;
  created_at: string;
}

export interface Repo {
  name: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  fork: boolean;
  archived: boolean;
  pushed_at: string;
  html_url: string;
  homepage: string | null;
}

export interface GitHubEvent {
  type: string;
  repo: string;
  created_at: string;
  action: string | null;
  refType: string | null;
}

export interface Contributions {
  total: number;
  days: { date: string; count: number; level: number }[];
}

export interface Snapshot {
  savedAt: string;
  profile: Profile;
  user: User;
  repos: Repo[];
  events: GitHubEvent[];
  contributions: Contributions;
}

/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw API JSON, narrowed below */
type Raw = any;

async function getJson(url: string, headers?: HeadersInit): Promise<Raw> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`${url} responded ${res.status}`);
  return res.json();
}

const GH = `https://api.github.com/users/${config.githubUser}`;

export async function fetchUser(headers?: HeadersInit): Promise<User> {
  const u = await getJson(GH, headers);
  return { followers: u.followers, public_repos: u.public_repos, created_at: u.created_at };
}

export async function fetchRepos(headers?: HeadersInit): Promise<Repo[]> {
  const all: Repo[] = [];
  for (let page = 1; ; page++) {
    const batch: Raw[] = await getJson(`${GH}/repos?per_page=100&sort=pushed&page=${page}`, headers);
    for (const r of batch) {
      all.push({
        name: r.name,
        description: r.description,
        language: r.language,
        stargazers_count: r.stargazers_count,
        fork: r.fork,
        archived: r.archived,
        pushed_at: r.pushed_at,
        html_url: r.html_url,
        homepage: r.homepage,
      });
    }
    if (batch.length < 100) return all;
  }
}

export async function fetchEvents(headers?: HeadersInit): Promise<GitHubEvent[]> {
  const events: Raw[] = await getJson(`${GH}/events/public?per_page=100`, headers);
  return events.map((e) => ({
    type: e.type,
    repo: e.repo.name,
    created_at: e.created_at,
    action: e.payload?.action ?? null,
    refType: e.payload?.ref_type ?? null,
  }));
}

/** GitHub only exposes the contribution calendar to signed-in API calls, so this uses a public mirror. */
export async function fetchContributions(): Promise<Contributions> {
  const c = await getJson(`https://github-contributions-api.jogruber.de/v4/${config.githubUser}?y=last`);
  return { total: c.total.lastYear, days: c.contributions };
}

export async function fetchProfile(url = "/api/pronouns"): Promise<Profile> {
  const p = await getJson(url);
  if (typeof p?.username !== "string") throw new Error("Unexpected pronouns.sbs response");
  return {
    username: p.username,
    display_name: p.display_name || p.username,
    bio: p.bio ?? "",
    pronouns: p.pronouns,
    location: p.location,
    occupation: p.occupation,
    // Dropped here so a hidden birthday never lands in the published snapshot either.
    birthday: config.hiddenFacts.includes("birthday") ? null : p.birthday,
    timezone: p.timezone,
    created_at: p.created_at,
    names: (p.names ?? []).map((n: Raw) => ({ name: n.name })),
    flags: (p.flags ?? []).map((f: Raw) => ({ flag_name: f.flag_name })),
    links: (p.links ?? []).map((l: Raw) => ({ link_label: l.link_label, link_url: l.link_url })),
    custom_fields: (p.custom_fields ?? []).map((f: Raw) => ({
      field_name: f.field_name,
      entries: (f.entries ?? []).map((e: Raw) => ({ value: e.value })),
    })),
  };
}

const CACHE_MS = 10 * 60_000;

/** GitHub allows 60 anonymous requests an hour per visitor, so reloads reuse recent answers. */
export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const id = `uram:v1:${key}`;
  try {
    const hit = JSON.parse(sessionStorage.getItem(id) ?? "null");
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.data as T;
  } catch {
    /* storage blocked or corrupt: just fetch */
  }
  const data = await load();
  try {
    sessionStorage.setItem(id, JSON.stringify({ at: Date.now(), data }));
  } catch {
    /* storage blocked or full */
  }
  return data;
}
