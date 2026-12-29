import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import {
  matches,
  active,
  mail,
  labels,
  available,
  reconcile,
} from "./public/core.js";
import seed from "./seed.js";
test("country and region options only include matches for this voice and purpose", () => {
  const f = {
    roles: ["singer"],
    voices: ["soprano"],
    kinds: ["job", "audition"],
  };
  for (const [key, value] of [
    ["region", "UK"],
    ["country", "GB"],
  ]) {
    assert.equal(
      available(seed, { ...f, region: ["EU"], country: ["US"] }, key, value),
      false,
    );
    assert.deepEqual(reconcile(seed, { ...f, [key]: [value] }), f);
  }
  for (const code of ["FR", "US", "DE"])
    assert.ok(available(seed, f, "country", code));
  assert.ok(available(seed, { ...f, kinds: ["competition"] }, "country", "GB"));
  assert.deepEqual(reconcile(seed, { ...f, country: ["GB", "US"] }), {
    ...f,
    country: ["US"],
    kinds: ["audition"],
  });
  assert.equal(
    available(
      seed,
      { roles: ["pianist", "singer"], kinds: ["job"], country: ["GB"] },
      "voices",
      "soprano",
    ),
    false,
  );
  assert.equal(
    available(
      seed,
      { roles: ["singer"], types: ["chorus"], kinds: ["job"] },
      "voices",
      "soprano",
    ),
    false,
  );
  assert.ok(
    available(
      seed,
      { roles: ["singer"], types: ["chorus"], kinds: ["job"] },
      "voices",
      "bass",
    ),
  );
  assert.ok(
    available(
      seed,
      { roles: ["singer"], country: ["FR"], kinds: ["job"] },
      "voices",
      "counter",
    ),
  );
});
test("every offered choice and every retained selection has a match", () => {
  for (const voice of Object.keys(labels.voices))
    for (const kind of Object.keys(labels.kinds))
      for (const country of ["GB", "DE", "FR", "US"]) {
        const f = reconcile(seed, {
          roles: ["singer"],
          voices: [voice],
          kinds: [kind],
          country: [country],
        });
        assert.ok(seed.some((r) => matches(r, f)));
        for (const [key, values] of Object.entries(f))
          for (const x of values) {
            assert.ok(available(seed, f, key, x));
            const removed = { ...f, [key]: values.filter((y) => y !== x) };
            assert.ok(seed.some((r) => matches(r, removed)));
          }
      }
});
test("voice, region and expiration", () => {
  const solo = seed[1],
    r = seed.find((r) => r.id === "paris-b2");
  assert.ok(matches(solo, { voices: ["bass"], region: ["EU"] }));
  assert.ok(!matches(r, { voices: ["tenor"] }));
  assert.ok(
    matches(r, {
      roles: ["singer", "pianist"],
      region: ["NA"],
      country: ["FR"],
    }),
  );
  assert.ok(!active(r, Date.parse("2027-01-24T23:00:01Z")));
  assert.ok(active(r, Date.parse("2027-01-24T22:59:59Z")));
  assert.ok(!active(seed[0], Date.parse(seed[0].deadline)));
  assert.ok(
    !mail([solo], "en", { site: true }, "m", "s").body.includes(
      "Advertisement",
    ),
  );
});
test("isolated browser & API", async (t) => {
  const dir = mkdtempSync(".local/test-"),
    base = "http://localhost:3019";
  const server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, DATA: dir, PORT: "3019" },
    stdio: "inherit",
  });
  t.after(() => server.kill());
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  t.after(() => browser.close());
  const ctx = await browser.newContext(),
    p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.setDefaultTimeout(4500);
  const key = (k) => readFileSync(dir + "/" + k, "utf8").trim();
  const post = async (a, data = {}, auth = false, ok = true) => {
    const resp = await ctx.request.post(base + "/api/" + a, {
      data,
      headers: auth ? { Authorization: "Bearer " + key("minnie") } : {},
    });
    const result = await resp.json();
    assert.equal(resp.ok(), ok, JSON.stringify(result).slice(0, 130));
    return result;
  };
  for (let w of [320, 390, 768, 1080, 1440]) {
    await p.setViewportSize({ width: w, height: 920 });
    await p.goto(base + (w === 320 || w === 768 ? "/ru" : "/en"));
    await p.waitForSelector("article");
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.locator("article").count(), 10);
    assert.ok(
      await p.evaluate(() => document.body.scrollWidth <= innerWidth),
      "overflow " + w,
    );
    if (w === 390 || w === 1440)
      await p.screenshot({ path: dir + "/" + w + ".png" });
  }
  const audit = async () => {
    const r = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    console.log(
      "axe",
      r.violations.map((x) => [x.id, x.nodes[0].target]),
    );
    assert.equal(r.violations.length, 0);
  };
  await audit();
  await p.setViewportSize({ width: 390, height: 844 });
  const click = (s) => p.locator(s).first().click();
  await click('[data-open="0"]');
  await click('[value="singer"]');
  await click('[value="soprano"]');
  await click('[data-open="1"]');
  await click('[value="job"]');
  await click('[value="audition"]');
  await click('[data-open="2"]');
  assert.deepEqual(
    await p
      .locator(".panel input[name=country]")
      .evaluateAll((els) => els.map((x) => x.value).sort()),
    ["DE", "FR", "US"],
  );
  assert.equal(await p.locator("[value=UK]").count(), 0);
  await click("[value=EU]");
  await click("[value=US]");
  await click('[data-open="-1"]');
  await click('[data-remove="country:US"]');
  await click("#clear");
  await click('[data-open="2"]');
  await click("[value=GB]");
  await click('[data-open="0"]');
  await click("[value=singer]");
  await click("[value=soprano]");
  await click('[data-open="1"]');
  assert.deepEqual(
    await p
      .locator(".panel input")
      .evaluateAll((els) => els.map((x) => x.value)),
    ["competition"],
  );
  await p.goto(
    base + "/ru?roles=singer&voices=soprano&kinds=job,audition&region=UK",
  );
  await p.waitForSelector("article");
  assert.doesNotMatch(p.url(), /region/);
  assert.match(await p.locator("#adjusted").innerText(), /Великобритания/);
  await click("[data-alert=missing]");
  assert.equal(await p.locator("#alert-form select").inputValue(), "GB");
  assert.match(await p.locator("#alert-state").innerText(), /пока нет/);
  await p.selectOption("#alert-form select", "FR");
  await click(".view-matches");
  assert.match(p.url(), /country=FR/);
  await click('[data-open="2"]');
  await click("[data-alert=new]");
  await p.selectOption("#alert-form select", "KZ");
  assert.match(await p.locator("#alert-summary").innerText(), /Сопрано/);
  assert.match(await p.locator("#alert-state").innerText(), /пока нет/);
  await p.fill("#alert-form [name=email]", "alert@example.test");
  await click("#alert-form .gold");
  await p.waitForSelector("dialog a.gold");
  assert.match(await p.locator("dialog").innerText(), /Казахстан/);
  await click("dialog a.gold");
  await p.waitForSelector("#letter");
  const settings = await p
    .locator('a[href*="preferences"]')
    .getAttribute("href");
  const alert = await post("preferences", { token: settings.split("#")[1] });
  assert.deepEqual(alert.p, {
    lang: "ru",
    freq: 0,
    filters: {
      country: ["KZ"],
      roles: ["singer"],
      voices: ["soprano"],
      kinds: ["job", "audition"],
    },
  });
  await click('a[href*="unsubscribe"]');
  await p.waitForSelector("h1");
  await p.goto(base + "/ru/listing/closed-test");
  await click("[data-alert=new]");
  await p.selectOption("#alert-form select", "GB");
  await click(".view-matches");
  await p.waitForSelector("article");
  assert.match(p.url(), /country=GB/);
  await p.goto(base + "/ru?roles=singer");
  await p.waitForSelector("article");
  await click("#clear");
  await click("#saved");
  assert.equal(await p.locator("#saved").getAttribute("aria-pressed"), "false");
  await click('[data-save="scottish-repetiteur"]');
  await click("#saved");
  await click('[data-open="0"]');
  assert.equal(await p.locator(".panel input").count(), 1);
  await click('[data-open="-1"]');
  await click('[data-save="scottish-repetiteur"]');
  assert.equal(await p.locator("#saved").getAttribute("aria-pressed"), "false");
  await p.goto(base + "/en");
  await click('[data-open="0"]');
  await click('[value="singer"]');
  await click('[value="tenor"]');
  await click('[data-open="2"]');
  await click('[value="EU"]');
  await click('[data-open="-1"]');
  await click(".about");
  await click('.langs a[lang="ru"]');
  await click(".back");
  assert.match(p.url(), /voices=tenor/);
  await click("article a");
  await p.waitForSelector("article.wide");
  assert.match(
    await p.locator("article .gold").getAttribute("href"),
    /^https:/,
  );
  await click(".back");
  await click("#clear");
  await click("#more a");
  await p.waitForSelector("article:nth-child(11)");
  await p.fill('[name="email"]', "check@example.test");
  await click("#sub button");
  await click("dialog .gold");
  await p.waitForSelector(".letter");
  const off = await p.locator('a[href*="unsubscribe"]').getAttribute("href");
  await click('a[href*="preferences"]');
  await p.selectOption("[name=lang]", "en");
  await p.selectOption("[name=freq]", "0");
  await click('[data-open="0"]');
  await click("[value=pianist]");
  await click('[data-open="-1"]');
  await click("#sub button");
  await p.waitForURL("**/en/preferences**");
  await p.waitForSelector("#toast:not(:empty)");
  const m = p.url().split("#")[1];
  const { p: pref } = await post("preferences", { token: m });
  assert.deepEqual(pref, {
    lang: "en",
    freq: 0,
    filters: { roles: ["pianist"] },
  });
  await post("admin", {}, false, false);
  await post("pin", { id: seed[1].id, up: true }, true, false);
  const r = {
    ...seed[0],
    id: "test-role",
    season: "2030",
    deadline: "2030-02-01",
    checked: new Date().toISOString().slice(0, 10),
  };
  await post(
    "import",
    {
      rows: [
        r,
        { ...r, id: "test-two" },
        {
          ...r,
          id: "singer-2",
          roles: ["singer"],
          title: "Another role|Другая роль",
        },
      ],
    },
    true,
  );
  assert.equal(
    (await post("admin", {}, true)).rows.filter((x) => x.draft).length,
    2,
  );
  assert.ok(!(await post("catalog")).rows.find((x) => x.id === r.id));
  await p.goto(base + "/ru/admin");
  await p.fill("[name=key]", key("rebekka"));
  await click("#login button");
  await click("#ads summary");
  await p.check('[name="email"]');
  await p.check('[name="site"]');
  for (let k of ["title0", "title1", "text0", "text1", "url"])
    await p.fill(
      "[name=" + k + "]",
      k === "url" ? "https://example.org" : "Test",
    );
  await click("#ad .gold");
  await p.waitForSelector("#toast:not(:empty)");
  await click("#approve");
  await p.waitForSelector("#approve", { state: "detached" });
  const messages = (await post("admin")).mail;
  assert.equal(messages.length, 1);
  assert.match(messages[0].subject, /1 new listings/);
  assert.match(messages[0].body, /Advertisement/);
  await post("preferences", {
    token: messages[0].body.split("preferences#")[1].split('"')[0],
  });
  await click('[data-id="paris-solo"] [data-act="pin"]');
  await p.waitForSelector(
    '[data-id="paris-solo"] [data-act="pin"]:text("Вернуть")',
  );
  assert.equal((await post("catalog")).rows[0].id, "paris-solo");
  await click('[data-id="paris-solo"] [data-act="pin"]');
  await p.waitForSelector(
    '[data-id="paris-solo"] [data-act="pin"]:text("Поднять")',
  );
  await click('[data-id="test-role"] [data-act="edit"]');
  await p.fill('#edit [name="title1"]', "Изменено");
  await click("#edit .gold");
  await click("#approve");
  await p.waitForSelector("#approve", { state: "detached" });
  assert.equal((await post("admin")).mail.length, 1);
  await p.goto(base + off);
  await p.waitForSelector("h1");
  await post("preferences", { token: m }, false, false);
  await post("unsubscribe", { token: off.split("#")[1] }, false, false);
  assert.deepEqual(errors, []);
});
