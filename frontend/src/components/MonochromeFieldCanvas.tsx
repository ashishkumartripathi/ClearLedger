import React, { useEffect, useRef } from "react";
import * as THREE from "three";

interface MonochromeFieldCanvasProps {
  seedHex: string;
  onCanvasPulse: (newSeed: string, coords: { x: number; y: number }) => void;
  mutateTrigger: number;
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform vec2 uMouse;
  uniform float uMouseVelocity;
  uniform float uPulseTime;
  uniform vec2 uPulseOrigin;

  varying float vElevation;
  varying float vDisturbance;
  varying vec2 vUv;

  // 3D Simplex Noise (Ashima Arts)
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }

  float fbm(vec3 p) {
    float val = 0.0;
    float amp = 0.5;
    float freq = 1.0;
    for (int i = 0; i < 4; i++) {
      val += amp * snoise(p * freq);
      freq *= 2.03;
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Irrational time multipliers (1.0, 1.618, 2.718) so field never loops
    float t1 = uTime * 0.14;
    float t2 = uTime * 0.14 * 1.6180339;
    float t3 = uTime * 0.14 * 2.7182818;

    // Domain warping
    vec3 q = vec3(
      fbm(vec3(pos.xy * 0.28 + uSeed, t1)),
      fbm(vec3(pos.xy * 0.28 + vec2(5.2, 1.3) - uSeed, t2)),
      t3 * 0.25
    );

    float ridge = fbm(vec3(pos.xy * 0.32 + q.xy * 1.65, t1 * 0.7));

    // Cursor gravity attractor
    vec2 mouseWorld = uMouse * 7.5;
    float dMouse = length(pos.xy - mouseWorld);
    float gravity = exp(-dMouse * 0.35) * (0.9 + uMouseVelocity * 1.4);

    // Click impulse shockwave
    float elapsed = max(uTime - uPulseTime, 0.0);
    vec2 pulseWorld = uPulseOrigin * 7.5;
    float dPulse = length(pos.xy - pulseWorld);
    float waveFront = elapsed * 6.5;
    float shock = exp(-pow(dPulse - waveFront, 2.0) * 0.65) * exp(-elapsed * 0.85) * 1.45;
    float ripple = sin((dPulse - waveFront) * 3.5) * shock;

    float elevation = ridge * 1.65 + gravity * 0.95 + ripple;
    pos.z += elevation;

    vElevation = elevation;
    vDisturbance = gravity + abs(ripple);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  varying float vElevation;
  varying float vDisturbance;
  varying vec2 vUv;

  void main() {
    // Pure monochrome contour ridges & moire interference
    float contour = abs(fract(vElevation * 4.2) - 0.5) * 2.0;
    float line = smoothstep(0.0, 0.22, contour);
    float ridgeGlow = smoothstep(-0.6, 1.8, vElevation);

    // Radial vignette fade to pure black at edges
    float edgeDist = length(vUv - 0.5) * 2.0;
    float vignette = smoothstep(1.15, 0.25, edgeDist);

    float lum = mix(0.06, 0.62, ridgeGlow) * (0.35 + 0.65 * (1.0 - line));
    lum += vDisturbance * 0.32;
    lum *= vignette;

    gl_FragColor = vec4(vec3(clamp(lum, 0.0, 1.0)), 1.0);
  }
`;

export const MonochromeFieldCanvas: React.FC<MonochromeFieldCanvasProps> = ({
  onCanvasPulse,
  mutateTrigger,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef(mutateTrigger);
  const pulseFnRef = useRef<((nx: number, ny: number) => void) | null>(null);

  useEffect(() => {
    if (mutateTrigger !== triggerRef.current) {
      triggerRef.current = mutateTrigger;
      pulseFnRef.current?.((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4);
    }
  }, [mutateTrigger]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 100);
    camera.position.set(0, -2.2, 8.2);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Layer 1: Chaotic Topological Mesh Field
    const planeGeo = new THREE.PlaneGeometry(18, 18, 150, 150);
    const uniforms = {
      uTime: { value: 0 },
      uSeed: { value: Math.random() * 100.0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uMouseVelocity: { value: 0 },
      uPulseTime: { value: -10.0 },
      uPulseOrigin: { value: new THREE.Vector2(0, 0) },
    };

    const planeMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      wireframe: true,
    });

    const mesh = new THREE.Mesh(planeGeo, planeMat);
    mesh.rotation.x = -0.35;
    scene.add(mesh);

    // Layer 2: Reactive Monochrome Particle Swarm (~4,000 particles)
    const particleCount = 4000;
    const positions = new Float32Array(particleCount * 3);
    const basePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      const x = (Math.random() - 0.5) * 20;
      const y = (Math.random() - 0.5) * 16;
      const z = (Math.random() - 0.5) * 6 + 0.5;
      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;
      basePositions[i3] = x;
      basePositions[i3 + 1] = y;
      basePositions[i3 + 2] = z;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xe5e5e5,
      size: 0.032,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    const targetMouse = new THREE.Vector2(0, 0);
    const prevMouse = new THREE.Vector2(0, 0);
    let velocity = 0;

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      targetMouse.set(nx, ny);
    };

    const triggerPulse = (nx: number, ny: number) => {
      uniforms.uPulseTime.value = uniforms.uTime.value;
      uniforms.uPulseOrigin.value.set(nx, ny);
      const nextSeed = Math.random() * 100.0;
      uniforms.uSeed.value = nextSeed;
      const hex = "0x" + Math.floor(nextSeed * 65535).toString(16).toUpperCase().padStart(6, "0");
      onCanvasPulse(hex, { x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)) });
    };
    pulseFnRef.current = triggerPulse;

    const onClick = (e: MouseEvent) => {
      // Ignore clicks on buttons/links
      const target = e.target as HTMLElement | null;
      if (target && target.closest("button, a, input")) return;
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      triggerPulse(nx, ny);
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

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      uniforms.uTime.value = t;

      // Damped mouse + velocity
      prevMouse.copy(uniforms.uMouse.value);
      uniforms.uMouse.value.lerp(targetMouse, 0.08);
      const distMoved = uniforms.uMouse.value.distanceTo(prevMouse);
      velocity = velocity * 0.9 + Math.min(distMoved * 18.0, 2.0) * 0.1;
      uniforms.uMouseVelocity.value = velocity;

      // Subtle camera parallax
      camera.position.x += (uniforms.uMouse.value.x * 0.55 - camera.position.x) * 0.04;
      camera.position.y += (-2.2 + uniforms.uMouse.value.y * 0.4 - camera.position.y) * 0.04;
      camera.lookAt(0, 0, 0);

      // Curl-inspired particle drift
      const posAttr = particleGeo.getAttribute("position") as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const mx = uniforms.uMouse.value.x * 8.0;
      const my = uniforms.uMouse.value.y * 6.0;

      for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3;
        const bx = basePositions[i3];
        const by = basePositions[i3 + 1];
        const bz = basePositions[i3 + 2];

        const dx = Math.sin(t * 0.35 + by * 0.45) * 0.35;
        const dy = Math.cos(t * 0.28 * 1.618 + bx * 0.4) * 0.35;
        const dz = Math.sin(t * 0.42 + (bx + by) * 0.3) * 0.28;

        let px = bx + dx;
        let py = by + dy;
        const pz = bz + dz;

        const mdx = px - mx;
        const mdy = py - my;
        const mDist = Math.sqrt(mdx * mdx + mdy * mdy);
        if (mDist < 3.2 && mDist > 0.001) {
          const pull = (1.0 - mDist / 3.2) * (0.45 + velocity * 0.4);
          px -= (mdx / mDist) * pull;
          py -= (mdy / mDist) * pull;
        }

        arr[i3] = px;
        arr[i3 + 1] = py;
        arr[i3 + 2] = pz;
      }
      posAttr.needsUpdate = true;

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      planeGeo.dispose();
      planeMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="fixed inset-0 z-0 cursor-crosshair" />;
};
