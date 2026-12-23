import { icon } from "./icons";
import {
  arrange,
  dock,
  dropZone,
  groups,
  retain,
  type Layout,
  type View,
  type Group,
  type Zone,
} from "./layout";
import { getLanguage } from "../i18n/language";
import "./workspace.css";

const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);
type Tab = {
  view: View;
  label: string;
  image: Parameters<typeof icon>[0];
  disabled?: boolean;
};
type Popout = { win: Window; host: HTMLElement };
type Target = { group: Group; zone: Zone; before?: View } | "window";

function element(name: string, cls: string) {
  const el = document.createElement(name);
  el.className = cls;
  return el;
}

function control(
  title: string,
  image: Parameters<typeof icon>[0],
  click: () => void,
) {
  const button = document.createElement("button");
  button.title = title;
  button.setAttribute("aria-label", title);
  button.innerHTML = icon(image);
  button.onclick = click;
  return button;
}

// Capture the pointer so dragging over a canvas, a scrollbar or outside the
// browser doesn't unexpectedly select content or rotate the model.
function drag(
  el: HTMLElement,
  start: (e: PointerEvent) => (move: PointerEvent, end: boolean) => void,
  cancel = () => {},
) {
  el.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    el.setPointerCapture(e.pointerId);
    const move = start(e);
    const reset = () => {
      el.onpointermove = el.onpointerup = el.onlostpointercapture = null;
      el.releasePointerCapture(e.pointerId);
      document.removeEventListener("keydown", escape);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        reset();
        cancel();
      }
    };
    document.addEventListener("keydown", escape);
    el.onpointermove = (m) => {
      if (m.pointerId === e.pointerId) move(m, false);
    };
    el.onpointerup = (m) => {
      if (m.pointerId === e.pointerId) {
        reset();
        move(m, true);
      }
    };
    el.onlostpointercapture = () => {
      reset();
      cancel();
    };
  };
}

