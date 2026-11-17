import { tr } from "./i18n";
import * as THREE from "three";
import {
  roomContext,
  selectionPaths,
  roomHighlightPaths,
  activeDisplayRegion,
} from "./room-links";
import { regionGeometry, regionBounds } from "./room-region";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { physicalObjects, triangles, type Project } from "./project";
import { elementCategory } from "./model-elements";
type SceneColors = {
  background: string;
  grid: string;
  axis: string;
  accent: string;
  object: string;
};

export function createModelGrid(
  bounds: THREE.Box3,
  gridColor: THREE.ColorRepresentation,
  axisColor: THREE.ColorRepresentation,
) {
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.y, 10);
  const step = Math.max(2, 2 ** Math.ceil(Math.log2(span / 90)));
  const margin = Math.max(2 * step, span * 0.06);
  const halfSteps = Math.ceil((span / 2 + margin) / step);
  const x = Math.round(center.x / step) * step;
  const y = Math.round(center.y / step) * step;
  const grid = new THREE.GridHelper(
    2 * halfSteps * step,
    2 * halfSteps,
    x === 0 && y === 0 ? axisColor : gridColor,
    gridColor,
  );
  grid.rotation.x = Math.PI / 2;
  grid.position.set(x, y, -0.06);
  return grid;
}

