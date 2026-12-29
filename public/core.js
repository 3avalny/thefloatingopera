export const labels = {
  roles: {
    singer: "Opera singer|Оперный певец",
    pianist: "Collaborative pianist or répétiteur|Пианист, концертмейстер",
    conductor: "Conductor|Дирижёр",
  },
  types: {
    solo: "Soloist|Солист",
    chorus: "Chorus singer|Хорист",
    duo: "Vocal duo|Вокальный дуэт",
  },
  voices: {
    soprano: "Soprano|Сопрано",
    mezzo: "Mezzo-soprano|Меццо-сопрано",
    alto: "Contralto / alto|Контральто / альт",
    counter: "Countertenor|Контратенор",
    tenor: "Tenor|Тенор",
    baritone: "Baritone|Баритон",
    bassbaritone: "Bass-baritone|Бас-баритон",
    bass: "Bass|Бас",
  },
  kinds: {
    job: "Jobs|Работа",
    audition: "Auditions|Прослушивания",
    yap: "Young Artist Programmes & Internships|Стажировки",
    competition: "Competitions|Конкурсы",
  },
  region: {
    EU: "European Union|ЕС",
    UK: "United Kingdom|Великобритания",
    NA: "North America|Северная Америка",
    Asia: "Asia|Азия",
    ME: "Middle East|Ближний Восток",
    Europe: "Other Europe|Другие страны Европы",
    Africa: "Africa|Африка",
    SA: "South America|Южная Америка",
    Oceania: "Oceania|Океания",
  },
  country: {},
};
export const tr = (s, l) =>
  s?.split("|")[l === "ru" ? 1 : 0] || s?.split("|")[0] || "";
export const country = (c, l) =>
  new Intl.DisplayNames(l, { type: "region" }).of(c);
export function matches(r, f) {
  const has = (k) =>
    !f[k]?.length || !r[k].length || r[k].some((x) => f[k].includes(x));
  return (
    has("kinds") &&
    r.roles.some(
      (role) =>
        (!f.roles?.length || f.roles.includes(role)) &&
        (role !== "singer" || (has("types") && has("voices"))),
    ) &&
    (!(f.region?.length || f.country?.length) ||
      f.region?.includes(r.region) ||
      f.country?.includes(r.country))
  );
}
// Test each alternative on its own. Countries and regions share one OR group.
// A pianist listing cannot establish the availability of a singer's voice.
export function available(rows, filters, key, value) {
  const scope = { ...filters, [key]: [value] };
  if (key === "country") delete scope.region;
  if (key === "region") delete scope.country;
  if (key === "types" || key === "voices") scope.roles = ["singer"];
  return rows.some((row) => matches(row, scope));
}

// Resolve stale links in catalogue order. Keep only values contributing to
// a match so unchecking one of several choices cannot strand the others.
export function reconcile(rows, requested) {
  const f = {};
  for (const keys of [
    ["roles"],
    ["voices"],
    ["types"],
    ["kinds"],
    ["region", "country"],
  ]) {
    if (["types", "voices"].includes(keys[0]) && !f.roles?.includes("singer"))
      continue;
    for (const key of keys) {
      const values = requested[key]?.filter((x) => available(rows, f, key, x));
      if (values?.length) f[key] = values;
    }
  }
  const hits = rows.filter((r) => matches(r, f));
  for (const key of Object.keys(f)) {
    f[key] = f[key].filter((x) => available(hits, f, key, x));
    if (!f[key].length) delete f[key];
  }
  return f;
}
export function day(zone = "UTC", now = Date.now()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(now);
}
export function active(r, now = Date.now()) {
  return r.deadline.length === 10
    ? r.deadline >= day(r.zone, now)
    : Date.parse(r.deadline) > now;
}
export function due(r, l) {
  return (
    new Intl.DateTimeFormat(l === "ru" ? "ru" : "en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(Date.parse(r.deadline.slice(0, 10))) +
    (r.deadline.length > 10
      ? " · " + r.deadline.slice(11, 16) + " " + r.zone
      : "")
  );
}
export function current(ad, where) {
  return !!(
    ad?.[where] &&
    (!ad.start || day() >= ad.start) &&
    (!ad.end || day() <= ad.end)
  );
}
export const esc = (t = "") =>
  String(t)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function mail(list, l, ad, token, off) {
  const t = (s) => esc(tr(s, l)),
    n = list.length,
    base = "/" + l;
  return {
    subject:
      l === "ru"
        ? "Плавучая опера | " + n + " новых объявлений"
        : "The Floating Opera | " + n + " new listings",
    body: `<p>${t("Hello,|Здравствуйте!")}</p><p>${t("Here’s the latest selection of opera jobs, auditions, competitions and training programmes matching your interests.|Делюсь свежей подборкой вакансий, прослушиваний, конкурсов и стажировок по вашим интересам.")}</p>
${list.map((r) => `<p><a href="${base}/listing/${r.id}"><strong>${esc(r.org)} — ${t(r.title)}</strong></a><br>${t(r.city)}, ${country(r.country, l)} · ${t(r.pay) || t(r.fee)}<br>${t("Deadline|Срок подачи")} · ${due(r, l)}</p>`).join("")}
<p><a href="${base}/all">${t("Explore all current listings →|Посмотреть все объявления →")}</a></p>
${current(ad, "email") ? `<aside>${t("Advertisement|Реклама")} · <a rel="sponsored noreferrer" href="${esc(ad.url)}">${t(ad.title)}</a> — ${t(ad.text)}</aside>` : ""}
<p>${t("Best of luck with your search!|Удачи в поиске новых возможностей!")}<br>Rebekka Mago, opera coach, UK</p>
${t("Want fewer emails or different listings?|Хотите получать письма реже или изменить интересы?")} <a href="${base}/preferences#${token}">${t("Manage your preferences|Настроить рассылку")}</a><br>
${t("No longer want these emails?|Больше не хотите получать письма?")} <a href="${base}/unsubscribe#${off}">${t("Unsubscribe|Отписаться")}</a>`,
  };
}
