import ts from "typescript";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { test } from "node:test";

const requireNode = createRequire(import.meta.url);
const jar = new Map();
const mocks = {
  "next/headers": {
    cookies: async () => ({
      get: (k) => (jar.has(k) ? { value: jar.get(k) } : undefined),
      set: (k, v) => jar.set(k, v),
      delete: (k) => jar.delete(k),
    }),
  },
};
const store = new Map();
const byLabel = (label) =>
  [...store.values()].filter((row) => row.label === label);
mocks["@rushdb/javascript-sdk"] = {
  RushDB: class {
    tx = {
      begin: async () => ({ commit: async () => {}, rollback: async () => {} }),
    };
    records = {
      async find({ labels, where, skip, limit }) {
        const rows = byLabel(labels[0]).filter((row) =>
          Object.entries(where).every(([k, v]) => row.data[k] === v),
        );
        return { data: rows.slice(skip, skip + limit), total: rows.length };
      },
      async create({ label, data }) {
        const id = crypto.randomUUID();
        store.set(id, { label, data, id });
      },
      async set({ target, label, data }) {
        assert.ok(store.has(target));
        store.set(target, { label, data, id: target });
      },
      async deleteById(id) {
        assert.ok(store.delete(id));
      },
    };
  },
};
function load(path) {
  const js = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const out = {};
  new Function("require", "exports", js)(
    (k) => mocks[k] ?? requireNode(k),
    out,
  );
  return out;
}
mocks["./rushdb"] = mocks["@/lib/rushdb"] = load("lib/rushdb.ts");
mocks["@/lib/attendance-time"] = load("lib/attendance-time.ts");
const session = (mocks["@/lib/session"] = load("lib/session.ts"));
const { POST } = load("app/api/get-access/code/route.ts");
const email = "tester@example.test";
async function post(token, address = email) {
  return (
    await POST(
      new Request("http://localhost/api/get-access/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: address, token }),
      }),
    )
  ).status;
}
test("code and session lifecycle using simulated provider responses", async () => {
  Object.assign(process.env, {
    RUSHDB_API_KEY: "fake",
    RESEND_API_KEY: "fake",
    WHIM_AUTH_SECRET: "x".repeat(64),
  });
  let code;
  globalThis.fetch = async (url, opts) => {
    assert.equal(url, "https://api.resend.com/emails");
    const body = JSON.parse(opts.body);
    assert.deepEqual(body.to, [email]);
    code = body.text.match(/\d{6}/)[0];
    return Response.json({ id: "test" });
  };
  assert.equal(await post(undefined, "bad"), 400);
  assert.equal(await post(), 200);
  const limited = await POST(new Request("http://localhost/api/get-access/code", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  }));
  assert.equal(limited.status, 429);
  const retry = Number(limited.headers.get("retry-after"));
  assert.ok(retry > 0 && retry <= 30);
  const challenge = jar.get("whim_challenge");
  assert.equal(await post(code, "other@example.test"), 400);
  assert.equal(await post(code), 200);
  assert.ok(jar.has("whim_session"));
  assert.notEqual(
    jar.get("whim_session"),
    byLabel("Whim_session")[0].data.digest,
  );
  jar.set("whim_challenge", challenge);
  assert.equal(await post(code), 400);
  const client = await session.sessionClient();
  assert.equal((await client.auth.getUser()).data.user.email, email);
  await checkAppearance();
  byLabel("Whim_profiles")[0].data.is_deactivated = true;
  assert.equal((await client.auth.getUser()).data.user, null);
  await client.auth.signOut();
  assert.ok(!jar.has("whim_session"));
  store.delete(byLabel("Whim_code")[0].id);
  assert.equal(await post(), 200);
  assert.equal(await post(code), 403);
  byLabel("Whim_profiles")[0].data.is_deactivated = false;
  store.delete(byLabel("Whim_code")[0].id);
  assert.equal(await post(), 200);
  for (let i = 0; i < 5; i++)
    assert.equal(await post(code === "000000" ? "111111" : "000000"), 400);
  assert.equal(await post(code), 400);
  store.delete(byLabel("Whim_code")[0].id);
  assert.equal(await post(), 200);
  byLabel("Whim_code")[0].data.expires = 0;
  assert.equal(await post(code), 400);
  delete process.env.RUSHDB_API_KEY;
  assert.equal(await post(), 503);
});
test("attendance filters, writes and settings use JSON records", async () => {
  process.env.RUSHDB_API_KEY = "fake";
  const db = mocks["./rushdb"].database();
  const logs = () => db.from("attendance_logs");
  const { data } = await logs()
    .insert({
      user_id: "user-a",
      event_label: "O'Brien",
      event_time: "2026-01-02T00:00:00Z",
    })
    .single();
  const rows = await logs()
    .select("event_label")
    .eq("user_id", "user-a")
    .gte("event_time", "2026-01-01")
    .lt("event_time", "2026-02-01")
    .order("event_time", { ascending: true });
  assert.deepEqual(rows.data, [{ event_label: "O'Brien" }]);
  const weekly_off_rules = [{ weekday: 1 }];
  await db
    .from("office_settings")
    .upsert({ user_id: "user-a", weekly_off_rules }, { onConflict: "user_id" });
  const settings = await db
    .from("office_settings")
    .select("weekly_off_rules")
    .eq("user_id", "user-a")
    .single();
  assert.deepEqual(settings.data.weekly_off_rules, weekly_off_rules);
  await logs().delete().eq("user_id", "user-b").eq("id", data.id);
  assert.equal(byLabel("Whim_attendance_logs").length, 1);
  await logs().delete().eq("user_id", "user-a").eq("id", data.id);
  assert.equal(byLabel("Whim_attendance_logs").length, 0);
  await assert.rejects(logs().delete().returns(), /Missing filter/);
});

