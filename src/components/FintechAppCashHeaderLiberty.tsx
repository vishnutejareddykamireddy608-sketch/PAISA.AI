/**
 * Hero / Header: Liberty
 * 100% self-contained.
 * Needs: only React 18 + Tailwind CSS. Fonts load from Google Fonts (no npm package).
 *
 * A WebGL band of type with a row of $100 notes through the middle.
 * Before scrolling, the rows drift (top left, notes right, bottom left).
 * Scrolling bends the band into a rotating cylinder, notes blow up through it,
 * and the nav, headline and buttons fade in. Scrolling never ends (virtual scroll).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

/* ===== Content ===== */
const FONT_URL = "https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;500;600&display=swap";

// $100 note image (front, flat, edge to edge, ~1792 x 768).
// Paste your CDN link here. The CDN must send CORS headers (Access-Control-Allow-Origin), WebGL needs them.
const NOTE_IMAGE = "https://cdn.header.design/liberty/liberty-ledger-images/note-100.webp";

const BRAND = "Liberty";
const NAV_LINKS = ["Save", "Invest", "Borrow", "Business", "Learn"];
const HEADLINE = { lead: "Your money, finally", accent: "working for you." };
const BODY = "Liberty brings saving, investing and everyday spending into one simple app, so every dollar you earn has a job to do.";
const PRIMARY_CTA = "Get started free";
const SECONDARY_CTA = "How it works";

// Band rows: [text, background, ink, relative width]. One hue: deep, mid and pale green.
const TOP_ROW: [string, string, string, number][] = [
  ["SAVE SMARTER", "#1f6b3a", "#eaf4ec", 1.3],
  ["INVEST", "#d3ead8", "#123d22", 0.75],
  ["EVERY DOLLAR HAS A JOB", "#2f8a4c", "#eaf4ec", 1.9],
  ["GROW", "#d3ead8", "#123d22", 0.6],
  ["PLAN AHEAD", "#1f6b3a", "#eaf4ec", 1.1],
];
const BOTTOM_ROW: [string, string, string, number][] = [
  ["BUILD WEALTH", "#d3ead8", "#123d22", 1.3],
  ["LIBERTY", "#1f6b3a", "#eaf4ec", 1.05],
  ["SPEND WISELY", "#2f8a4c", "#eaf4ec", 1.2],
  ["$100", "#d3ead8", "#123d22", 0.6],
  ["START TODAY", "#1f6b3a", "#eaf4ec", 1.1],
];

/* ===== Motion settings ===== */
const NOTES = 5; // notes round the middle of the band
const BEND_DIST = 1.6; // viewport heights of scrolling from flat band to cylinder
const SPIN_PER_VH = 0.22; // band turns per viewport height scrolled after that
const AUTO_SPIN = 0.04; // band turns per second when idle
const TICK_SPEED = 0.12; // row drift before scrolling (band heights per second)
const FLY = 26; // notes blown up through the band
const TEX_H = 1100;
const BG: [number, number, number] = [0.918, 0.957, 0.925]; // #eaf4ec

export default function Hero() {
  return (
    <Responsive>
      <Scene />
    </Responsive>
  );
}

