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
import { physicalObjects, type Project } from "./project";
import { elementShape } from "./placement";
import { elementCategory } from "./model-elements";
import {
  batchOpaqueParts,
  type ModelPart,
  type OpaqueBatch,
} from "./model-rendering";
import { ViewCube } from "./view-cube";
type SceneColors = {
  background: string;
  grid: string;
  axis: string;
  accent: string;
  object: string;
};

const homeDirection = new THREE.Vector3(0.8, -1.3, 0.8).normalize();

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
  private readonly viewCube: ViewCube;
  private parts = new Map<string, ModelPart>();
  private batches: OpaqueBatch[] = [];
  private renderHandle?: number;
  isolated = false;
  private selected = "";
  private allowed?: Set<string>;
  private project?: Project;
  private cut = new THREE.Plane(new THREE.Vector3(0, 0, -1), 100);
  private readonly surface = {
    metalness: 0.1,
    roughness: 0.8,
    side: THREE.DoubleSide,
    clippingPlanes: [this.cut],
  };
  private readonly opaqueMaterial = new THREE.MeshStandardMaterial({
    ...this.surface,
    vertexColors: true,
  });
  private grid?: THREE.GridHelper;
  private modelBounds = new THREE.Box3();
  private readonly homeBounds = new THREE.Box3();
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
    this.controls.addEventListener("change", this.requestRender);
    this.viewCube = new ViewCube(
      host,
      (direction) => this.lookFrom(direction),
      (dx, dy) => this.orbit(dx, dy),
      () => this.frameBounds(this.homeBounds, homeDirection),
    );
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
      this.camera.updateMatrixWorld();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          (-(e.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        this.camera,
      );
      const visible: THREE.Mesh[] = [];
      for (const { mesh } of this.parts.values())
        if (mesh.visible) visible.push(mesh);
      const hit = ray
        .intersectObjects(visible, false)
        .find((hit) => this.cut.distanceToPoint(hit.point) >= 0);
      this.choose(hit?.object.userData.path ?? "");
    });
    new ResizeObserver(() => this.resize()).observe(host);
    this.renderer.domElement.addEventListener(
      "webglcontextrestored",
      this.requestRender,
    );
    this.theme(this.colors);
  }
  private requestRender = () => {
    if (this.renderHandle !== undefined) return;
    this.renderHandle = requestAnimationFrame(() => {
      this.renderHandle = undefined;
      if (!this.host.clientWidth || !this.host.clientHeight) return;
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.viewCube.sync(this.camera);
    });
  };
  refreshLanguage() {
    this.viewCube.refreshLanguage();
  }
  private lookFrom(direction: THREE.Vector3) {
    const distance = this.camera.position.distanceTo(this.controls.target);
    if (!distance) return;
    const offset = direction.clone();
    // At the poles, approach from the side that keeps world +Y up.
    if (offset.x === 0 && offset.y === 0) offset.y = -offset.z * 1e-6;
    this.moveCamera(offset.setLength(distance));
  }
  private orbit(dx: number, dy: number) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const distance = offset.length();
    const azimuth = Math.atan2(offset.y, offset.x) - dx * 0.012;
    const elevation = THREE.MathUtils.clamp(
      Math.atan2(offset.z, Math.hypot(offset.x, offset.y)) + dy * 0.012,
      -Math.PI / 2 + 1e-6,
      Math.PI / 2 - 1e-6,
    );
    const horizontal = distance * Math.cos(elevation);
    this.moveCamera(
      offset.set(
        horizontal * Math.cos(azimuth),
        horizontal * Math.sin(azimuth),
        distance * Math.sin(elevation),
      ),
    );
  }
  private moveCamera(offset: THREE.Vector3, target?: THREE.Vector3) {
    // Flush motion from the previous OrbitControls drag before applying a preset.
    this.controls.enableDamping = false;
    this.controls.update();
    if (target) this.controls.target.copy(target);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.controls.enableDamping = true;
    this.requestRender();
  }
  resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.requestRender();
  }
  load(p: Project, allowEmpty = false): string[] {
    const next = new Map<string, ModelPart>();
    const errors = [];
    for (const n of physicalObjects(p)) {
      try {
        const shape = elementShape(p, n.path);
        if (!shape) continue;
        const { points, indices } = shape,
          g = new THREE.BufferGeometry();
        const positions = new Float32Array(points.length * 3);
        for (let i = 0; i < points.length; i++) {
          const point = points[i];
          positions[i * 3] = point[0];
          positions[i * 3 + 1] = point[1];
          positions[i * 3 + 2] = point[2];
        }
        g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        g.setIndex(indices);
        g.computeBoundingBox();
        g.boundingSphere = g.boundingBox!.getBoundingSphere(new THREE.Sphere());
        g.computeVertexNormals();
        const appearance = n.attributes["openaec::appearance"];
        const sourceColor = appearance?.color
          ? new THREE.Color().setRGB(
              ...(appearance.color as [number, number, number]),
            )
          : undefined;
        const opacity = appearance?.opacity ?? 1;
        const material = new THREE.MeshStandardMaterial({
          ...this.surface,
          color: sourceColor ?? this.colors.object,
          opacity,
          transparent: opacity < 1,
          depthWrite: opacity >= 1,
        });
        const mesh = new THREE.Mesh(g, material);
        mesh.userData.path = n.path;
        next.set(n.path, { mesh, sourceColor, vertexStart: 0, indexStart: 0 });
      } catch (e) {
        errors.push(String(e));
      }
    }
    if (!next.size && !allowEmpty)
      throw new Error(
        tr("Geen ondersteunde geometrie; vorige scène blijft behouden."),
      );
    const batches = batchOpaqueParts(next.values(), this.opaqueMaterial);
    for (const { mesh } of this.batches) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    for (const { mesh } of this.parts.values()) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const marker of this.roomMarkers.values()) {
      this.scene.remove(marker);
      marker.geometry.dispose();
      marker.material.dispose();
    }
    this.roomMarkers.clear();
    this.parts = next;
    this.batches = batches;
    this.modelBounds.makeEmpty();
    for (const { mesh, batch } of next.values()) {
      if (!batch) this.scene.add(mesh);
      this.modelBounds.union(mesh.geometry.boundingBox!);
    }
    for (const batch of batches) {
      batch.updateVisibility();
      this.scene.add(batch.mesh);
    }
    this.updateGrid();
    this.project = p;
    this.allowed = undefined;
    this.cut.constant = 100;
    this.isolated = false;
    this.selected = "";
    this.viewCube.element.hidden = !next.size;
    this.frame();
    this.requestRender();
    return errors;
  }
  select(path: string) {
    this.selected = path;
    const keys = selectionPaths(this.project, path);
    const highlights = roomHighlightPaths(this.project, path, keys);
    const accent = new THREE.Color(this.colors.accent);
    const object = new THREE.Color(this.colors.object);
    let highlighted = 0;
    let associated = 0;
    for (const [key, part] of this.parts) {
      const { mesh, sourceColor, batch } = part;
      const selected = highlights.has(key);
      const color = selected ? accent : (sourceColor ?? object);
      if (!mesh.material.color.equals(color)) {
        mesh.material.color.copy(color);
        batch?.writeColor(part, color);
      }
      const visible =
        (!this.allowed || this.allowed.has(key)) &&
        (!this.isolated || keys.has(key));
      if (batch) batch.setVisible(part, visible);
      else mesh.visible = visible;
      if (visible && selected) highlighted++;
      if (visible && keys.has(key)) associated++;
    }
    for (const batch of this.batches) batch.updateVisibility();
    this.renderer.domElement.dataset.selectedPath = path;
    this.renderer.domElement.dataset.highlightedCount = String(highlighted);
    this.renderer.domElement.dataset.associatedVisibleCount =
      String(associated);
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
      marker.visible = region.origin[2] <= this.cut.constant && highlighted > 0;
    }
    this.renderer.domElement.dataset.roomRegionCells = String(
      region && this.roomMarkers.get(path)?.visible ? region.cellCount : 0,
    );
    this.requestRender();
  }
  fitAll() {
    const direction = this.camera
      .getWorldDirection(new THREE.Vector3())
      .negate();
    this.frameBounds(this.visibleBounds(this.cut.constant), direction);
  }
  setHomeView() {
    this.homeBounds.copy(this.visibleBounds());
    this.frameBounds(this.homeBounds, homeDirection);
  }
  private visibleBounds(clipHeight = Infinity) {
    const box = new THREE.Box3();
    for (const { mesh } of this.parts.values()) {
      const bounds = mesh.geometry.boundingBox!;
      if (mesh.visible && bounds.min.z <= clipHeight) box.union(bounds);
    }
    box.max.z = Math.min(box.max.z, clipHeight);
    return box;
  }
  frame(path?: string) {
    if (!path) {
      this.frameBounds(this.visibleBounds(), homeDirection);
      return;
    }
    const box = new THREE.Box3();
    const context = this.project && roomContext(this.project, path);
    if (context) {
      const region = this.project && activeDisplayRegion(this.project, path);
      const bounds = region
        ? regionBounds(region, context.anchor)
        : context.focusBounds;
      box.min.fromArray(bounds[0]);
      box.max.fromArray(bounds[1]);
    } else {
      for (const key of selectionPaths(this.project, path)) {
        const bounds = this.parts.get(key)?.mesh.geometry.boundingBox;
        if (bounds) box.union(bounds);
      }
    }
    const foundationBeam =
      elementCategory(this.project?.nodes[path]) === "Fundering" &&
      this.project?.nodes[path]?.attributes["bsi::ifc::class"]?.code ===
        "IfcBeam";
    const direction = new THREE.Vector3(
      context ? 0.5 : 0.8,
      context ? -0.7 : -1.3,
      context ? 2.4 : foundationBeam ? 1.7 : 0.8,
    ).normalize();
    this.frameBounds(box, direction, foundationBeam ? 1.4 : 1.12);
  }
  private frameBounds(
    box: THREE.Box3,
    direction: THREE.Vector3,
    padding = 1.12,
  ) {
    if (box.isEmpty()) return;
    const target = box.getCenter(new THREE.Vector3());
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
        extent(right) / (2 * tangent * this.camera.aspect),
      ) *
        padding +
      extent(direction) / 2;
    this.moveCamera(
      direction.clone().multiplyScalar(Math.max(distance, 0.5)),
      target,
    );
  }
  filter(paths: Set<string>, cut?: number, selected = this.selected) {
    this.allowed = paths;
    this.cut.constant = cut ?? 100;
    this.select(selected);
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
