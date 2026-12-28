/**
 * Mount the React learning dashboard inside the existing vanilla page.
 *
 * The twelve classic scripts keep running untouched. This bundle owns exactly one
 * element, #learning-root, and talks to the rest of the app through a single
 * window event rather than shared globals, so neither side can break the other by
 * changing script load order.
 */

import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import LearningDashboard from "./LearningDashboard";
import "./learning.css";

const TAB_EVENT = "helios:tab";
const TAB_NAME = "learning";

/** True when the learning panel is the one on screen right now. */
function panelIsActive(): boolean {
  const panel = document.querySelector(`[data-panel="${TAB_NAME}"]`);
  return panel?.classList.contains("active") ?? false;
}

function Root() {
  // Classic scripts finish parsing before a module script runs, so a deep link to
  // #learning fires showTab before React exists. Seeding from the DOM catches that
  // case; the event listener catches every later visit.
  const [activated, setActivated] = useState(panelIsActive);

  useEffect(() => {
    if (activated) {
      return;
    }

    function handleTabChange(event: Event) {
      const detail = (event as CustomEvent<{ tab?: string }>).detail;
      if (detail?.tab === TAB_NAME) {
        // Latching rather than tracking visibility: once loaded, returning to the
        // tab should be instant instead of refetching on every click.
        setActivated(true);
      }
    }

    window.addEventListener(TAB_EVENT, handleTabChange);
    return () => window.removeEventListener(TAB_EVENT, handleTabChange);
  }, [activated]);

  return <LearningDashboard active={activated} />;
}

const container = document.getElementById("learning-root");
if (container) {
  createRoot(container).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  );
}
