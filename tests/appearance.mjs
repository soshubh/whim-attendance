import * as design from "../lib/design.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

test("preview choices persist across dashboard mounts and are scoped to the app", () => {
  const { outputText } = ts.transpileModule(
    readFileSync(new URL("../app/appearance.tsx", import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
  );
  const dataset = {};
  const storage = new Map();
  const exports = {};
  let cleanup;
  runInNewContext(outputText, {
    exports, Event, window: new EventTarget(),
    document: { documentElement: { dataset } },
    localStorage: {
      getItem: key => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
    },
    require: name => name === "@/lib/design" ? design : ({
      useSyncExternalStore: (_, read) => read(),
      useEffect: effect => { cleanup = effect(); },
    }),
  });
  assert.equal(exports.useAppearance().save("Jade", "System"), true);
  assert.equal(exports.useAppearance().canvas, "Black");
  exports.Appearance();
  assert.deepEqual(dataset, { whimAccent: "Jade", whimFont: "System" });
  cleanup();
  assert.deepEqual(dataset, {});
  exports.Appearance();
  assert.equal(dataset.whimAccent, "Jade");
  cleanup();
  storage.set("whim.appearance", "invalid/value");
  exports.Appearance();
  assert.deepEqual(dataset, { whimAccent: "Orange", whimFont: "WHIM" });
});
