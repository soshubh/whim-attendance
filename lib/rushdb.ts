import { RushDB, type Transaction } from "@rushdb/javascript-sdk";
import { randomInt, randomUUID } from "node:crypto";

type Values = Record<string, unknown>;
type Row = {
  id: string;
  user_id: string;
  email: string;
  role: string;
  full_name: string;
  onboarding_completed: boolean;
  is_deactivated: boolean;
  updated_at: string;
  created_at: string;
  last_sign_in_at: string;
  event_time: string;
  published_at: string | null;
  meta: string;
  title: string;
  copy: string;
};

let client: RushDB | undefined;
function connection() {
  const key = process.env.RUSHDB_API_KEY;
  if (!key) throw new Error("Missing RushDB key");
  return (client ??= new RushDB(key));
}

export async function atomic<T>(
  work: (tx: Transaction) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const tx = await connection().tx.begin();
    try {
      const result = await work(tx);
      await tx.commit();
      return result;
    } catch (error) {
      await tx.rollback().catch(() => {});
      if (
        attempt >= 2 ||
        !(error instanceof Error) ||
        !error.message.includes("transaction_conflict")
      )
        throw error;
    }
  }
}

const options = {
  capitalizeLabels: false,
  suggestTypes: true,
  convertNumericValuesToNumbers: false,
};
function encode(values: Values) {
  return Object.fromEntries(
    Object.entries(values)
      .filter(([key, value]) => !key.startsWith("__") && value != null)
      .map(([key, value]) => {
        if (key === "weekly_off_rules" && typeof value !== "string")
          return [key, JSON.stringify(value)];
        if (key === "event_time" && typeof value === "string")
          return [key, new Date(value).toISOString()];
        if (!["string", "number", "boolean"].includes(typeof value))
          throw new Error("Invalid record property: " + key);
        return [key, value];
      }),
  );
}