export class Scene {
  renderer: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(38, 1, 0.001, 10000);
  scene = new THREE.Scene();
  controls: OrbitControls;
  meshes = new Map<string, THREE.Mesh>();
  isolated = false;
  private selected = "";
  private allowed?: Set<string>;
  private project?: Project;
  private cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 100);
  private grid?: THREE.GridHelper;
  private modelBounds = new THREE.Box3();
  private roomMarkers = new Map<
    string,
    THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  >();
  private colors: SceneColors = {
    background: "#FFFFFF",
    grid: "#EAEAEA",
    axis: "#7F7F84",
    accent: "#D97706",
    object: "#5F5F65",
  };
  constructor(
    private host: HTMLElement,
    private choose: (path: string) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      logarithmicDepthBuffer: true,
    });
    this.renderer.localClippingEnabled = true;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    host.append(this.renderer.domElement);
    this.camera.up.set(0, 0, 1);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x79736a, 3));
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.position.set(2, -4, 8);
    this.scene.add(sun);
    this.renderer.domElement.setAttribute(
      "aria-label",
      "3D-gebouwmodel. Selecteer ook via de projectboom.",
    );
    this.renderer.domElement.tabIndex = 0;
    let down = [0, 0];
    this.renderer.domElement.addEventListener("pointerdown", (e) => {
      down = [e.clientX, e.clientY];
      if (e.button === 0)
        this.renderer.domElement.focus({ preventScroll: true });
    });
    this.renderer.domElement.addEventListener("pointerup", (e) => {
      if (
        e.button !== 0 ||
        Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5
      )
        return;
      const rect = this.renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          (-(e.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        this.camera,
      );
      const hit = ray
        .intersectObjects([...this.meshes.values()].filter((m) => m.visible))
        .find((hit) => this.cut.distanceToPoint(hit.point) >= 0);
      this.choose(hit?.object.userData.path ?? "");
    });
    new ResizeObserver(() => this.resize()).observe(host);
    this.renderer.setAnimationLoop(() => {
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    });
    this.theme(this.colors);
  }
  resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
  load(p: Project, allowEmpty = false): string[] {
    const next = new Map<string, THREE.Mesh>();
    const errors = [];
    for (const n of physicalObjects(p)) {
      if (!n.attributes["usd::usdgeom::mesh"]) continue;
      try {
        const data = triangles(n),
          g = new THREE.BufferGeometry();
        g.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(data.points, 3),
        );
        g.setIndex(data.indices);
        g.computeVertexNormals();
        const m = new THREE.Mesh(
          g,
          new THREE.MeshStandardMaterial({
            color: 0x85858d,
            metalness: 0.1,
            roughness: 0.8,
            side: THREE.DoubleSide,
            clippingPlanes: [this.cut],
          }),
        );
        m.userData.path = n.path;
        const appearance = n.attributes["openaec::appearance"];
        m.userData.color = appearance?.color
          ? new THREE.Color().setRGB(
              ...(appearance.color as [number, number, number]),
            )
          : undefined;
        const material = m.material as THREE.MeshStandardMaterial;
        material.opacity = appearance?.opacity ?? 1;
        material.transparent = material.opacity < 1;
        material.depthWrite = !material.transparent;
        next.set(n.path, m);
      } catch (e) {
        errors.push(String(e));
      }
    }
    if (!next.size && !allowEmpty)
      throw new Error(
        tr("Geen ondersteunde geometrie; vorige scène blijft behouden."),
      );
    for (const m of this.meshes.values()) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    for (const marker of this.roomMarkers.values()) {
      this.scene.remove(marker);
      marker.geometry.dispose();
      marker.material.dispose();
    }
    this.roomMarkers.clear();
    this.meshes = next;
    this.modelBounds.makeEmpty();
    for (const m of next.values()) {
      this.scene.add(m);
      this.modelBounds.expandByObject(m);
    }
    this.updateGrid();
    this.project = p;
    this.allowed = undefined;
    this.cut.constant = 100;
    this.isolated = false;
    this.frame();
    return errors;
  }
  select(path: string) {
    this.selected = path;
    const keys = selectionPaths(this.project, path);
    const highlights = roomHighlightPaths(this.project, path);
    for (const [key, m] of this.meshes) {
      const selected = highlights.has(key);
      (m.material as THREE.MeshStandardMaterial).color.set(
        selected
          ? this.colors.accent
          : (m.userData.color ?? this.colors.object),
      );
      m.visible =
        (!this.allowed || this.allowed.has(key)) &&
        (!this.isolated || keys.has(key));
    }
    this.renderer.domElement.dataset.selectedPath = path;
    this.renderer.domElement.dataset.highlightedCount = String(
      [...this.meshes].filter(([key, m]) => highlights.has(key) && m.visible)
        .length,
    );
    this.renderer.domElement.dataset.associatedVisibleCount = String(
      [...this.meshes].filter(([key, m]) => keys.has(key) && m.visible).length,
    );
    for (const marker of this.roomMarkers.values()) marker.visible = false;
    const region = this.project
      ? activeDisplayRegion(this.project, path)
      : undefined;
    if (region) {
      let marker = this.roomMarkers.get(path);
      if (!marker) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(regionGeometry(region), 3),
        );
        marker = new THREE.Mesh(
          geometry,
          new THREE.MeshBasicMaterial({
            color: this.colors.accent,
            transparent: true,
            opacity: 0.5,
            depthWrite: false,
            side: THREE.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
            clippingPlanes: [this.cut],
          }),
        );
        marker.renderOrder = 2;
        this.roomMarkers.set(path, marker);
        this.scene.add(marker);
      }
      marker.material.color.set(this.colors.accent);
      marker.visible =
        region.origin[2] <= this.cut.constant &&
        [...this.meshes].some(([id, m]) => highlights.has(id) && m.visible);
    }
    this.renderer.domElement.dataset.roomRegionCells = String(
      region && this.roomMarkers.get(path)?.visible ? region.cellCount : 0,
    );
  }
  frame(path?: string) {
    const box = new THREE.Box3();
    const keys = path ? selectionPaths(this.project, path) : undefined;
    const context =
      path && this.project ? roomContext(this.project, path) : undefined;
    if (context) {
      const region =
        this.project && path
          ? activeDisplayRegion(this.project, path)
          : undefined;
      const bounds = region
        ? regionBounds(region, context.anchor)
        : context.focusBounds;
      box.min.fromArray(bounds[0]);
      box.max.fromArray(bounds[1]);
    }
    for (const [key, m] of this.meshes) {
      if (!context && (keys ? keys.has(key) : m.visible)) box.expandByObject(m);
    }
    if (box.isEmpty()) return;
    const target = box.getCenter(new THREE.Vector3());
    const foundationBeam =
      path &&
      elementCategory(this.project?.nodes[path]) ===
        "Fundering" &&
      this.project?.nodes[path]?.attributes["bsi::ifc::class"]?.code ===
        "IfcBeam";
    const direction = new THREE.Vector3(
      context ? 0.5 : 0.8,
      context ? -0.7 : -1.3,
      context ? 2.4 : foundationBeam ? 1.7 : 0.8,
    ).normalize();
    const right = new THREE.Vector3()
      .crossVectors(new THREE.Vector3(0, 0, 1), direction)
      .normalize();
    const up = new THREE.Vector3().crossVectors(direction, right).normalize();
    const size = box.getSize(new THREE.Vector3());
    const extent = (v: THREE.Vector3) =>
      Math.abs(v.x) * size.x + Math.abs(v.y) * size.y + Math.abs(v.z) * size.z;
    const tangent = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const distance =
      Math.max(
        extent(up) / (2 * tangent),
        extent(right) / (2 * tangent * Math.max(this.camera.aspect, 0.3)),
      ) *
        (foundationBeam ? 1.4 : 1.12) +
      extent(direction) / 2;
    this.controls.target.copy(target);
    this.camera.position
      .copy(target)
      .add(direction.multiplyScalar(Math.max(distance, 0.5)));
    this.controls.update();
  }
  filter(paths: Set<string>, cut?: number) {
    this.allowed = paths;
    this.cut.constant = cut ?? 100;
    this.select(this.selected);
  }
  theme(colors: SceneColors) {
    this.colors = colors;
    this.scene.background = new THREE.Color(colors.background);
    this.updateGrid();
    this.select(this.selected);
  }
  private updateGrid() {
    if (this.grid) {
      this.scene.remove(this.grid);
      this.grid.geometry.dispose();
      this.grid.material.dispose();
    }
    this.grid = createModelGrid(
      this.modelBounds,
      this.colors.grid,
      this.colors.axis,
    );
    this.scene.add(this.grid);
  }
}
