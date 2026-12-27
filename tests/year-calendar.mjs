import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const source = readFileSync(new URL("../app/(product)/dashboard/components/year-calendar.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const components = {};
new Function("exports", "require", outputText)(components, createRequire(import.meta.url));

for (const year of [2026, 2028]) {
  test(`year calendar renders all dates and correct weekday offsets in ${year}`, () => {
    const html = renderToStaticMarkup(createElement(components.YearCalendar, {
      year, today: "2026-12-27", weekdays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    }));
    assert.equal(html.match(/aria-label="Open /g).length, 12);
    assert.equal(html.match(/aria-label="\d+ /g).length, year === 2028 ? 366 : 365);
    assert.equal(html.includes("29 February"), year === 2028);
    assert.equal(html.includes('aria-current="date"'), year === 2026);
    const starts = [...html.matchAll(/grid-column-start:(\d)/g)].map(match => Number(match[1]));
    assert.deepEqual(starts, Array.from({ length: 12 }, (_, i) => new Date(year, i, 1).getDay() + 1));
  });
}
