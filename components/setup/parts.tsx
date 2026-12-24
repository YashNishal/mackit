"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { PackageIcon } from "@/components/mackit/package-icon";
import { goToStep } from "@/components/setup/use-step";
import type { CatalogPackage } from "@/lib/catalog/types";
import { purposeOf, type Step } from "@/lib/setup/flow";
import { cn } from "@/lib/utils";

const BUTTON =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] px-6 py-2.5 text-center text-base font-semibold transition-[filter,translate] hover:brightness-110 active:translate-y-px";

/** For buttons on the amber wash, and for the main action beside it. */
export const solidButton = cn(BUTTON, "bg-wash-solid text-wash-solid-foreground");
export const quietButton =
  "inline-flex min-h-12 items-center rounded-md px-1 text-base font-semibold underline decoration-1 underline-offset-[5px] hover:decoration-2";

/** Keeps the focus ring visible on amber, where the usual amber ring would vanish. */
export const onWash = "text-wash-foreground [--ring:var(--wash-foreground)] [--background:var(--wash)]";

export function StepLink({
  step,
  onClick,
  ...props
}: { step: Step } & Omit<ComponentProps<"a">, "href">) {
  return (
    <a
      {...props}
      href={`#${step}`}
      onClick={(event) => {
        onClick?.(event);
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }
        event.preventDefault();
        goToStep(step);
      }}
    />
  );
}

/** The heading takes focus when its step opens, so screen readers announce it. */
export function StepHeading({
  autoFocus,
  className,
  children,
  ...props
}: { autoFocus: boolean } & ComponentProps<"h1">) {
  const ref = useRef<HTMLHeadingElement>(null);
  const focusOnMount = useRef(autoFocus);

  useEffect(() => {
    if (focusOnMount.current) {
      ref.current?.focus({ preventScroll: true });
    }
  }, []);

  return (
    <h1
      {...props}
      ref={ref}
      tabIndex={-1}
      className={cn(
        "font-display font-bold tracking-[-0.03em] text-balance focus-visible:ring-0 focus-visible:ring-offset-0",
        className,
      )}
    >
      {children}
    </h1>
  );
}

export function Tick({ checked, className }: { checked: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-[7px] border-2 border-current",
        className,
      )}
    >
      <Check strokeWidth={3.2} className={cn("size-4", !checked && "opacity-0")} />
    </span>
  );
}

export function AppRow({
  pkg,
  selected,
  onToggle,
}: {
  pkg: CatalogPackage;
  selected: boolean;
  onToggle: (pkg: CatalogPackage) => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onToggle(pkg)}
        className={cn(
          "flex h-full min-h-[70px] w-full items-center gap-3.5 rounded-[14px] px-3 py-2.5 text-left transition-colors",
          selected ? "bg-primary/20" : "hover:bg-foreground/[0.05]",
        )}
      >
        <PackageIcon pkg={pkg} />
        <span className="min-w-0 flex-1">
          <span className="block leading-snug font-semibold">{pkg.name}</span>
          <span
            className={cn(
              "block text-[15px] leading-snug",
              selected ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {purposeOf(pkg)}
          </span>
        </span>
        <Tick
          checked={selected}
          className={
            selected
              ? "border-wash-solid bg-wash-solid text-wash-solid-foreground"
              : "text-muted-foreground/60"
          }
        />
      </button>
    </li>
  );
}

/** An app inside a sentence. Never split from its icon at a line break. */
export function InlineApp({ pkg, children }: { pkg: CatalogPackage; children: ReactNode }) {
  return (
    <span className="whitespace-nowrap">
      <span className="dock-land mr-[0.22em] relative -top-[0.09em] inline-block align-middle [&_.icon-tile]:size-[1.15em] [&_.icon-tile]:rounded-[24%] [&_img]:size-[68%] [&_svg]:size-[68%]">
        <PackageIcon pkg={pkg} size="sm" />
      </span>
      {children}
    </span>
  );
}
