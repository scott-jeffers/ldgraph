import { useEffect, useState } from "react";

const QUERY = "(pointer: coarse)";

/** True on a touch screen without a mouse, where hit targets need to be bigger. */
export function useCoarse(): boolean {
  const [coarse, setCoarse] = useState(() => typeof matchMedia === "function" && matchMedia(QUERY).matches);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const m = matchMedia(QUERY);
    const on = () => setCoarse(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return coarse;
}
