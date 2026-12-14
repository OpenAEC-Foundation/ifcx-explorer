import * as THREE from "three";

type ModelMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
// WebGL2 reserves index 0xffff for primitive restart.
const uint16VertexLimit = 65_535;

export type ModelPart = {
  mesh: ModelMesh;
  sourceColor?: THREE.Color;
  batch?: OpaqueBatch;
  vertexStart: number;
  indexStart: number;
};

// Keep opaque parts in indexed batches. The per-part meshes remain available
// for picking and framing. Transparent parts still sort individually.
export class OpaqueBatch {
  readonly mesh: ModelMesh;
  private readonly colors: THREE.BufferAttribute;
  private readonly indices: THREE.BufferAttribute;
  private readonly originalIndices: Uint16Array | Uint32Array;
  private visibilityChanged = true;

  constructor(
    private readonly parts: ModelPart[],
    vertexCount: number,
    material: THREE.MeshStandardMaterial,
  ) {
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(positions.length);
    const colors = new Float32Array(positions.length);
    const bounds = new THREE.Box3();
    const indexCount = parts.reduce(
      (sum, { mesh }) => sum + mesh.geometry.index!.count,
      0,
    );
    const IndexArray =
      vertexCount <= uint16VertexLimit ? Uint16Array : Uint32Array;
    this.originalIndices = new IndexArray(indexCount);
    this.colors = new THREE.BufferAttribute(colors, 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.indices = new THREE.BufferAttribute(
      new IndexArray(indexCount),
      1,
    ).setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute("color", this.colors);
    geometry.setIndex(this.indices);
    this.mesh = new THREE.Mesh(geometry, material);

    let vertexStart = 0;
    let indexStart = 0;
    for (const part of parts) {
      const { geometry: source, material: sourceMaterial } = part.mesh;
      const position = source.attributes.position;
      const normal = source.attributes.normal;
      const index = source.index!;
      part.batch = this;
      part.vertexStart = vertexStart;
      part.indexStart = indexStart;
      positions.set(position.array, vertexStart * 3);
      normals.set(normal.array, vertexStart * 3);
      // The picking mesh uses the same positions and only needs its own local indices.
      source.setAttribute(
        "position",
        new THREE.BufferAttribute(
          positions.subarray(
            vertexStart * 3,
            (vertexStart + position.count) * 3,
          ),
          3,
        ),
      );
      source.deleteAttribute("normal");
      for (let i = 0; i < index.count; i++)
        this.originalIndices[indexStart + i] = index.array[i] + vertexStart;
      this.writeColor(part, sourceMaterial.color);
      bounds.union(source.boundingBox!);
      vertexStart += position.count;
      indexStart += index.count;
    }
    this.colors.clearUpdateRanges();
    geometry.boundingBox = bounds;
    geometry.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
  }

  setVisible(part: ModelPart, visible: boolean) {
    if (part.mesh.visible === visible) return;
    part.mesh.visible = visible;
    this.visibilityChanged = true;
  }

  writeColor(part: ModelPart, color: THREE.Color) {
    const start = part.vertexStart * 3;
    const count = part.mesh.geometry.attributes.position.count * 3;
    const data = this.colors.array;
    for (let i = start; i < start + count; i += 3) {
      data[i] = color.r;
      data[i + 1] = color.g;
      data[i + 2] = color.b;
    }
    this.colors.addUpdateRange(start, count);
    this.colors.needsUpdate = true;
  }

  updateVisibility() {
    if (!this.visibilityChanged) return;
    this.visibilityChanged = false;
    const indices = this.indices.array as Uint16Array | Uint32Array;
    let count = 0;
    for (const { mesh, indexStart } of this.parts) {
      if (!mesh.visible) continue;
      const end = indexStart + mesh.geometry.index!.count;
      indices.set(this.originalIndices.subarray(indexStart, end), count);
      count += end - indexStart;
    }
    if (count) {
      this.indices.clearUpdateRanges();
      this.indices.addUpdateRange(0, count);
      this.indices.needsUpdate = true;
    }
    this.mesh.visible = count > 0;
    this.mesh.geometry.setDrawRange(0, count);
  }
}

export function batchOpaqueParts(
  parts: Iterable<ModelPart>,
  material: THREE.MeshStandardMaterial,
) {
  const batches: OpaqueBatch[] = [];
  let chunk: ModelPart[] = [];
  let vertices = 0;
  for (const part of parts) {
    if (part.mesh.material.transparent) continue;
    const count = part.mesh.geometry.attributes.position.count;
    if (chunk.length && vertices + count > uint16VertexLimit) {
      batches.push(new OpaqueBatch(chunk, vertices, material));
      chunk = [];
      vertices = 0;
    }
    chunk.push(part);
    vertices += count;
  }
  if (chunk.length) batches.push(new OpaqueBatch(chunk, vertices, material));
  return batches;
}
