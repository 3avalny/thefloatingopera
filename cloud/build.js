import {
  existsSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  mkdirSync,
} from "node:fs";
import { createHash, randomBytes } from "node:crypto";
const dir = ".local/cloud";
mkdirSync(dir, { recursive: true, mode: 0o700 });
const read = (f) => readFileSync(f, "utf8");
const write = (f, s) => writeFileSync(dir + "/" + f, s, { mode: 0o600 });
const s = read("server.js");
function part(a, b) {
  const x = s.indexOf(a),
    y = s.indexOf(b, x + 1);
  if (x < 0 || y < 0) throw Error("Missing application boundary " + a);
  return s.slice(x, y);
}
const app =
  part("function syncInbox", "function refresh") +
  "sql.exec(`" +
  part("CREATE TABLE IF NOT EXISTS listings", "function transaction(fn)") +
  part("const prefs =", "\nsyncInbox();") +
  part("function api(a", "// Metadata only")
    .replace("keys.indexOf(b.key)", "keys.indexOf(hash(String(b.key)))")
    .replace('req.headers.authorization === "Bearer " + keys[0]', "false")
    .replace(
      "session?.until > Date.now()",
      'session?.until > Date.now() && ["minnie","rebekka"].includes(session.who)',
    );
write(
  "worker.js",
  read("cloud/worker.js").replace("// INSERT_APPLICATION", () => app),
);
const assets = {};
for (const f of readdirSync("public", { recursive: true })) {
  const type = {
    css: "text/css",
    js: "text/javascript",
    jpg: "image/jpeg",
    webp: "image/webp",
    woff2: "font/woff2",
  }[f.split(".").pop()];
  if (type)
    assets["/" + f] = [type, readFileSync("public/" + f).toString("base64")];
}
const { day, issues } = !existsSync(".local/watch.json")
  ? { day: null, issues: [] }
  : JSON.parse(read(".local/watch.json"));
write(
  "bundle.js",
  "export const snapshot=" +
    JSON.stringify({ day, issues }) +
    ",template=" +
    JSON.stringify(read("public/index.html")) +
    ",assets=" +
    JSON.stringify(assets),
);
const bindings = [];
for (const role of ["view", "minnie", "rebekka"]) {
  const file = ".local/" + role;
  try {
    writeFileSync(file, randomBytes(18).toString("base64url"), {
      flag: "wx",
      mode: 0o600,
    });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
  }
  bindings.push({
    name: role.toUpperCase() + "_HASH",
    type: "secret_text",
    text: createHash("sha256").update(read(file).trim()).digest("hex"),
  });
}
bindings.push({
  type: "durable_object_namespace",
  name: "OPERA",
  class_name: "OperaPreview",
});
write(
  "meta.json",
  JSON.stringify({
    main_module: "worker.js",
    compatibility_date: "2025-11-01",
    compatibility_flags: ["nodejs_compat"],
    bindings,
    migrations: {
      new_tag: "v1",
      steps: [{ new_sqlite_classes: ["OperaPreview"] }],
    },
  }),
);
mkdirSync(dir + "/public", { recursive: true });
for (const f of ["public/core.js", "seed.js"]) write(f, read(f));
