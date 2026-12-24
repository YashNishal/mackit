import type { CatalogPackage, SearchHit } from "@/lib/catalog/types";

/** Words people add that say nothing about which app they want. */
const FILLER_WORDS = new Set([
  "a", "an", "and", "app", "apps", "best", "download", "for", "free", "mac",
  "my", "program", "software", "the", "to",
]);

const POPULARITY_WEIGHT = 30;
/** Most visitors want an app, so a command-line tool has to match better. */
const FORMULA_PENALTY = 150;
const VARIANT_PENALTY = 200;

interface SearchText {
  token: string;
  compactToken: string;
  name: string;
  compactName: string;
  aliases: string[];
  compactAliases: string[];
  desc: string;
  /** Words from the name, token and aliases. */
  labelWords: string[];
  descWords: string[];
  adjustment: number;
}

// Normalizing 15,000 packages on every keystroke is what makes typing slow.
const searchTextCache = new WeakMap<CatalogPackage, SearchText>();

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function compact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/**
 * Betas, nightlies and pinned versions, such as `firefox@beta`. The current
 * version of a formula also has an `@`, but answers to its plain name too.
 */
function isVariant(pkg: CatalogPackage): boolean {
  const [base, version] = pkg.token.split("@");
  return version !== undefined && !pkg.aliases.includes(base);
}

function searchText(pkg: CatalogPackage): SearchText {
  const cached = searchTextCache.get(pkg);
  if (cached) {
    return cached;
  }

  const token = normalize(pkg.token);
  const name = normalize(pkg.name);
  const aliases = pkg.aliases.map(normalize);
  const desc = normalize(pkg.desc);
  const text: SearchText = {
    token,
    compactToken: compact(pkg.token),
    name,
    compactName: compact(pkg.name),
    aliases,
    compactAliases: pkg.aliases.map(compact),
    desc,
    labelWords: [...new Set([token, name, ...aliases].join(" ").split(" "))],
    descWords: desc.split(" "),
    adjustment:
      Math.log10(Math.max(pkg.popularity, 0) + 1) * POPULARITY_WEIGHT -
      (pkg.kind === "formula" ? FORMULA_PENALTY : 0) -
      (isVariant(pkg) ? VARIANT_PENALTY : 0),
  };
  searchTextCache.set(pkg, text);
  return text;
}

function isSubsequence(query: string, target: string): boolean {
  let index = 0;
  for (const char of target) {
    if (char === query[index]) {
      index += 1;
      if (index === query.length) {
        return true;
      }
    }
  }
  return false;
}

/** One letter missing, extra, wrong, or swapped with its neighbour. */
function isOneTypoAway(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1) {
    return false;
  }

  let start = 0;
  while (start < left.length && left[start] === right[start]) {
    start += 1;
  }
  let end = 0;
  while (
    end < Math.min(left.length, right.length) - start &&
    left[left.length - 1 - end] === right[right.length - 1 - end]
  ) {
    end += 1;
  }

  const a = left.slice(start, left.length - end);
  const b = right.slice(start, right.length - end);
  return (
    (a.length <= 1 && b.length <= 1) ||
    (a.length === 2 && b.length === 2 && a[0] === b[1] && a[1] === b[0])
  );
}

function scorePhrase(phrase: string, compactPhrase: string, text: SearchText): number {
  if (text.compactToken === compactPhrase) {
    return 1000;
  }
  if (text.compactName === compactPhrase) {
    return 940;
  }
  if (text.compactAliases.includes(compactPhrase)) {
    return 900;
  }
  if (text.compactToken.startsWith(compactPhrase)) {
    return 760;
  }
  if (text.compactName.startsWith(compactPhrase)) {
    return 700;
  }
  if (text.aliases.some((alias) => alias.startsWith(phrase))) {
    return 700;
  }
  if (` ${text.token}`.includes(` ${phrase}`)) {
    return 520;
  }
  if (` ${text.name}`.includes(` ${phrase}`)) {
    return 460;
  }
  // Starting mid-word is weaker: "crome" is inside "micromega".
  if (
    text.compactToken.includes(compactPhrase) ||
    text.compactName.includes(compactPhrase) ||
    text.compactAliases.some((alias) => alias.includes(compactPhrase))
  ) {
    return 300;
  }
  if (text.desc.includes(phrase)) {
    return 180;
  }
  return 0;
}

/** Every word has to appear somewhere; words in the name count for more. */
function scoreWords(words: string[], text: SearchText): number {
  let inLabel = 0;
  for (const word of words) {
    if (text.labelWords.some((candidate) => candidate.startsWith(word))) {
      inLabel += 1;
    } else if (!text.descWords.some((candidate) => candidate.startsWith(word))) {
      return 0;
    }
  }
  return 160 + (inLabel / words.length) * 240;
}

function scoreTypo(compactPhrase: string, text: SearchText): number {
  if (
    compactPhrase.length >= 4 &&
    (isOneTypoAway(compactPhrase, text.compactName) ||
      text.labelWords.some(
        (word) => word.length >= 4 && isOneTypoAway(compactPhrase, word),
      ))
  ) {
    return 240;
  }
  if (
    compactPhrase.length >= 3 &&
    (isSubsequence(compactPhrase, text.compactToken) ||
      isSubsequence(compactPhrase, text.compactName))
  ) {
    return 80;
  }
  return 0;
}

interface PreparedQuery {
  phrase: string;
  compactPhrase: string;
  words: string[];
}

function prepareQuery(query: string): PreparedQuery | null {
  const phrase = normalize(query);
  if (!phrase) {
    return null;
  }
  return {
    phrase,
    compactPhrase: compact(query),
    words: phrase.split(" ").filter((word) => !FILLER_WORDS.has(word)),
  };
}

function scorePrepared(query: PreparedQuery, pkg: CatalogPackage): number {
  const text = searchText(pkg);
  const { phrase, compactPhrase, words } = query;

  let score = scorePhrase(phrase, compactPhrase, text);
  if (words.length > 0 && words.join(" ") !== phrase) {
    // "music app" should find what "music" finds.
    score = Math.max(score, scorePhrase(words.join(" "), words.join(""), text));
  }
  if (words.length > 1) {
    score = Math.max(score, scoreWords(words, text));
  }
  if (score === 0) {
    score = scoreTypo(compactPhrase, text);
  }

  // Never let the adjustment turn a match into a non-match.
  return score === 0 ? 0 : Math.max(score + text.adjustment, 1);
}

export function scorePackage(query: string, pkg: CatalogPackage): number {
  const prepared = prepareQuery(query);
  return prepared ? scorePrepared(prepared, pkg) : 0;
}

export function searchCatalog(
  packages: CatalogPackage[],
  query: string,
  limit = 40,
): SearchHit[] {
  const prepared = prepareQuery(query);
  if (!prepared) {
    return [];
  }

  const hits: SearchHit[] = [];

  for (const pkg of packages) {
    const score = scorePrepared(prepared, pkg);
    if (score > 0) {
      hits.push({ pkg, score });
    }
  }

  hits.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }

    if (right.pkg.popularity !== left.pkg.popularity) {
      return right.pkg.popularity - left.pkg.popularity;
    }

    return left.pkg.name.localeCompare(right.pkg.name);
  });

  return hits.slice(0, limit);
}
