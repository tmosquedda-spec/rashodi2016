"use strict";
const categories = {
  out: {
    Еда: ["utensils", "#ff9952"],
    Продукты: ["shopping-cart", "#549dff"],
    Транспорт: ["bus", "#a58bff"],
    Покупки: ["shopping-bag", "#ff688a"],
    Жильё: ["house", "#45c4ce"],
    Отдых: ["gamepad-2", "#f7c452"],
    Здоровье: ["heart-pulse", "#ff5a50"],
    Одежда: ["shirt", "#d288ed"],
    Связь: ["smartphone", "#5690d0"],
    Авто: ["car", "#57c78b"],
    Налоги: ["landmark", "#ab9f8c"],
    Другое: ["circle-ellipsis", "#90939e"],
  },
  in: {
    Зарплата: ["briefcase-business", "#629fff"],
    Подработка: ["laptop", "#a58bff"],
    Подарок: ["gift", "#ff829a"],
    Другое: ["coins", "#e4ac60"],
  },
};
const goalIcons = [
  "target",
  "car",
  "smartphone",
  "house",
  "plane",
  "shield-check",
  "laptop",
  "graduation-cap",
  "gift",
  "headphones",
  "bike",
  "heart",
];
const colors = [
  "#629fff",
  "#a58bff",
  "#ff688a",
  "#ff9952",
  "#f7c452",
  "#45c4ce",
  "#30d158",
  "#ffffff",
];
const blank = () => ({
  version: 2,
  rate: 46300,
  limit: 0,
  tax: 0,
  log: [],
  goals: [],
  wishes: [],
  debts: [],
});
const uid = () =>
  crypto.randomUUID?.() ||
  Date.now().toString(36) + Math.random().toString(36).slice(2);
function requireThat(ok, message = "Неверный формат резервной копии") {
  if (!ok) throw Error(message);
}
function amount(s, zero = false) {
  const v = String(s).replace(/\s/g, "").replace(",", ".");
  requireThat(
    /^\d{1,11}(\.\d{1,2})?$/.test(v),
    "Введите сумму с точностью до копейки",
  );
  const [r, k = ""] = v.split(".");
  const n = Number(r) * 100 + Number(k.padEnd(2, "0"));
  requireThat(zero || n > 0, "Сумма должна быть больше нуля");
  return n;
}
const decimal = (n) => String(n / 100).replace(".", ",");
const rub = (n) =>
  (n < 0 ? "−" : "") +
  Math.floor(Math.abs(n) / 100)
    .toLocaleString("ru-RU")
    .replace(/\u00a0/g, " ") +
  (n % 100 ? "," + String(Math.abs(n) % 100).padStart(2, "0") : "") +
  " ₽";
const sum = (list, field = "value") =>
  list.reduce((v, row) => v + row[field], 0);
const balance = (d) => sum(d.log, "delta");
const free = (d) => balance(d) - d.tax - sum(d.goals, "saved");
const day = (t = new Date()) =>
  [
    t.getFullYear(),
    String(t.getMonth() + 1).padStart(2, "0"),
    String(t.getDate()).padStart(2, "0"),
  ].join("-");
const dateOf = (s) => new Date(s + "T12:00:00");
const validDate = (s) =>
  typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && day(dateOf(s)) === s;
