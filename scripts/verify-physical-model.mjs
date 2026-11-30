import assert from "node:assert/strict";
import * as THREE from "three";
import { createPhysicalTypewriter } from "../src/physical-typewriter.js";
import {
  createPhysicalPaper,
  layoutWriting,
  LINE_FEED,
  OWNER_INK,
  PAPER_COLUMNS,
  PAPER_ROUTE,
  createPaperDrapeRoute,
} from "../src/physical-paper.js";

// Canvas only supplies painting surfaces in this Node check. Geometry,
// transformations, materials, paper topology and mechanisms are the production
// modules. No renderer, browser state or substituted mechanism is involved.
const originalDocument = globalThis.document;
const paintedText = [];
const canvasContext = {
  fillText(text, x, y) {
    paintedText.push({
      text,
      x,
      y,
      color: this.fillStyle,
      alpha: this.globalAlpha,
    });
  },
  fillRect() {},
  clearRect() {},
  getImageData(_x, _y, width, height) {
    return { data: new Uint8ClampedArray(width * height * 4).fill(128) };
  },
  putImageData() {},
  save() {},
  restore() {},
  translate() {},
  createPattern() {
    return null;
  },
};
globalThis.document = {
  createElement(name) {
    assert.equal(name, "canvas");
    return { width: 0, height: 0, getContext: () => ({ ...canvasContext }) };
  },
};

const materials = Object.fromEntries(
  ["iron", "edge", "brass", "keyFace", "rubber", "paper", "wood"].map(
    (name) => [name, new THREE.MeshStandardMaterial()],
  ),
);
let machine;
let paper;