type Entry = { target: string; values: Values };
export async function findRecords(
  label: string,
  where: Values,
  tx?: Transaction,
) {
  const rows: Entry[] = [];
  for (;;) {
    const readPage = () => connection().records.find(
      {
        labels: [label],
        where,
        skip: rows.length,
        limit: 100,
      },
      tx,
    );
    let page;
    for (let attempt = 0; ; attempt++) {
      try {
        page = await readPage();
        break;
      } catch (error) {
        // RushDB enforces a per-second workspace quota. Never replay a write.
        if (tx || attempt >= 2 || !(error instanceof Error) || !/^429\b/.test(error.message))
          throw error;
        const delay = 1000 * 2 ** attempt + randomInt(250);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
    for (const item of page.data)
      rows.push({ target: item.id, values: item.data });
    if (!page.data.length || rows.length >= page.total) return rows;
  }
}

export async function saveRecord(
  label: string,
  values: Values,
  tx?: Transaction,
  existing?: Entry,
) {
  const data = encode({ ...existing?.values, ...values });
  const records = connection().records;
  if (existing) {
    await records.set({ target: existing.target, label, data, options }, tx);
  } else {
    await records.create({ label, data, options }, tx);
  }
  return data;
}

function compare(a: unknown, b: unknown) {
  if (a === b) return 0;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a) < String(b) ? -1 : 1;
}

class Query {
  private where: Values = {};
  private filters: ((row: Values) => boolean)[] = [];
  private sort: ((a: Values, b: Values) => number)[] = [];
  private columns = "id";
  private cap?: number;
  private mode = "read";
  private payloads: Values[] = [];
  private conflict = "";
  constructor(private table: string) {
    if (!/^[a-z][a-z0-9_]*$/.test(table)) throw new Error("Invalid table");
  }
  eq(k: string, v: unknown) {
    if (
      typeof v !== "string" &&
      typeof v !== "number" &&
      typeof v !== "boolean"
    )
      throw new Error("Invalid equality filter");
    this.where[k] = v;
    this.filters.push((row) => row[k] === v);
    return this;
  }
  lt(k: string, v: unknown) {
    this.filters.push((row) => row[k] != null && compare(row[k], v) < 0);
    return this;
  }
  lte(k: string, v: unknown) {
    this.filters.push((row) => row[k] != null && compare(row[k], v) <= 0);
    return this;
  }
  gte(k: string, v: unknown) {
    this.filters.push((row) => row[k] != null && compare(row[k], v) >= 0);
    return this;
  }
  in(k: string, v: unknown[]) {
    this.filters.push((row) => v.includes(row[k]));
    return this;
  }
  not(k: string, op: "is", v: null) {
    if (op !== "is" || v !== null) throw new Error("Invalid filter");
    this.filters.push((row) => row[k] != null);
    return this;
  }
  select(fields: string) {
    this.columns = fields;
    return this;
  }
  order(k: string, opt: { ascending: boolean; nullsFirst?: boolean }) {
    this.sort.push((a, b) => {
      if (a[k] == null || b[k] == null)
        return (
          (Number(a[k] == null) - Number(b[k] == null)) *
          (opt.nullsFirst ? -1 : 1)
        );
      return compare(a[k], b[k]) * (opt.ascending ? 1 : -1);
    });
    return this;
  }
  limit(count: number) {
    if (!Number.isSafeInteger(count) || count < 1)
      throw new Error("Invalid limit");
    this.cap = count;
    return this;
  }
  insert(values: Values | Values[]) {
    this.mode = "insert";
    this.payloads = Array.isArray(values) ? values : [values];
    return this;
  }
  upsert(values: Values, opt: { onConflict: string }) {
    this.mode = "merge";
    this.payloads = [values];
    this.conflict = opt.onConflict;
    return this;
  }
  update(values: Values) {
    this.mode = "update";
    this.payloads = [values];
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }

  private async run() {
    const label = "Whim_" + this.table;
    const project = (row: Values) =>
      Object.fromEntries(
        this.columns.split(",").map((field) => {
          const key = field.trim();
          const value = row[key] ?? null;
          return [
            key,
            key === "weekly_off_rules" && typeof value === "string"
              ? JSON.parse(value)
              : value,
          ];
        }),
      );
    if (this.mode === "insert") {
      const rows = this.payloads.map((payload) => ({
        id: ["attendance_logs", "office_logs", "office_day_settings"].includes(
          this.table,
        )
          ? randomInt(2 ** 47)
          : randomUUID(),
        created_at: new Date().toISOString(),
        ...payload,
      }));
      if (rows.length === 1) return [project(await saveRecord(label, rows[0]))];
      return atomic(async (tx) => {
        const result = [];
        for (const row of rows)
          result.push(project(await saveRecord(label, row, tx)));
        return result;
      });
    }
    const matches = async (tx?: Transaction) => {
      const rows = (await findRecords(label, this.where, tx)).filter(
        ({ values }) => this.filters.every((filter) => filter(values)),
      );
      if (this.sort.length)
        rows.sort((a, b) => {
          for (const order of this.sort) {
            const diff = order(a.values, b.values);
            if (diff) return diff;
          }
          return 0;
        });
      return rows.slice(0, this.cap);
    };
    if (this.mode === "read")
      return (await matches()).map((row) => project(row.values));
    if (this.mode === "merge")
      this.eq(this.conflict, this.payloads[0][this.conflict]);
    if (!this.filters.length) throw new Error("Missing filter");
    return atomic(async (tx) => {
      const rows = await matches(tx);
      if (this.mode === "delete") {
        for (const row of rows)
          await connection().records.deleteById(row.target, tx);
        return [];
      }
      if (this.mode === "merge") {
        if (rows.length > 1) throw new Error("Ambiguous record");
        return [
          project(await saveRecord(label, this.payloads[0], tx, rows[0])),
        ];
      }
      const result = [];
      for (const row of rows)
        result.push(
          project(await saveRecord(label, this.payloads[0], tx, row)),
        );
      return result;
    });
  }
  async returns<T = Row[]>() {
    const data = (await this.run()) as T;
    return { data, error: null as Error | null };
  }
  async maybeSingle<T = Row>() {
    const rows = await this.run();
    if (rows.length > 1) throw new Error("Ambiguous record");
    return { data: (rows[0] ?? null) as T | null, error: null as Error | null };
  }
  async single<T = Row>() {
    const { data } = await this.maybeSingle<T>();
    if (!data) throw new Error("Record not found");
    return { data, error: null as Error | null };
  }
  then<A, B>(
    ok: (v: { data: Row[]; error: Error | null }) => A,
    fail: (e: unknown) => B,
  ) {
    return this.returns().then(ok, fail);
  }
}

export function database() {
  return { from: (table: string) => new Query(table) };
}
