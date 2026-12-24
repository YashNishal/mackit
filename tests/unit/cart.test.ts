import assert from "node:assert/strict";
import { it } from "node:test";
import { cartSharePath } from "@/lib/cart/codec";
import { createCartStore, reconcileCart } from "@/lib/cart/store";
import { MAX_CART_SIZE, type CatalogPackage, type PackageId } from "@/lib/catalog/types";

function browser(saved: string | null, link: string | null = null) {
  const page = { saved, link };
  const reload = () =>
    createCartStore({
      readSaved: () => page.saved,
      save: (value) => (page.saved = value),
      readLink: () => page.link,
      clearLink: () => (page.link = null),
    });
  return { page, reload };
}

function pkg(token: string, oldTokens: string[] = []): CatalogPackage {
  return {
    id: `cask:${token}`, kind: "cask", token, name: token, desc: "", homepage: "",
    version: "", popularity: 0, aliases: [], oldTokens,
  };
}

it("keeps the saved cart when nothing else happens, even if the catalog never loads", () => {
  const { page, reload } = browser("c:slack,c:spotify");
  reload().open();
  assert.equal(page.saved, "c:slack,c:spotify");
});

it("adds a shared link to the saved cart instead of replacing it, and can be undone", () => {
  const { page, reload } = browser("c:slack", "c:firefox,c:slack");
  const store = reload();
  const opened = store.open();
  assert.deepEqual(opened, { previous: ["cask:slack"], added: 1, leftOut: 0 });
  assert.equal(page.saved, "c:firefox,c:slack");
  store.set(opened!.previous);
  assert.equal(page.saved, "c:slack");
});

it("does not let an opened link undo later edits after a reload", () => {
  const { page, reload } = browser(null, "c:firefox");
  const store = reload();
  store.open();
  store.set([]);
  assert.equal(page.link, null);
  const next = reload();
  next.open();
  assert.deepEqual(next.get(), []);
});

it("opens each link once, so React mounting twice is harmless", () => {
  const { reload } = browser("c:slack", "c:firefox");
  const store = reload();
  assert.ok(store.open());
  assert.equal(store.open(), null);
});

it("never drops saved apps to make room for a link", () => {
  const mine = Array.from({ length: MAX_CART_SIZE - 1 }, (_, i) => `cask:mine-${i}` as PackageId);
  const saved = new URL(cartSharePath(mine), "http://x").searchParams.get("k");
  const store = browser(saved, "c:a,c:b,c:c").reload();
  const opened = store.open();
  assert.equal(opened?.added, 1);
  assert.equal(opened?.leftOut, 2);
  assert.ok(mine.every((id) => store.get().includes(id)));
  assert.equal(store.get().length, MAX_CART_SIZE);
});

it("follows Homebrew renames and reports what is really gone", () => {
  const result = reconcileCart(
    ["cask:cursor", "cask:gone", "cask:slack"],
    [pkg("grok-build-app", ["cursor"]), pkg("slack")],
  );
  assert.deepEqual(result.ids, ["cask:grok-build-app", "cask:slack"]);
  assert.deepEqual(result.missing, ["cask:gone"]);
});
