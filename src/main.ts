import "@fontsource-variable/unbounded";
import "@fontsource-variable/figtree";
import "./material";
import "./theme.css";
import "./style.css";
import {
  cached, fetchContributions, fetchEvents, fetchProfile, fetchRepos, fetchUser,
  type GitHubEvent, type Profile, type Repo, type Snapshot,
} from "./api";
import { mdiGithub, mdiHeart, mdiMagnify, mdiOpenInNew, mdiPause, mdiPlay, mdiWeb } from "@mdi/js";
import type { MdFilledButton } from "@material/web/button/filled-button.js";
import type { MdOutlinedSelect } from "@material/web/select/outlined-select.js";
import type { MdSwitch } from "@material/web/switch/switch.js";
import type { MdOutlinedTextField } from "@material/web/textfield/outlined-text-field.js";
import { config, type FactKey } from "./config";
import saved from "./data/snapshot.json";
import { $, ago, calendarDate, h, icon, plural, safeUrl } from "./util";

// Paint the bundled snapshot at once, then swap in live data as it arrives.
const data: Snapshot = saved;
const OTHER = "Other";
const ALL = "all";

const controls = {
  q: $<MdOutlinedTextField>("q"),
  lang: $<MdOutlinedSelect>("lang"),
  sort: $<MdOutlinedSelect>("sort"),
  forks: $<MdSwitch>("forks"),
};

/* ---------- pronouns.sbs ---------- */

function renderProfile() {
  const p = data.profile;
  $("name").textContent = p.display_name;
  $("tagline").textContent = [`@${p.username}`, p.pronouns, p.occupation].filter(Boolean).join(", ");
  document.title = `${p.display_name} (@${p.username})`;
  $("bio").replaceChildren(...bio(config.bio.trim() || p.bio));
  $("facts").replaceChildren(...facts(p));

  for (const id of ["hero-links", "foot-links"]) {
    // The first link is the filled, high-emphasis button; the rest are tonal.
    const links: HTMLElement[] = p.links.flatMap((l, i) => {
      const href = safeUrl(l.link_url);
      if (!href) return [];
      const label = (l.link_label[0]?.toUpperCase() ?? "") + l.link_label.slice(1);
      const glyph = icon(/github\.com/.test(href) ? mdiGithub : mdiWeb, "icon");
      return [i === 0 ? h("md-filled-button", { href }, glyph, label) : h("md-filled-tonal-button", { href }, glyph, label)];
    });
    if (id === "foot-links") {
      links.push(h("md-filled-tonal-button", { href: `https://www.pronouns.sbs/@${p.username}` }, icon(mdiHeart, "icon"), "Pronouns page"));
    }
    $(id).replaceChildren(...links);
  }

  const isLang = (name: string) => /language/i.test(name);
  $("known").replaceChildren(
    ...p.custom_fields.filter((f) => isLang(f.field_name)).flatMap((f) => [
      h("h3", {}, f.field_name),
      h("ul", { class: "known" }, ...f.entries.map((e) => h("li", {}, e.value))),
    ]),
  );
  // Every other custom field becomes its own spec sheet, so new ones just show up.
  $("desk").replaceChildren(
    ...p.custom_fields.filter((f) => !isLang(f.field_name)).flatMap((f) => [
      h("h2", {}, f.field_name),
      h("dl", { class: "specs" }, ...f.entries.map((e) => {
        const i = e.value.indexOf(":");
        return i < 0
          ? h("div", {}, h("dd", {}, e.value))
          : h("div", {}, h("dt", {}, config.relabel[e.value.slice(0, i)] ?? e.value.slice(0, i)), h("dd", {}, e.value.slice(i + 1).trim()));
      })),
    ]),
  );
}

/** The bio is light markdown: "#" headings, <hr> rules and paragraphs. */
function bio(text: string): HTMLElement[] {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    if (/^<hr\s*\/?>$/i.test(line)) return h("md-divider", { role: "separator" });
    const heading = /^#+\s+(.*)/.exec(line);
    return heading ? h("h2", {}, heading[1]) : h("p", {}, line);
  });
}

