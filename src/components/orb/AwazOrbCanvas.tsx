'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useAwazStore } from '@/store/useAwazStore';
import type { OrbState } from '@/types/awaz';

export interface AwazOrbProps {
  state: OrbState;
  level?: number; // 0..1
  size?: number; // px
  className?: string;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform float uLevel;
  uniform float uDistort;
  uniform float uHue;       // 0 = normal, 1 = lime boost, 2 = lavender shift
  uniform float uGlow;
  uniform float uConnecting;
  uniform float uMuted;
  uniform float uError;
  uniform float uHazard;
  uniform float uReducedMotion;

  // Compact 2D Simplex Noise
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x  = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float fbm(vec2 p) {
    float f = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      f += amp * snoise(p);
      p = rot * p * 2.02;
      amp *= 0.5;
    }
    return f;
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);

    // Sphere radius inside canvas so outer glow and connecting ring have generous room
    float sphereRadius = 0.72;
    float normR = r / sphereRadius;

    // Color palette matching orb reference
    vec3 lime = vec3(0.78, 1.0, 0.196);       // #C7FF32
    vec3 lavender = vec3(0.773, 0.631, 1.0); // #C5A1FF
    vec3 paleBlue = vec3(0.62, 0.86, 1.0);   // #9EDBFF
    vec3 pureWhite = vec3(1.0, 1.0, 1.0);
    vec3 dangerRed = vec3(1.0, 0.333, 0.333); // #FF5555

    // Outer ambient halo glow
    float haloDist = max(0.0, r - sphereRadius * 0.92);
    float halo = exp(-haloDist * (3.6 - uGlow * 0.8)) * (0.28 + uGlow * 0.35);

    vec3 haloColor = mix(mix(lavender, lime, 0.48 + 0.3 * clamp(uHue, 0.0, 1.0)), dangerRed, clamp(uError + uHazard, 0.0, 1.0));
    haloColor = mix(haloColor, lavender, clamp(uHue - 1.0, 0.0, 1.0));

    // Connecting expanding thin ring
    float ringCycle = fract(uTime * 0.65);
    float ringRadius = sphereRadius + ringCycle * 0.25;
    float ringBand = smoothstep(0.018, 0.0, abs(r - ringRadius)) * (1.0 - ringCycle) * uConnecting;
    vec3 ringColor = mix(lime, paleBlue, 0.35) * ringBand * 1.1;

    if (normR > 1.0) {
      float alphaOut = clamp(halo + ringBand * 0.85, 0.0, 1.0);
      vec3 colOut = haloColor * halo + ringColor;
      // Desaturate if muted
      float lumaOut = dot(colOut, vec3(0.299, 0.587, 0.114));
      colOut = mix(colOut, vec3(lumaOut) * 0.45, uMuted * 0.85);
      gl_FragColor = vec4(colOut, alphaOut);
      return;
    }

    // 3D Sphere normal & glass refraction coordinates
    float z = sqrt(max(0.0001, 1.0 - normR * normR));
    vec3 normal = normalize(vec3(centered / sphereRadius, z));
    float fresnel = pow(1.0 - normal.z, 2.6);

    // Domain-warped fluid ribbons inside glass sphere
    float t = uTime * (uReducedMotion > 0.5 ? 0.22 : 1.0);
    vec2 p = (centered / sphereRadius) * (1.35 + uDistort * 0.45);
    // Spherical curvature warp
    p *= (0.85 + 0.35 * (1.0 - z));

    vec2 q = vec2(
      fbm(p + vec2(t * 0.24, -t * 0.18)),
      fbm(p + vec2(5.2 - t * 0.20, 1.3 + t * 0.22))
    );
    vec2 w = vec2(
      fbm(p + 2.2 * q + vec2(1.7 + t * 0.16, 9.2 - t * 0.14)),
      fbm(p + 2.2 * q + vec2(8.3 - t * 0.19, 2.8 + t * 0.15))
    );

    float flow = fbm(p + (1.8 + uDistort * 1.1) * w);
    float ribbon1 = smoothstep(-0.15, 0.55, sin(flow * 5.2 + p.x * 2.2 + t * 0.5));
    float ribbon2 = smoothstep(-0.1, 0.6, cos(flow * 4.6 - p.y * 2.4 - t * 0.4));
    float ribbonCrest = pow(clamp(ribbon1 * ribbon2 * 1.45, 0.0, 1.0), 1.6);

    // Deep obsidian glass core
    vec3 coreColor = vec3(0.03, 0.035, 0.045);

    // Mix ribbons: lime, lavender, pale blue, crisp white highlights
    float limeBias = clamp(0.45 + uLevel * 0.45 + clamp(uHue, 0.0, 1.0) * 0.35, 0.0, 1.0);
    float lavenderBias = clamp(uHue - 1.0, 0.0, 1.0);

    vec3 swirlA = mix(paleBlue, lime, limeBias);
    swirlA = mix(swirlA, lavender, lavenderBias * 0.75);
    vec3 swirlB = mix(lavender, lime, 0.25 + uLevel * 0.25);

    vec3 interior = coreColor;
    interior = mix(interior, swirlB * 0.85, ribbon1 * 0.68);
    interior = mix(interior, swirlA * 1.05, ribbon2 * 0.72);
    interior += pureWhite * ribbonCrest * (0.42 + uGlow * 0.35);

    // Apply error / hazard tint
    float alertAmount = clamp(uError * 0.68 + uHazard * 0.85, 0.0, 1.0);
    vec3 alertMix = mix(interior, dangerRed * (0.55 + ribbon1 * 0.7), alertAmount);
    interior = alertMix;

    // Fresnel glass rim + specular highlight (top-left)
    vec3 rimColor = mix(mix(paleBlue, lime, 0.45 + uLevel * 0.35), lavender, 0.35 + lavenderBias * 0.45);
    rimColor = mix(rimColor, dangerRed, alertAmount);

    vec3 lightDir = normalize(vec3(-0.48, 0.58, 0.66));
    vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(normal, halfVec), 0.0), 42.0);
    float softSpec = pow(max(dot(normal, halfVec), 0.0), 10.0) * 0.16;

    vec3 finalColor = interior * (0.75 + 0.35 * normal.z)
      + rimColor * fresnel * (0.95 + uGlow * 0.45)
      + pureWhite * (spec * 0.75 + softSpec);

    // Error flicker
    float flicker = 1.0 - uError * (0.25 * (0.5 + 0.5 * sin(uTime * 11.0)));
    finalColor *= flicker;

    // Muted desaturation and dim
    float luma = dot(finalColor, vec3(0.299, 0.587, 0.114));
    finalColor = mix(finalColor, vec3(luma) * 0.42, uMuted * 0.85);

    // Smooth anti-aliased sphere edge blended with halo
    float edgeMask = 1.0 - smoothstep(0.97, 1.0, normR);
    vec3 combined = mix(haloColor * halo, finalColor, edgeMask);
    float alpha = clamp(max(edgeMask, halo), 0.0, 1.0);

    gl_FragColor = vec4(combined, alpha);
  }
