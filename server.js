import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, mkdirSync, existsSync, writeFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import seed from "./seed.js";
import {
  active,
  current,
  day,
  labels,
  mail,
  matches,
  tr,
  esc,
} from "./public/core.js";
const dir = process.env.DATA || ".local";
mkdirSync(dir, { recursive: true, mode: 0o700 });
const token = () => randomBytes(32).toString("base64url"),
  hash = (x) => createHash("sha256").update(x).digest("hex");
function watch() {
  return existsSync(dir + "/watch.json")
    ? JSON.parse(readFileSync(dir + "/watch.json", "utf8"))
    : { issues: [] };
}
function syncInbox() {
  const w = watch();
  const known = all().flatMap((x) =>
    [x.data, x.draft].filter(Boolean).map((s) => url(parse(s).url)),
  );
  for (const v of w.issues) {
    if (!v.reason.startsWith("Новая") || known.includes(url(v.url))) continue;
    const id = "watch-" + hash(v.url).slice(0, 15);
    if (get("dismissed:" + id)) continue;
    const draft = {
      id,
      org: v.org,
      url: v.url,
      hold: true,
      checked: "",
      zone: "",
      types: [],
      roles: [],
      voices: [],
      kinds: [],
      title: "Awaiting review|На проверке",
      deadline: "",
      city: "",
      description: "",
      requirements: "",
    };
    const inserted = q(
      "INSERT OR IGNORE INTO listings(id,draft) VALUES(?,?)",
    ).run(id, json(draft));
    if (inserted.changes) audit("watcher", "Ссылка в черновики", v);
  }
}
function refresh() {
  if (process.env.DATA || watch().day === day()) return;
  execFile("python3", ["watcher.py"], { timeout: 300000 }, (err) => {
    if (err) audit("watcher", "Ошибка сбора", err.message);
    else {
      syncInbox();
      audit("watcher", "Проверка источников", watch().issues);
    }
  });
}
const keys = ["minnie", "rebekka"].map((name) => {
  const file = dir + "/" + name;
  if (!existsSync(file)) writeFileSync(file, token(), { mode: 0o600 });
  return readFileSync(file, "utf8").trim();
});
const db = new DatabaseSync(dir + "/preview.db"),
  q = (s) => db.prepare(s),
  json = JSON.stringify,
  parse = JSON.parse;
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS listings(id TEXT PRIMARY KEY, data TEXT,draft TEXT,published INTEGER,pin INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS events(at INTEGER,actor TEXT,action TEXT,detail TEXT);
CREATE TABLE IF NOT EXISTS settings(id TEXT PRIMARY KEY,data TEXT);
CREATE TABLE IF NOT EXISTS subs(id INTEGER PRIMARY KEY,email TEXT UNIQUE,prefs TEXT,confirm TEXT,expires INTEGER,manage TEXT,stop TEXT,since INTEGER,last INTEGER,enabled INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sent(sub INTEGER,listing TEXT,PRIMARY KEY(sub,listing));
CREATE TABLE IF NOT EXISTS mailbox(id INTEGER PRIMARY KEY,sub INTEGER,at INTEGER,subject TEXT,body TEXT);
CREATE TABLE IF NOT EXISTS reports(id TEXT,note TEXT,at INTEGER);`);
const audit = (who, action, data) =>
  q("INSERT INTO events VALUES(?,?,?,?)").run(
    Date.now(),
    who,
    action,
    json(data),
  );
const get = (k) =>
  parse(q("SELECT data FROM settings WHERE id=?").get(k)?.data || "null");
const set = (k, d) =>
  q("INSERT OR REPLACE INTO settings VALUES(?,?)").run(k, json(d));
if (!get("setup")) {
  const initial = Date.now();
  seed.forEach((r, i) =>
    q("INSERT OR IGNORE INTO listings(id,data,published) VALUES(?,?,?)").run(
      r.id,
      json(r),
      initial - i,
    ),
  );
  set("setup", true);
}
const all = () =>
  q("SELECT * FROM listings ORDER BY pin DESC,published DESC").all();
const live = () =>
  all()
    .filter((x) => x.data && active(parse(x.data)))
    .map((x) => ({ ...parse(x.data), pin: x.pin, published: x.published }));
const check = (ok, msg = "Проверьте поля / Check fields") => {
  if (!ok) throw Error(msg);
};
function url(s) {
  const u = new URL(s);
  check(u.protocol === "https:" && !u.username && !u.password);
  u.hash = "";
  for (const k of [...u.searchParams.keys()])
    if (k.startsWith("utm_")) u.searchParams.delete(k);
  return u.href.replace(/\/$/, "");
}
function filters(f) {
  check(f && typeof f === "object");
  for (const [k, v] of Object.entries(f))
    check(
      Object.hasOwn(labels, k) &&
        Array.isArray(v) &&
        v.every(
          (x) =>
            typeof x === "string" &&
            (k === "country"
              ? /^[A-Z]{2}$/.test(x)
              : Object.hasOwn(labels[k], x)),
        ),
    );
}
function bilingual(x) {
  check(
    typeof x === "string" &&
      x.split("|").length === 2 &&
      x.split("|").every((t) => t.trim()),
    "Нужны обе версии через |",
  );
}
const date = (x) =>
  /^\d{4}-\d\d-\d\d$/.test(x) && new Date(x).toISOString().startsWith(x);
function validate(r) {
  check(
    typeof r.id === "string" &&
      /^[a-z0-9][a-z0-9-]{1,79}$/.test(r.id) &&
      r.org?.trim() &&
      r.season?.trim() &&
      typeof r.zone === "string" &&
      r.zone &&
      date(r.checked) &&
      r.checked <= day(),
  );
  check(
    date(r.deadline.slice(0, 10)) &&
      (r.deadline.length === 10 ||
        /^.{10}T\d\d:\d\d:\d\d(Z|[+-]\d\d:\d\d)$/.test(r.deadline)) &&
      active(r),
    "Проверьте срок",
  );
  day(r.zone);
  r.url = url(r.url);
  for (let k of ["title", "city", "description", "requirements"])
    bilingual(r[k]);
  for (let k of [
    "fee",
    "pay",
    "brief",
    "age",
    "education",
    "language",
    "experience",
    "eligibility",
    "funding",
    "dates",
    "jury",
    "prizes",
    "rounds",
  ])
    if (r[k] !== undefined && r[k] !== "") bilingual(r[k]);
  filters({
    roles: r.roles,
    types: r.types,
    voices: r.voices,
    kinds: r.kinds,
    country: [r.country],
    region: [r.region],
  });
  check(r.roles.length && r.kinds.length);
}
function save(r, who) {
  validate(r);
  const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, " ");
  for (const x of all()) {
    for (const v of [x.data, x.draft].filter(Boolean).map(parse)) {
      if (!v.season) continue;
      const same =
        norm(v.org) === norm(r.org) &&
        v.season === r.season &&
        norm(tr(v.title, "en")) === norm(tr(r.title, "en"));
      if (same && url(v.url) === r.url) r.id = v.id;
      else if (same && x.id !== r.id) throw Error("Возможный дубль " + x.id);
      else if (x.id === r.id && norm(v.org) !== norm(r.org))
        throw Error("Конфликт ID");
    }
  }
  const old = q("SELECT * FROM listings WHERE id=?").get(r.id);
  if ((old?.draft || old?.data) === json(r)) return;
  q(
    "INSERT INTO listings(id,draft) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET draft=excluded.draft",
  ).run(r.id, json(r));
  audit(who, "Черновик", r);
}
function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
const prefs = (p) => {
  check(["en", "ru"].includes(p.lang) && [0, 3, 7].includes(p.freq));
  filters(p.filters);
  return json(p);
};
const subscriber = (field, value) => {
  check(typeof value === "string" && value.length >= 32);
  const s = q("SELECT * FROM subs WHERE " + field + "=?").get(hash(value));
  check(
    s && (field === "confirm" ? s.expires > Date.now() : s.enabled),
    "Link expired / Ссылка недействительна",
  );
  return s;
};
const month = () =>
  q("SELECT COUNT(*) n FROM mailbox WHERE at>=?").get(
    Date.parse(day().slice(0, 7) + "-01"),
  ).n;
function dispatch() {
  const rows = live();
  let left = 15000 - month();
  for (const s of q("SELECT * FROM subs WHERE enabled=1").all()) {
    const p = parse(s.prefs),
      now = Date.now();
    if (now - s.last < p.freq * 86400000 || left <= 0) continue;
    const items = rows.filter(
      (r) =>
        r.published > s.since &&
        matches(r, p.filters) &&
        !q("SELECT 1 FROM sent WHERE sub=? AND listing=?").get(s.id, r.id),
    );
    if (!items.length) continue;
    // Local test mailbox only. No SMTP, no remote API, no cleartext addresses.
    const { subject, body } = mail(
      items,
      p.lang,
      get("ad"),
      hash(keys[1] + s.manage),
      hash(keys[1] + s.stop),
    );
    q("INSERT INTO mailbox(sub,at,subject,body) VALUES(?,?,?,?)").run(
      s.id,
      now,
      subject,
      body,
    );
    for (let r of items) q("INSERT INTO sent VALUES(?,?)").run(s.id, r.id);
    q("UPDATE subs SET last=? WHERE id=?").run(now, s.id);
    left--;
  }
}
syncInbox();
refresh();
setInterval(refresh, 3600000).unref();
const sessions = new Map(),
  limits = new Map();
function rate(k, max) {
  const n = 1 + (limits.get(k) || 0);
  limits.set(k, n);
  check(n <= max, "Try later / Повторите позже");
}
setInterval(() => {
  limits.clear();
  for (const [k, v] of sessions) if (v.until < Date.now()) sessions.delete(k);
  transaction(dispatch);
  q("DELETE FROM subs WHERE enabled=0 AND expires<?").run(Date.now());
}, 60000).unref();
function api(a, b, req, res) {
  const sid = req.headers.cookie?.match(/(?:^|; )opera=([^;]+)/)?.[1],
    session = sessions.get(sid);
  const who =
    session?.until > Date.now()
      ? session.who
      : req.headers.authorization === "Bearer " + keys[0]
        ? "minnie"
        : null;
  const ip = req.socket.remoteAddress;
  if (a === "catalog")
    return { rows: live(), ad: current(get("ad"), "site") ? get("ad") : null };
  if (a === "report") {
    rate("report" + ip, 15);
    check(
      live().some((x) => x.id === b.id) &&
        b.note.trim() &&
        b.note.length <= 1200,
    );
    q("INSERT INTO reports VALUES(?,?,?)").run(b.id, b.note, Date.now());
    return {};
  }
  if (a === "subscribe") {
    rate("sub" + ip, 25);
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email) && b.email.length < 255);
    const email = hash(keys[0] + b.email.trim().toLowerCase()),
      c = token();
    check(
      q("SELECT count(*) n FROM subs").get().n < 500,
      "Preview limit · 500",
    );
    q(
      "INSERT INTO subs(email,prefs,confirm,expires) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET prefs=excluded.prefs,confirm=excluded.confirm,expires=excluded.expires WHERE enabled=0",
    ).run(email, prefs(b.p), hash(c), Date.now() + 86400000);
    return {
      link: q("SELECT 1 FROM subs WHERE confirm=?").get(hash(c)) ? c : null,
    };
  }
  if (a === "confirm") {
    const s = subscriber("confirm", b.token),
      m = token(),
      off = token();
    q(
      "UPDATE subs SET confirm=NULL,enabled=1,manage=?,stop=?,since=?,last=? WHERE id=?",
    ).run(hash(m), hash(off), Date.now(), Date.now(), s.id);
    return {
      m,
      off,
      p: parse(s.prefs),
      ad: current(get("ad"), "email") ? get("ad") : null,
    };
  }
  if (a === "preferences" || a === "update" || a === "unsubscribe") {
    const field = a === "unsubscribe" ? "stop" : "manage";
    const s =
      q("SELECT * FROM subs WHERE enabled=1")
        .all()
        .find((x) => hash(keys[1] + x[field]) === b.token) ||
      subscriber(field, b.token);
    if (a === "unsubscribe")
      transaction(() => {
        for (const table of ["sent", "mailbox"])
          q("DELETE FROM " + table + " WHERE sub=?").run(s.id);
        q("DELETE FROM subs WHERE id=?").run(s.id);
      });
    if (a === "update")
      q("UPDATE subs SET prefs=? WHERE id=?").run(prefs(b.p), s.id);
    return { p: parse(s.prefs) };
  }
  if (a === "login") {
    rate("login" + ip, 12);
    const i = keys.indexOf(b.key);
    check(i >= 0, "Неверный ключ");
    const k = token();
    sessions.set(k, {
      who: ["minnie", "rebekka"][i],
      until: Date.now() + 8 * 3600000,
    });
    res.setHeader(
      "Set-Cookie",
      "opera=" +
        k +
        "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800" +
        (req.headers.host.startsWith("localhost") ? "" : "; Secure"),
    );
    return {};
  }
  if (a === "logout") {
    sessions.delete(sid);
    return {};
  }
  check(who, "Войдите в редактор");

  if (a === "admin")
    return {
      who,
      watch: watch(),
      rows: all().map((x) => ({
        ...x,
        data: parse(x.data),
        draft: parse(x.draft),
      })),
      ad: get("ad"),
      events: q("SELECT * FROM events ORDER BY rowid DESC LIMIT 60").all(),
      reports: q("SELECT * FROM reports ORDER BY at DESC LIMIT 50").all(),
      count: month(),
      mail:
        who === "rebekka"
          ? q("SELECT * FROM mailbox ORDER BY id DESC LIMIT 15").all()
          : [],
    };
  if (a === "import") {
    try {
      transaction(() => {
        check(
          Array.isArray(b.rows) && b.rows.length > 0 && b.rows.length <= 100,
        );
        for (let r of b.rows) save(r, who);
      });
    } catch (e) {
      audit(who, "Ошибка импорта", e.message);
      throw e;
    }
    return {};
  }
  check(who === "rebekka", "Только Ребекка");
  if (a === "discard") {
    const draft = q("SELECT * FROM listings WHERE id=?").get(b.id);
    check(draft?.draft);
    if (draft.data) q("UPDATE listings SET draft=NULL WHERE id=?").run(b.id);
    else {
      check(!draft.published, "Уже публиковалось");
      q("DELETE FROM listings WHERE id=?").run(b.id);
      set("dismissed:" + b.id, true);
    }
    audit(who, "Черновик отклонён", parse(draft.draft));
  } else if (a === "approve") {
    transaction(() => {
      check(b.ids.length);
      for (const id of b.ids) {
        const r = parse(
          q("SELECT draft FROM listings WHERE id=?").get(id)?.draft || "null",
        );
        check(r && json(r) === json(b.snapshot[id]), "Обновите предпросмотр");
        validate(r);
        check(
          !watch().issues.some(
            (v) =>
              v.reason.startsWith("Источник недоступен") &&
              url(v.url) === url(r.url),
          ),
          "Источник недоступен. Повторите проверку перед одобрением.",
        );
        check(
          r.checked === day() && !r.hold,
          "Подтвердите проверку источника сегодня и снимите hold",
        );
        q(
          "UPDATE listings SET data=draft,draft=NULL,published=coalesce(published,?) WHERE id=?",
        ).run(Date.now(), id);
        audit(who, "Одобрено", r);
      }
      dispatch();
    });
  } else if (a === "pin") {
    q("UPDATE listings SET pin=? WHERE id=? AND data IS NOT NULL").run(
      b.up ? Date.now() : 0,
      b.id,
    );
    audit(who, b.up ? "Поднято" : "Обычный порядок", b.id);
  } else if (a === "ad") {
    if (!b.site && !b.email && !b.url) {
      b.url = "";
    } else b.url = url(b.url);
    check(typeof b.site === "boolean" && typeof b.email === "boolean");
    if (b.site || b.email) {
      b.url = url(b.url);
      bilingual(b.title);
      bilingual(b.text);
      check(
        (!b.start || date(b.start)) &&
          (!b.end || date(b.end)) &&
          (!b.start || !b.end || b.start <= b.end),
      );
    }
    set("ad", b);
    audit(who, "Реклама", b);
  } else if (a === "hide") {
    q(
      "UPDATE listings SET draft=coalesce(draft,data),data=NULL,pin=0 WHERE id=?",
    ).run(b.id);
    audit(who, "Скрыто", b.id);
  } else throw Error("Unknown");
  return {};
}
// Metadata only. All preview responses remain noindex and access-controlled by Cloud.
const origin = "https://thefloatingopera.org";
const files = {
  "/app.js": "text/javascript",
  "/core.js": "text/javascript",
  "/style.css": "text/css",
  "/logo.jpg": "image/jpeg",
  "/hall.webp": "image/webp",
  "/admin.js": "text/javascript",
};
for (const f of (await import("node:fs")).readdirSync("public/fonts"))
  files["/fonts/" + f] = "font/woff2";
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",
  );
  const path = req.url.split("?")[0];
  try {
    if (path.startsWith("/api/")) {
      res.setHeader("Content-Type", "application/json");
      check(
        req.method === "POST" &&
          req.headers["content-type"] === "application/json" &&
          req.headers["sec-fetch-site"] !== "cross-site",
      );
      let s = "";
      req.setEncoding("utf8");
      for await (const x of req) {
        s += x;
        check(s.length < 1000000);
      }
      res.end(json(api(path.slice(5), parse(s), req, res)));
      return;
    }
    if (Object.hasOwn(files, path)) {
      res.setHeader("Content-Type", files[path]);
      return res.end(readFileSync("public" + path));
    }
    if (path === "/sitemap.xml") {
      res.setHeader("Content-Type", "application/xml");
      const links = [
        "",
        "/all",
        "/about",
        ...live().map((r) => "/listing/" + r.id),
      ];
      return res.end(
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          links
            .flatMap((p) =>
              ["en", "ru"].map(
                (l) => "<url><loc>" + origin + "/" + l + p + "</loc></url>",
              ),
            )
            .join("") +
          "</urlset>",
      );
    }
    if (path === "/robots.txt") return res.end("User-agent: *\nDisallow: /");
    if (path === "/") {
      res.writeHead(302, { Location: "/en" });
      return res.end();
    }
    if (
      !/^\/(en|ru)(\/(about|all|listing\/[a-z0-9-]+|preferences|unsubscribe|confirm|admin))?$/.test(
        path,
      )
    ) {
      res.writeHead(404);
      return res.end("404");
    }
    const l = path.slice(1, 3),
      r =
        path.includes("/listing/") &&
        live().find((x) => x.id === path.split("/").pop());
    if (path.includes("/listing/") && !r) res.statusCode = 404;
    const desc = tr(
      path.endsWith("/about")
        ? "About The Floating Opera|О проекте «Плавучая опера»"
        : r
          ? r.description
          : "Opera Jobs, Competitions, Young Artist Programmes & Auditions|Работа, конкурсы, стажировки, прослушивания в опере",
      l,
    );
    res.setHeader("Content-Type", "text/html;charset=utf-8");
    const publicPath = r || ["", "/all", "/about"].includes(path.slice(3));
    const seo = publicPath
      ? `<link rel="canonical" href="${origin + path}"><meta property="og:url" content="${origin + path}">${["en", "ru"].map((x) => `<link rel="alternate" hreflang="${x}" href="${origin}/${x}${path.slice(3)}">`).join("")}`
      : "";
    res.end(
      readFileSync("public/index.html", "utf8")
        .replace("</head>", seo + "</head>")
        .replace("LANG", l)
        .replaceAll("TITLE", () =>
          esc(
            (r ? r.org + " — " + tr(r.title, l) : desc) +
              " · The Floating Opera",
          ),
        )
        .replaceAll("DESC", () => esc(desc)),
    );
  } catch (e) {
    res.statusCode = 400;
    res.end(json({ error: e.message }));
  }
}).listen(Number(process.env.PORT || 3000), "0.0.0.0");
