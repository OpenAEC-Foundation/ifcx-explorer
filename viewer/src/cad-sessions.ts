/** Lazy independent CAD documents; switching visibility never replaces an edited document. */
export type ManagedCadSession = {
  frame: { hidden: boolean; remove(): void };
  session: { setVisible(value: boolean): void; close(): void };
  controller: { invalidate(): void };
};
export class CadSessionPool<T extends ManagedCadSession> {
  private entries = new Map<string, T>();
  private active = "";
  private armed = false;
  get(key: string, create: () => T): T {
    let value = this.entries.get(key);
    if (!value) {
      value = create();
      this.entries.set(key, value);
    }
    return value;
  }
  show(key: string): void {
    if (!this.entries.has(key)) throw Error("Unknown CAD session");
    this.active = key;
    this.armed = false;
    for (const [id, value] of this.entries) {
      const visible = id === key;
      value.frame.hidden = !visible;
      value.session.setVisible(visible);
      if (!visible) value.controller.invalidate();
    }
  }
  ready(key: string): void {
    if (this.active === key) this.armed = true;
  }
  accepts(key: string): boolean {
    return this.active === key && this.armed;
  }
  hide(): void {
    this.active = "";
    this.armed = false;
    for (const value of this.entries.values()) {
      value.frame.hidden = true;
      value.session.setVisible(false);
      value.controller.invalidate();
    }
  }
  reset(): void {
    this.hide();
    for (const value of this.entries.values()) {
      value.session.close();
      value.frame.remove();
    }
    this.entries.clear();
  }
}
