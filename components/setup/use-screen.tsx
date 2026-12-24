"use client";

import Link from "next/link";
import { PackageIcon } from "@/components/mackit/package-icon";
import { StepHeading, StepLink, Tick, quietButton, solidButton } from "@/components/setup/parts";
import type { ResolvedBundle } from "@/data/categories";
import { blurbFor, joinWords, suggestionsFor, phraseFor } from "@/lib/setup/flow";
import { cn } from "@/lib/utils";

/** Sized by length inside a fixed box, so picking an answer never moves the list. */
function headingSize(length: number) {
  if (length <= 40) {
    return "text-4xl lg:text-[4rem]";
  }
  if (length <= 64) {
    return "text-3xl lg:text-[3.25rem]";
  }
  return length <= 95 ? "text-2xl lg:text-[2.75rem]" : "text-xl lg:text-4xl";
}

function capitalize(text: string) {
  return text[0].toUpperCase() + text.slice(1);
}

export function UseScreen({
  bundles,
  uses,
  onToggle,
  autoFocus,
}: {
  bundles: ResolvedBundle[];
  uses: string[];
  onToggle: (use: string) => void;
  autoFocus: boolean;
}) {
  const phrase = joinWords(bundles.filter((bundle) => uses.includes(bundle.id)).map(phraseFor));

  return (
    <>
      <StepHeading
        autoFocus={autoFocus}
        className={cn(
          "flex h-28 items-end leading-[1.1] lg:h-36",
          headingSize("This Mac is for ".length + phrase.length),
        )}
      >
        <span>
          This Mac is for{" "}
          {phrase ? (
            `${phrase}.`
          ) : (
            <>
              <span
                aria-hidden="true"
                className="inline-block h-[0.86em] w-[2.6em] border-b-[0.07em] border-current align-baseline"
              />
              <span className="sr-only">what?</span>
            </>
          )}
        </span>
      </StepHeading>
      <p className="mt-4 max-w-[60ch] text-[17px] leading-7 lg:text-xl lg:leading-8">
        Pick all that fit. MacKit suggests apps, you keep the ones you like, and one command
        installs them all.
      </p>
      <ul className="mt-6 grid gap-x-10 border-b border-wash-line md:grid-cols-2">
        {bundles.map((bundle) => {
          const active = uses.includes(bundle.id);
          const shown = new Set(suggestionsFor(bundle));
          return (
            <li key={bundle.id} className="border-t border-wash-line py-px">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onToggle(bundle.id)}
                className={cn(
                  "-mx-3.5 grid h-full min-h-[72px] w-[calc(100%+1.75rem)] grid-cols-[1.5rem_1fr_auto] items-center gap-4 rounded-[14px] px-3.5 py-2.5 text-left transition-colors",
                  active
                    ? "bg-wash-solid text-wash-solid-foreground"
                    : "hover:bg-wash-foreground/[0.08]",
                )}
              >
                <Tick checked={active} />
                <span>
                  <span className="block text-lg leading-snug font-semibold lg:text-xl">
                    {capitalize(phraseFor(bundle))}
                  </span>
                  <span
                    className={cn("block text-sm leading-snug", !active && "text-wash-muted")}
                  >
                    {blurbFor(bundle)}
                  </span>
                </span>
                <span aria-hidden="true" className="flex -space-x-1.5">
                  {bundle.packages
                    .filter((pkg) => shown.has(pkg.id))
                    .slice(0, 4)
                    .map((pkg, index) => (
                      <span key={pkg.id} className={cn(index > 2 && "max-lg:hidden")}>
                        <PackageIcon pkg={pkg} size="sm" />
                      </span>
                    ))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-0 -mx-5 mt-auto flex flex-wrap items-center gap-x-6 bg-wash px-5 py-4 lg:-mx-12 lg:px-12">
        <StepLink step="browse" className={cn(solidButton, "max-sm:flex-1")}>
          {uses.length > 0 ? "Continue" : "Skip this"}
        </StepLink>
        <Link href="/" className={quietButton}>
          Browse all apps
        </Link>
        <p className="ml-auto text-[15px] text-wash-muted max-md:hidden">
          No account. Your list stays in this browser.
        </p>
      </div>
    </>
  );
}
