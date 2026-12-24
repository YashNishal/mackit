"use client";

import { Fragment, useState } from "react";
import { InlineApp, StepLink, onWash, quietButton } from "@/components/setup/parts";
import type { ResolvedBundle } from "@/data/categories";
import type { CatalogPackage } from "@/lib/catalog/types";
import {
  countApps,
  joinWords,
  lineFor,
  LINES,
  QUESTION_STEPS,
  shortName,
  STEPS,
  phraseFor,
  type QuestionStep,
  type Step,
} from "@/lib/setup/flow";
import { cn } from "@/lib/utils";

const BLANK: Record<QuestionStep, string> = {
  browse: "I browse with",
  talk: "I keep in touch on",
  do: "I get things done with",
  passwords: "My passwords live in",
};

/** What a skipped question says once it has been passed. */
const SKIPPED: Record<QuestionStep, string> = {
  browse: "I browse with Safari.",
  talk: "Messages and FaceTime keep me in touch.",
  do: "The apps it came with do the rest.",
  passwords: "My Mac remembers my passwords.",
};

function Apps({ apps }: { apps: CatalogPackage[] }) {
  const shown = apps.length > 5 ? apps.slice(0, 4) : apps;
  const more = apps.length - shown.length;
  const count = shown.length + (more > 0 ? 1 : 0);
  const after = (index: number) =>
    index === count - 1 ? "." : count === 2 ? " and " : index === count - 2 ? ", and " : ", ";

  return (
    <>
      {shown.map((pkg, index) => (
        <Fragment key={pkg.id}>
          <InlineApp pkg={pkg}>{shortName(pkg)}</InlineApp>
          {after(index)}
        </Fragment>
      ))}
      {more > 0 ? `${more} more.` : null}
    </>
  );
}

/** The setup so far, written as a paragraph that doubles as the step navigation. */
export function Story({
  step,
  uses,
  items,
  onStartOver,
}: {
  step: Step;
  uses: ResolvedBundle[];
  items: CatalogPackage[];
  onStartOver: () => void;
}) {
  const [open, setOpen] = useState(false);
  const position = STEPS.indexOf(step);
  const others = items.filter((pkg) => lineFor(pkg.id) === "other");
  const length = items.length + uses.length;
  const size = length > 28 ? "lg:text-lg" : length > 18 ? "lg:text-[22px]" : "lg:text-[27px]";

  const entry = (target: Step, content: React.ReactNode) => (
    <li key={target} className={cn("mb-[0.42em]", !open && target !== step && "max-lg:hidden")}>
      <StepLink
        step={target}
        aria-current={target === step ? "step" : undefined}
        onClick={() => setOpen(false)}
        className={cn(
          "rounded-md transition-colors hover:text-wash-foreground",
          target === step ? "font-semibold text-wash-foreground" : "text-wash-muted",
        )}
      >
        {content}
      </StepLink>
    </li>
  );

  return (
    <nav
      aria-label="Your setup, step by step"
      className={cn(
        onWash,
        "flex flex-col px-5 pt-18 pb-4 max-lg:bg-wash lg:fixed lg:inset-y-0 lg:left-0 lg:w-[var(--pane)] lg:overflow-y-auto lg:px-12 lg:pt-24 lg:pb-8",
      )}
    >
      <ol className={cn("text-[22px] leading-[1.4] tracking-[-0.015em]", size)}>
        {entry(
          "use",
          uses.length > 0
            ? `This Mac is for ${joinWords(uses.map(phraseFor))}.`
            : "This is my Mac.",
        )}
        {QUESTION_STEPS.map((target) => {
          const lines = LINES.filter((line) => line.step === target)
            .map((line) => ({
              ...line,
              apps: items.filter((pkg) => lineFor(pkg.id) === line.key),
            }))
            .filter((line) => line.apps.length > 0);

          if (lines.length > 0) {
            const count = lines.reduce((total, line) => total + line.apps.length, 0);
            // On a phone this sits above the question, so a long answer is summed up.
            const summed = count > 4 && !open;
            return entry(
              target,
              <>
                {summed ? <span className="lg:hidden">{countApps(count)} so far.</span> : null}
                <span className={cn(summed && "max-lg:hidden")}>
                  {lines.map((line) => (
                    <Fragment key={line.key}>
                      {line.verb} <Apps apps={line.apps} />{" "}
                    </Fragment>
                  ))}
                </span>
              </>,
            );
          }
          if (position > STEPS.indexOf(target)) {
            return entry(target, SKIPPED[target]);
          }
          return entry(
            target,
            <>
              {BLANK[target]}{" "}
              <span
                aria-hidden="true"
                className="inline-block h-[0.8em] w-[3.4em] border-b-2 border-current"
              />
              <span className="sr-only">not answered yet</span>
            </>,
          );
        })}
        {others.length > 0 ? (
          <li className={cn("mb-[0.42em] text-wash-muted", !open && "max-lg:hidden")}>
            It also has <Apps apps={others} />
          </li>
        ) : null}
        {position > STEPS.indexOf("review") && !open ? (
          <li className="font-semibold lg:hidden">
            {step === "answer" ? "Now it’s installing." : "Now to install it."}
          </li>
        ) : null}
      </ol>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="min-h-9 self-start rounded-md text-[15px] font-semibold underline underline-offset-4 lg:hidden"
      >
        {open ? "Show less" : "See and change your whole setup"}
      </button>
      {length > 0 ? (
        <button
          type="button"
          onClick={onStartOver}
          className={cn(quietButton, "mt-auto self-start pt-4", !open && "max-lg:hidden")}
        >
          Start over
        </button>
      ) : null}
    </nav>
  );
}
