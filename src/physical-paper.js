import * as THREE from "three";

export const PAPER_COLUMNS = 34;
export const LINE_FEED = 0.205;
export const OWNER_INK = "#780b12";
// Strike the upper front of the roller, leaving a full previous line visible
// above the live row. Beyond its short lower guide, the free sheet drapes down.
export const PAPER_ROUTE = Object.freeze({
  printAngle: 0.52,
  exitAngle: 1.44,
  seatLength: 0.12,
  clearance: 0.008,
  thickness: 0.003,
  tableHeight: 0.033,
  gatherZ: -3.1,
});

// Arc-length samples of two gravity-shaped cubics: a short roller guide, a
// broad hanging bend, then a smooth landing on the table. No physics loop or
// time-based flutter is needed for aged paper to hang under its own weight.
export function createPaperDrapeRoute(center, radius) {
  const start = new THREE.Vector3(
    0,
    center.y +
      Math.sin(PAPER_ROUTE.exitAngle) * (radius + PAPER_ROUTE.clearance),
    center.z +
      Math.cos(PAPER_ROUTE.exitAngle) * (radius + PAPER_ROUTE.clearance),
  );
  const tangent = new THREE.Vector3(
    0,
    Math.cos(PAPER_ROUTE.exitAngle),
    -Math.sin(PAPER_ROUTE.exitAngle),
  );
  const guided = start.clone().addScaledVector(tangent, PAPER_ROUTE.seatLength);
  const hanging = new THREE.Vector3(0, 0.4, -2.92);
  const landing = new THREE.Vector3(
    0,
    PAPER_ROUTE.tableHeight,
    PAPER_ROUTE.gatherZ,
  );
  const first = new THREE.CubicBezierCurve3(
    guided,
    guided.clone().addScaledVector(tangent, 0.32),
    hanging.clone().add(new THREE.Vector3(0, 0.55, 0.08)),
    hanging,
  );
  const second = new THREE.CubicBezierCurve3(
    hanging,
    hanging.clone().add(new THREE.Vector3(0, -0.2, (-0.2 * 0.08) / 0.55)),
    landing.clone().add(new THREE.Vector3(0, 0, 0.1)),
    landing,
  );
  first.arcLengthDivisions = second.arcLengthDivisions = 512;
  const curve = new THREE.CurvePath();
  curve.add(new THREE.LineCurve3(start, guided));
  curve.add(first);
  curve.add(second);
  curve.arcLengthDivisions = 1024;
  const length = curve.getLength();
  const count = 768;
  const points = [],
    tangents = [];
  for (let i = 0; i <= count; i++) {
    points.push(curve.getPointAt(i / count));
    tangents.push(curve.getTangentAt(i / count).normalize());
  }
  return {
    length,
    sample(distance) {
      const scaled = THREE.MathUtils.clamp(distance / length, 0, 1) * count;
      const index = Math.min(count - 1, Math.floor(scaled));
      const fraction = scaled - index;
      const position = points[index].clone().lerp(points[index + 1], fraction);
      const tangent = tangents[index]
        .clone()
        .lerp(tangents[index + 1], fraction)
        .normalize();
      const normal = new THREE.Vector3(0, -tangent.z, tangent.y).normalize();
      return { position, tangent, normal };
    },
  };
}

// Native editing stays authoritative. This layout locates its ink and carriage
// on the physical sheet without relying on a browser textarea as a picture.
export function layoutWriting(
  text,
  selection = text.length,
  columns = PAPER_COLUMNS,
) {
  const lines = [""];
  const lineStarts = [0];
  let row = 0,
    column = 0,
    caretRow = 0,
    caretColumn = 0,
    index = 0;
  for (const character of text) {
    if (index < selection) {
      caretRow = row;
      caretColumn = column;
    }
    if (character === "\n") {
      lines.push("");
      lineStarts.push(index + character.length);
      row++;
      column = 0;
    } else {
      lines[row] += character;
      column++;
      if (column === columns) {
        lines.push("");
        lineStarts.push(index + character.length);
        row++;
        column = 0;
      }
    }
    index += character.length;
    if (index <= selection) {
      caretRow = row;
      caretColumn = column;
    }
  }
  return { lines, lineStarts, row: caretRow, column: caretColumn, columns };
}

