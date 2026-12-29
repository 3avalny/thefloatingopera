import {
  labels,
  esc as e,
  tr,
  country,
  matches,
  available,
  reconcile,
  due,
  mail,
} from "./core.js";
export const $ = (x) => document.querySelector(x);
const main = $("main"),
  dialog = $("dialog"),
  params = new URLSearchParams(location.search);
const [, l, page, id] = location.pathname.split("/"),
  ru = l === "ru",
  t = (s) => tr(s, l),
  alt = ru ? "en" : "ru",
  base = "/" + l;
let f = {},
  data,
  open = -1,
  only = false,
  manage = page === "preferences",
  freq = 3,
  secret = location.hash.slice(1);
const saved = new Set(JSON.parse(localStorage.saved || "[]"));
export function notice(s) {
  $("#toast").textContent = s;
  clearTimeout(notice.timer);
  notice.timer = setTimeout(() => ($("#toast").textContent = ""), 4000);
}
export async function api(a, b = {}) {
  const r = await fetch("/api/" + a, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(b),
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.error);
  return d;
}
window.addEventListener("unhandledrejection", (ev) => {
  notice(ev.reason.message);
  if (dialog.open)
    dialog.querySelector("output").textContent = ev.reason.message;
});
const paths = {
  user: "M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  bag: "M4 7h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V9q0-2 2-2M8 7V5q0-2 2-2h4q2 0 2 2v2M2 12q10 4 20 0M12 13v3",
  pin: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  down: "M6 9l6 6 6-6",
  save: "M6 3h12q1 0 1 1v17l-7-5-7 5V4q0-1 1-1Z",
  calendar:
    "M3 7q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2ZM7 3v4m10-4v4M3 10h18",
  cash: "M2 5h20v14H2zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M2 9q4 0 4-4m12 0q0 4 4 4M2 15q4 0 4 4m12 0q0-4 4-4",
  arrow: "M3 12h18m-7-7 7 7-7 7",
  sort: "M7 20V4L3 8m4-4 4 4m6-4v16l4-4m-4 4-4-4",
  close: "M6 6l12 12M6 18 18 6",
  mail: "M2 5h20v14H2ZM2 5l10 8 10-8",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
};
export const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;
const groups = [["roles", "types", "voices"], ["kinds"], ["region", "country"]],
  questions = [
    "Who are you?|Кто вы?",
    "What are you looking for?|Что ищете?",
    "Where?|Где?",
  ];
const link = () => (params.size ? "?" + params : "");
const home = () => base + (params.has("all") ? "/all" : "") + link();
function header() {
  $("header").innerHTML =
    `<nav><a class="brand" href="${home()}"><img src="/logo.jpg" alt="">The Floating Opera</a><a class="about" href="${base}/about${link()}">${t("About|О проекте")}</a><div class="langs">${["en", "ru"].map((x) => `<a lang="${x}" ${l === x ? 'aria-current="true"' : ""} href="/${x}${location.pathname.slice(3)}${link()}${location.hash}">${x.toUpperCase()}</a>`).join("<span>/</span>")}</div></nav>`;
}
function sync() {
  for (let k in labels) {
    params.delete(k);
    if (f[k]?.length) params.set(k, f[k].join(","));
  }
  history.replaceState(null, "", location.pathname + link() + location.hash);
  header();
}
const name = (k, x) => (k === "country" ? country(x, l) : t(labels[k][x]));
function summary(selection = f) {
  return (
    Object.entries(selection)
      .flatMap(([k, v]) => v.map((x) => name(k, x)))
      .join(" · ") || t("All opportunities|Все объявления")
  );
}
// ISO 3166-1 codes for alerts only. The catalogue is still limited to live listings.
const countries =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );
const regions = new Intl.DisplayNames(l, { type: "region" });
const sortedCountries = () =>
  [...new Set([...countries, ...Object.keys(labels.country)])].sort((a, b) =>
    regions.of(a).localeCompare(regions.of(b), l),
  );
