import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { OperaPreview } from "../.local/cloud/worker.js";
const read = (f) => readFileSync(".local/" + f, "utf8");
const env = Object.fromEntries(
  JSON.parse(read("cloud/meta.json")).bindings.map((b) => [b.name, b.text]),
);
const db = new DatabaseSync(":memory:");
const storage = {
  sql: {
    exec(s, ...args) {
      if (!args.length && s.startsWith("CREATE")) return db.exec(s);
      const q = db.prepare(s);
      return q.columns().length
        ? { toArray: () => q.all(...args) }
        : { rowsWritten: q.run(...args).changes };
    },
  },
  transactionSync(f) {
    db.exec("BEGIN");
    try {
      const v = f();
      db.exec("COMMIT");
      return v;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  },
};
let object = new OperaPreview({ storage }, env);
let cookie = "";
const call = (path, body) =>
  object.fetch(
    new Request("https://example.org/" + path, {
      method: body ? "POST" : "GET",
      body,
      headers: { cookie, "Content-Type": "application/json" },
    }),
  );
assert.equal((await call("api/catalog", "{}")).status, 401);
assert.equal((await call("enter", "password=incorrect")).status, 403);
const login = await call("enter", "password=" + read("view"));
assert.equal(login.status, 303);
cookie = login.headers.get("Set-Cookie").split(";")[0];
const catalog = await (await call("api/catalog", "{}")).json();
assert.ok(catalog.rows.length);
assert.equal((await call("api/admin", "{}")).status, 400);
const admin = await call("api/login", JSON.stringify({ key: read("rebekka") }));
assert.equal(admin.status, 200);
cookie += "; " + admin.headers.get("Set-Cookie").split(";")[0];
object = new OperaPreview({ storage }, env);
const state = await (await call("api/admin", "{}")).json();
assert.equal(state.who, "rebekka");
assert.equal((await call("ru")).status, 200);
assert.equal(
  (await call("hall.webp")).headers.get("Content-Type"),
  "image/webp",
);
console.log(
  "Worker gate, permissions, storage restart, static files OK",
  catalog.rows.length,
  state.rows.length,
);
