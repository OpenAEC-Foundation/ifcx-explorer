import { Matrix4, Vector3, type Camera } from "three";
import { getLanguage, tr } from "./i18n";

// OpenAEC face conventions. The browser cube uses CSS transforms so it can
// follow the model camera without its own renderer or WebGL context.
const faces = [
  {
    nl: "Voor",
    en: "Front",
    normal: new Vector3(0, -1, 0),
    right: new Vector3(1, 0, 0),
    up: new Vector3(0, 0, 1),
  },
  {
    nl: "Achter",
    en: "Back",
    normal: new Vector3(0, 1, 0),
    right: new Vector3(-1, 0, 0),
    up: new Vector3(0, 0, 1),
  },
  {
    nl: "Rechts",
    en: "Right",
    normal: new Vector3(1, 0, 0),
    right: new Vector3(0, 1, 0),
    up: new Vector3(0, 0, 1),
  },
  {
    nl: "Links",
    en: "Left",
    normal: new Vector3(-1, 0, 0),
    right: new Vector3(0, -1, 0),
    up: new Vector3(0, 0, 1),
  },
  {
    nl: "Boven",
    en: "Top",
    normal: new Vector3(0, 0, 1),
    right: new Vector3(1, 0, 0),
    up: new Vector3(0, 1, 0),
  },
  {
    nl: "Onder",
    en: "Bottom",
    normal: new Vector3(0, 0, -1),
    right: new Vector3(1, 0, 0),
    up: new Vector3(0, -1, 0),
  },
] as const;

const cssToWorld = new Matrix4().makeBasis(
  new Vector3(1, 0, 0),
  new Vector3(0, 0, -1),
  new Vector3(0, -1, 0),
);
const worldToCss = cssToWorld.clone().transpose();
const cameraToCss = new Matrix4().makeScale(1, -1, 1);
const dragThreshold = 3;
const faceDepth = 28;
const faceHalfSize = 21;
const edgeHalfLength = 18;

type Face = (typeof faces)[number];
type Facet = "face" | "edge" | "corner";

function placeFacet(
  button: HTMLButtonElement,
  normal: Vector3,
  right: Vector3,
  vertices: Vector3[],
  kind: Facet,
) {
  const down = new Vector3().crossVectors(right, normal);
  const points = vertices.map((vertex) => [
    vertex.dot(right),
    vertex.dot(down),
  ]);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const center = normal
    .clone()
    .multiplyScalar(normal.dot(vertices[0]))
    .addScaledVector(right, left + width / 2)
    .addScaledVector(down, top + height / 2);
  const transform = new Matrix4()
    .makeBasis(
      right.clone().applyMatrix4(worldToCss),
      down.applyMatrix4(worldToCss),
      normal.clone().applyMatrix4(worldToCss),
    )
    .setPosition(center.applyMatrix4(worldToCss));

  button.style.width = `${width}px`;
  button.style.height = `${height}px`;
  button.style.transform = `matrix3d(${transform.elements.join(",")})`;
  if (kind !== "edge") {
    const polygon = points.map(
      ([x, y]) =>
        `${((x - left) / width) * 100}% ${((y - top) / height) * 100}%`,
    );
    button.style.setProperty(
      "--view-cube-shape",
      `polygon(${polygon.join(", ")})`,
    );
  }
}

export class ViewCube {
  readonly element = document.createElement("div");
  private readonly cube = document.createElement("div");
  private readonly model = document.createElement("div");
  private readonly home = document.createElement("button");
  private readonly matrix = new Matrix4();
  private readonly facing = new Vector3();
  private readonly controls: {
    button: HTMLButtonElement;
    direction: Vector3;
    labels: Face[];
    center: boolean;
  }[] = [];