let missingSearch;
function alertLink(i) {
  if (manage) return "";
  return `<button class="alert-link" data-alert="new">${icon("mail")}${i === 0 ? t("Missing a role or voice? Get alerts|Нет профессии или голоса? Подписаться") : i === 2 ? t("Can't find your country?|Нет нужной страны?") : t("Missing an opportunity? Get alerts|Нет нужной вакансии? Подписаться")}</button>`;
}
function showAlert(requested) {
  const initial =
    requested.country?.[0] || (requested.region?.includes("UK") ? "GB" : "");
  const kinds = requested.kinds?.length ? requested.kinds : ["job"];
  const list = (k, selected) =>
    Object.keys(labels[k])
      .map(
        (x) =>
          `<label><input type="checkbox" name="${k}" value="${x}" ${selected?.includes(x) ? "checked" : ""}>${name(k, x)}</label>`,
      )
      .join("");
  popup(`<form id="alert-form"><h2>${t("New listings by country|Новые объявления по стране")}</h2>
 <label>${t("Country|Страна")}<select required name="country"><option value="">${t("Choose a country|Выберите страну")}</option>${sortedCountries()
   .map(
     (x) =>
       `<option value="${x}" ${initial === x ? "selected" : ""}>${regions.of(x)}</option>`,
   )
   .join("")}</select></label>
 <p id="alert-summary"></p>
 <details><summary>${t("Change interests|Изменить интересы")}</summary>
 <fieldset><legend>${t(questions[1])}</legend>${list("kinds", kinds)}</fieldset>
 <fieldset><legend>${t(questions[0])}</legend>${list("roles", requested.roles)}</fieldset>
 <div id="for-singers"><fieldset><legend>${t("Singer type|Специализация")}</legend>${list("types", requested.types)}</fieldset>
 <fieldset><legend>${t("Voice|Голос")}</legend>${list("voices", requested.voices)}</fieldset></div></details>
 <div role="status" id="alert-state"></div>
 <label>Email<input name="email" type="email" autocomplete="email" placeholder="name@example.test" required></label>
 <button class="gold">${t("Notify me as soon as a match appears|Уведомить сразу при появлении")}</button>
 <p class="preview-note">${t("Private preview · Use a test address. No email will be sent.|Закрытый просмотр · Введите тестовый адрес. Реальные письма не отправляются.")}</p></form>`);
  const form = $("#alert-form");
  let interests;
  function refresh() {
    const fd = new FormData(form);
    interests = {};
    const singer = fd.getAll("roles").includes("singer");
    $("#for-singers").hidden = !singer;
    for (const k of [
      "roles",
      ...(singer ? ["types", "voices"] : []),
      "kinds",
    ]) {
      const selected = fd.getAll(k);
      if (selected.length) interests[k] = selected;
    }
    $("#alert-summary").textContent = summary(interests);
    const code = fd.get("country"),
      state = $("#alert-state");
    if (!code) {
      state.textContent = t(
        "Choose a country to check current openings.|Выберите страну, чтобы проверить, есть ли сейчас подходящие объявления.",
      );
      return;
    }
    interests.country = [code];
    const count = data.rows.filter((r) => matches(r, interests)).length;
    if (count) {
      state.innerHTML = `<button type="button" class="view-matches">${t("View current matches|Посмотреть подходящие объявления")} (${count}) →</button>`;
      $(".view-matches").onclick = () => {
        dialog.close();
        if (page === "listing") {
          const query = new URLSearchParams(interests);
          location.assign(base + "/all?" + query);
          return;
        }
        only = false;
        $("#saved").setAttribute("aria-pressed", "false");
        f = interests;
        update();
        $(".bar").scrollIntoView();
      };
    } else {
      state.textContent = t(
        "No matching listings in this country yet. Subscribe and we’ll email you as soon as one appears.|В этой стране пока нет подходящих объявлений. Подпишитесь, и мы напишем вам, как только появится первое.",
      );
    }
  }
  form.onchange = (ev) => {
    if (ev.target.name !== "email") refresh();
  };
  refresh();
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    refresh();
    await subscribe(form.elements.email.value, {
      freq: 0,
      lang: l,
      filters: interests,
    });
  };
}
const scope = () =>
  only ? data.rows.filter((r) => saved.has(r.id)) : data.rows;
