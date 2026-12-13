"use strict";
const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (x) => "&#" + x.charCodeAt(0) + ";");
const svg = (key, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key] || icons.wallet}</svg>`;
const button = (action, body, cls = "", label = "") =>
  `<button type="button" class="${cls}" data-act="${action}" ${label ? 'aria-label="' + esc(label) + '"' : ""}>${body}</button>`;
const round = (a, key, label, cls = "") =>
  button(a, svg(key), "round " + cls, label);
const badge = (key, color = "") =>
  `<span class="badge" style="color:${color || "#fff"};${color ? "background:" + color + "1c" : ""}">${svg(key)}</span>`;
const short = (s, year = false) =>
  dateOf(s)
    .toLocaleDateString("ru", {
      day: "numeric",
      month: "short",
      ...(year ? { year: "numeric" } : {}),
    })
    .replace(" г.", "")
    .replace(".", "");
const period = ([a, b]) =>
  a.slice(0, 7) === b.slice(0, 7)
    ? Number(a.slice(-2)) + " – " + short(b)
    : short(a) + " – " + short(b);
const sections = ["Кошелёк", "Разбор", "Цели", "Хотелки"];
const keys = ["wallet", "chart-pie", "target", "heart"];
const storage = "karman.finance.v2";
let data = blank(),
  last = null,
  blocked = false,
  temporary = false,
  previous = null;

// A restricted preview can deny storage entirely. A readable but invalid
// snapshot is a separate case: never overwrite it with an empty wallet.
try {
  last = localStorage.getItem(storage);
} catch {
  temporary = true;
}
if (last !== null) {
  try {
    data = check(JSON.parse(last));
  } catch {
    blocked = true;
  }
}
function previousCopy() {
  if (temporary) return previous;
  try {
    return localStorage.getItem(storage + ".previous");
  } catch {
    return previous;
  }
}
function persist(raw, replacing) {
  const prior = replacing ? JSON.stringify(data) : null;
  if (!temporary) {
    try {
      requireThat(
        localStorage.getItem(storage) === last,
        "Данные изменились в другой вкладке. Обновите страницу.",
      );
      if (replacing) localStorage.setItem(storage + ".previous", prior);
      localStorage.setItem(storage, raw);
      if (localStorage.getItem(storage) !== raw) temporary = true;
    } catch (err) {
      // Preserve previously saved data on quota errors and stale writes.
      if (
        err.name !== "SecurityError" &&
        err.name !== "NotAllowedError" &&
        !(last === null && err.name === "QuotaExceededError")
      )
        throw err;
      temporary = true;
    }
  }
  if (replacing) previous = prior;
  last = raw;
}
let tab = 0,
  hiddenMoney = false,
  unit = "month",
  dates = range(unit),
  mode = "out",
  selected = "",
  timer;
