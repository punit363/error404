import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

// Original oil-study texture: no source portrait, photo plate or recognizable
// person. Scumbled pigment, dark varnish and cracks leave a barely resolved face.
function damagedPainting() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 704;
  const ctx = canvas.getContext("2d");
  const next = seeded(19782);
  ctx.fillStyle = "#29271d";
  ctx.fillRect(0, 0, 512, 704);
  for (let i = 0; i < 620; i++) {
    const x = next() * 512;
    const y = next() * 704;
    ctx.fillStyle = `rgba(${next() < 0.52 ? "13, 18, 14" : "103, 86, 53"},${0.015 + next() * 0.065})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 8 + next() * 55, 3 + next() * 22, next() * 3, 0, TAU);
    ctx.fill();
  }
  const face = ctx.createRadialGradient(232, 252, 18, 240, 265, 108);
  face.addColorStop(0, "rgba(118, 102, 70, .37)");
  face.addColorStop(0.5, "rgba(96, 84, 58, .27)");
  face.addColorStop(1, "rgba(46, 43, 30, 0)");
  ctx.save();
  ctx.translate(243, 271);
  ctx.rotate(-0.12);
  ctx.scale(0.78, 1.18);
  ctx.translate(-243, -271);
  ctx.fillStyle = face;
  ctx.fillRect(115, 124, 245, 300);
  ctx.restore();
  // Broken cheek and collar brushwork, deliberately interrupted by lost paint.
  for (let i = 0; i < 190; i++) {
    const x = 170 + next() * 145;
    const y = 160 + next() * 220;
    const left = (x - 235) / 88;
    const height = (y - 266) / 144;
    if (left * left + height * height > 1 || next() < 0.24) continue;
    ctx.strokeStyle = `rgba(${x < 232 ? "148, 119, 73" : "20, 27, 21"},${0.025 + next() * 0.11})`;
    ctx.lineWidth = 1 + next() * 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2 + next() * 13, y - 3 - next() * 19);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(14, 20, 16, .43)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(212, 255);
  ctx.quadraticCurveTo(227, 246, 238, 254);
  ctx.moveTo(260, 251);
  ctx.lineTo(278, 257);
  ctx.stroke();
  ctx.strokeStyle = "rgba(139, 112, 70, .15)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(242, 263);
  ctx.lineTo(237, 297);
  ctx.stroke();
  const coat = ctx.createRadialGradient(247, 483, 20, 248, 478, 222);
  coat.addColorStop(0, "rgba(19, 24, 20, .67)");
  coat.addColorStop(0.65, "rgba(21, 26, 20, .38)");
  coat.addColorStop(1, "rgba(27, 29, 21, 0)");
  ctx.fillStyle = coat;
  ctx.fillRect(20, 340, 475, 345);
  // Opaque varnish blooms dissolve the outline and obscure half the sitter.
  for (let i = 0; i < 45; i++) {
    const x = next() * 512;
    const y = next() * 704;
    const radius = 13 + next() * 105;
    const stain = ctx.createRadialGradient(x, y, 0, x, y, radius);
    stain.addColorStop(0, `rgba(14, 22, 16, ${0.08 + next() * 0.17})`);
    stain.addColorStop(1, "rgba(20, 23, 15, 0)");
    ctx.fillStyle = stain;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  for (let i = 0; i < 95; i++) {
    let x = next() * 512;
    let y = next() * 704;
    ctx.strokeStyle = `rgba(6, 10, 7, ${0.13 + next() * 0.16})`;
    ctx.lineWidth = 0.35 + next() * 0.65;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let step = 0; step < 2 + next() * 6; step++) {
      x += (next() - 0.5) * 22;
      y += 3 + next() * 14;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 4800; i++) {
    ctx.fillStyle = `rgba(${next() < 0.6 ? "8, 15, 10" : "119, 102, 65"},${0.03 + next() * 0.12})`;
    ctx.fillRect(
      next() * 512,
      next() * 704,
      0.5 + next() * 2.8,
      0.4 + next() * 2,
    );
  }
  const map = new THREE.CanvasTexture(canvas);
  map.name = "Original damaged oil study / ambiguous forgotten sitter";
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Asymmetric, fully modeled basement clutter, batched by material. */
export function createRoomRelics(materials) {
  const group = new THREE.Group();
  group.name = "Original abandoned room relics";
  const batches = new Map();
  const next = seeded(81174);
  let frame = new THREE.Matrix4();
  const ownedMaterials = [];
  const ownedTextures = [];
  function own(material) {
    ownedMaterials.push(material);
    return material;
  }
  const wood = materials.wood;
  const iron = materials.iron;
  const edge = materials.edge;
  const brass = materials.brass;
  const rubber = materials.rubber;
  const pages = own(materials.paper.clone());
  pages.name = "Dusty archive paper and worn book edges";
  pages.color.set("#796344");
  const cabinet = own(materials.iron.clone());
  cabinet.name = "Oxidized olive iron filing cabinets";
  cabinet.color.set("#a5a58b");
  cabinet.roughness = 0.95;
  const leather = own(
    new THREE.MeshStandardMaterial({
      name: "Cracked dark oxblood leather bindings and old boots",
      color: "#342218",
      roughness: 0.98,
      metalness: 0,
      bumpMap: materials.iron.bumpMap,
      bumpScale: 0.009,
    }),
  );
  const greenBinding = own(
    new THREE.MeshStandardMaterial({
      name: "Faded green cloth-bound volumes",
      color: "#2c3020",
      roughness: 1,
      bumpMap: materials.paper.bumpMap,
      bumpScale: 0.005,
    }),
  );
  const cloth = own(
    new THREE.MeshStandardMaterial({
      name: "Dust-stiffened folded linen rags",
      color: "#5e5641",
      roughness: 1,
      side: THREE.DoubleSide,
      bumpMap: materials.paper.bumpMap,
      bumpScale: 0.007,
    }),
  );
  const dustyGlass = own(
    new THREE.MeshStandardMaterial({
      name: "Opaque dust on old olive glass jars",
      color: "#303729",
      roughness: 0.72,
      metalness: 0.13,
      bumpMap: materials.iron.bumpMap,
      bumpScale: 0.003,
    }),
  );
  const ceramic = own(
    new THREE.MeshStandardMaterial({
      name: "Stained stoneware and ceramic fuse holders",
      color: "#665b40",
      roughness: 0.94,
    }),
  );
  const rust = own(
    new THREE.MeshStandardMaterial({
      name: "Flaking deep brown cabinet oxide",
      color: "#492a16",
      roughness: 1,
      metalness: 0.1,
    }),
  );

  function at(x, y, z, ry, rz, build) {
    const previous = frame;
    const transform = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    );
    frame = previous.clone().multiply(transform);
    build();
    frame = previous;
  }
  function add(
    geometry,
    material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    );
    geometry.applyMatrix4(frame.clone().multiply(local));
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry);
  }
  function box(
    w,
    h,
    d,
    material,
    x,
    y,
    z,
    rx = 0,
    ry = 0,
    rz = 0,
    bevel = 0.012,
  ) {
    add(
      new RoundedBoxGeometry(
        w,
        h,
        d,
        1,
        Math.min(bevel, w * 0.18, h * 0.18, d * 0.18),
      ),
      material,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
  }
  function cylinder(
    radius,
    height,
    material,
    x,
    y,
    z,
    rx = 0,
    ry = 0,
    rz = 0,
    sides = 16,
  ) {
    add(
      new THREE.CylinderGeometry(radius, radius, height, sides),
      material,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
  }
  function rod(a, b, radius, material, sides = 8) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const geometry = new THREE.CylinderGeometry(
      radius,
      radius,
      delta.length(),
      sides,
    );
    geometry.applyMatrix4(
      new THREE.Matrix4().compose(
        start.add(end).multiplyScalar(0.5),
        new THREE.Quaternion().setFromUnitVectors(UP, delta.normalize()),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    geometry.applyMatrix4(frame);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry);
  }
  function screw(x, y, z, material = edge) {
    cylinder(0.027, 0.016, material, x, y, z, Math.PI / 2, 0, 0, 8);
    box(0.031, 0.005, 0.003, rubber, x, y, z + 0.009, 0, 0, next() * 2);
  }
  function rag(w, d, x, y, z, angle = 0, hanging = 0) {
    const geometry = new THREE.PlaneGeometry(w, d, 16, 12);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i),
        py = p.getY(i);
      const edge = Math.max(0, -py / d + 0.15);
      p.setZ(
        i,
        Math.sin(px * 13 + py * 3) * 0.035 +
          Math.sin(px * 25) * 0.009 -
          Math.pow(edge, 2) * hanging,
      );
      if (i % 17 === 0) p.setX(i, px + (next() - 0.5) * 0.025);
    }
    geometry.computeVertexNormals();
    add(geometry, cloth, x, y, z, -Math.PI / 2, 0, angle);
  }
  function book(x, y, z, w, h, d, angle, cover = leather) {
    at(x, y, z, 0, angle, () => {
      box(w * 0.84, h * 0.95, d * 0.94, pages, 0, h / 2, 0);
      for (const side of [-1, 1])
        box(0.025, h, d, cover, (side * w) / 2, h / 2, 0);
      box(w, h, 0.035, cover, 0, h / 2, d / 2);
      for (const band of [0.13, 0.21, 0.77, 0.85])
        box(w * 0.8, 0.018, 0.012, ceramic, 0, h * band, d / 2 + 0.021);
      for (let leaf = 0; leaf < 7; leaf++)
        box(
          w * 0.8,
          0.004,
          0.006,
          leather,
          0,
          0.08 + (leaf / 7) * (h - 0.16),
          -d / 2 - 0.004,
        );
    });
  }
  function jar(x, y, z, radius, height, material = dustyGlass) {
    const profile = [
      [0, 0],
      [radius * 0.78, 0],
      [radius, 0.05],
      [radius * 1.03, height * 0.62],
      [radius * 0.9, height * 0.79],
      [radius * 0.48, height * 0.86],
      [radius * 0.47, height * 0.96],
      [radius * 0.6, height * 0.97],
      [radius * 0.6, height],
      [0, height],
    ];
    add(
      new THREE.LatheGeometry(
        profile.map(([r, h]) => new THREE.Vector2(r, h)),
        18,
      ),
      material,
      x,
      y,
      z,
    );
    cylinder(radius * 0.63, 0.045, iron, x, y + height + 0.007, z, 0, 0, 0, 16);
    box(
      radius * 1.15,
      height * 0.25,
      0.008,
      pages,
      x,
      y + height * 0.42,
      z + radius * 0.99,
      0,
      (next() - 0.5) * 0.3,
      (next() - 0.5) * 0.1,
    );
  }
  function boot(x, y, z, angle) {
    at(x, y, z, angle, 0, () => {
      const sole = new THREE.Shape();
      sole.moveTo(-0.37, -0.17);
      sole.bezierCurveTo(0.02, -0.22, 0.58, -0.25, 0.62, -0.03);
      sole.bezierCurveTo(0.63, 0.22, 0.11, 0.24, -0.37, 0.17);
      sole.closePath();
      add(
        new THREE.ExtrudeGeometry(sole, {
          depth: 0.065,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.008,
          bevelSegments: 1,
          curveSegments: 10,
        }),
        rubber,
        0,
        0.018,
        0,
        -Math.PI / 2,
      );
      const toe = new THREE.SphereGeometry(1, 18, 10);
      toe.scale(0.49, 0.16, 0.205);
      add(toe, leather, 0.13, 0.15, 0);
      const shaft = new THREE.CylinderGeometry(0.17, 0.215, 0.52, 12, 1, true);
      shaft.scale(1, 1, 0.88);
      add(shaft, leather, -0.23, 0.33, 0, 0, 0, -0.06);
      for (let lace = 0; lace < 4; lace++)
        rod(
          [-0.22 + lace * 0.075, 0.29 + lace * 0.018, -0.08],
          [-0.17 + lace * 0.075, 0.3 + lace * 0.018, 0.08],
          0.009,
          cloth,
          5,
        );
    });
  }

  // A cobbled shelf sits closer to the viewer than the back wall. Differing
  // heights and unevenly loaded bays keep its silhouette from becoming a grid.
  at(-7.4, 0, -2.6, 0.08, -0.015, () => {
    for (const x of [-1.03, 1.03])
      for (const z of [-0.59, 0.59]) {
        box(0.09, 5.04, 0.09, iron, x, 2.52, z);
        for (const y of [0.3, 1.85, 3.32, 4.76])
          box(0.19, 0.19, 0.11, edge, x, y, z + 0.01);
      }
    for (const [index, y] of [0.27, 1.81, 3.28, 4.72].entries()) {
      for (const z of [-0.34, 0.31])
        box(
          2.2,
          0.095,
          0.63,
          wood,
          (index % 2 ? 1 : -1) * 0.018,
          y,
          z,
          0,
          0,
          index * 0.003,
          0.018,
        );
      box(2.22, 0.08, 0.075, iron, 0, y - 0.07, 0.63);
    }
    rod([-1, 0.28, -0.62], [1, 4.7, -0.62], 0.019, iron);
    rod([1, 0.28, -0.62], [-1, 4.7, -0.62], 0.019, iron);
    for (let i = 0; i < 8; i++)
      book(
        -0.85 + i * 0.22,
        0.33,
        -0.03,
        0.15 + next() * 0.08,
        0.76 + next() * 0.37,
        0.62,
        (next() - 0.5) * 0.08,
        i % 3 ? leather : greenBinding,
      );
    rag(1.05, 0.98, -0.35, 1.88, 0.28, -0.1, 0.8);
    for (let i = 0; i < 4; i++)
      jar(
        -0.75 + i * 0.48,
        1.88,
        -0.13 + (i % 2) * 0.23,
        0.16 + next() * 0.05,
        0.49 + next() * 0.34,
        i === 2 ? ceramic : dustyGlass,
      );
    for (let i = 0; i < 5; i++)
      book(
        -0.83 + i * 0.23,
        3.34,
        -0.12,
        0.18,
        0.73 + next() * 0.36,
        0.53,
        -0.05 + i * 0.015,
        i % 2 ? leather : greenBinding,
      );
    jar(0.66, 3.34, 0.05, 0.23, 0.69, ceramic);
    boot(-0.49, 4.79, 0.02, -0.25);
    boot(0.48, 4.79, -0.04, 0.19);
    rag(0.73, 0.61, 0.72, 4.78, 0.46, 0.22, 1.1);
  });
  // Floor jars vary in shoulders and height, with wide, heavy stoneware bases.
  for (let i = 0; i < 5; i++)
    jar(
      -8.25 + (i % 3) * 0.57,
      0.02,
      0.12 + Math.floor(i / 3) * 0.62,
      0.22 + next() * 0.13,
      0.82 + next() * 0.63,
      i % 3 ? dustyGlass : ceramic,
    );

  // The spare left chair leans slightly; separate turned stiles and narrow
  // spindles read through the shadows. The central chair is supplied by the room.
  at(-5.35, 0.05, -6.2, -0.2, -0.08, () => {
    box(1.65, 0.15, 1.55, wood, 0, 1.49, 0, 0.02, 0, 0, 0.035);
    for (const x of [-0.68, 0.68]) {
      rod([x * 1.12, 0, -0.58], [x, 4.25, -0.7], 0.075, wood, 10);
      rod([x * 1.12, 0, 0.67], [x, 1.45, 0.59], 0.075, wood, 10);
      rod([x * 1.06, 0.5, -0.62], [x * 1.06, 0.5, 0.64], 0.047, wood);
      for (const y of [1.46, 3.17, 4.12])
        cylinder(0.108, 0.11, wood, x, y, -0.69, 0, 0, 0, 10);
    }
    box(1.49, 0.32, 0.14, wood, 0, 4.05, -0.69, 0, 0, 0, 0.045);
    box(1.4, 0.15, 0.13, wood, 0, 2.7, -0.67);
    for (const x of [-0.42, -0.14, 0.14, 0.42])
      rod([x, 2.78, -0.67], [x * 1.1, 3.92, -0.7], 0.035, wood);
    rod([-0.72, 0.48, 0.63], [0.72, 0.48, 0.63], 0.046, wood);
    for (const x of [-0.63, 0.63]) screw(x, 4.06, -0.608, iron);
  });
  // Low stool beneath the table; the seat's front edge catches the bulb.
  at(0.15, 0, 0.7, 0.08, 0, () => {
    box(1.6, 0.14, 1.35, wood, 0, 1.78, 0, 0, 0, 0, 0.035);
    for (const x of [-0.59, 0.59])
      for (const z of [-0.47, 0.47])
        rod([x * 1.17, 0.02, z * 1.17], [x, 1.71, z], 0.07, wood, 8);
    for (const z of [-0.52, 0.52])
      rod([-0.65, 0.58, z], [0.65, 0.58, z], 0.042, wood);
    for (const x of [-0.64, 0.64])
      rod([x, 0.58, -0.52], [x, 0.58, 0.52], 0.042, wood);
  });

  function bundle(x, y, z, w, d, thickness, angle) {
    at(x, y, z, angle, 0, () => {
      for (let layer = 0; layer < 5; layer++)
        box(
          w + (next() - 0.5) * 0.05,
          thickness / 5 - 0.004,
          d,
          pages,
          (next() - 0.5) * 0.04,
          (thickness * (layer + 0.5)) / 5,
          (next() - 0.5) * 0.025,
          0,
          (next() - 0.5) * 0.025,
          0,
          0.003,
        );
      box(
        w + 0.025,
        0.015,
        d + 0.025,
        leather,
        0,
        thickness + 0.01,
        0,
        0,
        0,
        0,
        0.003,
      );
      for (const xCord of [-w * 0.24, w * 0.24]) {
        rod(
          [xCord, thickness + 0.026, -d * 0.51],
          [xCord, thickness + 0.026, d * 0.51],
          0.009,
          cloth,
          5,
        );
        for (const side of [-1, 1])
          rod(
            [xCord, 0.01, side * d * 0.51],
            [xCord, thickness + 0.026, side * d * 0.51],
            0.009,
            cloth,
            5,
          );
      }
      rod(
        [-w / 2, thickness + 0.025, 0.04],
        [w / 2, thickness + 0.025, 0.04],
        0.009,
        cloth,
        5,
      );
    });
  }
  function filingCabinet(x, z, width, height, depth, angle, drawers = 3) {
    at(x, 0, z, angle, 0, () => {
      box(
        width,
        height,
        depth,
        cabinet,
        0,
        height / 2 + 0.09,
        0,
        0,
        0,
        0,
        0.045,
      );
      box(
        width + 0.07,
        0.09,
        depth + 0.07,
        iron,
        0,
        height + 0.14,
        0,
        0,
        0,
        0,
        0.016,
      );
      box(width + 0.03, 0.12, depth + 0.02, iron, 0, 0.09, 0);
      const drawerHeight = (height - 0.28) / drawers;
      for (let drawer = 0; drawer < drawers; drawer++) {
        const y = 0.25 + drawerHeight * (drawer + 0.5);
        const front = depth / 2 + 0.035 + (drawer === 1 ? 0.035 : 0);
        box(width - 0.11, drawerHeight - 0.08, 0.065, iron, 0, y, front);
        box(
          width - 0.18,
          drawerHeight - 0.15,
          0.045,
          cabinet,
          0,
          y,
          front + 0.047,
          0,
          0,
          (drawer === 0 ? -1 : 1) * 0.003,
        );
        box(0.52, 0.17, 0.04, edge, 0, y + drawerHeight * 0.18, front + 0.083);
        box(
          0.43,
          0.105,
          0.007,
          pages,
          0,
          y + drawerHeight * 0.18,
          front + 0.107,
        );
        for (const side of [-1, 1]) {
          rod(
            [side * 0.25, y - 0.04, front + 0.075],
            [side * 0.25, y - 0.04, front + 0.19],
            0.026,
            edge,
          );
          for (const hingeY of [-drawerHeight * 0.31, drawerHeight * 0.31])
            cylinder(
              0.035,
              0.13,
              edge,
              side * (width / 2 - 0.12),
              y + hingeY,
              front + 0.071,
              0,
              0,
              0,
              8,
            );
        }
        rod(
          [-0.25, y - 0.04, front + 0.19],
          [0.25, y - 0.04, front + 0.19],
          0.028,
          edge,
        );
        for (let vent = 0; vent < 6; vent++)
          box(
            0.13,
            0.018,
            0.015,
            rubber,
            -0.42 + vent * 0.17,
            y - drawerHeight * 0.29,
            front + 0.078,
            0,
            0,
            0,
            0.003,
          );
        for (const corner of [-1, 1])
          screw(
            corner * (width / 2 - 0.19),
            y + drawerHeight * 0.34,
            front + 0.095,
          );
      }
      for (let chip = 0; chip < 19; chip++)
        box(
          0.025 + next() * 0.08,
          0.02 + next() * 0.1,
          0.006,
          rust,
          (chip % 2 ? -1 : 1) * (width / 2 - 0.1 - next() * 0.08),
          0.2 + next() * (height - 0.2),
          depth / 2 + 0.077,
          0,
          0,
          next() * 2,
          0.002,
        );
      for (let stack = 0; stack < 4; stack++)
        bundle(
          (next() - 0.5) * width * 0.34,
          height + 0.195 + stack * 0.115,
          (next() - 0.5) * depth * 0.4,
          width * (0.66 + next() * 0.13),
          depth * (0.46 + next() * 0.16),
          0.09,
          (next() - 0.5) * 0.23,
        );
    });
  }
  filingCabinet(6.95, 3.08, 2.2, 3.48, 2.38, -0.045);
  filingCabinet(8.36, -0.17, 2.06, 3.75, 2.25, -0.13);
  filingCabinet(7.53, -3.24, 2.12, 2.93, 1.95, 0.06, 2);
  at(5.81, 0, -0.4, -0.12, 0, () => {
    box(1.13, 0.74, 1.49, leather, 0, 0.4, 0, 0, 0, 0, 0.065);
    for (const x of [-0.41, 0.41]) box(0.06, 0.8, 1.52, iron, x, 0.4, 0);
    rag(1.09, 1.0, -0.01, 0.81, 0.11, -0.12, 0.7);
  });

  // Right-wall switchgear, opened-out surface conduit and mounting brackets.
  at(10.13, 5.85, 1.6, -Math.PI / 2, 0, () => {
    box(0.82, 1.19, 0.24, iron, 0, 0, 0, 0, 0, 0, 0.035);
    box(0.7, 1.06, 0.045, cabinet, 0, 0, 0.145, 0, 0, 0, 0.015);
    for (const x of [-0.25, 0.25])
      for (const y of [-0.43, 0.43]) screw(x, y, 0.177);
    box(0.27, 0.36, 0.1, ceramic, 0, -0.035, 0.21, 0, 0, 0, 0.023);
    rod([0, -0.02, 0.25], [0, 0.11, 0.41], 0.035, edge, 10);
    cylinder(0.069, 0.17, rubber, 0, 0.14, 0.41, 0, 0, Math.PI / 2, 12);
    for (const y of [-0.69, 0.69]) box(0.53, 0.1, 0.07, edge, 0, y, -0.07);
    rod([0.12, 0.6, -0.04], [0.12, 3.5, -0.04], 0.033, iron, 10);
    rod([0.12, 3.5, -0.04], [-1.45, 3.5, -0.04], 0.033, iron, 10);
    for (const y of [1.06, 2.5, 3.33])
      box(0.19, 0.07, 0.08, edge, 0.12, y, -0.06);
    rod([-0.15, -0.58, -0.05], [-0.15, -2.2, -0.05], 0.029, iron, 10);
  });

  const paintingMap = damagedPainting();
  ownedTextures.push(paintingMap);
  const painting = own(
    new THREE.MeshStandardMaterial({
      name: "Old damaged oil portrait / original ambiguous study",
      map: paintingMap,
      roughness: 1,
      metalness: 0,
      bumpMap: paintingMap,
      bumpScale: 0.004,
    }),
  );
  at(-0.6, 5.25, -9.87, 0, -0.047, () => {
    box(2.23, 2.95, 0.14, wood, 0, 0, 0, 0, 0, 0, 0.022);
    box(1.84, 2.54, 0.05, leather, 0, 0, 0.104, 0, 0, 0, 0.006);
    add(new THREE.PlaneGeometry(1.73, 2.42, 14, 18), painting, 0, 0, 0.135);
    for (const side of [-1, 1]) {
      box(0.11, 2.83, 0.1, wood, side * 1.035, 0, 0.1, 0, 0, 0, 0.022);
      box(0.032, 2.68, 0.027, brass, side * 0.965, 0, 0.167, 0, 0, 0, 0.007);
      box(2.12, 0.11, 0.1, wood, 0, side * 1.405, 0.1, 0, 0, 0, 0.022);
      box(1.94, 0.032, 0.027, brass, 0, side * 1.325, 0.167, 0, 0, 0, 0.007);
      rod([side * 0.85, 1.4, -0.035], [0, 1.78, -0.03], 0.008, iron, 5);
    }
    cylinder(0.045, 0.08, iron, 0, 1.79, -0.015, Math.PI / 2, 0, 0, 8);
  });

  // Every prop is immobile. Merge its separate solids by material so detail
  // does not multiply scene draw calls; moving mechanisms live elsewhere.
  for (const [material, geometries] of batches) {
    const flat = geometries.map((geometry) =>
      geometry.index ? geometry.toNonIndexed() : geometry,
    );
    const geometry = mergeGeometries(flat, false);
    if (!geometry)
      throw new Error(`Unable to batch room relic material ${material.name}`);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `Room relics / ${material.name || "shared original material"}`;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    for (const source of new Set([...geometries, ...flat])) source.dispose();
  }
  group.userData.ownedMaterials = ownedMaterials;
  group.userData.ownedTextures = ownedTextures;
  group.userData.originalGeometry = true;
  group.userData.propBatches = batches.size;
  return group;
}