test("dashboard recovers from a throttled attendance read without losing records", async () => {
  process.env.RUSHDB_API_KEY = "fake";
  const now = new Date().toISOString();
  await mocks["./rushdb"].database().from("attendance_logs")
    .insert({ user_id: "burst", event_type: "WFH", event_time: now }).single();
  let reads = 0;
  const SDK = mocks["@rushdb/javascript-sdk"];
  const Base = SDK.RushDB;
  SDK.RushDB = class extends Base {
    constructor() {
      super();
      const find = this.records.find;
      this.records.find = async (query) => {
        if (query.labels[0] === "Whim_attendance_logs" && ++reads === 1)
          throw new Error("429 Request rate limit of 10/s reached for this workspace");
        return find(query);
      };
    }
  };
  const original = mocks["@/lib/rushdb"];
  try {
    mocks["@/lib/rushdb"] = load("lib/rushdb.ts");
    const snapshot = await load("lib/attendance-settings.ts").getAttendanceSnapshot("burst");
    assert.equal(reads, 2);
    assert.equal(snapshot.logs.length, 1);
    assert.deepEqual(snapshot.settings.wfhDates, [{ date: mocks["@/lib/attendance-time"].attendanceDateKey(now) }]);
  } finally {
    SDK.RushDB = Base;
    mocks["@/lib/rushdb"] = original;
  }
});

async function checkAppearance() {
  const tokens = mocks["@/lib/design"] = load("lib/design.ts");
  const api = load("app/api/appearance/route.ts");
  const { userId, updatedAt } = await (await api.GET()).json();
  const appearance = { accent: "Jade", font: "WHIM", canvas: "#123456", fx: tokens.defaults };
  const save = (overrides) => api.POST(new Request("http://localhost/api/appearance", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, updatedAt, appearance, ...overrides }),
  }));
  assert.equal((await save({ userId: "different-account" })).status, 409);
  assert.equal((await save({ appearance: { ...appearance, canvas: "invalid" } })).status, 400);
  assert.equal((await save({})).status, 200);
  assert.equal((await save({})).status, 409);
  const current = await (await api.GET()).json();
  assert.deepEqual(current.appearance, appearance);
  assert.ok(current.updatedAt > updatedAt);
}

test("design feed supports conditional refresh and rejects unsupported sizes", async () => {
  const tokens = mocks["@/lib/design"] = load("lib/design.ts");
  const api = load("app/api/design/route.ts");
  const url = "http://localhost/api/design";
  const first = api.GET(new Request(url));
  assert.equal(first.status, 200);
  const data = await first.json();
  assert.ok(tokens.validDesign(data));
  assert.equal(tokens.validDesign({ ...data, chipHeight: 999 }), false);
  const cached = api.GET(new Request(url, { headers: { "If-None-Match": first.headers.get("ETag") } }));
  assert.equal(cached.status, 304);
});
