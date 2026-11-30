import * as THREE from "three";

// Base maps use seeded noise, brush marks and fibers. The machine-only rust
// finish can composite oxide over the loaded enamel surface albedo.
function random(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let n = value;
    n = Math.imul(n ^ (n >>> 15), n | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

function noiseField(seed, resolution = 128) {
  const next = random(seed);
  const values = new Float32Array(resolution * resolution);
  for (let i = 0; i < values.length; i++) values[i] = next();
  return (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const x0 = ((ix % resolution) + resolution) % resolution;
    const y0 = ((iy % resolution) + resolution) % resolution;
    const x1 = (x0 + 1) % resolution;
    const y1 = (y0 + 1) % resolution;
    const a = values[y0 * resolution + x0];
    const b = values[y0 * resolution + x1];
    const c = values[y1 * resolution + x0];
    const d = values[y1 * resolution + x1];
    return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
  };
}

function canvas(size) {
  const element = document.createElement("canvas");
  element.width = element.height = size;
  return element;
}

function texture(element, name, color = true, repeat = true) {
  const result = new THREE.CanvasTexture(element);
  result.name = name;
  result.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  result.wrapS = result.wrapT = repeat
    ? THREE.RepeatWrapping
    : THREE.ClampToEdgeWrapping;
  result.anisotropy = 4;
  return result;
}

function paintMaps(name, size, seed, sample, decorate, repeat = true) {
  const albedo = canvas(size);
  const detail = canvas(size);
  const rough = canvas(size);
  const colorContext = albedo.getContext("2d");
  const bumpContext = detail.getContext("2d");
  const roughContext = rough.getContext("2d");
  const colors = colorContext.createImageData(size, size);
  const bumps = bumpContext.createImageData(size, size);
  const roughness = roughContext.createImageData(size, size);
  const field = noiseField(seed);
  const next = random(seed + 17);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const [r, g, b, height, matte] = sample(x, y, size, field, next());
      colors.data[i] = r;
      colors.data[i + 1] = g;
      colors.data[i + 2] = b;
      colors.data[i + 3] = 255;
      bumps.data[i] = bumps.data[i + 1] = bumps.data[i + 2] = height;
      bumps.data[i + 3] = 255;
      roughness.data[i] = roughness.data[i + 1] = roughness.data[i + 2] = matte;
      roughness.data[i + 3] = 255;
    }
  }
  colorContext.putImageData(colors, 0, 0);
  bumpContext.putImageData(bumps, 0, 0);
  roughContext.putImageData(roughness, 0, 0);
  if (decorate) decorate(colorContext, bumpContext, size, random(seed + 781));
  return {
    map: texture(albedo, `${name} / color`, true, repeat),
    bumpMap: texture(detail, `${name} / relief`, false, repeat),
    roughnessMap: texture(rough, `${name} / roughness`, false, repeat),
  };
}

function scratches(context, relief, size, next, count, color) {
  context.save();
  relief.save();
  context.lineCap = relief.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const x = next() * size;
    const y = next() * size;
    const length = 2 + next() * next() * size * 0.16;
    const dx = length * (next() - 0.5);
    const dy = length * (next() - 0.5);
    context.strokeStyle = color;
    context.globalAlpha = 0.16 + next() * 0.35;
    context.lineWidth = 0.3 + next() * 0.7;
    relief.strokeStyle = "#535353";
    relief.lineWidth = context.lineWidth + 0.3;
    for (const ctx of [context, relief]) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    }
  }
  context.restore();
  relief.restore();
}

function chippedEdges(ctx, bump, size, next) {
  // Broken flakes follow exposed casting edges, rather than freckling every
  // square inch equally. This stays procedural and follows each solid's UVs.
  for (let i = 0; i < 64; i++) {
    const edge = Math.floor(next() * 4);
    const along = next() * size;
    const inset = 0.8 + next() * next() * 5;
    const length = 0.8 + next() * next() * 10;
    const depth = 0.25 + next() * 1.15;
    ctx.save();
    bump.save();
    if (edge === 0) {
      ctx.translate(along, inset);
      bump.translate(along, inset);
    } else if (edge === 1) {
      ctx.translate(size - inset, along);
      bump.translate(size - inset, along);
      ctx.rotate(Math.PI / 2);
      bump.rotate(Math.PI / 2);
    } else if (edge === 2) {
      ctx.translate(along, size - inset);
      bump.translate(along, size - inset);
    } else {
      ctx.translate(inset, along);
      bump.translate(inset, along);
      ctx.rotate(Math.PI / 2);
      bump.rotate(Math.PI / 2);
    }
    ctx.fillStyle =
      next() < 0.7 ? "rgba(79, 55, 35, 0.58)" : "rgba(126, 112, 87, 0.47)";
    bump.fillStyle = "#7b7b7b";
    for (const target of [ctx, bump]) {
      target.beginPath();
      target.moveTo(-length / 2, 0);
      target.lineTo(-length * 0.2, -depth);
      target.lineTo(length * 0.25, -depth * 0.55);
      target.lineTo(length / 2, depth * 0.4);
      target.lineTo(length * 0.1, depth);
      target.closePath();
      target.fill();
    }
    ctx.restore();
    bump.restore();
  }
}

