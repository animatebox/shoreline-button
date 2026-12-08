/**
 * AnimateBox.dev — Shoreline Button (HTML/JS)
 * https://animatebox.dev
 *
 * Glass capsule split by a wandering shoreline that drifts on a slow loop.
 * Hover bends the seam toward the pointer on a springy string; press sends a
 * surge along the shoreline. One WebGL2 pass draws fill, glass, rim and shadow.
 * Zero dependencies.
 *
 * © AnimateBox.dev — free / licensed use per product terms.
 */

// ---------------------------------------------------------------- constants

const REF_W = 960
const REF_H = 720
const REF_ASPECT = REF_W / REF_H
const MAX_DPR = 2
const PIXEL_CAP = 2.6e6
const PERSPECTIVE = 1000
const MARGIN_X = 0.25
const MARGIN_T = 0.2
const MARGIN_B = 0.45

const LOOP_S = 3.1
const SEAM_N = 256

// Shoreline fit: per harmonic k, [m, c₁, s₁, c₂, s₂] as share of width.
const SEAM = [
  [0.43768, -0.00046, -0.00753, 0.00369, -0.00275],
  [-0.02118, -0.046, 0.02481, -0.00785, 0.00611],
  [0.03229, 0.01302, 0.01167, -0.00031, 0.00821],
  [0.00607, 0.00536, 0.00292, 0.00179, 0.00223],
  [0.00346, 0.00255, 0.00018, 0.00073, 0.00006],
  [0.00027, -0.00006, -0.00041, 0.00001, -0.00027],
]
const SEAM_MEAN = SEAM[0][0]

const LENS_X = 0.294
const LENS_BULGE = 0.1235
const LENS_BV = 0.079
const LENS_BW = 0.1
const LENS_SOFT = 0.09
const LENS_A0 = 0.339
const LENS_RISE = 0.162
const COOL_BETA = 0.703
const COOL_X0 = 0.182
const COOL_L = 0.754
const WARM_BETA = 0.667
const WARM_X0 = 0.469
const WARM_L = 0.986
const WARM_V0 = -0.024
const WARM_V1 = 0.472
const DEEP_V0 = 0.246
const DEEP_V1 = 1.096
const FRINGE = [-0.0403, -0.0284, 0.0399]
const FRINGE_W = 0.0832
const HAZE_A = [0.181, 0.41, 0.679]
const HAZE_L = [0.0332, 0.0753, 0.0961]
const HAZE_P = 1.465
// Glass haze light — monochrome (matches #f3f1ec)
const HAZE_RGB = "0.953, 0.945, 0.925"
const RIM_LINE = 0.45
const HAIR_A = 0.55
const SHADOW_A = 0.16
const SHADOW_DY = 0.1
const SHADOW_IN = 0.15
const SHADOW_D = 0.2

const LABEL_SIZE = 0.318
const LABEL_DY = 0.006

const STR_N = 64
const STR_DT = 1 / 240
const STR_K = 625
const STR_C = 1.6
const STR_DAMP = 13
const STR_REST = 2e-4
const PULL = 0.6
const PULL_MAX = 0.3
const PULL_W = 0.3
const RIPPLE = 3.2
const RIPPLE_W = 0.22
const SQUISH = 0.975

const DEFAULTS = {
  label: "HOVER ME",
  link: "",
  background: "#0b0b0c",
  textColor: "#0b0b0c",
  buttonWidth: 520,
  buttonHeight: 160,
  radius: 80,
  speed: 5,
  wave: 5,
  /** "vertical" = left/right split · "horizontal" = top/bottom split */
  orientation: "vertical",
  /** CSS mix-blend-mode on the label (e.g. "difference" over split fills) */
  labelBlend: "normal",
}

const DEFAULT_FONT = {
  fontFamily: "DM Sans",
  fontWeight: 500,
  letterSpacing: "0.01em",
}
const DEFAULT_FILL = {
  cyan: "#e8e8e8",
  coral: "#7a7a7a",
  crimson: "#141414",
  balance: 0,
}
const DEFAULT_PLACEMENT = { x: 0, y: 0, angle: 0, tilt: 0 }
const DEFAULT_RESPONSE = { pull: 5, ripple: 5, glint: 5 }
const DEFAULT_ADVANCED = {
  seamSoftness: 100,
  glowReach: 100,
  haze: 100,
  rim: 100,
  shadow: 100,
}

const SANS = '"DM Sans", "Avenir Next", "Segoe UI", sans-serif'

// ---------------------------------------------------------------- helpers

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x
}

function resolveRGB(el, c, fb) {
  const prev = el.style.color
  el.style.color = ""
  el.style.color = c
  const out = getComputedStyle(el).color
  el.style.color = prev
  const m = out.match(/[\d.]+/g)
  if (!m || m.length < 3) return fb
  return [+m[0], +m[1], +m[2]]
}

