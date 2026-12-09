"use client";

import NextLink from "next/link";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

import { ringDishes } from "@/data/menu";
import { formatUsd } from "@/lib/money";
import type { MenuItem } from "@/types/content";

import "./signature-ring.css";

const dishes = ringDishes();
const N = dishes.length;

const fontOf = (name: string, fallback: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v ? `${v}, ${fallback}` : fallback;
};

/** 900×1200 card: the dish photo with its name and price under it. */
async function dishCard(d: MenuItem, display: string, text: string) {
  const cv = document.createElement("canvas");
  cv.width = 900;
  cv.height = 1200;
  const c = cv.getContext("2d")!;
  const g = c.createLinearGradient(0, 0, 0, 1200);
  g.addColorStop(0, "#241911");
  g.addColorStop(1, "#0c0b09");
  c.fillStyle = g;
  c.fillRect(0, 0, 900, 1200);
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = d.image!.replace(/w=\d+/, "w=900");
    await img.decode();
    const s = Math.max(900 / img.width, 860 / img.height);
    c.drawImage(img, (900 - img.width * s) / 2, (860 - img.height * s) / 2, img.width * s, img.height * s);
    const fade = c.createLinearGradient(0, 600, 0, 880);
    fade.addColorStop(0, "rgba(12,11,9,0)");
    fade.addColorStop(1, "rgba(12,11,9,1)");
    c.fillStyle = fade;
    c.fillRect(0, 600, 900, 290);
  } catch {
    // No photo: the warm gradient stands in.
  }
  c.fillStyle = "#c9844a";
  c.font = `500 34px ${text}`;
  c.fillText(`${d.course.toUpperCase()}  ·  ${formatUsd(d.price)}`, 70, 930);
  c.fillStyle = "#f4efe6";
  c.font = `500 84px ${display}`;
  let line = "";
  let y = 1030;
  for (const w of d.name.split(" ")) {
    const test = line ? `${line} ${w}` : w;
    if (c.measureText(test).width > 760 && line) {
      c.fillText(line, 70, y);
      line = w;
      y += 90;
    } else line = test;
  }
  c.fillText(line, 70, y);
  return cv;
}