function facts(p: Profile): HTMLElement[] {
  const long = { year: "numeric", month: "long", day: "numeric" } as const;
  const date = (s: string | null, order: "mdy" | "ymd") => {
    const n = s?.match(/\d+/g)?.map(Number) ?? [];
    const [y, m, d] = order === "mdy" ? [n[2], n[0], n[1]] : n;
    return y && m && d ? calendarDate(y, m, d, long) : s;
  };
  const rows: [FactKey, string, string | null][] = [
    ["names", "Names", p.names.map((n) => n.name).join(", ")],
    ["pronouns", "Pronouns", p.pronouns],
    ["occupation", "Occupation", p.occupation],
    ["location", "Location", p.location],
    ["birthday", "Birthday", date(p.birthday, "mdy")],
    ["joined", "Joined pronouns", date(p.created_at, "ymd")],
  ];
  const out = rows
    .filter(([key, , value]) => value && !config.hiddenFacts.includes(key))
    .map(([, label, value]) => h("div", {}, h("dt", {}, label), h("dd", {}, value)));
  if (p.flags.length) {
    out.push(h("div", {}, h("dt", {}, p.flags.length > 1 ? "Flags" : "Flag"),
      ...p.flags.map((f) => h("dd", { class: "flag" }, h("i", { "data-flag": f.flag_name.toLowerCase(), "aria-hidden": "true" }), f.flag_name))));
  }
  if (p.timezone) out.push(h("div", {}, h("dt", {}, "My time"), h("dd", { id: "clock" }, clock())));
  return out;
}

function clock(): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: data.profile.timezone ?? undefined, timeStyle: "medium",
    }).format(new Date());
  } catch {
    return data.profile.timezone ?? "";
  }
}

/* ---------- GitHub ---------- */

const visibleRepos = () => data.repos.filter((r) => !config.hiddenRepos.includes(r.name));

function renderStats() {
  const stars = data.repos.reduce((n, r) => n + r.stargazers_count, 0);
  const rows: [number | string, string, string?][] = [
    [data.contributions.total, "contributions in the last year"],
    [data.user.public_repos, "public repos", config.totalRepos ? `(${config.totalRepos} Total)` : undefined],
    [stars, "stars"],
    [data.user.followers, "followers"],
    [new Date(data.user.created_at).getUTCFullYear().toString(), "joined GitHub"],
  ];
  $("stats").replaceChildren(...rows.map(([n, label, extra]) =>
    h("div", {}, h("dt", {}, label, extra && h("small", {}, extra)), h("dd", {}, typeof n === "number" ? n.toLocaleString("en-US") : n))));
}

function dayLabel(d: { date: string; count: number }, opts: Intl.DateTimeFormatOptions = { month: "long", day: "numeric", year: "numeric" }) {
  const [y = 0, m = 1, day = 1] = d.date.split("-").map(Number);
  return `${plural(d.count, "contribution")} on ${calendarDate(y, m, day, opts)}`;
}

function renderCalendar() {
  const days = data.contributions.days;
  const first = days[0];
  if (!first) return;
  const grid = h("div", { class: "cells", role: "img", "aria-label": `${plural(data.contributions.total, "contribution")} in the last year. Monthly totals are in the table below.` });
  for (let i = new Date(`${first.date}T00:00Z`).getUTCDay(); i > 0; i--) grid.append(h("i", { class: "gap" }));
  days.forEach((d, i) => grid.append(h("i", { "data-l": d.level, "data-i": i })));
  const box = $("calendar");
  box.replaceChildren(grid);
  box.scrollLeft = box.scrollWidth; // newest weeks first on small screens

  const best = days.reduce((a, b) => (b.count > a.count ? b : a));
  const rest = `Busiest day: ${dayLabel(best)}`;
  $("day").textContent = rest;
  grid.onpointerover = (e) => {
    const d = days[Number((e.target as HTMLElement).dataset.i ?? NaN)];
    $("day").textContent = d ? dayLabel(d) : rest;
  };
  grid.onpointerleave = () => ($("day").textContent = rest);

  const months = new Map<string, number>();
  for (const d of days) months.set(d.date.slice(0, 7), (months.get(d.date.slice(0, 7)) ?? 0) + d.count);
  $("months").replaceChildren(
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Month"), h("th", { scope: "col" }, "Contributions"))),
    h("tbody", {}, ...[...months].reverse().map(([ym, n]) => {
      const [y = 0, m = 1] = ym.split("-").map(Number);
      return h("tr", {}, h("td", {}, calendarDate(y, m, 1, { month: "long", year: "numeric" })), h("td", {}, n.toLocaleString("en-US")));
    })),
  );
}

