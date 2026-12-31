import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const ThemeContext = createContext(null);
export const LOOKS = [["coast", "Coastal Morning"], ["forest", "Forest Mist"], ["dawn", "Mountain Dawn"], ["lotus", "Lotus Pond"]];

const load = (key, fallback) => {
  try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
};

/** Mirrors a setting onto <html data-*> and remembers it; the default value is stored as "nothing". */
function useRootSetting(attr, key, fallback) {
  const [value, setValue] = useState(() => load(key, fallback));
  useEffect(() => {
    const root = document.documentElement;
    if (value === fallback) delete root.dataset[attr];
    else root.dataset[attr] = value;
    try {
      if (value === fallback) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch { /* private mode */ }
  }, [attr, key, fallback, value]);
  return [value, setValue];
}

/** One theme at a time, applied to the whole app, plus the motion preference. */
export function ThemeProvider({ children }) {
  const [look, setLook] = useRootSetting("palette", "safetrip_look", "coast");
  const [motion, setMotion] = useRootSetting("motion", "safetrip_motion", "full");
  const nextLook = useCallback(() => setLook((now) => LOOKS[(LOOKS.findIndex(([k]) => k === now) + 1) % LOOKS.length][0]), [setLook]);
  const value = useMemo(() => ({ look, setLook, nextLook, motion, setMotion }), [look, setLook, nextLook, motion, setMotion]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
