import * as THREE from "three";

// Abandoned webs are torn three-dimensional tangles, not neat radial icons.
// Every strand is a curved spatial thread attached beneath an actual joist.
export function createRoomAtmosphere() {
  const group = new THREE.Group();
  group.name = "Dust-laden tangled webs beneath the beams";
  let seed = 72819;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const threads = [];
  const dust = [];
  function thread(points, segments = 12) {
    const curve = new THREE.CatmullRomCurve3(points);
    let previous = curve.getPoint(0);
    for (let i = 1; i <= segments; i++) {
      const current = curve.getPoint(i / segments);
      threads.push(...previous.toArray(), ...current.toArray());
      previous = current;
    }
  }
  function tangle(origin, width, drop, depth, count) {
    const [ox, oy, oz] = origin;
    // Sagged fibers bridge several neighboring joists at uneven depths. Short
    // cross-links and broken hanging tails make loose dusty gauze at the joint.
    const fibers = [];
    for (let i = 0; i < count; i++) {
      const x = ox + random() * width;
      const z = oz + (random() - 0.5) * depth;
      const low = oy - (0.16 + random() ** 1.6 * drop);
      const endX = x + (random() - 0.5) * width * 0.75;
      const endZ = z + (random() - 0.5) * depth;
      const points = [
        new THREE.Vector3(x, oy + random() * 0.07, z),
        new THREE.Vector3(x + (endX - x) * 0.3, low, z + depth * 0.09),
        new THREE.Vector3(endX, low + drop * random() * 0.3, endZ),
      ];
      if (i % 3) points.push(new THREE.Vector3(endX + width * 0.15, oy, endZ));
      const curve = new THREE.CatmullRomCurve3(points);
      fibers.push(curve);
      thread(points);
      if (i % 4 === 0) {
        const point = curve.getPoint(0.4 + random() * 0.4);
        dust.push(...point.toArray());
        thread(
          [
            point,
            point.clone().add(new THREE.Vector3(0.05, -0.17, 0.04)),
            point
              .clone()
              .add(new THREE.Vector3(-0.04, -0.33 - random() * 0.5, 0)),
          ],
          8,
        );
      }
    }
    for (let i = 0; i < count * 2; i++) {
      const index = Math.floor(random() * (fibers.length - 1));
      const start = fibers[index].getPoint(0.25 + random() * 0.5);
      const end = fibers[index + 1].getPoint(0.2 + random() * 0.6);
      if (start.distanceTo(end) > width * 0.5) continue;
      const middle = start.clone().lerp(end, 0.5);
      middle.y -= 0.05 + random() * 0.1;
      thread([start, middle, end], 5);
    }
  }
  tangle([-3.75, 9.15, -0.65], 2.2, 1.3, 1.35, 68);
  tangle([1.4, 9.25, -2.8], 1.6, 0.75, 1.2, 20);
  tangle([-10.0, 9.05, -6.4], 1.8, 1.8, 1.7, 20);
  tangle([8.0, 9.0, 1.5], 1.6, 1.35, 1.2, 16);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(threads, 3),
  );
  const material = new THREE.LineBasicMaterial({
    color: "#b5a389",
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    fog: true,
  });
  const lines = new THREE.LineSegments(geometry, material);
  group.add(lines);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(dust, 3),
  );
  const dustMaterial = new THREE.PointsMaterial({
    color: "#8d7b60",
    size: 0.025,
    opacity: 0.15,
    transparent: true,
    depthWrite: false,
  });
  group.add(new THREE.Points(dustGeometry, dustMaterial));
  return {
    group,
    setLight(level) {
      material.opacity = level * 0.016;
      dustMaterial.opacity = level * 0.02;
    },
  };
}
