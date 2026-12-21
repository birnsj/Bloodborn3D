import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { guardWebGLContext } from '../../runtime/webglContextGuard.js';
import { createThreeLightFromComponent } from '../../runtime/createThreeLight.js';
import { normalizeLensflareElements } from '../../components/LightComponent.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { attachPreviewScaleMarks } from '../preview/previewScaleMarksHost.js';

/**
 * Live perspective preview of a lensflare stack (Texture Editor–style left pane).
 */
export function LensflarePreviewCanvas({
  elements = [],
  lightColor = '#ffffff',
  spread = 1,
}) {
  const hostRef = useRef(null);
  const { assetResolver } = useAssetBrowser();
  const elementsKey = JSON.stringify(normalizeLensflareElements(elements));
  const spreadKey = Number.isFinite(Number(spread)) ? Number(spread) : 1;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1016');

    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 100);
    camera.position.set(0, 0.4, 3.2);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    const contextGuard = guardWebGLContext(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0x334455, 0.35);
    scene.add(ambient);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.MeshStandardMaterial({ color: '#1a2230', roughness: 0.9, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.6;
    scene.add(floor);
    const detachScaleMarks = attachPreviewScaleMarks(scene, { floorY: -0.6 });

    let disposed = false;
    let lightDispose = null;
    let lightRoot = null;
    let raf = 0;
    const clock = new THREE.Clock();

    const resolveTextureUrl = (assetId) => {
      const path = assetResolver?.getTextureUrl?.(assetId);
      return path || null;
    };

    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const rebuild = async () => {
      if (lightDispose) {
        try { lightDispose(); } catch { /* ignore */ }
        lightDispose = null;
      }
      if (lightRoot) {
        scene.remove(lightRoot);
        lightRoot = null;
      }
      const built = await createThreeLightFromComponent({
        lightType: 'point',
        color: lightColor || '#ffffff',
        intensity: 2.4,
        range: 800,
        castShadow: false,
        lensflareEnabled: true,
        lensflareElements: normalizeLensflareElements(JSON.parse(elementsKey)),
        lensflareSpread: spreadKey,
      }, { resolveTextureUrl });
      if (disposed) {
        built.dispose?.();
        return;
      }
      lightRoot = built.root;
      lightRoot.position.set(0, 0.35, 0);
      scene.add(lightRoot);
      lightDispose = built.dispose;
    };

    void rebuild();

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = clock.getElapsedTime();
      camera.position.x = Math.sin(t * 0.35) * 2.8;
      camera.position.z = Math.cos(t * 0.35) * 2.8;
      camera.position.y = 0.55 + Math.sin(t * 0.5) * 0.15;
      camera.lookAt(0, 0.2, 0);
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (lightDispose) {
        try { lightDispose(); } catch { /* ignore */ }
      }
      contextGuard.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      detachScaleMarks();
      floor.geometry.dispose();
      floor.material.dispose();
    };
  }, [assetResolver, elementsKey, lightColor, spreadKey]);

  return (
    <div
      ref={hostRef}
      className="bb-lensflare-preview"
      aria-label="Lensflare preview"
    />
  );
}