const money = (n) => (hiddenMoney ? "•••• ₽" : rub(n));
const hours = (n) => {
  const m = Math.round((n * 60) / data.rate);
  return Math.floor(m / 60) + " ч " + (m % 60) + " мин";
};
function toast(s) {
  $("#toast").textContent = s;
  $("#toast").className = "show";
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").className = ""), 3000);
}
function change(fn, message = "Сохранено", replacing = false) {
  requireThat(
    !blocked,
    "Хранилище повреждено. Исходная копия защищена от перезаписи.",
  );
  const next = JSON.parse(JSON.stringify(data));
  fn(next);
  const raw = JSON.stringify(check(next));
  persist(raw, replacing);
  data = next;
  selected = "";
  closeSheet();
  render();
  toast(temporary ? "Изменения только в этой вкладке" : message);
}
const logo = `<svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32"><path fill="white" d="M2 7Q2 3 6 3H26Q30 3 30 7V19Q30 23 26 25L19 29Q16 30.6 13 29L6 25Q2 23 2 19Z"/><path d="M8 12l8 5.5 8-5.5" stroke="black" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" fill="none"/></svg>`;
function render() {
  $("header").innerHTML =
    `<div class="brand">${logo}Карман</div><div class="tools"><time>${new Date().toLocaleDateString("ru", { weekday: "long", day: "numeric", month: "long" })}</time>${round("calc", "calculator", "Калькулятор")}${round("settings", "settings", "Настройки")}</div>`;
  $("nav").innerHTML = sections
    .map((s, i) =>
      button("tab:" + i, svg(keys[i], 24) + s, i === tab ? "active" : ""),
    )
    .join("");
  $("main").innerHTML =
    (blocked
      ? '<p role="alert">Не удалось прочитать хранилище. Запись отключена, чтобы защитить ваши данные.</p>'
      : temporary
        ? '<aside class="notice" role="status">Временный режим. При обновлении или закрытии страницы данные исчезнут.' +
          button("copy", "Скопировать данные", "link") +
          "</aside>"
        : "") + [home, analysis, goals, wishes][tab]();
  tick();
}
function progress(p, color = "#fff") {
  return `<div class="bar"><i style="width:${Math.min(100, p)}%;background:${color}"></i></div>`;
}
function home() {
  const { dates, spent, left, per, color } = weekly(data),
    l = data.limit;
  const b = money(balance(data));
  return `<div class="dashboard">
 <section class="balance">
 <div class="line"><strong>В кошельке</strong>${round("hide", hiddenMoney ? "eye-off" : "eye", hiddenMoney ? "Показать суммы" : "Скрыть суммы")}</div>
 <div class="big ${b.length > 12 ? "smaller" : ""}">${b}</div>
 <div class="available">Свободно <b>${money(free(data))}</b></div>
 <div class="pair">${button("out", svg("minus") + "Расход", "red")}${button("in", svg("plus") + "Доход", "black")}</div></section>
 <section class="week">
 <div class="line"><div><h2>Недельный лимит</h2><small>${period(dates)}</small></div>${round("limit", "pencil", "Изменить лимит")}</div>
 <div class="spent"><b>${money(spent)}</b> ${l ? "из " + money(l) : "потрачено"}</div>
 ${progress(l ? (spent * 100) / l : 0, color)}
 ${l ? `<div class="line stats"><div><small>${left < 0 ? "Превышение" : "Осталось"}</small><b class="${left < 0 ? "negative" : ""}">${money(Math.abs(left))}</b></div><div><small>В день</small><b>${money(per)}</b></div></div>` : button("limit", svg("plus", 18) + "Установить лимит", "secondary wide")}
 </section>
 <section class="operations"><div class="line"><h2>Операции</h2>${button("history", "Все " + svg("chevron-right", 16), "link")}</div>
 ${data.log.length ? rows(data.log.slice(0, 6)) : emptyHistory()}</section>
 <section class="finance"><h2>Мои финансы</h2>
 ${linkRow("accounts", "arrow-left-right", "Счета и переводы")}
 ${linkRow("tab:2", "piggy-bank", "Накопления", money(sum(data.goals, "saved")))}
 ${linkRow("tax", "landmark", "Налоги", money(data.tax))}
 ${linkRow("debts", "hand-coins", "Долги", money(sum(data.debts)))}
 </section></div>`;
}
function emptyHistory() {
  return `<div class="empty">
 <svg class="receipts" width="112" height="94" viewBox="0 0 112 94" fill="none" aria-hidden="true">
 <g transform="rotate(15 66 44)"><path d="M46 11H85Q92 11 92 18V76L85 71L78 76L71 71L64 76L57 71L50 76L43 71V18Q43 11 46 11" fill="#222" stroke="#424242"/><path d="M54 26H81M54 35H81M54 44H70" stroke="#555" stroke-width="3" stroke-linecap="round"/></g>
 <g transform="rotate(-12 44 48)"><path d="M18 22Q18 15 25 15H63Q70 15 70 22V83L63 78L57 83L50 78L44 83L37 78L31 83L24 78L18 83Z" fill="#393939" stroke="#666"/><path d="M29 30H47M29 40H58M29 50H58M29 65H41" stroke="#aaa" stroke-width="3" stroke-linecap="round"/></g>
 <circle cx="76" cy="68" r="16" stroke="#0c0c0c" stroke-width="3" fill="white"/><path d="M70 68H82M76 62V74" stroke="#111" stroke-width="2.5" stroke-linecap="round"/></svg>
 <h3>Пока нет операций</h3><small>Добавьте первый доход или расход</small></div>`;
}
const linkRow = (action, key, label, value = "") =>
  button(
    action,
    badge(key) +
      "<span>" +
      label +
      "</span><b>" +
      value +
      "</b>" +
      svg("chevron-right", 18),
    "row",
  );
