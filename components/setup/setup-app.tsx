"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  ViewTransition,
} from "react";
import { toast } from "sonner";
import { MacKitLogo } from "@/components/mackit/logo";
import { SearchBox } from "@/components/mackit/search-box";
import { useMode } from "@/components/mode-provider";
import { Install } from "@/components/setup/install";
import { StepLink, onWash, solidButton } from "@/components/setup/parts";
import { Question } from "@/components/setup/question";
import { Review } from "@/components/setup/review";
import { Story } from "@/components/setup/story";
import { UseScreen } from "@/components/setup/use-screen";
import { goToStep, useStep } from "@/components/setup/use-step";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCart } from "@/components/use-cart";
import type { ResolvedBundle, ResolvedCategory } from "@/data/categories";
import { uniqueSortedIds } from "@/lib/cart/codec";
import { cartStore } from "@/lib/cart/store";
import { MAX_CART_SIZE, type CatalogPackage } from "@/lib/catalog/types";
import type { InstallerMeta } from "@/lib/installer/command";
import { answersStore } from "@/lib/setup/answers";
import {
  countApps,
  isInstallStep,
  isQuestionStep,
  NO_ANSWERS,
  shortName,
  toggleUse,
} from "@/lib/setup/flow";
import { cn } from "@/lib/utils";