/** Forks are left out: their language says more about the original author. */
function languageCounts(): [string, number][] {
  const counts = new Map<string, number>();
  for (const r of visibleRepos()) if (!r.fork && r.language) counts.set(r.language, (counts.get(r.language) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function pickLanguage(name: string) {
  controls.lang.value = name;
  controls.q.value = "";
  controls.forks.selected = false;
  renderRepos();
  $("projects").scrollIntoView();
}

function renderLanguages() {
  const counts = languageCounts();
  const max = counts[0]?.[1] ?? 1;
  const pick = <T extends HTMLElement>(el: T, name: string, n: number): T => {
    el.setAttribute("aria-label", `${name}, ${plural(n, "repo")}. Show projects`);
    el.onclick = () => pickLanguage(name);
    return el;
  };
  $("languages").replaceChildren(
    ...counts.slice(0, 7).map(([name, n]) => pick(h("button", { type: "button", class: "bar" },
      h("md-ripple"), h("span", {}, name), h("span", { class: "track" }, h("i", { style: `width:${(n / max) * 100}%` })), h("b", {}, String(n))), name, n)),
    h("div", { class: "minor" }, ...counts.slice(7).map(([name, n]) => pick(h("md-assist-chip", { label: `${name} ${n}` }), name, n))),
  );

  const current = controls.lang.value || ALL;
  const names = [...new Set(visibleRepos().map((r) => r.language ?? OTHER))].sort();
  const selected = names.includes(current) ? current : ALL;
  controls.lang.replaceChildren(...[ALL, ...names].map((n) =>
    h("md-select-option", { value: n, selected: n === selected }, h("div", { slot: "headline" }, n === ALL ? "All languages" : n))));
}

function describe(e: GitHubEvent, n: number): string | null {
  switch (e.type) {
    case "PushEvent": return n > 1 ? `Pushed ${n} times to` : "Pushed to";
    case "CreateEvent": return e.refType === "repository" ? "Created" : `Created a ${e.refType ?? "branch"} in`;
    case "ReleaseEvent": return "Published a release of";
    case "WatchEvent": return "Starred";
    case "ForkEvent": return "Forked";
    case "PullRequestEvent": return `${e.action === "opened" ? "Opened" : "Updated"} a pull request in`;
    case "IssuesEvent": return `${e.action === "closed" ? "Closed" : e.action === "opened" ? "Opened" : "Updated"} an issue in`;
    case "IssueCommentEvent": return "Commented in";
    default: return null;
  }
}

function renderEvents() {
  const groups = new Map<string, { e: GitHubEvent; n: number }>();
  const sorted = [...data.events].sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const e of sorted) {
    const key = [e.type, e.repo, e.action, e.refType, e.created_at.slice(0, 10)].join("|");
    const g = groups.get(key);
    if (g) g.n++;
    else groups.set(key, { e, n: 1 });
  }
  const items = [...groups.values()].flatMap(({ e, n }) => {
    const text = describe(e, n);
    const [owner, name] = e.repo.split("/");
    return text ? [h("li", {},
      h("span", {}, `${text} `, h("a", { href: `https://github.com/${e.repo}` }, owner === config.githubUser ? name : e.repo)),
      h("time", { datetime: e.created_at }, ago(e.created_at)))] : [];
  }).slice(0, 8);
  $("events").replaceChildren(...(items.length ? items : [h("li", {}, "Nothing public in the last few weeks.")]));
}

let showAll = false;

function renderRepos() {
  const q = controls.q.value.trim().toLowerCase();
  const lang = controls.lang.value || ALL;
  const sort = controls.sort.value;
  const forks = controls.forks.selected;
  const list = visibleRepos()
    .filter((r) => (forks || !r.fork) && (lang === ALL || (r.language ?? OTHER) === lang))
    .filter((r) => !q || `${r.name} ${r.description ?? ""}`.toLowerCase().includes(q))
    .sort((a, b) =>
      (sort === "stars" && b.stargazers_count - a.stargazers_count) ||
      (sort === "name" && a.name.localeCompare(b.name)) ||
      b.pushed_at.localeCompare(a.pushed_at));

  const shown = showAll ? list : list.slice(0, config.reposShown);
  $("count").textContent = list.length
    ? `Showing ${shown.length} of ${plural(list.length, "project")}`
    : "No projects match. Try another search or language.";
  $("repos").replaceChildren(...shown.map(repoCard));
  const more = $<MdFilledButton>("more");
  more.hidden = list.length <= config.reposShown;
  more.textContent = showAll ? "Show fewer" : `Show all ${list.length}`;
}

function repoCard(r: Repo): HTMLElement {
  const site = safeUrl(r.homepage);
  const meta = [
    r.language,
    r.stargazers_count > 0 && plural(r.stargazers_count, "star"),
    r.fork && "fork",
    r.archived && "archived",
  ].filter(Boolean).join(", ");
  return h("li", {},
    h("h3", {}, h("a", { href: r.html_url }, r.name)),
    r.description && h("p", {}, r.description),
    h("div", { class: "meta" },
      h("span", {}, meta && `${meta}. `, `Updated ${ago(r.pushed_at)}`),
      site && h("md-text-button", { href: site, "aria-label": `Open ${r.name}`, "trailing-icon": true }, "Open", icon(mdiOpenInNew, "icon"))));
}

function renderLatest() {
  const r = visibleRepos().reduce<Repo | null>((a, b) => (!a || b.pushed_at > a.pushed_at ? b : a), null);
  if (r) $("latest").replaceChildren("Last worked on ", h("a", { href: r.html_url }, r.name), `, ${ago(r.pushed_at)}`);
}

function onRepos() {
  renderLatest();
  renderStats();
  renderLanguages();
  renderRepos();
}

/* ---------- background video ---------- */

function setupVideo() {
  const video = $<HTMLVideoElement>("sky");
  const button = $("motion");
  // Visitors who ask for less motion get the still frame until they press play.
  let wanted = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  let visible = true;
  const sync = () => {
    button.replaceChildren(icon(wanted ? mdiPause : mdiPlay));
    button.setAttribute("aria-label", wanted ? "Pause background video" : "Play background video");
    if (wanted && visible) {
      video.play().catch((e: Error) => {
        // Autoplay refused (battery saver, for example): offer the play button instead.
        if (e.name === "NotAllowedError") { wanted = false; sync(); }
      });
    } else video.pause();
  };
  button.addEventListener("click", () => { wanted = !wanted; sync(); });
  new IntersectionObserver(([entry]) => { visible = entry?.isIntersecting ?? true; sync(); }).observe(video);
  sync();
}

/* ---------- start ---------- */

setupVideo();

controls.q.append(icon(mdiMagnify, "leading-icon"));
renderProfile();
onRepos();
renderCalendar();
renderEvents();

$("filters").addEventListener("input", renderRepos);
$("filters").addEventListener("change", renderRepos);
$("filters").addEventListener("submit", (e) => e.preventDefault());
$("more").addEventListener("click", () => {
  showAll = !showAll;
  renderRepos();
  if (!showAll) $("projects").scrollIntoView();
});
setInterval(() => {
  const el = document.getElementById("clock");
  if (el) el.textContent = clock();
}, 1000);

// Only GitHub data is cached, so pronouns.sbs edits show on the next reload.
const live = async <T>(key: string, load: () => Promise<T>, apply: (value: T) => void) => apply(await cached(key, load));

// GitHub Pages can't proxy pronouns.sbs, so that build refreshes the bundled profile on a schedule instead.
const staticProfile = import.meta.env.VITE_STATIC_PROFILE === "true";

const results = await Promise.allSettled([
  live("user", fetchUser, (v) => { data.user = v; renderStats(); }),
  live("repos", fetchRepos, (v) => { data.repos = v; onRepos(); }),
  live("events", fetchEvents, (v) => { data.events = v; renderEvents(); }),
  live("contributions", fetchContributions, (v) => { data.contributions = v; renderCalendar(); renderStats(); }),
  ...(staticProfile ? [] : [fetchProfile().then((v) => { data.profile = v; renderProfile(); })]),
]);
$("loading").remove();
const failed = results.filter((r) => r.status === "rejected");
failed.forEach((r) => console.warn("Using saved data:", r.reason));
$("source").textContent = failed.length === 0
  ? staticProfile
    ? `GitHub data is live. Profile from pronouns.sbs, updated ${ago(data.savedAt)}.`
    : "Everything here is live from GitHub and pronouns.sbs."
  : `Some of this couldn't be loaded live, so it shows data saved ${ago(data.savedAt)}.`;