function rows(list) {
  return list
    .map((t) => {
      const [key, c] =
        categories[t.kind]?.[t.name] instanceof Array
          ? categories[t.kind][t.name]
          : [
              {
                goal: "target",
                tax: "landmark",
                debt: "hand-coins",
                transfer: "arrow-left-right",
              }[t.kind] || "wallet",
            ];
      return button(
        "detail:" + t.id,
        badge(key, c) +
          "<span>" +
          esc(t.name) +
          "<small>" +
          short(t.date) +
          (t.note ? " · " + esc(t.note) : "") +
          '</small></span><b class="' +
          (t.delta > 0 ? "positive" : "") +
          '">' +
          (t.delta > 0 ? "+" : t.delta < 0 ? "−" : "") +
          money(t.value) +
          "</b>",
        "row",
      );
    })
    .join("");
}
function heading(name, action) {
  return `<div class="line title"><h1>${name}</h1>${action ? round(action, "plus", "Добавить", "white") : ""}</div>`;
}
function empty(key, title, copy, action, label) {
  return `<div class="empty spacious">${svg(key, 54)}<h2>${title}</h2><small>${copy}</small>${action ? button(action, label, "white") : ""}</div>`;
}
function goals() {
  return (
    heading("Цели", "goal") +
    (data.goals.length
      ? '<div class="grid">' +
        data.goals
          .map((g) => {
            const t = new Date(),
              u = dateOf(g.due),
              months = Math.max(
                1,
                (u.getFullYear() - t.getFullYear()) * 12 +
                  u.getMonth() -
                  t.getMonth(),
              );
            const p = Math.floor((g.saved * 100) / g.target),
              left = Math.max(0, g.target - g.saved);
            return `<section><div class="line"><h2>${badge(g.icon, g.color)} ${esc(g.name)}</h2>${round("goal:" + g.id, "pencil", "Редактировать")}</div>
 <div class="spent"><b>${money(g.saved)}</b> из ${money(g.target)}</div>
 ${progress(p, g.color)}
 <div class="line"><span>${g.done || !left ? "Цель достигнута" : "Осталось " + money(left)}</span><b>${p}%</b></div>
 <small>Автоотчисления · ${decimal(g.percent)}% ${g.done ? "(пауза)" : ""}</small>
 ${g.due && left && !g.done ? "<small>" + money(Math.ceil(left / months)) + " в месяц до " + short(g.due, true) + "</small>" : ""}
 <div class="pair">${button("add:" + g.id, "Пополнить", "white")}${button("take:" + g.id, "Вернуть", "secondary")}</div></section>`;
          })
          .join("") +
        "</div>"
      : empty(
          "target",
          "Пока нет целей",
          "Создай первую цель и начни откладывать",
          "goal",
          "Создать цель",
        ))
  );
}
function wishes() {
  return (
    heading("Хотелки", "wish") +
    (data.wishes.length
      ? '<div class="grid">' +
        data.wishes
          .map(
            (w) =>
              `<section><div class="line"><h2>${badge("heart")}${esc(w.name)}</h2>${round("removeWish:" + w.id, "trash-2", "Удалить")}</div>
 <div class="spent"><b>${money(w.value)}</b></div><p>${hours(w.value)} работы</p><p>Останется свободно · ${money(free(data) - w.value)}</p>
 <div class="count">${svg("clock-3", 18)}<b data-time="${w.time}"></b></div></section>`,
          )
          .join("") +
        "</div>"
      : empty(
          "heart",
          "Пока нет хотелок",
          "Дайте себе 48 часов на обдумывание покупки",
          "wish",
          "Добавить хотелку",
        ))
  );
}
function tick() {
  document.querySelectorAll("[data-time]").forEach((el) => {
    const s = Math.ceil(
      (Number(el.dataset.time) + 48 * 3600000 - Date.now()) / 1000,
    );
    el.textContent =
      s <= 0
        ? "48 часов прошли"
        : [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
            .map((v) => String(v).padStart(2, "0"))
            .join(":");
  });
}
function analysis() {
  const list = during(data, dates),
    income = sum(list.filter((t) => t.kind === "in")),
    out = sum(list.filter((t) => t.kind === "out"));
  const total = mode === "out" ? out : income;
  const groups = new Map();
  for (const t of list.filter((t) => t.kind === mode)) {
    if (!groups.has(t.name)) groups.set(t.name, []);
    groups.get(t.name).push(t);
  }
  const items = [...groups]
    .map(([name, ops]) => {
      const [key, color] = Object.hasOwn(categories[mode], name)
        ? categories[mode][name]
        : categories[mode]["Другое"];
      const value = sum(ops);
      return { name, ops, key, color, value, p: (value / total) * 100 };
    })
    .sort((a, b) => b.value - a.value);
  const active = items.find((g) => g.name === selected);
  let pos = 0;
  const segments = items
    .map((g, i) => {
      const gap = items.length === 1 ? 0 : Math.min(0.65, g.p * 0.22);
      const start = pos + gap / 2;
      pos += g.p;
      return `<circle data-act="segment:${i}" cx="150" cy="150" r="123" pathLength="100" stroke="${g.color}" stroke-dasharray="${g.p - gap} 100" stroke-dashoffset="-${start}" class="${active === g ? "chosen" : active ? "dim" : ""}"/>`;
    })
    .join("");
  const title =
    unit === "month"
      ? dateOf(dates[0])
          .toLocaleDateString("ru", { month: "long", year: "numeric" })
          .replace(" г.", "")
      : unit === "year"
        ? dates[0].slice(0, 4)
        : dates.map((d) => short(d, true)).join(" – ");
  return (
    heading("Разбор") +
    `<div class="filters"><div class="switch">${Object.entries({
      week: "Неделя",
      month: "Месяц",
      year: "Год",
      custom: "Период",
    })
      .map(([v, s]) => button("unit:" + v, s, v === unit ? "on" : ""))
      .join("")}</div>
 <div class="line period">${round("prev", "chevron-left", "Назад")}${button("unit:custom", esc(title), "caption")}${round("next", "chevron-right", "Вперёд")}</div></div>
 <div class="grid report"><section>
 <div class="switch">${button("mode:out", "Расходы", mode === "out" ? "on" : "")}${button("mode:in", "Доходы", mode === "in" ? "on" : "")}</div>
 ${
   total
     ? `<div class="donut"><svg viewBox="0 0 300 300" fill="none">${segments}</svg>
 <div><small>${active ? esc(active.name) : mode === "out" ? "Все расходы" : "Все доходы"}</small><strong>${money(active ? active.value : total)}</strong>${active ? ratio(active.p) : ""}</div></div>`
     : empty("chart-pie", "Нет операций", "Выберите другой период")
 }
 <div class="totals">${[
   ["Доходы", income],
   ["Расходы", out],
   ["Итог", income - out],
 ]
   .map(
     ([key, v]) =>
       "<div><small>" +
       key +
       '</small><b class="' +
       (key !== "Расходы" && v > 0 ? "positive" : v < 0 ? "negative" : "") +
       '">' +
       money(v) +
       "</b></div>",
   )
   .join("")}</div></section>
 <section><h2>Категории</h2>${items.map((g, i) => button("segment:" + i, badge(g.key, g.color) + '<span class="category">' + esc(g.name) + "<small>" + count(g.ops.length) + "</small></span><b>" + money(g.value) + "<small>" + ratio(g.p) + "</small></b>", "row " + (g === active ? "highlight" : ""))).join("") || "<p>За этот период данных нет</p>"}
 ${active ? '<h2 class="sub">' + esc(active.name) + "</h2>" + rows(active.ops) : ""}</section></div>`
  );
}
function count(n) {
  return (
    n +
    " " +
    { one: "операция", few: "операции", many: "операций" }[
      new Intl.PluralRules("ru").select(n)
    ]
  );
}
const ratio = (p) => Number(p.toFixed(1)).toLocaleString("ru") + "%";
const dialog = $("dialog"),
  form = $("form");
let submit;
function sheet(title, content, handler, label = "Сохранить", cls = "white") {
  submit = handler;
  $("#sheet").innerHTML =
    `<div class="line"><h2 id="heading">${esc(title)}</h2>${round("close", "x", "Закрыть")}</div>` +
    content +
    (handler
      ? `<button type="button" data-confirm class="wide submit ${cls}">${label}</button>`
      : "");
  $("form [role=alert]").textContent = "";
  if (!dialog.open) dialog.showModal();
  form.scrollTop = 0;
  form.querySelector("[autofocus]")?.focus();
}
function closeSheet() {
  dialog.close();
  submit = null;
}
function fail(err) {
  const msg =
    err.name === "QuotaExceededError"
      ? "Недостаточно места. Скачайте резервную копию."
      : err.message;
  if (!dialog.open) return toast(msg);
  const el = $("form [role=alert]");
  el.textContent = msg;
  el.scrollIntoView({ block: "nearest" });
}
// Keep form validation and keyboard access without depending on browser
// navigation or permission to submit forms inside an embedded preview.
function confirmSheet(e) {
  e.preventDefault();
  if (!dialog.open || !submit) return;
  try {
    if (!form.reportValidity()) return;
    submit(Object.fromEntries(new FormData(form)));
  } catch (err) {
    fail(err);
  }
}
form.addEventListener("submit", confirmSheet);
form.addEventListener("click", (e) => {
  if (e.target.closest("[data-confirm]")) confirmSheet(e);
});
form.addEventListener("keydown", (e) => {
  if (
    e.key === "Enter" &&
    !e.isComposing &&
    e.target.matches('input[type="text"], input:not([type])')
  ) {
    confirmSheet(e);
  }
});
const field = (name, title, value = "", type = "text", extra = "") =>
  `<label>${title}<input type="${type}" name="${name}" value="${esc(value)}" maxlength="80" ${extra}></label>`;
const cashField = (title = "Сумма, ₽", name = "value", n = 0, focus = false) =>
  field(
    name,
    title,
    n ? decimal(n) : "",
    "text",
    'inputmode="decimal" placeholder="0" ' +
      (focus ? "autofocus required" : ""),
  );
const nameField = (value = "") =>
  field(
    "name",
    "Название",
    value,
    "text",
    'required autofocus pattern=".*\\S.*"',
  );
const pick = (name, title, options) =>
  `<label>${title}<select name="${name}">${options.map((x) => "<option>" + x + "</option>").join("")}</select></label>`;
const choice = (name, value, body, on, title) =>
  `<label class="choice"><input type="radio" name="${name}" value="${esc(value)}" ${on ? "checked" : ""} aria-label="${esc(title || value)}"><span>${body}</span></label>`;
function operation(kind) {
  const expense = kind === "out";
  sheet(
    expense ? "Новый расход" : "Новый доход",
    `
 <div class="amount"><input name="value" aria-label="Сумма" inputmode="decimal" placeholder="0" required autofocus maxlength="14"><b>₽</b></div>
 <div class="choices cats">${Object.entries(categories[kind])
   .map(([s, [key]], i) => choice("category", s, svg(key) + s, i === 0))
   .join("")}</div>
 <div class="pair">${field("date", "Дата", day(), "date", 'required max="' + day() + '"')}${pick("account", "Счёт", ["Карта", "Наличные"])}</div>
 ${field("note", "Комментарий", "", "text", 'placeholder="Необязательно"')}`,
    (v) =>
      change(
        (d) =>
          transaction(
            d,
            kind,
            v.category,
            amount(v.value),
            v.date,
            v.note.trim(),
            v.account,
          ),
        expense ? "Расход добавлен" : "Доход добавлен",
      ),
    expense ? "Добавить расход" : "Добавить доход",
    expense ? "red" : "white",
  );
}
function confirmAction(title, text, handler, label = "Удалить") {
  sheet(title, "<p>" + esc(text) + "</p>", handler, label, "red");
}
function editGoal(id) {
  const g = data.goals.find((o) => o.id === id) || {
    id: uid(),
    saved: 0,
    icon: "target",
    color: colors[0],
  };
  sheet(
    id ? "Изменить цель" : "Создать цель",
    nameField(g.name) +
      '<div class="choices icons">' +
      goalIcons
        .map((key, i) =>
          choice(
            "icon",
            key,
            svg(key),
            key === g.icon,
            [
              "Цель",
              "Авто",
              "Телефон",
              "Дом",
              "Путешествие",
              "Резерв",
              "Ноутбук",
              "Учёба",
              "Подарок",
              "Наушники",
              "Велосипед",
              "Мечта",
            ][i],
          ),
        )
        .join("") +
      "</div>" +
      '<div class="pair">' +
      cashField("Цель, ₽", "target", g.target) +
      cashField("Накоплено, ₽", "saved", g.saved) +
      "</div>" +
      "<small>Накопленная сумма резервируется из свободных денег в кошельке.</small>" +
      field("due", "Дата достижения · необязательно", g.due, "date") +
      cashField("Автоотчисления с дохода, %", "percent", g.percent) +
      '<div class="choices colors">' +
      colors
        .map((c, i) =>
          choice(
            "color",
            c,
            '<i style="background:' + c + '"></i>',
            c === g.color,
            "Цвет " + (i + 1),
          ),
        )
        .join("") +
      "</div>" +
      (id
        ? '<label class="done"><input type="checkbox" name="done" ' +
          (g.done ? "checked" : "") +
          ">Цель достигнута</label>" +
          button("deleteGoal:" + id, "Удалить цель", "negative wide")
        : ""),
    (v) =>
      change((d) => {
        const saved = amount(v.saved || 0, true),
          diff = saved - g.saved;
        requireThat(
          diff <= 0 || diff <= free(d),
          "Недостаточно свободных денег. Сначала добавьте доход.",
        );
        const goal = {
          ...g,
          ...v,
          name: v.name.trim(),
          done: !!v.done,
          target: amount(v.target),
          percent: amount(v.percent || 0, true),
          saved,
        };
        if (id) d.goals[d.goals.findIndex((o) => o.id === id)] = goal;
        else d.goals.push(goal);
        if (diff) goalEntry(d, goal, diff);
      }),
    id ? "Сохранить" : "Создать цель",
  );
}
function goalEntry(d, g, n) {
  record(
    d,
    "goal",
    (n > 0 ? "В цель · " : "Из цели · ") + g.name,
    Math.abs(n),
    0,
    { goal: g.id },
  );
}
function moveGoal(id, sign) {
  const g = data.goals.find((o) => o.id === id);
  sheet(
    sign > 0 ? "Пополнить цель" : "Вернуть из цели",
    "<p>" +
      esc(g.name) +
      " · доступно " +
      money(sign > 0 ? free(data) : g.saved) +
      "</p>" +
      cashField("Сумма, ₽", "value", 0, true),
    (v) =>
      change((d) => {
        const n = amount(v.value);
        requireThat(
          n <= (sign > 0 ? free(d) : g.saved),
          "Недостаточно средств",
        );
        const o = d.goals.find((x) => x.id === id);
        o.saved += n * sign;
        if (sign < 0) o.done = false;
        goalEntry(d, o, n * sign);
      }),
  );
}
function accounts() {
  const cash = sum(data.log, "cash"),
    card = balance(data) - cash;
  sheet(
    "Счета и переводы",
    `<p class="line">Карта <b>${money(card)}</b></p><p class="line">Наличные <b>${money(cash)}</b></p>` +
      pick("way", "Перевод", ["С карты в наличные", "Из наличных на карту"]) +
      cashField(),
    (v) =>
      change((d) => {
        const n = amount(v.value),
          fromCard = v.way.startsWith("С");
        requireThat(
          n <= (fromCard ? card : cash),
          "Недостаточно денег на счёте",
        );
        record(d, "transfer", v.way, n, 0, { cash: fromCard ? n : -n });
      }),
    "Перевести",
  );
}
function tax() {
  sheet(
    "Налоги",
    "<p>В резерве · " +
      money(data.tax) +
      "</p>" +
      pick("action", "Действие", [
        "Отложить",
        "Вернуть в свободные",
        "Заплатить с карты из резерва",
      ]) +
      cashField(),
    (v) =>
      change((d) => {
        const n = amount(v.value),
          add = v.action === "Отложить";
        requireThat(n <= (add ? free(d) : d.tax), "Недостаточно средств");
        d.tax += add ? n : -n;
        if (v.action.startsWith("Заплатить"))
          transaction(
            d,
            "out",
            "Налоги",
            n,
            day(),
            "Из резерва",
            "Карта",
            false,
          );
        else
          record(
            d,
            "tax",
            add ? "В резерв на налоги" : "Возврат из резерва",
            n,
          );
      }),
  );
}
function debts() {
  sheet(
    "Долги",
    "<p>Займы и возвраты проходят по карте и не влияют на статистику доходов и расходов.</p>" +
      data.debts
        .map((b) =>
          linkRow(
            "repay:" + b.id,
            "hand-coins",
            esc(b.name) +
              "<small>" +
              (b.owed ? "Я должен" : "Мне должны") +
              "</small>",
            money(b.value),
          ),
        )
        .join("") +
      button("borrow", "Добавить долг", "wide white submit"),
  );
}
function borrow() {
  sheet(
    "Новый долг",
    pick("way", "Тип", ["Я взял в долг", "Я дал в долг"]) +
      field("name", "Имя", "", "text", "autofocus required") +
      cashField(),
    (v) =>
      change((d) => {
        const value = amount(v.value),
          owed = v.way === "Я взял в долг",
          name = v.name.trim();
        requireThat(name, "Введите имя");
        d.debts.push({ value, owed, name, id: uid() });
        record(d, "debt", v.way + " · " + name, value, owed ? value : -value);
      }),
  );
}
function repay(id) {
  const b = data.debts.find((o) => o.id === id);
  sheet(
    "Возврат долга",
    "<p>" +
      esc(b.name) +
      " · " +
      money(b.value) +
      "</p>" +
      cashField("Сумма, ₽", "value", b.value, true),
    (v) =>
      change((d) => {
        const n = amount(v.value);
        requireThat(n <= b.value, "Сумма больше долга");
        d.debts.find((o) => o.id === id).value -= n;
        d.debts = d.debts.filter((o) => o.value);
        record(d, "debt", "Возврат долга · " + b.name, n, b.owed ? -n : n);
      }),
    "Погасить",
  );
}
function settings() {
  sheet(
    "Настройки",
    cashField("Ставка за час, ₽", "rate", data.rate) +
      '<h3 class="sub">Данные на устройстве</h3><p>Копия содержит ваши финансовые данные. Храните её в безопасном месте.</p>' +
      linkRow("export", "download", "Скачать копию") +
      linkRow("import", "upload", "Загрузить копию") +
      linkRow("paste", "receipt-text", "Вставить копию") +
      (previousCopy()
        ? linkRow("restore", "undo-2", "Вернуть данные до импорта")
        : "") +
      '<input type="file" id="backup" accept=".json,application/json" hidden><p>На iPhone откройте сайт в Safari и выберите «Поделиться» → «На экран Домой». Перенесите данные через копию, если открыли приложение в другом браузере.</p>',
    (v) =>
      change((d) => {
        d.rate = amount(v.rate);
      }),
  );
  $("#backup").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      review(parseBackup(await file.text()));
    } catch (err) {
      fail(
        Error(
          "Не удалось прочитать копию. Проверьте формат JSON и суммы. Данные не изменены.",
        ),
      );
    }
  };
}
function review(next) {
  confirmAction(
    "Восстановить копию?",
    count(next.log.length) +
      ", целей — " +
      next.goals.length +
      ". Баланс " +
      rub(balance(next)) +
      ". Текущие данные будут заменены. Предыдущая версия останется в настройках.",
    () => change((d) => Object.assign(d, next), "Копия восстановлена", true),
    "Восстановить",
  );
}
function download() {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "Карман-" + day() + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function calculator() {
  sheet(
    "Рабочее время",
    cashField("Стоимость, ₽", "value", 0, true) +
      "<p>Ставка · " +
      rub(data.rate) +
      ' в час</p><h2 id="result">0 ч 0 мин</h2>' +
      button("settings", "Изменить ставку", "wide secondary submit"),
  );
  form.elements.value.oninput = (e) => {
    try {
      $("#result").textContent = hours(amount(e.target.value || 0, true));
    } catch {
      $("#result").textContent = "Проверьте сумму";
    }
  };
}
function shift(dir) {
  const before = dates;
  if (unit === "custom") {
    const n = 1 + Math.round((dateOf(dates[1]) - dateOf(dates[0])) / 86400000);
    dates = dates.map((s) => move(s, n * dir));
  } else dates = range(unit, move(dates[dir > 0 ? 1 : 0], dir));
  if (!dates.every(validDate)) dates = before;
  selected = "";
  render();
}
function act(key, id) {
  switch (key) {
    case "close":
      return closeSheet();
    case "tab":
      tab = Number(id);
      selected = "";
      closeSheet();
      render();
      window.scrollTo(0, 0);
      $("main").animate(
        [
          { opacity: 0.4, transform: "translateY(5px)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? 0
            : 220,
        },
      );
      return;
    case "hide":
      hiddenMoney = !hiddenMoney;
      return render();
    case "settings":
      return settings();
    case "calc":
      return calculator();
    case "copy": {
      sheet(
        "Копия данных",
        '<p>Скопируйте весь текст и сохраните его в безопасном месте. В обычном браузере откройте настройки и выберите «Вставить копию».</p><textarea aria-label="Копия данных" readonly></textarea>',
      );
      const box = form.querySelector("textarea");
      box.value = JSON.stringify(data);
      box.focus();
      box.select();
      return;
    }
    case "paste":
      return sheet(
        "Вставить копию",
        '<textarea name="json" aria-label="Текст копии" placeholder="Вставьте JSON" required autofocus></textarea>',
        (v) => {
          try {
            review(parseBackup(v.json));
          } catch {
            fail(Error("Проверьте текст копии. Данные не изменены."));
          }
        },
        "Проверить копию",
      );
    case "export":
      return download();
    case "import":
      return $("#backup").click();
    case "restore":
      return review(parseBackup(previousCopy()));
    case "out":
    case "in":
      return operation(key);
    case "limit":
      return sheet(
        "Недельный лимит",
        cashField("Лимит, ₽", "value", data.limit, true) +
          "<p>С понедельника по воскресенье. Укажите 0, чтобы отключить лимит.</p>",
        (v) =>
          change((d) => {
            d.limit = amount(v.value, true);
          }),
      );
    case "history":
      return sheet(
        "Все операции",
        data.log.length
          ? rows([...data.log].sort((a, b) => b.date.localeCompare(a.date)))
          : emptyHistory(),
      );
    case "undo":
      return confirmAction(
        "Отменить операцию?",
        "Баланс и связанные автоотчисления будут пересчитаны. Операция исчезнет из истории.",
        () => change((d) => undoTransaction(d, id), "Операция отменена"),
        "Отменить операцию",
      );
    case "detail": {
      const t = data.log.find((o) => o.id === id);
      return sheet(
        "Операция",
        "<p>" +
          esc(t.name) +
          " · " +
          short(t.date, true) +
          "</p><h1>" +
          money(t.value) +
          "</h1><p>" +
          esc(t.account || "") +
          "</p><p>" +
          esc(t.note) +
          "</p><p>Изменение баланса · " +
          money(t.delta) +
          "</p>" +
          button("history", "Все операции", "secondary wide") +
          (reversible(data, t)
            ? button("undo:" + id, "Отменить операцию", "negative wide")
            : ""),
      );
    }
    case "goal":
      return editGoal(id);
    case "add":
    case "take":
      return moveGoal(id, key === "add" ? 1 : -1);
    case "deleteGoal": {
      const g = data.goals.find((o) => o.id === id);
      return confirmAction(
        "Удалить цель?",
        g.name +
          " · " +
          money(g.saved) +
          " вернётся в свободный баланс. История сохранится.",
        () =>
          change((d) => {
            if (g.saved) goalEntry(d, g, -g.saved);
            d.goals = d.goals.filter((o) => o.id !== id);
          }, "Цель удалена"),
      );
    }
    case "wish":
      return sheet(
        "Новая хотелка",
        nameField() +
          cashField("Стоимость, ₽") +
          "<p>Через 48 часов можно вернуться к решению о покупке.</p>",
        (v) =>
          change((d) =>
            d.wishes.unshift({
              id: uid(),
              name: v.name.trim(),
              value: amount(v.value),
              time: Date.now(),
            }),
          ),
        "Добавить",
      );
    case "removeWish":
      return confirmAction("Удалить хотелку?", "Баланс не изменится.", () =>
        change((d) => {
          d.wishes = d.wishes.filter((w) => w.id !== id);
        }, "Хотелка удалена"),
      );
    case "accounts":
      return accounts();
    case "tax":
      return tax();
    case "debts":
      return debts();
    case "borrow":
      return borrow();
    case "repay":
      return repay(id);
    case "unit":
      if (id === "custom")
        return sheet(
          "Выбрать период",
          field("a", "Начало", dates[0], "date", "required") +
            field("b", "Конец", dates[1], "date", "required"),
          (v) => {
            requireThat(
              validDate(v.a) && validDate(v.b) && v.a <= v.b,
              "Начало позже конца периода",
            );
            unit = "custom";
            dates = [v.a, v.b];
            selected = "";
            closeSheet();
            render();
          },
          "Показать",
        );
      unit = id;
      dates = range(unit);
      selected = "";
      return render();
    case "mode":
      mode = id;
      selected = "";
      return render();
    case "prev":
    case "next":
      return shift(key === "next" ? 1 : -1);
    case "segment": {
      const label =
        document.querySelectorAll(".category")[Number(id)].firstChild
          .textContent;
      selected = label === selected ? "" : label;
      const prev = $(".donut");
      const fresh = document.createElement("div");
      fresh.innerHTML = analysis();
      fresh
        .querySelectorAll(".donut circle")
        .forEach((circle, i) =>
          prev
            .querySelectorAll("circle")
            [i].setAttribute("class", circle.getAttribute("class")),
        );
      prev.lastElementChild.innerHTML =
        fresh.querySelector(".donut div").innerHTML;
      $(".report section:last-child").replaceWith(
        fresh.querySelector(".report section:last-child"),
      );
      return;
    }
  }
}
document.addEventListener("click", (e) => {
  if (e.target === dialog) return closeSheet();
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const [action, id] = el.dataset.act.split(":");
  try {
    act(action, id);
  } catch (err) {
    fail(err);
  }
});
let startY = null;
form.addEventListener(
  "touchstart",
  (e) => {
    startY =
      form.scrollTop <= 0 && !e.target.closest("input,select")
        ? e.touches[0].clientY
        : null;
  },
  { passive: true },
);
form.addEventListener("touchend", (e) => {
  if (startY !== null && e.changedTouches[0].clientY - startY > 90)
    closeSheet();
  startY = null;
});
function viewport() {
  const v = window.visualViewport;
  if (!v) return;
  dialog.style.height = v.height + "px";
  dialog.style.top = v.offsetTop + "px";
  if (dialog.open && form.contains(document.activeElement))
    document.activeElement.scrollIntoView({ block: "nearest" });
}
window.visualViewport?.addEventListener("resize", viewport);
window.visualViewport?.addEventListener("scroll", viewport);
viewport();
let today = day();
setInterval(() => {
  tick();
  if (day() !== today && !dialog.open) {
    today = day();
    if (unit !== "custom") dates = range(unit);
    render();
  }
}, 1000);
document.addEventListener("visibilitychange", tick);
render();
if ("serviceWorker" in navigator && location.protocol !== "file:")
  navigator.serviceWorker
    .register("./sw.js")
    .catch(() => toast("Офлайн-режим недоступен"));