function options(key) {
  // Saved email preferences may include interests without a current vacancy.
  if (manage)
    return key === "country" ? sortedCountries() : Object.keys(labels[key]);
  const rows = scope();
  return Object.keys(labels[key]).filter((value) =>
    available(rows, f, key, value),
  );
}
function field(key) {
  const names = {
    types: "Singer type|Специализация",
    voices: "Voice|Голос",
    region: "Regions|Регионы",
    country: "Countries|Страны",
  };
  const values = options(key);
  if (!values.length) return "";
  return `<fieldset><legend>${t(names[key] || "")}</legend>${values
    .map(
      (x) =>
        `<label><input type="checkbox" name="${key}" value="${x}" ${f[key]?.includes(x) ? "checked" : ""}>${name(key, x)}</label>`,
    )
    .join("")}</fieldset>`;
}
function filters() {
  $(".filters").innerHTML = groups
    .map(
      (g, i) =>
        `<div class="filter"><button data-open="${i}" aria-expanded="${open === i}">${icon(["user", "bag", "pin"][i])}${t(questions[i])}${icon("down")}</button>${
          open === i
            ? `<div class="panel">${g
                .filter(
                  (k) =>
                    !["types", "voices"].includes(k) ||
                    f.roles?.includes("singer"),
                )
                .map(field)
                .join(
                  "",
                )}${alertLink(i)}<button class="gold" data-open="-1">${t("Done|Готово")}</button></div>`
            : ""
        }</div>`,
    )
    .join("");
}
function chips() {
  $(".chips").innerHTML = Object.entries(f)
    .flatMap(([k, v]) =>
      v.map((x) => `<button data-remove="${k}:${x}">${name(k, x)} ×</button>`),
    )
    .join("");
  if ($(".chips").textContent)
    $(".chips").innerHTML +=
      `<button id="clear">${t("Reset filters|Сбросить")}</button>`;
}
const short = {
  singer: "Singer|Певец",
  pianist: "Pianist|Пианист",
  conductor: "Conductor|Дирижёр",
  job: "Job|Работа",
  yap: "Young Artist Programme|Стажировка",
  audition: "Audition|Прослушивание",
  competition: "Competition|Конкурс",
};
function saveBtn(r) {
  return `<button data-save="${r.id}" aria-pressed="${saved.has(r.id)}" aria-label="${t("Save|Сохранить")} · ${e(t(r.title))}">${icon("save")}</button>`;
}
export function card(r, detail = false, preview = false) {
  const soon = Date.parse(r.deadline) - Date.now() < 7 * 86400000;
  const place =
    r.country === "GB"
      ? "UK"
      : r.country === "US"
        ? "USA"
        : country(r.country, l);
  const flag = String.fromCodePoint(
    ...[...r.country].map((x) => 127397 + x.charCodeAt(0)),
  );
  return `<article class="${detail ? "wide" : ""}"><div class="location"><span aria-hidden="true">${flag}</span>${e(t(r.city))}, ${ru ? country(r.country, l) : place}${preview ? "" : saveBtn(r)}</div>
<h2>${e(r.org)}</h2><div class="position">${e(t(r.title))}</div>
<div class="tags">${[...r.roles, ...r.kinds.slice(0, detail ? 5 : 1)].map((x) => `<span class="${x}">${t(short[x])}</span>`).join("")}</div>
${!detail && r.brief ? `<div class="brief">${e(t(r.brief))}</div>` : ""}<div class="fact">${icon("cash")}${e(t(r.pay) || (r.fee ? t("Fee · |Взнос · ") + t(r.fee) : t("Pay not specified|Оплата не указана")))}</div>
<div class="fact">${icon("calendar")}${t("Deadline|До")} · ${due(r, l).replace(/ · .*/, "")}${soon ? `<small>${icon("clock")}${t("Soon|Скоро")}</small>` : ""}</div>
${
  detail
    ? `<p>${e(t(r.requirements))}</p><p>${e(t(r.description))}</p>
${Object.entries({
  age: "Age|Возраст",
  education: "Education|Образование",
  language: "Languages|Языки",
  experience: "Experience|Опыт",
  eligibility: "Eligibility|Допуск",
  funding: "Funding|Покрытие расходов",
  dates: "Dates|Даты",
  jury: "Jury|Жюри",
  prizes: "Prizes|Призы",
  rounds: "Rounds|Туры",
})
  .map(([k, v]) => (r[k] ? `<p>${t(v)} · ${e(t(r[k]))}</p>` : ""))
  .join("")}
<p>${t("Season|Сезон")} · ${e(r.season)}<br>${t("Apply by|Подать до")} · ${due(r, l)}${r.deadline.length === 10 ? " (" + e(r.zone) + ")" : ""}<br>${r.fee ? e(t(r.fee)) + " · " : ""}${!r.pay ? t("Pay not specified|Оплата не указана") : ""}</p>
<a class="gold" href="${e(r.url)}" rel="noreferrer" target="_blank">${t("Official source ↗|Официальный источник ↗")}</a>
<p>${t("Last checked|Проверено")} · ${due({ ...r, deadline: r.checked }, l)}</p>
${preview ? "" : `<div class="row"><button id="share">${t("Share|Поделиться")}</button><button id="report">${t("Report an error|Сообщить об ошибке")}</button></div>`}`
    : `
<a class="details" href="${base}/listing/${r.id}${link()}">${t("View details|Подробнее")}${icon("arrow")}</a>`
}</article>`;
}
export function adView(a) {
  return `<aside><small>${t("Advertisement|Реклама")}</small><div><strong>${e(t(a.title))}</strong> ${e(t(a.text))}</div><a href="${e(a.url)}" rel="sponsored noreferrer" target="_blank">${t("Learn more ↗|Подробнее ↗")}</a></aside>`;
}
const freqControl = () =>
  `<label>${t("How often?|Как часто?")}<select name="freq">${["As soon as published|Сразу после публикации", "Every 3 days|Раз в три дня", "Weekly|Раз в неделю"].map((x, i) => `<option value="${[0, 3, 7][i]}" ${[0, 3, 7][i] === freq ? "selected" : ""}>${t(x)}</option>`).join("")}</select></label>`;
