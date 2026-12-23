import { esc, icon } from "./icons";
import type { WorkData } from "./work";
import { getLanguage } from "../i18n/language";
import "./work.css";

const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);
const date = (v: number, year = false) =>
  new Date(v).toLocaleDateString(t("nl-NL", "en-GB"), {
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });
const number = (n: number, digits: number) =>
  n.toLocaleString(t("nl-NL", "en-GB"), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
const money = (n: number, c: string) =>
  `${c === "EUR" ? "€" : esc(c)}&nbsp;${number(n, 2)}`;
const pageSize = 50;

export function workView(data: WorkData) {
  const single = data.groups.length === 1 && !data.groups[0].work;
  let groupIndex = single ? 0 : -1,
    page = 0,
    taskPage = 0;
  const last = new Map<string, string>();
  function show(
    canvas: HTMLElement,
    mode: "budget" | "schedule",
    selected: string,
    linked: ReadonlySet<string>,
    switchTab: (tab: "budget" | "schedule") => void,
  ) {
    const same = canvas.querySelector<HTMLElement>(".work-" + mode);
    const top = same?.scrollTop ?? 0;
    const left = same?.scrollLeft ?? 0;
    const again = () => show(canvas, mode, selected, linked, switchTab);
    const schedule = mode === "schedule";
    const example = schedule ? data.tasks.some((t) => t.example) : data.example;
    const changed = !same || last.get(mode) !== selected;
    last.set(mode, selected);
    const taskMatches = (task: WorkData["tasks"][number]) => {
      if (linked.has(task.path) || task.works.some((w) => linked.has(w)))
        return true;
      for (const path of task.elements) if (linked.has(path)) return true;
      return false;
    };
    const matches = (line: WorkData["groups"][number]["lines"][number]) =>
      linked.has(line.path) || linked.has(line.element);
    const groupMatches = (group: WorkData["groups"][number]) =>
      linked.has(group.work) || group.lines.some(matches);
    if (changed) {
      if (schedule) {
        const index = data.tasks.findIndex(taskMatches);
        if (index >= 0) taskPage = Math.floor(index / pageSize);
      } else {
        const index = data.groups.findIndex(groupMatches);
        if (index >= 0) {
          if (groupIndex < 0) page = Math.floor(index / pageSize);
          else {
            if (!groupMatches(data.groups[groupIndex])) groupIndex = index;
            const line = data.groups[groupIndex].lines.findIndex(matches);
            page = Math.floor(Math.max(0, line) / pageSize);
          }
        }
      }
    }
    const group = data.groups[groupIndex];
    const currencyTotal = [...data.totals]
      .map(([c, n]) => money(n / 100, c))
      .join(" · ");
    const { start, end } = data;
    const range =
      end > start ? `${date(start, true)} – ${date(end - 1, true)}` : "";
    const heading = schedule
      ? t("Planning", "Schedule")
      : group && !single
        ? group.name || t("Posten", "Items")
        : t("Begroting", "Budget");
    const count = schedule
      ? data.tasks.length
      : (group?.lines.length ?? data.count);
    const subtotal = group
      ? money(group.cents / 100, group.currency)
      : currencyTotal;
    const info = schedule ? t("taken", "activities") : t("posten", "items");
    const pages = Math.ceil(
      (schedule ? count : (group?.lines.length ?? data.groups.length)) /
        pageSize,
    );
    const current = schedule ? taskPage : page;
    const steps =
      pages > 1
        ? `<div class="work-pages"><button data-step="-1" aria-label="${t("Vorige", "Previous")}" ${!current ? "disabled" : ""}>${icon("back")}</button>${current + 1} / ${pages}<button data-step="1" aria-label="${t("Volgende", "Next")}" ${current + 1 >= pages ? "disabled" : ""}>${icon("arrow")}</button></div>`
        : "";
    function slice<T>(items: T[]) {
      return items.slice(current * pageSize, (current + 1) * pageSize);
    }
    function timeline() {
      const span = end - start;
      const pos = (stamp: number) => (100 * (stamp - start)) / span;
      const ticks = [];
      if (span > 0) {
        const date0 = new Date(start);
        const months =
          (new Date(end - 1).getUTCFullYear() - date0.getUTCFullYear()) * 12 +
          new Date(end - 1).getUTCMonth() -
          date0.getUTCMonth() +
          1;
        const step = Math.ceil(months / 6);
        for (let i = 0; i < months; i += step) {
          const month = new Date(
            Date.UTC(date0.getUTCFullYear(), date0.getUTCMonth() + i, 1),
          );
          const x = Math.max(0, pos(month.getTime()));
          if (x > 94) continue;
          ticks.push({
            x,
            label: month.toLocaleDateString(t("nl-NL", "en-GB"), {
              month: "short",
              year: months > 12 ? "2-digit" : undefined,
              timeZone: "UTC",
            }),
          });
        }
      }
      const grid = ticks.map((m) => `<i style="left:${m.x}%"></i>`).join("");
      return `<div class="work-grid"><div class="work-row work-axis"><span>${t("Taak", "Activity")}</span><div class="track">${ticks.map((m) => `<span style="left:${m.x}%">${m.label}</span>`).join("")}</div></div>${slice(
        data.tasks,
      )
        .map((task) => {
          const active = taskMatches(task);
          const r = task.range;
          const dates = r
            ? `${date(r.start)}${r.last === r.start ? "" : " – " + date(r.last)}`
            : t("Geen datumbereik", "No date range");
          const idx =
            task.works.length === 1
              ? data.groups.findIndex((g) => g.work === task.works[0])
              : -1;
          return `<div class="work-row" data-active="${active}"><button data-path="${esc(task.path)}" title="${esc(task.name)}"><strong>${esc(task.name)}</strong><small>${dates}${task.elements.size ? " · " + task.elements.size + " " + t("objecten", "objects") : ""}</small></button><button class="track" data-path="${esc(task.path)}" aria-label="${esc(task.name)} · ${dates}">${grid}${r ? `<b style="left:${pos(r.start)}%;width:${pos(r.last + 86400000) - pos(r.start)}%"></b>` : ""}</button>${idx >= 0 ? `<button data-budget="${idx}" title="${t("Begrotingsposten voor dit werk", "Budget items for this work")}" aria-label="${t("Begroting", "Budget")} · ${esc(task.name)}">${icon("budget", 15)}</button>` : ""}</div>`;
        })
        .join("")}</div>`;
    }
    function budget() {
      if (!group) {
        const max = Math.max(1, ...data.groups.map((g) => Math.abs(g.cents)));
        return `<div class="work-grid"><div class="work-axis cost-row"><span>${t("Werkzaamheid", "Work")}</span><span>${t("Posten", "Items")}</span><span>${t("Bedrag", "Amount")}</span></div>${slice(
          data.groups,
        )
          .map(
            (g, i) =>
              `<button class="cost-row" data-budget="${i + page * pageSize}" data-active="${groupMatches(g)}"><span><strong>${esc(g.name || t("Overige posten", "Other items"))}</strong><i style="width:${(Math.abs(g.cents) * 100) / max}%"></i></span><span>${g.lines.length}</span><b>${money(g.cents / 100, g.currency)} ${icon("right", 14)}</b></button>`,
          )
          .join("")}</div>`;
      }
      return `<div class="work-grid"><div class="work-axis cost-line"><span>${t("Post", "Item")}</span><span>${t("Hoeveelheid", "Quantity")}</span><span>${t("Tarief", "Rate")}</span><span>${t("Bedrag", "Amount")}</span></div>${slice(
        group.lines,
      )
        .map(
          (l) =>
            `<div class="cost-line" data-active="${matches(l)}"><button data-path="${esc(l.path)}" title="${esc(l.name)}"><strong>${esc(l.name)}</strong></button><span>${l.value === undefined ? "–" : l.value.toLocaleString(t("nl-NL", "en-GB"), { maximumFractionDigits: 9 }) + " " + esc(l.unit)}</span><span>${l.rate === undefined ? "–" : money(l.rate, group.currency)}</span><b>${money(l.total, group.currency)}</b>${l.element ? `<button data-path="${esc(l.element)}" title="${t("Selecteer bouwdeel", "Select element")}" aria-label="${t("Selecteer bouwdeel", "Select element")}">${icon("box", 15)}</button>` : ""}</div>`,
        )
        .join("")}</div>`;
    }
    canvas.innerHTML = `<div class="work-view"><div class="work-head"><div>${!schedule && group && !single ? `<button data-budget="-1">${icon("back", 15)} ${t("Begroting", "Budget")}</button>` : ""}<h2>${esc(heading)}</h2><small>${count} ${info}${example ? " · " + (schedule ? t("Voorbeeldplanning", "Example schedule") : t("Fictieve tarieven", "Illustrative rates")) : ""}</small></div><div class="work-totals">${schedule ? range : subtotal}${steps}</div></div><div class="work-scroll work-${mode}">${schedule ? timeline() : budget()}</div></div>`;
    const area = canvas.querySelector<HTMLElement>(".work-scroll")!;
    area.scrollTop = top;
    area.scrollLeft = left;
    if (changed) {
      const active = area.querySelector<HTMLElement>('[data-active="true"]');
      if (active) {
        const row = active.getBoundingClientRect();
        const bounds = area.getBoundingClientRect();
        const header = area.querySelector(".work-axis")?.clientHeight ?? 0;
        if (row.top < bounds.top + header || row.bottom > bounds.bottom)
          area.scrollTop += row.top - bounds.top - header;
      }
    }
    for (const btn of canvas.querySelectorAll<HTMLButtonElement>(
      "[data-budget]",
    ))
      btn.onclick = () => {
        groupIndex = Number(btn.dataset.budget);
        // Opening the highlighted group should reveal the selected item
        // even if its page is not the first. Respect manual paging afterwards.
        if (groupIndex < 0 || groupMatches(data.groups[groupIndex]))
          last.delete("budget");
        page = 0;
        area.scrollTop = 0;
        if (schedule) switchTab("budget");
        else again();
      };
    for (const btn of canvas.querySelectorAll<HTMLButtonElement>("[data-step]"))
      btn.onclick = () => {
        if (schedule) taskPage += Number(btn.dataset.step);
        else page += Number(btn.dataset.step);
        area.scrollTop = 0;
        again();
      };
  }
  return show;
}
