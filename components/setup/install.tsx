"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { TechnicalDetails } from "@/components/mackit/technical-details";
import { StepHeading, StepLink, quietButton, solidButton } from "@/components/setup/parts";
import { StepBar } from "@/components/setup/question";
import { goToStep } from "@/components/setup/use-step";
import type { CatalogPackage } from "@/lib/catalog/types";
import { buildInstallCommand } from "@/lib/installer/command";
import { countApps, INSTALL_STEPS, STEPS, type InstallStep } from "@/lib/setup/flow";
import { cn } from "@/lib/utils";

const NAMES: Record<InstallStep, string> = {
  copy: "Copy",
  terminal: "Open Terminal",
  paste: "Paste",
  answer: "Answer",
};

function Key({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-12 min-w-13 items-center justify-center rounded-[9px] border border-b-4 border-input bg-card px-4 font-sans font-semibold",
        wide && "min-w-28 sm:min-w-36",
      )}
    >
      {children}
    </kbd>
  );
}

function Terminal({ children }: { children: ReactNode }) {
  return (
    <div className="terminal-preview w-full max-w-[620px] overflow-hidden rounded-[12px] shadow-xl ring-1 ring-black/10">
      <div className="flex items-center gap-3 border-b border-white/10 px-3 py-2.5">
        <span aria-hidden="true" className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-[#ff5f57]" />
          <span className="size-2.5 rounded-full bg-[#febc2e]" />
          <span className="size-2.5 rounded-full bg-[#28c840]" />
        </span>
        <span className="flex-1 pr-10 text-center text-xs text-white/60">Terminal</span>
      </div>
      <pre className="max-h-48 overflow-auto p-4 font-mono text-[13px] leading-relaxed wrap-anywhere whitespace-pre-wrap">
        {children}
      </pre>
    </div>
  );
}

function Scene({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div
      role={label ? "img" : undefined}
      aria-label={label}
      className="mt-6 grid min-h-64 place-items-center rounded-[16px] bg-muted px-3.5 py-6 sm:p-9"
    >
      {children}
    </div>
  );
}

const cursor = (
  <span aria-hidden="true" className="inline-block h-[1.15em] w-[0.6em] bg-current align-[-0.22em]" />
);
const prompt = <span className="text-white/50">you@your-mac ~ % </span>;

export function Install({
  step,
  items,
  sha256,
  onShare,
}: {
  step: InstallStep;
  items: CatalogPackage[];
  sha256: string;
  onShare: () => void;
}) {
  const commandRef = useRef<HTMLElement>(null);
  const command = buildInstallCommand({
    origin: window.location.origin,
    ids: items.map((item) => item.id),
    sha256,
  });
  const onMac = /Mac/.test(navigator.platform) && navigator.maxTouchPoints <= 1;
  const index = STEPS.indexOf(step);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      toast.success("Command copied.");
      return true;
    } catch {
      if (commandRef.current) {
        window.getSelection()?.selectAllChildren(commandRef.current);
        toast.error("Copying is blocked here. The command is selected, so press ⌘ C.");
      } else {
        toast.error("Copying is blocked here. Go back to the first step to copy it by hand.");
      }
      return false;
    }
  }

  const screens: Record<
    InstallStep,
    { title: string; subtitle: string; body: ReactNode; action: ReactNode }
  > = {
    copy: {
      title: `Copy the command for your ${countApps(items.length)}`,
      subtitle:
        "A web page can’t install apps, so you hand your list to Terminal. It’s already on your Mac, and you’ll paste one thing into it.",
      body: (
        <>
          <Scene>
            <Terminal>
              <code ref={commandRef} tabIndex={0} aria-label="Command">
                {command}
              </code>
            </Terminal>
          </Scene>
          <TechnicalDetails label="What does this command do?" className="mt-6 text-base">
            <p className="max-w-[66ch] text-muted-foreground">
              It downloads MacKit’s installer, checks that the file is exactly the one we
              published, then installs each app on your list and skips any you already have. Your
              list isn’t sent to us.{" "}
              <Link href="/safety" className="text-foreground underline underline-offset-4">
                How MacKit stays safe
              </Link>
            </p>
          </TechnicalDetails>
        </>
      ),
      action: (
        <span className="flex items-center gap-5 max-lg:flex-1">
          <StepLink step="terminal" className={cn(quietButton, "max-sm:hidden")}>
            I’ve copied it
          </StepLink>
          <button
            type="button"
            className={cn(solidButton, "max-lg:flex-1")}
            onClick={async () => {
              if (await copy()) {
                goToStep("terminal");
              }
            }}
          >
            Copy command
          </button>
        </span>
      ),
    },
    terminal: {
      title: "Open Terminal",
      subtitle:
        "Hold Command and press Space. A search box appears in the middle of your screen. Type “Terminal” and press Return.",
      body: (
        <>
          <p className="mt-5 flex flex-wrap items-center gap-3">
            <Key>⌘ command</Key> and <Key wide>space</Key>
          </p>
          <Scene label="The Mac’s search box with Terminal typed in and the Terminal app as the first result">
            <div className="w-full max-w-[520px] overflow-hidden rounded-[16px] bg-popover text-popover-foreground shadow-xl ring-1 ring-foreground/10">
              <div className="flex items-center gap-3.5 border-b px-5 py-4 text-2xl">
                <Search className="size-6 text-muted-foreground" />
                <span className="border-r-2 border-ring pr-0.5">Terminal</span>
              </div>
              <div className="m-2 flex items-center gap-3.5 rounded-[10px] bg-primary/20 px-3 py-2.5">
                <span className="grid size-10 place-items-center rounded-[24%] bg-[#17181c] font-mono text-sm font-bold text-white ring-1 ring-white/25">
                  &gt;_
                </span>
                <span>
                  <span className="block leading-snug font-semibold">Terminal</span>
                  <span className="block text-[15px] text-muted-foreground">
                    Press Return to open it
                  </span>
                </span>
              </div>
            </div>
          </Scene>
        </>
      ),
      action: (
        <StepLink step="paste" className={cn(solidButton, "max-lg:flex-1")}>
          Terminal is open
        </StepLink>
      ),
    },
    paste: {
      title: "Paste, then press Return",
      subtitle:
        "Terminal is a plain window with a line of text ending in %. Click inside it, paste, and press Return.",
      body: (
        <>
          <p className="mt-5 flex flex-wrap items-center gap-3">
            <Key>⌘ command</Key> and <Key>V</Key> then <Key wide>return</Key>
          </p>
          <Scene label="A Terminal window with the command pasted after the percent sign">
            <Terminal>
              {prompt}
              {command.slice(0, 190)}…{cursor}
            </Terminal>
          </Scene>
          <p className="mt-4 text-muted-foreground">
            Nothing pasted?{" "}
            <button
              type="button"
              onClick={() => void copy()}
              className="rounded-md font-semibold text-foreground underline underline-offset-4"
            >
              Copy the command again
            </button>
          </p>
        </>
      ),
      action: (
        <StepLink step="answer" className={cn(solidButton, "max-lg:flex-1")}>
          I pressed Return
        </StepLink>
      ),
    },
    answer: {
      title: "Let it work, and answer if it asks",
      subtitle:
        "You’ll see text scroll by while your apps install. It may ask you two things, and it ends with a summary.",
      body: (
        <>
          <ol className="mt-7 grid gap-7">
            {[
              {
                title: "A question ending in [y/N]",
                body: "A new Mac needs a helper tool first. Type y and press Return to allow it.",
                screen: <>Install … now? [y/N] y{cursor}</>,
              },
              {
                title: "Your Mac password",
                body: "It’s the one you log in with, and it goes to your Mac, not to us. Nothing shows while you type. Press Return when done.",
                screen: <>Password:{cursor}</>,
              },
              {
                title: "A summary means it’s finished",
                body: "Your numbers may differ. Skipped apps were already there. If one fails, the rest still install. You can close Terminal.",
                screen: `MacKit summary\n  Installed: ${items.length}\n  Skipped:   0\n  Failed:    0`,
              },
            ].map((item) => (
              <li key={item.title} className="grid items-center gap-x-6 gap-y-3 md:grid-cols-2">
                <Terminal>{item.screen}</Terminal>
                <div>
                  <h2 className="text-xl font-semibold tracking-[-0.01em]">{item.title}</h2>
                  <p className="mt-1 text-muted-foreground">{item.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <TechnicalDetails label="I want to stop it" className="mt-7 text-base">
            <p className="text-muted-foreground">
              Click the Terminal window, hold Control, and press C. Apps that already finished
              stay installed.
            </p>
          </TechnicalDetails>
        </>
      ),
      action: (
        <Link href="/" className={cn(solidButton, "max-lg:flex-1")}>
          Done
        </Link>
      ),
    },
  };

  const screen = screens[step];

  return (
    <>
      <div className="w-full max-w-[820px] flex-1">
        {!onMac && step === "copy" ? (
          <div className="mb-6 rounded-[14px] bg-primary/20 p-5">
            <p>
              The next steps happen on the Mac you’re setting up. If that isn’t this device, open
              your list there.
            </p>
            <button type="button" onClick={onShare} className={quietButton}>
              Copy link to this list
            </button>
          </div>
        ) : null}
        <ol aria-label="Install steps" className="mb-5 flex flex-wrap gap-x-3.5 gap-y-1 text-[15px] sm:gap-x-6 sm:text-base">
          {INSTALL_STEPS.map((target, position) => (
            <li key={target}>
              <StepLink
                step={target}
                aria-current={target === step ? "step" : undefined}
                className={cn(
                  "inline-block rounded-[3px] border-b-2 py-1.5",
                  target === step
                    ? "border-primary font-semibold"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <span className="max-sm:hidden">{position + 1}. </span>
                {NAMES[target]}
              </StepLink>
            </li>
          ))}
        </ol>
        <StepHeading autoFocus className="text-3xl leading-[1.12] lg:text-[2.75rem]">
          {screen.title}
        </StepHeading>
        <p className="mt-3 max-w-[62ch] text-base leading-7 text-muted-foreground lg:text-lg">
          {screen.subtitle}
        </p>
        {screen.body}
      </div>
      <StepBar>
        <StepLink step={STEPS[index - 1]} className={quietButton}>
          Back
        </StepLink>
        {screen.action}
      </StepBar>
    </>
  );
}
