import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const TAU = Math.PI * 2;
function noise(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}
function smoothNoise(x, y) {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  const fx = x - ix,
    fy = y - iy;
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy);
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(noise(ix, iy), noise(ix + 1, iy), u),
    THREE.MathUtils.lerp(noise(ix, iy + 1), noise(ix + 1, iy + 1), u),
    v,
  );
}

// Original procedural material maps. No external images or 3D models.
export function surfaceTexture(kind, size = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const data = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const grain = noise(x, y);
      const cloud =
        smoothNoise(x / 63, y / 63) * 0.7 + smoothNoise(x / 19, y / 19) * 0.3;
      let r, g, b;
      if (kind === "wood") {
        const stripe = (smoothNoise(x / 145, y / 2.4) - 0.5) * 25;
        const base = 54 + cloud * 26 + grain * 13 + stripe;
        r = base * 1.29;
        g = base * 0.89;
        b = base * 0.55;
        if (y % 126 < 3) {
          r *= 0.35;
          g *= 0.35;
          b *= 0.35;
        }
      } else if (kind === "rust") {
        const patch =
          smoothNoise(x / 36, y / 36) * 0.65 +
          smoothNoise(x / 9, y / 9) * 0.28 +
          grain * 0.07;
        const rusty = patch > 0.49;
        r = rusty ? 80 + cloud * 58 + grain * 27 : 32 + grain * 17;
        g = rusty ? 45 + cloud * 25 + grain * 15 : 36 + grain * 18;
        b = rusty ? 23 + cloud * 12 + grain * 10 : 29 + grain * 14;
      } else if (kind === "paper") {
        const edge = Math.min(x, y, size - x, size - y) / size;
        const stain = Math.max(0, 0.14 - edge) * 210;
        r = 222 + grain * 12 - stain;
        g = 205 + grain * 12 - stain * 1.1;
        b = 168 + grain * 15 - stain * 1.1;
      } else if (kind === "floor") {
        const joint = x % 128 < 2 || y % 128 < 2;
        const base = (joint ? 31 : 54) + cloud * 30 + grain * 15;
        r = base;
        g = base * 0.94;
        b = base * 0.8;
      } else {
        const base = 92 + cloud * 47 + grain * 16;
        const damp = y > size * 0.6 ? (y / size - 0.6) * 85 : 0;
        r = base - damp;
        g = base * 0.96 - damp;
        b = base * 0.81 - damp * 0.8;
        const crack = Math.abs(
          x - (size * 0.32 + Math.sin(y * 0.03) * 3 + Math.sin(y * 0.007) * 15),
        );
        if (crack < 0.9) {
          r *= 0.43;
          g *= 0.43;
          b *= 0.43;
        }
      }
      data.data[i] = r;
      data.data[i + 1] = g;
      data.data[i + 2] = b;
      data.data[i + 3] = 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function printedTexture(
  text,
  color = "#cfc4a4",
  background = "#242820",
  w = 512,
  h = 90,
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, w, h);
  ctx.font = `${h * 0.46}px Georgia`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createTypewriter({
  color = "#252b25",
  rusty = false,
  paper = false,
  compact = false,
} = {}) {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({
    color: rusty ? "#b5a28a" : color,
    map: rusty ? surfaceTexture("rust") : null,
    roughness: rusty ? 0.93 : 0.37,
    metalness: rusty ? 0.55 : 0.45,
  });
  const black = new THREE.MeshStandardMaterial({
    color: "#141611",
    roughness: 0.65,
    metalness: 0.12,
  });
  const metal = new THREE.MeshStandardMaterial({
    color: rusty ? "#8f7852" : "#b1afa2",
    roughness: rusty ? 0.72 : 0.3,
    metalness: 0.88,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: rusty ? "#7b6239" : "#b4a27a",
    roughness: 0.52,
    metalness: 0.8,
  });
  const ivory = new THREE.MeshStandardMaterial({
    color: rusty ? "#b5a786" : "#dcd5bf",
    roughness: 0.6,
    metalness: 0.1,
  });

  function add(geometry, material, x, y, z, parent = group) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function box(w, h, d, material, x, y, z, radius = 0.025, parent = group) {
    return add(
      new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, h / 3)),
      material,
      x,
      y,
      z,
      parent,
    );
  }
  function rod(a, b, radius = 0.012, material = metal, parent = group) {
    const start = new THREE.Vector3(...a),
      end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const mesh = add(
      new THREE.CylinderGeometry(radius, radius, delta.length(), 8),
      material,
      0,
      0,
      0,
      parent,
    );
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      delta.normalize(),
    );
    return mesh;
  }

  box(2.65, 0.24, 1.9, shell, 0, 0.19, 0.12, 0.09);
  box(2.45, 0.17, 1.7, black, 0, 0.07, 0.12, 0.04);
  const keyboardBed = box(2.43, 0.15, 1.21, black, 0, 0.3, 0.35, 0.05);
  keyboardBed.rotation.x = 0.2;
  box(0.15, 0.44, 1.65, shell, -1.23, 0.36, 0.04, 0.04);
  box(0.15, 0.44, 1.65, shell, 1.23, 0.36, 0.04, 0.04);
  box(2.39, 0.43, 0.46, shell, 0, 0.49, -0.57, 0.055);
  box(2.42, 0.12, 0.2, shell, 0, 0.27, 1.03, 0.04);
  const plaque = add(
    new THREE.PlaneGeometry(0.86, 0.115),
    new THREE.MeshStandardMaterial({
      map: printedTexture(rusty ? "THE CORRESPONDENT" : "FIELD & RIBBON"),
      roughness: 0.6,
      metalness: 0.2,
    }),
    0,
    0.265,
    1.135,
  );
  plaque.rotation.x = -0.08;
  for (const x of [-1.05, 1.05])
    for (const z of [-0.59, 0.81]) {
      add(
        new THREE.CylinderGeometry(0.09, 0.11, 0.13, 12),
        black,
        x,
        -0.025,
        z,
      );
    }

  const rows = ["1234567890", "QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
  const alphabet = rows.join("");
  const atlas = document.createElement("canvas");
  atlas.width = atlas.height = 1024;
  const ctx = atlas.getContext("2d");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = rusty ? "#d2c5a6" : "#e9e4d3";
  ctx.font = "bold 63px Georgia";
  [...alphabet].forEach((letter, i) =>
    ctx.fillText(letter, (i % 8) * 128 + 64, Math.floor(i / 8) * 128 + 64),
  );
  const atlasTexture = new THREE.CanvasTexture(atlas);
  atlasTexture.colorSpace = THREE.SRGBColorSpace;
  const labelMaterial = new THREE.MeshBasicMaterial({
    map: atlasTexture,
    transparent: true,
    depthWrite: false,
  });
  const rimGeometry = new THREE.CylinderGeometry(0.096, 0.086, 0.036, 24);
  const capGeometry = new THREE.CylinderGeometry(0.08, 0.08, 0.019, 24);
  const stemGeometry = new THREE.CylinderGeometry(0.021, 0.021, 0.13, 8);
  const keys = new Map();
  let index = 0;
  rows.forEach((row, r) => {
    [...row].forEach((letter, c) => {
      const key = new THREE.Group();
      const x = (c - (row.length - 1) / 2) * 0.223 + (r === 2 ? 0.025 : 0);
      const y = 0.52 - r * 0.069;
      const z = -0.2 + r * 0.267;
      key.position.set(x, y, z);
      group.add(key);
      add(stemGeometry, metal, 0, -0.035, 0, key);
      add(rimGeometry, metal, 0, 0.025, 0, key);
      add(capGeometry, black, 0, 0.047, 0, key);
      const labelGeometry = new THREE.PlaneGeometry(0.122, 0.122);
      const uv = labelGeometry.attributes.uv;
      const cellX = index % 8,
        cellY = Math.floor(index / 8);
      for (let n = 0; n < uv.count; n++)
        uv.setXY(n, (uv.getX(n) + cellX) / 8, (uv.getY(n) + 7 - cellY) / 8);
      const label = add(labelGeometry, labelMaterial, 0, 0.059, 0, key);
      label.rotation.x = -Math.PI / 2;
      keys.set(letter.toLowerCase(), { group: key, y });
      index++;
    });
  });
  const space = box(
    1.35,
    0.055,
    0.13,
    rusty ? black : shell,
    0,
    0.35,
    0.88,
    0.02,
  );
  keys.set(" ", { group: space, y: 0.35 });
  for (const x of [-1.07, 1.07])
    box(0.16, 0.06, 0.15, ivory, x, 0.37, 0.79, 0.02);
  for (const x of [-0.94, 0.94])
    rod([x, 0.17, 0.87], [x, 0.46, -0.19], 0.011, brass);
  for (let i = 0; i < 29; i++) {
    const a = (i / 28) * Math.PI;
    rod(
      [Math.cos(a) * 0.83, 0.55, -0.28 + Math.sin(a) * 0.42],
      [Math.cos(a) * 0.055, 0.67, -0.58],
      0.009,
      metal,
    );
  }
  // Ribbon spools, their flanges, and the ribbon crossing the strike point.
  for (const x of [-0.88, 0.88]) {
    add(
      new THREE.CylinderGeometry(0.235, 0.235, 0.055, 32),
      black,
      x,
      0.695,
      -0.35,
    );
    add(
      new THREE.CylinderGeometry(0.25, 0.25, 0.017, 32),
      metal,
      x,
      0.735,
      -0.35,
    );
    add(
      new THREE.CylinderGeometry(0.19, 0.19, 0.022, 32),
      black,
      x,
      0.75,
      -0.35,
    );
    add(
      new THREE.CylinderGeometry(0.044, 0.044, 0.035, 16),
      brass,
      x,
      0.774,
      -0.35,
    );
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      add(
        new THREE.CylinderGeometry(0.038, 0.038, 0.003, 12),
        brass,
        x + Math.cos(a) * 0.125,
        0.765,
        -0.35 + Math.sin(a) * 0.125,
      );
    }
  }
  box(1.7, 0.035, 0.055, black, 0, 0.73, -0.5, 0.005);
  box(0.21, 0.055, 0.025, brass, 0, 0.77, -0.525, 0.005);

  const carriage = new THREE.Group();
  group.add(carriage);
  const platen = add(
    new THREE.CylinderGeometry(0.133, 0.133, 2.5, 32),
    black,
    0,
    0.84,
    -0.71,
    carriage,
  );
  platen.rotation.z = Math.PI / 2;
  const bar = add(
    new THREE.CylinderGeometry(0.029, 0.029, 3.12, 12),
    metal,
    0,
    0.74,
    -0.56,
    carriage,
  );
  bar.rotation.z = Math.PI / 2;
  for (const x of [-1.42, 1.42]) {
    const knob = add(
      new THREE.CylinderGeometry(0.17, 0.17, 0.15, 24),
      black,
      x,
      0.84,
      -0.71,
      carriage,
    );
    knob.rotation.z = Math.PI / 2;
    const endcap = add(
      new THREE.CylinderGeometry(0.105, 0.105, 0.158, 24),
      brass,
      x,
      0.84,
      -0.71,
      carriage,
    );
    endcap.rotation.z = Math.PI / 2;
    box(0.12, 0.32, 0.28, metal, x * 0.89, 0.7, -0.71, 0.018, carriage);
  }
  rod([-1.3, 0.92, -0.65], [-1.68, 0.96, -0.34], 0.018, metal, carriage);
  box(0.16, 0.035, 0.24, black, -1.68, 0.96, -0.3, 0.015, carriage);
  rod([-1.15, 0.97, -0.69], [1.15, 0.97, -0.69], 0.016, metal, carriage);
  for (const x of [-0.65, 0.65]) {
    const roller = add(
      new THREE.CylinderGeometry(0.052, 0.052, 0.16, 16),
      black,
      x,
      0.96,
      -0.69,
      carriage,
    );
    roller.rotation.z = Math.PI / 2;
  }

  const strike = new THREE.Group();
  strike.position.set(0, 0.53, -0.12);
  group.add(strike);
  rod([0, 0, 0], [0, 0.015, -0.66], 0.012, metal, strike);
  box(0.06, 0.065, 0.046, metal, 0, 0.017, -0.67, 0.008, strike);
  strike.visible = false;

  let paperMesh = null;
  if (paper) {
    const paperMap = surfaceTexture("paper");
    paperMesh = add(
      new THREE.PlaneGeometry(1.9, 1.93),
      new THREE.MeshStandardMaterial({
        map: paperMap,
        roughness: 1,
        side: THREE.DoubleSide,
      }),
      0,
      1.235,
      -1.375,
      carriage,
    );
    paperMesh.rotation.x = -0.95;
    paperMesh.castShadow = false;
  }
  if (rusty) {
    // Exposed screws and tiny wear marks catch the desk light.
    for (const x of [-1.2, 1.2])
      for (const z of [-0.62, 0.62]) {
        add(
          new THREE.CylinderGeometry(0.025, 0.025, 0.018, 12),
          brass,
          x,
          0.59,
          z,
        );
      }
  }
  if (compact) group.scale.set(1, 0.86, 0.91);
  group.userData.interactive = true;
  return { group, keys, strike, carriage, paperMesh };
}

export function disposeObject(root) {
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  root.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of [object.material].flat().filter(Boolean)) {
      materials.add(material);
      for (const value of Object.values(material))
        if (value?.isTexture) textures.add(value);
    }
  });
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
  geometries.forEach((geometry) => geometry.dispose());
}
