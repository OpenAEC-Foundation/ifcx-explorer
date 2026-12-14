import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { batchOpaqueParts, type ModelPart } from "../src/model-rendering";

function part(x: number, transparent = false): ModelPart {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([x, 0, 0, x + 1, 0, 0, x, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2]);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const material = new THREE.MeshStandardMaterial({
    transparent,
    side: THREE.DoubleSide,
  });
  return {
    mesh: new THREE.Mesh(geometry, material),
    vertexStart: 0,
    indexStart: 0,
  };
}

test("opaque batches retain part colors, visibility, and picking coordinates", () => {
  const first = part(0);
  const second = part(2);
  const glass = part(4, true);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  const [batch, extra] = batchOpaqueParts([first, second, glass], material);
  assert.equal(extra, undefined);
  assert.equal(glass.batch, undefined);
  assert.equal(first.batch, batch);
  assert.equal(second.batch, batch);
  batch.updateVisibility();
  const geometry = batch.mesh.geometry;
  assert.deepEqual([...geometry.index!.array], [0, 1, 2, 3, 4, 5]);
  assert.equal(geometry.drawRange.count, 6);

  batch.writeColor(second, new THREE.Color(1, 0, 0));
  assert.deepEqual(
    [...geometry.attributes.color.array],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0],
  );
  batch.setVisible(first, false);
  batch.updateVisibility();
  assert.equal(geometry.drawRange.count, 3);
  assert.deepEqual([...geometry.index!.array.slice(0, 3)], [3, 4, 5]);
  const ray = new THREE.Raycaster(
    new THREE.Vector3(2.25, 0.25, 1),
    new THREE.Vector3(0, 0, -1),
  );
  assert.equal(ray.intersectObject(second.mesh).length, 1);
  assert.equal(ray.intersectObject(first.mesh).length, 0);

  batch.setVisible(second, false);
  batch.updateVisibility();
  assert.equal(batch.mesh.visible, false);
  batch.setVisible(first, true);
  batch.setVisible(second, true);
  batch.updateVisibility();
  assert.equal(batch.mesh.visible, true);
  assert.deepEqual([...geometry.index!.array], [0, 1, 2, 3, 4, 5]);
});

test("an opaque batch can draw a vertex at the WebGL primitive restart index", () => {
  const modelPart = part(0);
  const geometry = modelPart.mesh.geometry;
  const vertices = new Float32Array(65_536 * 3);
  vertices[3] = 1;
  vertices[65_535 * 3 + 1] = 1;
  geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geometry.setIndex([0, 1, 65_535]);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const [batch] = batchOpaqueParts([modelPart], modelPart.mesh.material);
  batch.updateVisibility();

  const indices = batch.mesh.geometry.index!.array;
  assert.ok(indices instanceof Uint32Array);
  assert.deepEqual([...indices], [0, 1, 65_535]);
});
