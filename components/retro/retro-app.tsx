"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { BundleSection } from "@/components/retro/bundle-section";
import { CartContents, MobileCartBar } from "@/components/retro/cart-panel";
import { CategorySection } from "@/components/retro/category-section";
import { CheckoutDialog } from "@/components/retro/checkout-dialog";
import { PackageDetailsDialog } from "@/components/retro/package-details-dialog";
import { RetroWindow } from "@/components/retro/retro-window";
import { SearchBox } from "@/components/retro/search-box";
import { SiteFooter } from "@/components/retro/site-footer";
import { SiteHeader } from "@/components/retro/site-header";
import type { ResolvedBundle, ResolvedCategory } from "@/data/categories";
import { useCart } from "@/components/use-cart";
import { CART_QUERY_PARAM, decodeCartIds } from "@/lib/cart/codec";
import { addToCart, cartStore } from "@/lib/cart/store";
import type { CatalogPackage, PackageId } from "@/lib/catalog/types";
import { MAX_CART_SIZE } from "@/lib/catalog/types";
import type { InstallerMeta } from "@/lib/installer/command";
import {
  isMenuAction,
  MENU_EVENT,
  takePendingAction,
  type MenuAction,
} from "@/lib/menu-actions";

export function RetroApp({
  featured,
  bundles,
  generatedAt,
  catalogUrl,
  installer,
  runnerSource,
}: {
  featured: ResolvedCategory[];
  bundles: ResolvedBundle[];
  generatedAt: string;
  catalogUrl: string;
  installer: InstallerMeta;
  runnerSource: string;
}) {
  const undoRef = useRef<PackageId[][]>([]);
  const packagesRef = useRef<CatalogPackage[]>([]);

  const pushHistory = useCallback((previous: PackageId[]) => {
    undoRef.current.push(previous);
    if (undoRef.current.length > 50) {
      undoRef.current.shift();
    }
  }, []);

  const groups = useMemo(() => [...featured, ...bundles], [featured, bundles]);
  const {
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
  } = useCart({ groups, catalogUrl, onBeforeChange: pushHistory });
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [detailsPkg, setDetailsPkg] = useState<CatalogPackage | null>(null);

  useEffect(() => {
    packagesRef.current = packages;
  }, [packages]);

  const showDetails = useCallback((pkg: CatalogPackage) => {
    setDetailsPkg(pkg);
  }, []);

  const clearCart = useCallback(() => {
    if (cartStore.get().length > 0) {
      replace([]);
    }
  }, [replace]);

  const doUndo = useCallback(() => {
    const previous = undoRef.current.pop();
    if (!previous) {
      toast.error("Nothing to undo.");
      return;
    }
    cartStore.set(previous);
    toast.success("Undid last change.");
  }, []);

  const doFind = useCallback(() => {
    // Deferred: the File menu restores focus to its trigger as it closes,
    // which would otherwise yank focus straight back off the search box.
    window.setTimeout(() => {
      document.querySelector<HTMLInputElement>("[role=combobox]")?.focus();
    }, 50);
  }, []);

  const doInstall = useCallback(() => {
    if (cartStore.get().length === 0) {
      toast.error("Add apps to the cart first.");
      return;
    }
    setCheckoutOpen(true);
  }, []);

  const doPaste = useCallback(async () => {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      toast.error("Clipboard is blocked. Copy a cart link first, then try again.");
      return;
    }
    let candidate = text.trim();
    if (!candidate) {
      toast.error("No cart link found in the clipboard.");
      return;
    }
    try {
      const url = new URL(candidate);
      candidate = url.searchParams.get(CART_QUERY_PARAM) ?? candidate;
    } catch {
      // Not a URL; treat the text as a raw cart code.
    }
    const parsed = decodeCartIds(candidate).ids;
    const known = new Set(packagesRef.current.map((pkg) => pkg.id));
    const fresh = parsed.filter((id) => known.has(id));
    if (fresh.length === 0) {
      toast.error("No matching apps found in that link.");
      return;
    }
    const next = addToCart(cartStore.get(), fresh);
    if (next.added === 0 && next.leftOut === 0) {
      toast.success("Those apps are already in the cart.");
      return;
    }
    if (next.added > 0) {
      replace(next.ids);
    }
    if (next.leftOut > 0) {
      toast.warning(
        `Added ${next.added} apps. The cart holds at most ${MAX_CART_SIZE} packages.`,
      );
    } else {
      toast.success(
        next.added === 1 ? "Added 1 app from link." : `Added ${next.added} apps from link.`,
      );
    }
  }, [replace]);

  const runMenuAction = useCallback((action: MenuAction) => {
    switch (action) {
      case "find":
        doFind();
        break;
      case "install":
        doInstall();
        break;
      case "share":
        void share();
        break;
      case "clear":
        clearCart();
        break;
      case "undo":
        doUndo();
        break;
      case "paste":
        void doPaste();
        break;
    }
  }, [clearCart, doFind, doInstall, doPaste, doUndo, share]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const inField = target && ["INPUT", "TEXTAREA"].includes(target.tagName);
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        !event.altKey &&
        (event.key === "z" || event.key === "Z")
      ) {
        if (inField) {
          return;
        }
        event.preventDefault();
        doUndo();
        return;
      }
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (inField) {
        return;
      }
      event.preventDefault();
      document.querySelector<HTMLInputElement>("[role=combobox]")?.focus();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [doUndo]);

  useEffect(() => {
    function onMenu(event: Event) {
      const action = (event as CustomEvent).detail;
      if (isMenuAction(action)) {
        runMenuAction(action);
      }
    }

    window.addEventListener(MENU_EVENT, onMenu);
    return () => window.removeEventListener(MENU_EVENT, onMenu);
  }, [runMenuAction]);

  useEffect(() => {
    if (packages.length === 0) {
      return;
    }
    const pending = takePendingAction();
    if (pending) {
      queueMicrotask(() => runMenuAction(pending));
    }
  }, [packages.length, runMenuAction]);

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 gap-6 px-2 pt-6 pb-28 sm:px-3 lg:pb-16">
        <div className="min-w-0 flex-1 space-y-6">
          <RetroWindow
            title="MacKit Disk"
            meta={
              packages.length > 0
                ? `${packages.length} items in disk  ${ids.length} in cart`
                : "System Disk"
            }
          >
            <p className="font-mono text-[11px]">For Mac</p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-normal text-balance sm:text-5xl">
              Set up your Mac in one go.
            </h1>
            <p className="mt-2 max-w-xl text-[13px] leading-6">
              Browse popular apps or search for more. Add them to a cart, then
              install everything with one Terminal command. No account.
            </p>
            <p className="mt-1 font-mono text-[11px]">
              Nothing is uploaded. Share your list with a link.
            </p>
            {catalogError ? (
              <p className="mt-3 border-2 border-foreground bg-background px-3 py-2 text-[13px] font-bold">
                {catalogError}{" "}
                <button type="button" onClick={retry} className="underline underline-offset-4">
                  Try again
                </button>
              </p>
            ) : null}
            {unavailable.length > 0 ? (
              <p className="mt-3 border border-foreground px-3 py-2 text-[13px]">
                Some shared apps are no longer available: {unavailable.join(", ")}.
              </p>
            ) : null}
            <div className="mt-4">
              {packages.length === 0 && !catalogError ? (
                <div aria-hidden="true" className="h-12 w-full border-2 border-foreground bg-muted" />
              ) : (
                <SearchBox
                  packages={packages}
                  selectedIds={selectedIds}
                  onToggle={toggle}
                  onDetails={showDetails}
                  disabled={Boolean(catalogError)}
                />
              )}
            </div>
          </RetroWindow>

          {featured.map((category) => (
            <CategorySection
              key={category.id}
              category={category}
              selectedIds={selectedIds}
              onToggle={toggle}
              onDetails={showDetails}
            />
          ))}

          <BundleSection
            bundles={bundles}
            selectedIds={selectedIds}
            onAddBundle={addAll}
            onToggle={toggle}
            onDetails={showDetails}
          />
        </div>

        <aside className="hidden w-80 shrink-0 lg:block">
          <div className="retro-window sticky top-12 bg-background">
            <div className="flex items-center gap-2 border-b-2 border-foreground px-2 py-1">
              <span aria-hidden="true" className="size-3 border-2 border-foreground" />
              <span aria-hidden="true" className="retro-stripes h-3 flex-1" />
              <span className="bg-background px-2 text-[13px] font-bold">Cart Disk</span>
              <span aria-hidden="true" className="retro-stripes h-3 flex-1" />
            </div>
            <div className="border-b-2 border-foreground px-3 py-1 font-mono text-[11px]">
              {items.length} items in cart
            </div>
            <div className="p-3">
              <CartContents
                items={items}
                onRemove={toggle}
                onClear={clearCart}
                onInstall={() => setCheckoutOpen(true)}
                onShare={() => void share()}
              />
            </div>
          </div>
        </aside>
      </main>

      <MobileCartBar
        count={items.length}
        open={mobileCartOpen}
        onOpenChange={setMobileCartOpen}
      >
        <CartContents
          items={items}
          onRemove={toggle}
          onClear={clearCart}
          onInstall={() => {
            setMobileCartOpen(false);
            setCheckoutOpen(true);
          }}
          onShare={() => void share()}
        />
      </MobileCartBar>

      <CheckoutDialog
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        items={items}
        sha256={installer.sha256}
        runnerSource={runnerSource}
      />
      <PackageDetailsDialog
        pkg={detailsPkg}
        selected={detailsPkg ? selectedIds.has(detailsPkg.id) : false}
        onToggle={toggle}
        onOpenChange={(open) => {
          if (!open) {
            setDetailsPkg(null);
          }
        }}
      />
      <SiteFooter generatedAt={generatedAt} />
    </div>
  );
}
