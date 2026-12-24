"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, ViewTransition } from "react";
import { toast } from "sonner";
import { BundleSection } from "@/components/mackit/bundle-section";
import { CategorySection } from "@/components/mackit/category-section";
import { CheckoutDialog } from "@/components/mackit/checkout-dialog";
import { Dock } from "@/components/mackit/dock";
import { HeroDemo } from "@/components/mackit/hero-demo";
import { PackageDetailsDialog } from "@/components/mackit/package-details-dialog";
import { SearchBox } from "@/components/mackit/search-box";
import { SiteFooter } from "@/components/mackit/site-footer";
import { SiteHeader } from "@/components/mackit/site-header";
import { Skeleton } from "@/components/ui/skeleton";
import type { ResolvedBundle, ResolvedCategory } from "@/data/categories";
import { useCart } from "@/components/use-cart";
import { uniqueSortedIds } from "@/lib/cart/codec";
import { cartStore } from "@/lib/cart/store";
import type { CatalogPackage } from "@/lib/catalog/types";
import { MAX_CART_SIZE } from "@/lib/catalog/types";
import type { InstallerMeta } from "@/lib/installer/command";

export function MacKitApp({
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
  const groups = useMemo(() => [...featured, ...bundles], [featured, bundles]);
  const {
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
  } = useCart({ groups, catalogUrl });
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [detailsPkg, setDetailsPkg] = useState<CatalogPackage | null>(null);

  const showDetails = useCallback((pkg: CatalogPackage) => {
    setDetailsPkg(pkg);
  }, []);

  const clear = useCallback(() => {
    const previous = cartStore.get();
    replace([]);
    toast(
      previous.length === 1 ? "Removed 1 app." : `Removed ${previous.length} apps.`,
      {
        action: {
          label: "Undo",
          onClick: () =>
            replace(
              uniqueSortedIds([...cartStore.get(), ...previous]).slice(0, MAX_CART_SIZE),
            ),
        },
      },
    );
  }, [replace]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) {
        return;
      }
      event.preventDefault();
      document.querySelector<HTMLInputElement>("[role=combobox]")?.focus();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-8 sm:px-6">
        <section className="flex items-center justify-between gap-12 pt-10 pb-10 sm:pt-16 sm:pb-12">
          <div className="min-w-0 flex-1">
            <h1 className="font-display max-w-[14ch] text-[2.625rem] leading-[1.02] font-bold tracking-[-0.035em] text-balance sm:text-[4.5rem]">
              Set up your Mac in one go.
            </h1>
            <p className="mt-5 max-w-[54ch] text-[17px] leading-7 text-pretty text-muted-foreground">
              Pick the apps you want and they collect in the Dock below. Paste
              one command into Terminal and they all install at once. No
              account needed.
            </p>
            <div className="mt-8 max-w-2xl space-y-3">
              {catalogError ? (
                <p className="rounded-[12px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {catalogError}{" "}
                  <button
                    type="button"
                    onClick={retry}
                    className="font-medium underline underline-offset-4"
                  >
                    Try again
                  </button>
                </p>
              ) : null}
              {unavailable.length > 0 ? (
                <p className="rounded-[12px] border bg-card px-3 py-2 text-sm text-muted-foreground">
                  Some apps in this link are no longer available and were left
                  out: {unavailable.join(", ")}.
                </p>
              ) : null}
              {packages.length === 0 && !catalogError ? (
                <Skeleton className="h-13 w-full rounded-[14px]" />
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
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2.5">
              <Link
                href="/setup"
                transitionTypes={["to-setup"]}
                className="group relative isolate inline-flex h-11 items-center gap-2 rounded-[12px] px-4 text-[15px] font-semibold text-primary-foreground"
              >
                {/* Only the fill grows into the setup screen, so the label never stretches. */}
                <ViewTransition name="setup-wash" share="setup-wash" default="none">
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 rounded-[12px] bg-primary group-hover:bg-primary/85"
                  />
                </ViewTransition>
                Help me choose
                <ArrowRight
                  aria-hidden="true"
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                />
              </Link>
              <p className="text-[15px] text-muted-foreground">
                Not sure what you need? Answer five quick questions.
              </p>
            </div>
          </div>
          <div className="hidden lg:block">
            <HeroDemo featured={featured} />
          </div>
        </section>

        <BundleSection
          bundles={bundles}
          selectedIds={selectedIds}
          onAddBundle={addAll}
          onToggle={toggle}
          onDetails={showDetails}
        />

        {featured.map((category) => (
          <CategorySection
            key={category.id}
            category={category}
            selectedIds={selectedIds}
            onToggle={toggle}
            onDetails={showDetails}
          />
        ))}
      </main>

      <Dock
        items={items}
        onRemove={toggle}
        onClear={clear}
        onInstall={() => setCheckoutOpen(true)}
        onShare={() => void share()}
      />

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
      <SiteFooter generatedAt={generatedAt} className="pb-32" />
    </div>
  );
}
