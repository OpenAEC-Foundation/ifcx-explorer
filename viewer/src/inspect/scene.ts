import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Geometry } from "./geometry";
import { icon } from "./icons";

export function createScene(
  host: HTMLElement,
  data: Geometry,
  select: (path: string) => void,
  t: (nl: string, en: string) => string,
) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera();
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  controls.mouseButtons.MIDDLE = T.MOUSE.PAN;
  controls.minZoom = 0.1;
  controls.maxZoom = 100;
  const light = new T.DirectionalLight(0xfff5e1, 2.4);
  light.position.set(-4, -8, 7);
  scene.add(light, new T.HemisphereLight(0xf8fbff, 0xc4d1df, 2.05));

  const shapes = new Map<
    string,
    { body: T.BufferGeometry; edges?: T.EdgesGeometry }
  >();
  const labels = new Map<string, { box: T.Box3; button: HTMLButtonElement }>();
  const bounds = new T.Box3();
  let spaces = data.instances.every((i) => i.space);
  const objects = data.instances.map((i) => {
    let shape = shapes.get(i.mesh);
    if (!shape) {
      const { positions, indices } = data.shapes[i.mesh];
      const body = new T.BufferGeometry();
      body.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      body.setIndex(indices);
      shape = {
        body,
        edges:
          data.instances.length > 500
            ? undefined
            : new T.EdgesGeometry(body, 25),
      };
      shapes.set(i.mesh, shape);
    }
    const material = new T.MeshStandardMaterial({
      flatShading: true,
      side: T.DoubleSide,
      roughness: 0.78,
      transparent: i.opacity < 1,
      opacity: i.opacity,
      depthWrite: i.opacity === 1,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const mesh = new T.Mesh(shape.body, material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.fromArray(i.matrix);
    const lines =
      shape.edges &&
      new T.LineSegments(
        shape.edges,
        new T.LineBasicMaterial({ transparent: true }),
      );
    if (lines) mesh.add(lines);
    scene.add(mesh);
    mesh.userData.path = i.path;
    const box = new T.Box3().setFromObject(mesh);
    if (!i.space || spaces) bounds.union(box);
    if (i.rating && !i.space && (labels.has(i.path) || labels.size < 100)) {
      let label = labels.get(i.path);
      if (!label) {
        const button = document.createElement("button");
        button.dataset.path = i.path;
        button.className = "rating";
        button.textContent = i.rating;
        label = { button, box: new T.Box3() };
        labels.set(i.path, label);
      }
      label.box.union(box);
    }
    return { i, mesh, lines, active: undefined as boolean | undefined };
  });
  const center = bounds.getCenter(new T.Vector3()),
    size = bounds.getSize(new T.Vector3());
  const span = size.length() || 1;
  const step = 10 ** Math.floor(Math.log10(span / 6));
  const grid = new T.GridHelper(step * 40, 40, 0x8292a2, 0x8292a2);
  grid.rotation.x = Math.PI / 2;
  grid.position.copy(center);
  grid.position.z = bounds.min.z - span * 0.0005;
  grid.material.transparent = true;
  grid.material.opacity = 0.12;
  grid.material.depthWrite = false;
  scene.add(grid);
  const root = document.createElement("div");
  root.className = "model-view";
  root.dataset.meshes = String(objects.length);
  root.innerHTML = `<div class="model-tools">
 <button class="iso">${icon("box")} 3D</button>
 <button class="front"></button>
 ${!spaces && data.instances.some((i) => i.space) ? `<button class="spaces" aria-pressed="false"></button>` : ""}
 <button class="reset">${icon("frame")}</button>
 <button class="expand"></button></div>
 <span class="model-hint"></span>`;
  root.prepend(canvas);
  for (const { button } of labels.values()) root.append(button);
  host.replaceChildren(root);
  const expand = root.querySelector<HTMLButtonElement>(".expand")!;
  function maximize(on: boolean) {
    root.classList.toggle("expanded", on);
    expand.innerHTML = icon(on ? "shrink" : "fit");
    expand.title = on
      ? t("Verkleinen (Esc)", "Restore (Esc)")
      : t("Vergroten", "Expand");
    expand.setAttribute("aria-label", expand.title);
    expand.setAttribute("aria-expanded", String(on));
  }
  expand.onclick = () => maximize(!root.classList.contains("expanded"));
  function escape(event: KeyboardEvent) {
    if (event.key === "Escape" && root.classList.contains("expanded")) {
      maximize(false);
      expand.focus({ preventScroll: true });
    }
  }
  root.addEventListener("keydown", escape);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  function draw() {
    renderer.render(scene, camera);
    for (const { button, box } of labels.values()) {
      const v = box.getCenter(new T.Vector3());
      v.z = box.max.z;
      v.project(camera);
      button.style.left = (v.x + 1) * 50 + "%";
      button.style.top = (1 - v.y) * 50 + "%";
    }
  }
  function resize() {
    const w = Math.max(1, root.clientWidth),
      h = Math.max(1, root.clientHeight);
    renderer.setSize(w, h, false);
    // Fit the projected box, keeping room for controls on small screens.
    const axes = camera.matrixWorldInverse.elements;
    const extent = (i: number) =>
      Math.abs(axes[i]) * size.x +
      Math.abs(axes[i + 4]) * size.y +
      Math.abs(axes[i + 8]) * size.z;
    const scale =
      0.59 *
      Math.max(
        extent(0) / w,
        extent(1) / Math.max(h * 0.55, h - 128),
        span / Math.max(w, h) / 10,
      );
    camera.left = -w * scale;
    camera.right = w * scale;
    camera.top = h * scale;
    camera.bottom = -h * scale;
    camera.near = span * 0.001;
    camera.far = span * 20;
    camera.updateProjectionMatrix();
    draw();
  }
  function fit(direction: T.Vector3) {
    controls.target.copy(center);
    camera.position
      .copy(center)
      .addScaledVector(direction.normalize(), span * 3);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.update();
    resize();
  }
  const iso = () => fit(new T.Vector3(0.52, -1, 0.44));
  root.querySelector<HTMLButtonElement>(".iso")!.onclick = iso;
  root.querySelector<HTMLButtonElement>(".front")!.onclick = () =>
    fit(new T.Vector3(0, -1, 0));
  root.querySelector<HTMLButtonElement>(".reset")!.onclick = () =>
    fit(camera.position.clone().sub(controls.target));
  let linked = new Set<string>();
  let selected = "",
    level = "";
  if (Object.keys(data.levels).length > 1 && objects.every((o) => o.i.storey)) {
    const selectLevel = document.createElement("select");
    selectLevel.className = "level";
    selectLevel.add(new Option("", ""));
    for (const [path, name] of Object.entries(data.levels))
      selectLevel.add(new Option(name, path));
    selectLevel.onchange = () => {
      level = selectLevel.value;
      highlight(selected);
    };
    root.querySelector(".model-tools")!.prepend(selectLevel);
  }
  const accent = new T.Color(0xffac45);
  function highlight(path: string, elements = linked) {
    linked = elements;
    let highlighted = 0;
    let changed = false;
    selected = path;
    for (const object of objects) {
      const { mesh, lines, i } = object;
      const visible = (spaces || !i.space) && (!level || level === i.storey);
      const on = path === i.path || path === i.mesh || linked.has(i.path);
      if (on && visible) highlighted++;
      if (mesh.visible === visible && on === object.active) continue;
      changed = true;
      mesh.visible = visible;
      object.active = on;
      mesh.material.color.fromArray(i.color);
      if (i.srgb) mesh.material.color.convertSRGBToLinear();
      if (on) mesh.material.color.lerp(accent, 0.72);
      if (lines) lines.material.color.set(on ? 0xe78319 : 0x29394d);
      if (lines) lines.material.opacity = on ? 1 : i.space ? 0.25 : 0.52;
    }
    root.dataset.highlighted = String(highlighted);
    for (const [key, { button }] of labels) {
      button.hidden =
        !!level && !objects.some((o) => o.mesh.visible && o.i.path === key);
      button.setAttribute(
        "aria-pressed",
        String(key === path || linked.has(key)),
      );
    }
    if (changed) draw();
  }
  const toggle = root.querySelector<HTMLButtonElement>(".spaces");
  if (toggle)
    toggle.onclick = () => {
      spaces = !spaces;
      toggle.setAttribute("aria-pressed", String(spaces));
      highlight(selected);
    };
  function localize() {
    canvas.setAttribute(
      "aria-label",
      t(
        "Sleep met links om te draaien en met de middelste muisknop om te verschuiven. Scroll om te zoomen en klik om te selecteren.",
        "Drag with the left button to orbit or the middle button to pan. Scroll to zoom and click to select.",
      ),
    );

    root.querySelector<HTMLButtonElement>(".iso")!.title = t(
      "Schuin aanzicht",
      "Axonometric",
    );
    root.querySelector(".front")!.textContent = t("Voor", "Front");
    root.querySelector<HTMLButtonElement>(".reset")!.title = t(
      "Alles in beeld",
      "Fit view",
    );
    root.querySelector(".model-hint")!.textContent =
      `${data.skipped ? data.skipped + t(" overgeslagen · ", " skipped · ") : ""}${t("Links slepen om te draaien · Wiel ingedrukt om te pannen · Scroll om te zoomen", "Left drag to orbit · Middle drag to pan · Scroll to zoom")}`;
    maximize(root.classList.contains("expanded"));
    if (toggle) toggle.textContent = t("Ruimtes", "Spaces");
    const levelPicker = root.querySelector<HTMLSelectElement>(".level");
    if (levelPicker) {
      levelPicker.setAttribute("aria-label", t("Verdieping", "Storey"));
      levelPicker.options[0].text = t("Alle niveaus", "All levels");
    }
    for (const i of data.instances) {
      const button = labels.get(i.path)?.button;
      if (button && i.rating) {
        button.title =
          i.title +
          " · " +
          (i.inherited
            ? t("Van type", "From type")
            : t("Eigen waarde", "Own value"));
      }
    }
  }
  localize();
  let down: PointerEvent | undefined;
  canvas.onpointerdown = (e) => {
    if (e.button === 1) e.preventDefault(); // Avoid browser autoscroll while panning.
    down = e.button === 0 ? e : undefined;
  };
  canvas.onpointercancel = () => {
    down = undefined;
  };
  canvas.onpointerup = (e) => {
    if (
      !down ||
      down.pointerId !== e.pointerId ||
      e.button !== 0 ||
      Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 4
    )
      return;
    down = undefined;
    const ray = new T.Raycaster();
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      camera,
    );
    const hit = ray.intersectObjects(
      objects.map((o) => o.mesh).filter((m) => m.visible),
      false,
    )[0];
    if (hit) select(hit.object.userData.path);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  controls.addEventListener("change", draw);
  resize();
  iso();
  return {
    highlight,
    localize,
    dispose() {
      root.removeEventListener("keydown", escape);
      observer.disconnect();
      controls.dispose();
      for (const { mesh, lines } of objects) {
        mesh.material.dispose();
        lines?.material.dispose();
      }
      for (const { body, edges } of shapes.values()) {
        body.dispose();
        edges?.dispose();
      }
      grid.dispose();
      renderer.dispose();
      root.remove();
    },
  };
}