function ironMaps() {
  return paintMaps(
    "Worn black enamel with fine oxide pitting",
    512,
    8441,
    (x, y, size, field, grain) => {
      const cast = field(x / 46, y / 46);
      const fine = field(x / 2.2, y / 2.2);
      const pits = field(x / 4.1, y / 4.1);
      const distance = Math.min(x, y, size - 1 - x, size - 1 - y) / size;
      const edge = 1 - THREE.MathUtils.smoothstep(distance, 0.001, 0.018);
      // Corrosion breaks into millimeter-scale pits. The broad field only
      // controls where they gather; it never becomes a painted brown island.
      const pocket = THREE.MathUtils.smoothstep(cast, 0.47, 0.76);
      const rust =
        THREE.MathUtils.smoothstep(pits, 0.61, 0.86) *
        (pocket * 0.32 + edge * 0.54);
      const enamel = 22 + cast * 5 + fine * 3 + grain;
      return [
        enamel + rust * 40,
        enamel * 0.98 + rust * 18,
        enamel * 0.91 + rust * 5,
        128 + (fine - 0.5) * 8 - rust * 10 + (grain - 0.5) * 2,
        179 + cast * 17 + rust * 43 + fine * 6,
      ];
    },
    (ctx, bump, size, next) => {
      scratches(ctx, bump, size, next, 34, "#756e5c");
      chippedEdges(ctx, bump, size, next);
    },
  );
}

// Corrosion is applied to machine-only material clones, leaving the room's
// shared iron untouched. Preserve the existing enamel underneath broken oxide.
export function createRustedMetalMaterial(source, seed, coverage = 1) {
  const material = source.clone();
  const size = 512;
  const surface = canvas(size);
  const context = surface.getContext("2d");
  if (source.map?.image) context.drawImage(source.map.image, 0, 0, size, size);
  else {
    context.fillStyle = `#${source.color.getHexString()}`;
    context.fillRect(0, 0, size, size);
  }
  const pixels = context.getImageData(0, 0, size, size);
  const field = noiseField(seed);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const coarse = field(x / 43, y / 43);
      const flakes = field(x / 3.1, y / 3.1);
      const grain = field(x / 0.8, y / 0.8);
      const distance = Math.min(x, y, size - 1 - x, size - 1 - y) / size;
      const edge = 1 - THREE.MathUtils.smoothstep(distance, 0.004, 0.055);
      const pockets = THREE.MathUtils.smoothstep(coarse, 0.44, 0.72);
      const broken = THREE.MathUtils.smoothstep(flakes, 0.26, 0.68);
      const rust = Math.min(
        0.96,
        (pockets * 0.86 + edge * 0.72) * broken * coverage,
      );
      const oxide = [107 + grain * 48, 47 + grain * 31, 20 + grain * 15];
      for (let channel = 0; channel < 3; channel++)
        pixels.data[i + channel] = THREE.MathUtils.lerp(
          pixels.data[i + channel],
          oxide[channel],
          rust,
        );
    }
  context.putImageData(pixels, 0, 0);
  material.map = texture(surface, "Flaking burnt-sienna rust over old metal");
  material.name = `${source.name} / exposed orange-brown oxide`;
  material.color.set("#ffffff");
  material.roughness = 0.91;
  material.metalness = 0.23;
  if (material.isMeshPhysicalMaterial) material.clearcoat = 0.035;
  return material;
}

