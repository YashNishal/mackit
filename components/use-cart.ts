"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { ResolvedCategory } from "@/data/categories";
import { cartSharePath, uniqueSortedIds } from "@/lib/cart/codec";
import { addToCart, cartStore, reconcileCart } from "@/lib/cart/store";
import { fetchCatalogPackages } from "@/lib/catalog/fetch";
import type { CatalogPackage, PackageId } from "@/lib/catalog/types";
import { MAX_CART_SIZE } from "@/lib/catalog/types";

const CART_FULL = `The cart holds at most ${MAX_CART_SIZE} packages.`;
const NO_PACKAGES: CatalogPackage[] = [];

function countApps(count: number) {
  return count === 1 ? "1 app" : `${count} apps`;
}

/** Cart and catalog state shared by every version of the UI. */
export function useCart({
  groups,
  catalogUrl,
  onBeforeChange,
}: {
  /** Server-rendered packages, usable before the full catalog arrives. */
  groups: ResolvedCategory[];
  catalogUrl: string;
  /** Called with the current cart before the user changes it. */
  onBeforeChange?: (previous: PackageId[]) => void;
}) {
  const ids = useSyncExternalStore(cartStore.subscribe, cartStore.get, cartStore.getServer);
  const [packages, setPackages] = useState(NO_PACKAGES);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState<PackageId[]>([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const opened = cartStore.open();
    // Deferred so Next.js has hooked into history and keeps the clean URL.
    const timer = window.setTimeout(cartStore.clearLink, 0);

    if (opened && opened.previous.length > 0 && opened.added + opened.leftOut > 0) {
      const options = {
        duration: 10_000,
        action: { label: "Undo", onClick: () => cartStore.set(opened.previous) },
      };
      if (opened.leftOut > 0) {
        toast.warning(
          `Added ${countApps(opened.added)} from the link and left out ${opened.leftOut}. ${CART_FULL}`,
          options,
        );
      } else {
        toast.success(`Added ${countApps(opened.added)} from the link to your list.`, options);
      }
    }
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const loaded = await fetchCatalogPackages(catalogUrl);
        if (cancelled) {
          return;
        }
        const checked = reconcileCart(cartStore.get(), loaded);
        if (checked.ids !== cartStore.get()) {
          cartStore.set(checked.ids);
        }
        setUnavailable(checked.missing);
        setPackages(loaded);
      } catch {
        if (!cancelled) {
          setCatalogError("The app list could not be loaded. Check your connection and retry.");
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [catalogUrl, attempt]);

  const retry = useCallback(() => {
    setCatalogError(null);
    setAttempt((value) => value + 1);
  }, []);

  const byId = useMemo(
    () =>
      new Map(
        [...groups.flatMap((group) => group.packages), ...packages].map((pkg) => [pkg.id, pkg]),
      ),
    [groups, packages],
  );
  const selectedIds = useMemo(() => new Set(ids), [ids]);

  // Undo can bring back a name from before a rename.
  useEffect(() => {
    if (packages.length > 0 && !ids.every((id) => byId.has(id))) {
      cartStore.set(reconcileCart(ids, packages).ids);
    }
  }, [byId, ids, packages]);

  const items = useMemo(
    () => ids.map((id) => byId.get(id)).filter((pkg) => pkg !== undefined),
    [byId, ids],
  );

  const replace = useCallback(
    (next: PackageId[]) => {
      onBeforeChange?.(cartStore.get());
      cartStore.set(next);
    },
    [onBeforeChange],
  );

  const toggle = useCallback(
    (pkg: CatalogPackage) => {
      const current = cartStore.get();
      if (current.includes(pkg.id)) {
        replace(current.filter((id) => id !== pkg.id));
      } else if (current.length >= MAX_CART_SIZE) {
        toast.error(CART_FULL);
      } else {
        replace(uniqueSortedIds([...current, pkg.id]));
      }
    },
    [replace],
  );

  const addAll = useCallback(
    (extra: CatalogPackage[]) => {
      const next = addToCart(
        cartStore.get(),
        extra.map((pkg) => pkg.id),
      );
      if (next.added === 0) {
        if (next.leftOut > 0) {
          toast.error(CART_FULL);
        }
        return;
      }
      replace(next.ids);
      if (next.leftOut > 0) {
        toast.warning(`Added ${countApps(next.added)}. ${CART_FULL}`);
      } else {
        toast.success(`Added ${countApps(next.added)}.`);
      }
    },
    [replace],
  );

  const share = useCallback(async () => {
    const path = cartSharePath(cartStore.get());
    const url = `${window.location.origin}${path}`;
    if (url.length > 1800) {
      toast.error("This cart is too large to share as a URL. Remove a few apps first.");
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Share link copied. Nothing was uploaded.");
    } catch {
      window.history.replaceState(null, "", path);
      toast.error("Clipboard is blocked. The address bar now contains the share link.");
    }
  }, []);

  return {
    ids,
    selectedIds,
    items,
    packages,
    catalogError,
    retry,
    unavailable,
    toggle,
    addAll,
    replace,
    share,
  };
}
