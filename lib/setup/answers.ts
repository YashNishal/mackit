import { parsePackageId } from "@/lib/catalog/ids";
import { NO_ANSWERS, type Answers } from "@/lib/setup/flow";

const STORAGE_KEY = "mackit-setup";

const listeners = new Set<() => void>();
let answers = NO_ANSWERS;

function readSaved(): Answers {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    if (saved && typeof saved === "object" && "uses" in saved && "suggested" in saved) {
      const { uses, suggested } = saved;
      if (Array.isArray(uses) && Array.isArray(suggested)) {
        return {
          uses: uses.filter((use) => typeof use === "string"),
          suggested: suggested
            .map((id) => parsePackageId(String(id)))
            .filter((id) => id !== null),
        };
      }
    }
  } catch {
    // Blocked storage or damaged data: start with no answers.
  }
  return NO_ANSWERS;
}

export const answersStore = {
  get: () => answers,
  getServer: () => NO_ANSWERS,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  set(next: Answers) {
    answers = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // The answers still work until the page is reloaded.
    }
    for (const listener of listeners) {
      listener();
    }
  },
  /** Emptying the cart elsewhere also starts the questions over. */
  open(cartIsEmpty: boolean) {
    answersStore.set(cartIsEmpty ? NO_ANSWERS : readSaved());
  },
};
