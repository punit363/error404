import * as THREE from "three";
import { createTypewriter, disposeObject } from "./typewriter.js";

// Authoring utility. The public storefront uses the saved PNG files.
export function renderCatalogue(products) {
  requestAnimationFrame(async () => {
    let renderer;
    try {
      await document.fonts.ready;
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(1);
      renderer.setSize(720, 510);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.55;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setClearColor(0x000000, 0);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight("#fff5da", "#646146", 3));
      const key = new THREE.DirectionalLight("#fff0d1", 4.5);
      key.position.set(-3, 6, 4);
      scene.add(key);
      const fill = new THREE.DirectionalLight("#d7e0e2", 2);
      fill.position.set(4, 2, -2);
      scene.add(fill);
      const camera = new THREE.PerspectiveCamera(35, 720 / 510, 0.1, 30);
      camera.position.set(3.1, 3.0, 5.5);
      camera.lookAt(0, 0.5, -0.15);
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(12, 12),
        new THREE.ShadowMaterial({ opacity: 0.16 }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = -0.12;
      shadow.receiveShadow = true;
      scene.add(shadow);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -3;
      key.shadow.camera.right = 3;
      key.shadow.camera.top = 3;
      key.shadow.camera.bottom = -3;
      key.shadow.normalBias = 0.03;
      for (let i = 0; i < products.length; i++) {
        const machine = createTypewriter(products[i]);
        machine.group.rotation.y = i === 2 ? -0.16 : 0.05;
        scene.add(machine.group);
        renderer.render(scene, camera);
        const image = document.querySelector(
          `[data-product="${i}"] .machine-image`,
        );
        image.src = renderer.domElement.toDataURL("image/png");
        image.classList.add("ready");
        scene.remove(machine.group);
        disposeObject(machine.group);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      disposeObject(scene);
    } catch (error) {
      // Names, prices, product dialogs, and the real missing-URL link work without WebGL.
      console.warn(
        "Catalogue previews are unavailable on this device.",
        error.message,
      );
    } finally {
      renderer?.dispose();
      renderer?.forceContextLoss();
    }
  });
}