`;

interface TargetParams {
  speed: number;
  distort: number;
  hue: number;
  glow: number;
  connecting: number;
  muted: number;
  error: number;
  hazard: number;
  baseScale: number;
}

function getStateParams(state: OrbState, level: number): TargetParams {
  switch (state) {
    case 'idle':
      return {
        speed: 0.45,
        distort: 0.25,
        hue: 0.0,
        glow: 0.35,
        connecting: 0.0,
        muted: 0.0,
        error: 0.0,
        hazard: 0.0,
        baseScale: 1.0,
      };
    case 'connecting':
      return {
        speed: 1.35,
        distort: 0.45,
        hue: 0.2,
        glow: 0.55,
        connecting: 1.0,
        muted: 0.0,
        error: 0.0,
        hazard: 0.0,
        baseScale: 1.01,
      };
    case 'listening':
      return {
        speed: 0.85 + level * 1.6,
        distort: 0.32 + level * 0.85,
        hue: 0.3 + level * 0.7,
        glow: 0.48 + level * 0.75,
        connecting: 0.0,
        muted: 0.0,
        error: 0.0,
        hazard: 0.0,
        baseScale: 1.0 + level * 0.06,
      };
    case 'thinking':
      return {
        speed: 1.45,
        distort: 0.55,
        hue: 1.9, // drifts toward lavender
        glow: 0.55,
        connecting: 0.0,
        muted: 0.0,
        error: 0.0,
        hazard: 0.0,
        baseScale: 1.01,
      };
    case 'speaking':
      return {
        speed: 1.05 + level * 1.8,
        distort: 0.42 + level * 0.9,
        hue: 0.55 + level * 0.45,
        glow: 0.65 + level * 0.85,
        connecting: 0.0,
        muted: 0.0,
        error: 0.0,
        hazard: 0.0,
        baseScale: 1.01 + level * 0.055,
      };
    case 'muted':
      return {
        speed: 0.12,
        distort: 0.12,
        hue: 0.0,
        glow: 0.12,
        connecting: 0.0,
        muted: 1.0,
        error: 0.0,
        hazard: 0.0,
        baseScale: 0.97,
      };
    case 'error':
      return {
        speed: 0.4,
        distort: 0.3,
        hue: 0.0,
        glow: 0.45,
        connecting: 0.0,
        muted: 0.0,
        error: 1.0,
        hazard: 0.0,
        baseScale: 0.99,
      };
    case 'hazard':
      return {
        speed: 1.5,
        distort: 0.75,
        hue: 0.0,
        glow: 0.95,
        connecting: 0.0,
        muted: 0.0,
        error: 0.25,
        hazard: 1.0,
        baseScale: 1.04,
      };
  }
}

export default function AwazOrbCanvas({ state, level = 0, size = 300 }: AwazOrbProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useAwazStore((s) => s.reduceMotion);

  const propsRef = useRef({ state, level, reduceMotion });
  useEffect(() => {
    propsRef.current = { state, level, reduceMotion };
  }, [state, level, reduceMotion]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size);
    renderer.setClearColor(0x000000, 0);
    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uniforms = {
      uTime: { value: 0 },
      uLevel: { value: 0 },
      uDistort: { value: 0.25 },
      uHue: { value: 0 },
      uGlow: { value: 0.35 },
      uConnecting: { value: 0 },
      uMuted: { value: 0 },
      uError: { value: 0 },
      uHazard: { value: 0 },
      uReducedMotion: { value: 0 },
    };

    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    let rafId = 0;
    let lastTime = performance.now();
    let simTime = 0;
    let smoothedLevel = 0;
    let currentScale = 1;

    const current = getStateParams(propsRef.current.state, 0);
    const prefersReducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const { state: activeState, level: rawLevel, reduceMotion: storeReduced } = propsRef.current;
      const isReduced = storeReduced || prefersReducedQuery.matches;

      // Fast attack (~60ms) / slow release (~250ms) smoothing on level
      const clampedLevel = Math.max(0, Math.min(1, rawLevel));
      const levelTau = clampedLevel > smoothedLevel ? 0.06 : 0.25;
      const levelAlpha = 1 - Math.exp(-dt / levelTau);
      smoothedLevel += (clampedLevel - smoothedLevel) * levelAlpha;

      const target = getStateParams(activeState, smoothedLevel);
      // 400ms cross-fade for state parameters
      const stateAlpha = 1 - Math.exp(-dt / 0.14);

      current.speed += (target.speed - current.speed) * stateAlpha;
      current.distort += (target.distort - current.distort) * stateAlpha;
      current.hue += (target.hue - current.hue) * stateAlpha;
      current.glow += (target.glow - current.glow) * stateAlpha;
      current.connecting += (target.connecting - current.connecting) * stateAlpha;
      current.muted += (target.muted - current.muted) * stateAlpha;
      current.error += (target.error - current.error) * stateAlpha;
      current.hazard += (target.hazard - current.hazard) * stateAlpha;
      current.baseScale += (target.baseScale - current.baseScale) * stateAlpha;

      const effectiveSpeed = isReduced ? Math.min(current.speed, 0.3) : current.speed;
      simTime += dt * effectiveSpeed;

      // Idle breathing scale ~ 1.0 to 1.02 over 6s
      const idleBreath =
        activeState === 'idle' && !isReduced ? 0.01 * (1 + Math.sin((now / 1000) * ((Math.PI * 2) / 6))) : 0;
      const hazardPulse =
        activeState === 'hazard' && !isReduced ? 0.025 * Math.sin((now / 1000) * 5.0) : 0;

      const targetScale = current.baseScale + idleBreath + hazardPulse;
      currentScale += (targetScale - currentScale) * stateAlpha;

      if (renderer.domElement) {
        renderer.domElement.style.transform = `scale(${currentScale.toFixed(4)})`;
      }

      uniforms.uTime.value = simTime;
      uniforms.uLevel.value = smoothedLevel;
      uniforms.uDistort.value = current.distort;
      uniforms.uHue.value = current.hue;
      uniforms.uGlow.value = current.glow;
      uniforms.uConnecting.value = current.connecting;
      uniforms.uMuted.value = current.muted;
      uniforms.uError.value = current.error;
      uniforms.uHazard.value = current.hazard;
      uniforms.uReducedMotion.value = isReduced ? 1 : 0;

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      container.innerHTML = '';
    };
  }, [size]);

  return (
    <div
      ref={containerRef}
      style={{ width: size, height: size }}
      className="relative flex items-center justify-center select-none"
      aria-hidden="true"
    />
  );
}
