"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * The hero photograph rendered in WebGL: slow push-in, depth parallax on the pointer,
 * heat shimmer near the table, a flickering warm light, and embers drifting in front.
 * Calls onReady once the photo is on screen, so the static image underneath can stand in until then.
 */
export function HeroFire({ src, onReady }: { src: string; onReady: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const readyRef = useRef(onReady);
  useEffect(() => {
    readyRef.current = onReady;
  });

  useEffect(() => {
    const cv = canvasRef.current!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let disposed = false;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, alpha: true });
    } catch {
      return; // No WebGL: the static photo stays.
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    renderer.autoClear = false;

    // Photo layer: a full-screen quad.
    const photoScene = new THREE.Scene();
    const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uniforms = {
      map: { value: null as THREE.Texture | null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uImg: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2() },
      uIntro: { value: 0 },
    };
    const photo = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
        fragmentShader: `
          uniform sampler2D map; uniform vec2 uRes, uImg, uMouse; uniform float uTime, uIntro;
          varying vec2 vUv;
          void main(){
            // cover-fit the photo
            float rs = uRes.x / uRes.y, ri = uImg.x / uImg.y;
            vec2 scale = rs > ri ? vec2(1., ri / rs) : vec2(rs / ri, 1.);
            vec2 uv = (vUv - .5) * scale;
            // slow push-in after the intro, then a gentle breath
            float zoom = mix(1.18, 1.07, uIntro) - sin(uTime * .15) * .01;
            uv /= zoom;
            // brighter areas sit nearer, so they move more with the pointer
            vec4 probe = texture2D(map, uv + .5);
            float depth = dot(probe.rgb, vec3(.3, .59, .11));
            uv += uMouse * (.008 + depth * .018);
            // heat shimmer over the lower half
            float heat = smoothstep(.15, -.5, uv.y);
            uv.x += sin(uv.y * 48. + uTime * 2.6) * .0016 * heat;
            uv.y += cos(uv.x * 36. + uTime * 2.1) * .0010 * heat;
            vec3 col = texture2D(map, uv + .5).rgb;
            // firelight: warm grade plus a soft flicker
            float flick = 1. + sin(uTime * 6.3) * .025 + sin(uTime * 13.7 + 1.3) * .018 + sin(uTime * 2.1) * .02;
            col = pow(col, vec3(1.05)) * vec3(1.1, .96, .82) * flick;
            float glow = smoothstep(.9, .0, length((vUv - vec2(.62, .42)) * vec2(1.3, 1.)));
            col += vec3(.16, .07, .02) * glow * flick;
            gl_FragColor = vec4(col * uIntro, 1.);
          }`,
        depthTest: false,
      }),
    );
    photoScene.add(photo);

    // Ember layer.
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 50);
    camera.position.z = 8;
    const dot = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const x = c.getContext("2d")!;
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,230,190,1)");
      g.addColorStop(0.3, "rgba(255,150,70,.75)");
      g.addColorStop(1, "rgba(255,110,40,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    const seed = { v: 5 };
    const rnd = () => (seed.v = (seed.v * 16807) % 2147483647) / 2147483647;
    const layer = (count: number, size: number, opacity: number, zMin: number, zMax: number) => {
      const pos = new Float32Array(count * 3);
      const speed = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (rnd() - 0.5) * 16;
        pos[i * 3 + 1] = (rnd() - 0.5) * 10;
        pos[i * 3 + 2] = zMin + rnd() * (zMax - zMin);
        speed[i] = 0.25 + rnd() * 0.6;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(
        geo,
        new THREE.PointsMaterial({ map: dot, size, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      scene.add(pts);
      return { pts, pos, speed, count, opacity };
    };
    const layers = [layer(220, 0.09, 0.9, -2, 2), layer(40, 0.45, 0.22, 3, 6)];

    const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    const onPoint = (e: PointerEvent) => {
      mouse.x = (e.clientX / innerWidth) * 2 - 1;
      mouse.y = (e.clientY / innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onPoint, { passive: true });

    const size = () => {
      const w = cv.clientWidth, h = cv.clientHeight;
      renderer.setSize(w, h, false);
      uniforms.uRes.value.set(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(size);
    ro.observe(cv);
    size();

    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(cv);

    let loaded = false;
    new THREE.TextureLoader().load(src, (tex) => {
      if (disposed) return;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      const img = tex.image as HTMLImageElement;
      uniforms.uImg.value.set(img.width, img.height);
      uniforms.map.value = tex;
      loaded = true;
    });

    let last = performance.now(), t = 0, intro = still ? 1 : 0, told = false;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (!visible || !loaded) return;
      t += dt;
      intro = Math.min(1, intro + dt * 0.45);
      const e = 1 - (1 - intro) ** 3;
      uniforms.uTime.value = still ? 0 : t;
      uniforms.uIntro.value = e;
      mouse.sx += (mouse.x - mouse.sx) * (1 - Math.exp(-3 * dt));
      mouse.sy += (mouse.y - mouse.sy) * (1 - Math.exp(-3 * dt));
      if (!still) uniforms.uMouse.value.set(mouse.sx, -mouse.sy);
      for (const L of layers) {
        (L.pts.material as THREE.PointsMaterial).opacity = L.opacity * e;
        if (still) continue;
        for (let i = 0; i < L.count; i++) {
          L.pos[i * 3 + 1] += dt * L.speed[i];
          L.pos[i * 3] += Math.sin(t * 0.7 + i * 1.7) * dt * 0.12;
          if (L.pos[i * 3 + 1] > 5.5) {
            L.pos[i * 3 + 1] = -5.5;
            L.pos[i * 3] = (Math.random() - 0.5) * 16;
          }
        }
        L.pts.geometry.attributes.position.needsUpdate = true;
      }
      camera.position.x = mouse.sx * 0.35;
      camera.position.y = -mouse.sy * 0.2;
      camera.lookAt(0, 0, 0);
      renderer.clear();
      renderer.render(photoScene, ortho);
      renderer.render(scene, camera);
      if (!told) {
        told = true;
        readyRef.current();
      }
    };
    frame = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPoint);
      uniforms.map.value?.dispose();
      dot.dispose();
      [photoScene, scene].forEach((s) =>
        s.traverse((o) => {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
          (m.material as THREE.Material | undefined)?.dispose();
        }),
      );
      renderer.dispose();
    };
  }, [src]);

  return <canvas ref={canvasRef} className="hero-fire" aria-hidden="true" />;
}