  constructor(
    host: HTMLElement,
    lookFrom: (direction: Vector3) => void,
    orbit: (dx: number, dy: number) => void,
    frame: () => void,
  ) {
    this.element.className = "view-cube";
    this.element.hidden = true;
    this.cube.className = "view-cube-control";
    this.cube.tabIndex = 0;
    this.cube.setAttribute("role", "group");
    this.model.className = "view-cube-model";
    this.home.type = "button";
    this.home.className = "view-cube-home";
    this.home.textContent = "⌂";
    this.home.addEventListener("click", frame);
    this.cube.append(this.model);
    this.element.append(this.home, this.cube);
    host.append(this.element);

    const addFacet = (
      kind: Facet,
      labels: Face[],
      right: Vector3,
      vertices: Vector3[],
    ) => {
      const direction = new Vector3();
      for (const face of labels) direction.add(face.normal);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "view-cube-facet";
      button.dataset.facet = kind;
      if (kind === "face") button.dataset.face = labels[0].en.toLowerCase();
      button.tabIndex = -1;
      placeFacet(button, direction.clone().normalize(), right, vertices, kind);
      button.addEventListener("click", () => lookFrom(direction));
      this.controls.push({
        button,
        direction,
        labels,
        center: kind === "face",
      });
      this.model.append(button);
    };

    // The six octagons, twelve edge rectangles and eight corner hexagons
    // share vertices, so each view direction has one continuous hit area.
    const outer = faceDepth;
    const inner = faceHalfSize;
    const end = edgeHalfLength;
    const faceOutline = [
      [-end, inner],
      [end, inner],
      [inner, end],
      [inner, -end],
      [end, -inner],
      [-end, -inner],
      [-inner, -end],
      [-inner, end],
    ];
    const cornerOutline = [
      [outer, inner, end],
      [outer, end, inner],
      [inner, end, outer],
      [end, inner, outer],
      [end, outer, inner],
      [inner, outer, end],
    ];
    for (const [index, face] of faces.entries()) {
      const first = face.normal;
      addFacet(
        "face",
        [face],
        face.right,
        faceOutline.map(([x, y]) =>
          first
            .clone()
            .multiplyScalar(outer)
            .addScaledVector(face.right, x)
            .addScaledVector(face.up, y),
        ),
      );
      for (const [otherIndex, adjacent] of faces.entries()) {
        const second = adjacent.normal;
        if (otherIndex <= index || first.dot(second) !== 0) continue;
        const right = first.clone().sub(second).normalize();
        const axis = new Vector3().crossVectors(first, second);
        const firstSide = first
          .clone()
          .multiplyScalar(outer)
          .addScaledVector(second, inner);
        const secondSide = first
          .clone()
          .multiplyScalar(inner)
          .addScaledVector(second, outer);
        addFacet("edge", [face, adjacent], right, [
          firstSide.clone().addScaledVector(axis, end),
          secondSide.clone().addScaledVector(axis, end),
          secondSide.clone().addScaledVector(axis, -end),
          firstSide.clone().addScaledVector(axis, -end),
        ]);
        for (const thirdFace of faces.slice(otherIndex + 1)) {
          const third = thirdFace.normal;
          if (first.dot(third) !== 0 || second.dot(third) !== 0) continue;
          addFacet(
            "corner",
            [face, adjacent, thirdFace],
            right,
            cornerOutline.map(([x, y, z]) =>
              first
                .clone()
                .multiplyScalar(x)
                .addScaledVector(second, y)
                .addScaledVector(third, z),
            ),
          );
        }
      }
    }

    let drag: { id: number; x: number; y: number; moved: boolean } | undefined;
    this.cube.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || drag) return;
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        moved: false,
      };
    });
    this.cube.addEventListener("pointermove", (event) => {
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < dragThreshold) return;
      if (!drag.moved) this.cube.setPointerCapture(event.pointerId);
      drag.moved = true;
      drag.x = event.clientX;
      drag.y = event.clientY;
      orbit(dx, dy);
    });
    const stopDrag = (event: PointerEvent) => {
      if (drag?.id === event.pointerId) drag = undefined;
    };
    this.cube.addEventListener("pointerup", stopDrag);
    this.cube.addEventListener("pointercancel", stopDrag);
    this.cube.addEventListener("lostpointercapture", (event) => {
      if (event.target === this.cube) stopDrag(event);
    });
    this.cube.addEventListener("pointerleave", (event) => {
      if (!drag?.moved) stopDrag(event);
    });
    this.cube.addEventListener("keydown", (event) => {
      const turn = 16;
      switch (event.key) {
        case "ArrowLeft":
          orbit(turn, 0);
          break;
        case "ArrowRight":
          orbit(-turn, 0);
          break;
        case "ArrowUp":
          orbit(0, turn);
          break;
        case "ArrowDown":
          orbit(0, -turn);
          break;
        default:
          return;
      }
      event.preventDefault();
    });
    this.refreshLanguage();
  }

  refreshLanguage() {
    this.cube.setAttribute(
      "aria-label",
      tr("Aanzichtkubus. Sleep of gebruik de pijltjestoetsen om te draaien."),
    );
    this.home.title = tr("Startaanzicht");
    this.home.setAttribute("aria-label", this.home.title);
    const language = getLanguage();
    for (const { button, labels, center } of this.controls) {
      const translated = labels.map((face) => face[language]).join(" · ");
      button.title = translated;
      button.setAttribute("aria-label", translated);
      if (center) button.textContent = translated;
    }
  }

  sync(camera: Camera) {
    if (this.element.hidden) return;
    this.matrix
      .extractRotation(camera.matrixWorldInverse)
      .multiply(cssToWorld)
      .premultiply(cameraToCss);
    this.model.style.transform = `matrix3d(${this.matrix.elements.join(",")})`;
    this.facing.setFromMatrixColumn(camera.matrixWorld, 2);
    for (const { button, direction } of this.controls) {
      const tabIndex = direction.dot(this.facing) > 0.02 ? 0 : -1;
      if (button.tabIndex !== tabIndex) button.tabIndex = tabIndex;
    }
  }
}
