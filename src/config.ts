export type FactKey = "names" | "pronouns" | "occupation" | "location" | "birthday" | "joined";

export const config = {
  githubUser: "arc360alt",
  /** Also hard-coded in vercel.json; change both together. */
  pronounsUser: "uram",
  bio: `
# hello, I am uram
My name is short for uranium, I am a software developer from Chicago and I make shit sometimes. If you want to contribute to my work check out my github link somewhere below this and my website.
<hr>
ram is too expensive for me (a protogen) these days :(
`,
  /** Facts to leave off the page, e.g. ["birthday"]. */
  hiddenFacts: [] as FactKey[],
  /** Rename labels from pronouns.sbs lists, e.g. the "RAM" in "RAM: 48GB". The value stays live. */
  relabel: {
    RAM: "RAM (i love ram :3)",
  } as Record<string, string>,
  /** Public + private repos, shown under the public count. Update by hand; 0 hides it. */
  totalRepos: 105,
  /** Repos to leave out of the project list. */
  hiddenRepos: ["arc360alt"],
  /** Projects shown before "Show all". */
  reposShown: 12,
};
