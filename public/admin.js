import { api, $, popup, notice, card, adView } from "./app.js";
import { esc as e, labels, mail, day, active, tr } from "./core.js";
const main = $("main"),
  lang = document.documentElement.lang;
let state;
const pair = {
  city: "Город",
  title: "Позиция",
  requirements: "Требования",
  description: "Описание",
  pay: "Оплата",
  fee: "Взнос / обучение",
  brief: "Краткое условие на карточке",
  age: "Возраст",
  education: "Образование",
  experience: "Опыт",
  language: "Языки",
  funding: "Финансирование, расходы",
  eligibility: "Условия допуска",
  dates: "Даты",
  jury: "Жюри",
  prizes: "Призы",
  rounds: "Туры",
};
function input(k, label, v = "", type = "text", extra = "") {
  return `<label>${label}<input name="${k}" type="${type}" value="${e(v)}" ${extra}></label>`;
}
function twin(k, label, v = "") {
  return `<div class="row">${["EN", "RU"].map((x, i) => `<label>${label} · ${x}<textarea rows="2" name="${k + i}">${e(v.split("|")[i])}</textarea></label>`).join("")}</div>`;
}
function readPair(fd, k) {
  const s = [0, 1].map((i) => fd.get(k + i).trim());
  return s.some(Boolean) ? s.join("|") : "";
}
const check = (k, label, v) =>
  `<label><input name="${k}" type="checkbox" ${v ? "checked" : ""}> ${label}</label>`;
