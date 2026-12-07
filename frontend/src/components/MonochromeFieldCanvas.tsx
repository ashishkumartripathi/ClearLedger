import React, { useEffect, useRef } from "react";
import * as THREE from "three";

export const MODE_NAMES = [
  "INTERFERENCE",
  "SPIRAL VORTEX",
  "DIAGONAL SHEAR",
  "PULSE LATTICE",
] as const;

interface MonochromeFieldCanvasProps {
  onTelemetryChange: (info: { modeName: string; seedHex: string }) => void;
  mutateTrigger: number;
}

export const MonochromeFieldCanvas: React.FC<MonochromeFieldCanvasProps> = ({
  onTelemetryChange,
  mutateTrigger,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef(mutateTrigger);
  const impulseFnRef = useRef<((worldX: number, worldZ: number) => void) | null>(null);

  useEffect(() => {
    if (mutateTrigger !== triggerRef.current) {
      triggerRef.current = mutateTrigger;
      impulseFnRef.current?.((Math.random() - 0.3) * 6, (Math.random() - 0.5) * 5);
    }
  }, [mutateTrigger]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050505);
    scene.fog = new THREE.FogExp2(0x050505, 0.055);

    // Elevated architectural 3/4 camera tilted right-to-left so left hero text has deep negative space
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(-8.2, 8.8, 12.2);
    camera.lookAt(2.4, 0.5, -0.8);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    // Studio Monochrome Lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.22);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
    keyLight.position.set(6, 14, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe5e5e5, 1.8);
    rimLight.position.set(-10, 6, -9);
    scene.add(rimLight);

    const cursorLight = new THREE.PointLight(0xffffff, 6.0, 12, 1.6);
    cursorLight.position.set(2, 3.2, 0);
    scene.add(cursorLight);

    // 36 x 24 Architectural Monolith Grid
    const cols = 36;
    const rows = 24;
    const total = cols * rows;
    const spacing = 0.56;

    const boxGeo = new THREE.BoxGeometry(0.42, 1.0, 0.42);
    // Anchor base at y=0 so columns rise cleanly upward
    boxGeo.translate(0, 0.5, 0);

    // Base color 0xffffff so setColorAt() directly controls matte charcoal (#1A1A1A) -> silver (#F5F5F5)
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.72,
      roughness: 0.28,
    });

    const instanced = new THREE.InstancedMesh(boxGeo, boxMat, total);
    instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // Offset grid slightly right/back so left hero area breathes cleanly in dark fog
    const offsetX = 2.6;
    const offsetZ = -0.6;
    const posX = new Float32Array(total);
    const posZ = new Float32Array(total);
    const heights = new Float32Array(total);
    const velocities = new Float32Array(total);
    const tiltsX = new Float32Array(total);
    const tiltsZ = new Float32Array(total);
    const wakeEnergy = new Float32Array(total);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        posX[idx] = (c - (cols - 1) / 2) * spacing + offsetX;
        posZ[idx] = (r - (rows - 1) / 2) * spacing + offsetZ;
        heights[idx] = 0.35;
      }
    }

    scene.add(instanced);

    // State for 4 unpredictable cross-fading modes + click shockwaves
    let modeA = 0;
    let modeB = 1;
    let modeBlend = 0;
    let seedVal = Math.random() * 100.0;
    let autoSwitchTimer = 0;

    interface Shockwave {
      x: number;
      z: number;
      birthTime: number;
    }
    const shockwaves: Shockwave[] = [];

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(99, 99);
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const cursorWorld = new THREE.Vector3(2.4, 0, -0.5);
    const smoothCursor = new THREE.Vector3(2.4, 0, -0.5);
    let hasPointer = false;

    const emitTelemetry = (modeIdx: number, sVal: number) => {
      const hex =
        "0x" + Math.floor((sVal % 100) * 65535).toString(16).toUpperCase().padStart(6, "0");
      onTelemetryChange({
        modeName: MODE_NAMES[modeIdx % MODE_NAMES.length],
        seedHex: hex,
      });
    };
    emitTelemetry(modeA, seedVal);

    const onPointerMove = (e: PointerEvent) => {
      pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      hasPointer = true;
      raycaster.setFromCamera(pointerNdc, camera);
      raycaster.ray.intersectPlane(groundPlane, cursorWorld);
    };

    const fireImpulse = (wx: number, wz: number) => {
      shockwaves.push({ x: wx, z: wz, birthTime: clock.getElapsedTime() });
      if (shockwaves.length > 4) shockwaves.shift();

      // Mutate mode & stochastic seed
      modeA = modeB;
      modeB = (modeB + 1 + Math.floor(Math.random() * 2)) % 4;
      modeBlend = 0;
      autoSwitchTimer = 0;
      seedVal = Math.random() * 100.0;
      emitTelemetry(modeB, seedVal);
    };
    impulseFnRef.current = fireImpulse;

    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("button, a, input")) return;
      const ndc = new THREE.Vector2(
        (e.clientX / window.innerWidth) * 2 - 1,
        -(e.clientY / window.innerHeight) * 2 + 1
      );
      const hit = new THREE.Vector3();
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(groundPlane, hit)) {
        fireImpulse(hit.x, hit.z);
      } else {
        fireImpulse(2.0, 0.0);
      }
    };

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("click", onClick);
    window.addEventListener("resize", onResize);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const restColor = new THREE.Color(0x1a1a1a);
    const midColor = new THREE.Color(0x737373);
    const peakColor = new THREE.Color(0xf5f5f5);

    const evalModeHeight = (mode: number, x: number, z: number, t: number, s: number): number => {
      const rx = x - offsetX;
      const rz = z - offsetZ;
      if (mode === 0) {
        // MODE 0 — Interference Ripples (irrational 1.0 & 1.618 ratios)
        const e1x = Math.sin(t * 0.45 + s) * 3.8;
        const e1z = Math.cos(t * 0.38 * 1.618 + s) * 2.6;
        const e2x = Math.cos(t * 0.31 * 1.618 - s) * 4.2;
        const e2z = Math.sin(t * 0.52 + s * 0.7) * 2.8;
        const d1 = Math.hypot(rx - e1x, rz - e1z);
        const d2 = Math.hypot(rx - e2x, rz - e2z);
        return 0.65 + 0.55 * Math.sin(d1 * 1.15 - t * 2.4) + 0.45 * Math.sin(d2 * 1.15 * 1.618 - t * 1.9);
      }
      if (mode === 1) {
        // MODE 1 — Spiral Vortex
        const r = Math.hypot(rx, rz);
        const theta = Math.atan2(rz, rx);
        return 0.75 + 0.72 * Math.sin(theta * 3.0 - r * 0.85 + t * 1.8 + s * 0.2);
      }
      if (mode === 2) {
        // MODE 2 — Diagonal Shear Tectonics
        const diag = rx * 0.72 + rz * 0.68;
        const step = Math.floor((diag + t * 1.1 + s) * 0.85) * 0.35;
        return 0.45 + Math.abs(Math.sin(step + rx * 0.15)) * 1.35;
      }
      // MODE 3 — Stochastic Pulse Lattice
      const qx = Math.sin(rx * 0.55 + t * 1.3 + s) * Math.cos(rz * 0.62 - t * 1.1 * 1.618);
      const qz = Math.sin((rx - rz) * 0.42 + t * 0.9 * 2.718);
      return 0.7 + (qx * 0.75 + qz * 0.45);
    };

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.04);
      const t = clock.getElapsedTime();

      // Slow organic mode cross-fading every ~11s
      autoSwitchTimer += dt;
      if (autoSwitchTimer > 11.0) {
        autoSwitchTimer = 0;
        modeA = modeB;
        modeB = (modeB + 1) % 4;
        modeBlend = 0;
        emitTelemetry(modeB, seedVal);
      }
      if (modeBlend < 1.0) {
        modeBlend = Math.min(modeBlend + dt * 0.45, 1.0);
      }

      if (hasPointer) {
        smoothCursor.lerp(cursorWorld, 0.14);
        cursorLight.position.set(smoothCursor.x, 3.2, smoothCursor.z);
      }

      // Prune expired shockwaves
      while (shockwaves.length > 0 && t - shockwaves[0].birthTime > 4.5) {
        shockwaves.shift();
      }

      const stiffness = 115.0;
      const damping = 11.5;

      for (let i = 0; i < total; i++) {
        const x = posX[i];
        const z = posZ[i];

        const hA = evalModeHeight(modeA, x, z, t, seedVal);
        const hB = evalModeHeight(modeB, x, z, t, seedVal);
        let targetH = Math.max(0.22, hA + (hB - hA) * modeBlend);

        let targetTiltX = 0;
        let targetTiltZ = 0;

        // Cursor magnetism + decaying wake within radius 4.2
        if (hasPointer) {
          const dx = smoothCursor.x - x;
          const dz = smoothCursor.z - z;
          const dist = Math.hypot(dx, dz);
          if (dist < 4.2) {
            const influence = Math.pow(1.0 - dist / 4.2, 1.6);
            wakeEnergy[i] = Math.max(wakeEnergy[i], influence);
            targetH += influence * 1.45;
            if (dist > 0.05) {
              targetTiltZ -= (dx / dist) * influence * 0.22;
              targetTiltX += (dz / dist) * influence * 0.22;
            }
          }
        }
        wakeEnergy[i] *= Math.exp(-dt * 2.2);
        targetH += wakeEnergy[i] * 0.35;

        // Shockwave impulse rings
        for (let s = 0; s < shockwaves.length; s++) {
          const sw = shockwaves[s];
          const age = t - sw.birthTime;
          const ringR = age * 9.5;
          const dSw = Math.hypot(x - sw.x, z - sw.z);
          const ringBand = Math.exp(-Math.pow(dSw - ringR, 2.0) * 0.55) * Math.exp(-age * 0.75);
          if (ringBand > 0.02) {
            targetH += ringBand * 2.2;
            velocities[i] += ringBand * 12.0 * dt;
          }
        }

        // Spring physics per monolith
        const force = (targetH - heights[i]) * stiffness - velocities[i] * damping;
        velocities[i] += force * dt;
        heights[i] = Math.max(0.18, heights[i] + velocities[i] * dt);

        tiltsX[i] += (targetTiltX - tiltsX[i]) * 0.14;
        tiltsZ[i] += (targetTiltZ - tiltsZ[i]) * 0.14;

        dummy.position.set(x, 0, z);
        dummy.rotation.set(tiltsX[i], 0, tiltsZ[i]);
        dummy.scale.set(1, heights[i], 1);
        dummy.updateMatrix();
        instanced.setMatrixAt(i, dummy.matrix);

        // Luminance modulation: deep matte charcoal (#1A1A1A) -> brushed silver (#737373) -> white (#F5F5F5)
        const energy = Math.min(Math.max((heights[i] - 0.35) / 2.2 + wakeEnergy[i] * 0.35, 0), 1);
        if (energy < 0.5) {
          color.copy(restColor).lerp(midColor, energy * 2.0);
        } else {
          color.copy(midColor).lerp(peakColor, (energy - 0.5) * 2.0);
        }
        instanced.setColorAt(i, color);
      }

      instanced.instanceMatrix.needsUpdate = true;
      if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;

      // Subtle damped camera parallax
      if (hasPointer) {
        const targetCamX = -8.2 + pointerNdc.x * 0.45;
        const targetCamY = 8.8 + pointerNdc.y * 0.35;
        camera.position.x += (targetCamX - camera.position.x) * 0.04;
        camera.position.y += (targetCamY - camera.position.y) * 0.04;
        camera.lookAt(2.4, 0.5, -0.8);
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      boxGeo.dispose();
      boxMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="fixed inset-0 z-0 cursor-crosshair" />;
};