function divider(
  vertical: boolean,
  name: string,
  change: (delta: number) => void,
) {
  const bar = element(
    "div",
    "splitter " + (vertical ? "vertical" : "horizontal"),
  );
  bar.setAttribute("role", "separator");
  bar.setAttribute("aria-orientation", vertical ? "vertical" : "horizontal");
  bar.setAttribute("aria-label", name);
  bar.tabIndex = 0;
  bar.onkeydown = (e) => {
    const keys = vertical
      ? ["ArrowLeft", "ArrowRight"]
      : ["ArrowUp", "ArrowDown"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    change(keys[0] === e.key ? -16 : 16);
  };
  drag(bar, (e) => {
    let last = vertical ? e.clientX : e.clientY;
    return (m) => {
      const pos = vertical ? m.clientX : m.clientY;
      if (pos !== last) change(pos - last);
      last = pos;
    };
  });
  return bar;
}

function sidebars(root: HTMLElement) {
  const main = root.parentElement!;
  const left = main.querySelector("aside")!,
    right = main.querySelector("article")!;
  for (const [side, panel] of [
    ["left", left],
    ["right", right],
  ] as const) {
    const bar = divider(
      true,
      side === "left"
        ? t("Objecten", "Objects")
        : t("Eigenschappen", "Properties"),
      (delta) => {
        // Grid tracks include borders and scrollbars. Using clientWidth here
        // subtracts those pixels again on every pointermove, swallowing small drags.
        const current = panel.getBoundingClientRect().width;
        const width = current + (side === "left" ? delta : -delta);
        const max = current + root.getBoundingClientRect().width - 250;
        main.style.setProperty(
          "--" + side,
          Math.max(145, Math.min(max, width)) + "px",
        );
      },
    );
    bar.classList.add("sidebar-grip");
    bar.ondblclick = () => main.style.removeProperty("--" + side);
    if (side === "left") root.before(bar);
    else root.after(bar);
  }
  const mobile = divider(
    false,
    t("Hoogte werkruimte", "Workspace height"),
    (delta) => {
      main.style.setProperty(
        "--height",
        Math.max(
          20,
          Math.min(
            83,
            ((root.getBoundingClientRect().height + delta) /
              main.clientHeight) *
              100,
          ),
        ) + "%",
      );
    },
  );
  mobile.classList.add("mobile-grip");
  const bottom = divider(true, t("Zijpanelen", "Side panels"), (delta) => {
    main.style.setProperty(
      "--bottom",
      Math.max(
        20,
        Math.min(
          80,
          ((left.getBoundingClientRect().width + delta) / main.clientWidth) *
            100,
        ),
      ) + "%",
    );
  });
  bottom.classList.add("bottom-grip");
  main.append(mobile, bottom);
}

export class Workspace {
  private tree?: Layout;
  private windows = new Map<View, Popout>();
  private panes = new Map<View, HTMLElement>();
  private targets = new Map<HTMLElement, Group>();
  private signature = "";
  private tabs: Tab[] = [];
  private back: HTMLElement;
  private menu = element("div", "layout-menu");
  private observer = new ResizeObserver((entries) => {
    for (const entry of entries)
      entry.target.querySelector<HTMLButtonElement>(".fit")?.click();
  });
  constructor(
    private root: HTMLElement,
    private activate: (v: View) => void,
    private report: (message: string) => void,
    private handleClick: (e: MouseEvent) => void,
  ) {
    this.back = root.querySelector("#back")!;
    sidebars(root);
    this.menu.setAttribute("popover", "auto");
    root.append(this.menu);
  }
  // A language change replaces the surrounding controls. Keep the existing
  // split tree, rendered views and detached windows.
  reattach(root: HTMLElement) {
    root.parentElement!.style.cssText = this.root.parentElement!.style.cssText;
    this.root = root;
    this.back = root.querySelector("#back")!;
    sidebars(root);
    this.signature = "";
  }
  reset() {
    this.observer.disconnect();
    this.tree = undefined;
    this.signature = "";
    this.panes.clear();
    this.targets.clear();
    for (const { win } of this.windows.values()) win.close();
    this.windows.clear();
  }
  private ids() {
    return groups(this.tree!).flatMap((g) => g.tabs);
  }
  private rebuild(view: View) {
    this.signature = "";
    this.activate(view);
  }
  private merge(group: Group) {
    const dest = groups(this.tree!).find((g) => g !== group)!;
    const keep = new Set(this.ids().filter((v) => !group.tabs.includes(v)));
    const moved = [...group.tabs];
    this.tree = retain(this.tree!, keep)!;
    dest.tabs.push(...moved);
    this.rebuild(dest.active);
  }
  private preset(value: Parameters<typeof arrange>[2], active: View) {
    this.tree = arrange(this.ids(), active, value);
    this.rebuild(active);
  }
  private options(button: HTMLElement, group: Group) {
    if (this.menu.matches(":popover-open")) return this.menu.hidePopover();
    this.menu.replaceChildren();
    const item = (
      text: string,
      image: Parameters<typeof icon>[0],
      action: () => void,
    ) => {
      const b = control(text, image, () => {
        this.menu.hidePopover();
        action();
      });
      b.append(text);
      this.menu.append(b);
      return b;
    };
    const n = this.ids().length;
    item(t("Eén vak", "Single pane"), "frame", () =>
      this.preset("single", group.active),
    );
    item(t("Naast elkaar", "Side by side"), "columns", () =>
      this.preset("row", group.active),
    ).disabled = n < 2;
    item(t("Onder elkaar", "Stacked"), "rows", () =>
      this.preset("column", group.active),
    ).disabled = n < 2;
    item(t("Vier vakken", "Four panes"), "panes", () =>
      this.preset("four", group.active),
    ).disabled = n < 4;
    item(t("Los venster", "Separate window"), "popout", () =>
      this.detach(group.active),
    ).disabled = n < 2;
    if (groups(this.tree!).length > 1)
      item(t("Vak samenvoegen", "Merge pane"), "shrink", () =>
        this.merge(group),
      );
    const box = button.getBoundingClientRect();
    this.menu.showPopover();
    this.menu.style.left =
      Math.max(5, box.right - this.menu.offsetWidth) + "px";
    this.menu.style.top =
      Math.min(box.bottom + 4, innerHeight - this.menu.offsetHeight - 5) + "px";
  }
  private restore(view: View) {
    const popup = this.windows.get(view);
    if (!popup) return;
    this.windows.delete(view);
    if (!popup.win.closed) popup.win.close();
    groups(this.tree!)[0].tabs.push(view);
    this.rebuild(view);
  }
  private detach(view: View, e?: PointerEvent) {
    const keep = new Set(this.ids());
    keep.delete(view);
    if (!keep.size) return;
    const pos = e
      ? ",left=" +
        Math.round(e.screenX - 260) +
        ",top=" +
        Math.round(e.screenY - 30)
      : "";
    const win = window.open("", "_blank", "popup,width=940,height=680" + pos);
    if (!win)
      return this.report(
        t(
          "Sta pop-ups toe voor een los venster.",
          "Allow pop-ups to open a separate window.",
        ),
      );
    const doc = win.document;
    doc.documentElement.lang = document.documentElement.lang;
    for (const sheet of document.querySelectorAll(
      'style,link[rel="stylesheet"]',
    ))
      doc.head.append(sheet.cloneNode(true));
    const host = element("section", "detached");
    doc.body.append(host);
    host.onclick = this.handleClick;
    this.windows.set(view, { win, host });
    win.addEventListener(
      "pagehide",
      () => {
        setTimeout(() => {
          if (this.windows.get(view)?.win === win) this.restore(view);
        }, 0);
      },
      { once: true },
    );
    this.tree = retain(this.tree!, keep)!;
    this.rebuild(groups(this.tree)[0].active);
  }
  private windowHeader(view: View, host: HTMLElement) {
    const doc = host.ownerDocument;
    doc.documentElement.lang = getLanguage();
    const tab = this.tabs.find((tab) => tab.view === view)!;
    doc.title = tab.label + " · IFCX Explorer";
    const nav = element("nav", "detached-header");
    nav.append(tab.label, element("span", "space"));
    const text = t("Terugzetten", "Dock back");
    const button = control(text, "shrink", () => this.restore(view));
    button.append(text);
    nav.append(button);
    host.querySelector("nav")?.remove();
    host.prepend(nav);
  }
  theme() {
    for (const { host } of this.windows.values())
      host.ownerDocument.documentElement.dataset.oaTheme =
        document.documentElement.dataset.oaTheme;
  }
  private draggable(button: HTMLButtonElement, view: View) {
    const preview = element("div", "dock-preview");
    const out = element("div", "dock-out");
    out.innerHTML = icon("popout") + t("Los venster", "Separate window");
    let moved = false;
    const clear = () => {
      out.remove();
      preview.remove();
      document.body.classList.remove("docking");
    };
    const target = (e: PointerEvent): Target | undefined => {
      const x = e.clientX,
        y = e.clientY;
      const hit = document.elementFromPoint(x, y);
      const popup = !hit || hit.closest("header,.dock-out");
      out.classList.toggle("over", !!popup);
      preview.hidden = true;
      if (popup) return "window";
      const pane = hit.closest<HTMLElement>(".pane");
      const group = pane && this.targets.get(pane);
      if (!pane || !group || (group.tabs.length === 1 && group.active === view))
        return;
      const tab = hit.closest<HTMLElement>("[data-tab]");
      const box = pane.getBoundingClientRect();
      let { left, top, width, height } = box;
      const zone = hit.closest("nav")
        ? "center"
        : dropZone((x - left) / width, (y - top) / height);
      if (zone === "left" || zone === "right") width /= 2;
      if (zone === "top" || zone === "bottom") height /= 2;
      if (zone === "right") left += width;
      if (zone === "bottom") top += height;
      let before: View | undefined;
      if (tab) {
        const r = tab.getBoundingClientRect();
        const after = x > r.left + r.width / 2;
        left = after ? r.right : r.left;
        top = r.top;
        height = r.height;
        width = 4;
        before = ((after ? tab.nextElementSibling : tab) as HTMLElement | null)
          ?.dataset.tab as View | undefined;
      }
      preview.hidden = false;
      Object.assign(preview.style, {
        left: left + "px",
        top: top + "px",
        width: width + "px",
        height: height + "px",
      });
      return { group, zone, before };
    };
    drag(
      button,
      (start) => {
        moved = false;
        return (e, end) => {
          if (
            !moved &&
            Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 6
          )
            return;
          if (!moved) {
            moved = true;
            document.body.classList.add("docking");
            document.body.append(out, preview);
          }
          const drop = target(e);
          if (!end) return;
          clear();
          if (drop === "window") this.detach(view, e);
          else if (drop) {
            this.tree = dock(
              this.tree!,
              view,
              drop.group,
              drop.zone,
              drop.before,
            );
            this.rebuild(view);
          }
        };
      },
      clear,
    );
    button.onclick = (e) => {
      if (!moved || !e.detail) this.activate(view);
    };
  }
  private mount(tree: Layout): HTMLElement {
    if ("tabs" in tree) {
      const section = element("section", "pane");
      const nav = element("nav", "pane-bar");
      const tabs = element("div", "tabs");
      if (!this.targets.size) tabs.id = "tabs";
      this.targets.set(section, tree);
      for (const view of tree.tabs) {
        const tab = this.tabs.find((tab) => tab.view === view)!;
        const b = document.createElement("button");
        b.id = view;
        b.dataset.tab = view;
        b.innerHTML = icon(tab.image) + tab.label;
        b.title =
          tab.label +
          " · " +
          t("Sleep om te verplaatsen of te splitsen", "Drag to move or split");
        b.setAttribute("aria-pressed", String(tree.active === view));
        b.disabled = !!tab.disabled;
        this.draggable(b, view);
        tabs.append(b);
      }
      const menu = control(t("Indeling", "Layout"), "panes", () =>
        this.options(menu, tree),
      );
      menu.className = "layout-button";
      nav.append(tabs);
      if (this.targets.size === 1) nav.append(this.back);
      nav.append(menu);
      section.append(nav);
      return section;
    }
    const box = element("div", "split " + tree.axis);
    const vertical = tree.axis === "row";
    const size = () => {
      const tracks =
        "minmax(0," +
        tree.ratio +
        "fr) 5px minmax(0," +
        (1 - tree.ratio) +
        "fr)";
      if (vertical) box.style.gridTemplateColumns = tracks;
      else box.style.gridTemplateRows = tracks;
    };
    const bar = divider(vertical, t("Vakgrootte", "Pane size"), (delta) => {
      const length = (vertical ? box.offsetWidth : box.offsetHeight) - 5;
      const min = Math.min(0.42, (vertical ? 150 : 110) / length);
      tree.ratio = Math.max(
        min,
        Math.min(1 - min, tree.ratio + delta / length),
      );
      size();
    });
    bar.ondblclick = () => {
      tree.ratio = 0.5;
      size();
    };
    size();
    box.append(this.mount(tree.a), bar, this.mount(tree.b));
    return box;
  }
  update(tabs: Tab[], active: View): Map<View, HTMLElement> {
    this.tabs = tabs;
    const enabled = new Set(tabs.map((t) => t.view));
    for (const [view, { win }] of this.windows) {
      if (!enabled.has(view) || win.closed) {
        this.windows.delete(view);
        win.close();
      } else enabled.delete(view);
    }
    if (!enabled.size) {
      this.reset();
      return this.update(tabs, active);
    }
    const next = JSON.stringify(tabs);
    if (this.signature !== next) {
      this.tree = this.tree && retain(this.tree, enabled);
      if (!this.tree)
        this.tree = { tabs: [...enabled], active: [...enabled][0] };
      const first = groups(this.tree)[0];
      const known = this.ids();
      for (const view of enabled)
        if (!known.includes(view)) first.tabs.push(view);
      this.signature = next;
      for (const [view, { host }] of this.windows)
        this.windowHeader(view, host);
      this.targets.clear();
      this.root.replaceChildren(this.mount(this.tree), this.menu);
    }
    this.theme();
    const visible = new Map<View, HTMLElement>();
    for (const [host, group] of this.targets) {
      if (group.tabs.includes(active)) group.active = active;
      const chosen = host.querySelector<HTMLButtonElement>("#" + group.active)!;
      if (chosen.getAttribute("aria-pressed") !== "true") {
        host
          .querySelector('[aria-pressed="true"]')
          ?.setAttribute("aria-pressed", "false");
        chosen.setAttribute("aria-pressed", "true");
      }
      if (
        chosen.offsetLeft < chosen.parentElement!.scrollLeft ||
        chosen.offsetLeft + chosen.offsetWidth >
          chosen.parentElement!.scrollLeft + chosen.parentElement!.clientWidth
      )
        chosen.scrollIntoView({ block: "nearest", inline: "nearest" });
      visible.set(group.active, host);
    }
    for (const [view, { host }] of this.windows) visible.set(view, host);
    for (const [view, canvas] of this.panes) {
      if (!visible.has(view)) {
        this.observer.unobserve(canvas);
        canvas.remove();
        this.panes.delete(view);
      }
    }
    for (const [view, host] of visible) {
      let canvas = this.panes.get(view);
      if (!canvas) {
        canvas = element("div", "view-canvas");
        canvas.dataset.view = view;
        this.panes.set(view, canvas);
        this.observer.observe(canvas);
      }
      if (canvas.parentElement !== host) host.append(canvas);
      canvas.id = visible.size === 1 ? "canvas" : "canvas-" + view;
    }
    return this.panes;
  }
}
