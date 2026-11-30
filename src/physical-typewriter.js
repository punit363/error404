import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createRustedMetalMaterial } from "./physical-materials.js";
import { PAPER_ROUTE, createPaperDrapeRoute } from "./physical-paper.js";

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);
const clamp = THREE.MathUtils.clamp;

// This is an original, solid, articulated model. No photographic planes or
// reference-image fragments are used in its shell, keys, basket or mechanisms.
export function createPhysicalTypewriter(materials) {
  const { brass, keyFace, rubber } = materials;
  const iron = createRustedMetalMaterial(materials.iron, 1947, 1.15);
  const edge = createRustedMetalMaterial(materials.edge, 6439, 0.8);
  const group = new THREE.Group();
  group.name = "Original articulated correspondence typewriter";
  const keys = new Map();
  const typebars = new Map();
  const staticParts = new Map();
  const ownedMaterials = [iron, edge];
  const ownedTextures = [iron.map, edge.map];
  const platenCenter = new THREE.Vector3(0, 1.08, -1.99);
  const platenRadius = 0.3;
  const contactRadius =
    platenRadius + PAPER_ROUTE.clearance + PAPER_ROUTE.thickness;
  const printPoint = new THREE.Vector3(
    0,
    platenCenter.y + Math.sin(PAPER_ROUTE.printAngle) * contactRadius,
    platenCenter.z + Math.cos(PAPER_ROUTE.printAngle) * contactRadius,
  );

  function solid(
    geometry,
    material,
    position,
    parent = group,
    staticPart = false,
  ) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.fromArray(position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (staticPart && parent === group) {
      if (!staticParts.has(material)) staticParts.set(material, []);
      staticParts.get(material).push(mesh);
    } else parent.add(mesh);
    return mesh;
  }
  function box(w, h, d, material, x, y, z, parent = group, round = 0.018) {
    return solid(
      new RoundedBoxGeometry(
        w,
        h,
        d,
        2,
        Math.min(round, h * 0.35, w * 0.2, d * 0.2),
      ),
      material,
      [x, y, z],
      parent,
      parent === group,
    );
  }
  function cylinder(
    radius,
    height,
    material,
    x,
    y,
    z,
    parent = group,
    sides = 24,
  ) {
    return solid(
      new THREE.CylinderGeometry(radius, radius, height, sides),
      material,
      [x, y, z],
      parent,
      parent === group,
    );
  }
  function rod(
    a,
    b,
    radius = 0.018,
    material = edge,
    parent = group,
    sides = 8,
  ) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const mesh = solid(
      new THREE.CylinderGeometry(radius, radius, delta.length(), sides),
      material,
      start.clone().add(end).multiplyScalar(0.5).toArray(),
      parent,
      parent === group,
    );
    mesh.quaternion.setFromUnitVectors(UP, delta.normalize());
    return mesh;
  }
  function torus(radius, tube, material, x, y, z, parent = group) {
    const mesh = solid(
      new THREE.TorusGeometry(radius, tube, 5, 40),
      material,
      [x, y, z],
      parent,
      parent === group,
    );
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  }
  function screw(x, y, z, radius = 0.045, parent = group) {
    cylinder(radius, 0.023, edge, x, y, z, parent, 12);
    const slot = box(
      radius * 1.5,
      0.006,
      0.009,
      rubber,
      x,
      y + 0.013,
      z,
      parent,
      0.001,
    );
    slot.rotation.y = Math.sin(x * 31 + z * 17) * 1.8;
  }
  function labelMap(text, width = 1024, height = 128) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#97805a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${height * 0.57}px Georgia, serif`;
    ctx.fillText(text, width / 2, height * 0.52);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    ownedTextures.push(texture);
    return texture;
  }

  // A substantial black-enamel casting holds the separately articulated keys.
  // Its recessed steel basket stays dark behind the fan instead of exposing a
  // bright, empty center through the mechanism.
  box(4.15, 0.15, 4.1, iron, 0, 0.13, 0.08, group, 0.045);
  const cavity = new THREE.MeshStandardMaterial({
    color: "#080908",
    roughness: 0.97,
    metalness: 0.1,
  });
  ownedMaterials.push(cavity);
  box(3.87, 0.065, 3.84, cavity, 0, 0.225, 0.08, group, 0.025);
  for (const x of [-2.04, 2.04]) {
    box(0.23, 0.5, 3.95, iron, x, 0.4, 0.07, group, 0.055);
    rod([x, 0.66, -1.87], [x, 0.66, 1.92], 0.018, brass);
    box(0.09, 0.13, 3.6, edge, x, 0.25, 0.07);
    for (const z of [-1.6, -0.82, 0.05, 0.9, 1.72]) screw(x, 0.668, z, 0.039);
    for (const z of [-1.7, 1.7]) {
      cylinder(0.165, 0.14, rubber, x * 0.85, 0.02, z, group, 20);
      box(0.16, 0.24, 0.24, iron, x * 0.9, 0.27, z);
    }
  }
  box(4.05, 0.27, 0.17, iron, 0, 0.36, 2.04, group, 0.055);
  box(4.05, 0.21, 0.17, iron, 0, 0.42, -1.94, group, 0.05);
  // The cast rear cover is visible on entering the room. It stays below the
  // platen and print path, with its own rolled lip, seams and old fasteners.
  box(3.92, 0.62, 0.22, iron, 0, 0.45, -1.91, group, 0.065);
  box(3.78, 0.045, 0.24, edge, 0, 0.755, -1.91, group, 0.012);
  for (const x of [-1.78, 1.78]) {
    for (const y of [0.25, 0.65]) {
      const fastener = cylinder(0.034, 0.018, brass, x, y, -2.029);
      fastener.rotation.x = Math.PI / 2;
    }
  }
  box(3.78, 0.12, 1.36, iron, 0, 0.285, 1.25, group, 0.045);
  rod([-1.99, 0.51, 2.047], [1.99, 0.51, 2.047], 0.018, brass);
  for (const x of [-1.93, 1.93]) screw(x, 0.51, 1.99);

  // Small irregular exposed patches live on the actual casing corners. Their
  // restrained size leaves broad areas of almost-black enamel intact.
  const cornerOxide = new THREE.MeshStandardMaterial({
    color: "#9b4f23",
    roughness: 0.98,
    metalness: 0.18,
  });
  ownedMaterials.push(cornerOxide);
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? -1 : 1;
    const z =
      i < 8
        ? 1.78 + Math.sin(i * 17.3) * 0.13
        : -1.66 + Math.sin(i * 11.8) * 0.15;
    const x = side * (2.04 + Math.sin(i * 29.1) * 0.063);
    const chip = new THREE.Shape();
    for (let vertex = 0; vertex < 7; vertex++) {
      const a = (vertex / 7) * TAU;
      const jagged = 0.65 + Math.sin(i * 13 + vertex * 8.1) * 0.24;
      const px = Math.cos(a) * (0.018 + (i % 3) * 0.008) * jagged;
      const py = Math.sin(a) * (0.035 + (i % 4) * 0.012) * jagged;
      if (!vertex) chip.moveTo(px, py);
      else chip.lineTo(px, py);
    }
    chip.closePath();
    const patch = solid(
      new THREE.ShapeGeometry(chip),
      cornerOxide,
      [x, 0.651, z],
      group,
      true,
    );
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = Math.sin(i * 23) * 0.8;
  }

  const plaqueMaterial = new THREE.MeshStandardMaterial({
    map: labelMap("THE CORRESPONDENT"),
    transparent: true,
    roughness: 0.7,
    metalness: 0.45,
    depthWrite: false,
  });
  ownedMaterials.push(plaqueMaterial);
  const plaque = solid(
    new THREE.PlaneGeometry(1.75, 0.17),
    plaqueMaterial,
    [0, 0.376, 2.132],
  );
  plaque.rotation.x = -0.1;
  box(1.75, 0.25, 0.035, iron, 0, 0.475, -2.032, group, 0.025);
  const rearPlaque = solid(
    new THREE.PlaneGeometry(1.45, 0.145),
    plaqueMaterial,
    [0, 0.475, -2.053],
  );
  rearPlaque.rotation.y = Math.PI;
  box(1.95, 0.21, 0.025, rubber, 0, 0.365, 2.113, group, 0.02);
  for (const x of [-0.99, 0.99]) {
    const rivet = cylinder(0.026, 0.019, brass, x, 0.37, 2.139);
    rivet.rotation.x = Math.PI / 2;
  }

  // Reinforced basket rim: an extruded horseshoe, with individual comb teeth.
  const basketShape = new THREE.Shape();
  basketShape.absarc(0, -0.52, 1.77, 0, Math.PI, false);
  basketShape.lineTo(-1.54, -0.52);
  basketShape.absarc(0, -0.52, 1.54, Math.PI, 0, true);
  basketShape.closePath();
  const basket = solid(
    new THREE.ExtrudeGeometry(basketShape, {
      depth: 0.065,
      bevelEnabled: false,
      curveSegments: 48,
    }),
    iron,
    [0, 0.34, 0],
    group,
    true,
  );
  // Shape XY becomes model XZ. The broad curved edge sits toward the keyboard.
  basket.rotation.x = Math.PI / 2;

  // A closed, shallow, concave steel pan beneath the semicircular comb. Radial
  // segments, joined inner/outer walls and an underside make this real casing,
  // with no photographic insert. It sits below the rigid typebar fan.
  const basketPositions = [];
  const basketUVs = [];
  const basketIndices = [];
  const basketAngles = 64;
  const basketRings = 7;
  const innerRadius = 0.22;
  const outerRadius = 1.54;
  const basketCenterZ = -0.52;
  const basketSurface = (radius) =>
    0.265 + Math.pow(radius / outerRadius, 2.2) * 0.071;
  for (let side = 0; side < 2; side++)
    for (let ring = 0; ring <= basketRings; ring++) {
      const radius =
        innerRadius + ((outerRadius - innerRadius) * ring) / basketRings;
      for (let segment = 0; segment <= basketAngles; segment++) {
        const angle = (segment / basketAngles) * Math.PI;
        const x = Math.cos(angle) * radius;
        const z = basketCenterZ + Math.sin(angle) * radius;
        basketPositions.push(x, basketSurface(radius) - side * 0.045, z);
        basketUVs.push(
          (x + outerRadius) / (outerRadius * 2),
          (z - basketCenterZ) / outerRadius,
        );
      }
    }
  const basketSideVertices = (basketRings + 1) * (basketAngles + 1);
  for (let side = 0; side < 2; side++)
    for (let ring = 0; ring < basketRings; ring++)
      for (let segment = 0; segment < basketAngles; segment++) {
        const a =
          side * basketSideVertices + ring * (basketAngles + 1) + segment;
        const b = a + 1;
        const c = a + basketAngles + 1;
        const d = c + 1;
        if (side === 0) basketIndices.push(a, b, c, b, d, c);
        else basketIndices.push(a, c, b, b, c, d);
      }
  const joinBasketEdge = (a, b) =>
    basketIndices.push(
      a,
      a + basketSideVertices,
      b,
      b,
      a + basketSideVertices,
      b + basketSideVertices,
    );
  for (let segment = 0; segment < basketAngles; segment++) {
    joinBasketEdge(segment + 1, segment);
    const outside = basketRings * (basketAngles + 1) + segment;
    joinBasketEdge(outside, outside + 1);
  }
  for (let ring = 0; ring < basketRings; ring++) {
    joinBasketEdge(ring * (basketAngles + 1), (ring + 1) * (basketAngles + 1));
    joinBasketEdge(
      (ring + 1) * (basketAngles + 1) + basketAngles,
      ring * (basketAngles + 1) + basketAngles,
    );
  }
  const bowlGeometry = new THREE.BufferGeometry();
  bowlGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(basketPositions, 3),
  );
  bowlGeometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(basketUVs, 2),
  );
  bowlGeometry.setIndex(basketIndices);
  bowlGeometry.computeVertexNormals();
  const bowl = solid(bowlGeometry, iron, [0, 0, 0], group, true);
  bowl.name = "Concave black-enamel typebar basket pan";
  const bowlLip = solid(
    new THREE.TorusGeometry(outerRadius - 0.012, 0.023, 6, 64, Math.PI),
    iron,
    [0, 0.337, basketCenterZ],
    group,
    true,
  );
  bowlLip.rotation.x = Math.PI / 2;
  for (let rib = 1; rib < 14; rib++) {
    const angle = (rib / 14) * Math.PI;
    const start = 0.47;
    const end = 1.48;
    rod(
      [
        Math.cos(angle) * start,
        basketSurface(start) + 0.007,
        basketCenterZ + Math.sin(angle) * start,
      ],
      [
        Math.cos(angle) * end,
        basketSurface(end) + 0.007,
        basketCenterZ + Math.sin(angle) * end,
      ],
      0.008,
      iron,
      group,
      6,
    );
  }
  for (let i = 0; i < 53; i++) {
    const angle = (i / 52) * Math.PI;
    const x = Math.cos(angle) * 1.66;
    const z = -0.52 + Math.sin(angle) * 1.66;
    const tooth = box(0.024, 0.115, 0.19, edge, x, 0.43, z);
    tooth.rotation.y = -angle + Math.PI / 2;
    if (i % 5 === 0) screw(x, 0.49, z, 0.027);
  }
  // The two cross shafts remain visible between the key stems.
  for (const z of [0.88, 1.49])
    rod([-1.95, 0.32, z], [1.95, 0.32, z], 0.033, edge);
  for (const x of [-1.83, 1.83]) {
    rod([x, 0.3, 1.85], [x, 0.58, 0.3], 0.024, brass);
    box(0.13, 0.16, 0.2, iron, x, 0.42, 0.38);
  }

  const rows = ["1234567890-=", "qwertyuiop[]", "asdfghjkl;'", "zxcvbnm,./"];
  const symbols = [...rows.join(""), "↑", "←"];
  const atlas = document.createElement("canvas");
  atlas.width = 1024;
  atlas.height = 1024;
  const ctx = atlas.getContext("2d");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 69px Georgia, serif";
  for (let i = 0; i < symbols.length; i++) {
    const x = (i % 8) * 128 + 64;
    const y = Math.floor(i / 8) * 128 + 67;
    ctx.fillStyle = "#382e1e";
    ctx.fillText(symbols[i].toUpperCase(), x + 1, y + 1);
    ctx.fillStyle = "#99815a";
    ctx.globalAlpha = 0.78;
    ctx.fillText(symbols[i].toUpperCase(), x, y);
    ctx.globalAlpha = 1;
    for (let fleck = 0; fleck < 9; fleck++) {
      const fx = Math.sin(i * 39.7 + fleck * 13.3) * 24;
      const fy = Math.sin(i * 19.1 + fleck * 23.7) * 24;
      ctx.clearRect(x + fx, y + fy, 1.1 + (fleck % 3), 0.9 + (fleck % 2));
    }
  }
  const atlasTexture = new THREE.CanvasTexture(atlas);
  atlasTexture.colorSpace = THREE.SRGBColorSpace;
  ownedTextures.push(atlasTexture);
  const labelMaterial = new THREE.MeshStandardMaterial({
    map: atlasTexture,
    transparent: true,
    roughness: 0.9,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  ownedMaterials.push(labelMaterial);
  const keyRim = new THREE.CylinderGeometry(0.13, 0.122, 0.057, 24);
  const keyDisk = new THREE.CylinderGeometry(0.112, 0.113, 0.024, 24);
  const keyStem = new THREE.CylinderGeometry(0.027, 0.024, 0.22, 8);
  const keyCollar = new THREE.CylinderGeometry(0.047, 0.047, 0.035, 12);
  const allPhysicalKeys = [];

  function makeKey(character, x, y, z, atlasIndex, space = false) {
    const key = new THREE.Group();
    key.name = `Physical key ${character === " " ? "Space" : character}`;
    key.position.set(x, y, z);
    group.add(key);
    if (space) {
      box(2.6, 0.09, 0.15, iron, 0, 0.02, 0, key, 0.04);
      box(2.42, 0.012, 0.07, edge, 0, 0.069, 0, key, 0.005);
      for (const sx of [-0.95, 0.95]) solid(keyStem, edge, [sx, -0.12, 0], key);
    } else {
      solid(keyStem, edge, [0, -0.11, 0], key);
      solid(keyCollar, iron, [0, -0.025, 0], key);
      solid(keyRim, iron, [0, 0.026, 0], key);
      solid(keyDisk, keyFace, [0, 0.059, 0], key);
      torus(0.119, 0.006, edge, 0, 0.063, 0, key);
      const faceGeometry = new THREE.PlaneGeometry(0.19, 0.19);
      const uv = faceGeometry.attributes.uv;
      const column = atlasIndex % 8;
      const row = Math.floor(atlasIndex / 8);
      for (let n = 0; n < uv.count; n++)
        uv.setXY(n, (column + uv.getX(n)) / 8, (7 - row + uv.getY(n)) / 8);
      const face = solid(faceGeometry, labelMaterial, [0, 0.072, 0], key);
      face.rotation.x = -Math.PI / 2;
    }
    // This lever is a real separate link. The whole cap/stem drops while the
    // under-key link tilts around its rear pivot, rather than scaling a drawing.
    const linkage = new THREE.Group();
    linkage.position.set(x, 0.29, z - 0.21);
    group.add(linkage);
    rod([0, 0, 0], [0, y - 0.39, 0.21], 0.016, brass, linkage);
    cylinder(0.042, 0.047, iron, 0, 0.005, 0, linkage, 12).rotation.z =
      Math.PI / 2;
    const restY = y;
    const api = {
      group: key,
      linkage,
      restY,
      travel: 0,
      setDepression(depth) {
        this.travel = clamp(depth, 0, 1);
        key.position.y = restY - this.travel * 0.115;
        key.rotation.x = this.travel * 0.045;
        linkage.rotation.x = this.travel * -0.23;
      },
    };
    keys.set(character, api);
    allPhysicalKeys.push(api);
    return api;
  }
  let keyIndex = 0;
  rows.forEach((row, r) => {
    [...row].forEach((character, c) => {
      makeKey(
        character,
        (c - (row.length - 1) / 2) * 0.302 + (r % 2 ? 0.035 : 0),
        0.63 - r * 0.058,
        0.87 + r * 0.305,
        keyIndex++,
      );
    });
  });
  const leftShift = makeKey("shift", -1.8, 0.43, 1.785, symbols.length - 2);
  makeKey("backspace", 1.84, 0.66, 0.51, symbols.length - 1);
  const spaceKey = makeKey(" ", 0, 0.39, 2.006, 0, true);
  keys.set("space", spaceKey);
  keys.set("shiftleft", leftShift);
  keys.set("shiftright", leftShift);
  const shifted = '!@#$%^&*()_+{}:"<>?';
  const unshifted = "1234567890-=[];',./";
  [...shifted].forEach((character, i) => {
    if (keys.has(unshifted[i])) keys.set(character, keys.get(unshifted[i]));
  });
  keys.set("\\", keys.get("]"));
  keys.set("|", keys.get("]"));
  keys.set("`", keys.get("1"));
  keys.set("~", keys.get("1"));

  // Every character has its own rigid metal arm, shaft, heel and raised type
  // slug. Its quaternion turns about the actual heel; no line or image moves.
  // The lowered fan spreads forward, then each slug swings up and back through
  // the open basket until its physical contact face reaches the paper.
  const printable = [...rows.join("")];
  printable.forEach((character, index) => {
    const angle = -1.38 + (index / (printable.length - 1)) * 2.76;
    const pivot = new THREE.Vector3(
      Math.sin(angle) * 0.65,
      0.15,
      -0.98 + Math.cos(angle) * 0.28,
    );
    const impactVector = printPoint.clone().sub(pivot);
    const length = impactVector.length();
    const restDirection = new THREE.Vector3(
      Math.sin(angle),
      0.23,
      Math.cos(angle),
    ).normalize();
    const restEnd = restDirection.clone().multiplyScalar(length);
    const arm = new THREE.Group();
    arm.name = `Hinged typebar ${character}`;
    arm.position.copy(pivot);
    group.add(arm);
    // The broad vertical blade and its narrow edge both have physical depth.
    const blade = solid(
      new THREE.BoxGeometry(0.026, 0.055, length - 0.09),
      edge,
      restDirection
        .clone()
        .multiplyScalar((length - 0.09) / 2)
        .toArray(),
      arm,
    );
    blade.quaternion.setFromUnitVectors(FORWARD, restDirection);
    const reinforcement = rod(
      [0, 0, 0],
      restDirection
        .clone()
        .multiplyScalar(length * 0.84)
        .toArray(),
      0.012,
      brass,
      arm,
      6,
    );
    reinforcement.position.y -= 0.025;
    const slug = solid(
      new THREE.BoxGeometry(0.075, 0.073, 0.079),
      iron,
      restEnd.clone().addScaledVector(restDirection, -0.0395).toArray(),
      arm,
    );
    slug.quaternion.copy(blade.quaternion);
    slug.userData.contactSlug = true;
    // Two rows of actual raised faces on each block catch the highlight during
    // its swing, representing the lower/uppercase cast type on one bar.
    const relief = solid(
      new THREE.BoxGeometry(0.049, 0.022, 0.01),
      brass,
      restEnd
        .clone()
        .add(new THREE.Vector3(0, 0.018, 0))
        .toArray(),
      arm,
    );
    relief.quaternion.copy(blade.quaternion);
    const heel = cylinder(0.057, 0.052, iron, 0, 0, 0, arm, 12);
    heel.rotation.z = Math.PI / 2;
    const impactRotation = new THREE.Quaternion().setFromUnitVectors(
      restDirection,
      impactVector.clone().normalize(),
    );
    const restingRotation = new THREE.Quaternion();
    const api = {
      group: arm,
      slug,
      pivot: pivot.clone(),
      impactPoint: printPoint.clone(),
      contactLocal: restEnd.clone(),
      restRotation: restingRotation.clone(),
      impactRotation: impactRotation.clone(),
      travel: 0,
      setTravel(progress) {
        this.travel = clamp(progress, 0, 1);
        arm.quaternion.slerpQuaternions(
          restingRotation,
          impactRotation,
          this.travel,
        );
      },
      getTipWorldPosition() {
        arm.updateWorldMatrix(true, false);
        return arm.localToWorld(restEnd.clone());
      },
    };
    typebars.set(character, api);
  });
  [...shifted].forEach((character, i) => {
    if (typebars.has(unshifted[i]))
      typebars.set(character, typebars.get(unshifted[i]));
  });
  typebars.set("\\", typebars.get("]"));
  typebars.set("|", typebars.get("]"));
  typebars.set("`", typebars.get("1"));
  typebars.set("~", typebars.get("1"));
  // Rear basket comb and the universal transverse actuating shaft.
  rod([-0.87, 0.19, -0.86], [0.87, 0.19, -0.86], 0.05, iron);
  for (let i = 0; i < printable.length; i++) {
    const a = -1.38 + (i / (printable.length - 1)) * 2.76;
    screw(Math.sin(a) * 0.65, 0.204, -0.98 + Math.cos(a) * 0.28, 0.022);
  }

  const spools = [];
  for (const side of [-1, 1]) {
    const spool = new THREE.Group();
    spool.name =
      side < 0
        ? "Left perforated ribbon spool"
        : "Right perforated ribbon spool";
    spool.position.set(side * 1.46, 0.78, -0.83);
    group.add(spool);
    cylinder(0.397, 0.105, rubber, 0, -0.02, 0, spool, 40);
    cylinder(0.465, 0.03, iron, 0, -0.08, 0, spool, 48);
    const flangeShape = new THREE.Shape();
    flangeShape.absarc(0, 0, 0.46, 0, TAU, false);
    for (let hole = 0; hole < 6; hole++) {
      const a = (hole / 6) * TAU;
      const path = new THREE.Path();
      path.absarc(
        Math.cos(a) * 0.275,
        Math.sin(a) * 0.275,
        0.067,
        0,
        TAU,
        true,
      );
      flangeShape.holes.push(path);
    }
    const flange = solid(
      new THREE.ExtrudeGeometry(flangeShape, {
        depth: 0.027,
        bevelEnabled: false,
        curveSegments: 12,
      }),
      iron,
      [0, 0.075, 0],
      spool,
    );
    flange.rotation.x = Math.PI / 2;
    torus(0.45, 0.014, edge, 0, 0.079, 0, spool);
    torus(0.399, 0.008, brass, 0, 0.078, 0, spool);
    cylinder(0.105, 0.095, edge, 0, 0.096, 0, spool, 20);
    cylinder(0.066, 0.029, iron, 0, 0.155, 0, spool, 12);
    screw(0, 0.177, 0, 0.034, spool);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      screw(Math.cos(a) * 0.275, 0.083, Math.sin(a) * 0.275, 0.021, spool);
    }
    spools.push(spool);
    // Exposed ribbon feed gears below the spools, including actual teeth.
    cylinder(0.265, 0.047, brass, side * 1.46, 0.66, -0.83);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      const tooth = box(
        0.07,
        0.06,
        0.035,
        edge,
        side * 1.46 + Math.cos(a) * 0.27,
        0.65,
        -0.83 + Math.sin(a) * 0.27,
      );
      tooth.rotation.y = -a;
    }
  }
  // Physical flat ribbon runs from the spools to the ribbon vibrator.
  for (const side of [-1, 1]) {
    const a = new THREE.Vector3(side * 1.11, 0.825, -1.11);
    const b = new THREE.Vector3(
      side * 0.15,
      printPoint.y - 0.08,
      printPoint.z + 0.025,
    );
    const strip = box(
      a.distanceTo(b),
      0.055,
      0.012,
      rubber,
      (a.x + b.x) / 2,
      (a.y + b.y) / 2,
      (a.z + b.z) / 2,
    );
    strip.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
  }
  const ribbonLift = new THREE.Group();
  ribbonLift.name = "Rising ribbon vibrator";
  ribbonLift.position.set(0, printPoint.y - 0.14, printPoint.z + 0.025);
  group.add(ribbonLift);
  for (const x of [-0.13, 0.13]) {
    box(0.027, 0.17, 0.025, edge, x, 0, 0, ribbonLift, 0.004);
    box(0.055, 0.035, 0.065, brass, x, 0.075, -0.018, ribbonLift, 0.004);
  }
  box(0.29, 0.05, 0.015, rubber, 0, 0.047, -0.023, ribbonLift, 0.003);
  box(0.21, 0.026, 0.034, iron, 0, -0.09, 0, ribbonLift, 0.003);

  const carriage = new THREE.Group();
  carriage.name = "Travelling carriage with paper and platen";
  group.add(carriage);
  // Two actual carriage slide rails stay fixed to the chassis.
  for (const z of [-1.77, -2.16]) {
    rod([-2.22, 0.71, z], [2.22, 0.71, z], 0.045, edge);
    for (const x of [-1.7, 1.7]) box(0.25, 0.19, 0.16, iron, x, 0.66, z);
  }
  for (const x of [-1.92, 1.92]) {
    box(0.16, 0.52, 0.53, iron, x, 0.91, -1.99, carriage, 0.04);
    screw(x, 1.18, -1.99, 0.059, carriage);
    box(0.27, 0.12, 0.58, edge, x, 0.75, -1.99, carriage);
    const bearing = cylinder(0.2, 0.16, brass, x, 1.08, -1.99, carriage, 24);
    bearing.rotation.z = Math.PI / 2;
  }
  const platen = new THREE.Group();
  platen.name = "Rotating rubber platen and fluted handwheels";
  platen.position.copy(platenCenter);
  carriage.add(platen);
  const roller = cylinder(platenRadius, 3.65, rubber, 0, 0, 0, platen, 64);
  roller.rotation.z = Math.PI / 2;
  for (const x of [-1.87, 1.87]) {
    const end = cylinder(0.312, 0.09, edge, x, 0, 0, platen, 40);
    end.rotation.z = Math.PI / 2;
    const spindle = cylinder(0.105, 0.42, brass, x * 1.07, 0, 0, platen, 16);
    spindle.rotation.z = Math.PI / 2;
  }
  for (const side of [-1, 1]) {
    const knob = cylinder(0.35, 0.19, rubber, side * 2.25, 0, 0, platen, 48);
    knob.rotation.z = Math.PI / 2;
    const cap = cylinder(0.26, 0.205, iron, side * 2.25, 0, 0, platen, 40);
    cap.rotation.z = Math.PI / 2;
    // Radial flutes and an inset witness screw make platen rotation visible.
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      const flute = rod(
        [side * 2.15, Math.cos(a) * 0.348, Math.sin(a) * 0.348],
        [side * 2.35, Math.cos(a) * 0.348, Math.sin(a) * 0.348],
        0.009,
        edge,
        platen,
        5,
      );
      flute.name = "Handwheel knurl";
    }
    const witness = cylinder(
      0.04,
      0.014,
      brass,
      side * 2.362,
      0.12,
      0.08,
      platen,
      12,
    );
    witness.rotation.z = Math.PI / 2;
  }
  // Left line-spacing ratchet rotates with the rubber roller.
  const ratchet = cylinder(0.248, 0.065, brass, -2.03, 0, 0, platen, 40);
  ratchet.rotation.z = Math.PI / 2;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    const tooth = box(
      0.07,
      0.057,
      0.045,
      edge,
      -2.03,
      Math.cos(a) * 0.256,
      Math.sin(a) * 0.256,
      platen,
      0.004,
    );
    tooth.rotation.x = a;
  }

  // Only a short carriage-mounted deflector seats the paper at the roller.
  // The free leaf then hangs naturally, with no upright frame or crossbars.
  const paperSupport = new THREE.Group();
  paperSupport.name = "Short curved platen paper deflector";
  carriage.add(paperSupport);
  const paperDrape = createPaperDrapeRoute(platenCenter, platenRadius);
  const deflectorLength = PAPER_ROUTE.seatLength;
  const supportAcross = 16,
    supportAlong = 42,
    supportVertices = (supportAcross + 1) * (supportAlong + 1);
  const restPositions = new Float32Array(supportVertices * 2 * 3);
  const restUVs = new Float32Array(supportVertices * 2 * 2);
  const restIndices = [];
  const supportHalfThickness = 0.014;
  // Paper is .003 each side of its path; metal top is seated .0008 below back.
  const supportOffset = PAPER_ROUTE.thickness + 0.0008 + supportHalfThickness;
  for (let side = 0; side < 2; side++) {
    for (let j = 0; j <= supportAlong; j++) {
      const extension = (j / supportAlong) * deflectorLength;
      const route = paperDrape.sample(extension);
      for (let i = 0; i <= supportAcross; i++) {
        const index = side * supportVertices + j * (supportAcross + 1) + i;
        const point = route.position
          .clone()
          .addScaledVector(
            route.normal,
            -supportOffset +
              (side === 0 ? supportHalfThickness : -supportHalfThickness),
          );
        point.x = (i / supportAcross - 0.5) * 3.08;
        restPositions.set(point.toArray(), index * 3);
        restUVs.set(
          [i / supportAcross, extension / deflectorLength],
          index * 2,
        );
      }
    }
    const offset = side * supportVertices;
    for (let j = 0; j < supportAlong; j++)
      for (let i = 0; i < supportAcross; i++) {
        const a = offset + j * (supportAcross + 1) + i,
          b = a + 1;
        const c = a + supportAcross + 1,
          d = c + 1;
        if (side === 0) restIndices.push(a, b, c, b, d, c);
        else restIndices.push(a, c, b, b, c, d);
      }
  }
  function supportEdge(a, b) {
    restIndices.push(
      a,
      a + supportVertices,
      b,
      b,
      a + supportVertices,
      b + supportVertices,
    );
  }
  for (let i = 0; i < supportAcross; i++) {
    supportEdge(i + 1, i);
    const end = supportAlong * (supportAcross + 1) + i;
    supportEdge(end, end + 1);
  }
  for (let j = 0; j < supportAlong; j++) {
    supportEdge(j * (supportAcross + 1), (j + 1) * (supportAcross + 1));
    supportEdge(
      (j + 1) * (supportAcross + 1) + supportAcross,
      j * (supportAcross + 1) + supportAcross,
    );
  }
  const supportGeometry = new THREE.BufferGeometry();
  supportGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(restPositions, 3),
  );
  supportGeometry.setAttribute("uv", new THREE.BufferAttribute(restUVs, 2));
  supportGeometry.setIndex(restIndices);
  supportGeometry.computeVertexNormals();
  const supportMesh = solid(supportGeometry, iron, [0, 0, 0], paperSupport);
  supportMesh.name = "Solid short curved lower paper deflector";
  supportMesh.userData.paperSupportSurface = true;
  // Two pressure wheels pinch the sheet at its margins above the strike, so
  // the roller never masks the newest letters and no bail crosses their line.
  const pressureExtension = 0.11;
  const pressureRoute = paperDrape.sample(pressureExtension);
  const pressureRadius = 0.066;
  const pressureCenter = pressureRoute.position
    .clone()
    .addScaledVector(
      pressureRoute.normal,
      PAPER_ROUTE.thickness + pressureRadius,
    );
  const pressureWheels = [];
  for (const x of [-1.37, 1.37]) {
    const wheel = cylinder(
      pressureRadius,
      0.11,
      rubber,
      x,
      pressureCenter.y,
      pressureCenter.z,
      carriage,
      24,
    );
    wheel.rotation.z = Math.PI / 2;
    wheel.userData.pressureGuide = true;
    pressureWheels.push(wheel);
    const axle = cylinder(
      0.018,
      0.16,
      brass,
      x,
      pressureCenter.y,
      pressureCenter.z,
      carriage,
      12,
    );
    axle.rotation.z = Math.PI / 2;
    rod(
      [x, 0.91, -2.14],
      [x, pressureCenter.y, pressureCenter.z],
      0.018,
      edge,
      carriage,
    );
  }
  paperSupport.userData.deflectorLength = deflectorLength;
  paperSupport.userData.surfaceGap = 0.0008;
  // Scale ruler behind the strike point: engraved tick geometry, not an image.
  box(3.62, 0.035, 0.13, edge, 0, 0.89, -1.54, carriage, 0.009);
  for (let i = 0; i < 72; i++)
    box(
      0.012,
      0.009,
      i % 5 === 0 ? 0.09 : 0.045,
      rubber,
      -1.72 + i * 0.048,
      0.913,
      -1.54,
      carriage,
      0.001,
    );

  const returnLever = new THREE.Group();
  returnLever.name = "Hinged left carriage-return and line-feed handle";
  returnLever.position.set(-2.03, 1.1, -1.99);
  carriage.add(returnLever);
  cylinder(0.115, 0.1, iron, 0, 0, 0, returnLever, 24);
  screw(0, 0.065, 0, 0.05, returnLever);
  rod([0, 0.02, 0], [-0.19, 0.16, 0.12], 0.04, edge, returnLever, 12);
  rod([-0.19, 0.16, 0.12], [-0.41, 0.39, 0.57], 0.035, edge, returnLever, 12);
  rod([-0.41, 0.39, 0.57], [-0.73, 0.43, 0.69], 0.033, brass, returnLever, 12);
  const handleKnob = solid(
    new THREE.SphereGeometry(0.15, 20, 12),
    rubber,
    [-0.77, 0.44, 0.705],
    returnLever,
  );
  handleKnob.scale.set(1.05, 0.9, 1);
  returnLever.userData.restRotation = returnLever.rotation.clone();
  returnLever.userData.pivot = returnLever.position.clone();
  // Pawl, spring and selector next to the return lever remain visibly separate.
  rod([-2.03, 0.95, -1.78], [-1.9, 1.15, -1.93], 0.025, brass, carriage);
  box(0.13, 0.07, 0.28, iron, -1.92, 1.19, -1.73, carriage, 0.018);
  for (let i = 0; i < 9; i++) {
    const ring = torus(
      0.043,
      0.008,
      edge,
      -2.0 + i * 0.022,
      1.005,
      -1.79,
      carriage,
    );
    ring.rotation.set(0, Math.PI / 2, 0);
  }
  const paperAnchor = new THREE.Group();
  paperAnchor.name = "Carriage-mounted continuous paper anchor";
  carriage.add(paperAnchor);

  // Merge only immobile castings, fasteners and details by material. Moving
  // components retain their own geometry and transformation hierarchy.
  for (const [material, parts] of staticParts) {
    const geometries = parts.map((part) => {
      part.updateMatrix();
      const geometry = part.geometry.clone();
      geometry.applyMatrix4(part.matrix);
      return geometry;
    });
    // All primitives expose normals/UVs, but their index layout differs.
    const flat = geometries.map((geometry) =>
      geometry.index ? geometry.toNonIndexed() : geometry,
    );
    const merged = mergeGeometries(flat, false);
    if (merged) {
      const mesh = solid(merged, material, [0, 0, 0]);
      mesh.name = "Merged stationary casting and fasteners";
    }
    geometries.forEach((geometry) => geometry.dispose());
    flat.forEach((geometry) => geometry.dispose());
    parts.forEach((part) => part.geometry.dispose());
  }
  // A handwheel can contain dozens of flutes and a spool dozens of holes and
  // screws, but they move as one rigid object. Batch their direct geometry,
  // preserving all articulated groups and the individually inspectable slugs.
  const retiredGeometries = new Set();
  function batchRigidChildren(parent) {
    parent.children
      .filter((child) => child.isGroup)
      .forEach(batchRigidChildren);
    const byMaterial = new Map();
    for (const child of parent.children) {
      if (
        !child.isMesh ||
        child.userData.contactSlug ||
        child.userData.paperSupportSurface ||
        child.userData.pressureGuide ||
        Array.isArray(child.material)
      )
        continue;
      if (!byMaterial.has(child.material)) byMaterial.set(child.material, []);
      byMaterial.get(child.material).push(child);
    }
    for (const [material, meshes] of byMaterial) {
      if (meshes.length < 2) continue;
      const copies = meshes.map((mesh) => {
        mesh.updateMatrix();
        let geometry = mesh.geometry.clone();
        geometry.applyMatrix4(mesh.matrix);
        if (geometry.index) {
          const flat = geometry.toNonIndexed();
          geometry.dispose();
          geometry = flat;
        }
        return geometry;
      });
      const geometry = mergeGeometries(copies, false);
      copies.forEach((copy) => copy.dispose());
      if (!geometry) continue;
      for (const mesh of meshes) {
        retiredGeometries.add(mesh.geometry);
        parent.remove(mesh);
      }
      const merged = new THREE.Mesh(geometry, material);
      merged.castShadow = merged.receiveShadow = true;
      merged.name = "Rigid detailed mechanism";
      parent.add(merged);
    }
  }
  batchRigidChildren(group);
  const retainedGeometries = new Set();
  group.traverse((object) => {
    if (object.geometry) retainedGeometries.add(object.geometry);
  });
  retiredGeometries.forEach((geometry) => {
    if (!retainedGeometries.has(geometry)) geometry.dispose();
  });
  group.userData.originalGeometry = true;
  group.userData.physicalKeyCount = allPhysicalKeys.length;
  group.userData.physicalTypebarCount = printable.length;
  return {
    group,
    keys,
    typebars,
    carriage,
    platen,
    returnLever,
    spools,
    ribbonLift,
    paperAnchor,
    paperSupport,
    supportMesh,
    pressureWheels,
    printPoint,
    platenCenter,
    platenRadius,
    allPhysicalKeys,
    ownedMaterials,
    ownedTextures,
    dispose() {
      const geometries = new Set();
      group.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
      });
      geometries.forEach((geometry) => geometry.dispose());
      ownedTextures.forEach((texture) => texture.dispose());
      ownedMaterials.forEach((material) => material.dispose());
    },
  };
}
