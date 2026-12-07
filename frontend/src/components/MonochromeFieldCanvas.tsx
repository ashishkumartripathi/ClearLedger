import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export const MODE_NAMES = [
  "INTERFERENCE",
  "SPIRAL VORTEX",
  "SHEAR TECTONICS",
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
      impulseFnRef.current?.((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8);
    }
  }, [mutateTrigger]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030303);
    scene.fog = new THREE.FogExp2(0x030303, 0.032);

    // Camera framed so the 64x48 monolith sea bleeds past ALL four screen edges
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 120);
    camera.position.set(-2.2, 7.6, 10.2);
    camera.lookAt(0.4, 0.3, -2.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);

    // Post-processing: EffectComposer + RenderPass + UnrealBloomPass
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.42, // strength
      0.55, // radius
      0.68  // threshold
    );
    composer.addPass(bloomPass);

    // Studio Monochrome Lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.2);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
    keyLight.position.set(8, 16, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe5e5e5, 1.9);
    rimLight.position.set(-12, 7, -10);
    scene.add(rimLight);

    const cursorLight = new THREE.PointLight(0xffffff, 7.0, 14, 1.5);
    cursorLight.position.set(0, 3.5, -2);
    scene.add(cursorLight);

    // Layer 1: Infinite Horizon 64 x 48 Architectural Monolith Sea (3,072 instances)
    const cols = 64;
    const rows = 48;
    const total = cols * rows;
    const spacing = 0.54;

    const boxGeo = new THREE.BoxGeometry(0.42, 1.0, 0.42);
    boxGeo.translate(0, 0.5, 0);

    const boxMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.74,
      roughness: 0.26,
    });

    const instanced = new THREE.InstancedMesh(boxGeo, boxMat, total);
    instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const offsetX = 0.0;
    const offsetZ = -2.2;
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

    // Layer 2: Volumetric Monochrome Data Dust (2,500 particles)
    const dustCount = 2500;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustBase = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const i3 = i * 3;
      const x = (Math.random() - 0.5) * 34;
      const y = 0.4 + Math.random() * 11;
      const z = (Math.random() - 0.5) * 26 - 2;
      dustPositions[i3] = x;
      dustPositions[i3 + 1] = y;
      dustPositions[i3 + 2] = z;
      dustBase[i3] = x;
      dustBase[i3 + 1] = y;
      dustBase[i3 + 2] = z;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xd4d4d4,
      size: 0.045,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // 4 Unpredictable Cross-Fading Modes + Shockwaves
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
    const cursorWorld = new THREE.Vector3(0, 0, -2);
    const smoothCursor = new THREE.Vector3(0, 0, -2);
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
        fireImpulse(0, -2);
      }
    };

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("click", onClick);
    window.addEventListener("resize", onResize);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const restColor = new THREE.Color(0x161616);
    const midColor = new THREE.Color(0x737373);
    const peakColor = new THREE.Color(0xfafafa);

    const evalModeHeight = (mode: number, x: number, z: number, t: number, s: number): number => {
      const rx = x - offsetX;
      const rz = z - offsetZ;
      if (mode === 0) {
        const e1x = Math.sin(t * 0.42 + s) * 6.5;
        const e1z = Math.cos(t * 0.36 * 1.618 + s) * 4.5;
        const e2x = Math.cos(t * 0.29 * 1.618 - s) * 7.2;
        const e2z = Math.sin(t * 0.48 + s * 0.7) * 5.0;
        const d1 = Math.hypot(rx - e1x, rz - e1z);
        const d2 = Math.hypot(rx - e2x, rz - e2z);
        return 0.65 + 0.55 * Math.sin(d1 * 0.95 - t * 2.2) + 0.45 * Math.sin(d2 * 0.95 * 1.618 - t * 1.8);
      }
      if (mode === 1) {
        const r = Math.hypot(rx, rz);
        const theta = Math.atan2(rz, rx);
        return 0.75 + 0.72 * Math.sin(theta * 3.0 - r * 0.65 + t * 1.7 + s * 0.2);
      }
      if (mode === 2) {
        const diag = rx * 0.72 + rz * 0.68;
        const step = Math.floor((diag + t * 1.05 + s) * 0.75) * 0.35;
        return 0.45 + Math.abs(Math.sin(step + rx * 0.12)) * 1.35;
      }
      const qx = Math.sin(rx * 0.45 + t * 1.2 + s) * Math.cos(rz * 0.52 - t * 1.05 * 1.618);
      const qz = Math.sin((rx - rz) * 0.36 + t * 0.85 * 2.718);
      return 0.7 + (qx * 0.75 + qz * 0.45);
    };

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.04);
      const t = clock.getElapsedTime();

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
        cursorLight.position.set(smoothCursor.x, 3.5, smoothCursor.z);
      }

      while (shockwaves.length > 0 && t - shockwaves[0].birthTime > 5.0) {
        shockwaves.shift();
      }

      const stiffness = 110.0;
      const damping = 11.2;

      for (let i = 0; i < total; i++) {
        const x = posX[i];
        const z = posZ[i];

        const hA = evalModeHeight(modeA, x, z, t, seedVal);
        const hB = evalModeHeight(modeB, x, z, t, seedVal);
        let targetH = Math.max(0.22, hA + (hB - hA) * modeBlend);

        let targetTiltX = 0;
        let targetTiltZ = 0;

        if (hasPointer) {
          const dx = smoothCursor.x - x;
          const dz = smoothCursor.z - z;
          const dist = Math.hypot(dx, dz);
          if (dist < 4.5) {
            const influence = Math.pow(1.0 - dist / 4.5, 1.6);
            wakeEnergy[i] = Math.max(wakeEnergy[i], influence);
            targetH += influence * 1.55;
            if (dist > 0.05) {
              targetTiltZ -= (dx / dist) * influence * 0.22;
              targetTiltX += (dz / dist) * influence * 0.22;
            }
          }
        }
        wakeEnergy[i] *= Math.exp(-dt * 2.1);
        targetH += wakeEnergy[i] * 0.35;

        for (let s = 0; s < shockwaves.length; s++) {
          const sw = shockwaves[s];
          const age = t - sw.birthTime;
          const ringR = age * 11.0;
          const dSw = Math.hypot(x - sw.x, z - sw.z);
          const ringBand = Math.exp(-Math.pow(dSw - ringR, 2.0) * 0.45) * Math.exp(-age * 0.68);
          if (ringBand > 0.02) {
            targetH += ringBand * 2.4;
            velocities[i] += ringBand * 12.5 * dt;
          }
        }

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

        const energy = Math.min(Math.max((heights[i] - 0.35) / 2.1 + wakeEnergy[i] * 0.38, 0), 1);
        if (energy < 0.5) {
          color.copy(restColor).lerp(midColor, energy * 2.0);
        } else {
          color.copy(midColor).lerp(peakColor, (energy - 0.5) * 2.0);
        }
        instanced.setColorAt(i, color);
      }

      instanced.instanceMatrix.needsUpdate = true;
      if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;

      // Volumetric data dust drift
      const dAttr = dustGeo.getAttribute("position") as THREE.BufferAttribute;
      const dArr = dAttr.array as Float32Array;
      for (let i = 0; i < dustCount; i++) {
        const i3 = i * 3;
        dArr[i3] = dustBase[i3] + Math.sin(t * 0.18 + dustBase[i3 + 2] * 0.25) * 0.55;
        dArr[i3 + 1] = dustBase[i3 + 1] + Math.cos(t * 0.22 + dustBase[i3] * 0.2) * 0.35;
        dArr[i3 + 2] = dustBase[i3 + 2] + Math.sin(t * 0.15 * 1.618 + dustBase[i3 + 1]) * 0.45;
      }
      dAttr.needsUpdate = true;

      // Damped camera parallax
      if (hasPointer) {
        const targetCamX = -2.2 + pointerNdc.x * 0.55;
        const targetCamY = 7.6 + pointerNdc.y * 0.4;
        camera.position.x += (targetCamX - camera.position.x) * 0.04;
        camera.position.y += (targetCamY - camera.position.y) * 0.04;
        camera.lookAt(0.4, 0.3, -2.5);
      }

      composer.render();
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      boxGeo.dispose();
      boxMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      bloomPass.dispose();
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="fixed inset-0 z-0 cursor-crosshair" />;
};