export function SetupApp({
  featured,
  bundles,
  catalogUrl,
  installer,
}: {
  featured: ResolvedCategory[];
  bundles: ResolvedBundle[];
  catalogUrl: string;
  installer: InstallerMeta;
}) {
  const groups = useMemo(() => [...featured, ...bundles], [featured, bundles]);
  const { items, selectedIds, packages, catalogError, retry, toggle, replace, share } = useCart({
    groups,
    catalogUrl,
  });
  const answers = useSyncExternalStore(
    answersStore.subscribe,
    answersStore.get,
    answersStore.getServer,
  );
  // Later steps depend on the saved cart, so wait until it has been read.
  const ready = useSyncExternalStore(cartStore.subscribe, cartStore.isOpen, () => false);
  const requested = useStep();
  const step = ready ? requested : "use";
  const [moved, setMoved] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const router = useRouter();
  const { mode } = useMode();

  useEffect(() => {
    answersStore.open(cartStore.get().length === 0);
  }, []);

  // The classic look has its own window for all this on the home page.
  useEffect(() => {
    if (mode === "retro") {
      router.replace("/");
    }
  }, [mode, router]);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [step]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [role=dialog]")) {
        return;
      }
      const slash = event.key === "/" && !event.metaKey && !event.ctrlKey;
      if (slash || (event.key === "k" && (event.metaKey || event.ctrlKey))) {
        event.preventDefault();
        setSearchOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!moved && step !== "use") {
    setMoved(true);
  }

  const uses = bundles.filter((bundle) => answers.uses.includes(bundle.id));
  const split = isQuestionStep(step) || (isInstallStep(step) && items.length > 0);

  function pickUse(use: string) {
    const next = toggleUse(answersStore.get(), cartStore.get(), use, bundles);
    answersStore.set(next.answers);
    replace(uniqueSortedIds(next.cart));
    if (next.leftOut > 0) {
      toast.warning(
        `${MAX_CART_SIZE} apps is the limit, so ${countApps(next.leftOut)} did not fit.`,
      );
    }
  }

  function startOver() {
    const previous = { cart: cartStore.get(), answers: answersStore.get() };
    replace([]);
    answersStore.set(NO_ANSWERS);
    goToStep("use");
    toast("Your setup is cleared.", {
      action: {
        label: "Undo",
        onClick: () => {
          replace(previous.cart);
          answersStore.set(previous.answers);
        },
      },
    });
  }

  function takeOut(pkg: CatalogPackage) {
    toggle(pkg);
    toast(`${shortName(pkg)} taken out.`, {
      action: {
        label: "Undo",
        onClick: () => {
          if (!cartStore.get().includes(pkg.id)) {
            toggle(pkg);
          }
        },
      },
    });
  }

  const shareCart = () => void share();
  let screen: React.ReactNode;
  if (step === "use") {
    screen = (
      <UseScreen bundles={bundles} uses={answers.uses} onToggle={pickUse} autoFocus={moved} />
    );
  } else if (isQuestionStep(step)) {
    screen = (
      <Question
        step={step}
        categories={featured}
        uses={uses}
        items={items}
        selectedIds={selectedIds}
        onToggle={toggle}
      />
    );
  } else if (isInstallStep(step) && items.length > 0) {
    screen = <Install step={step} items={items} sha256={installer.sha256} onShare={shareCart} />;
  } else {
    screen = (
      <Review
        uses={uses}
        items={items}
        onRemove={takeOut}
        onSearch={() => setSearchOpen(true)}
        onShare={shareCart}
        onStartOver={startOver}
      />
    );
  }

  return (
    <div className="relative isolate flex min-h-dvh flex-col [--pane:clamp(21rem,36vw,33rem)]">
      <ViewTransition
        name="setup-wash"
        share="setup-wash"
        update="setup-wash"
        enter="setup-fade"
        exit="setup-fade"
        default="none"
      >
        <div
          aria-hidden="true"
          className={cn(
            "fixed inset-0 -z-10 bg-wash",
            split && "max-lg:bottom-auto max-lg:h-16 lg:right-auto lg:w-[var(--pane)]",
          )}
        />
      </ViewTransition>

      <header
        className={cn(
          onWash,
          "setup-header pointer-events-none fixed inset-x-0 top-0 z-20 flex h-16 items-center gap-2.5 px-5 *:pointer-events-auto lg:px-12",
          split ? "max-lg:bg-wash" : "bg-wash",
        )}
      >
        <span className="mr-auto max-[400px]:[&_a>span:last-child]:sr-only [&_a]:text-inherit [&_a>span:first-child]:bg-wash-solid [&_a>span:first-child]:text-wash-solid-foreground">
          <MacKitLogo />
        </span>
        <button
          type="button"
          aria-keyshortcuts="/"
          onClick={() => setSearchOpen(true)}
          className={cn(
            "inline-flex h-10 items-center gap-2 rounded-[10px] border border-wash-line px-3 text-[15px] font-medium whitespace-nowrap hover:border-current",
            split && "lg:border-input lg:text-foreground lg:[--ring:var(--page-ring)]",
          )}
        >
          <Search aria-hidden="true" className="size-4" />
          Find an app
        </button>
        {items.length > 0 && (step === "use" || isQuestionStep(step)) ? (
          <StepLink
            step="review"
            aria-label={`Review ${countApps(items.length)}`}
            className={cn(solidButton, "h-10 min-h-0 rounded-[10px] px-4 text-[15px] whitespace-nowrap tabular-nums")}
          >
            Review {items.length}
          </StepLink>
        ) : null}
      </header>

      {split ? (
        <ViewTransition enter="setup-fade" exit="setup-fade" default="none">
          <Story step={step} uses={uses} items={items} onStartOver={startOver} />
        </ViewTransition>
      ) : null}

      <ViewTransition key={step} enter="setup-screen" exit="setup-screen" default="none">
        <main
          className={cn(
            "setup-main flex w-full flex-1 flex-col px-5",
            split
              ? "pt-6 lg:ml-[var(--pane)] lg:w-auto lg:px-14 lg:pt-24"
              : cn(onWash, "mx-auto max-w-[1240px] pt-20 lg:px-12"),
          )}
        >
          {split ? (
            // Keeps scrolled questions from showing behind the header buttons.
            <span
              aria-hidden="true"
              className="fixed top-0 right-0 left-[var(--pane)] z-10 h-16 bg-background max-lg:hidden"
            />
          ) : null}
          {screen}
        </main>
      </ViewTransition>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="top-6 min-h-[34rem] translate-y-0 content-start sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Find an app</DialogTitle>
            <DialogDescription>
              Search by name, or by what it does. You have {countApps(items.length)} so far.
            </DialogDescription>
          </DialogHeader>
          {catalogError ? (
            <p className="text-destructive">
              {catalogError}{" "}
              <button type="button" onClick={retry} className="font-medium underline">
                Try again
              </button>
            </p>
          ) : (
            <SearchBox
              packages={packages}
              selectedIds={selectedIds}
              onToggle={toggle}
              onDetails={(pkg) => window.open(pkg.homepage, "_blank", "noopener")}
              disabled={packages.length === 0}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
