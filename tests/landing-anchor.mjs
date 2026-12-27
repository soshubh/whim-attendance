import * as design from "../lib/design.ts";
import postcss from "postcss";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(
  new URL("../app/(marketing)/components/landing-anchor.tsx", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2020,
  },
});

test("landing links replace the fragment and scroll again without duplicate history", () => {
  const location = new URL("http://localhost:3000/?view=local#top");
  const entries = [];
  const scrolls = [];
  const focused = [];
  const history = {
    pushState(data, title, url) {
      assert.equal(data, null);
      location.href = new URL(url, location).href;
      entries.push(location.href);
    },
  };
  const document = {
    getElementById(id) {
      return {
        focus(options) {
          assert.equal(options.preventScroll, true);
          focused.push(id);
        },
        scrollIntoView(options) {
          assert.equal(options.block, "start");
          assert.equal(options.behavior, "auto");
          scrolls.push(id);
        },
      };
    },
  };
  const exports = {};
  runInNewContext(outputText, {
    exports,
    require: createRequire(import.meta.url),
    window: { location, history },
    document,
  });
  for (const href of [
    "#top",
    "#product",
    "#how-it-works",
    "#setup",
    "#setup",
    "#android",
    "#iphone",
    "#iphone",
    "#updates",
    "#top",
  ]) {
    const link = exports.LandingAnchor({ href });
    assert.equal(link.props.href, href);
    let prevented = false;
    link.props.onNavigate({
      preventDefault() {
        prevented = true;
      },
    });
    assert.ok(prevented, "avoid Next's cached-route fragment append");
    assert.equal(location.href, "http://localhost:3000/?view=local" + href);
  }
  assert.equal(entries.length, 7);
  assert.deepEqual(
    focused,
    scrolls,
    "each activation must focus its scroll destination",
  );
  assert.deepEqual(scrolls, [
    "top",
    "product",
    "how-it-works",
    "setup",
    "setup",
    "android",
    "iphone",
    "iphone",
    "updates",
    "top",
  ]);
});

test("landing destinations accept programmatic focus without extra Tab stops", async () => {
  const page = readFileSync(
    new URL("../app/(marketing)/page.tsx", import.meta.url),
    "utf8",
  );
  const compiled = ts.transpileModule(page, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
    },
  });
  const updates = {
    from: () => updates,
    select: () => updates,
    not: () => updates,
    order: () => updates,
    limit: () => ({ data: [{ published_at: "2026-01-01", title: "Update" }] }),
  };
  const exports = {};
  const require = createRequire(import.meta.url);
  const platformModule = {};
  const platformCode = ts.transpileModule(
    readFileSync(new URL("../app/platforms.ts", import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  );
  runInNewContext(platformCode.outputText, {
    exports: platformModule,
    require: () => ({ default: require("../release.json") }),
  });
  const playground = {};
  const preview = ts.transpileModule(
    readFileSync(
      new URL("../app/(marketing)/playground.tsx", import.meta.url),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2020,
      },
    },
  );
  const imports = (name) => {
    if (name === "@/lib/design") return design;
    if (name === "react/jsx-runtime") return require(name);
    if (name === "react")
      return {
        Fragment: require("react").Fragment,
        useState: (value) => [value, () => {}],
        useEffect: () => {},
        useRef: (current) => ({ current }),
      };
    if (name === "./playground") return playground;
    if (name === "./color") return { contrast: () => "#fff" };
    if (name === "../appearance")
      return { defaultCanvas: "Black", fonts: [], useAppearance: () => ({}) };
    if (name === "@/components/ui/theme-provider")
      return { useTheme: () => ({}) };
    if (name === "../platforms") return platformModule;
    if (name === "@/lib/rushdb") return { database: () => updates };
    return { default: {} };
  };
  runInNewContext(preview.outputText, {
    exports: playground,
    require: imports,
  });
  runInNewContext(compiled.outputText, { exports, require: imports });
  const elements = [];
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node?.props) return;
    if (typeof node.type === "function") return visit(node.type(node.props));
    elements.push(node);
    visit(node.props.children);
  }
  visit(await exports.default());
  for (const id of [
    "top",
    "product",
    "how-it-works",
    "setup",
    "android",
    "iphone",
    "updates",
    "faq",
  ]) {
    const index = elements.findIndex((node) => node.props.id === id);
    assert.equal(elements[index]?.props.tabIndex, -1, id);
    if (id === "android" || id === "iphone") {
      const action = elements.slice(index + 1).find((node) => node.props.href);
      assert.ok(action);
      assert.ok(
        id === "android"
          ? action.props.download
          : action.props.href === "/setup",
      );
    }
  }
});

function destinationStyles() {
  const css = readFileSync(
    new URL("../app/(marketing)/home.module.css", import.meta.url),
    "utf8",
  );
  const rules = new Map();
  postcss.parse(css).walkRules((rule) => {
    if (rule.parent.params !== "selector(:focus-visible)") return;
    for (const selector of rule.selectors) {
      rules.set(
        selector,
        Object.fromEntries(rule.nodes.map((node) => [node.prop, node.value])),
      );
    }
  });
  return rules;
}

test("large anchor destinations use compact focus-visible cues, with native fallback", () => {
  const rules = destinationStyles();
  assert.equal(rules.get(".section:focus")?.outline, "none");
  assert.equal(rules.get(".top:focus")?.outline, "none");
  assert.equal(
    rules.get(".section:focus-visible > h2")?.["text-decoration-line"],
    "underline",
  );
  assert.match(
    rules.get(".top:focus-visible header :global(.marketing-brand)")?.outline ??
      "",
    /solid/,
  );
});

test("setup cues follow keyboard focus even if history leaves a stale :target", () => {
  const css = readFileSync(
    new URL("../app/(marketing)/home.module.css", import.meta.url),
    "utf8",
  );
  postcss.parse(css).walkRules((rule) => {
    if (rule.selector.includes(".paths"))
      assert.doesNotMatch(rule.selector, /:target\b/);
  });
  const rules = destinationStyles();
  assert.equal(rules.get(".paths article:focus")?.outline, "none");
  assert.equal(
    rules.get(".paths article:focus-visible > h3")?.["text-decoration-line"],
    "underline",
  );
});
