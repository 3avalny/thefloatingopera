import { createHash, randomBytes } from "node:crypto";
import { Buffer } from "node:buffer";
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
import { assets, snapshot, template } from "./bundle.js";
const token = () => randomBytes(32).toString("base64url");
const hash = (x) => createHash("sha256").update(x).digest("hex");
const security = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy":
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
};
function gate(path, failed = false) {
  const nonce = token();
  const html = `<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The Floating Opera · Закрытый просмотр</title>
 <style nonce="${nonce}">body{background:#0c1525;color:#faf8f2;font:17px/1.6 system-ui;margin:0;display:grid;place-items:center;min-height:96svh}form{width:min(86vw,370px)}h1{font:36px Georgia;letter-spacing:-1px}input,button{font:inherit;display:block;width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #53607a;border-radius:8px;background:#162237;color:white;margin:14px 0}button{cursor:pointer;background:#e6c180;color:#111827;font-weight:600}small{color:#e6c180}</style>
 <form method="post" action="/enter"><small>ЗАКРЫТЫЙ ПРОСМОТР</small><h1>The Floating Opera</h1><label>Пароль для просмотра<input required type="password" autocomplete="current-password" name="password" maxlength="128"></label><input type="hidden" name="next"><button>Открыть каталог →</button>${failed ? '<p role="alert">Проверьте пароль и повторите попытку.</p>' : ""}</form>
 <script nonce="${nonce}">const form=document.forms[0];form.elements.next.value=location.pathname+location.search+location.hash;if(location.hash.startsWith('#view=')){form.elements.password.value=location.hash.slice(6);history.replaceState(null,'',location.pathname);form.elements.next.value=location.pathname;form.submit()}</script></html>`;
  return new Response(html, {
    status: failed ? 403 : 200,
    headers: {
      ...security,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        security["Content-Security-Policy"] +
        "; style-src 'nonce-" +
        nonce +
        "'; script-src 'nonce-" +
        nonce +
        "'",
    },
  });
}
function createAPI(storage, env) {
  const keys = [env.MINNIE_HASH, env.REBEKKA_HASH];
  const sql = storage.sql;
  const q = (s) => ({
    run(...args) {
      const c = sql.exec(s, ...args);
      return { changes: c.rowsWritten };
    },
    get(...args) {
      return sql.exec(s, ...args).toArray()[0];
    },
    all(...args) {
      return sql.exec(s, ...args).toArray();
    },
  });
  const transaction = (f) => storage.transactionSync(f);
  const json = JSON.stringify,
    parse = JSON.parse;
  const watch = () => snapshot;
  const sessions = {
    get(k) {
      return k
        ? q("SELECT who,until FROM auth WHERE id=? AND until>?").get(
            hash(k),
            Date.now(),
          )
        : null;
    },
    set(k, v) {
      q("INSERT INTO auth VALUES(?,?,?)").run(hash(k), v.who, v.until);
    },
    delete(k) {
      if (k) q("DELETE FROM auth WHERE id=?").run(hash(k));
    },
  };
  const limits = new Map();
  let minute = 0;
  function rate(k, max) {
    const now = Math.floor(Date.now() / 60000);
    if (minute !== now) {
      limits.clear();
      minute = now;
    }
    const n = (limits.get(k) || 0) + 1;
    limits.set(k, n);
    if (n > max) throw Error("Повторите позже");
  }
  sql.exec(
    "CREATE TABLE IF NOT EXISTS auth(id TEXT PRIMARY KEY,who TEXT,until INTEGER)",
  );
  // INSERT_APPLICATION
  if (!get("snapshotLoaded")) {
    syncInbox();
    set("snapshotLoaded", true);
  }
  return {
    api,
    sessions,
    rate,
    maintain() {
      if (Date.now() - (get("lastRun") || 0) < 60000) return;
      transaction(() => {
        q("DELETE FROM auth WHERE until<?").run(Date.now());
        q("DELETE FROM subs WHERE enabled=0 AND expires<?").run(Date.now());
        dispatch();
        set("lastRun", Date.now());
      });
    },
  };
}
export class OperaPreview {
  constructor(ctx, env) {
    this.env = env;
    this.db = createAPI(ctx.storage, env);
  }
  async fetch(request) {
    const u = new URL(request.url),
      path = u.pathname,
      h = request.headers;
    const ip = h.get("CF-Connecting-IP") || "preview";
    const headers = new Headers(security);
    const reply = (text, status = 200, type = "text/plain;charset=UTF-8") => {
      headers.set("Content-Type", type);
      return new Response(text, { status, headers });
    };
    if (
      request.method === "POST" &&
      (h.get("Sec-Fetch-Site") === "cross-site" ||
        (h.get("Origin") && h.get("Origin") !== u.origin))
    )
      return reply("Forbidden", 403);
    if (path === "/enter" && request.method === "POST") {
      try {
        this.db.rate("enter" + ip, 15);
      } catch {
        return reply("Повторите через минуту", 429);
      }
      if (+h.get("Content-Length") > 8192) return reply("Too large", 413);
      const form = new URLSearchParams(await request.text());
      const code = form.get("password")?.trim();
      if (!code || !this.env.VIEW_HASH || hash(code) !== this.env.VIEW_HASH)
        return gate(path, true);
      const k = token();
      this.db.sessions.set(k, {
        who: "viewer",
        until: Date.now() + 7 * 86400000,
      });
      headers.set(
        "Set-Cookie",
        "__Host-opera-view=" +
          k +
          "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=604800",
      );
      let next = form.get("next") || "/ru";
      if (!/^\/(ru|en)(?:[/?#]|$)/.test(next)) next = "/ru";
      headers.set("Location", new URL(next, u).href);
      return new Response(null, { status: 303, headers });
    }
    const auth = this.db.sessions.get(
      h.get("Cookie")?.match(/(?:^|; *)__Host-opera-view=([\w-]+)/)?.[1],
    );
    if (auth?.who !== "viewer")
      return request.method === "GET" && !path.startsWith("/api/")
        ? gate(path)
        : reply("Unauthorized", 401);
    if (path.startsWith("/api/")) {
      if (
        request.method !== "POST" ||
        h.get("Content-Type") !== "application/json"
      )
        return reply("Unsupported", 415);
      const body = await request.text();
      if (body.length > 1000000) return reply("Too large", 413);
      const req = {
        headers: Object.fromEntries(h),
        socket: { remoteAddress: ip },
      };
      req.headers.host = u.host;
      const res = { setHeader: (key, val) => headers.set(key, val) };
      try {
        this.db.maintain();
        const data = this.db.api(path.slice(5), JSON.parse(body), req, res);
        return reply(JSON.stringify(data), 200, "application/json");
      } catch (e) {
        return reply(
          JSON.stringify({ error: e.message }),
          400,
          "application/json",
        );
      }
    }
    if (Object.hasOwn(assets, path)) {
      const [type, base64] = assets[path];
      return reply(Buffer.from(base64, "base64"), 200, type);
    }
    if (path === "/" || path === "/enter")
      return Response.redirect(u.origin + "/ru", 302);
    if (
      !/^\/(en|ru)(\/(about|all|listing\/[a-z0-9-]+|preferences|unsubscribe|confirm|admin))?$/.test(
        path,
      )
    )
      return reply("404", 404);
    const l = path.slice(1, 3);
    const title =
      l === "ru"
        ? "Работа, конкурсы, стажировки, прослушивания в опере"
        : "Opera Jobs, Competitions, Young Artist Programmes & Auditions";
    return reply(
      template
        .replace("LANG", l)
        .replaceAll("TITLE", "The Floating Opera")
        .replaceAll("DESC", esc(title)),
      200,
      "text/html;charset=UTF-8",
    );
  }
}
export default {
  async fetch(request, env) {
    const u = new URL(request.url);
    if (u.protocol !== "https:") {
      u.protocol = "https:";
      return Response.redirect(u.href, 301);
    }
    if (u.pathname === "/robots.txt")
      return new Response("User-agent: *\nDisallow: /", { headers: security });
    return env.OPERA.get(env.OPERA.idFromName("private-preview")).fetch(
      request,
    );
  },
};