function results() {
  chips();
  const list = scope().filter((r) => matches(r, f));
  if (manage) {
    $("#summary").textContent = summary();
    return;
  }
  const all = page === "all";
  if ($("#sort").value === "deadline")
    list.sort((a, b) => b.pin - a.pin || a.deadline.localeCompare(b.deadline));
  $("#count").textContent = list.length;
  $("#results").innerHTML =
    list
      .slice(0, all ? undefined : 10)
      .map(
        (r, i) =>
          card(r) +
          (i === Math.min(5, list.length - 1) && data.ad
            ? adView(data.ad)
            : ""),
      )
      .join("") ||
    `<p>${t("There are no open listings today.|Сейчас в каталоге нет открытых объявлений.")}</p>`;
  $("#more").innerHTML =
    all || only || !list.length
      ? ""
      : `<a class="gold" href="${base}/all${link()}">${t("View all listings|Все объявления")} ${icon("arrow")}</a>`;
  $("#summary").textContent = summary();
}
function catalog() {
  const prefs = manage;
  main.innerHTML = `<div class="hero"><h1>${prefs ? t("Manage your preferences|Настройки рассылки") : ru ? "Работа, конкурсы, стажировки,<br> прослушивания в опере" : "Opera Jobs, Competitions,<br> Young Artist Programmes <em>&amp;</em> Auditions"}</h1></div><section class="filters"></section><div class="chips"></div><div id="adjusted" role="status"></div>
${prefs ? "" : `<div class="bar"><h2>${page === "all" ? t("All listings|Все объявления") : t("Latest opportunities|Новые объявления")}</h2><span aria-live="polite" id="count"></span><button id="saved" aria-label="${t("Saved|Избранное")}" aria-pressed="false">${icon("save")}<span>${t("Saved|Избранное")}</span></button><label class="sort">${icon("sort")}<select aria-label="${t("Sort|Сортировка")}" id="sort"><option value="latest">${t("Newest first|Сначала новые")}</option><option value="deadline">${t("Deadline|По сроку")}</option></select>${icon("down")}</label></div><section id="results"></section><div id="more"></div>`}
<form id="sub"><h2>${prefs ? t("Your interests|Ваши интересы") : t("Get new opportunities by email|Получайте подборки на почту")}</h2><p id="summary"></p>
<div class="row">${prefs ? `<label>${t("Language|Язык")}<select name="lang"><option value="en">English</option><option value="ru" ${ru ? "selected" : ""}>Русский</option></select></label>` : `<label>Email<input type="email" autocomplete="email" required placeholder="name@example.com" name="email"></label>`}${freqControl()}<button class="gold">${prefs ? t("Save preferences|Сохранить") : t("Subscribe|Подписаться")}</button></div><p>${t("Private preview · Test addresses only. No email will be sent.|Закрытый просмотр · Только тестовые адреса. Письма не отправляются.")}</p></form>`;
  update();
  $("#sub").onsubmit = async (ev) => {
    ev.preventDefault();
    const { lang, email, freq } = Object.fromEntries(new FormData(ev.target)),
      p = { freq: +freq, lang: lang || l, filters: f };
    if (prefs) {
      await api("update", { p, token: secret });
      if (l !== p.lang) {
        location.replace("/" + p.lang + "/preferences?saved=1#" + secret);
        return;
      }
      notice(t("Saved|Сохранено"));
      return;
    }
    await subscribe(email, p);
  };
}
async function subscribe(email, p) {
  const { link } = await api("subscribe", { p, email });
  if (dialog.open) dialog.close();
  popup(
    link
      ? `<h2>${t("Test email|Тестовое письмо")}</h2><p>${e(summary(p.filters))}</p><a class="gold" href="${base}/confirm#${link}">${t("Confirm email|Подтвердить адрес")}</a>`
      : t(
          "This address is already subscribed. Use the preferences link in your email to change your interests.|Этот адрес уже подписан. Изменить интересы можно по ссылке «Настроить рассылку» из письма.",
        ),
  );
}
export function popup(body) {
  dialog.innerHTML = `<button class="close" aria-label="${t("Close|Закрыть")}">${icon("close")}</button>${body}<output></output>`;
  dialog.showModal();
  $(".close").onclick = () => dialog.close();
}
const back = () =>
  `<a class="back" href="${home()}">← ${t("Back to opportunities|К объявлениям")}</a>`;
