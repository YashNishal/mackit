"use client";

import { useDeferredValue, useSyncExternalStore } from "react";
import { isStep, type Step } from "@/lib/setup/flow";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  window.addEventListener("hashchange", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
    window.removeEventListener("hashchange", listener);
  };
}

function readStep(): Step {
  const hash = window.location.hash.slice(1);
  return isStep(hash) ? hash : "use";
}

function serverStep(): Step {
  return "use";
}

/** Moves to a step. Each one is a history entry, so Back works as expected. */
export function goToStep(step: Step) {
  if (step === readStep()) {
    return;
  }
  window.history.pushState(null, "", `#${step}`);
  for (const listener of listeners) {
    listener();
  }
}

/** Deferred, because a deferred change is what lets view transitions run. */
export function useStep(): Step {
  return useDeferredValue(useSyncExternalStore(subscribe, readStep, serverStep));
}
