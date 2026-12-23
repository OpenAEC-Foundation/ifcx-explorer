import type { Inspector } from "./api";
import { layerTitle } from "./layer-title";
import { getLanguage } from "../i18n/language";
import { esc, icon } from "./icons";

const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);

// Keep only UI choices here. All column discovery, paging and values come from the API.
export function tableView() {
  let key: string | undefined;
  return (
    canvas: HTMLElement,
    selected: string,
    { execute }: Inspector,
    linked: ReadonlySet<string>,
  ) => {
    const choices = execute("table.list", {});
    if (!choices.length) {
      canvas.innerHTML = `<p class="table-empty">${t("Geen attributen in de actieve lagen.", "No attributes in enabled layers.")}</p>`;
      return;
    }
    const before = canvas.querySelector(".table-scroll");
    const left = before?.scrollLeft ?? 0;
    canvas.innerHTML = `<div class="table-view">
      <div class="table-tools"><select aria-label="${t("Attribuut", "Attribute")}" id="table-key">${choices.map(({ key, count }, i) => `<option value="${i}">${esc(key)} · ${count}</option>`).join("")}</select><span id="table-pages"></span></div>
      <div class="table-scroll"></div></div>`;
    const picker = canvas.querySelector<HTMLSelectElement>("#table-key")!;
    const scroll = canvas.querySelector<HTMLElement>(".table-scroll")!;
    const pages = canvas.querySelector<HTMLElement>("#table-pages")!;
    const current = choices.findIndex((c) => c.key === key);
    picker.selectedIndex = Math.max(0, current);
    const layers = execute("document.inspect", {}).layers;
    function draw(page?: number) {
      key = choices[picker.selectedIndex].key;
      picker.title = key;
      const result = execute("table.read", {
        key,
        ...(page === undefined ? { focus: selected } : { page }),
      });
      const { columns, rows, omitted } = result;
      pages.innerHTML =
        result.pages > 1
          ? `<button id="table-prev" aria-label="${t("Vorige", "Previous")}" ${result.page === 0 ? "disabled" : ""}>←</button>${result.page + 1} / ${result.pages}<button id="table-next" aria-label="${t("Volgende", "Next")}" ${result.page + 1 === result.pages ? "disabled" : ""}>→</button>`
          : "";
      if (result.pages > 1) {
        pages.querySelector<HTMLButtonElement>("#table-prev")!.onclick = () =>
          draw(result.page - 1);
        pages.querySelector<HTMLButtonElement>("#table-next")!.onclick = () =>
          draw(result.page + 1);
      }
      scroll.innerHTML = `<table><thead><tr><th scope="col">Object</th>
      ${columns.map((c) => `<th scope="col">${esc(c.name ?? t("Waarde", "Value"))}<small>${esc([c.type, c.unit].filter(Boolean).join(" · "))}</small></th>`).join("")}
      </tr></thead><tbody>${rows
        .map(({ title, path, source, cells }) => {
          const origin = source ? layers[source.layer] : undefined;
          const hint =
            origin && source
              ? `${source.section ? "S" + source.section.index : origin.layer + 1} · ${layerTitle(origin)}${source.via ? " · via " + source.via : ""}`
              : "";
          return `<tr data-path="${esc(path)}" aria-current="${path === selected}" data-linked="${linked.has(path)}"><th scope="row"><button title="${esc(path)}">${esc(title)}</button><small title="${esc(hint)}">${esc(hint)}</small></th>
          ${cells
            .map((c) => {
              const text =
                c.kind === "missing"
                  ? "—"
                  : c.kind === "array"
                    ? "[" + c.count + "]"
                    : c.kind === "object"
                      ? "{" + c.count + "}"
                      : String(c.value);
              return `<td title="${esc(text)}">${esc(text)}</td>`;
            })
            .join("")}</tr>`;
        })
        .join("")}</tbody></table>
      ${omitted ? `<p>+${omitted} ${t("velden in de objectdetails", "fields in object details")}</p>` : ""}`;
      scroll.scrollTop = 0;
      if (page === undefined)
        scroll
          .querySelector('[aria-current="true"]')
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    picker.onchange = () => {
      draw();
      scroll.scrollLeft = 0;
    };
    draw();
    scroll.scrollLeft = left;
  };
}
