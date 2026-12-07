import { useEffect } from 'react';

// window.__bloodboundViewport: harness / Academy / autosave bridge. Moved verbatim out of Viewport.jsx.
export function useViewportDebugBridge({
  runtimeRef,
  focusSelected,
  orbitRef,
  viewportScope,
  viewportPrefsRef,
  shellSizeRef,
  setViewportPrefs,
}) {
  // Harness / debug bridge for Phase 2F.6 acceptance.
  useEffect(() => {
    // Only the Level viewport publishes this slot: the autosave reads it and would take a nested view.
    if (viewportScope.isolated) return undefined;
    window.__bloodboundViewport = {
      getPrefs: () => ({ ...viewportPrefsRef.current }),
      setPrefs: (partial) => {
        setViewportPrefs({ ...viewportPrefsRef.current, ...partial });
      },
      getRuntime: () => runtimeRef.current,
      getShellSize: () => ({ ...shellSizeRef.current }),
      focusSelected: () => focusSelected(),
      /** Academy Tour / harness: rotate like RMB orbit (radians). */
      orbitCamera: ({ azimuth = 0, polar = 0 } = {}) => {
        const controls = orbitRef.current;
        if (!controls) return false;
        if (azimuth && typeof controls._rotateLeft === 'function') {
          controls._rotateLeft(azimuth);
        }
        if (polar && typeof controls._rotateUp === 'function') {
          controls._rotateUp(polar);
        }
        controls.update();
        return true;
      },
      measureFrameTimes: async (seconds = 0.4, {
        warmupFrames = 12,
        // Automation / background tabs often inject ~500–1000ms rAF gaps.
        // Discard those so median FPS reflects render cost, not focus stalls.
        stallMs = 120,
        settleStableFrames = 6,
        minSamples = 20,
      } = {}) => {
        const waitFrame = () => new Promise((r) => requestAnimationFrame(r));

        // Warm-up: discard early frames (shader compile, layout settle).
        for (let i = 0; i < warmupFrames; i += 1) {
          await waitFrame();
        }

        // Wait until rAF is healthy before the timed sample window.
        // Cap settle attempts tightly — background tabs throttle to ~1 FPS and
        // must not block the acceptance harness for minutes.
        let stable = 0;
        let last = performance.now();
        let settleGuard = 0;
        const settleCap = Math.max(settleStableFrames * 4, 24);
        while (stable < settleStableFrames && settleGuard < settleCap) {
          await waitFrame();
          const now = performance.now();
          const dt = now - last;
          last = now;
          settleGuard += 1;
          if (dt <= stallMs) stable += 1;
          else stable = 0;
        }

        const times = [];
        let discardedStalls = 0;
        last = performance.now();
        const end = last + seconds * 1000;
        const hardDeadline = performance.now() + Math.max(seconds * 1000, 1500) + 4000;
        // Keep sampling until the window ends *and* we have enough non-stall frames.
        while (performance.now() < end || times.length < minSamples) {
          if (performance.now() > hardDeadline) break;
          await waitFrame();
          const now = performance.now();
          const dt = now - last;
          last = now;
          if (dt > stallMs) {
            discardedStalls += 1;
            // Cap runaway waits if the tab stays throttled.
            if (discardedStalls > 12 && times.length === 0) break;
            continue;
          }
          times.push(dt);
          if (times.length >= minSamples && performance.now() >= end) break;
          // Hard cap so a throttled tab cannot spin forever.
          if (times.length + discardedStalls > 120) break;
        }
        const sorted = [...times].sort((a, b) => a - b);
        const avgMs = times.length
          ? times.reduce((a, b) => a + b, 0) / times.length
          : 0;
        const pct = (p) => {
          if (!sorted.length) return 0;
          const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
          return sorted[idx];
        };
        const medianMs = sorted.length
          ? (sorted.length % 2
            ? sorted[(sorted.length - 1) / 2]
            : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2)
          : 0;
        return {
          samples: times.length,
          discardedStalls,
          avgFrameMs: +avgMs.toFixed(2),
          medianFrameMs: +medianMs.toFixed(2),
          p95FrameMs: +pct(95).toFixed(2),
          minFrameMs: sorted.length ? +sorted[0].toFixed(2) : 0,
          maxFrameMs: sorted.length ? +sorted[sorted.length - 1].toFixed(2) : 0,
          avgFps: avgMs > 0 ? +(1000 / avgMs).toFixed(1) : 0,
          medianFps: medianMs > 0 ? +(1000 / medianMs).toFixed(1) : 0,
        };
      },
      /**
       * Snapshot renderer.info after an explicit info.reset() + one render.
       * Without reset, drawCalls/triangles accumulate across shadow/PP/depth passes
       * and prior frames — do not treat raw info as a single-pass cost.
       */
      measureGpuSnapshot: async ({ layoutMode = null } = {}) => {
        const rt = runtimeRef.current;
        const sv = rt?.sceneView;
        const renderer = sv?.renderer;
        if (!renderer?.info) return null;
        if (layoutMode && typeof window.__bloodboundViewport?.setPrefs === 'function') {
          window.__bloodboundViewport.setPrefs({ layoutMode });
          await new Promise((r) => requestAnimationFrame(r));
          await new Promise((r) => requestAnimationFrame(r));
        }
        renderer.info.reset();
        const t0 = performance.now();
        if (rt.viewportPanes?.length && sv.renderViewports) {
          sv.renderViewports(rt.viewportPanes);
        } else {
          sv.render?.(sv.camera);
        }
        if (renderer.getContext?.()?.finish) {
          try { renderer.getContext().finish(); } catch { /* ignore */ }
        }
        const cpuMs = +(performance.now() - t0).toFixed(2);
        const r = renderer.info.render;
        return {
          cpuSubmitMs: cpuMs,
          drawCalls: r.calls,
          triangles: r.triangles,
          points: r.points,
          lines: r.lines,
          geometries: renderer.info.memory?.geometries ?? null,
          textures: renderer.info.memory?.textures ?? null,
          paneCount: rt.viewportPanes?.length || 1,
          dpr: renderer.getPixelRatio?.() ?? null,
          size: sv._size ? { ...sv._size } : null,
        };
      },
    };
    return () => {
      delete window.__bloodboundViewport;
    };
  }, [setViewportPrefs, focusSelected, runtimeRef, viewportScope]);
}
