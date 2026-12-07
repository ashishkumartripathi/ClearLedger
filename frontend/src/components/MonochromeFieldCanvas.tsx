import React, { useEffect, useRef } from "react";
import * as THREE from "three";

interface MonochromeFieldCanvasProps {
  onCanvasPulse: (newSeed: string, coords: { x: number; y: number }) => void;
  mutateTrigger: number;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uMouse;
  uniform float uMouseVel;
  uniform float uSeedA;
  uniform float uSeedB;
  uniform float uSeedMix;
  uniform float uPulseTime;
  uniform vec2 uPulseOrigin;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      val += amp * noise(p);
      p = rot * p * 2.02 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return val;
  }

  // Multi-stage domain-warped height field with irrational time ratios
  float fluidHeight(vec2 p, float seed, out vec2 rOut) {
    float t1 = uTime * 0.11;
    float t2 = uTime * 0.11 * 1.6180339;
    float t3 = uTime * 0.11 * 2.7182818;

    vec2 seedVec = vec2(seed * 0.37, seed * 0.71);

    // Magnetic fluid wake near cursor
    vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    vec2 mouseP = uMouse * aspect * 1.15;
    vec2 toMouse = p - mouseP;
    float mDist = length(toMouse);
    vec2 wake = -normalize(toMouse + 1e-4) * exp(-mDist * 1.65) * (0.28 + uMouseVel * 0.42);

    // Expanding click shockwave ripple
    float pAge = max(uTime - uPulseTime, 0.0);
    vec2 pulseP = uPulseOrigin * aspect * 1.15;
    float pDist = length(p - pulseP);
    float front = pAge * 1.95;
    float wave = exp(-pow(pDist - front, 2.0) * 10.0) * exp(-pAge * 0.75);
    vec2 shockOffset = normalize(p - pulseP + 1e-4) * wave * 0.35;

    vec2 pWarped = p + wake + shockOffset;

    // Level 1 warp
    vec2 q = vec2(
      fbm(pWarped + seedVec + vec2(t1 * 0.4, -t2 * 0.25)),
      fbm(pWarped + vec2(5.2, 1.3) - seedVec + vec2(-t2 * 0.3, t1 * 0.35))
    );

    // Level 2 warp
    vec2 r = vec2(
      fbm(pWarped + 3.5 * q + vec2(t1 * 0.13, t2 * 0.09) + vec2(1.7, 9.2)),
      fbm(pWarped + 3.5 * q + vec2(-t3 * 0.08, t1 * 0.12) + vec2(8.3, 2.8))
    );
    rOut = r;

    // Level 3 fluid height
    float f = fbm(pWarped + 3.0 * r + vec2(t2 * 0.06, -t3 * 0.05));
    return clamp(f + wave * 0.22, 0.0, 1.3);
  }

  void main() {
    vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    vec2 p = (vUv - 0.5) * aspect * 2.3;

    float activeSeed = mix(uSeedA, uSeedB, uSeedMix);
    vec2 rMain;
    float f = fluidHeight(p, activeSeed, rMain);

    // Central-difference surface normal for sculpted studio lighting
    float eps = 0.0045;
    vec2 dummy;
    float fx = fluidHeight(p + vec2(eps, 0.0), activeSeed, dummy) - fluidHeight(p - vec2(eps, 0.0), activeSeed, dummy);
    float fy = fluidHeight(p + vec2(0.0, eps), activeSeed, dummy) - fluidHeight(p - vec2(0.0, eps), activeSeed, dummy);
    vec3 N = normalize(vec3(-fx / (2.0 * eps), -fy / (2.0 * eps), 1.25));

    // Dynamic virtual studio key light responding to cursor
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 L1 = normalize(vec3(0.55 + uMouse.x * 0.45, 0.65 + uMouse.y * 0.45, 0.9));
    vec3 L2 = normalize(vec3(-0.7, -0.4, 0.6));

    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);

    float diff = max(dot(N, L1), 0.0);
    float spec1 = pow(max(dot(N, H1), 0.0), 46.0);
    float spec2 = pow(max(dot(N, H2), 0.0), 28.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);

    // Deep velvety obsidian valleys -> brushed titanium slopes -> liquid chrome ridges
    float baseTone = mix(0.015, 0.16, smoothstep(0.18, 0.85, f));
    float silkSheen = diff * 0.14 + length(rMain) * 0.04;
    float chrome = spec1 * 0.72 + spec2 * 0.22 + fresnel * 0.34;

    // Razor-thin fwidth anti-aliased architectural contour hairlines on crests
    float contourPhase = f * 14.0;
    float contourDist = abs(fract(contourPhase) - 0.5) / max(fwidth(contourPhase), 1e-4);
    float contourLine = 1.0 - smoothstep(0.0, 1.35, contourDist);
    float crestMask = smoothstep(0.36, 0.78, f);
    float hairlines = contourLine * crestMask * 0.42;

    float lum = baseTone + silkSheen + chrome + hairlines;

    // Soft vignette keeping left/center hero text region dark and effortlessly legible
    float heroScrim = smoothstep(0.05, 0.88, length((vUv - vec2(0.38, 0.52)) * vec2(1.1, 1.35)));
    float edgeVignette = smoothstep(1.15, 0.22, length((vUv - 0.5) * 1.85));
    lum *= mix(0.52, 1.0, heroScrim);
    lum *= edgeVignette;

    // Subtle monochrome dithering film grain to eliminate 8-bit banding
    float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * 0.016;
    lum = clamp(lum + grain, 0.0, 1.0);

    gl_FragColor = vec4(vec3(lum), 1.0);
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
      pulseFnRef.current?.((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2);
    }
  }, [mutateTrigger]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const initialSeed = Math.random() * 100.0;
    const uniforms = {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(width, height) },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uMouseVel: { value: 0 },
      uSeedA: { value: initialSeed },
      uSeedB: { value: initialSeed },
      uSeedMix: { value: 1.0 },
      uPulseTime: { value: -10.0 },
      uPulseOrigin: { value: new THREE.Vector2(0, 0) },
    };

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const quadMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      depthWrite: false,
      depthTest: false,
    });
    const quad = new THREE.Mesh(quadGeo, quadMat);
    scene.add(quad);

    const targetMouse = new THREE.Vector2(0, 0);
    const prevMouse = new THREE.Vector2(0, 0);
    let velocity = 0;
    let seedBlending = false;

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      targetMouse.set(nx, ny);
    };

    const triggerPulse = (nx: number, ny: number) => {
      uniforms.uPulseTime.value = uniforms.uTime.value;
      uniforms.uPulseOrigin.value.set(nx, ny);
      // Cross-fade current seed into new chaotic seed
      const currentEffective =
        uniforms.uSeedA.value +
        (uniforms.uSeedB.value - uniforms.uSeedA.value) * uniforms.uSeedMix.value;
      uniforms.uSeedA.value = currentEffective;
      const nextSeed = Math.random() * 100.0;
      uniforms.uSeedB.value = nextSeed;
      uniforms.uSeedMix.value = 0.0;
      seedBlending = true;

      const hex =
        "0x" + Math.floor(nextSeed * 65535).toString(16).toUpperCase().padStart(6, "0");
      onCanvasPulse(hex, { x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)) });
    };
    pulseFnRef.current = triggerPulse;

    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("button, a, input")) return;
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      triggerPulse(nx, ny);
    };

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      uniforms.uResolution.value.set(w, h);
      renderer.setSize(w, h);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("click", onClick);
    window.addEventListener("resize", onResize);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      uniforms.uTime.value += dt;

      prevMouse.copy(uniforms.uMouse.value);
      uniforms.uMouse.value.lerp(targetMouse, 0.075);
      const moved = uniforms.uMouse.value.distanceTo(prevMouse);
      velocity = velocity * 0.9 + Math.min(moved * 22.0, 2.0) * 0.1;
      uniforms.uMouseVel.value = velocity;

      if (seedBlending) {
        uniforms.uSeedMix.value = Math.min(uniforms.uSeedMix.value + dt * 0.85, 1.0);
        if (uniforms.uSeedMix.value >= 1.0) {
          seedBlending = false;
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      quadGeo.dispose();
      quadMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="fixed inset-0 z-0 cursor-crosshair" />;
};