function metalMaps(name, seed, warm) {
  return paintMaps(
    name,
    512,
    seed,
    (x, y, size, field, grain) => {
      const tarnish = field(x / 35, y / 35);
      const brush = field(x / 90, y / 1.7);
      const pitting = field(x / 2, y / 2);
      const value = 46 + tarnish * 17 + brush * 6 + grain * 1.5;
      const oxide = THREE.MathUtils.smoothstep(pitting, 0.72, 0.91) * 9;
      return [
        value - oxide,
        value * (warm ? 0.81 : 0.96) - oxide,
        value * (warm ? 0.57 : 0.85) - oxide,
        128 + (brush - 0.5) * 4 + (pitting - 0.5) * 4,
        160 + tarnish * 39 + oxide * 2,
      ];
    },
    (ctx, bump, size, next) =>
      scratches(ctx, bump, size, next, 90, warm ? "#9c8c65" : "#aba99b"),
  );
}

function woodMaps() {
  return paintMaps(
    "Smoke-blackened splintered walnut",
    1024,
    4631,
    (x, y, size, field, grain) => {
      const drift = field(x / 280, y / 110) * 19;
      const longGrain = field(x / 190, (y + drift) / 2.7);
      const fiber = field(x / 64, (y + drift) / 0.95);
      const cloud = field(x / 140, y / 170);
      const damp = THREE.MathUtils.smoothstep(
        field(x / 200, y / 190),
        0.5,
        0.8,
      );
      const fissure = fiber < 0.2 ? (0.2 - fiber) * 53 : 0;
      const base =
        20 +
        cloud * 13 +
        longGrain * 14 +
        fiber * 4 +
        grain * 1.5 -
        damp * 9 -
        fissure;
      return [
        base * 1.08,
        base * 0.82,
        base * 0.57,
        123 + longGrain * 18 + fiber * 7 - fissure * 1.3,
        236 + cloud * 17,
      ];
    },
    (ctx, bump, size, next) => {
      scratches(ctx, bump, size, next, 75, "#75634c");
      // Deep irregular checking follows the wood fibers; there are no equally
      // spaced fake board seams inside the genuinely separate table planks.
      for (let i = 0; i < 38; i++) {
        const x = next() * size;
        const y = next() * size;
        const length = size * (0.05 + next() * 0.55);
        ctx.strokeStyle = "rgba(7, 6, 4, 0.65)";
        ctx.lineWidth = 0.5 + next() * 2;
        bump.strokeStyle = "#696969";
        bump.lineWidth = ctx.lineWidth;
        for (const target of [ctx, bump]) {
          target.beginPath();
          target.moveTo(x, y);
          target.bezierCurveTo(
            x + length * 0.28,
            y - 2,
            x + length * 0.65,
            y + 3,
            x + length,
            y + (next() - 0.5) * 6,
          );
          target.stroke();
        }
      }
      for (const [x, y, scale] of [
        [0.21, 0.37, 1],
        [0.78, 0.81, 0.65],
      ]) {
        ctx.save();
        ctx.translate(x * size, y * size);
        ctx.scale(3.8 * scale, scale);
        for (let ring = 2; ring < 24; ring += 1.6) {
          ctx.strokeStyle = `rgba(6, 5, 3, ${0.18 + next() * 0.22})`;
          ctx.lineWidth = 0.6 + next();
          ctx.beginPath();
          ctx.ellipse(
            0,
            0,
            ring * (1 + next() * 0.12),
            ring * 0.66,
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(5, 4, 2, 0.8)";
        ctx.beginPath();
        ctx.ellipse(0, 0, 6, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
  );
}

function paperMaps() {
  return paintMaps(
    "Neutral aged rag paper with fibers and tide stains",
    1024,
    2701,
    (x, y, size, field, grain) => {
      const cloud = field(x / 172, y / 210);
      const pulp = field(x / 7, y / 10);
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y) / size;
      const damp = field(x / 59, y / 87);
      const edgeAge =
        Math.pow(Math.max(0, 1 - edge / 0.11), 1.7) * (10 + damp * 18);
      const variation =
        (cloud - 0.5) * 13 + (pulp - 0.5) * 3 + (grain - 0.5) * 1.8;
      const foxing = cloud > 0.55 && grain > 0.998 ? 9 + damp * 9 : 0;
      return [
        199 + variation - edgeAge - foxing,
        187 + variation - edgeAge * 1.12 - foxing,
        163 + variation - edgeAge * 1.16 - foxing * 0.85,
        128 + (pulp - 0.5) * 3 + (grain - 0.5) * 2,
        245 + pulp * 7,
      ];
    },
    (ctx, bump, size, next) => {
      // Long, diffuse edge stains have no circular outlines or graphic rings.
      for (let i = 0; i < 8; i++) {
        const left = i % 2 === 0;
        const x = left ? -size * 0.03 : size * 1.03;
        const y = next() * size;
        const radius = 80 + next() * 170;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, 0.7 + next() * 0.8);
        const stain = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
        stain.addColorStop(0, "rgba(91, 71, 43, 0.09)");
        stain.addColorStop(0.68, "rgba(106, 81, 46, 0.025)");
        stain.addColorStop(1, "rgba(106, 81, 46, 0)");
        ctx.fillStyle = stain;
        ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
        ctx.restore();
      }
      ctx.lineWidth = 0.35;
      bump.lineWidth = 0.4;
      for (let i = 0; i < 2200; i++) {
        const x = next() * size;
        const y = next() * size;
        const dx = (next() - 0.5) * 4;
        const dy = 0.6 + next() * 4;
        ctx.strokeStyle = `rgba(111, 100, 77, ${0.015 + next() * 0.04})`;
        bump.strokeStyle = "#818181";
        for (const target of [ctx, bump]) {
          target.beginPath();
          target.moveTo(x, y);
          target.lineTo(x + dx, y + dy);
          target.stroke();
        }
      }
      // A soft vertical stored fold, with no black angular crack illustration.
      const foldX = size * 0.69;
      for (const [offset, color] of [
        [0, "rgba(98, 87, 63, 0.055)"],
        [1.2, "rgba(238, 232, 210, 0.1)"],
      ]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(foldX + offset, 0);
        ctx.bezierCurveTo(
          foldX - 5 + offset,
          size * 0.3,
          foldX + 6 + offset,
          size * 0.65,
          foldX + offset,
          size,
        );
        ctx.stroke();
      }
    },
    false,
  );
}

/** Original procedural materials, shared by the desk's real moving geometry. */
export function createPhysicalMaterials() {
  const iron = new THREE.MeshPhysicalMaterial({
    name: "Worn black enamel with restrained fine corrosion",
    ...ironMaps(),
    roughness: 0.76,
    metalness: 0.34,
    clearcoat: 0.12,
    clearcoatRoughness: 0.63,
    bumpScale: 0.0024,
  });
  const edge = new THREE.MeshStandardMaterial({
    name: "Blackened steel with scarce worn glints",
    ...metalMaps("Burnished warm steel", 1297, false),
    roughness: 0.73,
    metalness: 0.79,
    bumpScale: 0.0011,
  });
  const brass = new THREE.MeshStandardMaterial({
    name: "Oxidized old brass",
    ...metalMaps("Tarnished brass", 6151, true),
    roughness: 0.81,
    metalness: 0.72,
    bumpScale: 0.0017,
  });
  const keyFace = new THREE.MeshStandardMaterial({
    name: "Dark worn key faces",
    ...paintMaps(
      "Black brown key enamel",
      512,
      1793,
      (x, y, size, field, grain) => {
        const polish = field(x / 33, y / 33);
        const fine = field(x / 4, y / 4);
        const value = 22 + polish * 5 + grain;
        return [
          value * 1.12,
          value * 0.86,
          value * 0.59,
          126 + fine * 8,
          190 + polish * 21,
        ];
      },
    ),
    metalness: 0.1,
    roughness: 0.89,
    bumpScale: 0.0007,
  });
  const rubber = new THREE.MeshStandardMaterial({
    name: "Oxidized vulcanized rubber with fine wear",
    ...paintMaps(
      "Matte rubber pores and roller wear",
      512,
      419,
      (x, y, size, field, grain) => {
        const worn = field(x / 71, y / 30);
        const fine = field(x / 1.6, y / 1.6);
        const track = field(x / 150, y / 1.2);
        const crack = THREE.MathUtils.smoothstep(
          field(x / 3, y / 39),
          0.76,
          0.88,
        );
        const value = 24 + worn * 5 + track * 2 + grain - crack * 3;
        return [
          value,
          value * 0.97,
          value * 0.9,
          128 + (fine - 0.5) * 7 + (track - 0.5) * 2 - crack * 5,
          217 + worn * 15 + fine * 7,
        ];
      },
    ),
    metalness: 0,
    roughness: 0.96,
    bumpScale: 0.0028,
  });

  const paper = new THREE.MeshStandardMaterial({
    name: "Aged neutral beige rag paper",
    ...paperMaps(),
    metalness: 0,
    roughness: 1,
    bumpScale: 0.00055,
    side: THREE.DoubleSide,
  });
  const wood = new THREE.MeshStandardMaterial({
    name: "Dark old walnut table",
    ...woodMaps(),
    metalness: 0,
    roughness: 1,
    bumpScale: 0.014,
  });
  return { iron, edge, brass, keyFace, rubber, paper, wood };
}
