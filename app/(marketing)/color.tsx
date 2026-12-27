"use client";
import { useState } from "react";
import s from "./playground.module.css";

export function contrast(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const n = parseInt(hex.slice(i, i + 2), 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000" : "#fff";
}

export function Picker({
  color,
  change,
}: {
  color: string;
  change: (hex: string) => void;
}) {
  const [lastHue, setHue] = useState(0);
  const [r, g, b] = [1, 3, 5].map(
    (i) => parseInt(color.slice(i, i + 2), 16) / 255,
  );
  const value = Math.max(r, g, b),
    delta = value - Math.min(r, g, b);
  const hue = delta
    ? ((value === r
        ? (g - b) / delta
        : value === g
          ? 2 + (b - r) / delta
          : 4 + (r - g) / delta) *
        60 +
        360) %
      360
    : lastHue;
  const sat = value ? delta / value : 0;
  function update(h: number, x: number, y: number) {
    const channel = (offset: number) => {
      const k = (offset + h / 60) % 6;
      return Math.round(255 * y * (1 - x * Math.max(0, Math.min(k, 4 - k, 1))))
        .toString(16)
        .padStart(2, "0");
    };
    setHue(h);
    change("#" + channel(5) + channel(3) + channel(1));
  }
  function point(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    update(
      hue,
      clamp((e.clientX - rect.left) / rect.width),
      clamp(1 - (e.clientY - rect.top) / rect.height),
    );
  }
  return (
    <>
      <div
        className={s.picker}
        style={{ backgroundColor: `hsl(${hue} 100% 50%)` }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
        }}
      >
        <span style={{ left: sat * 100 + "%", top: (1 - value) * 100 + "%" }} />
      </div>
      <input
        type="range"
        aria-label="Hue"
        className={s.hue}
        min={0}
        max={359}
        value={Math.round(hue)}
        onChange={(e) => update(e.target.valueAsNumber, sat || 1, value || 1)}
      />
      <label className={s.row}>
        Custom color {color}
        <input
          type="color"
          value={color}
          onChange={(e) => change(e.target.value)}
        />
      </label>
    </>
  );
}
