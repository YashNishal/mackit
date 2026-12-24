import { CATEGORIES, type ResolvedBundle } from "@/data/categories";
import { PURPOSES, SHORT_NAMES } from "@/data/setup";
import { packageId } from "@/lib/catalog/ids";
import { MAX_CART_SIZE, type CatalogPackage, type PackageId } from "@/lib/catalog/types";

/** Every screen of the guided setup, in order. Each one is a hash on /setup. */
export const STEPS = [
  "use",
  "browse",
  "talk",
  "do",
  "passwords",
  "review",
  "copy",
  "terminal",
  "paste",
  "answer",
] as const;

export type Step = (typeof STEPS)[number];
export type QuestionStep = "browse" | "talk" | "do" | "passwords";
export type InstallStep = "copy" | "terminal" | "paste" | "answer";

export const QUESTION_STEPS: QuestionStep[] = ["browse", "talk", "do", "passwords"];
export const INSTALL_STEPS: InstallStep[] = ["copy", "terminal", "paste", "answer"];

export function isStep(value: string): value is Step {
  return (STEPS as readonly string[]).includes(value);
}

export function isInstallStep(step: Step): step is InstallStep {
  return (INSTALL_STEPS as string[]).includes(step);
}

export function isQuestionStep(step: Step): step is QuestionStep {
  return (QUESTION_STEPS as string[]).includes(step);
}

/** How each bundle finishes "This Mac is for", and what it makes worth asking about. */
const USES: Record<string, { phrase: string; categories: string[] }> = {
  everyday: { phrase: "everyday things", categories: ["media", "productivity"] },
  student: { phrase: "school", categories: ["office", "productivity", "ai"] },
  "remote-work": { phrase: "working from home", categories: ["productivity", "office"] },
  creator: { phrase: "making videos", categories: ["media", "design"] },
  design: { phrase: "design", categories: ["design"] },
  gamer: { phrase: "games", categories: ["gaming", "media"] },
  "ai-starter": { phrase: "trying out AI", categories: ["ai"] },
  "web-dev": { phrase: "coding", categories: ["development"] },
};

/** The everyday bundle also has small utilities, which this setup never asks about. */
export function blurbFor(bundle: ResolvedBundle): string {
  return bundle.id === "everyday"
    ? "A browser, calls, music, and a password manager."
    : bundle.description;
}

export function phraseFor(bundle: ResolvedBundle): string {
  return USES[bundle.id]?.phrase ?? bundle.label.toLowerCase();
}

export interface Line {
  key: string;
  /** Null when the guided setup has no question about these apps. */
  step: QuestionStep | null;
  verb: string;
}

/** Every sentence the setup can say about a Mac, in reading order. */
export const LINES: Line[] = [
  { key: "browsers", step: "browse", verb: "I browse with" },
  { key: "communication", step: "talk", verb: "I keep in touch on" },
  { key: "productivity", step: "do", verb: "I stay organized with" },
  { key: "office", step: "do", verb: "I read, write, and study with" },
  { key: "ai", step: "do", verb: "I ask" },
  { key: "media", step: "do", verb: "I watch, listen, and record with" },
  { key: "design", step: "do", verb: "I design with" },
  { key: "gaming", step: "do", verb: "My games come from" },
  { key: "development", step: "do", verb: "I code with" },
  { key: "passwords", step: "passwords", verb: "My passwords live in" },
  { key: "privacy", step: "passwords", verb: "I stay private and safe with" },
  { key: "other", step: null, verb: "It also has" },
];

const DO_CATEGORIES = LINES.filter((line) => line.step === "do").map((line) => line.key);

const PASSWORD_MANAGERS = new Set<PackageId>([
  "cask:1password",
  "cask:bitwarden",
  "cask:proton-pass",
]);

const LINE_BY_ID = new Map<PackageId, string>();
for (const category of CATEGORIES) {
  for (const app of category.apps) {
    const id = packageId(app.kind, app.token);
    const key =
      category.id === "security"
        ? PASSWORD_MANAGERS.has(id)
          ? "passwords"
          : "privacy"
        : category.id;
    if (LINES.some((line) => line.key === key)) {
      LINE_BY_ID.set(id, key);
    }
  }
}

/** Apps no question covers, such as ones found through search, land in "other". */
export function lineFor(id: PackageId): string {
  return LINE_BY_ID.get(id) ?? "other";
}

/** The kinds of apps to ask about, given what the Mac is for and what is picked already. */
export function doCategories(uses: string[], picked: PackageId[]): string[] {
  const wanted = new Set(uses.flatMap((use) => USES[use]?.categories ?? []));
  if (uses.length === 0) {
    wanted.add("productivity").add("media");
  }
  for (const id of picked) {
    wanted.add(lineFor(id));
  }
  return DO_CATEGORIES.filter((id) => wanted.has(id));
}

/**
 * What a use suggests. Limited to apps one of the questions shows, so nothing is
 * added that the person is never asked about.
 */
export function suggestionsFor(bundle: ResolvedBundle): PackageId[] {
  return bundle.packages.map((pkg) => pkg.id).filter((id) => lineFor(id) !== "other");
}

export interface Answers {
  uses: string[];
  /** Apps added because of a use. One missing from the cart was taken out by hand. */
  suggested: PackageId[];
}

export const NO_ANSWERS: Answers = { uses: [], suggested: [] };

export function toggleUse(
  answers: Answers,
  cart: PackageId[],
  use: string,
  bundles: ResolvedBundle[],
): { answers: Answers; cart: PackageId[]; leftOut: number } {
  const adding = !answers.uses.includes(use);
  const uses = bundles
    .map((bundle) => bundle.id)
    .filter((id) => (id === use ? adding : answers.uses.includes(id)));

  if (adding) {
    const bundle = bundles.find((item) => item.id === use);
    const fresh = (bundle ? suggestionsFor(bundle) : []).filter(
      (id) => !cart.includes(id) && !answers.suggested.includes(id),
    );
    const fitting = fresh.slice(0, Math.max(MAX_CART_SIZE - cart.length, 0));
    return {
      answers: { uses, suggested: [...answers.suggested, ...fitting] },
      cart: [...cart, ...fitting],
      leftOut: fresh.length - fitting.length,
    };
  }

  const kept = new Set(
    bundles.filter((bundle) => uses.includes(bundle.id)).flatMap(suggestionsFor),
  );
  const dropped = new Set(answers.suggested.filter((id) => !kept.has(id)));
  return {
    answers: { uses, suggested: answers.suggested.filter((id) => kept.has(id)) },
    cart: cart.filter((id) => !dropped.has(id)),
    leftOut: 0,
  };
}

export function shortName(pkg: CatalogPackage): string {
  return SHORT_NAMES[pkg.token] ?? pkg.name;
}

export function purposeOf(pkg: CatalogPackage): string {
  return PURPOSES[pkg.token] ?? pkg.desc;
}

export function joinWords(words: string[]): string {
  if (words.length < 3) {
    return words.join(" and ");
  }
  return `${words.slice(0, -1).join(", ")}, and ${words[words.length - 1]}`;
}

export function countApps(count: number): string {
  return count === 1 ? "1 app" : `${count} apps`;
}
