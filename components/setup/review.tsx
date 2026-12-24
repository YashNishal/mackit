"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { Fragment } from "react";
import { InlineApp, StepHeading, StepLink, quietButton, solidButton } from "@/components/setup/parts";
import type { ResolvedBundle } from "@/data/categories";
import type { CatalogPackage } from "@/lib/catalog/types";
import {
  countApps,
  joinWords,
  lineFor,
  LINES,
  purposeOf,
  shortName,
  phraseFor,
} from "@/lib/setup/flow";
import { cn } from "@/lib/utils";

const PHRASE_LINK =
  "rounded-[4px] underline decoration-dotted decoration-2 underline-offset-[0.2em] hover:decoration-solid";

export function Review({
  uses,
  items,
  onRemove,
  onSearch,
  onShare,
  onStartOver,
}: {
  uses: ResolvedBundle[];
  items: CatalogPackage[];
  onRemove: (pkg: CatalogPackage) => void;
  onSearch: () => void;
  onShare: () => void;
  onStartOver: () => void;
}) {
  if (items.length === 0) {
    return (
      <>
        <StepHeading autoFocus className="pt-10 text-4xl leading-[1.1] lg:text-6xl">
          Nothing to install yet.
        </StepHeading>
        <p className="mt-5 max-w-[60ch] text-lg leading-8">
          Answer a few questions and MacKit will suggest some apps, or browse the full list
          yourself.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2">
          <StepLink step="use" className={solidButton}>
            Start with the questions
          </StepLink>
          <Link href="/" className={quietButton}>
            Browse all apps
          </Link>
        </div>
      </>
    );
  }

  const size =
    items.length <= 10
      ? "lg:text-[2.625rem]"
      : items.length <= 18
        ? "lg:text-[2.125rem]"
        : items.length <= 30
          ? "lg:text-[1.75rem]"
          : "lg:text-2xl";

  return (
    <>
      <StepHeading autoFocus className="text-2xl tracking-[-0.02em]">
        Your setup, in words
      </StepHeading>
      <p className="mt-1 text-[17px] text-wash-muted">
        Select an app to take it out, or an underlined phrase to change that answer.
      </p>
      <p
        className={cn(
          "mt-5 max-w-[34em] text-[1.4rem] leading-[1.6] font-medium tracking-[-0.015em]",
          size,
        )}
      >
        <StepLink step="use" className={PHRASE_LINK}>
          {uses.length > 0 ? "This Mac is for" : "This is my Mac."}
        </StepLink>{" "}
        {uses.length > 0 ? `${joinWords(uses.map(phraseFor))}. ` : null}
        {LINES.map((line) => {
          const apps = items.filter((pkg) => lineFor(pkg.id) === line.key);
          if (apps.length === 0) {
            return null;
          }
          return (
            <Fragment key={line.key}>
              {line.step ? (
                <StepLink step={line.step} className={PHRASE_LINK}>
                  {line.verb}
                </StepLink>
              ) : (
                line.verb
              )}{" "}
              {apps.map((pkg, index) => (
                <Fragment key={pkg.id}>
                  {index > 0 && index === apps.length - 1 ? "and " : null}
                  <span className="whitespace-nowrap">
                    <button
                      type="button"
                      aria-label={`Take out ${pkg.name}`}
                      title={purposeOf(pkg)}
                      onClick={() => onRemove(pkg)}
                      className="rounded-[0.3em] pl-[0.12em] leading-[1.3] font-semibold transition-colors hover:bg-wash-solid hover:text-wash-solid-foreground"
                    >
                      <InlineApp pkg={pkg}>{shortName(pkg)}</InlineApp>
                      <X aria-hidden="true" className="ml-[0.15em] inline size-[0.55em] align-[0.1em]" strokeWidth={3} />
                    </button>
                    {index === apps.length - 1 ? "." : apps.length > 2 ? "," : null}
                  </span>{" "}
                </Fragment>
              ))}
            </Fragment>
          );
        })}
      </p>
      <div className="sticky bottom-0 -mx-5 mt-auto flex flex-wrap items-center gap-x-6 bg-wash px-5 pt-6 pb-4 lg:static lg:mx-0 lg:mt-8 lg:px-0">
        <StepLink step="copy" className={cn(solidButton, "max-sm:w-full")}>
          Install {countApps(items.length)}
        </StepLink>
        <button type="button" onClick={onSearch} className={quietButton}>
          Add another app
        </button>
        <button type="button" onClick={onShare} className={quietButton}>
          Copy link
        </button>
        <button type="button" onClick={onStartOver} className={quietButton}>
          Start over
        </button>
      </div>
    </>
  );
}
