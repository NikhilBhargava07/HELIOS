/**
 * Load the learning summary once the dashboard is actually visible.
 *
 * HELIOS renders every tab into the same page and toggles an `active` class, so a
 * naive fetch on mount would spend a request on a panel nobody opened. The hook
 * therefore waits for `enabled`, and aborts in flight on unmount so a user who
 * leaves the tab mid-request does not get a state update on a dead tree.
 */

import { useCallback, useEffect, useState } from "react";
import { getJson } from "./api";
import type { LearningSummary } from "./types";

export type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: LearningSummary };

export function useLearning(enabled: boolean): {
  state: LoadState;
  reload: () => void;
} {
  const [state, setState] = useState<LoadState>({ status: "idle" });
  // Bumping this re-runs the effect, which is how a manual reload re-fetches
  // without duplicating the request logic outside the effect.
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const controller = new AbortController();
    setState({ status: "loading" });

    getJson<LearningSummary>("/api/learning", controller.signal)
      .then((data) => setState({ status: "ready", data }))
      .catch((error: unknown) => {
        // An abort is this component tidying up after itself, not a failure worth
        // showing: the panel is already gone by the time it fires.
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setState({
          status: "error",
          message: error instanceof Error ? error.message : "Something went wrong.",
        });
      });

    return () => controller.abort();
  }, [enabled, attempt]);

  return { state, reload };
}