function sdRoundRect(x, y, hw, hh, r) {
  const qx = Math.abs(x) - hw + r
  const qy = Math.abs(y) - hh + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

function isExternal(href) {
  return /^https?:\/\//i.test(href)
}

function fontStack(family) {
  const f = String(family || "").trim()
  if (!f || /^(sans-serif|system-ui)$/i.test(f)) return SANS
  if (f === "DM Sans") return SANS
  if (/["',]/.test(f)) return f
  return `"${f}", "Avenir Next", "Segoe UI", sans-serif`
}

// ---------------------------------------------------------------- shaders

const VS = `#version 300 es
void main() {
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

const FS = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec4 uBox;
uniform float uRad;
uniform float uPx;
uniform float uHoriz;   // 0 = left/right seam, 1 = top/bottom seam
uniform sampler2D uSeam;
uniform vec3 uC[7];
uniform vec4 uLook;
uniform vec2 uMix;
uniform vec4 uPtr;
out vec4 outColor;

float sdRound(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float byEdge(vec3 t, float ny) {
    return t.y + 0.5 * (t.z - t.x) * ny + (0.5 * (t.z + t.x) - t.y) * ny * ny;
}

void main() {
    vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec2 p = frag - uBox.xy;
    float H = uBox.w * 2.0;
    float W = uBox.z * 2.0;
    float sd = sdRound(p, uBox.zw, uRad);
    float cover = clamp(0.5 - sd, 0.0, 1.0);

    vec2 sb = max(uBox.zw - vec2(${SHADOW_IN.toFixed(3)} * H, 0.0), vec2(1.0));
    float ss = sdRound(p - vec2(0.0, ${SHADOW_DY.toFixed(3)} * H), sb, min(uRad, min(sb.x, sb.y)));
    float shadow = uLook.w * ${SHADOW_A.toFixed(3)} * exp(-max(ss, 0.0) / (${SHADOW_D.toFixed(3)} * H));
    float ho = (max(sd, 0.0) / uPx - 0.5);
    float hair = uLook.z * ${HAIR_A.toFixed(3)} * exp(-ho * ho);
    float under = 1.0 - (1.0 - shadow) * (1.0 - hair);
    vec2 ed = min(frag, uRes - frag);
    under *= smoothstep(0.0, 0.12 * H, min(ed.x, ed.y));
    if (cover <= 0.0) {
        outColor = vec4(0.0, 0.0, 0.0, under);
        return;
    }

    // along = position along the shoreline · across = distance across it
    // vertical: along = height (v), across in button-heights from the left
    // horizontal: along = width (u), across in 0–1 of height from the top
    float along;
    float across;
    float span;
    float seam;
    if (uHoriz > 0.5) {
        along = (p.x + uBox.z) / W;
        across = (p.y + uBox.w) / H;
        span = 1.0;
        seam = texture(uSeam, vec2(clamp(along, 0.0, 1.0), 0.5)).r;
    } else {
        along = (p.y + uBox.w) / H;
        across = (p.x + uBox.z) / H;
        span = W / H;
        seam = texture(uSeam, vec2(clamp(along, 0.0, 1.0), 0.5)).r * span;
    }
    float d = across - seam;

    float xc = ${LENS_X.toFixed(4)} * span + ${LENS_BULGE.toFixed(4)} * span * exp(-pow((along - ${LENS_BV.toFixed(3)}) / ${LENS_BW.toFixed(3)}, 2.0));
    float vwin = smoothstep(0.08, 0.22, along) * (1.0 - smoothstep(0.74, 0.86, along));
    float a = smoothstep(xc - ${LENS_SOFT.toFixed(3)} * span, xc + ${LENS_SOFT.toFixed(3)} * span, across);
    a *= ${LENS_A0.toFixed(3)} + ${(1 - LENS_A0).toFixed(3)} * (1.0 - exp(-max(across - xc, 0.0) / (${LENS_RISE.toFixed(3)} * span)));
    a = 1.0 - clamp(vwin * uLook.x, 0.0, 1.0) * (1.0 - a);
    float sv = smoothstep(${DEEP_V0.toFixed(3)}, ${DEEP_V1.toFixed(3)}, along);
    float tb = clamp((${COOL_BETA.toFixed(3)} * d + ${(1 - COOL_BETA).toFixed(3)} * (across - ${COOL_X0.toFixed(3)} * span)) / (${COOL_L.toFixed(3)} * span), 0.0, 1.0);
    vec3 cool = mix(mix(uC[0], uC[1], sv), mix(uC[2], uC[3], tb), a);

    float rv = smoothstep(${WARM_V0.toFixed(3)}, ${WARM_V1.toFixed(3)}, along);
    float tr = clamp((${WARM_BETA.toFixed(3)} * d + ${(1 - WARM_BETA).toFixed(3)} * (across - ${WARM_X0.toFixed(3)} * span)) / (${WARM_L.toFixed(3)} * span * uMix.y), 0.0, 1.0);
    vec3 warm = mix(uC[4], mix(uC[5], uC[6], rv), tr);

    vec3 fc = vec3(${FRINGE.map((f) => f.toFixed(4)).join(", ")}) * uMix.x * span;
    float fw = ${FRINGE_W.toFixed(4)} * uMix.x * span + 1e-4;
    vec3 col = mix(cool, warm, smoothstep(fc - fw, fc + fw, vec3(d)));

    vec2 qq = abs(p) - uBox.zw + uRad;
    vec2 n = (qq.x > 0.0 && qq.y > 0.0) ? normalize(qq) : (qq.x > qq.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
    float ny = n.y * sign(p.y);
    float dE = max(-sd, 0.0) / H;
    float L = byEdge(vec3(${HAZE_L.map((f) => f.toFixed(4)).join(", ")}), ny);
    float h = uLook.y * byEdge(vec3(${HAZE_A.map((f) => f.toFixed(3)).join(", ")}), ny) * exp(-pow(dE / L, ${HAZE_P.toFixed(3)}));
    vec2 g = (p - uPtr.xy) / (0.42 * H);
    vec2 g2 = (p - uPtr.xy) / (0.9 * H);
    h += uPtr.z * (0.5 * exp(-dot(g, g)) * exp(-dE / 0.06) + 0.1 * exp(-dot(g2, g2)));
    col = mix(col, vec3(${HAZE_RGB}), clamp(h, 0.0, 1.0));

    float lineD = max(-sd, 0.0) / uPx;
    col = mix(col, vec3(1.0), uLook.z * ${RIM_LINE.toFixed(3)} * exp(-lineD * lineD));

    outColor = vec4(col * cover, cover) + vec4(0.0, 0.0, 0.0, under * (1.0 - cover));
}`

// ---------------------------------------------------------------- factory

/**
 * @param {HTMLElement | string} target
 * @param {object} [options]
 * @returns {{ destroy: () => void; setOptions: (next: object) => void; press: (u?: number, v?: number) => void }}
 */
function createShorelineButton(target, options = {}) {
  const mount =
    typeof target === "string" ? document.querySelector(target) : target
  if (!mount || !(mount instanceof HTMLElement)) {
    throw new Error("createShorelineButton: root element not found")
  }

  let opts = normalizeOptions(options)
  const size = { w: REF_W, h: REF_H }
  let fallback = false
  let destroyed = false
  let wakeFn = () => {}
  let pressFn = () => {}
  let focusFn = () => {}
  let stageTfBase = ""
  let cleanupEngine = () => {}

  const root = document.createElement("div")
  root.className = "ab-shoreline-button"
  root.dataset.animatebox = "shoreline-button"
  root.dataset.abBrand = "AnimateBox.dev"

  const stage = document.createElement("div")
  stage.className = "ab-shoreline-button__stage"

  const canvas = document.createElement("canvas")
  canvas.className = "ab-shoreline-button__canvas"
  canvas.setAttribute("aria-hidden", "true")

  const labelEl = document.createElement("span")
  labelEl.className = "ab-shoreline-button__label"

  let hitEl = null

  stage.appendChild(canvas)
  root.appendChild(stage)
  mount.appendChild(root)

  function normalizeOptions(next) {
    return {
      ...DEFAULTS,
      ...next,
      font: { ...DEFAULT_FONT, ...(next.font || {}) },
      fill: { ...DEFAULT_FILL, ...(next.fill || {}) },
      placement: { ...DEFAULT_PLACEMENT, ...(next.placement || {}) },
      response: { ...DEFAULT_RESPONSE, ...(next.response || {}) },
      advanced: { ...DEFAULT_ADVANCED, ...(next.advanced || {}) },
    }
  }

  function applyGround() {
    root.style.background = opts.background || "#0b0b0c"
  }

  function liveSnapshot() {
    const bw = Math.max(80, opts.buttonWidth)
    const bh = Math.max(24, opts.buttonHeight)
    const rr = clamp(opts.radius, 0, Math.min(bw, bh) / 2)
    const u = Math.min(size.h, size.w / REF_ASPECT) / REF_H
    const horiz = String(opts.orientation || "vertical").toLowerCase() === "horizontal"
    return {
      fl: opts.fill,
      pl: opts.placement,
      rs: opts.response,
      adv: opts.advanced,
      speed: opts.speed,
      wave: opts.wave,
      bw,
      bh,
      rr,
      horiz,
      colorKey: [opts.fill.cyan, opts.fill.coral, opts.fill.crimson].join("|"),
      u,
      onClick: opts.onClick,
    }
  }

  let live = liveSnapshot()

  function syncLive() {
    live = liveSnapshot()
    wakeFn()
  }

  function rebuildHit() {
    if (hitEl && hitEl.parentNode) hitEl.parentNode.removeChild(hitEl)
    const label = String(opts.label ?? "").trim() || "HOVER ME"
    const href = String(opts.link || "").trim()
    if (href) {
      hitEl = document.createElement("a")
      hitEl.href = href
      if (isExternal(href)) {
        hitEl.target = "_blank"
        hitEl.rel = "noopener noreferrer"
      }
    } else {
      hitEl = document.createElement("button")
      hitEl.type = "button"
    }
    hitEl.className = "ab-shoreline-button__hit"
    hitEl.setAttribute("aria-label", label)
    labelEl.textContent = label
    hitEl.appendChild(labelEl)
    hitEl.addEventListener("click", () => {
      if (typeof opts.onClick === "function") opts.onClick()
    })
    hitEl.addEventListener("focus", (e) => {
      focusFn(e.currentTarget.matches(":focus-visible"))
    })
    hitEl.addEventListener("blur", () => focusFn(false))
    hitEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") pressFn(0.25, 0.5)
    })
    stage.appendChild(hitEl)
    updateLayout()
  }

  function updateLayout() {
    const p = live
    const bw = p.bw
    const bh = p.bh
    const rr = p.rr
    const u = p.u
    const pl = p.pl
    const stageW = bw + 2 * MARGIN_X * bh
    const stageH = bh * (1 + MARGIN_T + MARGIN_B)
    const sw = stageW * u
    const sh = stageH * u
    const capCy = (MARGIN_T * bh + bh / 2) * u
    const tilt = (clamp(pl.tilt, -80, 80) * Math.PI) / 180

    stageTfBase =
      `translate(${((pl.x / 100) * size.w).toFixed(2)}px, ${((pl.y / 100) * size.h).toFixed(2)}px) ` +
      `rotate(${pl.angle}deg) perspective(${(PERSPECTIVE * u).toFixed(2)}px) rotateX(${tilt.toFixed(4)}rad)`

    stage.style.left = `${size.w / 2 - sw / 2}px`
    stage.style.top = `${size.h / 2 - capCy}px`
    stage.style.width = `${sw}px`
    stage.style.height = `${sh}px`
    stage.style.transform = stageTfBase
    stage.style.transformOrigin = `50% ${capCy.toFixed(2)}px`

    if (!hitEl) return

    const f = opts.font
    const fsRaw =
      typeof f.fontSize === "number" ? f.fontSize : parseFloat(String(f.fontSize ?? ""))
    const fontScale = Number.isFinite(fsRaw) && fsRaw > 0 ? fsRaw / 16 : 1
    const fontPx = LABEL_SIZE * bh * u * fontScale

    Object.assign(hitEl.style, {
      left: `${MARGIN_X * bh * u}px`,
      top: `${MARGIN_T * bh * u}px`,
      width: `${bw * u}px`,
      height: `${bh * u}px`,
      borderRadius: `${rr * u}px`,
      color: opts.textColor,
      fontFamily: fontStack(f.fontFamily),
      fontWeight: String(f.fontWeight ?? 500),
      fontStyle: f.fontStyle || "normal",
      letterSpacing: f.letterSpacing ?? "0.01em",
      fontSize: `${fontPx}px`,
      background: fallback
        ? live.horiz
          ? `linear-gradient(180deg, ${opts.fill.cyan} 0%, ${opts.fill.cyan} 40%, ${opts.fill.coral} 47%, ${opts.fill.crimson} 78%)`
          : `linear-gradient(90deg, ${opts.fill.cyan} 0%, ${opts.fill.cyan} 40%, ${opts.fill.coral} 47%, ${opts.fill.crimson} 78%)`
        : "transparent",
    })

    labelEl.style.transform = `translateY(${LABEL_DY * bh * u}px)`
    hitEl.style.mixBlendMode = opts.labelBlend || "normal"
    canvas.style.display = fallback ? "none" : "block"
  }

  function mountEngine() {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")

    const strH = new Float64Array(STR_N)
    const strV = new Float64Array(STR_N)
    const strL = new Float64Array(STR_N)
    const strT = new Float64Array(STR_N)
    const seam = new Float32Array(SEAM_N)
    const tab = Array.from({ length: 5 }, () => new Float32Array(SEAM_N))
    for (let j = 0; j < SEAM_N; j++) {
      const y = (j + 0.5) / SEAM_N
      for (let k = 0; k < SEAM.length; k++) {
        const b = Math.cos(k * Math.PI * y)
        for (let t = 0; t < 5; t++) tab[t][j] += SEAM[k][t] * b
      }
    }

    let clock = 0
    let strAcc = 0
    let ptrIn = false
    let ptrDown = false
    let focused = false
    let hasPtr = false
    let cx = 0
    let cy = 0
    let lx = 0
    let ly = 0
    let ptrDirty = false
    let ba = 0
    let bav = 0
    let glint = 0
    let glintV = 0
    let gx = 0
    let gy = 0
    let sq = 1
    let sqv = 0
    let W = size.w
    let H = size.h
    let shown = 1
    let q = 1
    let wantResize = true
    let squished = false
    let strMax = 0

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: "low-power",
    })
    if (!gl) {
      fallback = true
      updateLayout()
      return () => {}
    }

    let prog = null
    let vao = null
    let texSeam = null
    const U = {}
    let lost = false
    let paletteKey = ""
    const uni = new Float64Array(20).fill(NaN)
    const pal = new Float32Array(21)

    const set1 = (slot, name, v) => {
      if (uni[slot] === v) return
      uni[slot] = v
      gl.uniform1f(U[name], v)
    }
    const set2 = (slot, name, a, b) => {
      if (uni[slot] === a && uni[slot + 1] === b) return
      uni[slot] = a
      uni[slot + 1] = b
      gl.uniform2f(U[name], a, b)
    }
    const set4 = (slot, name, a, b, c, d) => {
      if (uni[slot] === a && uni[slot + 1] === b && uni[slot + 2] === c && uni[slot + 3] === d)
        return
      uni[slot] = a
      uni[slot + 1] = b
      uni[slot + 2] = c
      uni[slot + 3] = d
      gl.uniform4f(U[name], a, b, c, d)
    }

    const build = () => {
      const sh = (type, src) => {
        const s = gl.createShader(type)
        if (!s) return null
        gl.shaderSource(s, src)
        gl.compileShader(s)
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
          console.warn("Shoreline Button shader:", gl.getShaderInfoLog(s))
          return null
        }
        return s
      }
      const vs = sh(gl.VERTEX_SHADER, VS)
      const fs = sh(gl.FRAGMENT_SHADER, FS)
      if (!vs || !fs) return false
      const p = gl.createProgram()
      if (!p) return false
      gl.attachShader(p, vs)
      gl.attachShader(p, fs)
      gl.linkProgram(p)
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
        console.warn("Shoreline Button link:", gl.getProgramInfoLog(p))
        return false
      }
      prog = p
      vao = gl.createVertexArray()
      for (const n of ["uRes", "uBox", "uRad", "uPx", "uHoriz", "uSeam", "uC", "uLook", "uMix", "uPtr"]) {
        U[n] = gl.getUniformLocation(p, n)
      }
      gl.useProgram(p)
      gl.uniform1i(U.uSeam, 0)
      texSeam = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texSeam)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, SEAM_N, 1, 0, gl.RED, gl.FLOAT, seam)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      paletteKey = ""
      uni.fill(NaN)
      return true
    }

    if (!build()) {
      fallback = true
      updateLayout()
      return () => {}
    }

    const bakeColors = () => {
      const p = live
      if (p.colorKey === paletteKey) return
      paletteKey = p.colorKey
      const cy = resolveRGB(root, p.fl.cyan, [232, 232, 232]).map((c) => c / 255)
      const co = resolveRGB(root, p.fl.coral, [122, 122, 122]).map((c) => c / 255)
      const cr = resolveRGB(root, p.fl.crimson, [20, 20, 20]).map((c) => c / 255)
      for (let k = 0; k < 3; k++) {
        pal[k] = cy[k]
        pal[3 + k] = cy[k]
        pal[6 + k] = cy[k]
        pal[9 + k] = cy[k] * 0.82
        pal[12 + k] = co[k]
        pal[15 + k] = (cr[k] + (co[k] - cr[k]) * 0.29) * [1, 1, 0.75][k]
        pal[18 + k] = cr[k]
      }
      gl.uniform3fv(U.uC, pal)
    }

    const applySize = () => {
      const p = live
      const cssW = (p.bw + 2 * MARGIN_X * p.bh) * p.u
      const cssH = p.bh * (1 + MARGIN_T + MARGIN_B) * p.u
      const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1)
      let bs = Math.min(MAX_DPR, dpr * clamp(shown, 1, 2)) * q
      bs = Math.min(bs, Math.sqrt(PIXEL_CAP / Math.max(1, cssW * cssH)))
      const bw2 = Math.max(1, Math.round(cssW * bs))
      const bh2 = Math.max(1, Math.round(cssH * bs))
      if (canvas.width !== bw2) canvas.width = bw2
      if (canvas.height !== bh2) canvas.height = bh2
      wantResize = false
    }

    const ro = new ResizeObserver((es) => {
      const r = es[0].contentRect
      W = r.width
      H = r.height
      if (W > 0 && H > 0) {
        size.w = W
        size.h = H
        syncLive()
        updateLayout()
      }
      const b = root.getBoundingClientRect()
      const s = W > 0 ? b.width / W : 1
      if (Math.abs(s - shown) > shown * 0.05) shown = s
      wantResize = true
      wake()
    })
    ro.observe(root)

    const onMove = (e) => {
      if (e.clientX === cx && e.clientY === cy && hasPtr && e.type === "pointermove") return
      cx = e.clientX
      cy = e.clientY
      hasPtr = true
      ptrDirty = true
      wake()
    }
    const onLeave = (e) => {
      if (e.pointerType === "touch" && ptrDown) return
      hasPtr = false
      ptrIn = false
      ptrDown = false
      wake()
    }
    const onDown = (e) => {
      onMove(e)
      mapPointer()
      if (!ptrIn) return
      ptrDown = true
      const p = live
      press(clamp(lx / p.bw + 0.5, 0, 1), clamp(ly / p.bh + 0.5, 0, 1))
    }
    const onUp = (e) => {
      ptrDown = false
      if (e.pointerType === "touch") {
        hasPtr = false
        ptrIn = false
      }
      wake()
    }
    const onScroll = () => {
      if (hasPtr) ptrDirty = true
    }

    root.addEventListener("pointermove", onMove)
    root.addEventListener("pointerenter", onMove)
    root.addEventListener("pointerleave", onLeave)
    root.addEventListener("pointerdown", onDown)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onUp)
    window.addEventListener("scroll", onScroll, { passive: true, capture: true })

    const mapPointer = () => {
      if (!hasPtr) return
      ptrDirty = false
      const p = live
      const r = root.getBoundingClientRect()
      const sc = W > 0 ? r.width / W : 1
      let X = (cx - r.left) / sc - (W / 2 + (p.pl.x / 100) * W)
      let Y = (cy - r.top) / sc - (H / 2 + (p.pl.y / 100) * H)
      const an = (-p.pl.angle * Math.PI) / 180
      const rx = X * Math.cos(an) - Y * Math.sin(an)
      const ry = X * Math.sin(an) + Y * Math.cos(an)
      X = rx
      Y = ry
      const th = (clamp(p.pl.tilt, -80, 80) * Math.PI) / 180
      const P = PERSPECTIVE * p.u
      const den = P * Math.cos(th) + Y * Math.sin(th)
      const yy = Math.abs(den) > 1e-6 ? (Y * P) / den : 0
      const xx = (X * (P - yy * Math.sin(th))) / P
      lx = xx / p.u / sq
      ly = yy / p.u / sq
      const d = sdRoundRect(lx, ly, p.bw / 2, p.bh / 2, p.rr)
      ptrIn = d < (ptrIn ? 4 : 0)
    }

    const seamAt = (v) => {
      const f = clamp(v * SEAM_N - 0.5, 0, SEAM_N - 1)
      const i0 = Math.floor(f)
      const i1 = Math.min(SEAM_N - 1, i0 + 1)
      return seam[i0] + (seam[i1] - seam[i0]) * (f - i0)
    }

    function interp(v) {
      const fx = clamp(v * STR_N - 0.5, 0, STR_N - 1)
      const i0 = Math.floor(fx)
      const i1 = Math.min(STR_N - 1, i0 + 1)
      return strH[i0] + (strH[i1] - strH[i0]) * (fx - i0)
    }

    const press = (pu, pv) => {
      const p = live
      if (mq.matches) return
      const amp = (p.rs.ripple / 5) * RIPPLE
      sqv -= 0.9
      if (amp > 0) {
        // along shoreline · across it (swapped when horizontal)
        const along = p.horiz ? pu : pv
        const across = p.horiz ? pv : pu
        const dir = across < seamAt(along) ? 1 : -1
        for (let i = 0; i < STR_N; i++) {
          const g = ((i + 0.5) / STR_N - along) / RIPPLE_W
          strV[i] += dir * amp * Math.exp(-g * g)
        }
      }
      wake()
    }
    pressFn = (pu = 0.5, pv = 0.5) => press(pu, pv)
    focusFn = (on) => {
      focused = on
      wake()
    }

    let onScreen = true
    let tabVisible = !document.hidden
    const io = new IntersectionObserver((es) => {
      onScreen = es[es.length - 1].isIntersecting
      wake()
    })
    io.observe(root)
    const onVis = () => {
      tabVisible = !document.hidden
      wake()
    }
    document.addEventListener("visibilitychange", onVis)
    const onLost = (e) => {
      e.preventDefault()
      lost = true
    }
    const onRestore = () => {
      lost = false
      if (build()) {
        wantResize = true
        wake()
      }
    }
    canvas.addEventListener("webglcontextlost", onLost)
    canvas.addEventListener("webglcontextrestored", onRestore)
    mq.addEventListener?.("change", wake)

    const step = (dt) => {
      const p = live
      const reduced = mq.matches
      const rate = reduced ? 0 : clamp(p.speed, 0, 10) / 5
      clock += dt * rate

      const hot = (ptrIn || ptrDown) && !reduced
      const wa = 26
      bav += (wa * wa * ((hot ? 1 : 0) - ba) - 2 * wa * bav) * dt
      ba += bav * dt
      if (Math.abs(ba - (hot ? 1 : 0)) < 1e-4 && Math.abs(bav) < 1e-3) {
        ba = hot ? 1 : 0
        bav = 0
      }

      const gOn = (ptrIn || focused) && !reduced && p.rs.glint > 0
      const tgx = ptrIn ? lx : 0
      const tgy = ptrIn ? ly : 0
      const wf = 0.35
      const kf = 1 - Math.pow(1 - wf, dt * 60)
      gx += (tgx - gx) * (glint < 0.01 ? 1 : kf)
      gy += (tgy - gy) * (glint < 0.01 ? 1 : kf)
      const wg = 20
      glintV += (wg * wg * ((gOn ? 1 : 0) - glint) - 2 * wg * glintV) * dt
      glint += glintV * dt
      if (Math.abs(glintV) < 1e-3 && Math.abs(glint - Math.round(glint)) < 1e-3) {
        glint = Math.round(glint)
        glintV = 0
      }

      const sqT = ptrDown && ptrIn && !reduced ? SQUISH : 1
      const ws = 34
      sqv += (ws * ws * (sqT - sq) - 0.9 * ws * sqv) * dt
      sq += sqv * dt
      if (Math.abs(sq - sqT) < 1e-4 && Math.abs(sqv) < 1e-3) {
        sq = sqT
        sqv = 0
      }

      const pu = clamp(lx / p.bw + 0.5, 0, 1)
      const pv = clamp(ly / p.bh + 0.5, 0, 1)
      const along = p.horiz ? pu : pv
      const across = p.horiz ? pv : pu
      const reach = ba * (p.rs.pull / 5) * PULL
      const off =
        reach > 0
          ? clamp((across - (seamAt(along) - interp(along))) * reach, -PULL_MAX, PULL_MAX)
          : 0
      for (let i = 0; i < STR_N; i++) {
        const g = ((i + 0.5) / STR_N - along) / PULL_W
        strT[i] = off * Math.exp(-g * g)
      }

      strAcc = Math.min(strAcc + dt, 0.1)
      const c2 = STR_C * STR_C * STR_N * STR_N
      while (strAcc >= STR_DT) {
        strAcc -= STR_DT
        for (let i = 0; i < STR_N; i++) {
          const a = strH[i > 0 ? i - 1 : 0]
          const b = strH[i < STR_N - 1 ? i + 1 : STR_N - 1]
          strL[i] = a + b - 2 * strH[i]
        }
        for (let i = 0; i < STR_N; i++) {
          strV[i] += (STR_K * (strT[i] - strH[i]) + c2 * strL[i] - STR_DAMP * strV[i]) * STR_DT
          strH[i] += strV[i] * STR_DT
        }
      }
      strMax = 0
      for (let i = 0; i < STR_N; i++)
        strMax = Math.max(strMax, Math.abs(strH[i]), Math.abs(strV[i]) * 0.05)
      if (strMax < STR_REST && ba === 0) {
        strH.fill(0)
        strV.fill(0)
        strMax = 0
      }
    }

    const buildSeam = () => {
      const p = live
      const ph = (clock / LOOP_S) * Math.PI * 2
      const c1 = Math.cos(ph)
      const s1 = Math.sin(ph)
      const c2 = Math.cos(2 * ph)
      const s2 = Math.sin(2 * ph)
      const wv = clamp(p.wave, 0, 10) / 5
      const shape = Math.min(1, wv)
      const bal = clamp(p.fl.balance, -40, 40) / 100
      for (let j = 0; j < SEAM_N; j++) {
        const osc =
          tab[1][j] * c1 + tab[2][j] * s1 + tab[3][j] * c2 + tab[4][j] * s2
        seam[j] =
          SEAM_MEAN +
          (tab[0][j] - SEAM_MEAN) * shape +
          wv * osc +
          bal +
          interp((j + 0.5) / SEAM_N)
      }
    }

    const draw = () => {
      if (lost || !prog) return
      const p = live
      if (wantResize) applySize()
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(prog)
      bakeColors()
      gl.bindVertexArray(vao)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texSeam)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SEAM_N, 1, gl.RED, gl.FLOAT, seam)

      const k = canvas.width / ((p.bw + 2 * MARGIN_X * p.bh) * p.u)
      const unit = k * p.u
      const hw = (p.bw / 2) * unit
      const hh = (p.bh / 2) * unit
      const ccx = canvas.width / 2
      const ccy = (MARGIN_T * p.bh + p.bh / 2) * unit
      gl.uniform2f(U.uRes, canvas.width, canvas.height)
      set4(0, "uBox", ccx, ccy, hw, hh)
      set1(4, "uRad", p.rr * unit)
      set1(5, "uPx", k)
      set1(16, "uHoriz", p.horiz ? 1 : 0)
      set4(6, "uLook", 0, p.adv.haze / 100, p.adv.rim / 100, p.adv.shadow / 100)
      set2(
        10,
        "uMix",
        Math.max(0.05, p.adv.seamSoftness / 100),
        Math.max(0.1, p.adv.glowReach / 100)
      )
      set4(12, "uPtr", gx * unit, gy * unit, glint * (p.rs.glint / 5), 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    let raf = 0
    let lastTick = -1
    let lastDraw = -1
    const gaps = new Float64Array(9)
    const sorted = new Float64Array(9)
    let gi = 0
    let gn = 0
    let every = 1
    let tick = 0
    let slowFor = 0
    let fastFor = 0

    const frame = (now) => {
      raf = 0
      if (!onScreen || !tabVisible || lost || destroyed) {
        lastTick = -1
        lastDraw = -1
        return
      }
      if (lastTick >= 0) {
        gaps[gi] = now - lastTick
        gi = (gi + 1) % 9
        gn = Math.min(9, gn + 1)
      }
      lastTick = now
      if (gn >= 5) {
        for (let i = 0; i < gn; i++) sorted[i] = gaps[i]
        const period = sorted.subarray(0, gn).sort()[gn >> 1]
        const x = 16.7 / Math.max(1, period)
        if (x < every - 0.1 || x >= every + 1.1) every = Math.max(1, Math.floor(x + 0.1))
      }
      if (++tick < every) {
        raf = requestAnimationFrame(frame)
        return
      }
      tick = 0
      const dt = lastDraw < 0 ? 1 / 60 : Math.min(0.1, (now - lastDraw) / 1000)
      if (lastDraw >= 0) {
        const late = now - lastDraw > clamp(every * 16.7, 16, 33.4) * 1.45
        slowFor = late ? slowFor + dt : 0
        fastFor = late ? 0 : fastFor + dt
        if (slowFor > 0.6 && q > 0.61) {
          q = Math.max(0.6, q - 0.2)
          slowFor = 0
          fastFor = 0
          wantResize = true
        } else if (fastFor > 5 && q < 1) {
          q = Math.min(1, q + 0.2)
          fastFor = -10
          wantResize = true
        }
      }
      lastDraw = now
      if (ptrDirty) mapPointer()
      step(dt)
      buildSeam()
      const p = live
      const looping = !mq.matches && p.speed > 0 && p.wave > 0
      const springs =
        Math.abs(bav) > 1e-3 ||
        Math.abs(sqv) > 1e-3 ||
        Math.abs(glintV) > 1e-3 ||
        (ba > 0 && ba < 1) ||
        sq !== 1
      const gliding =
        glint > 0 &&
        (Math.abs(gx - (ptrIn ? lx : 0)) > 0.05 || Math.abs(gy - (ptrIn ? ly : 0)) > 0.05)
      const animating = looping || springs || gliding || strMax > 0
      if (sq !== 1 || squished) {
        stage.style.transform =
          stageTfBase + (sq !== 1 ? ` scale(${sq.toFixed(4)})` : "")
        squished = sq !== 1
      }
      draw()
      if (animating) raf = requestAnimationFrame(frame)
      else {
        lastTick = -1
        lastDraw = -1
        if (q < 1) {
          q = 1
          wantResize = true
          draw()
        }
      }
    }

    function wake() {
      if (raf === 0 && !destroyed) raf = requestAnimationFrame(frame)
    }
    wakeFn = wake
    wake()

    return () => {
      cancelAnimationFrame(raf)
      raf = -1
      wakeFn = () => {}
      pressFn = () => {}
      focusFn = () => {}
      ro.disconnect()
      io.disconnect()
      root.removeEventListener("pointermove", onMove)
      root.removeEventListener("pointerenter", onMove)
      root.removeEventListener("pointerleave", onLeave)
      root.removeEventListener("pointerdown", onDown)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onUp)
      window.removeEventListener("scroll", onScroll, { capture: true })
      document.removeEventListener("visibilitychange", onVis)
      canvas.removeEventListener("webglcontextlost", onLost)
      canvas.removeEventListener("webglcontextrestored", onRestore)
      mq.removeEventListener?.("change", wake)
      if (gl && !gl.isContextLost()) {
        if (texSeam) gl.deleteTexture(texSeam)
        if (vao) gl.deleteVertexArray(vao)
        if (prog) gl.deleteProgram(prog)
      }
    }
  }

  applyGround()
  rebuildHit()
  const rect = root.getBoundingClientRect()
  if (rect.width > 0 && rect.height > 0) {
    size.w = rect.width
    size.h = rect.height
  }
  syncLive()
  updateLayout()
  cleanupEngine = mountEngine() || (() => {})

  return {
    setOptions(next) {
      opts = normalizeOptions({ ...opts, ...next })
      applyGround()
      rebuildHit()
      syncLive()
      updateLayout()
    },
    press(u = 0.5, v = 0.5) {
      pressFn(u, v)
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      cleanupEngine()
      if (root.parentNode) root.parentNode.removeChild(root)
    },
  }
}

globalThis.createShorelineButton = createShorelineButton