function close(actual, expected, tolerance, description) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${description}: expected ${expected}, received ${actual}`,
  );
}

// Return an actual mesh vertex, rather than an arbitrary mathematical marker.
function meshProbe(component, predicate = () => true) {
  component.updateWorldMatrix(true, true);
  let probe;
  component.traverse((object) => {
    if (!object.isMesh || probe) return;
    const positions = object.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const vertex = new THREE.Vector3().fromBufferAttribute(positions, i);
      const componentPoint = component.worldToLocal(
        object.localToWorld(vertex.clone()),
      );
      if (predicate(componentPoint)) {
        probe = { object, vertex };
        break;
      }
    }
  });
  assert.ok(probe, `No solid vertex found in ${component.name}`);
  return probe;
}
function worldPosition(probe) {
  probe.object.updateWorldMatrix(true, false);
  return probe.object.localToWorld(probe.vertex.clone());
}
function paperBounds() {
  paper.mesh.geometry.computeBoundingBox();
  return paper.mesh.geometry.boundingBox.clone();
}
function paperThickness() {
  const position = paper.mesh.geometry.attributes.position;
  const surfaceVertices = position.count / 2;
  assert.ok(Number.isInteger(surfaceVertices));
  let minimum = Infinity,
    maximum = 0;
  for (let i = 0; i < surfaceVertices; i++) {
    const front = new THREE.Vector3().fromBufferAttribute(position, i);
    const back = new THREE.Vector3().fromBufferAttribute(
      position,
      i + surfaceVertices,
    );
    const thickness = front.distanceTo(back);
    minimum = Math.min(minimum, thickness);
    maximum = Math.max(maximum, thickness);
  }
  close(minimum, 0.006, 0.000002, "Minimum physical sheet thickness");
  close(maximum, 0.006, 0.000002, "Maximum physical sheet thickness");
  return { minimum, maximum };
}

try {
  machine = createPhysicalTypewriter(materials);
  machine.group.updateMatrixWorld(true);
  const keys = [...new Set(machine.keys.values())];
  const typebars = [...new Set(machine.typebars.values())];
  assert.equal(keys.length, 48, "Every physical key must remain articulated");
  assert.equal(typebars.length, 45, "Each printable key needs its own typebar");

  for (const key of keys) {
    const restY = key.group.position.y;
    const restLinkage = key.linkage.rotation.x;
    const capProbe = meshProbe(key.group);
    const restVertex = worldPosition(capProbe);
    key.setDepression(1);
    close(key.group.position.y, restY - 0.115, 1e-9, key.group.name);
    assert.ok(
      Math.abs(key.linkage.rotation.x - restLinkage) > 0.2,
      `${key.group.name}: under-key linkage must pivot`,
    );
    assert.ok(
      restVertex.y - worldPosition(capProbe).y > 0.105,
      `${key.group.name}: real cap/stem vertex must descend`,
    );
    key.setDepression(0);
    close(key.group.position.y, restY, 1e-9, "Key returns to rest");
    close(key.linkage.rotation.x, restLinkage, 1e-9, "Linkage returns to rest");
  }

  let maximumContactError = 0;
  let minimumSlugTravel = Infinity;
  for (const typebar of typebars) {
    typebar.setTravel(0);
    const restingTip = typebar.getTipWorldPosition();
    typebar.setTravel(1);
    const impactTip = typebar.getTipWorldPosition();
    const error = impactTip.distanceTo(machine.printPoint);
    maximumContactError = Math.max(maximumContactError, error);
    minimumSlugTravel = Math.min(
      minimumSlugTravel,
      restingTip.distanceTo(impactTip),
    );
    assert.ok(error < 1e-6, `${typebar.group.name}: slug misses the paper`);
    assert.ok(
      restingTip.distanceTo(impactTip) > 2,
      `${typebar.group.name}: full rigid slug stroke must be visible`,
    );
    typebar.setTravel(0);
    assert.ok(
      typebar.getTipWorldPosition().distanceTo(restingTip) < 1e-9,
      `${typebar.group.name}: rigid arm must spring back to its original rest`,
    );
  }

  paper = createPhysicalPaper({
    anchor: machine.paperAnchor,
    center: machine.platenCenter,
    radius: machine.platenRadius,
    printPoint: machine.printPoint,
    material: materials.paper,
  });
  assert.ok(
    paper.contactPoint().distanceTo(machine.printPoint) < 0.002,
    "Paper surface must meet the actual metal slug contact point",
  );
  assert.ok(
    machine.printPoint.y > machine.platenCenter.y &&
      machine.printPoint.z > machine.platenCenter.z,
    "The newest-ink impact is on the visible upper front of the roller",
  );
  const halfGlyphHeight = paper.pitch / 1.2;
  assert.ok(
    paper.printDistance + LINE_FEED + halfGlyphHeight < paper.arcLength,
    "The previous row, including its full glyph height, must stay on the visible roller before the free drape",
  );
  close(
    paper.printAngle,
    PAPER_ROUTE.printAngle,
    1e-9,
    "Ink and actual slug use the same physical print angle",
  );
  assert.ok(
    machine.supportMesh.parent === machine.paperSupport &&
      machine.paperSupport.parent === machine.carriage,
    "The short lower deflector must travel with the platen and paper carriage",
  );
  const supportPositions = machine.supportMesh.geometry.attributes.position;
  const supportSurfaceVertices = supportPositions.count / 2;
  for (let row = 0; row <= 42; row++) {
    const extension =
      (row / 42) * machine.paperSupport.userData.deflectorLength;
    const actualPaperBack = paper.drapePoint(extension, 0, -1);
    const actualMetalTop = new THREE.Vector3().fromBufferAttribute(
      supportPositions,
      row * 17 + 8,
    );
    close(
      actualPaperBack.distanceTo(actualMetalTop),
      0.0008,
      2e-6,
      "Paper back stays seated against actual curved lower deflector vertices",
    );
    const metalBack = new THREE.Vector3().fromBufferAttribute(
      supportPositions,
      supportSurfaceVertices + row * 17 + 8,
    );
    close(
      metalBack.distanceTo(actualMetalTop),
      0.028,
      2e-6,
      "Paper support retains solid steel thickness",
    );
  }
  assert.ok(
    machine.paperSupport.userData.deflectorLength < 0.15,
    "Only a short lower deflector holds the sheet; the free leaf has no upright frame",
  );
  let upperSupportVertices = 0;
  machine.paperSupport.traverse((object) => {
    if (!object.geometry) return;
    const p = object.geometry.attributes.position;
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) > 1.48) upperSupportVertices++;
  });
  assert.equal(
    upperSupportVertices,
    0,
    "No tall rest, horizontal crossbars or retaining clips make the paper look like a metal panel",
  );
  const drapeRoute = createPaperDrapeRoute(
    machine.platenCenter,
    machine.platenRadius,
  );
  assert.equal(machine.pressureWheels.length, 2);
  const pressureRoute = drapeRoute.sample(0.11);
  pressureRoute.position.addScaledVector(
    pressureRoute.normal,
    PAPER_ROUTE.thickness,
  );
  for (const wheel of machine.pressureWheels) {
    assert.equal(wheel.parent, machine.carriage);
    const surface = pressureRoute.position.clone();
    surface.x = wheel.position.x;
    close(
      wheel.position.distanceTo(surface),
      0.066,
      1e-6,
      "Real margin pressure-wheel circumference meets the supported paper surface",
    );
  }
  paintedText.length = 0;
  paper.setWriting("A", 1);
  const impression = paintedText.find((entry) => entry.text === "A");
  assert.ok(impression, "Production paper painter emits the new impression");
  const textureImage = paper.mesh.material.map.image;
  close(
    impression.y,
    (5.2 - paper.printDistance) * (textureImage.height / 5.2),
    1e-9,
    "Newest ink is painted at the actual slug distance, never an independent visible offset",
  );
  let nearestContactVertex = Infinity;
  const paperPositions = paper.mesh.geometry.attributes.position;
  const paperSurfaceCount = paperPositions.count / 2;
  for (let i = 0; i < paperSurfaceCount; i++) {
    nearestContactVertex = Math.min(
      nearestContactVertex,
      new THREE.Vector3()
        .fromBufferAttribute(paperPositions, i)
        .distanceTo(machine.printPoint),
    );
  }
  assert.ok(
    nearestContactVertex < 0.015,
    "The physical print line is represented by actual sheet mesh vertices",
  );
  const mixedInk = "x".repeat(PAPER_COLUMNS - 1) + "😀R\nED\nv";
  const ownerSpans = [{ start: PAPER_COLUMNS + 1, end: PAPER_COLUMNS + 5 }];
  assert.deepEqual(layoutWriting(mixedInk).lineStarts, [0, 35, 37, 40]);
  paintedText.length = 0;
  paper.setWriting(mixedInk, mixedInk.length, ownerSpans);
  for (const character of ["R", "E", "D"]) {
    const impression = paintedText.find((entry) => entry.text === character);
    assert.equal(
      impression?.color,
      OWNER_INK,
      "Owner ink keeps its source range across wraps and newlines",
    );
    assert.equal(impression.alpha, 1, "Blood-red owner ink stays fully opaque");
  }
  for (const character of ["x", "😀", "v"])
    assert.equal(
      paintedText.find((entry) => entry.text === character)?.color,
      "#20160f",
      "Unspanned visitor ink remains dark after a surrogate pair",
    );
  ownerSpans[0].start = 0;
  paintedText.length = 0;
  paper.setFocus(true);
  assert.equal(
    paintedText.find((entry) => entry.text === "x")?.color,
    "#20160f",
    "A later repaint does not borrow mutable caller ranges",
  );
  assert.equal(
    paintedText.find((entry) => entry.text === "R")?.color,
    OWNER_INK,
  );
  paper.setFocus(false);
  paper.setWriting("", 0);
  function physicalPaperSample(distance, side = 0) {
    const geometry = paper.mesh.geometry;
    const p = geometry.attributes.position,
      uv = geometry.attributes.uv;
    const surfaceVertices = p.count / 2,
      rows = surfaceVertices / 33;
    const offset = side * surfaceVertices;
    for (let row = 0; row < rows - 1; row++) {
      const a = offset + row * 33 + 16,
        b = a + 33;
      const da = uv.getY(a) * 5.2,
        db = uv.getY(b) * 5.2;
      if (distance >= da && distance <= db)
        return new THREE.Vector3()
          .fromBufferAttribute(p, a)
          .lerp(
            new THREE.Vector3().fromBufferAttribute(p, b),
            (distance - da) / (db - da),
          );
    }
    throw new Error(
      `Requested distance ${distance} is outside the actual paper mesh`,
    );
  }
  const seatedDistances = [0.02, 0.07, 0.11].map(
    (extension) => paper.arcLength + extension,
  );
  const seatedGeometry = seatedDistances.map((distance) =>
    physicalPaperSample(distance),
  );
  const initialTail = physicalPaperSample(paper.visibleLength - 0.015);
  assert.ok(
    initialTail.y < machine.printPoint.y - 0.7 && initialTail.z < -2.8,
    "The initial real free-sheet tail hangs well below the crown behind the machine",
  );
  assert.ok(
    initialTail.y > 0.15,
    "The initial leaf hangs above the table rather than appearing clipped through it",
  );
  const initialDrapeSamples = [0.12, 0.4, 0.8, 1.2, 1.55].map((extension) =>
    physicalPaperSample(paper.arcLength + extension),
  );
  assert.ok(
    initialDrapeSamples[1].y > initialDrapeSamples[2].y &&
      initialDrapeSamples[2].y > initialDrapeSamples[3].y &&
      initialDrapeSamples[3].y > initialDrapeSamples[4].y,
    "Actual free-sheet mesh follows a broad gravity bend and descending tail",
  );
  assert.ok(
    initialDrapeSamples[0].y < 1.43,
    "The leaf has a small natural crown, not an upright rigid panel",
  );
  const directionHigh = initialDrapeSamples[2]
    .clone()
    .sub(initialDrapeSamples[1])
    .normalize();
  const directionLow = initialDrapeSamples[4]
    .clone()
    .sub(initialDrapeSamples[3])
    .normalize();
  assert.ok(
    directionHigh.dot(directionLow) < 0.95,
    "Free-sheet geometry visibly curves down rather than extending as a flat metal plate",
  );
  for (const lines of [0, 3, 7]) {
    paper.setFeed(LINE_FEED * lines);
    seatedDistances.forEach((distance, index) => {
      assert.ok(
        physicalPaperSample(distance).distanceTo(seatedGeometry[index]) < 0.003,
        "Paper remains held at the short lower guide while actual free material feeds down",
      );
    });
    const freeTail = physicalPaperSample(paper.visibleLength - 0.02);
    assert.ok(
      freeTail.y < 0.4 && freeTail.z < -2.9,
      "Fed free-sheet material gathers down by the tabletop rather than lifting into the air",
    );
  }
  paper.setFeed(0);
  const initialBounds = paperBounds();
  const initialPositions =
    paper.mesh.geometry.attributes.position.array.slice();
  const initialUVs = paper.mesh.geometry.attributes.uv.array.slice();
  const initialTextureOffset = paper.mesh.material.map.offset.y;
  paperThickness();
  assert.ok(
    paper.mesh.geometry.index.count / 3 > 20000,
    "Sheet must retain curved front, back and joined-edge solid triangles",
  );
  paper.setFeed(LINE_FEED * 3);
  const fedBounds = paperBounds();
  assert.ok(
    fedBounds.min.y < initialBounds.min.y - 0.15,
    "Feeding must lower the actual free tail onto the table",
  );
  assert.ok(
    fedBounds.min.z < initialBounds.min.z - 0.15,
    "Feeding must extend real material down and behind the platen",
  );
  assert.ok(
    paper.mesh.geometry.attributes.position.array.some(
      (value, index) => Math.abs(value - initialPositions[index]) > 0.1,
    ),
    "Paper feed must deform real 3D geometry",
  );
  assert.ok(
    paper.mesh.geometry.attributes.uv.array.some(
      (value, index) => Math.abs(value - initialUVs[index]) > 0.1,
    ),
    "Ink UVs must follow the additional physical sheet length",
  );
  assert.ok(
    Math.abs(paper.mesh.material.map.offset.y - initialTextureOffset) > 0.1,
    "Ink material must advance with physical feed",
  );
  const thickness = paperThickness();
  paper.setFeed(LINE_FEED * 8);
  const eightLineLength = paper.visibleLength;
  const eightLinePositions =
    paper.mesh.geometry.attributes.position.array.slice();
  paper.setFeed(LINE_FEED * 12);
  close(
    paper.visibleLength - eightLineLength,
    LINE_FEED * 4,
    1e-9,
    "Sheet keeps feeding beyond the first few lines",
  );
  assert.ok(
    paper.mesh.geometry.attributes.position.array.some(
      (value, index) => Math.abs(value - eightLinePositions[index]) > 0.1,
    ),
    "Later feeds must keep rolling actual vertices, not just ink UVs",
  );
  paperThickness();
  paper.setFeed(LINE_FEED * 1200);
  const longBounds = paperBounds();
  assert.ok(
    longBounds.min.z > -3.879 &&
      longBounds.max.y < 1.6 &&
      longBounds.min.y > 0.029,
    "Maximum native input gathers into a low tabletop-supported roll within the actual desk",
  );
  assert.ok(
    paper.mesh.geometry.attributes.position.count > initialPositions.length / 3,
    "Long rolls need additional real geometry to keep each turn smooth",
  );
  assert.ok(
    paper.mesh.geometry.attributes.position.array.every(Number.isFinite),
    "Long-feed roll vertices stay finite",
  );
  paperThickness();
  paper.setFeed(0);
  const restoredBounds = paperBounds();
  assert.ok(
    restoredBounds.min.distanceTo(initialBounds.min) < 1e-6 &&
      restoredBounds.max.distanceTo(initialBounds.max) < 1e-6,
    "Reversing paper feed must restore the same physical sheet geometry",
  );

  const empty = paper.setWriting("");
  const word = paper.setWriting("AB");
  const newline = paper.setWriting("AB\n");
  close(word.feed, 0, 1e-9, "Same-line writing does not feed paper");
  close(
    word.carriage,
    empty.carriage - 2 * paper.pitch,
    1e-9,
    "Character escapement",
  );
  close(newline.feed, LINE_FEED, 1e-9, "Newline requests actual line feed");
  close(
    newline.carriage,
    empty.carriage,
    1e-9,
    "Newline requests carriage return",
  );
  assert.deepEqual(
    { row: newline.row, column: newline.column },
    { row: 1, column: 0 },
  );
  const multiline = paper.setWriting("ONE\nTWO\nTHREE\nFOUR");
  close(multiline.feed, LINE_FEED * 3, 1e-9, "Multiline feed target");
  close(paper.targetFeed, multiline.feed, 1e-9, "Stored physical feed target");
  assert.deepEqual(
    { row: multiline.row, column: multiline.column },
    { row: 3, column: 4 },
  );
  const midText = paper.setWriting("ABC\nDEFG", 5);
  assert.deepEqual(
    { row: midText.row, column: midText.column },
    { row: 1, column: 1 },
    "Caret in the middle of native text determines mechanical position",
  );
  assert.deepEqual(layoutWriting("ABC\nDEFG", 2), {
    lines: ["ABC", "DEFG"],
    lineStarts: [0, 4],
    row: 0,
    column: 2,
    columns: PAPER_COLUMNS,
  });
  assert.deepEqual(layoutWriting("ABC", 0), {
    lines: ["ABC"],
    lineStarts: [0],
    row: 0,
    column: 0,
    columns: PAPER_COLUMNS,
  });
  assert.deepEqual(layoutWriting("X".repeat(PAPER_COLUMNS)), {
    lines: ["X".repeat(PAPER_COLUMNS), ""],
    lineStarts: [0, PAPER_COLUMNS],
    row: 1,
    column: 0,
    columns: PAPER_COLUMNS,
  });
  const wrapped = paper.setWriting("X".repeat(PAPER_COLUMNS + 1));
  assert.deepEqual(
    { row: wrapped.row, column: wrapped.column },
    { row: 1, column: 1 },
  );
  close(wrapped.feed, LINE_FEED, 1e-9, "Soft wrap requests physical line feed");
  close(
    wrapped.carriage,
    empty.carriage - paper.pitch,
    1e-9,
    "Wrapped-line carriage",
  );

  const knobProbe = meshProbe(
    machine.platen,
    (point) => Math.abs(point.x) > 2.14 && Math.hypot(point.y, point.z) > 0.3,
  );
  const restingKnob = worldPosition(knobProbe);
  const restPlatenRotation = machine.platen.rotation.x;
  machine.platen.rotation.x =
    restPlatenRotation + (LINE_FEED * 3) / machine.platenRadius;
  assert.ok(
    restingKnob.distanceTo(worldPosition(knobProbe)) > 0.4,
    "Real fluted knob geometry must rotate with the paper platen",
  );
  machine.platen.rotation.x = restPlatenRotation;
  assert.ok(restingKnob.distanceTo(worldPosition(knobProbe)) < 1e-9);

  const handleProbe = meshProbe(
    machine.returnLever,
    (point) => point.x < -0.65 && point.z > 0.55,
  );
  const restingHandle = worldPosition(handleProbe);
  const restLeverRotation = machine.returnLever.rotation.y;
  machine.returnLever.rotation.y = restLeverRotation + 0.7;
  assert.ok(
    restingHandle.distanceTo(worldPosition(handleProbe)) > 0.5,
    "Actual left handle and knob must sweep around the mechanical pivot",
  );
  machine.returnLever.rotation.y = restLeverRotation;
  assert.ok(restingHandle.distanceTo(worldPosition(handleProbe)) < 1e-9);

  // The scene raises the machine onto a desk. Verify contacts through that
  // real parent transform; a local-only mathematical check would miss this.
  const table = new THREE.Group();
  table.position.y = 3.5;
  machine.group.scale.setScalar(0.58);
  machine.group.position.z = -0.35;
  machine.group.rotation.y = Math.PI;
  table.add(machine.group);
  table.updateMatrixWorld(true);
  const worldPrintPoint = machine.group.localToWorld(
    machine.printPoint.clone(),
  );
  close(
    worldPrintPoint.y,
    machine.printPoint.y * 0.58 + 3.5,
    1e-9,
    "Desk parent transform",
  );
  close(
    worldPrintPoint.z,
    -machine.printPoint.z * 0.58 - 0.35,
    1e-9,
    "Rear-facing room placement",
  );
  const worldPaperContact = paper.mesh.localToWorld(paper.contactPoint());
  assert.ok(worldPaperContact.distanceTo(worldPrintPoint) < 0.002);
  for (const typebar of typebars) {
    typebar.setTravel(1);
    assert.ok(
      typebar.getTipWorldPosition().distanceTo(worldPrintPoint) < 1e-6,
      `${typebar.group.name}: contact must survive the desk parent transform`,
    );
    typebar.setTravel(0);
  }

  let meshes = 0,
    vertices = 0,
    triangles = 0;
  machine.group.traverse((object) => {
    if (!object.isMesh) return;
    meshes++;
    const positions = object.geometry.attributes.position;
    vertices += positions.count;
    triangles += (object.geometry.index?.count ?? positions.count) / 3;
    assert.ok(
      positions.array.every(Number.isFinite),
      `${object.name}: finite solid vertices`,
    );
    const normals = object.geometry.attributes.normal;
    assert.ok(
      normals?.array.every(Number.isFinite),
      `${object.name}: finite lighting normals`,
    );
  });
  const machineBounds = new THREE.Box3().setFromObject(machine.group);
  const size = machineBounds.getSize(new THREE.Vector3());
  assert.ok(
    size.x > 5.2 * machine.group.scale.x &&
      size.y > 1.4 * machine.group.scale.y &&
      size.z > 4.9 * machine.group.scale.z,
    "Model and paper need true 3D bounds",
  );
  assert.ok(
    triangles > 100000,
    "Detailed mechanical geometry must remain solid",
  );

  console.log(
    `Physical geometry passed: ${keys.length} key/linkage travels, ${typebars.length} rigid slug strikes/returns, short held guide, actual gravity drape and low table gather, visible current/previous rows and physical ink/contact, paper feed/thickness, caret/wrapping, platen and handle rotation, transformed scaled contacts.`,
  );
  console.log(
    `${meshes} meshes; ${vertices} finite vertices; ${triangles} triangles; maximum contact error ${maximumContactError.toExponential(2)}; minimum slug stroke ${minimumSlugTravel.toFixed(3)}; paper thickness ${thickness.minimum.toFixed(6)}–${thickness.maximum.toFixed(6)}.`,
  );
} finally {
  paper?.dispose();
  machine?.dispose();
  Object.values(materials).forEach((material) => material.dispose());
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
}
