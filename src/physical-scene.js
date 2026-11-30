import * as THREE from "three";
import { gsap } from "gsap";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { createPhysicalMaterials } from "./physical-materials.js";
import { createPhysicalTypewriter } from "./physical-typewriter.js";
import { createPhysicalRoom } from "./physical-room.js";
import { createPhysicalPaper } from "./physical-paper.js";
import { createPhysicalMechanics } from "./physical-mechanics.js";
import { createRoomRelics } from "./room-relics.js";
import { createRoomAtmosphere } from "./room-atmosphere.js";
import { walkingGait } from "./walking-gait.js";

export function createPhysicalScene(
  host,
  {
    motionEnabled,
    onApproach,
    onPaper,
    onVirtualKey,
    onContextLost,
    onMechanism,
    surfaceMaps = {},
  },
) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.setAttribute(
    "aria-label",
    "A fully modeled basement and working mechanical typewriter",
  );
  renderer.domElement.dataset.renderer = "three-webgl";
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#000000");
  scene.fog = new THREE.FogExp2("#14110c", 0.018);
  const camera = new THREE.PerspectiveCamera(
    50,
    innerWidth / innerHeight,
    0.08,
    85,
  );
  camera.layers.enable(1);
  const materials = createPhysicalMaterials();
  const retiredTextures = new Set();
  if (surfaceMaps.enamel) {
    retiredTextures.add(materials.iron.map);
    materials.iron.map = surfaceMaps.enamel;
    materials.iron.color.set("#ffffff");
  }
  const room = createPhysicalRoom(materials);
  scene.add(room.group);
  const relics = createRoomRelics(materials);
  scene.add(relics);
  const atmosphere = createRoomAtmosphere();
  scene.add(atmosphere.group);
  const surfaceMaterials = new Set([materials.wood]);
  for (const group of [room.group, relics])
    group.traverse((object) => {
      for (const material of [object.material].flat().filter(Boolean))
        surfaceMaterials.add(material);
    });
  const bumpTiles = new Map();
  for (const material of surfaceMaterials) {
    const timber =
      material === materials.wood || /timber|wood/i.test(material.name);
    const masonry = /masonry/.test(material.name);
    const cabinet = /Oxidized olive iron filing cabinets/.test(material.name);
    const tile = timber
      ? surfaceMaps.timber
      : masonry
        ? surfaceMaps.masonry
        : cabinet
          ? surfaceMaps.metal
          : null;
    if (!tile) continue;
    for (const texture of [material.map, material.bumpMap])
      if (texture) retiredTextures.add(texture);
    if (!bumpTiles.has(tile)) {
      const bump = tile.clone();
      bump.colorSpace = THREE.NoColorSpace;
      bump.needsUpdate = true;
      bumpTiles.set(tile, bump);
    }
    material.map = tile;
    material.bumpMap = bumpTiles.get(tile);
    material.bumpScale = cabinet ? 0.025 : timber ? 0.025 : 0.035;
    material.color.set(cabinet ? "#ffffff" : timber ? "#c5bba7" : "#adb4b3");
    material.roughness = cabinet ? 0.91 : 0.96;
    if (cabinet) material.metalness = 0.28;
    material.needsUpdate = true;
  }
  if (surfaceMaps.masonry) {
    const groundTile = surfaceMaps.masonry.clone();
    groundTile.repeat.set(7, 13);
    groundTile.needsUpdate = true;
    const groundRelief = groundTile.clone();
    groundRelief.colorSpace = THREE.NoColorSpace;
    groundRelief.needsUpdate = true;
    for (const material of surfaceMaterials) {
      if (!/Basement floor|floor rubble/.test(material.name)) continue;
      for (const texture of [material.map, material.bumpMap])
        if (texture) retiredTextures.add(texture);
      material.map = groundTile;
      material.bumpMap = groundRelief;
      material.bumpScale = 0.045;
      material.color.set("#6d675e");
      material.needsUpdate = true;
    }
  }
  const machine = createPhysicalTypewriter(materials);
  machine.group.scale.setScalar(0.58);
  machine.group.position.set(0, room.deskHeight, -0.35);
  machine.group.rotation.y = Math.PI;
  scene.add(machine.group);
  const paper = createPhysicalPaper({
    anchor: machine.paperAnchor,
    center: machine.platenCenter,
    radius: machine.platenRadius,
    printPoint: machine.printPoint,
    material: materials.paper,
  });
  let dirty = true,
    shadowsDirty = true,
    disposed = false;
  const changed = () => {
    dirty = shadowsDirty = true;
  };
  const mechanics = createPhysicalMechanics(machine, paper, {
    motionEnabled,
    changed,
    onMechanism,
  });
  const hemisphere = new THREE.HemisphereLight("#b9b4a8", "#100e0b", 0.05);
  scene.add(hemisphere);
  // An original procedural room environment supplies soft reflections on iron;
  // the visible room and machine themselves remain actual modeled geometry.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const reflectionRoom = new RoomEnvironment();
  const environment = pmrem.fromScene(reflectionRoom, 0.025);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.07;
  reflectionRoom.dispose();
  pmrem.dispose();
  // The fixed bulb casts a detailed room shadow once. Moving mechanisms get a
  // separate live desk shadow, avoiding six cubemap renders on each keystroke.
  room.lamp.castShadow = true;
  room.lamp.shadow.mapSize.set(1024, 1024);
  room.lamp.shadow.autoUpdate = false;
  room.lamp.shadow.needsUpdate = true;
  room.lamp.shadow.normalBias = 0.018;
  const keyLight = new THREE.SpotLight(
    "#ffdbb6",
    25,
    28,
    Math.PI * 0.23,
    0.85,
    2,
  );
  keyLight.position.copy(room.lamp.position);
  keyLight.target.position.set(0, room.deskHeight, -0.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 25;
  keyLight.shadow.bias = -0.00012;
  keyLight.shadow.normalBias = 0.008;
  scene.add(keyLight, keyLight.target);
  const edgeLight = new THREE.DirectionalLight("#b9b4a8", 0.025);
  edgeLight.position.set(-5, 7, 2);
  scene.add(edgeLight);
  const floorBounce = new THREE.PointLight("#bea78a", 0.8, 14, 2);
  floorBounce.position.set(-1.5, 1.0, 4.8);
  scene.add(floorBounce);
  // A small optical bloom follows the actual bulb in 3D space. The surrounding
  // room is lit by physical lights, not a brightened reference photograph.
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = 64;
  const glowContext = glowCanvas.getContext("2d");
  const glowGradient = glowContext.createRadialGradient(32, 32, 1, 32, 32, 32);
  glowGradient.addColorStop(0, "rgba(255, 191, 103, .95)");
  glowGradient.addColorStop(0.18, "rgba(241, 126, 31, .32)");
  glowGradient.addColorStop(0.5, "rgba(206, 92, 19, .055)");
  glowGradient.addColorStop(1, "rgba(180, 63, 8, 0)");
  glowContext.fillStyle = glowGradient;
  glowContext.fillRect(0, 0, 64, 64);
  const glowTexture = new THREE.CanvasTexture(glowCanvas);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  const glowMaterial = new THREE.SpriteMaterial({
    map: glowTexture,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const bulbGlow = new THREE.Sprite(glowMaterial);
  // Optical bloom is visible in the beauty pass, never an occluding surface.
  bulbGlow.layers.set(1);
  bulbGlow.position.copy(room.lamp.position);
  bulbGlow.position.z += 0.16;
  bulbGlow.scale.setScalar(0.9);
  scene.add(bulbGlow);
  const dustPositions = new Float32Array(180 * 3);
  let dustSeed = 4319;
  const dustRandom = () => {
    dustSeed = (Math.imul(dustSeed, 1664525) + 1013904223) >>> 0;
    return dustSeed / 4294967296;
  };
  for (let i = 0; i < dustPositions.length; i += 3) {
    dustPositions[i] = (dustRandom() - 0.5) * 8;
    dustPositions[i + 1] = 2.8 + dustRandom() * 5.1;
    dustPositions[i + 2] = (dustRandom() - 0.5) * 7;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(dustPositions, 3),
  );
  const dustMaterial = new THREE.PointsMaterial({
    color: "#c8a777",
    size: 0.014,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  dust.name = "Dust motes in the bulb's narrow light";
  scene.add(dust);
  const roofCut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 12);
  renderer.clippingPlanes = [roofCut];
  const normalCamera = camera.clone();
  normalCamera.layers.set(0);
  const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, renderTarget);
  const beauty = new RenderPass(scene, camera);
  const contactShadows = new SSAOPass(scene, normalCamera, 1, 1, 20);
  contactShadows.kernelRadius = 0.4;
  contactShadows.minDistance = 0.0006;
  contactShadows.maxDistance = 0.012;
  const output = new OutputPass();
  composer.addPass(beauty);
  composer.addPass(contactShadows);
  composer.addPass(output);
  const roomPosition = new THREE.Vector3(0, 6.7, 15);
  const roomTarget = new THREE.Vector3(0, 5.0, -1);
  const standingPosition = machine.group.localToWorld(
    new THREE.Vector3(
      0,
      (roomPosition.y - room.deskHeight) / machine.group.scale.y,
      5.2,
    ),
  );
  const walkingPath = new THREE.CatmullRomCurve3([
    roomPosition,
    new THREE.Vector3(4.65, roomPosition.y, 7),
    new THREE.Vector3(4.5, roomPosition.y, standingPosition.z - 0.15),
    standingPosition,
  ]);
  walkingPath.arcLengthDivisions = 256;
  const deskTarget = new THREE.Vector3();
  const machineTarget = machine.group.localToWorld(
    new THREE.Vector3(-0.08, 0.75, 0),
  );
  const walkingTarget = machineTarget.clone();
  walkingTarget.y = 5;
  const view = { tilt: 0, read: 0 };
  let progress = 0,
    elapsed = 0,
    headX = 0,
    headY = 0,
    light = { power: 1, heat: 1 },
    storyLight = null,
    cameraMotion = true;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const tablePlane = new THREE.Plane(
    new THREE.Vector3(0, 1, 0),
    -room.deskHeight,
  );
  const planeHit = new THREE.Vector3();
  const abort = new AbortController();
  const { signal } = abort;
  const assignedKeys = new Set();
  for (const [character, key] of machine.keys)
    if (!assignedKeys.has(key)) {
      key.group.userData.key = character;
      assignedKeys.add(key);
    }
  machine.returnLever.userData.control = "Enter";
  machine.platen.userData.control = "Enter";

  function cameraPose() {
    const aspect = innerWidth / innerHeight;
    deskTarget.copy(machineTarget);
    if (innerWidth <= 1000) deskTarget.x -= machine.carriage.position.x * 0.25;
    // Pick the lens for the viewport before travel; arrival never zooms the
    // room or moves the eyes over the machine to manufacture an overhead shot.
    const standingFov = THREE.MathUtils.clamp(
      THREE.MathUtils.radToDeg(
        2 *
          Math.atan(
            Math.tan(THREE.MathUtils.degToRad(25)) / Math.min(aspect, 1),
          ),
      ),
      50,
      100,
    );
    let deskFov = standingFov;
    if (view.read > 0) {
      const paperTarget = machine.group.localToWorld(
        new THREE.Vector3(machine.carriage.position.x, 0.95, -2.65),
      );
      const paperDistance = standingPosition.distanceTo(paperTarget);
      const paperFov = THREE.MathUtils.clamp(
        THREE.MathUtils.radToDeg(
          2 *
            Math.atan(
              (Math.max(3.1, 3.8 / aspect) * machine.group.scale.x) /
                (2 * paperDistance),
            ),
        ),
        25,
        105,
      );
      deskTarget.lerp(paperTarget, view.read);
      deskFov = THREE.MathUtils.lerp(deskFov, paperFov, view.read);
    }
    // Walk to the table edge and stop. The final phase ONLY turns the head
    // downward from that same standing position, rather than taking a second
    // camera path up/over the table. Footsteps use real elapsed time.
    const {
      walk,
      stride,
      weight: gait,
    } = walkingGait(progress, elapsed, cameraMotion);
    const lookDown = THREE.MathUtils.smootherstep(progress, 0.78, 1);
    camera.position.copy(walkingPath.getPointAt(walk));
    // The optional inspection control is a deliberate sideways step. It is
    // inactive during the ordinary approach, as is the explicit reading zoom.
    camera.position.add(
      new THREE.Vector3(-0.8, 0, -0.3).multiplyScalar(view.tilt * lookDown),
    );
    const target = roomTarget
      .clone()
      .lerp(walkingTarget, walk)
      .lerp(deskTarget, lookDown);
    camera.position.x += Math.sin(stride) * 0.11 * gait;
    camera.position.y += (Math.cos(stride * 2) - 1) * 0.055 * gait;
    camera.position.z += Math.sin(stride * 2 + 0.8) * 0.035 * gait;
    camera.fov = THREE.MathUtils.lerp(standingFov, deskFov, lookDown);
    camera.lookAt(target);
    camera.rotateZ(Math.sin(stride) * 0.013 * gait);
    camera.rotateX(Math.sin(stride * 2 - 0.45) * 0.008 * gait);
    camera.rotateY(Math.sin(stride + 0.3) * 0.004 * gait);
    if (cameraMotion && progress < 1) {
      camera.rotateY(-headX * 0.26 * (1 - progress));
      camera.rotateX(headY * 0.15 * (1 - progress));
      camera.rotateZ(-headX * 0.008 * (1 - progress));
    }
    camera.updateProjectionMatrix();
    // Hide ceiling beams from the close desk camera; the paper drapes below.
    roofCut.constant = 12 - progress * progress * 6;
  }

  function draw(
    p = progress,
    x = headX,
    y = headY,
    level = light,
    move = cameraMotion,
    seconds = elapsed,
  ) {
    if (disposed) return;
    const change =
      p !== progress ||
      Math.abs(x - headX) > 0.0001 ||
      Math.abs(y - headY) > 0.0001 ||
      level.power !== light.power ||
      level.heat !== light.heat ||
      seconds !== elapsed ||
      move !== cameraMotion;
    progress = p;
    elapsed = seconds;
    headX = x;
    headY = y;
    light = level;
    cameraMotion = move;
    if (!dirty && !change && !mechanics.active) return;
    cameraPose();
    // The desk stays lit while approaching/typing. Room power cuts remain
    // instantaneous instead of blending with travel or retaining a dim floor.
    const power = storyLight ?? (progress > 0 ? 1 : level.power);
    const heat = storyLight ?? (progress > 0 ? 1 : level.heat);
    // Fill and reflections represent light bounced from this same bulb.
    // With its power cut there is no ambient source, sky glow or warm fog.
    hemisphere.intensity = 0.05 * power;
    edgeLight.intensity = 0.025 * power;
    scene.environmentIntensity = 0.07 * power;
    scene.fog.color.set(power > 0 ? "#14110c" : "#000000");
    room.lamp.color.set("#ffd6a5");
    room.lamp.intensity = 55 * power;
    keyLight.intensity = 25 * power;
    floorBounce.intensity = 0.8 * power;
    // Warmth lingers only at the actual filament, not across the screen. The
    // isolated ember emits no room light and dies before the longer black holds.
    room.filament.visible = heat > 0;
    room.filament.material.color.set(power ? "#ffca6f" : "#280500");
    room.filament.material.emissive.set(power ? "#ff7818" : "#ef4308");
    room.filament.material.emissiveIntensity = power ? 3 : heat * 3;
    bulbGlow.material.color.set(power ? "#ffffff" : "#ff490b");
    bulbGlow.material.opacity = power ? 0.35 : heat * 0.2;
    bulbGlow.scale.setScalar(power ? 0.9 : 0.2 + heat * 0.35);
    dustMaterial.opacity = 0.045 * power;
    atmosphere.setLight(power);
    bulbGlow.visible = progress < 0.75 && heat > 0;
    dust.visible = progress < 0.9;
    scene.fog.density = 0.018 - progress * 0.01;
    if (shadowsDirty) renderer.shadowMap.needsUpdate = true;
    normalCamera.copy(camera, false);
    normalCamera.layers.set(0);
    contactShadows.ssaoMaterial.uniforms.cameraProjectionMatrix.value.copy(
      camera.projectionMatrix,
    );
    contactShadows.ssaoMaterial.uniforms.cameraInverseProjectionMatrix.value.copy(
      camera.projectionMatrixInverse,
    );
    composer.render(0);
    dirty = shadowsDirty = false;
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
    contactShadows.setSize(
      Math.max(1, Math.round(innerWidth * 0.75)),
      Math.max(1, Math.round(innerHeight * 0.75)),
    );
    dirty = true;
    draw();
  }

  renderer.domElement.addEventListener(
    "pointerdown",
    (event) => {
      if (progress !== 0 && progress !== 1) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        (-(event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      if (progress === 0) {
        if (
          raycaster.intersectObject(machine.group, true).length ||
          (raycaster.ray.intersectPlane(tablePlane, planeHit) &&
            Math.abs(planeHit.x) < 3.65 &&
            planeHit.z > -2.95 &&
            planeHit.z < 1.95)
        )
          onApproach();
        return;
      }
      const hits = raycaster.intersectObject(machine.group, true);
      if (!hits.length) return;
      event.preventDefault();
      let object = hits[0].object;
      while (object && object !== machine.group) {
        if (object.userData.key) {
          onVirtualKey(object.userData.key);
          return;
        }
        if (object.userData.control) {
          onVirtualKey(object.userData.control);
          return;
        }
        if (object.userData.paper) {
          onPaper();
          return;
        }
        object = object.parent;
      }
      onPaper();
    },
    { signal },
  );
  renderer.domElement.addEventListener(
    "webglcontextlost",
    (event) => {
      event.preventDefault();
      onContextLost();
    },
    { signal },
  );

  resize();
  return {
    draw,
    resize,
    write: mechanics.write,
    whenIdle: mechanics.whenIdle,
    keyDown: mechanics.keyDown,
    keyUp: mechanics.keyUp,
    syncSelection: mechanics.syncSelection,
    reset: mechanics.reset,
    setFocus: mechanics.setFocus,
    setStoryLight(level) {
      if (disposed) return;
      storyLight = level === null ? null : level > 0 ? 1 : 0;
      dirty = true;
      draw();
    },
    setView(tilt, read) {
      gsap.to(view, {
        tilt,
        read,
        duration: motionEnabled() ? 0.65 : 0,
        ease: "power2.inOut",
        overwrite: true,
        onUpdate() {
          dirty = true;
          draw();
        },
      });
    },
    dispose() {
      if (disposed) return;
      mechanics.destroy();
      disposed = true;
      abort.abort();
      gsap.killTweensOf(view);
      paper.dispose();
      machine.dispose();
      const geometries = new Set(),
        allMaterials = new Set(),
        textures = new Set();
      for (const group of [room.group, relics, atmosphere.group])
        group.traverse((object) => {
          if (object.geometry) geometries.add(object.geometry);
          for (const material of [object.material].flat().filter(Boolean))
            allMaterials.add(material);
        });
      retiredTextures.forEach((texture) => textures.add(texture));
      for (const tile of Object.values(surfaceMaps))
        if (tile) textures.add(tile);
      Object.values(materials).forEach((material) =>
        allMaterials.add(material),
      );
      for (const material of allMaterials)
        for (const value of Object.values(material))
          if (value?.isTexture) textures.add(value);
      geometries.forEach((geometry) => geometry.dispose());
      textures.forEach((texture) => texture.dispose());
      allMaterials.forEach((material) => material.dispose());
      dustGeometry.dispose();
      dustMaterial.dispose();
      glowTexture.dispose();
      glowMaterial.dispose();
      environment.dispose();
      contactShadows.dispose();
      contactShadows.ssaoMaterial.dispose();
      contactShadows.noiseTexture.dispose();
      output.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
