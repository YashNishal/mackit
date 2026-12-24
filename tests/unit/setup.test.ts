import assert from "node:assert/strict";
import { it } from "node:test";
import { BUNDLES, CATEGORIES, type ResolvedBundle } from "@/data/categories";
import { PURPOSES } from "@/data/setup";
import { packageId } from "@/lib/catalog/ids";
import type { CatalogPackage, PackageId } from "@/lib/catalog/types";
import {
  doCategories,
  lineFor,
  NO_ANSWERS,
  STEPS,
  suggestionsFor,
  toggleUse,
  type Answers,
} from "@/lib/setup/flow";

const bundles: ResolvedBundle[] = BUNDLES.map((bundle) => ({
  ...bundle,
  packages: bundle.apps.map(
    (app) => ({ ...app, id: packageId(app.kind, app.token) }) as unknown as CatalogPackage,
  ),
}));

function run(uses: string[], cart: PackageId[] = [], answers: Answers = NO_ANSWERS) {
  let state = { answers, cart, leftOut: 0 };
  for (const use of uses) {
    state = toggleUse(state.answers, state.cart, use, bundles);
  }
  return state;
}

it("only suggests apps that one of the questions shows", () => {
  for (const bundle of bundles) {
    const asked = doCategories([bundle.id], []);
    for (const id of suggestionsFor(bundle)) {
      const line = lineFor(id);
      const shown =
        ["browsers", "communication", "passwords", "privacy"].includes(line) ||
        asked.includes(line);
      assert.ok(shown, `${bundle.id} suggests ${id}, which no question shows`);
    }
  }
  assert.ok(!run(["everyday"]).cart.includes("cask:rectangle"));
});

it("takes back its own suggestions when a use is unticked, but not the person's picks", () => {
  const { cart, answers } = run(["student", "everyday", "student"], ["cask:zotero"]);
  assert.ok(cart.includes("cask:zotero"));
  assert.ok(cart.includes("cask:google-chrome"), "still suggested by everyday");
  assert.ok(!cart.includes("cask:anki"));
  assert.deepEqual(answers.uses, ["everyday"]);
});

it("does not suggest an app again after it was taken out", () => {
  const first = run(["everyday"]);
  const cart = first.cart.filter((id) => id !== "cask:google-chrome");
  assert.ok(!run(["student"], cart, first.answers).cart.includes("cask:google-chrome"));
});

it("asks about apps that were already picked on the home page", () => {
  assert.deepEqual(doCategories(["student"], ["cask:steam"]), [
    "productivity", "office", "ai", "gaming",
  ]);
});

it("has a plain description for every app a question shows", () => {
  for (const app of CATEGORIES.flatMap((category) => category.apps)) {
    if (lineFor(packageId(app.kind, app.token)) !== "other") {
      assert.ok(PURPOSES[app.token], `${app.token} has no description`);
    }
  }
  assert.ok(!(STEPS as readonly string[]).includes("extras"));
});