export function createPhysicalPaper({
  anchor,
  center,
  radius,
  printPoint,
  material,
}) {
  const width = 2.95;
  const margin = 0.22;
  const pitch = (width - margin * 2) / PAPER_COLUMNS;
  const thickness = PAPER_ROUTE.thickness;
  const outerRadius = Math.hypot(
    printPoint.y - center.y,
    printPoint.z - center.z,
  );
  const sheetRadius = Math.max(radius + 0.008, outerRadius - thickness);
  const startAngle = -0.78;
  const printAngle = Math.atan2(
    printPoint.y - center.y,
    printPoint.z - center.z,
  );
  const printDistance = (printAngle - startAngle) * sheetRadius;
  const arcLength = (PAPER_ROUTE.exitAngle - startAngle) * sheetRadius;
  const textureSpan = 5.2;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round((canvas.width * textureSpan) / width);
  const context = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = "Live ink on the rolling rag-paper sheet";
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const paperMaterial = material.clone();
  paperMaterial.name = "Physical sheet with live type impressions";
  paperMaterial.map = texture;
  paperMaterial.color.set("#ffffff");
  paperMaterial.side = THREE.FrontSide;
  const across = 32;
  let along, planeVertices, positions, uvs, geometry;

  function allocateGeometry(segments) {
    along = segments;
    planeVertices = (across + 1) * (along + 1);
    positions = new Float32Array(planeVertices * 2 * 3);
    uvs = new Float32Array(planeVertices * 2 * 2);
    const indices = [];
    for (let side = 0; side < 2; side++) {
      const offset = side * planeVertices;
      for (let j = 0; j < along; j++)
        for (let i = 0; i < across; i++) {
          const a = offset + j * (across + 1) + i;
          const b = a + 1,
            c = a + across + 1,
            d = c + 1;
          if (side === 0) indices.push(a, b, c, b, d, c);
          else indices.push(a, c, b, b, c, d);
        }
    }
    // The front/back surfaces are joined at every boundary: this is a thin solid,
    // including its irregular outer edge, rather than a transparent image plane.
    function join(a, b) {
      indices.push(
        a,
        a + planeVertices,
        b,
        b,
        a + planeVertices,
        b + planeVertices,
      );
    }
    for (let i = 0; i < across; i++) {
      join(i + 1, i);
      const end = along * (across + 1) + i;
      join(end, end + 1);
    }
    for (let j = 0; j < along; j++) {
      join(j * (across + 1), (j + 1) * (across + 1));
      join((j + 1) * (across + 1) + across, j * (across + 1) + across);
    }
    const previous = geometry;
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    previous?.dispose();
  }
  allocateGeometry(160);
  const mesh = new THREE.Mesh(geometry, paperMaterial);
  mesh.name = "Curved, fed, solid paper sheet";
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.paper = true;
  anchor.add(mesh);
  let feed = 0,
    targetFeed = 0,
    text = "",
    selection = 0,
    focused = false;
  let layout = layoutWriting("");
  let inkSpans = [];
  let visibleLength;

  const drape = createPaperDrapeRoute(center, radius);
  const initialLength = arcLength + 1.65;
  const coreRadius = 0.11;
  const growth = 0.0011;
  let coilOuterRadius = coreRadius;
  const samplePoint = new THREE.Vector3();
  const sampleXs = new Float64Array(across + 1);
  const tornOffsets = new Float64Array(across + 1);
  for (let i = 0; i <= across; i++) {
    const u = i / across;
    sampleXs[i] = (u - 0.5) * width;
    tornOffsets[i] = Math.sin(u * 67) * 0.008 + Math.sin(u * 137) * 0.003;
  }

  function pathAt(distance, x = 0, side = 1, result = new THREE.Vector3()) {
    if (distance <= arcLength) {
      const angle = startAngle + distance / sheetRadius;
      const r = sheetRadius + thickness * side;
      return result.set(
        x,
        center.y + Math.sin(angle) * r,
        center.z + Math.cos(angle) * r,
      );
    }
    const extension = distance - arcLength;
    let y,
      z,
      dy,
      dz,
      bow = 0,
      bowSlope = 0,
      bowAcross = 0;
    if (extension <= drape.length) {
      const route = drape.sample(extension);
      y = route.position.y;
      z = route.position.z;
      dy = route.tangent.y;
      dz = route.tangent.z;
      // A broad, static edge asymmetry softens the hanging leaf. It vanishes
      // at the held guide and table landing; there are no waving sine ripples.
      const maskAt = (s) =>
        THREE.MathUtils.smoothstep(s, 0.14, 0.55) *
        (1 -
          THREE.MathUtils.smoothstep(
            s,
            drape.length - 0.4,
            drape.length - 0.04,
          ));
      const mask = maskAt(extension);
      const u = x / (width / 2);
      const offset = -0.013 * u * u - 0.014 * u;
      bow = offset * mask;
      bowAcross = ((-0.026 * u - 0.014) / (width / 2)) * mask;
      bowSlope =
        (offset * (maskAt(extension + 0.0001) - maskAt(extension - 0.0001))) /
        0.0002;
    } else {
      // Long input gathers into a low loose roll resting on the tabletop. Its
      // lowest outer turn stays on the table; it never coils above the machine.
      const extra = extension - drape.length;
      const discriminant = Math.max(
        0,
        coilOuterRadius ** 2 - 2 * growth * extra,
      );
      const angle = (2 * extra) / (coilOuterRadius + Math.sqrt(discriminant));
      const r = coilOuterRadius - growth * angle;
      const sin = Math.sin(angle),
        cos = Math.cos(angle);
      y = PAPER_ROUTE.tableHeight + coilOuterRadius - r * cos;
      z = PAPER_ROUTE.gatherZ - r * sin;
      dy = r * sin + growth * cos;
      dz = -r * cos + growth * sin;
    }
    // Cross product of the across-sheet and longitudinal derivatives. Offsets
    // follow the real surface normal, retaining solid thickness even at edges.
    const normalLength = Math.hypot(bowAcross * dz, -dz, dy + bowSlope);
    return result.set(
      x + ((bowAcross * dz) / normalLength) * thickness * side,
      y + bow + (-dz / normalLength) * thickness * side,
      z + ((dy + bowSlope) / normalLength) * thickness * side,
    );
  }

  function updateGeometry() {
    visibleLength = initialLength + Math.max(feed, 0);
    const rolledLength = Math.max(0, visibleLength - arcLength - drape.length);
    coilOuterRadius = Math.sqrt(coreRadius ** 2 + 2 * growth * rolledLength);
    // Keep the spiral smooth for long native edits without paying for a very
    // large mesh while the visitor has only typed a few lines.
    const segments = Math.max(
      160,
      Math.min(2048, 2 ** Math.ceil(Math.log2(visibleLength / 0.035))),
    );
    if (segments !== along) {
      allocateGeometry(segments);
      mesh.geometry = geometry;
    }
    for (let side = 0; side < 2; side++)
      for (let j = 0; j <= along; j++) {
        const v = j / along;
        const edge = Math.sin(v * 87) * 0.004 + Math.sin(v * 153) * 0.002;
        const topFactor = Math.pow(v, 24);
        for (let i = 0; i <= across; i++) {
          const x = sampleXs[i] + (i === 0 ? edge : i === across ? -edge : 0);
          const distance = v * visibleLength + topFactor * tornOffsets[i];
          const point = pathAt(distance, x, side === 0 ? 1 : -1, samplePoint);
          const index = side * planeVertices + j * (across + 1) + i;
          positions[index * 3] = point.x;
          positions[index * 3 + 1] = point.y;
          positions[index * 3 + 2] = point.z;
          uvs[index * 2] = i / across;
          uvs[index * 2 + 1] = distance / textureSpan;
        }
      }

    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.uv.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    texture.offset.y = (targetFeed - feed) / textureSpan;
  }

  function paint() {
    const sx = canvas.width / width,
      sy = canvas.height / textureSpan;
    const source = material.map?.image;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#baa16c";
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (source) {
      const pattern = context.createPattern(source, "repeat");
      context.fillStyle = pattern;
      context.save();
      context.translate(0, (targetFeed * sy) % source.height);
      context.fillRect(
        0,
        -source.height,
        canvas.width,
        canvas.height + source.height * 2,
      );
      context.restore();
    }
    context.font = `${(pitch / 0.6) * sx}px "DM Mono", monospace`;
    context.textBaseline = "middle";
    let spanIndex = 0;
    layout.lines.forEach((line, row) => {
      const distance = printDistance + (layout.row - row) * LINE_FEED;
      if (distance < 0.025 || distance > textureSpan - 0.1) return;
      const y = (textureSpan - distance) * sy;
      let sourceIndex = layout.lineStarts[row];
      [...line].forEach((character, column) => {
        while (inkSpans[spanIndex] && sourceIndex >= inkSpans[spanIndex].end)
          spanIndex++;
        const ownerInk =
          inkSpans[spanIndex] &&
          sourceIndex >= inkSpans[spanIndex].start &&
          sourceIndex < inkSpans[spanIndex].end;
        const wobble = Math.sin((row * 39 + column * 11) * 3.13) * 0.55;
        context.fillStyle = ownerInk ? OWNER_INK : "#20160f";
        context.globalAlpha = ownerInk
          ? 1
          : 0.81 + (Math.sin(row * 13 + column * 47) + 1) * 0.075;
        context.fillText(character, (margin + column * pitch) * sx, y + wobble);
        sourceIndex += character.length;
      });
    });
    context.globalAlpha = 1;
    if (!text) {
      context.font = `${0.078 * sx}px "DM Mono", monospace`;
      context.fillStyle = "#6d583a";
      context.fillText(
        "A PAGE LEFT UNFINISHED",
        margin * sx,
        (textureSpan - 1.45) * sy,
      );
    }
    if (focused) {
      const x = (margin + layout.column * pitch) * sx;
      const y = (textureSpan - printDistance) * sy;
      context.fillStyle = "#50351f";
      context.fillRect(x, y - 0.065 * sy, 1.8, 0.13 * sy);
    }
    texture.needsUpdate = true;
  }

  function setWriting(value, caret = value.length, spans = []) {
    text = value;
    selection = caret;
    inkSpans = spans.map(({ start, end }) => ({ start, end }));
    layout = layoutWriting(text, selection);
    targetFeed = layout.row * LINE_FEED;
    paint();
    texture.offset.y = (targetFeed - feed) / textureSpan;
    return {
      feed: targetFeed,
      carriage: width / 2 - margin - layout.column * pitch,
      row: layout.row,
      column: layout.column,
    };
  }

  updateGeometry();
  paint();
  return {
    mesh,
    width,
    pitch,
    printDistance,
    arcLength,
    drapeLength: drape.length,
    initialLength,
    printAngle,
    drapePoint(extension, x = 0, side = -1) {
      const point = pathAt(arcLength + extension, x, side);
      return point;
    },
    setWriting,
    setFeed(value) {
      feed = value;
      updateGeometry();
    },
    setFocus(value) {
      focused = value;
      paint();
    },
    get feed() {
      return feed;
    },
    get targetFeed() {
      return targetFeed;
    },
    get visibleLength() {
      return visibleLength;
    },
    get layout() {
      return layout;
    },
    contactPoint() {
      return pathAt(printDistance);
    },
    dispose() {
      geometry.dispose();
      texture.dispose();
      paperMaterial.dispose();
    },
  };
}