export function SignatureRing() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeRef = useRef(0);
  const [active, setActive] = useState(0);
  const d = dishes[active];

  const goTo = (i: number) => {
    const s = sectionRef.current;
    if (!s) return;
    const k = (i + N) % N;
    const range = s.offsetHeight - window.innerHeight;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: s.offsetTop + range * (k / (N - 1)), behavior: still ? "auto" : "smooth" });
  };
  const goRef = useRef(goTo);
  useEffect(() => {
    goRef.current = goTo;
  });

  useEffect(() => {
    const cv = canvasRef.current!;
    const section = sectionRef.current!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let disposed = false;
    let frame = 0;

    const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    const R = 5.6, H = 3.4, step = (Math.PI * 2) / N, arc = step * 0.8;
    const ring = new THREE.Group();
    scene.add(ring);

    const vs = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
    const fs = `uniform sampler2D map; uniform float uOp, uSheen, uHot, uRef; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(map, vUv);
        float d = vUv.x + vUv.y * .35 - uSheen;
        float band = exp(-d * d * 160.) * .4 * uHot;
        vec3 col = c.rgb * (.4 + .6 * uHot) + vec3(1., .8, .6) * band;
        float frame = 1. - smoothstep(.0, .01, min(min(vUv.x, 1. - vUv.x), min(vUv.y, 1. - vUv.y)));
        col = mix(col, vec3(.79, .52, .29) * 1.5, frame * (.3 + .7 * uHot));
        gl_FragColor = vec4(col, uOp * mix(1., (1. - vUv.y) * .25, uRef));
      }`;
    const blank = document.createElement("canvas");
    blank.width = blank.height = 4;
    const holders: THREE.Group[] = [], cards: THREE.Mesh[] = [], refs: THREE.Mesh[] = [], dirs: THREE.Vector3[] = [];
    const textures: THREE.CanvasTexture[] = [];
    const uni = (m: THREE.Mesh) => (m.material as THREE.ShaderMaterial).uniforms;
    for (let i = 0; i < N; i++) {
      const tex = new THREE.CanvasTexture(blank);
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      textures.push(tex);
      const geo = new THREE.CylinderGeometry(R, R, H, 48, 1, true, i * step - arc / 2, arc);
      const mk = (ref: boolean) =>
        new THREE.ShaderMaterial({
          vertexShader: vs,
          fragmentShader: fs,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: !ref,
          uniforms: { map: { value: tex }, uOp: { value: 1 }, uSheen: { value: -1 }, uHot: { value: 0 }, uRef: { value: ref ? 1 : 0 } },
        });
      const holder = new THREE.Group();
      ring.add(holder);
      holders.push(holder);
      const card = new THREE.Mesh(geo, mk(false));
      card.position.y = H / 2 + 0.05;
      holder.add(card);
      cards.push(card);
      const ref = new THREE.Mesh(geo, mk(true));
      ref.scale.y = -1;
      ref.position.y = -H / 2 - 0.05;
      holder.add(ref);
      refs.push(ref);
      dirs.push(new THREE.Vector3(Math.sin(i * step), 0, Math.cos(i * step)));
    }
    document.fonts.ready.then(async () => {
      const display = fontOf("--font-display", "Georgia, serif");
      const text = fontOf("--font-sans", "system-ui, sans-serif");
      await Promise.all(
        dishes.map(async (dish, i) => {
          const art = await dishCard(dish, display, text);
          if (disposed) return;
          // GPU storage is fixed at first upload, so free it before the bigger image goes in.
          textures[i].dispose();
          textures[i].image = art;
          textures[i].needsUpdate = true;
        }),
      );
    });

    const glow = (stops: [number, string][]) => {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const x = c.getContext("2d")!;
      const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      stops.forEach(([o, col]) => g.addColorStop(o, col));
      x.fillStyle = g;
      x.fillRect(0, 0, 256, 256);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } as const;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshBasicMaterial({ map: glow([[0, "rgba(12,11,9,.1)"], [0.45, "rgba(12,11,9,.7)"], [1, "rgba(12,11,9,1)"]]), transparent: true, depthWrite: false }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    scene.add(floor);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.028, 8, 240), new THREE.MeshBasicMaterial({ color: 0xff7a32 }));
    rim.rotation.x = Math.PI / 2;
    scene.add(rim);
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(R + 0.5, 0.01, 8, 240), new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.5 }));
    rim2.rotation.x = Math.PI / 2;
    scene.add(rim2);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.5), new THREE.MeshBasicMaterial({ map: glow([[0, "rgba(255,140,60,.5)"], [0.5, "rgba(255,100,40,.14)"], [1, "rgba(255,100,40,0)"]]), ...additive }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.02, R + 0.6);
    scene.add(pool);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow([[0, "rgba(255,130,60,.5)"], [0.4, "rgba(255,110,40,.15)"], [1, "rgba(255,100,40,0)"]]), ...additive }));
    halo.scale.set(10, 7, 1);
    halo.position.set(0, H / 2, R - 1.2);
    scene.add(halo);
    const E = 360, ep = new Float32Array(E * 3);
    const seed = { v: 11 };
    const rnd = () => (seed.v = (seed.v * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < E; i++) {
      const a = rnd() * Math.PI * 2, r = 1.5 + rnd() * 12;
      ep[i * 3] = Math.cos(a) * r;
      ep[i * 3 + 1] = rnd() * 8;
      ep[i * 3 + 2] = Math.sin(a) * r;
    }
    const eg = new THREE.BufferGeometry();
    eg.setAttribute("position", new THREE.BufferAttribute(ep, 3));
    scene.add(new THREE.Points(eg, new THREE.PointsMaterial({ map: glow([[0, "rgba(255,226,190,1)"], [0.4, "rgba(255,150,80,.6)"], [1, "rgba(255,120,60,0)"]]), size: 0.13, ...additive, opacity: 0.85 })));

    const st = { drag: 0, down: false, lastX: 0, moved: 0, rot: 0, mx: 0, my: 0, smx: 0, smy: 0, t: 0 };
    const onDown = (e: PointerEvent) => {
      st.down = true;
      st.moved = 0;
      st.lastX = e.clientX;
      cv.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!st.down) return;
      const dx = e.clientX - st.lastX;
      st.lastX = e.clientX;
      st.moved += Math.abs(dx);
      st.drag += dx * 0.006;
    };
    const onUp = () => {
      if (!st.down) return;
      st.down = false;
      if (st.moved > 6) {
        goRef.current((((Math.round(-st.rot / step)) % N) + N) % N);
        st.drag = 0;
      }
    };
    const onPoint = (e: PointerEvent) => {
      st.mx = (e.clientX / innerWidth) * 2 - 1;
      st.my = (e.clientY / innerHeight) * 2 - 1;
    };
    cv.addEventListener("pointerdown", onDown);
    cv.addEventListener("pointermove", onMove);
    cv.addEventListener("pointerup", onUp);
    cv.addEventListener("pointercancel", onUp);
    window.addEventListener("pointermove", onPoint, { passive: true });

    const progress = () => {
      const range = section.offsetHeight - innerHeight;
      return Math.min(1, Math.max(0, (scrollY - section.offsetTop) / range));
    };
    const size = () => {
      const w = cv.clientWidth, h = cv.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      if (w >= 900) camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(size);
    ro.observe(cv);
    size();
    let visible = false;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(section);

    const near = (a: number, b: number, s: number, dt: number) => a + (b - a) * (1 - Math.exp(-s * dt));
    let last = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (!visible) return;
      st.t += dt;
      const t = st.t;
      st.rot = near(st.rot, -progress() * (N - 1) * step + st.drag, still ? 60 : 6, dt);
      ring.rotation.y = st.rot;
      const idx = ((Math.round(-st.rot / step) % N) + N) % N;
      if (idx !== activeRef.current) {
        activeRef.current = idx;
        setActive(idx);
      }
      holders.forEach((h, i) => {
        const c = uni(cards[i]), r = uni(refs[i]);
        c.uHot.value = r.uHot.value = near(c.uHot.value, i === idx ? 1 : 0, 5, dt);
        const lift = c.uHot.value;
        h.position.copy(dirs[i]).multiplyScalar(lift * 0.6);
        h.position.y = lift * 0.25;
        c.uSheen.value = r.uSheen.value = ((t * 0.3 + i * 0.17) % 1) * 2.8 - 0.7;
      });
      if (!still)
        for (let i = 0; i < E; i++) {
          ep[i * 3 + 1] += dt * (0.22 + (i % 5) * 0.08);
          if (ep[i * 3 + 1] > 8) ep[i * 3 + 1] = 0;
        }
      eg.attributes.position.needsUpdate = true;
      rim2.rotation.z += dt * 0.1;
      st.smx = near(st.smx, st.mx, 3, dt);
      st.smy = near(st.smy, st.my, 3, dt);
      const narrow = cv.clientWidth < 900;
      camera.position.set(st.smx * 0.9, (narrow ? 3.6 : 2.6) - st.smy * 0.5, narrow ? Math.min(32, 11.5 / camera.aspect) : 16);
      camera.lookAt(0, narrow ? 1.0 : 1.7, 0);
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPoint);
      cv.removeEventListener("pointerdown", onDown);
      cv.removeEventListener("pointermove", onMove);
      cv.removeEventListener("pointerup", onUp);
      cv.removeEventListener("pointercancel", onUp);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        mats.forEach((mat) => {
          (mat as THREE.MeshBasicMaterial).map?.dispose();
          mat.dispose();
        });
      });
      renderer.dispose();
    };
  }, []);

  return (
    <section className="sig-ring" ref={sectionRef} aria-label="Signature dishes">
      <div className="sig-stick">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label="3D ring of signature dishes. Scroll, drag or use the arrow keys to turn it."
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") { e.preventDefault(); goTo(active + 1); }
            if (e.key === "ArrowLeft") { e.preventDefault(); goTo(active - 1); }
          }}
        />
        <div className="sig-head">
          <span className="sig-eyebrow">From the hearth</span>
          <h2>Six plates, turned to face you.</h2>
          <p>Scroll or drag to walk round the kitchen&rsquo;s favourites.</p>
        </div>
        <div className="sig-info" aria-live="polite">
          <div className="sig-pos">
            <span>{d.course}</span>
            <span className="sig-dots">
              {dishes.map((x, k) => (
                <button key={x.id} aria-label={x.name} aria-current={k === active} onClick={() => goTo(k)} />
              ))}
            </span>
          </div>
          <div className="sig-title">
            <h3>{d.name}</h3>
            <b>{formatUsd(d.price)}</b>
          </div>
          <p>{d.story}</p>
          {d.pairing && <p className="sig-pair">Pair it with {d.pairing}</p>}
          <div className="sig-row">
            <NextLink className="sig-btn" href="/menu">See the full menu</NextLink>
            <span className="sig-arrows">
              <button aria-label="Previous dish" onClick={() => goTo(active - 1)}>←</button>
              <button aria-label="Next dish" onClick={() => goTo(active + 1)}>→</button>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