function detail() {
  const r = data.rows.find((r) => r.id === id);
  main.innerHTML = `<section class="narrow">${back()}${r ? card(r, true) : t("Listing closed or unavailable|Объявление закрыто или недоступно")}</section>`;
  if (!r) {
    $(".narrow").insertAdjacentHTML(
      "beforeend",
      `<p><button class="gold" data-alert="new">${t("Get alerts for new listings|Узнать о новых объявлениях")}</button></p>`,
    );
    return;
  }
  $("#share").onclick = async () => {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        notice(t("Link copied|Ссылка скопирована"));
      }
    } catch (err) {
      if (err.name === "AbortError") return;
      popup(
        `<label>${t("Copy this link|Скопируйте ссылку")}<input readonly id="share-url" value="${e(url)}"></label>`,
      );
      $("#share-url").select();
    }
  };
  $("#report").onclick = () => {
    popup(
      `<form id="note"><label>${t("What needs correcting?|Что исправить?")}<textarea required maxlength="1200"></textarea></label><button class="gold">${t("Send to editor|Передать редактору")}</button></form>`,
    );
    $("#note").onsubmit = async (ev) => {
      ev.preventDefault();
      await api("report", { id, note: $("textarea").value });
      dialog.close();
      notice(t("Thank you|Спасибо"));
    };
  };
}
function update() {
  if (!manage) {
    const next = reconcile(scope(), f);
    const removed = Object.entries(f).flatMap(([k, v]) =>
      v.filter((x) => !next[k]?.includes(x)).map((x) => name(k, x)),
    );
    $("#adjusted").textContent = removed.length
      ? t(
          "Filters removed because there are no matching listings — |Нет подходящих объявлений, сняты фильтры — ",
        ) + removed.join(", ")
      : "";
    missingSearch = undefined;
    if (removed.length && !only) {
      const absent = f.country?.filter((code) => !next.country?.includes(code));
      missingSearch = { ...f, country: absent?.length ? absent : f.country };
      if (
        absent?.length ||
        (f.region?.includes("UK") && !next.region?.includes("UK"))
      ) {
        const place = absent?.length
          ? absent.map((x) => name("country", x)).join(", ")
          : name("country", "GB");
        $("#adjusted").textContent =
          place +
          " — " +
          t(
            "no matches yet. Showing results for other locations.|пока нет совпадений. Показываем варианты в других странах.",
          );
      }
      $("#adjusted").insertAdjacentHTML(
        "beforeend",
        ` <button data-alert="missing">${t("Notify me when a match appears|Сообщить, когда появится")}</button>`,
      );
    }
    f = next;
  }
  sync();
  filters();
  results();
}
function toggle(i) {
  const old = open;
  open = open === i ? -1 : i;
  filters();
  if (i >= 0 || (old >= 0 && document.activeElement === document.body))
    $('[data-open="' + (i >= 0 ? i : old) + '"]')?.focus({
      preventScroll: true,
    });
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (b?.hasAttribute("data-open")) return toggle(+b.dataset.open);
  if (open >= 0 && !ev.target.closest(".filters")) toggle(-1);
  if (!b) return;
  if (b.dataset.alert) {
    if (open >= 0) toggle(-1);
    showAlert(b.dataset.alert === "missing" ? missingSearch : f);
    return;
  }
  if (b.dataset.save) {
    const k = b.dataset.save;
    saved.has(k) ? saved.delete(k) : saved.add(k);
    localStorage.saved = JSON.stringify([...saved]);
    b.setAttribute("aria-pressed", saved.has(k));
    if (only) {
      if (!scope().some((r) => matches(r, f))) {
        only = false;
        $("#saved").setAttribute("aria-pressed", "false");
        notice(
          t(
            "No more saved matches. Showing the catalogue.|Подходящих избранных больше нет. Открыт каталог.",
          ),
        );
      }
      update();
    }
  }
  if (b.id === "saved") {
    if (!only && !data.rows.some((r) => saved.has(r.id))) {
      notice(
        t(
          "Use the bookmark on a listing to save it.|Чтобы добавить объявление в избранное, нажмите закладку на карточке.",
        ),
      );
      return;
    }
    only = !only;
    b.setAttribute("aria-pressed", only);
    update();
  }
  if (b.id === "clear") {
    f = {};
    update();
  }
  if (b.dataset.remove) {
    let [k, x] = b.dataset.remove.split(":");
    f[k] = f[k].filter((v) => v !== x);
    if (x === "singer") {
      delete f.voices;
      delete f.types;
    }
    update();
  }
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && open >= 0) {
    const i = open;
    toggle(-1);
    $('[data-open="' + i + '"]').focus();
  }
});
document.addEventListener("change", (ev) => {
  const b = ev.target;
  if (b.id === "sort") results();
  if (!b.closest(".panel")) return;
  const a = new Set(f[b.name]);
  if (b.checked) a.add(b.value);
  else a.delete(b.value);
  f[b.name] = [...a];
  if (b.value === "singer" && !b.checked) {
    delete f.voices;
    delete f.types;
  }
  const scroll = $(".panel").scrollTop;
  update();
  $(".panel").scrollTop = scroll;
  const target = $(`.panel input[name="${b.name}"][value="${b.value}"]`);
  target?.focus({ preventScroll: true });
});
async function init() {
  data = await api("catalog");
  for (let r of data.rows) labels.country[r.country] = r.country;
  for (let k in labels) {
    const values = params
      .get(k)
      ?.split(",")
      .filter(
        (x) =>
          Object.hasOwn(labels[k], x) ||
          (k === "country" && /^[A-Z]{2}$/.test(x)),
      );
    if (values?.length) f[k] = [...new Set(values)];
  }
  if (page === "all") params.set("all", "1");
  header();
  if (page === "admin") {
    return (await import("./admin.js")).start();
  }
  if (page === "listing") return detail();
  if (page === "about") {
    main.innerHTML = `<section class="narrow">${back()}<h1>The Floating Opera</h1><p>${t("An independent selection of opera jobs, auditions, competitions and training opportunities for singers, pianists and conductors. We are neither a recruitment agency nor an employer. Apply directly with each organiser.|Независимая подборка вакансий, прослушиваний, конкурсов и стажировок для певцов, пианистов и дирижёров. Мы не агентство и не работодатель. Заявки принимают сами организаторы.")}</p><p>${t("The project takes its name from John Barth’s novel The Floating Opera.|Проект назван в честь романа Джона Барта «Плавучая опера».")}</p><div class="row"><a href="https://t.me/thefloatingopera">Telegram ↗</a><a href="https://rebekkamago.com">Rebekka Mago ↗</a></div></section>`;
    return;
  }
  if (manage) {
    const { p } = await api("preferences", { token: secret });
    f = p.filters;
    freq = p.freq;
    sync();
    if (l !== p.lang && !params.has("manual")) {
      location.replace("/" + p.lang + "/preferences" + link() + location.hash);
      return;
    }
    params.set("manual", "1");
    header();
  }
  if (page === "confirm" || page === "unsubscribe") {
    const x = await api(page, { token: secret });
    main.innerHTML = `<section class="narrow">${back()}<h1>${x.m ? t("Email confirmed|Адрес подтверждён") : t("Unsubscribed|Подписка отменена")}</h1>${x.m ? `<p>${t("Sample email · current listings|Пример письма · текущая подборка")}</p><div id="letter" class="letter"></div>` : ""}</section>`;
    if (x.m) {
      const rows = data.rows.filter((r) => matches(r, x.p.filters)),
        sample = mail(rows, l, x.ad, x.m, x.off);
      if (!rows.length)
        $("#letter").previousElementSibling.textContent =
          summary(x.p.filters) +
          " · " +
          t(
            "Alert saved. No current matches. Test mode only.|Уведомление сохранено. Сейчас совпадений нет. Тестовый режим.",
          );
      $("#letter").innerHTML = rows.length
        ? "<strong>" + sample.subject + "</strong>" + sample.body
        : `<a href="${base}/preferences#${x.m}">${t("Preferences|Настройки")}</a> · <a href="${base}/unsubscribe#${x.off}">${t("Unsubscribe|Отписаться")}</a>`;
    }
    return;
  }
  catalog();
  if (manage && params.has("saved")) notice(t("Saved|Сохранено"));
}
init().catch((err) => {
  main.innerHTML =
    back() +
    "<p>" +
    e(err.message) +
    "</p>" +
    `<button class="gold" id="retry">${t("Try again|Повторить")}</button>`;
  $("#retry").onclick = () => location.reload();
});
