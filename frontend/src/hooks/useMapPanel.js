import { useEffect, useState } from "react";

const WIDE = "(min-width: 961px)";
/** Same width as --panel-w in the stylesheet: clamp(420px, 31vw, 500px). */
const panelWidth = () => Math.min(500, Math.max(420, window.innerWidth * 0.31));

/** The panel floats over the map on wide screens; `inset` is how much of the map it covers. */
export function useMapPanel() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const change = () => setWide(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  const shown = open || !wide;
  return { shown, toggle: () => setOpen((v) => !v), inset: wide && shown ? panelWidth() + 14 : 0 };
}
