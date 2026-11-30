import * as THREE from "three";

async function loadTile(loader, url, name) {
  try {
    const texture = await loader.loadAsync(url);
    texture.name = name;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  } catch {
    // Each surface can retain its procedural material if its image fails.
    return null;
  }
}

/** Original generated surface albedos for geometry, never a room image plate. */
export async function loadRoomSurfaceAssets() {
  const loader = new THREE.TextureLoader();
  const [timber, masonry, metal, enamel] = await Promise.all([
    loadTile(
      loader,
      "/materials/timber-gnarled-albedo-v1.jpg",
      "Original gnarly smoke-dark timber albedo",
    ),
    loadTile(
      loader,
      "/materials/masonry-eroded-albedo-v1.jpg",
      "Original eroded damp limestone albedo",
    ),
    loadTile(
      loader,
      "/materials/metal-oxidized-albedo-v1.jpg",
      "Original dull olive oxidized painted steel albedo",
    ),
    loadTile(
      loader,
      "/materials/typewriter-enamel-albedo-v1.jpg",
      "Original worn black typewriter enamel albedo",
    ),
  ]);
  return { timber, masonry, metal, enamel };
}
