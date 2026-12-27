import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

function load(path, modules = {}) {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, name => modules[name]);
  return exports;
}

const office = { lat: 10.25, lng: -15.75, radius: 150, enabled: true };
test("office settings are private, validated and scoped to the authenticated user", async () => {
  let user = null;
  const rows = new Map();
  const db = {
    auth: { getUser: async () => ({data: {user}}) },
    from(table) {
      assert.equal(table, "office_preferences");
      return {
        upsert({user_id, ...record}, options) {
          assert.equal(options.onConflict, "user_id");
          rows.set(user_id, record);
        },
        select() { return this; },
        eq(key, id) {
          assert.equal(key, "user_id");
          return {maybeSingle: () => ({data: rows.get(id) ?? null})};
        },
      };
    },
  };
  const { GET, PUT } = load("app/api/settings/office/route.ts", {
    "@/lib/session": {sessionClient: async () => db},
    "next/server": {NextResponse: Response},
  });
  const get = () => GET(new Request("https://example.org"));
  const put = data => PUT(new Request("https://example.org", {
    method: "PUT", headers: {"Content-Type":"application/json"}, body: JSON.stringify(data),
  }));
  assert.equal((await get()).status, 401);
  assert.equal((await put(office)).status, 401);
  user = {id:"first"};
  for (const invalid of [{lat:91},{lng:-181},{radius:1},{enabled:"true"},{lat:null}])
    assert.equal((await put({...office,...invalid})).status, 400);
  assert.equal(rows.size, 0);
  assert.equal((await put({...office,user_id:"second"})).status, 200);
  const response = await get();
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await response.json(), {office});
  user = {id:"second"};
  assert.deepEqual(await (await get()).json(), {office:null});
});
