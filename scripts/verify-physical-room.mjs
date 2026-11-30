import assert from "node:assert/strict";
import * as THREE from "three";
import { createPhysicalRoom } from "../src/physical-room.js";
import { createRoomRelics } from "../src/room-relics.js";
import { createRoomAtmosphere } from "../src/room-atmosphere.js";

// The production room factory builds the real geometry. Only canvas painting is
// stubbed so this startup/merge regression can run in Node without WebGL.
const originalDocument = globalThis.document;
const gradient = { addColorStop() {} };
const context = {
  fillRect() {},
  createRadialGradient: () => gradient,
  createLinearGradient: () => gradient,
  getImageData(_x, _y, width, height) {
    return { data: new Uint8ClampedArray(width * height * 4).fill(128) };
  },
  putImageData() {},
  beginPath() {},
  moveTo() {},
  lineTo() {},
  stroke() {},
  ellipse() {},
  fill() {},
  save() {},
  restore() {},
  translate() {},
  scale() {},
  rotate() {},
  quadraticCurveTo() {},
  bezierCurveTo() {},
  closePath() {},
};
globalThis.document = {
  createElement(name) {
    assert.equal(name, "canvas");
    return { width: 0, height: 0, getContext: () => ({ ...context }) };
  },
};
const materials = Object.fromEntries(
  ["iron", "edge", "brass", "keyFace", "rubber", "paper", "wood"].map(
    (name) => [name, new THREE.MeshStandardMaterial()],
  ),
);
let room;
try {
  // Any incompatible indexed/unindexed static batch must fail here, rather than
  // silently breaking scene startup in the browser and showing only fallback UI.
  room = createPhysicalRoom(materials);
  assert.ok(room.group.isGroup);
  assert.ok(
    room.deskHeight >= 3.3 && room.deskHeight <= 3.8,
    "An ordinary writing table needs full-height legs rather than coffee-table proportions",
  );
  assert.ok(room.bulb.isGroup && room.group.children.includes(room.bulb));
  assert.ok(room.lamp.isPointLight && room.lamp.intensity > 0);
  assert.ok(room.filament.isGroup && room.filament.children.length === 2);
  for (const wire of room.filament.children)
    assert.ok(
      wire.geometry.isBufferGeometry &&
        wire.geometry.attributes.position.count > 30,
    );
  const bulbEnvelope = room.bulb.children.find(
    (object) => object.isMesh && object.geometry?.type === "LatheGeometry",
  );
  assert.ok(bulbEnvelope, "The bulb retains its actual curved glass envelope");
  const bulbPositions = bulbEnvelope.geometry.attributes.position;
  const bulbNormals = bulbEnvelope.geometry.attributes.normal;
  let outwardEnvelopeSamples = 0;
  for (let i = 0; i < bulbPositions.count; i++) {
    const x = bulbPositions.getX(i),
      z = bulbPositions.getZ(i),
      radius = Math.hypot(x, z);
    if (radius < 1e-5) continue;
    const radialNormal =
      (x * bulbNormals.getX(i) + z * bulbNormals.getZ(i)) / radius;
    assert.ok(
      radialNormal > 0,
      `Bulb glass normal must face outward at curved vertex ${i}, not toward the internal lamp`,
    );
    outwardEnvelopeSamples++;
  }
  assert.ok(
    outwardEnvelopeSamples > 30,
    "The normal check samples the curved envelope, not only its axis",
  );

  const masonry = room.group.children.filter(
    (object) =>
      object.isInstancedMesh &&
      object.name.startsWith("Eroded relief stone variant"),
  );
  assert.equal(
    masonry.length,
    5,
    "Masonry retains separately chipped stone moulds",
  );
  assert.ok(masonry.reduce((count, object) => count + object.count, 0) > 400);
  assert.equal(new Set(masonry.map((object) => object.geometry)).size, 5);
  const masonryBounds = new THREE.Box3();
  const stoneTransform = new THREE.Matrix4();
  const stoneWidths = [];
  for (const stone of masonry) {
    stone.geometry.computeBoundingBox();
    for (let instance = 0; instance < stone.count; instance++) {
      stone.getMatrixAt(instance, stoneTransform);
      const bounds = stone.geometry.boundingBox
        .clone()
        .applyMatrix4(stoneTransform);
      masonryBounds.union(bounds);
      stoneWidths.push(bounds.max.z - bounds.min.z);
    }
  }
  assert.ok(
    masonryBounds.min.z < -10 && masonryBounds.max.z > 29,
    "Larger varied stones must still cover the full wall length",
  );
  assert.ok(
    masonryBounds.min.y < 0.05 && masonryBounds.max.y > 9.8,
    "Larger courses must still cover the full wall height",
  );
  assert.ok(
    Math.max(...stoneWidths) / Math.min(...stoneWidths) > 1.6,
    "Old masonry has genuinely varied block widths instead of a stamped brick grid",
  );
  for (const stone of masonry) {
    const normals = stone.geometry.attributes.normal;
    const stoneSize = stone.geometry.boundingBox.getSize(new THREE.Vector3());
    assert.ok(
      stoneSize.y > 0.48 && stoneSize.z > 1.08,
      "Masonry uses larger old stone blocks, not small uniform bricks",
    );
    assert.ok(
      stone.geometry.attributes.position.count > 500,
      "Stone silhouette must retain rounded, eroded geometry rather than a sharp box",
    );
    assert.ok(
      Array.from(normals.array).some(
        (value) => Math.abs(value) > 0.1 && Math.abs(value) < 0.9,
      ),
      "Stone edges must retain genuinely beveled surface normals",
    );
  }
  let meshes = 0,
    vertices = 0,
    triangles = 0;
  const tabletop = new THREE.Box3();
  let tabletopVertices = 0;
  let maximumArchiveHeight = -Infinity;
  const archiveMaterials = new Set();
  const geometries = new Set();
  const allMaterials = new Set(Object.values(materials));
  const textures = new Set();
  room.group.updateMatrixWorld(true);
  room.group.traverse((object) => {
    if (!object.isMesh) return;
    meshes++;
    assert.ok(
      object.geometry?.isBufferGeometry,
      `${object.name}: every static material batch must produce real geometry`,
    );
    geometries.add(object.geometry);
    const positions = object.geometry.attributes.position;
    const normals = object.geometry.attributes.normal;
    assert.ok(positions?.count > 0, `${object.name}: nonempty positions`);
    assert.ok(
      positions.array.every(Number.isFinite),
      `${object.name}: finite positions`,
    );
    assert.ok(
      normals?.array.every(Number.isFinite),
      `${object.name}: finite normals`,
    );
    const uv = object.geometry.attributes.uv;
    assert.ok(
      uv?.array.every(Number.isFinite),
      `${object.name}: finite material UVs`,
    );
    vertices += positions.count;
    triangles += (object.geometry.index?.count ?? positions.count) / 3;
    for (const material of [object.material].flat()) {
      allMaterials.add(material);
      if (material.name.startsWith("Stained manuscript leaf"))
        archiveMaterials.add(material);
    }
    if (object.material.name.startsWith("Stained manuscript leaf")) {
      object.geometry.computeBoundingBox();
      maximumArchiveHeight = Math.max(
        maximumArchiveHeight,
        object.geometry.boundingBox.max.y,
      );
    }
    if (object.material === materials.wood) {
      for (let i = 0; i < positions.count; i++) {
        const vertex = object.localToWorld(
          new THREE.Vector3().fromBufferAttribute(positions, i),
        );
        if (
          vertex.y > room.deskHeight - 0.04 &&
          vertex.y < room.deskHeight + 0.04 &&
          Math.abs(vertex.x) < 5 &&
          vertex.z > -3.7 &&
          vertex.z < 2.7
        ) {
          tabletop.expandByPoint(vertex);
          tabletopVertices++;
        }
      }
    }
  });
  assert.ok(
    meshes > 15 && meshes < 50,
    "Static details must stay batched, with a separate bulb",
  );
  assert.ok(
    triangles > 25000,
    "Solid room and table details must remain present",
  );
  assert.ok(vertices > 80000);
  assert.equal(
    archiveMaterials.size,
    4,
    "Layered large paper leaves retain varied aging materials",
  );
  assert.ok(
    tabletopVertices > 3000,
    "The warped board tabletop is actual detailed solid geometry",
  );
  assert.ok(
    tabletop.min.x < -3.55 &&
      tabletop.max.x > 3.55 &&
      tabletop.max.x - tabletop.min.x < 7.45,
    "The ordinary writing table has a compact usable width around the machine",
  );
  assert.ok(
    tabletop.min.z < -2.85 &&
      tabletop.max.z > 1.85 &&
      tabletop.max.z - tabletop.min.z < 5,
    "Table retains a usable writing depth with clear walking space",
  );
  assert.ok(
    tabletop.max.y - tabletop.min.y > 0.006 &&
      tabletop.max.y - tabletop.min.y < 0.08,
    "Worn tabletop boards stay gently irregular rather than sharply warped",
  );
  const legRay = new THREE.Raycaster();
  for (const x of [-3, 3]) {
    legRay.set(
      new THREE.Vector3(x, room.deskHeight * 0.5, 5),
      new THREE.Vector3(0, 0, -1),
    );
    const hits = legRay
      .intersectObjects(room.group.children, true)
      .filter((hit) => hit.object.material === materials.wood);
    for (const z of [-2.35, 1.35])
      assert.ok(
        hits.some((hit) => Math.abs(hit.point.z - z) < 0.18),
        `A real solid table leg crosses mid-height at x=${x}, z=${z}`,
      );
  }
  assert.ok(
    maximumArchiveHeight > room.deskHeight &&
      maximumArchiveHeight < room.deskHeight + 0.13,
    "Manuscript leaves rest on the desk with slight lifted edges, not crumpled mountains",
  );
  const timber = room.group.children.find(
    (object) =>
      object.isMesh &&
      object.material.name === "Basement timber / beams and split planks",
  );
  assert.ok(timber, "Rough structural timber batch remains present");
  const timberUV = timber.geometry.attributes.uv;
  assert.ok(timberUV.array.every(Number.isFinite));
  let minimumU = Infinity,
    maximumU = -Infinity;
  for (let i = 0; i < timberUV.count; i++) {
    minimumU = Math.min(minimumU, timberUV.getX(i));
    maximumU = Math.max(maximumU, timberUV.getX(i));
  }
  assert.ok(
    maximumU - minimumU > 10,
    "Long beams repeat grain along their local length rather than stretching one square tile",
  );
  const bounds = new THREE.Box3().setFromObject(room.group);
  const size = bounds.getSize(new THREE.Vector3());
  assert.ok(
    size.x > 21 && size.y > 10 && size.z > 40,
    "Room retains full 3D walls, floor and ceiling",
  );

  const relics = createRoomRelics(materials);
  assert.ok(relics.isGroup && relics.name === "Original abandoned room relics");
  assert.equal(relics.userData.originalGeometry, true);
  assert.equal(relics.children.length, relics.userData.propBatches);
  assert.ok(
    relics.children.length >= 10 && relics.children.length <= 24,
    "Detailed props must remain batched by material rather than multiplying draw calls",
  );
  const propMaterials = new Set();
  let relicVertices = 0;
  let leftShelfVertices = 0,
    rightCabinetVertices = 0,
    portraitVertices = 0;
  let stoolVertices = 0,
    switchVertices = 0;
  for (const object of relics.children) {
    assert.ok(
      object.isMesh && object.geometry?.isBufferGeometry,
      "Each preserved relic batch must be an actual mesh",
    );
    assert.ok(object.name.startsWith("Room relics /"));
    geometries.add(object.geometry);
    const p = object.geometry.attributes.position;
    const n = object.geometry.attributes.normal;
    const uv = object.geometry.attributes.uv;
    assert.ok(p?.count > 0 && p.array.every(Number.isFinite));
    assert.ok(
      n?.array.every(Number.isFinite),
      `${object.name}: finite prop normals`,
    );
    assert.ok(
      uv?.array.every(Number.isFinite),
      `${object.name}: finite prop UVs`,
    );
    assert.equal(
      p.count % 3,
      0,
      "Merged solid props retain complete triangles",
    );
    relicVertices += p.count;
    propMaterials.add(object.material.name);
    allMaterials.add(object.material);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      if (x < -6.1 && x > -8.7 && y > 0.2 && y < 5.8 && z < -1.6 && z > -3.8)
        leftShelfVertices++;
      if (x > 5.6 && x < 9.8 && y > 0.1 && y < 4.8 && z > -4.5 && z < 4.7)
        rightCabinetVertices++;
      if (x > -1.8 && x < 0.6 && y > 3.5 && y < 7.2 && z < -9.5)
        portraitVertices++;
      if (Math.abs(x) < 1.1 && y > 1.5 && y < 1.95 && z > -0.2 && z < 1.6)
        stoolVertices++;
      if (x > 9.7 && y > 4 && y < 9.4 && z > 0 && z < 3) switchVertices++;
    }
  }
  assert.ok(
    relicVertices > 150000,
    "Cabinets, shelf and relics retain substantial solid detail",
  );
  for (const [name, count] of Object.entries({
    leftShelfVertices,
    rightCabinetVertices,
    portraitVertices,
    stoolVertices,
    switchVertices,
  }))
    assert.ok(
      count > 100,
      `${name}: expected prop region must remain populated by real geometry`,
    );
  for (const materialName of [
    "Oxidized olive iron filing cabinets",
    "Dusty archive paper and worn book edges",
    "Cracked dark oxblood leather bindings and old boots",
    "Faded green cloth-bound volumes",
    "Dust-stiffened folded linen rags",
    "Opaque dust on old olive glass jars",
    "Stained stoneware and ceramic fuse holders",
    "Old damaged oil portrait / original ambiguous study",
  ])
    assert.ok(
      propMaterials.has(materialName),
      `${materialName}: preserve distinct prop grouping`,
    );
  for (const material of relics.userData.ownedMaterials)
    allMaterials.add(material);
  for (const texture of relics.userData.ownedTextures) textures.add(texture);

  const atmosphere = createRoomAtmosphere();
  assert.ok(atmosphere.group.isGroup);
  assert.equal(
    atmosphere.group.children.length,
    2,
    "Atmosphere retains batched strands and dust",
  );
  const web = atmosphere.group.children.find((object) => object.isLineSegments);
  const dust = atmosphere.group.children.find((object) => object.isPoints);
  assert.ok(
    web && dust,
    "Actual spatial strands and dust points remain present",
  );
  let atmosphereVertices = 0;
  for (const object of [web, dust]) {
    geometries.add(object.geometry);
    allMaterials.add(object.material);
    const p = object.geometry.attributes.position;
    assert.ok(p.count > 20 && p.array.every(Number.isFinite));
    // Line/point primitives do not use lighting normals or UVs. If introduced,
    // require those attributes to be finite as well rather than masking errors.
    for (const name of ["uv", "normal"]) {
      const attribute = object.geometry.attributes[name];
      if (attribute) assert.ok(attribute.array.every(Number.isFinite));
    }
    atmosphereVertices += p.count;
  }
  assert.equal(
    web.geometry.attributes.position.count % 2,
    0,
    "Web strands have complete segment endpoints",
  );
  const atmosphereBounds = new THREE.Box3().setFromObject(atmosphere.group);
  const atmosphereSize = atmosphereBounds.getSize(new THREE.Vector3());
  assert.ok(
    atmosphereSize.x > 15 && atmosphereSize.y > 1 && atmosphereSize.z > 6,
    "Tangled webs occupy multiple real beam corners at different depths",
  );
  let previousWebOpacity = -Infinity,
    previousDustOpacity = -Infinity;
  for (const light of [0, 0.06, 0.5, 1]) {
    atmosphere.setLight(light);
    for (const object of [web, dust])
      assert.ok(
        Number.isFinite(object.material.opacity) &&
          object.material.opacity >= 0 &&
          object.material.opacity <= 1,
        "Light-dependent atmosphere opacity stays finite and valid",
      );
    assert.ok(
      web.material.opacity >= previousWebOpacity &&
        dust.material.opacity >= previousDustOpacity,
      "Web and dust visibility follow increasing physical lamp level",
    );
    previousWebOpacity = web.material.opacity;
    previousDustOpacity = dust.material.opacity;
  }

  console.log(
    `Physical room passed: startup, all merged geometry, finite positions/normals, warped table at y=${room.deskHeight}, varied manuscript layers, filament and lamp.`,
  );
  console.log(
    `${meshes} batched meshes; ${vertices} finite vertices; ${triangles} triangles; ${tabletopVertices} solid tabletop vertices.`,
  );
  console.log(
    `Relics/atmosphere passed: ${relics.children.length} preserved prop material batches, ${relicVertices} finite solid vertices; 2 web/dust batches, ${atmosphereVertices} finite spatial vertices; finite lamp response.`,
  );
  geometries.forEach((geometry) => geometry.dispose());
  for (const material of allMaterials)
    for (const value of Object.values(material))
      if (value?.isTexture) textures.add(value);
  textures.forEach((texture) => texture.dispose());
  allMaterials.forEach((material) => material.dispose());
} finally {
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
}