function Scene() {
  const trackRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(false);
  menuRef.current = menuOpen;

  useEffect(() => {
    const stop = runScene(trackRef.current!, canvasRef.current!, navRef.current!, copyRef.current!, () => menuRef.current);
    return () => {
      stop();
    };
  }, []);

  return (
    <div ref={trackRef} className="relative h-[280vh] w-full bg-[#eaf4ec]">
      <div ref={stageRef} className="sticky top-0 h-screen w-full overflow-hidden bg-[#eaf4ec]">
        <canvas ref={canvasRef} className="block h-full w-full" />

        {/* nav removed per user selection; hidden ref keeps runScene layout math intact */}
        <div ref={navRef} aria-hidden="true" className="pointer-events-none hidden" />

        {/* mobile menu */}
        <div className={`fixed inset-0 z-[4] flex flex-col gap-1 bg-[#eaf4ec] px-6 pb-6 pt-24 transition-opacity duration-300 ${menuOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}>
          {NAV_LINKS.map((l) => (
            <a key={l} href="#" onClick={() => setMenuOpen(false)} className="font-['Anton',Impact,sans-serif] text-[44px] leading-[1.15] text-[#0f3a20] no-underline">{l}</a>
          ))}
          <Button label="Get started" variant="primary" className="mt-5 self-start" onClick={() => setMenuOpen(false)} />
        </div>

        {/* headline: fades in with the cylinder */}
        <div
          ref={copyRef}
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] flex flex-col items-stretch gap-3 px-5 pb-[clamp(20px,4vh,40px)] opacity-0 min-[601px]:flex-row min-[601px]:flex-wrap min-[601px]:items-end min-[601px]:justify-between min-[601px]:gap-x-10 min-[601px]:gap-y-4 min-[601px]:px-[max(4vw,20px)]"
        >
          <h1 className="m-0 font-['Anton',Impact,sans-serif] text-[clamp(34px,4.2vw,62px)] font-normal leading-[1.04] text-[#0f3a20] [text-wrap:balance] min-[601px]:max-w-[17ch]">
            {HEADLINE.lead} <em className="not-italic text-[#1f6b3a]">{HEADLINE.accent}</em>
          </h1>
        </div>

        {/* subtle scroll cue inside sticky stage so it scrolls away with the hero */}
        <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 z-[10] hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#eaf4ec]/90 backdrop-blur-sm border border-[#0f3a20]/15 text-[11px] font-medium text-[#0f3a20] shadow-sm whitespace-nowrap">
          <span>Scroll to spin &amp; enter</span>
          <span aria-hidden="true">↓</span>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   Section-local helpers — kept in this file so the section is 100% self-contained
   ========================================================================== */

function Responsive({ children }: { children: ReactNode }) {
  useGoogleFonts();
  return <div className="font-['Inter',system-ui,sans-serif] text-[#0f3a20] antialiased">{children}</div>;
}

function useGoogleFonts() {
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_URL}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = FONT_URL;
    document.head.appendChild(link);
  }, []);
}

function Logo() {
  return (
    <span className="grid h-[30px] w-[30px] place-items-center rounded-full bg-[#1f6b3a] font-['Anton',Impact,sans-serif] text-[17px] text-white" aria-hidden="true">$</span>
  );
}

/** Button: dark fill sweeps in from the left, label rolls up, button lifts; shrinks on click. */
function Button({ label, variant, className = "", onClick }: { label: string; variant: "primary" | "outline"; className?: string; onClick?: () => void }) {
  const base =
    variant === "primary"
      ? "bg-[#1f6b3a] text-white"
      : "border border-[rgba(15,58,32,0.3)] text-[#0f3a20] hover:text-[#eaf4ec]";
  return (
    <a
      href="#"
      onClick={onClick}
      className={`group relative inline-flex min-h-[44px] items-center justify-center overflow-hidden whitespace-nowrap rounded-full px-[22px] text-[15px] font-semibold no-underline transition-[transform,box-shadow,color] duration-300 hover:-translate-y-[3px] hover:shadow-[0_10px_24px_rgba(15,58,32,0.22)] active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#1f6b3a] ${base} ${className}`}
    >
      <span className="absolute inset-0 -translate-x-full bg-[#0f3a20] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0" />
      <span className="relative block h-[1.3em] overflow-hidden leading-[1.3em]">
        <span className="block transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-full">{label}</span>
        <span className="absolute left-0 top-full block transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-full">{label}</span>
      </span>
    </a>
  );
}

/* ----- WebGL scene ----- */

const VS = `#version 300 es
in vec2 aPos;
uniform float uK, uSc, uP, uC, uOff, uCX, uY, uDepth; uniform vec2 uView;
out vec2 vUv; out float vShade;
void main(){
  float s=aPos.x, a=s*uK; vec3 p;
  if(uK<1e-6) p=vec3(s,aPos.y,0.);
  else { float R=1./uK; p=vec3(R*sin(a),aPos.y,R*(cos(a)-1.)); }
  p*=uSc;
  float w=(uP-p.z)/uP;
  gl_Position=vec4(p.x/(uView.x*.5), p.y/(uView.y*.5)+uY*w, clamp(-p.z/uDepth,-1.,1.)*w, w);
  vUv=vec2((s+uCX+uOff)/uC, .5-aPos.y);
  vShade=cos(a);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 vUv; in float vShade;
uniform sampler2D uBand, uNote; uniform float uReveal, uU0, uPitch, uNW, uTick; uniform vec2 uNV; uniform vec3 uBg;
out vec4 o;
void main(){
  vec2 uv=vUv; uv.x += vUv.y<uNV.x ? uTick : (vUv.y>uNV.y ? uTick*.8 : -uTick);
  vec3 c=mix(uBg, textureGrad(uBand,uv,dFdx(vUv),dFdy(vUv)).rgb, uReveal);
  if(vUv.y>=uNV.x && vUv.y<=uNV.y){
    float lx=mod(uv.x-uU0, uPitch)/uNW;
    if(lx<=1.){
      vec2 sc=vec2(1./uNW, 1./(uNV.y-uNV.x));
      vec2 l=vec2(lx,(vUv.y-uNV.x)*sc.y);
      c=textureGrad(uNote,l,dFdx(vUv)*sc,dFdy(vUv)*sc).rgb;
    }
  }
  o=vec4(c*mix(.2,1.,smoothstep(-.1,1.,vShade)),1.);
}`;
const VS2 = `#version 300 es
in vec2 aQ;
uniform float uSc, uP, uY, uDepth, uW, uH, uT, uPh; uniform vec2 uView; uniform vec3 uPos; uniform mat3 uRot;
out vec2 vQ; out float vL;
void main(){
  float bend=sin(aQ.x*3.1+uT*5.+uPh)*.14*uW + sin(aQ.y*2.+uT*3.+uPh)*.05*uW;
  vec3 n=uRot*vec3(0,0,1);
  vec3 p=uPos+uRot*vec3(aQ.x*uW, aQ.y*uH, bend);
  vL=.75+.25*abs(n.z)+cos(aQ.x*3.1+uT*5.+uPh)*.12;
  p*=uSc;
  float w=(uP-p.z)/uP;
  gl_Position=vec4(p.x/(uView.x*.5), p.y/(uView.y*.5)+uY*w, clamp(-p.z/uDepth,-1.,1.)*w, w);
  vQ=vec2(aQ.x+.5,.5-aQ.y);
}`;
const FS2 = `#version 300 es
precision highp float;
in vec2 vQ; in float vL; uniform sampler2D uNote; out vec4 o;
void main(){ vec3 c=texture(uNote,vQ).rgb; if(!gl_FrontFacing) c=mix(c,vec3(.55,.62,.5),.35); o=vec4(c*vL,1.); }`;

type Band = { canvas: HTMLCanvasElement; C: number; NW: number; NH: number; pitch: number; g: number };

function buildBand(aspect: number): Band {
  const g = 0.012, NH = 0.5 - g * 2, NW = NH * aspect, pitch = NW + g * 3;
  const C = pitch * NOTES;
  const c = document.createElement("canvas");
  c.width = Math.round(C * TEX_H);
  c.height = TEX_H;
  const x = c.getContext("2d")!, H = TEX_H, S = c.width / C;
  x.fillStyle = "#123d22";
  x.fillRect(0, 0, c.width, H);
  const fit = (t: string, bg: string, ink: string, bx: number, by: number, bw: number, bh: number) => {
    x.fillStyle = bg;
    x.beginPath();
    x.roundRect(bx, by, bw, bh, bh * 0.08);
    x.fill();
    x.fillStyle = ink;
    x.font = "200px Anton, Impact, 'Arial Narrow', sans-serif";
    const m = x.measureText(t), asc = m.actualBoundingBoxAscent, des = m.actualBoundingBoxDescent;
    const ip = bh * 0.08, sy = (bh - ip * 2) / (asc + des), sx = Math.min((bw - ip * 2) / m.width, sy * 2.2);
    x.save();
    x.translate(bx + (bw - m.width * sx) / 2, by + ip + asc * sy);
    x.scale(sx, sy);
    x.fillText(t, 0, 0);
    x.restore();
  };
  const row = (list: [string, string, string, number][], y0: number, h: number, shift: number) => {
    const tot = list.reduce((a, r) => a + r[3], 0);
    let cx = shift * c.width;
    for (const [t, bg, ink, w] of list) {
      const bw = (w / tot) * c.width;
      for (const off of [0, -c.width]) fit(t, bg, ink, cx + off + g * S, y0, bw - g * 2 * S, h);
      cx += bw;
    }
  };
  row(TOP_ROW, g * H, (0.25 - g * 1.5) * H, 0.03);
  row(BOTTOM_ROW, (0.75 + g * 0.5) * H, (0.25 - g * 1.5) * H, 0.11);
  const id = x.getImageData(0, 0, c.width, H), d = id.data; // paper grain
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 16;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  x.putImageData(id, 0, 0);
  return { canvas: c, C, NW, NH, pitch, g };
}

function loadNote(): Promise<HTMLImageElement | HTMLCanvasElement> {
  return new Promise((resolve) => {
    const fallback = () => {
      // stand-in until the CDN link is set: a plain green note
      const f = document.createElement("canvas");
      f.width = 1792; f.height = 768;
      const k = f.getContext("2d")!;
      k.fillStyle = "#cfe0c8"; k.fillRect(0, 0, 1792, 768);
      k.strokeStyle = "#1f6b3a"; k.lineWidth = 24; k.strokeRect(40, 40, 1712, 688);
      k.fillStyle = "#1f6b3a"; k.font = "420px Anton, Impact, sans-serif"; k.textAlign = "center"; k.fillText("$100", 896, 560);
      resolve(f);
    };
    if (!NOTE_IMAGE.startsWith("http") && !NOTE_IMAGE.startsWith("data:")) return fallback();
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = fallback;
    img.src = NOTE_IMAGE;
  });
}

function runScene(track: HTMLElement, cv: HTMLCanvasElement, nav: HTMLElement, copy: HTMLElement, menuOpen: () => boolean): () => void {
  const gl = cv.getContext("webgl2", { antialias: true, alpha: false });
  let raf = 0, alive = true;
  if (!gl) return () => {};

  /* native scroll-driven progress so the app below slides seamlessly underneath */
  let vs = 0, lastScroll = -1e9;
  const syncScroll = () => {
    if (menuOpen()) return;
    const next = Math.max(0, -track.getBoundingClientRect().top);
    if (Math.abs(next - vs) > 0.5) lastScroll = performance.now();
    vs = next;
  };
  addEventListener("scroll", syncScroll, { passive: true });

  const compile = (vsrc: string, fsrc: string) => {
    const mk = (t: number, src: string) => {
      const h = gl.createShader(t)!;
      gl.shaderSource(h, src); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h));
      return h;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vsrc)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fsrc));
    gl.linkProgram(p);
    return p;
  };
  const texture = (src: TexImageSource, unit: number, repeat: boolean) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension("EXT_texture_filter_anisotropic");
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  };

  (async () => {
    try { await document.fonts.load("200px Anton"); } catch { /* fallback font */ }
    const img = await loadNote();
    if (!alive) return;
    const aspect = img.width / img.height;
    const B = buildBand(aspect);
    const P = compile(VS, FS);
    gl.useProgram(P);
    texture(B.canvas, 0, true);
    texture(img, 1, false);
    const U = (n: string) => gl.getUniformLocation(P, n);
    gl.uniform1i(U("uBand"), 0); gl.uniform1i(U("uNote"), 1);
    gl.uniform1f(U("uC"), B.C);
    gl.uniform1f(U("uU0"), (B.g * 1.5) / B.C); gl.uniform1f(U("uPitch"), B.pitch / B.C); gl.uniform1f(U("uNW"), B.NW / B.C);
    gl.uniform2f(U("uNV"), 0.25 + B.g, 0.75 - B.g);
    gl.uniform1f(U("uCX"), B.g * 1.5 + B.NW / 2);
    gl.uniform3f(U("uBg"), ...BG);

    const vaoBand = gl.createVertexArray(); gl.bindVertexArray(vaoBand);
    const SEG = 600, v: number[] = [];
    for (let i = 0; i <= SEG; i++) { const s = -B.C / 2 + (B.C * i) / SEG; v.push(s, 0.5, s, -0.5); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(P, "aPos"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.cullFace(gl.BACK); gl.frontFace(gl.CCW); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);

    // flying notes: a bendable quad (16 x 4 grid)
    const P2 = compile(VS2, FS2), U2 = (n: string) => gl.getUniformLocation(P2, n);
    const vaoFly = gl.createVertexArray(); gl.bindVertexArray(vaoFly);
    const q: number[] = [], GX = 16, GY = 4;
    for (let j = 0; j < GY; j++) for (let i = 0; i <= GX; i++) for (const jj of [j, j + 1]) q.push(i / GX - 0.5, jj / GY - 0.5);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q), gl.STATIC_DRAW);
    const l2 = gl.getAttribLocation(P2, "aQ"); gl.enableVertexAttribArray(l2); gl.vertexAttribPointer(l2, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(P2); gl.uniform1i(U2("uNote"), 1); gl.useProgram(P);
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const flyers = Array.from({ length: FLY }, () => ({
      y: rnd(-1.6, 1.6), sp: rnd(0.25, 0.5), x: rnd(-0.55, 0.55), z: rnd(-1.5, 0.35), w: rnd(0.2, 0.38),
      ph: rnd(0, 6.28), ax: rnd(0.6, 1.6), ay: rnd(0.4, 1.2), az: rnd(0.3, 0.9), sw: rnd(0.15, 0.4),
    }));
    const rotM = (a: number, b: number, c: number) => {
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), s2 = Math.sin(c);
      return [cc * cb, s2 * cb, -sb, cc * sb * sa - s2 * ca, s2 * sb * sa + cc * ca, cb * sa, cc * sb * ca + s2 * sa, s2 * sb * ca - cc * sa, cb * ca];
    };
    gl.clearColor(...BG, 1);

    const R = B.C / (2 * Math.PI);
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const clamp = (a: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, a));
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let navVis = 0, tick = 0, vsS = 0, auto = 0, T = 0, last = performance.now(), W = 0, Hh = 0;

    const frame = (now: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const rect = track.getBoundingClientRect();
      if (rect.bottom <= 0) {
        raf = requestAnimationFrame(frame);
        return;
      }
      if (!menuOpen()) {
        const next = Math.max(0, -rect.top);
        if (Math.abs(next - vs) > 0.5) lastScroll = now;
        vs = next;
      }
      const vw = cv.clientWidth, vh = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
      if (Math.round(vw * dpr) !== W || Math.round(vh * dpr) !== Hh) {
        W = cv.width = Math.round(vw * dpr); Hh = cv.height = Math.round(vh * dpr); gl.viewport(0, 0, W, Hh);
      }
      vsS += (vs - vsS) * (reduce ? 1 : 1 - Math.exp(-dt * 8));
      const bend = BEND_DIST * vh;
      const e = ease(clamp(vsS / bend, 0, 1));
      const formed = clamp((e - 0.85) / 0.15, 0, 1);

      const top = nav.offsetTop + nav.offsetHeight + 4, bottom = vh - copy.offsetHeight + 10;
      const room = Math.max(160, bottom - top), mob = vw < 600;
      const s0 = vh * (mob ? 1.0 : 1.27);
      const s1 = Math.min((vw * (mob ? 1.5 : 1.3)) / (2 * R), room * 0.93);
      const sc = Math.exp(Math.log(s0) + (Math.log(s1) - Math.log(s0)) * e);
      const yUp = (vh / 2 - (top + room / 2)) / (vh / 2);

      if (!reduce) { auto += AUTO_SPIN * B.C * dt * formed; tick += (TICK_SPEED * dt * (1 - e)) / B.C; }
      const scrolled = (Math.max(0, vsS - bend) / vh) * SPIN_PER_VH * B.C;
      const depth = 4 * R * sc;

      gl.uniform1f(U("uTick"), tick);
      gl.uniform1f(U("uK"), ((0.1 + 0.9 * e) * 2 * Math.PI) / B.C);
      gl.uniform1f(U("uSc"), sc);
      gl.uniform1f(U("uP"), Math.max(vw, vh) * 1.6);
      gl.uniform2f(U("uView"), vw, vh);
      gl.uniform1f(U("uOff"), (auto + scrolled) * formed);
      gl.uniform1f(U("uY"), yUp * e);
      gl.uniform1f(U("uReveal"), 0.5 + 0.5 * clamp(e / 0.6, 0, 1));
      gl.uniform1f(U("uDepth"), depth);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.CULL_FACE); gl.bindVertexArray(vaoBand);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2);

      // notes blown from the bottom, through the band, out the top
      if (formed > 0) {
        T += dt;
        gl.useProgram(P2); gl.disable(gl.CULL_FACE); gl.bindVertexArray(vaoFly);
        gl.uniform1f(U2("uSc"), sc); gl.uniform1f(U2("uP"), Math.max(vw, vh) * 1.6); gl.uniform2f(U2("uView"), vw, vh);
        gl.uniform1f(U2("uY"), yUp * e); gl.uniform1f(U2("uDepth"), depth); gl.uniform1f(U2("uT"), T);
        const span = ((vh / 2) / sc) * (1 + Math.abs(yUp)) + 0.4;
        for (const f of flyers) {
          if (!reduce) f.y += f.sp * dt * (1 + Math.sin(T * 0.7 + f.ph) * 0.3);
          if (f.y > span) { f.y = -span; f.x = rnd(-0.55, 0.55); f.z = rnd(-1.5, 0.35); }
          const px = (f.x + Math.sin(T * 0.9 + f.ph) * f.sw) * R, pz = -R + (f.z + 1) * R * 0.9;
          const s = f.w * formed;
          gl.uniform3f(U2("uPos"), px, f.y, pz);
          gl.uniform1f(U2("uW"), s); gl.uniform1f(U2("uH"), s / aspect); gl.uniform1f(U2("uPh"), f.ph);
          gl.uniformMatrix3fv(U2("uRot"), false, rotM(T * f.ax + f.ph, T * f.ay + f.ph * 2, Math.sin(T * f.az + f.ph) * 0.8));
          for (let j = 0; j < GY; j++) gl.drawArrays(gl.TRIANGLE_STRIP, j * (GX + 1) * 2, (GX + 1) * 2);
        }
        gl.useProgram(P);
      }

      copy.style.opacity = String(formed);
      copy.style.transform = `translateY(${(1 - formed) * 24}px)`;
      copy.style.pointerEvents = formed > 0.5 ? "auto" : "none";
      // nav: hidden while scrolling, slides back ~0.7s after scrolling stops
      const navTarget = now - lastScroll < 700 ? 0 : formed;
      navVis += (navTarget - navVis) * (1 - Math.exp(-dt * 10));
      nav.style.opacity = String(navVis);
      nav.style.transform = `translateY(${(1 - navVis) * -90}px)`;
      nav.style.pointerEvents = navVis > 0.5 ? "auto" : "none";
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  })();

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    removeEventListener("scroll", syncScroll);
  };
}