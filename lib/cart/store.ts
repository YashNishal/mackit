import {
  CART_QUERY_PARAM,
  CART_STORAGE_KEY,
  decodeCartIds,
  encodeCartIds,
  uniqueSortedIds,
} from "@/lib/cart/codec";
import { MAX_CART_SIZE, type CatalogPackage, type PackageId } from "@/lib/catalog/types";

const EMPTY_CART: PackageId[] = [];

export interface OpenedLink {
  /** The cart as it was before the link was opened. */
  previous: PackageId[];
  added: number;
  /** Apps from the link that did not fit under the cart limit. */
  leftOut: number;
}

export interface CartEnvironment {
  readSaved: () => string | null;
  save: (value: string) => void;
  readLink: () => string | null;
  /** Takes the cart out of the address bar so it cannot override later edits. */
  clearLink: () => void;
}

export function addToCart(
  current: PackageId[],
  extra: PackageId[],
): { ids: PackageId[]; added: number; leftOut: number } {
  const fresh = uniqueSortedIds(extra).filter((id) => !current.includes(id));
  const fitting = fresh.slice(0, Math.max(MAX_CART_SIZE - current.length, 0));
  return {
    ids: uniqueSortedIds([...current, ...fitting]),
    added: fitting.length,
    leftOut: fresh.length - fitting.length,
  };
}

/** Follows Homebrew renames and separates out packages that no longer exist. */
export function reconcileCart(
  ids: PackageId[],
  packages: CatalogPackage[],
): { ids: PackageId[]; missing: PackageId[] } {
  const known = new Set(packages.map((pkg) => pkg.id));
  const unknown = ids.filter((id) => !known.has(id));
  if (unknown.length === 0) {
    return { ids, missing: [] };
  }

  const renamed = new Map<string, PackageId>();
  for (const pkg of packages) {
    for (const token of pkg.oldTokens) {
      renamed.set(`${pkg.kind}:${token}`, pkg.id);
    }
  }

  const found = ids.map((id) => (known.has(id) ? id : renamed.get(id)));
  return {
    ids: uniqueSortedIds(found.filter((id) => id !== undefined)),
    missing: unknown.filter((id) => !renamed.has(id)),
  };
}

/**
 * The cart lives outside React so that it is saved the moment it changes, is
 * usable before the catalog has loaded, and carries over between pages.
 */
export function createCartStore(env: CartEnvironment) {
  let ids = EMPTY_CART;
  let restored = false;
  let lastLink: string | null = null;
  const listeners = new Set<() => void>();

  function commit(next: PackageId[]) {
    ids = next;
    env.save(encodeCartIds(next));
    for (const listener of listeners) {
      listener();
    }
  }

  return {
    get: () => ids,
    getServer: () => EMPTY_CART,
    /** Whether the saved cart has been read yet. */
    isOpen: () => restored,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next: PackageId[]) {
      env.clearLink();
      commit(next);
    },
    /**
     * Restores the saved cart, then adds any cart link in the address bar.
     * Safe to call on every mount. Returns what a newly opened link changed.
     */
    open(): OpenedLink | null {
      const link = env.readLink();
      const isNewLink = link !== null && link !== lastLink;
      if (restored && !isNewLink) {
        return null;
      }

      const previous = restored ? ids : decodeCartIds(env.readSaved()).ids;
      restored = true;
      if (!isNewLink) {
        commit(previous);
        return null;
      }

      lastLink = link;
      const { ids: next, added, leftOut } = addToCart(previous, decodeCartIds(link).ids);
      commit(next);
      return { previous, added, leftOut };
    },
    clearLink: () => env.clearLink(),
  };
}

export const cartStore = createCartStore({
  readSaved() {
    try {
      return window.localStorage.getItem(CART_STORAGE_KEY);
    } catch {
      return null;
    }
  },
  save(value) {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, value);
    } catch {
      // Storage can be blocked or full; the cart still works until reload.
    }
  },
  readLink: () => new URLSearchParams(window.location.search).get(CART_QUERY_PARAM),
  clearLink() {
    const url = new URL(window.location.href);
    if (url.searchParams.has(CART_QUERY_PARAM)) {
      url.searchParams.delete(CART_QUERY_PARAM);
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  },
});