function move(s, n) {
  const t = dateOf(s);
  t.setDate(t.getDate() + n);
  return day(t);
}
function range(unit, anchor = day()) {
  const t = dateOf(anchor);
  if (unit === "week") {
    const start = move(anchor, -((t.getDay() + 6) % 7));
    return [start, move(start, 6)];
  }
  if (unit === "year")
    return [anchor.slice(0, 4) + "-01-01", anchor.slice(0, 4) + "-12-31"];
  return [
    anchor.slice(0, 7) + "-01",
    day(new Date(t.getFullYear(), t.getMonth() + 1, 0)),
  ];
}
const during = (d, [a, b]) => d.log.filter((t) => t.date >= a && t.date <= b);
function weekly(d, today = day()) {
  const dates = range("week", today);
  const spent = sum(during(d, dates).filter((t) => t.kind === "out"));
  const left = d.limit - spent;
  return {
    dates,
    spent,
    left,
    per: Math.max(
      0,
      Math.floor(left / (7 - ((dateOf(today).getDay() + 6) % 7))),
    ),
    color:
      spent * 10 >= 9 * d.limit
        ? "#ff3b30"
        : spent * 10 >= 7 * d.limit
          ? "#ff9f0a"
          : "#fff",
  };
}
function record(d, kind, name, value, delta = 0, info = {}) {
  d.log.unshift({
    id: uid(),
    kind,
    name,
    value,
    delta,
    date: day(),
    note: "",
    cash: 0,
    ...info,
  });
}
function transaction(d, kind, name, value, date, note, account, manual = true) {
  const delta = kind === "in" ? value : -value;
  const entry = uid();
  record(d, kind, name, value, delta, {
    id: entry,
    date,
    note,
    account,
    manual,
    cash: account === "Наличные" ? delta : 0,
  });
  if (kind === "in") {
    for (const g of d.goals) {
      if (g.done || !g.percent) continue;
      const n = Math.min(
        Math.max(0, g.target - g.saved),
        Number((BigInt(value) * BigInt(g.percent)) / 10000n),
      );
      if (n) {
        g.saved += n;
        record(d, "goal", "Автоматически · " + g.name, n, 0, {
          date,
          goal: g.id,
          source: entry,
        });
      }
    }
  }
}
function check(d) {
  const num = (n) => Number.isSafeInteger(n) && n >= 0;
  const str = (s) => typeof s === "string" && s.length <= 500;
  requireThat(
    d?.version === 2 && num(d.tax) && num(d.rate) && d.rate > 0 && num(d.limit),
  );
  const ids = new Set();
  for (const list of [d.log, d.goals, d.wishes, d.debts]) {
    requireThat(Array.isArray(list));
    for (const o of list) {
      requireThat(
        str(o.name) &&
          o.name.trim() &&
          typeof o.id === "string" &&
          /^[\w-]{1,100}$/.test(o.id) &&
          !ids.has(o.id),
      );
      ids.add(o.id);
    }
  }
  for (const t of d.log) {
    requireThat(
      num(t.value) &&
        Number.isSafeInteger(t.delta) &&
        Number.isSafeInteger(t.cash) &&
        validDate(t.date) &&
        str(t.note) &&
        ["in", "out", "goal", "tax", "transfer", "debt", "opening"].includes(
          t.kind,
        ),
    );
    if (t.source)
      requireThat(
        t.kind === "goal" &&
          t.delta === 0 &&
          t.cash === 0 &&
          typeof t.source === "string",
      );
    if (["in", "out"].includes(t.kind))
      requireThat(t.delta === (t.kind === "in" ? t.value : -t.value));
  }
  for (const g of d.goals)
    requireThat(
      num(g.saved) &&
        num(g.target) &&
        g.target > 0 &&
        num(g.percent) &&
        g.percent <= 10000 &&
        colors.includes(g.color) &&
        goalIcons.includes(g.icon) &&
        (!g.due || validDate(g.due)),
    );
  requireThat(
    sum(d.goals, "percent") <= 10000,
    "Сумма процентов всех целей больше 100%",
  );
  for (const w of d.wishes)
    requireThat(
      num(w.value) && w.value > 0 && num(w.time) && w.time < 8640000000000000,
    );
  for (const b of d.debts)
    requireThat(num(b.value) && typeof b.owed === "boolean");
  requireThat(
    [balance(d), free(d), sum(d.log, "cash"), sum(d.log), sum(d.debts)].every(
      Number.isSafeInteger,
    ),
    "Превышен допустимый размер суммы",
  );
  return d;
}
// Conservative adapter for simple ruble-denominated archives. Never overwrite unknown formats.
function parseBackup(raw) {
  const src = JSON.parse(raw);
  if (src.version === 2) return check(src);
  const known = [
    "version",
    "transactions",
    "goals",
    "wishes",
    "hourlyRate",
    "weeklyLimit",
    "balance",
    "taxReserve",
  ];
  requireThat(
    Array.isArray(src.transactions) &&
      Object.keys(src).every((k) => known.includes(k)) &&
      (!src.version || src.version === 1),
    "Неизвестный формат. Данные не изменены.",
  );
  const d = blank();
  d.rate = amount(src.hourlyRate ?? 463);
  d.limit = amount(src.weeklyLimit ?? 0, true);
  d.tax = amount(src.taxReserve ?? 0, true);
  for (const t of src.transactions) {
    const kind = { income: "in", expense: "out" }[t.type];
    requireThat(["in", "out"].includes(kind));
    const n = amount(t.amount);
    record(d, kind, t.category || "Другое", n, kind === "in" ? n : -n, {
      date: t.date.slice(0, 10),
      note: t.comment || t.note || "",
    });
  }
  for (const g of src.goals || [])
    d.goals.push({
      ...g,
      id: String(g.id ?? uid()),
      saved: amount(g.saved, true),
      target: amount(g.target),
      percent: amount(g.percent ?? g.autoPercent ?? 0, true),
      due: g.due || g.deadline || "",
      icon: goalIcons.includes(g.icon) ? g.icon : "target",
      color: colors.includes(g.color) ? g.color : colors[0],
    });
  for (const w of src.wishes || [])
    d.wishes.push({
      ...w,
      id: String(w.id ?? uid()),
      value: amount(w.price ?? w.cost),
      time:
        typeof w.createdAt === "number" ? w.createdAt : Date.parse(w.createdAt),
    });
  if (src.balance != null)
    requireThat(
      amount(src.balance, true) === balance(d),
      "Баланс копии не сходится с операциями",
    );
  return check(d);
}

// Only reverse the newest manual transaction, including its own automatic allocations.
// Later ledger entries could depend on these amounts.
function reversible(d, entry) {
  if (
    !entry?.manual ||
    !["in", "out"].includes(entry.kind) ||
    !["Карта", "Наличные"].includes(entry.account)
  )
    return false;
  const i = d.log.indexOf(entry);
  return (
    i >= 0 &&
    d.log
      .slice(0, i)
      .every(
        (t) =>
          t.source === entry.id &&
          d.goals.some((g) => g.id === t.goal && g.saved >= t.value),
      )
  );
}
function undoTransaction(d, id) {
  const entry = d.log.find((t) => t.id === id);
  requireThat(reversible(d, entry), "Операцию уже нельзя отменить");
  const index = d.log.indexOf(entry);
  for (const t of d.log.slice(0, index))
    d.goals.find((g) => g.id === t.goal).saved -= t.value;
  d.log.splice(0, index + 1);
}
