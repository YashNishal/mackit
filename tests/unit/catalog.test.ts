import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { fetchCatalogPackages } from "@/lib/catalog/fetch";
import { normalizeCask, normalizeFormula } from "@/lib/catalog/normalize";
import { parseAnalyticsCounts } from "@/lib/catalog/schema";
import { searchCatalog } from "@/lib/catalog/search";

const cask = (token: string, name: string | string[], desc: string, popularity: number, old_tokens: string[] = []) =>
  normalizeCask({ token, name, desc, old_tokens }, popularity)!;
const formula = (name: string, desc: string, popularity: number, aliases: string[] = []) =>
  normalizeFormula({ name, desc, aliases }, popularity)!;

const PACKAGES = [
  cask("google-chrome", "Google Chrome", "Web browser", 600_000),
  cask("browser-actions", "Browser Actions", "Shortcuts for browsers", 50),
  cask("spotify", "Spotify", "Music streaming service", 300_000),
  cask("music-decoy", "Music Decoy", "Stops Music from opening", 900),
  cask("zoom", "Zoom", "Video communication and virtual meeting platform", 400_000),
  cask("the-unarchiver", "The Unarchiver", "Unpacks archive files", 90_000),
  cask("1password", "1Password", "Password manager", 200_000),
  cask("1password-cli", "1Password CLI", "Command-line helper for 1Password", 250_000),
  cask("firefox", "Mozilla Firefox", "Web browser", 200_000),
  cask("firefox@nightly", "Mozilla Firefox Nightly", "Web browser", 9_000),
  cask("grok-build-app", ["Grok Build", "Cursor"], "Code with AI", 100_000, ["cursor"]),
  formula("zip", "Compression and file packaging utility", 5_000),
  formula("rocq-micromega-plugin", "Plugin for Rocq", 10),
  formula("python@3.14", "Programming language", 2_000_000, ["python", "python3"]),
  formula("python@3.9", "Programming language", 300_000),
  formula("python-yq", "YAML processor", 20_000),
];

const EXPECTED: Record<string, string> = {
  browser: "google-chrome",
  "Web Browser": "google-chrome",
  "music app": "spotify",
  "zoom meeting": "zoom",
  zip: "the-unarchiver",
  password: "1password",
  crome: "google-chrome",
  chorme: "google-chrome",
  spotfy: "spotify",
  firefox: "firefox",
  "firefox nightly": "firefox@nightly",
  cursor: "grok-build-app",
  python: "python@3.14",
};

for (const [query, token] of Object.entries(EXPECTED)) {
  it(`finds ${token} first for "${query}"`, () => {
    assert.equal(searchCatalog(PACKAGES, query)[0]?.pkg.token, token);
  });
}

it("returns nothing for blank or unmatched searches", () => {
  assert.deepEqual(searchCatalog(PACKAGES, "  "), []);
  assert.deepEqual(searchCatalog(PACKAGES, "qqqqqq"), []);
});

it("reads install counts from both Homebrew feeds", () => {
  const read = (item: object) => [...parseAnalyticsCounts({ items: [item] })];
  assert.deepEqual(read({ number: 1, cask: "codex", count: "2,002,681" }), [["codex", 2002681]]);
  assert.deepEqual(read({ number: 1, formula: "gh", count: "3,500" }), [["gh", 3500]]);
  assert.equal(parseAnalyticsCounts({ items: { codex: {} } }).size, 0);
});

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

it("loads the current catalog when the page points at a deleted one", async () => {
  const files: Record<string, unknown> = {
    "https://x.test/catalog/meta.json": { packagesFile: "catalog/packages-new.json" },
    "https://x.test/catalog/packages-new.json": {
      version: 1, generatedAt: "", packages: [{ k: "c", t: "zoom", n: "Zoom", d: "", h: "", v: "", p: 1 }],
    },
  };
  globalThis.fetch = (async (url: string) =>
    files[url] ? Response.json(files[url]) : new Response("", { status: 404 })) as typeof fetch;

  const packages = await fetchCatalogPackages("https://x.test/catalog/packages-old.json");
  assert.deepEqual(packages.map((item) => item.id), ["cask:zoom"]);
  await assert.rejects(fetchCatalogPackages("https://x.test/other.json"));
});
