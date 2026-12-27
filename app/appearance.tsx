"use client";

import { useEffect, useSyncExternalStore } from "react";

export const defaultCanvas = "Black";

export const accents = [
  "Orange",
  "Blue",
  "Jade",
  "Violet",
  "Red",
  "Cyan",
] as const;
export const fonts = [
  "WHIM",
  "System",
  "Arial",
  "Georgia",
  "Mono",
  "Serif",
] as const;
const key = "whim.appearance";
const changed = "whim-appearance-change";

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(changed, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(changed, refresh);
  };
}

function read() {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

export function useAppearance() {
  const saved = useSyncExternalStore(subscribe, read, () => "");
  const [color, type, canvas] = saved.split("/");
  const accent = accents.find((item) => item === color) ?? accents[0];
  const font = fonts.find((item) => item === type) ?? fonts[0];
  function save(
    nextColor: typeof accent,
    nextFont: typeof font,
    preview = canvas || defaultCanvas,
  ) {
    try {
      localStorage.setItem(key, [nextColor, nextFont, preview].join("/"));
      window.dispatchEvent(new Event(changed));
      return true;
    } catch {
      return false;
    }
  }
  return { accent, font, save, canvas };
}

export function Appearance() {
  const { accent, font } = useAppearance();
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.whimAccent = accent;
    root.dataset.whimFont = font;
    return () => {
      delete root.dataset.whimAccent;
      delete root.dataset.whimFont;
    };
  }, [accent, font]);
  return null;
}
