import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function paintedTexture(kind, size = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const next = seeded(kind === "brick" ? 1756 : kind === "floor" ? 3837 : 871);
  const palette =
    kind === "brick"
      ? [82, 64, 47]
      : kind === "floor"
        ? [48, 42, 31]
        : [42, 40, 31];
  ctx.fillStyle = `rgb(${palette.join(",")})`;
  ctx.fillRect(0, 0, size, size);
  // Large mineral blooms establish stains before the fine grain is applied.
  for (let i = 0; i < 70; i++) {
    const x = next() * size;
    const y = next() * size;
    const radius = 8 + next() * 90;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(
      0,
      `rgba(${next() < 0.48 ? "5, 7, 4" : "130, 109, 73"},${0.07 + next() * 0.22})`,
    );
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const image = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const fleck = (next() - 0.5) * (kind === "brick" ? 22 : 11);
    image.data[i] += fleck;
    image.data[i + 1] += fleck;
    image.data[i + 2] += fleck;
  }
  ctx.putImageData(image, 0, 0);
  if (kind === "floor") {
    // Buried, fractured stone and packed dust avoid a clean repeating tile grid.
    for (let i = 0; i < 480; i++) {
      const x = next() * size;
      const y = next() * size;
      const radius = 1 + next() * 7;
      ctx.fillStyle = `rgba(${next() < 0.55 ? "11, 10, 7" : "109, 92, 59"}, ${0.06 + next() * 0.17})`;
      ctx.beginPath();
      ctx.ellipse(
        x,
        y,
        radius * (1 + next()),
        radius * 0.6,
        next() * 3,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    for (let crack = 0; crack < 29; crack++) {
      let x = next() * size;
      let y = next() * size;
      let direction = next() * Math.PI * 2;
      ctx.strokeStyle = `rgba(8, 8, 5, ${0.32 + next() * 0.35})`;
      ctx.lineWidth = 0.45 + next() * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let segment = 0; segment < 5 + next() * 8; segment++) {
        direction += (next() - 0.5) * 1.4;
        const length = 5 + next() * 22;
        x += Math.cos(direction) * length;
        y += Math.sin(direction) * length;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (kind === "plaster") {
    for (let i = 0; i < 9; i++) {
      const x = next() * size;
      let y = next() * size * 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      let drift = x;
      while (y < size) {
        y += 12 + next() * 30;
        drift += (next() - 0.5) * 18;
        ctx.lineTo(drift, y);
      }
      ctx.strokeStyle = "rgba(8, 9, 7, 0.4)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

/** A fully modeled basement. The reference photographs are never scene plates. */
export function createPhysicalRoom(materials) {
  const group = new THREE.Group();
  group.name = "Original modeled basement";
  const deskHeight = 3.5;
  const next = seeded(19276);
  const batches = new Map();
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);

  const timber = materials.wood.clone();
  timber.name = "Basement timber / beams and split planks";
  timber.color.set("#c8bdab");
  const mortar = new THREE.MeshStandardMaterial({
    color: "#24271f",
    roughness: 1,
  });
  const brickMap = paintedTexture("brick");
  const brickMaterial = new THREE.MeshStandardMaterial({
    name: "Basement masonry / irregular chipped stone",
    map: brickMap,
    roughness: 1,
    bumpMap: brickMap,
    bumpScale: 0.018,
  });
  const plasterMap = paintedTexture("plaster");
  plasterMap.repeat.set(3, 1.5);
  const plaster = new THREE.MeshStandardMaterial({
    name: "Basement plaster / damp backing",
    map: plasterMap,
    roughness: 1,
    bumpMap: plasterMap,
    bumpScale: 0.022,
  });
  const floorMap = paintedTexture("floor");
  floorMap.repeat.set(5, 10);
  const floorMaterial = new THREE.MeshStandardMaterial({
    name: "Basement floor / fractured stone and dirt",
    map: floorMap,
    roughness: 1,
    bumpMap: floorMap,
    bumpScale: 0.035,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: "#27251c",
    metalness: 0.7,
    roughness: 0.8,
  });
  const dustyGlass = new THREE.MeshStandardMaterial({
    color: "#24231b",
    roughness: 0.72,
    metalness: 0.1,
  });

  // The authored wood tile's grain runs along U. Derive UVs in the local
  // piece's long direction before transforming it, with world-sized repeats.
  // A twenty-metre joist must not stretch one square texture over every face.
  function timberUV(geometry) {
    geometry.computeBoundingBox();
    const dimensions = geometry.boundingBox
      .getSize(new THREE.Vector3())
      .toArray();
    const longAxis = dimensions.indexOf(Math.max(...dimensions));
    const crossAxes = [0, 1, 2].filter((axis) => axis !== longAxis);
    const positions = geometry.attributes.position;
    const normals = geometry.attributes.normal;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < positions.count; i++) {
      const p = [positions.getX(i), positions.getY(i), positions.getZ(i)];
      const n = [
        Math.abs(normals.getX(i)),
        Math.abs(normals.getY(i)),
        Math.abs(normals.getZ(i)),
      ];
      const faceAxis = n.indexOf(Math.max(...n));
      if (faceAxis === longAxis)
        uv.setXY(i, p[crossAxes[0]] / 0.8, p[crossAxes[1]] / 0.8);
      else {
        const transverse =
          crossAxes.find((axis) => axis !== faceAxis) ?? crossAxes[0];
        uv.setXY(i, p[longAxis] / 3.2, p[transverse] / 0.7);
      }
    }
  }
  function batch(geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) {
    if (material === timber || material === materials.wood) timberUV(geometry);
    position.set(x, y, z);
    quaternion.setFromEuler(new THREE.Euler(rx, ry, rz));
    matrix.compose(position, quaternion, scale);
    geometry.applyMatrix4(matrix);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry);
  }
  function box(w, h, d, material, x, y, z, rx = 0, ry = 0, rz = 0) {
    batch(new THREE.BoxGeometry(w, h, d), material, x, y, z, rx, ry, rz);
  }
  function cylinder(
    radius,
    length,
    material,
    x,
    y,
    z,
    rx = 0,
    ry = 0,
    rz = 0,
    radial = 12,
  ) {
    batch(
      new THREE.CylinderGeometry(radius, radius, length, radial),
      material,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
  }
  function rod(a, b, radius, material, radial = 10) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const delta = to.clone().sub(from);
    const geometry = new THREE.CylinderGeometry(
      radius,
      radius,
      delta.length(),
      radial,
    );
    const transform = new THREE.Matrix4().compose(
      from.add(to).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        delta.normalize(),
      ),
      new THREE.Vector3(1, 1, 1),
    );
    geometry.applyMatrix4(transform);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry);
  }

  const endGrain = materials.wood.clone();
  endGrain.name = "Basement timber / exposed broken fibers";
  endGrain.color.set("#c2ac81");
  function agedBeam(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, damage = 1) {
    const geometry = new RoundedBoxGeometry(
      w,
      h,
      d,
      3,
      Math.min(w, h, d) * 0.075,
    );
    const positions = geometry.attributes.position;
    const longAxis = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
    const phase = next() * 30;
    for (let i = 0; i < positions.count; i++) {
      let px = positions.getX(i),
        py = positions.getY(i),
        pz = positions.getZ(i);
      const along = longAxis === 0 ? px : longAxis === 1 ? py : pz;
      const drift = Math.sin(along * 2.2 + phase) * 0.008;
      // V-shaped splits are recessed actual vertices, with soft rounded arrises.
      if (longAxis === 1) {
        if (px < -w * 0.25)
          px +=
            Math.max(
              0,
              1 -
                Math.abs(pz + Math.sin(py * 1.6 + phase) * 0.018) / (d * 0.19),
            ) *
            0.1 *
            damage;
        px += Math.sin(py * 1.1 + phase) * 0.013;
        pz += drift;
      } else if (longAxis === 2) {
        if (py < -h * 0.22)
          py +=
            Math.max(
              0,
              1 - Math.abs(px + Math.sin(pz * 1.8 + phase) * 0.02) / (w * 0.23),
            ) *
            0.065 *
            damage;
        px += drift;
        py += Math.sin(pz * 1.4 + phase) * 0.009;
      } else {
        if (py < -h * 0.22)
          py +=
            Math.max(
              0,
              1 - Math.abs(pz + Math.sin(px * 1.8 + phase) * 0.02) / (d * 0.23),
            ) *
            0.07 *
            damage;
        py += Math.sin(px * 1.2 + phase) * 0.009;
        pz += drift;
      }
      positions.setXYZ(i, px, py, pz);
    }
    geometry.computeVertexNormals();
    batch(geometry, timber, x, y, z, rx, ry, rz);
  }
  function bolt(x, y, z, axis = "y", radius = 0.045) {
    cylinder(
      radius * 1.45,
      0.013,
      darkMetal,
      x,
      y,
      z,
      axis === "z" ? Math.PI / 2 : 0,
      0,
      axis === "x" ? Math.PI / 2 : 0,
      12,
    );
    cylinder(
      radius,
      0.035,
      materials.iron,
      x,
      y + (axis === "y" ? 0.018 : 0),
      z,
      axis === "z" ? Math.PI / 2 : 0,
      0,
      axis === "x" ? Math.PI / 2 : 0,
      6,
    );
  }
  function bentPipe(points, radius, material = darkMetal) {
    const path = new THREE.CatmullRomCurve3(
      points.map((point) => new THREE.Vector3(...point)),
      false,
      "centripetal",
    );
    batch(
      new THREE.TubeGeometry(
        path,
        Math.max(20, points.length * 12),
        radius,
        14,
        false,
      ),
      material,
      0,
      0,
      0,
    );
  }

  // Room shell, with real recessed masonry rather than a flattened wall image.
  // The earth is a continuous irregular relief, not a polished flat plane.
  // Depressed erosion channels collect dust, with crusted ridges at several
  // scales catching small grazing highlights under the hanging lamp.
  const earth = new THREE.PlaneGeometry(21.2, 40.2, 156, 240);
  earth.rotateX(-Math.PI / 2);
  const earthPositions = earth.attributes.position;
  for (let i = 0; i < earthPositions.count; i++) {
    const x = earthPositions.getX(i),
      z = earthPositions.getZ(i);
    const crust =
      Math.sin(x * 7.3 + Math.sin(z * 3.1)) * Math.sin(z * 6.4 + x * 2.7);
    const split = Math.pow(
      Math.max(
        0,
        1 - Math.abs(Math.sin(x * 2.6 + Math.sin(z * 2.1) * 1.5)) / 0.19,
      ),
      2,
    );
    const terrain =
      Math.sin(x * 1.17 + z * 0.33) * 0.035 +
      Math.sin(z * 1.8 - x * 0.8) * 0.021;
    earthPositions.setY(i, -0.035 + terrain + crust * 0.021 - split * 0.029);
  }
  earth.computeVertexNormals();
  batch(earth, floorMaterial, 0, 0, 10);
  box(0.2, 10.1, 40, mortar, -10.58, 5, 10);
  box(21.3, 10.2, 0.24, plaster, 0, 5, -10.2);
  // Five softened stone profiles are laid in irregular widths and coursing.
  // Each row follows its own settled line, rather than stamping a uniform grid.
  const stoneVariants = Array.from({ length: 5 }, (_, variant) => {
    const geometry = new RoundedBoxGeometry(
      0.32 + variant * 0.014,
      0.49 + (variant % 3) * 0.021,
      1.1 + (variant % 2) * 0.045,
      2,
      0.062,
    );
    const vertices = geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i),
        y = vertices.getY(i),
        z = vertices.getZ(i);
      const chip =
        Math.max(0, x) * Math.max(0, Math.sin(y * 37 + z * 19 + variant * 3.7));
      vertices.setXYZ(
        i,
        x + Math.sin(y * 29 + z * 17 + variant) * 0.012 - chip * 0.12,
        y + Math.sin(z * 24 + x * 21 + variant * 7) * 0.007,
        z + Math.sin(y * 31 + x * 19 + variant * 5) * 0.01,
      );
    }
    geometry.computeVertexNormals();
    return geometry;
  });
  const stonesByVariant = Array.from({ length: 5 }, () => []);
  let courseY = 0.015;
  for (let row = 0; courseY < 9.98; row++) {
    const courseHeight = Math.min(10.04 - courseY, 0.43 + next() * 0.2);
    let stoneZ = -10.55 - next() * 0.65;
    for (let column = 0; stoneZ < 30.1; column++) {
      const span = 0.74 + next() * 0.76;
      const variant = Math.floor(next() * 5);
      const recession = (row * 17 + column * 11) % 37 === 6 ? -0.13 : 0;
      const stonePosition = new THREE.Vector3(
        -10.38 + next() * 0.05 + recession,
        courseY +
          courseHeight / 2 +
          Math.sin(stoneZ * 0.23 + row * 0.7) * 0.023,
        stoneZ + span / 2,
      );
      const rotation = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          (next() - 0.5) * 0.025,
          (next() - 0.5) * 0.04,
          (next() - 0.5) * 0.018,
        ),
      );
      const transform = new THREE.Matrix4().compose(
        stonePosition,
        rotation,
        new THREE.Vector3(
          0.86 + next() * 0.16,
          (courseHeight - 0.028) / (0.49 + (variant % 3) * 0.021),
          (span - 0.025) / (1.1 + (variant % 2) * 0.045),
        ),
      );
      // Low mineral variation plus coherent rising damp patches, not alternating
      // every-brick contrast. Selected blocks sit deeper within broken joints.
      const dampness =
        row < 5
          ? Math.max(0, Math.sin(column * 0.74 + row * 0.35)) *
            (1 - row / 6) *
            0.14
          : 0;
      const variation = 0.88 + next() * 0.1 - dampness;
      stonesByVariant[variant].push({
        transform,
        color: new THREE.Color().setRGB(
          variation,
          variation * (0.96 + next() * 0.035),
          variation * (0.91 + next() * 0.035),
        ),
      });
      stoneZ += span;
    }
    courseY += courseHeight;
  }
  stonesByVariant.forEach((stones, variant) => {
    const mesh = new THREE.InstancedMesh(
      stoneVariants[variant],
      brickMaterial,
      stones.length,
    );
    mesh.name = `Eroded relief stone variant ${variant + 1}`;
    stones.forEach(({ transform, color }, index) => {
      mesh.setMatrixAt(index, transform);
      mesh.setColorAt(index, color);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });

  // Right wall: irregular wide planks with split faces, stepped broken ends
  // and a few actual missing boards exposing the dark structure behind them.
  box(0.15, 9.9, 40.3, mortar, 10.65, 5, 10);
  let wallIndex = 0;
  for (let z = -9.8; z < 30.1; z += 0.84) {
    const gap = wallIndex % 17 === 6 || wallIndex % 23 === 13;
    const width = 0.76 + next() * 0.065;
    const height = 9.7 + next() * 0.25;
    if (gap) {
      agedBeam(
        0.21,
        1.05 + next() * 0.65,
        width * 0.55,
        10.44,
        9.15,
        z,
        0,
        0,
        0,
        1.4,
      );
      agedBeam(
        0.21,
        0.65 + next() * 0.8,
        width * 0.65,
        10.44,
        0.45,
        z,
        0,
        0,
        0,
        1.4,
      );
      for (let shard = 0; shard < 3; shard++)
        box(
          0.08,
          0.3 + next() * 0.7,
          0.04 + next() * 0.06,
          endGrain,
          10.34,
          8.5 + next() * 0.6,
          z + (next() - 0.5) * width,
          0,
          0,
          (next() - 0.5) * 0.1,
        );
    } else
      agedBeam(
        0.22,
        height,
        width,
        10.47 + next() * 0.04,
        height / 2,
        z,
        (next() - 0.5) * 0.006,
        0,
        (next() - 0.5) * 0.008,
        1.2,
      );
    for (const y of [1.15, 4.85, 8.9])
      bolt(10.325, y + (next() - 0.5) * 0.1, z, "x", 0.025);
    wallIndex++;
  }
  for (const y of [0.62, 4.9, 9.36])
    agedBeam(0.31, 0.27, 40.4, 10.15, y, 10, 0, 0, 0, 1.4);
  for (const z of [-8.7, -1.4, 6.1, 13.6, 21.1, 28.6]) {
    agedBeam(0.41, 10, 0.46, 10.0, 5, z, 0, 0, 0, 1.6);
    for (const y of [0.7, 4.9, 9.3]) bolt(9.77, y, z, "x", 0.052);
  }
  // Dark rear uprights frame stained and flaking plaster, rather than a blank
  // perfectly flat wall. Raised islands have broken edges and curled lips.
  for (const x of [-6.1, 5.8])
    agedBeam(0.4, 9.65, 0.37, x, 4.83, -9.87, 0, 0, 0, 1.5);
  const oldPlaster = plaster.clone();
  oldPlaster.name = "Basement plaster / peeling mineral edges";
  oldPlaster.color.set("#f4eee2");
  const damp = plaster.clone();
  damp.name = "Basement plaster / rising damp";
  damp.color.set("#cfcebc");
  damp.roughness = 1;
  // Use the mottled backing map on damp as well. Close mineral colors and tiny
  // edge flakes avoid the former solid-black polygon cutouts under raking light.
  function plasterChip(cx, cy, radius, material, depth = 0.009) {
    const shape = new THREE.Shape();
    const outline = [];
    const segments = depth <= 0.005 ? 7 : 22;
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const r = radius * (0.77 + next() * 0.23);
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r * 0.72;
      outline.push([px, py]);
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();
    batch(
      new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: depth > 0.005,
        bevelSize: 0.004,
        bevelThickness: 0.003,
        bevelSegments: 1,
      }),
      material,
      0,
      0,
      -10.054,
    );
    return outline;
  }
  for (let patch = 0; patch < 30; patch++) {
    const cx = -9 + next() * 18,
      cy = 0.6 + next() * 8.4;
    const radius = 0.19 + next() * 0.53;
    const outline = plasterChip(cx, cy, radius, patch % 5 ? oldPlaster : damp);
    for (let flake = 0; flake < 5; flake++) {
      const [px, py] = outline[Math.floor(next() * outline.length)];
      plasterChip(
        px + (next() - 0.5) * 0.08,
        py + (next() - 0.5) * 0.08,
        0.025 + next() * 0.065,
        oldPlaster,
        0.005,
      );
    }
  }
  // Smaller mottled patches fragment the damp edge as it rises from the floor;
  // no continuous angular black silhouette covers the backing plaster.
  for (let patch = 0; patch < 42; patch++) {
    const x = -9.8 + next() * 19.6;
    const y = 0.18 + next() * next() * 1.6;
    plasterChip(x, y, 0.17 + next() * 0.25, damp, 0.005);
  }

  // Tight ranks of individual joists, gouged long beams, visible hangers and
  // old nail heads establish the low heavy ceiling seen in the reference.
  for (let x = -10.1; x <= 10.1; x += 0.82)
    agedBeam(0.8, 0.13, 40.5, x, 10.08, 10, 0, 0, 0, 0.4);
  for (let z = -9.0; z < 31; z += 2.12 + next() * 0.23) {
    agedBeam(21.1, 0.28, 0.18, 0, 9.82, z, 0, 0, 0, 0.85);
    for (const x of [-7.5, -0.12, 7.6]) {
      box(0.38, 0.025, 0.32, darkMetal, x, 9.65, z);
      bolt(x - 0.09, 9.61, z - 0.07, "y", 0.034);
      bolt(x + 0.09, 9.61, z + 0.07, "y", 0.034);
    }
  }
  for (const x of [-7.5, -0.12, 7.6])
    agedBeam(0.42, 0.51, 40.7, x, 9.48, 10, 0, 0, 0, 1.6);
  // A large iron service pipe dominates the ceiling on the right. Bent elbows,
  // flange plates, clamps and hex bolts are all volumetric rather than lines.
  bentPipe(
    [
      [6.55, 9.13, 30],
      [6.55, 9.13, 1.0],
      [6.55, 9.13, -2.4],
      [6.55, 8.95, -3.25],
      [6.55, 8.4, -3.6],
      [6.55, 7.9, -3.6],
      [7.2, 7.65, -3.6],
      [10.4, 7.65, -3.6],
    ],
    0.24,
  );
  for (const z of [-1.1, 4.4, 10.0, 16.0, 23.0, 28.5]) {
    cylinder(0.32, 0.13, materials.iron, 6.55, 9.13, z, Math.PI / 2, 0, 0, 20);
    for (let boltIndex = 0; boltIndex < 8; boltIndex++) {
      const angle = (boltIndex / 8) * Math.PI * 2;
      bolt(
        6.55 + Math.cos(angle) * 0.287,
        9.13 + Math.sin(angle) * 0.287,
        z + 0.08,
        "z",
        0.029,
      );
    }
    rod([6.55, 9.4, z], [6.55, 9.8, z], 0.035, darkMetal);
  }
  bentPipe(
    [
      [8.3, 9.0, 30],
      [8.3, 9.0, -6.3],
      [8.3, 8.85, -7.0],
      [8.3, 8.25, -7.2],
      [8.3, 6.4, -7.2],
    ],
    0.115,
  );
  for (let z = -6; z < 30; z += 3.4) {
    cylinder(0.151, 0.1, materials.edge, 8.3, 9.0, z, Math.PI / 2, 0, 0, 14);
    rod([8.3, 9.1, z], [8.3, 9.75, z], 0.02, darkMetal);
  }
  bentPipe(
    [
      [-10.2, 8.7, 20],
      [-10.2, 8.7, -6.5],
      [-10.2, 8.5, -7.25],
      [-9.7, 8.1, -7.55],
      [-7.3, 8.1, -7.55],
      [-7.0, 7.8, -7.55],
      [-7.0, 0.7, -7.55],
    ],
    0.09,
  );
  for (const y of [1.2, 4.1, 7.2])
    box(0.3, 0.09, 0.2, materials.edge, -7.0, y, -7.47);

  // A full-height writing table has slender worn legs and shallow aprons.
  // Broad planed boards show slight cupping and a few softened losses, without
  // turning their outer edge into a jagged silhouette.
  function warpedPlank(index) {
    const width = 7.16 + next() * 0.045;
    const depth = 0.777 + next() * 0.007;
    const outline = new THREE.Shape();
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const x = -width / 2 + (i / steps) * width;
      const chip = (i % 19 === 2 ? 0.021 : 0.003) * next();
      const z = -depth / 2 + Math.sin(i * 0.87 + index) * 0.005 + chip;
      if (i === 0) outline.moveTo(x + next() * 0.018, z);
      else outline.lineTo(x, z);
    }
    for (let i = 0; i < 7; i++)
      outline.lineTo(width / 2 - next() * 0.022, -depth / 2 + (i / 6) * depth);
    for (let i = steps; i >= 0; i--)
      outline.lineTo(
        -width / 2 + (i / steps) * width,
        depth / 2 +
          Math.sin(i * 0.73 + index) * 0.005 -
          (i % 21 === 4 ? next() * 0.019 : 0),
      );
    for (let i = 6; i >= 0; i--)
      outline.lineTo(-width / 2 + next() * 0.025, -depth / 2 + (i / 6) * depth);
    outline.closePath();
    const geometry = new THREE.ExtrudeGeometry(outline, {
      depth: 0.158 + next() * 0.008,
      bevelEnabled: true,
      bevelSize: 0.013,
      bevelThickness: 0.009,
      bevelSegments: 2,
      curveSegments: 1,
    });
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getY(i);
      const outer = Math.min(1, Math.pow(Math.abs(x) / 3.0, 2));
      const warp =
        outer * (Math.sin(x * 0.53 + index * 2.4) * 0.009 + z * 0.009);
      positions.setZ(i, positions.getZ(i) - warp);
    }
    geometry.computeVertexNormals();
    batch(
      geometry,
      materials.wood,
      (next() - 0.5) * 0.012,
      deskHeight + Math.sin(index * 3.1) * 0.003,
      -2.5 + index * 0.8,
      Math.PI / 2,
      0,
      0,
    );
    // Only a few fine exposed end fibers survive along the old tabletop.
    for (const side of [-1, 1]) {
      for (let fiber = 0; fiber < (index % 3 ? 0 : 2); fiber++) {
        const z = -2.5 + index * 0.8 + (next() - 0.5) * depth;
        const x = side * (width / 2 - 0.012);
        rod(
          [x, deskHeight - 0.08, z],
          [
            x + side * (0.012 + next() * 0.028),
            deskHeight - 0.06 + next() * 0.025,
            z + (next() - 0.5) * 0.02,
          ],
          0.004 + next() * 0.003,
          timber,
          4,
        );
      }
    }
  }
  for (let plank = 0; plank < 6; plank++) warpedPlank(plank);
  for (const x of [-3, 3]) {
    for (const z of [-2.35, 1.35]) {
      const leg = new RoundedBoxGeometry(0.205, 3.31, 0.205, 3, 0.016);
      const p = leg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const taper = 0.83 + ((p.getY(i) + 1.655) / 3.31) * 0.17;
        p.setX(i, p.getX(i) * taper);
        p.setZ(i, p.getZ(i) * taper);
      }
      leg.computeVertexNormals();
      batch(
        leg,
        materials.wood,
        x,
        1.655,
        z,
        0.004 * (z > 0 ? 1 : -1),
        0,
        0.005 * (x > 0 ? -1 : 1),
      );
      for (const y of [3.03, 3.2])
        cylinder(
          0.035,
          0.03,
          materials.edge,
          x,
          y,
          z + 0.108,
          Math.PI / 2,
          0,
          0,
          8,
        );
    }
    agedBeam(0.12, 0.25, 3.82, x, 3.23, -0.5, 0, 0, 0, 0.2);
    box(0.085, 0.085, 3.65, materials.wood, x, 0.54, -0.5);
  }
  agedBeam(6.0, 0.25, 0.12, 0, 3.23, 1.4, 0, 0, 0, 0.2);
  agedBeam(6.0, 0.25, 0.12, 0, 3.23, -2.4, 0, 0, 0, 0.2);

  // Large forgotten manuscript leaves overlap in thick, torn layers. Their
  // stains and faint fragments of ink are authored procedurally; no reference
  // photograph is sampled. Machine keys and its elevated live page stay clear.
  function archiveMap(variant) {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const random = seeded(3351 + variant * 547);
    const base = [
      [151, 128, 91],
      [143, 119, 83],
      [158, 134, 96],
      [137, 114, 80],
    ][variant];
    ctx.fillStyle = `rgb(${base.join(",")})`;
    ctx.fillRect(0, 0, size, size);
    for (let stain = 0; stain < 48; stain++) {
      const x = random() * size;
      const y = random() * size;
      const radius = 7 + random() * 100;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(49, 35, 17, ${0.025 + random() * 0.09})`);
      gradient.addColorStop(0.55, "rgba(63, 45, 22, .035)");
      gradient.addColorStop(1, "rgba(66, 35, 9, 0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    const edge = ctx.createLinearGradient(0, 0, size, 0);
    edge.addColorStop(0, "rgba(40, 20, 5, .52)");
    edge.addColorStop(0.06, "rgba(56, 31, 9, .10)");
    edge.addColorStop(0.17, "rgba(66, 37, 12, 0)");
    edge.addColorStop(0.84, "rgba(66, 37, 12, 0)");
    edge.addColorStop(0.96, "rgba(52, 27, 7, .14)");
    edge.addColorStop(1, "rgba(40, 20, 5, .47)");
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, size, size);
    // Broken typewritten fragments, not legible dialogue or story content.
    ctx.fillStyle = "rgba(31, 21, 10, .31)";
    for (let line = 0; line < 24; line++) {
      const length = 18 + Math.floor(random() * 31);
      for (let letter = 0; letter < length; letter++) {
        if (random() < 0.18) continue;
        const x = 38 + letter * 8.7;
        const y = 48 + line * 16 + (random() - 0.5) * 1.6;
        ctx.fillRect(x, y, 3.4 + random() * 1.5, 1.8 + random() * 2.5);
        if (random() > 0.45) ctx.fillRect(x + 1, y - 2, 1, 5);
      }
    }
    for (let fox = 0; fox < 170; fox++) {
      ctx.fillStyle = `rgba(54, 30, 8, ${0.06 + random() * 0.14})`;
      ctx.beginPath();
      ctx.ellipse(
        random() * size,
        random() * size,
        0.4 + random() * 2.5,
        0.5 + random() * 1.6,
        random() * 3,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    // A faint liquid ring and one old fold vary between the four leaves.
    ctx.strokeStyle = "rgba(52, 27, 8, .12)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(
      150 + variant * 38,
      280 - variant * 39,
      52,
      47,
      0.3,
      0.2,
      Math.PI * 1.84,
    );
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(43, 24, 7, .16)";
    ctx.beginPath();
    ctx.moveTo(280 + variant * 21, 0);
    ctx.lineTo(272 + variant * 21, size);
    ctx.stroke();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
  const archiveMaterials = Array.from(
    { length: 4 },
    (_, variant) =>
      new THREE.MeshStandardMaterial({
        name: `Stained manuscript leaf ${variant + 1}`,
        map: archiveMap(variant),
        roughness: 1,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
  );
  function scrap(w, d, x, z, angle, lift = 0, variant = 0, curl = 0.018) {
    const geometry = new THREE.PlaneGeometry(w, d, 12, 10);
    const positions = geometry.attributes.position;
    const fold = next() > 0.5 ? 1 : -1;
    for (let i = 0; i < positions.count; i++) {
      const px = positions.getX(i);
      const py = positions.getY(i);
      const u = px / w + 0.5;
      const v = py / d + 0.5;
      const edge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2;
      const corner =
        Math.pow(Math.max(0, fold > 0 ? u - 0.58 : 0.42 - u), 2) *
        Math.pow(Math.max(0, v - 0.38), 2) *
        22;
      const foldHeight = Math.abs(px * 0.1 + py * 0.075) * 0.018;
      const height =
        Math.pow(edge, 8) * (0.002 + next() * 0.005) +
        corner * curl +
        foldHeight +
        Math.sin(px * 4 + py * 3) * 0.002;
      positions.setZ(i, height);
      if (edge > 0.98)
        positions.setXY(
          i,
          px + (next() - 0.5) * 0.012,
          py + (next() - 0.5) * 0.016 - (i % 29 === 0 ? 0.018 : 0),
        );
    }
    geometry.computeVertexNormals();
    batch(
      geometry,
      archiveMaterials[variant % archiveMaterials.length],
      x,
      deskHeight + 0.014 + lift,
      z,
      -Math.PI / 2,
      0,
      angle,
    );
  }
  // Four broad bottom leaves peek out from beneath the iron frame.
  for (let i = 0; i < 4; i++)
    scrap(
      1.5 + next() * 0.25,
      1.2 + next() * 0.23,
      (i % 2 ? 1 : -1) * 0.7,
      i < 2 ? 0.3 : -1.2,
      (next() - 0.5) * 0.24,
      0,
      i,
      0.008,
    );
  // Thin overlapping leaves lie mostly flat. Only one or two corners rise
  // gently; there are no repeated peaks of stiff, sculpted paper.
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? -1 : 1;
    scrap(
      1.2 + next() * 0.3,
      0.96 + next() * 0.25,
      side * (2.3 + next() * 0.3),
      -2.08 + (Math.floor(i / 2) / 5) * 3.12 + (next() - 0.5) * 0.14,
      (next() - 0.5) * 0.3,
      0.005 + i * 0.0007,
      i,
      i === 5 || i === 8 ? 0.025 : 0.008 + next() * 0.006,
    );
  }
  for (let i = 0; i < 7; i++)
    scrap(
      1.12 + next() * 0.25,
      0.55 + next() * 0.18,
      -2.7 + (i / 6) * 5.4 + (next() - 0.5) * 0.14,
      1.48 + (next() - 0.5) * 0.12,
      (next() - 0.5) * 0.3,
      0.007 + i * 0.0008,
      i + 1,
      0.013,
    );
  for (let i = 0; i < 4; i++)
    scrap(
      1.28 + next() * 0.25,
      0.62 + next() * 0.14,
      -2.5 + (i / 3) * 5,
      -2.42 + (next() - 0.5) * 0.08,
      (next() - 0.5) * 0.22,
      0.006 + i * 0.001,
      i + 2,
      0.012,
    );

  // Old chair on the back side of the table, with a recognizable open back.
  const chairZ = -5.3;
  box(1.9, 0.16, 1.72, materials.wood, 0, 2.0, chairZ);
  for (const x of [-0.77, 0.77]) {
    agedBeam(
      0.135,
      4.78,
      0.135,
      x,
      2.39,
      chairZ - 0.69,
      0.027,
      0,
      x * 0.012,
      0.15,
    );
    agedBeam(
      0.14,
      1.95,
      0.14,
      x,
      0.975,
      chairZ + 0.66,
      -0.025,
      0,
      -x * 0.017,
      0.15,
    );
    box(0.1, 0.1, 1.35, timber, x, 0.7, chairZ);
  }
  agedBeam(1.73, 0.2, 0.17, 0, 4.65, chairZ - 0.75, 0, 0, 0, 0.2);
  agedBeam(1.65, 0.13, 0.14, 0, 3.3, chairZ - 0.73, 0, 0, 0, 0.2);
  for (const x of [-0.39, 0, 0.39])
    rod([x, 3.35, chairZ - 0.73], [x, 4.55, chairZ - 0.75], 0.037, timber);
  box(1.52, 0.1, 0.1, timber, 0, 0.7, chairZ + 0.66);

  // Detailed shelves, archive cabinets, additional furniture, portrait and
  // electrical fittings are supplied by the separate original room-relics model.

  // Floor corners collect broken flakes, fallen plaster and old wood chips.
  const debrisMaterial = new THREE.MeshStandardMaterial({
    name: "Dust-darkened plaster and floor rubble",
    color: "#393327",
    roughness: 1,
    map: floorMap,
  });
  for (let i = 0; i < 105; i++) {
    const side = i % 2 ? -1 : 1;
    const x = side * (5.0 + next() * 5.0);
    const z = -8.8 + next() * 19;
    const radius = 0.025 + next() * next() * 0.17;
    const flake = new THREE.IcosahedronGeometry(radius, 0);
    flake.scale(1.5 + next(), 0.14 + next() * 0.32, 0.6 + next());
    batch(flake, debrisMaterial, x, radius * 0.12, z, next(), next(), next());
  }
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? -1 : 1;
    box(
      0.035 + next() * 0.06,
      0.025,
      0.4 + next() * 0.8,
      timber,
      side * (5.8 + next() * 3.1),
      0.025,
      -5.5 + next() * 10,
      0,
      next() * 3,
      0,
    );
  }

  // Hanging Edison bulb: true glass envelope, socket and two fine wire filaments.
  const bulb = new THREE.Group();
  bulb.name = "Bare hanging filament bulb";
  bulb.position.set(0, 8.5, -0.6);
  const bulbDark = new THREE.MeshStandardMaterial({
    color: "#28241c",
    metalness: 0.72,
    roughness: 0.58,
  });
  const socket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.105, 0.105, 0.27, 16),
    bulbDark,
  );
  socket.position.y = 0.27;
  bulb.add(socket);
  const bulbGlass = new THREE.MeshPhysicalMaterial({
    color: "#b5a18a",
    roughness: 0.18,
    // A thin, dusty envelope reveals the wires without a frosted white bloom.
    transmission: 0,
    transparent: true,
    opacity: 0.1,
    thickness: 0.025,
    ior: 1.47,
    metalness: 0,
    specularIntensity: 0.35,
    side: THREE.FrontSide,
    depthWrite: false,
  });
  const profile = [
    new THREE.Vector2(0.08, 0.19),
    new THREE.Vector2(0.09, 0.08),
    new THREE.Vector2(0.14, -0.02),
    new THREE.Vector2(0.21, -0.16),
    new THREE.Vector2(0.22, -0.28),
    new THREE.Vector2(0.17, -0.4),
    new THREE.Vector2(0.06, -0.47),
    new THREE.Vector2(0, -0.48),
  ];
  const envelope = new THREE.Mesh(
    // Lathe profiles ascend from bottom to neck so the exterior normals face
    // out. Inward normals let the internal point light flood the whole glass.
    new THREE.LatheGeometry(profile.toReversed(), 24),
    bulbGlass,
  );
  bulb.add(envelope);
  const filamentMaterial = new THREE.MeshStandardMaterial({
    color: "#ffca6f",
    emissive: "#ff9e38",
    emissiveIntensity: 5,
    roughness: 1,
    toneMapped: false,
  });
  const filament = new THREE.Group();
  filament.name = "Two luminous filament wires";
  filament.material = filamentMaterial;
  for (const x of [-0.047, 0.047]) {
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 0.06, 0),
      new THREE.Vector3(x * 1.25, -0.09, 0.006),
      new THREE.Vector3(x * 1.1, -0.26, 0.007),
      new THREE.Vector3(x * 0.6, -0.33, 0),
    ]);
    filament.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(path, 14, 0.006, 5, false),
        filamentMaterial,
      ),
    );
  }
  bulb.add(filament);
  const internal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.017, 0.3, 8),
    dustyGlass,
  );
  internal.position.y = -0.07;
  bulb.add(internal);
  group.add(bulb);
  rod([0, 8.9, -0.6], [0, 9.7, -0.6], 0.022, darkMetal);
  for (let i = 0; i < 5; i++) {
    const thread = new THREE.TorusGeometry(0.106, 0.009, 4, 16);
    batch(thread, materials.edge, 0, 8.66 + i * 0.035, -0.6, Math.PI / 2);
  }
  const lamp = new THREE.PointLight("#ffc57f", 130, 35, 2);
  lamp.name = "Flickering tungsten key light";
  lamp.position.set(0, 8.16, -0.6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.camera.near = 0.35;
  lamp.shadow.camera.far = 31;
  lamp.shadow.bias = -0.0005;
  lamp.shadow.normalBias = 0.035;
  lamp.shadow.radius = 3;
  group.add(lamp);

  // Merge opaque static pieces per material: all separate solids remain real 3D.
  for (const [material, geometries] of batches) {
    // Extruded chipped boards are unindexed while boxes/rods are indexed.
    // Normalize before batching so the detailed static solids share a draw call.
    const flattened = geometries.map((geometry) =>
      geometry.index ? geometry.toNonIndexed() : geometry,
    );
    const geometry = mergeGeometries(flattened, false);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `Basement structure / ${material.name || material.color.getHexString()}`;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    for (const source of geometries) source.dispose();
    for (const source of flattened) source.dispose();
  }
  return { group, deskHeight, bulb, filament, lamp };
}
