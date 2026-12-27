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
export const colors = {
  Blue: ["#103cff", "#fff"],
  Black: ["#060606", "#fff"],
  White: ["#fafafa", "#17181a"],
  Red: ["#d62135", "#fff"],
  Orange: ["#ffa829", "#221b12"],
  Jade: ["#33d875", "#062617"],
  Cyan: ["#3cd9e5", "#052b34"],
  Violet: ["#9232ce", "#fff"],
} as const;
export const defaults = {
  noise: 10,
  speed: 0,
  lines: 0,
  motion: 100,
  borders: 20,
  frost: 0,
};
export const limits = {
  noise: 60,
  speed: 24,
  lines: 60,
  motion: 200,
  borders: 100,
  frost: 1,
};

export const design = {
  schema: 1,
  colors, fonts, defaults, limits,
  calendar: { showSummary: true, dateSize: 12, chipSize: 9, weekdaySize: 10 },
  status: { present: "#00b843", departure: "#f87171", leave: "#dba400", remote: "#0062ff" },
  radius: 4, spacing: 16, chipHeight: 16, fieldHeight: 40,
};

export function parseAppearance(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const { accent, font, canvas, fx } = value as Record<string, unknown>;
  if (typeof canvas !== "string" || !(Object.hasOwn(colors, canvas) || /^#[a-f0-9]{6}$/i.test(canvas))
    || !accents.some(a => a === accent) || !fonts.some(f => f === font)
    || !fx || typeof fx !== "object") return null;
  const effects = { ...defaults };
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const n = (fx as Record<string, unknown>)[key];
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > limits[key]) return null;
    effects[key] = n;
  }
  return { accent: accent as typeof accents[number], font: font as typeof fonts[number], canvas, fx: effects };
}

export function validDesign(input: unknown): input is typeof design {
  const d = input as typeof design | undefined;
  const size = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
  const hex = (value: string) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  return d?.schema === 1 && typeof d.calendar?.showSummary === "boolean"
    && size(d.radius, 0, 24) && size(d.spacing, 4, 24)
    && size(d.fieldHeight, 36, 56) && size(d.chipHeight, 14, 24)
    && size(d.calendar.dateSize, 10, 16) && size(d.calendar.weekdaySize, 9, 12)
    && size(d.calendar.chipSize, 8, 12)
    && Object.keys(colors).every(key => hex(d.colors?.[key as keyof typeof colors]?.[0]))
    && Object.keys(design.status).every(key => hex(d.status?.[key as keyof typeof design.status]))
    && Object.keys(limits).every(key => size(d.defaults?.[key as keyof typeof limits], 0, limits[key as keyof typeof limits]));
}
