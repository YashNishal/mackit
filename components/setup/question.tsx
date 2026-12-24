"use client";

import { useState } from "react";
import { AppRow, StepHeading, StepLink, quietButton, solidButton } from "@/components/setup/parts";
import type { ResolvedBundle, ResolvedCategory } from "@/data/categories";
import type { CatalogPackage } from "@/lib/catalog/types";
import {
  countApps,
  doCategories,
  joinWords,
  lineFor,
  shortName,
  STEPS,
  suggestionsFor,
  phraseFor,
  type QuestionStep,
} from "@/lib/setup/flow";
import { cn } from "@/lib/utils";

interface Copy {
  title: string;
  subtitle: string;
}

const COPY: Record<Exclude<QuestionStep, "do">, Copy> = {
  browse: {
    title: "Which browser do you like?",
    subtitle: "Safari is already on your Mac. Add another if you prefer it, or just continue.",
  },
  talk: {
    title: "How do you keep in touch?",
    subtitle: "Messages, FaceTime, and Mail are already on your Mac.",
  },
  passwords: {
    title: "Where should your passwords live?",
    subtitle:
      "Your Mac can remember passwords by itself. These also work on Windows and Android.",
  },
};

function doCopy(uses: ResolvedBundle[]): Copy {
  if (uses.length === 0) {
    return { title: "What do you like to do?", subtitle: "A few popular ones to start with." };
  }
  return {
    title:
      uses.length > 3
        ? "What do you need for all that?"
        : `What do you need for ${joinWords(uses.map(phraseFor))}?`,
    subtitle: "Keep what you’d use. You can always add more later.",
  };
}

function AppList({
  apps,
  limit,
  selectedIds,
  onToggle,
}: {
  apps: CatalogPackage[];
  limit: number;
  selectedIds: Set<string>;
  onToggle: (pkg: CatalogPackage) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  // Picks from before this step stay visible, even once they are unticked.
  const [picked] = useState(selectedIds);
  const short = apps.filter(
    (pkg, index) => index < limit || picked.has(pkg.id) || selectedIds.has(pkg.id),
  );
  const collapsed = !expanded && apps.length - short.length > 1;
  const visible = collapsed ? short : apps;

  return (
    <>
      <ul className="-mx-3 mt-3 grid gap-x-3.5 gap-y-1.5 sm:grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))]">
        {visible.map((pkg) => (
          <AppRow
            key={pkg.id}
            pkg={pkg}
            selected={selectedIds.has(pkg.id)}
            onToggle={onToggle}
          />
        ))}
      </ul>
      {collapsed ? (
        <button type="button" onClick={() => setExpanded(true)} className={quietButton}>
          Show {apps.length - short.length} more
        </button>
      ) : null}
    </>
  );
}

export function Question({
  step,
  categories,
  uses,
  selectedIds,
  items,
  onToggle,
}: {
  step: QuestionStep;
  categories: ResolvedCategory[];
  /** The bundles picked on the first screen. */
  uses: ResolvedBundle[];
  selectedIds: Set<string>;
  items: CatalogPackage[];
  onToggle: (pkg: CatalogPackage) => void;
}) {
  const suggested = new Set(uses.flatMap(suggestionsFor));
  const [shownCategories] = useState(() =>
    doCategories(
      uses.map((use) => use.id),
      items.map((item) => item.id),
    ),
  );

  const suggestedFirst = (apps: CatalogPackage[]) => [
    ...apps.filter((pkg) => suggested.has(pkg.id)),
    ...apps.filter((pkg) => !suggested.has(pkg.id)),
  ];
  const appsIn = (id: string) =>
    suggestedFirst(categories.find((category) => category.id === id)?.packages ?? []);

  const listProps = { selectedIds, onToggle };
  const security = appsIn("security");
  const privacy = security.filter((pkg) => lineFor(pkg.id) === "privacy");
  const asked = {
    browse: appsIn("browsers"),
    talk: appsIn("communication"),
    do: shownCategories.flatMap(appsIn),
    passwords: security,
  }[step];

  const { title, subtitle } = step === "do" ? doCopy(uses) : COPY[step];
  const ticked = asked.filter((pkg) => suggested.has(pkg.id) && selectedIds.has(pkg.id));
  const index = STEPS.indexOf(step);

  return (
    <>
      <div className="w-full max-w-[820px] flex-1">
        <StepHeading autoFocus className="text-3xl leading-[1.12] lg:text-[2.75rem]">
          {title}
        </StepHeading>
        <p className="mt-3 text-base leading-7 text-muted-foreground lg:text-lg">{subtitle}</p>
        {ticked.length > 0 ? (
          <p className="mt-2 text-base leading-7 lg:text-lg">
            We ticked{" "}
            {ticked.length > 4 ? countApps(ticked.length) : joinWords(ticked.map(shortName))} to
            get you started. Untick anything you don’t want.
          </p>
        ) : null}

        {step === "do" ? (
          shownCategories.map((id) => {
            const category = categories.find((item) => item.id === id);
            return category ? (
              <section key={id} className="mt-8">
                <h2 className="text-xl font-semibold tracking-[-0.01em]">{category.label}</h2>
                <p className="text-muted-foreground">{category.description}</p>
                <AppList
                  {...listProps}
                  apps={appsIn(id)}
                  limit={shownCategories.length > 2 ? 4 : 6}
                />
              </section>
            ) : null;
          })
        ) : (
          <div className="mt-6">
            <AppList
              {...listProps}
              apps={
                step === "passwords"
                  ? security.filter((pkg) => lineFor(pkg.id) === "passwords")
                  : asked
              }
              limit={asked.length}
            />
          </div>
        )}

        {step === "passwords" && privacy.length > 0 ? (
          <details
            className="group mt-8 border-y"
            open={privacy.some((pkg) => selectedIds.has(pkg.id)) || undefined}
          >
            <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 rounded-md py-3 font-semibold [&::-webkit-details-marker]:hidden">
              VPNs and malware scans
              <span className="font-normal text-muted-foreground">
                Most people can skip these
              </span>
              <span
                aria-hidden="true"
                className="mr-2 ml-auto size-2.5 rotate-45 border-r-2 border-b-2 border-muted-foreground transition-transform group-open:rotate-[225deg]"
              />
            </summary>
            <div className="pb-4">
              <AppList {...listProps} apps={privacy} limit={privacy.length} />
            </div>
          </details>
        ) : null}
      </div>
      <StepBar>
        <StepLink step={STEPS[index - 1]} className={quietButton}>
          Back
        </StepLink>
        <StepLink step={STEPS[index + 1]} className={cn(solidButton, "max-lg:flex-1")}>
          {step === "passwords" ? "See my setup" : "Continue"}
        </StepLink>
      </StepBar>
    </>
  );
}

export function StepBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-5 mt-9 flex items-center justify-between gap-5 border-t bg-background px-5 py-3 lg:-mx-14 lg:px-14">
      {children}
    </div>
  );
}