function edit(x) {
  const r = x?.draft ||
    x?.data || {
      id: "op-" + crypto.randomUUID().slice(0, 10),
      checked: day(),
      zone: "Europe/London",
    };
  popup(`<h2>Карточка · ${e(r.id)}</h2><form id="edit">${input("org", "Организация", r.org)}${input("url", "Официальная страница HTTPS", r.url, "url")}${twin("title", pair.title, r.title)}${twin("city", pair.city, r.city)}
<div class="row">${input("country", "Страна · ISO (GB, DE…)", r.country)}<label>Регион<select name="region">${Object.entries(
    labels.region,
  )
    .map(
      ([k, v]) =>
        `<option value="${k}" ${k === r.region ? "selected" : ""}>${tr(v, "ru")}</option>`,
    )
    .join("")}</select></label>${input("season", "Сезон", r.season)}</div>
${["roles", "kinds", "types", "voices"]
  .map(
    (k) =>
      `<div class="row options">${Object.entries(labels[k])
        .map(([x, v]) => check(k + "-" + x, tr(v, "ru"), r[k]?.includes(x)))
        .join("")}</div>`,
  )
  .join("")}<p>Без выбора голоса — все голоса.</p>
${Object.keys(pair)
  .slice(2, 7)
  .map((k) => twin(k, pair[k], r[k]))
  .join("")}
<details><summary>Допуск, финансирование, конкурсы, даты</summary>${Object.keys(
    pair,
  )
    .slice(7)
    .map((k) => twin(k, pair[k], r[k]))
    .join("")}</details>
${input("deadline", "Дедлайн · YYYY-MM-DD или ISO со смещением", r.deadline)}${input("zone", "Часовой пояс IANA", r.zone)}${input("checked", "Дата проверки источника", r.checked, "date")}
${check("hold", "Удержать до проверки", r.hold)}
<button class="gold">Сохранить в черновики</button></form>`);
  $("#edit").onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target),
      data = { ...r, hold: fd.has("hold") };
    for (const k of [
      "org",
      "url",
      "country",
      "region",
      "season",
      "zone",
      "deadline",
      "checked",
    ])
      data[k] = fd.get(k).trim();
    for (const k of ["roles", "kinds", "types", "voices"])
      data[k] = Object.keys(labels[k]).filter((x) => fd.has(k + "-" + x));
    for (const k in pair) data[k] = readPair(fd, k);
    await api("import", { rows: [data] });
    $("dialog").close();
    await start();
    notice("Черновик сохранён");
  };
}
function adForm(a = {}) {
  return `<details id="ads"><summary>Реклама · каталог ${a.site ? "✓" : "выкл."} · письма ${a.email ? "✓" : "выкл."}</summary>
<form id="ad">${check("site", "В каталоге", a.site)}${check("email", "В письмах", a.email)}
${twin("title", "Рекламодатель", a.title)}${twin("text", "Короткое сообщение", a.text)}
${input("url", "Ссылка HTTPS", a.url, "url")}<div class="row">${input("start", "С даты UTC", a.start, "date")}${input("end", "По дату UTC", a.end, "date")}</div>
<div class="row"><button type="button" id="see">Предпросмотр</button><button class="gold">Сохранить</button></div></form></details>`;
}
function readAd() {
  const f = new FormData($("#ad")),
    url = f.get("url");
  if ((f.has("site") || f.has("email") || url) && !/^https:\/\//i.test(url))
    throw Error("Укажите HTTPS-ссылку");
  return {
    title: readPair(f, "title"),
    text: readPair(f, "text"),
    url,
    site: f.has("site"),
    email: f.has("email"),
    start: f.get("start"),
    end: f.get("end"),
  };
}
function sample(list, a) {
  if (!list.length) return notice("Нет подходящих объявлений");
  const m = mail(list, lang, a, "demo", "demo");
  popup(
    `<h2>Предпросмотр · ${lang.toUpperCase()}</h2>${a?.site ? adView(a) : ""}<div class="letter"><strong>${m.subject}</strong>${m.body}</div>`,
  );
  document
    .querySelectorAll('.letter a[href$="#demo"]')
    .forEach((a) => a.removeAttribute("href"));
}
export async function start() {
  try {
    state = await api("admin");
  } catch {
    main.innerHTML = `<form class="box narrow" id="login"><h2>Редактор · The Floating Opera</h2>${input("key", "Персональный ключ", "", "password")}<button class="gold">Войти</button></form>`;
    $("#login").onsubmit = async (ev) => {
      ev.preventDefault();
      await api("login", { key: ev.target.key.value.trim() });
      start();
    };
    return;
  }
  const boss = state.who === "rebekka",
    ad = state.ad || {},
    drafts = state.rows.filter((x) => x.draft);
  const live = state.rows
    .filter((x) => x.data && active(x.data))
    .map((x) => x.data);
  main.innerHTML = `<div class="box"><div class="row"><h2>Редактор · ${boss ? "Ребекка" : "Minnie"}</h2><button id="exit">Выйти</button></div>
<p>Закрытый просмотр · ${live.length} активных · ${drafts.length} черновиков · писем за месяц ${state.count} / 15 000 ${state.count >= 12000 ? "⚠ Лимит скоро закончится" : ""}</p>
<div class="row"><button id="add">Новое объявление</button><button id="sample">Пример письма</button></div>
<details><summary>Проверка источников · ${state.watch.day || "—"} · ${state.watch.issues.length} на проверке</summary>${state.watch.issues.map((v, i) => `<p>${e(v.reason)} · <a target="_blank" rel="noreferrer" href="${e(v.url)}">${e(v.org)} ↗</a> <button data-source="${i}">Открыть черновик</button></p>`).join("")}</details>
<details><summary>Импорт JSON</summary><form id="import"><label>Массив записей<textarea name="json"></textarea></label><button>Импорт в черновики</button></form></details>
${boss ? adForm(ad) : ""}
<details><summary>Тестовые письма · ${state.mail.length}</summary>${state.mail.map((m) => `<div class="letter">${e(m.subject)}${m.body}</div>`).join("")}</details>
<details><summary>Сообщения читателей · ${state.reports.length}</summary>${state.reports.map((x) => `<p>${e(x.id)} — ${e(x.note)}</p>`).join("")}</details>
<details><summary>История изменений и ошибок</summary>${state.events.map((x) => `<details><summary>${new Date(x.at).toLocaleString()} · ${e(x.actor)} · ${e(x.action)}</summary><pre>${e(JSON.stringify(JSON.parse(x.detail), null, 2))}</pre></details>`).join("")}</details>
${boss && drafts.length ? '<p>Одобрение изменяет только закрытый каталог. Перед одобрением сверьте обе версии с источником.</p><button class="gold" id="approve">Одобрить выбранные черновики</button>' : ""}
${[...state.rows]
  .sort((a, b) => !!b.draft - !!a.draft)
  .map((x) => {
    const r = x.draft || x.data;
    return `<section data-id="${x.id}">${x.draft && boss ? check("approve", r.hold ? "На проверке" : "Включить в подборку", !r.hold && r.checked === day() && active(r)) : ""}<strong>${e(r.org)} · ${e(tr(r.title, lang))}</strong><p>${e(r.deadline)} · ${x.draft ? "Черновик" : active(r) ? "В каталоге" : "Архив"} ${x.pin ? " · ↑ Поднято" : ""}</p>
<div class="row">${r.deadline ? '<button data-act="view">Предпросмотр</button>' : ""}${boss && x.draft && (x.data || !x.published) ? '<button data-act="discard">Отклонить черновик</button>' : ""}<button data-act="edit">Изменить</button><a href="${e(r.url)}" target="_blank" rel="noreferrer">Источник ↗</a>${boss && x.data ? `<button data-act="pin">${x.pin ? "Вернуть обычный порядок" : "↑ Поднять в выдаче"}</button><button data-act="hide">Скрыть</button>` : ""}</div></section>`;
  })
  .join("")}</div>`;
  $("#exit").onclick = async () => {
    await api("logout");
    start();
  };
  $("#sample").onclick = () => sample(live, ad);
  $("#add").onclick = () => edit();
  document.querySelectorAll("[data-source]").forEach(
    (b) =>
      (b.onclick = () => {
        const v = state.watch.issues[b.dataset.source];
        const existing = state.rows.find(
          (r) => (r.draft || r.data).url === v.url,
        );
        edit(
          existing || {
            draft: {
              org: v.org,
              url: v.url,
              hold: true,
              id: "op-" + crypto.randomUUID().slice(0, 10),
              checked: day(),
            },
          },
        );
      }),
  );
  $("#import").onsubmit = async (ev) => {
    ev.preventDefault();
    await api("import", { rows: JSON.parse(ev.target.json.value) });
    start();
  };
  if (boss) {
    $("#see").onclick = () => sample(live.slice(0, 2), readAd());
    $("#ad").onsubmit = async (ev) => {
      ev.preventDefault();
      await api("ad", readAd());
      await start();
      notice("Настройки сохранены");
    };
    if ($("#approve"))
      $("#approve").onclick = async () => {
        const ids = [
          ...document.querySelectorAll("[name=approve]:checked"),
        ].map((x) => x.closest("section").dataset.id);
        if (!ids.length) return notice("Выберите проверенные черновики");
        await api("approve", {
          ids,
          snapshot: Object.fromEntries(drafts.map((x) => [x.id, x.draft])),
        });
        start();
      };
  }
  document.querySelectorAll("[data-act]").forEach(
    (b) =>
      (b.onclick = async () => {
        const id = b.closest("section").dataset.id,
          x = state.rows.find((r) => r.id === id);
        switch (b.dataset.act) {
          case "edit":
            return edit(x);
          case "view":
            return popup(card(x.draft || x.data, true, true));
          case "discard":
            if (!confirm("Отклонить этот черновик?")) return;
            break;
          case "hide":
            if (!confirm("Скрыть карточку и оставить черновик?")) return;
        }
        await api(b.dataset.act, { id, up: !x.pin });
        start();
      }),
  );
}
