/**
 * Pharmacy Interactive — core runtime
 * Chart engine, control factories, hash router and search.
 */


/* ------------------------------------------------------------------ */
/* small utilities                                                     */
/* ------------------------------------------------------------------ */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const num = (v, fallback = 0) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
};
export const round = (v, d = 1) => {
  const f = Math.pow(10, d);
  return Math.round(v * f) / f;
};
export const fmt = (v, d = 1) => {
  if (!Number.isFinite(v)) return "—";
  const abs = Math.abs(v);
  if (abs !== 0 && abs >= 100000) return Math.round(v).toLocaleString();
  if (d <= 0) return String(Math.round(v));
  let s = round(v, d).toFixed(d);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s;
};
export const pct = (v, d = 0) => `${round(v * 100, d)}%`;
export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Build DOM from an HTML string, returning the first element. */
export function h(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/* ------------------------------------------------------------------ */
/* control factories                                                   */
/* ------------------------------------------------------------------ */

export function rangeField(id, label, opts = {}) {
  const { min = 0, max = 100, step = 1, value = 0, unit = "", digits = 0 } = opts;
  return `<div class="field range-field">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
      <label for="${id}" style="margin:0">${label}</label>
      <div style="display:flex;align-items:center;gap:4px">
        <input type="number" id="${id}-num" value="${value}" min="${min}" max="${max}" step="${step}" data-range-target="${id}" style="width:72px;padding:2px 6px;font-size:11px;font-family:var(--mono);text-align:right;background:#0d1522;border:1px solid #22314a;color:#38bdf8;border-radius:2px" />
        <span class="val" id="${id}-out" style="display:none">${fmt(value, digits)}${unit}</span>
        <span style="font-size:10.5px;color:#94a3b8;font-family:var(--mono)">${unit.trim()}</span>
      </div>
    </div>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${esc(unit)}" data-digits="${digits}" />
    <div class="range-bounds"><span class="range-min">min ${fmt(min, digits)}${unit}</span><span class="range-max">max ${fmt(max, digits)}${unit}</span></div>
  </div>`;
}

if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el && el.tagName === "INPUT" && el.type === "range" && el.id) {
      const out = document.getElementById(`${el.id}-out`);
      const numInp = document.getElementById(`${el.id}-num`);
      const unit = el.dataset.unit || "";
      const digits = el.dataset.digits !== undefined ? parseInt(el.dataset.digits, 10) : 0;
      const v = parseFloat(el.value);
      if (!isNaN(v)) {
        if (out) out.textContent = `${fmt(v, digits)}${unit}`;
        if (numInp && document.activeElement !== numInp) numInp.value = v;
      }
    } else if (el && el.dataset && el.dataset.rangeTarget) {
      const rangeEl = document.getElementById(el.dataset.rangeTarget);
      if (rangeEl) {
        const v = parseFloat(el.value);
        if (!isNaN(v)) {
          rangeEl.value = v;
          rangeEl.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
    }
  });

  document.addEventListener("change", (e) => {
    const el = e.target;
    if (el && el.dataset && el.dataset.rangeTarget) {
      const rangeEl = document.getElementById(el.dataset.rangeTarget);
      if (rangeEl) {
        const v = parseFloat(el.value);
        if (!isNaN(v)) {
          rangeEl.value = v;
          rangeEl.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
    }
  });
}

export function selectField(id, label, options, opts = {}) {
  const { value, hint = "" } = opts;
  const optsHtml = options
    .map((o) => {
      const val = typeof o === "string" ? o : o.value;
      const text = typeof o === "string" ? o : o.label;
      const sel = value !== undefined && String(val) === String(value) ? " selected" : "";
      return `<option value="${esc(val)}"${sel}>${esc(text)}</option>`;
    })
    .join("");
  return `<div class="field">
    <label for="${id}">${label}</label>
    <select id="${id}">${optsHtml}</select>
    ${hint ? `<div class="sub">${hint}</div>` : ""}
  </div>`;
}

export function numberField(id, label, opts = {}) {
  const { value = 0, min = 0, max = 1000, step = "any", unit = "", hint = "" } = opts;
  const boundHint = (min !== undefined && max !== undefined && min !== "any" && max !== "any")
    ? `<span class="val-bounds">[${min} – ${max}${unit ? ' ' + unit.trim() : ''}]</span>`
    : "";
  return `<div class="field">
    <label for="${id}">${label}${unit ? `<span class="val">${unit}</span>` : ""} ${boundHint}</label>
    <input type="number" id="${id}" value="${value}" min="${min}" max="${max}" step="${step}" />
    ${hint ? `<div class="sub">${hint}</div>` : ""}
  </div>`;
}

export function bindRange(root, id, unit, digits, onChange) {
  const input = root.querySelector(`#${id}`);
  const out = root.querySelector(`#${id}-out`);
  const numInput = root.querySelector(`#${id}-num`);
  if (!input) return () => {};
  const update = () => {
    const v = parseFloat(input.value);
    if (out) out.textContent = `${fmt(v, digits)}${unit}`;
    if (numInput && document.activeElement !== numInput) numInput.value = v;
    onChange(v);
  };
  input.addEventListener("input", update);
  input.addEventListener("change", update);
  if (numInput) {
    numInput.addEventListener("input", () => {
      const v = parseFloat(numInput.value);
      if (!isNaN(v)) {
        input.value = v;
        if (out) out.textContent = `${fmt(v, digits)}${unit}`;
        onChange(v);
      }
    });
    numInput.addEventListener("change", () => {
      const v = parseFloat(numInput.value);
      if (!isNaN(v)) {
        input.value = v;
        if (out) out.textContent = `${fmt(v, digits)}${unit}`;
        onChange(v);
      }
    });
  }
  update();
  return update;
}

export function bindAll(root, ids, fn) {
  let timer = null;
  const run = () => {
    clearTimeout(timer);
    timer = setTimeout(fn, 0);
  };
  ids.forEach((id) => {
    const el = root.querySelector(`#${id}`);
    if (!el) return;
    el.addEventListener("input", run);
    el.addEventListener("change", run);
  });
  return run;
}

export function value(root, id) {
  const el = root.querySelector(`#${id}`);
  if (!el) return "";
  if (el.tagName === "SELECT" && (!el.value || el.value === "") && el.options && el.options.length > 0) {
    return el.options[0].value;
  }
  return el.value !== undefined ? el.value : "";
}

export function segmented(options, activeIdx, name) {
  return `<div class="segmented" data-seg="${name}">${options
    .map((o, i) => {
      const val = typeof o === "string" ? o : o.value;
      const text = typeof o === "string" ? o : o.label;
      return `<button type="button" data-value="${esc(val)}" class="${i === activeIdx ? "active" : ""}">${esc(text)}</button>`;
    })
    .join("")}</div>`;
}

export function bindSegmented(root, name, onChange) {
  const wrap = root.querySelector(`[data-seg="${name}"]`);
  if (!wrap) return;
  wrap.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-value]");
    if (!btn) return;
    Array.from(wrap.children).forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    onChange(btn.dataset.value, btn);
  });
}

/* ------------------------------------------------------------------ */
/* data display                                                        */
/* ------------------------------------------------------------------ */

export function stats(items) {
  return `<div class="stat-grid">${items
    .map(
      (s) => `<div class="stat ${s.tone || ""}">
        <div class="k">${s.k}</div>
        <div class="v">${s.v}${s.unit ? `<small>${s.unit}</small>` : ""}</div>
      </div>`
    )
    .join("")}</div>`;
}

export function legend(items) {
  return `<div class="legend">${items
    .map(
      (i) =>
        `<span class="legend-item"><span class="legend-swatch ${i.line ? "line" : ""}" style="background:${i.color}"></span>${i.label}</span>`
    )
    .join("")}</div>`;
}

export function table(headers, rows, cls = "") {
  const head = headers.map((hd) => `<th>${hd}</th>`).join("");
  const body = rows
    .map((r) => {
      const hi = r.hi ? ' class="hi"' : "";
      const cells = (r.cells || r).map((c) => `<td>${c}</td>`).join("");
      return `<tr${hi}>${cells}</tr>`;
    })
    .join("");
  return `<div class="table-wrap"><table class="grid ${cls}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

export function verdict(tone, label, text) {
  return `<div class="verdict ${tone}"><div class="vt">${label}</div><div class="vv">${text}</div></div>`;
}

/** Independent toggle pills — returns HTML, use bindToggles to wire. */
export function toggleChips(items, onValues) {
  return `<div class="tag-row">${items
    .map(
      (i) =>
        `<button type="button" class="chip ${onValues.includes(i.value) ? i.tone : "gray"}" data-toggle="${esc(i.value)}" style="cursor:pointer">${esc(i.label)}</button>`
    )
    .join("")}</div>`;
}

/* ------------------------------------------------------------------ */
/* chart engine                                                        */
/* ------------------------------------------------------------------ */

function niceTicks(min, max, count = 5) {
  const span = max - min;
  if (!(span > 0)) return [min];
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const out = [];
  const start = Math.ceil(min / step) * step;
  for (let v = start; v <= max + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : round(v, 10));
  return out;
}

function tickLabel(v, step) {
  if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString();
  if (step < 0.01) return v.toFixed(3);
  if (step < 0.1) return v.toFixed(2);
  if (step < 1) return v.toFixed(1);
  if (Math.abs(v) < 10 && !Number.isInteger(v)) return v.toFixed(1);
  return String(Math.round(v));
}

/**
 * Draw a cartesian plot.
 * cfg: { x:{min,max,label,ticks}, y:{...}, series:[{points,color,width,dash,fill,dots,step}],
 *        bands:[{y0,y1,color}], hlines:[{y,color,dash,label}], vlines, markers, pad, yMinZero }
 */
export function plot(ctx, W, H, cfg) {
  const pad = Object.assign({ l: 52, r: 16, t: 14, b: 32 }, cfg.pad || {});
  const x0 = pad.l;
  const y0 = pad.t;
  const x1 = W - pad.r;
  const y1 = H - pad.b;

  const xmin = cfg.x.min;
  const xmax = cfg.x.max;
  const ymin = cfg.y.min;
  const ymax = cfg.y.max;

  const sx = (v) => x0 + ((v - xmin) / (xmax - xmin || 1)) * (x1 - x0);
  const sy = (v) => y1 - ((v - ymin) / (ymax - ymin || 1)) * (y1 - y0);

  ctx.save();
  ctx.font = '10px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.textBaseline = "middle";

  // background bands
  (cfg.bands || []).forEach((b) => {
    const top = sy(Math.min(ymax, b.y1));
    const bottom = sy(Math.max(ymin, b.y0));
    if (bottom <= top) return;
    ctx.fillStyle = b.color;
    ctx.fillRect(x0, top, x1 - x0, bottom - top);
  });

  // vertical bands
  (cfg.vbands || []).forEach((b) => {
    const left = sx(Math.max(xmin, b.x0));
    const right = sx(Math.min(xmax, b.x1));
    if (right <= left) return;
    ctx.fillStyle = b.color;
    ctx.fillRect(left, y0, right - left, y1 - y0);
  });

  const yt = cfg.y.ticks || niceTicks(ymin, ymax, 5);
  const xt = cfg.x.ticks || niceTicks(xmin, xmax, 6);
  const ystep = yt.length > 1 ? Math.abs(yt[1] - yt[0]) : 1;
  const xstep = xt.length > 1 ? Math.abs(xt[1] - xt[0]) : 1;

  // grid
  ctx.strokeStyle = "rgba(148,163,184,0.11)";
  ctx.lineWidth = 1;
  yt.forEach((t) => {
    if (t < ymin - 1e-9 || t > ymax + 1e-9) return;
    const py = Math.round(sy(t)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x0, py);
    ctx.lineTo(x1, py);
    ctx.stroke();
  });
  xt.forEach((t) => {
    if (t < xmin - 1e-9 || t > xmax + 1e-9) return;
    const px = Math.round(sx(t)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(px, y0);
    ctx.lineTo(px, y1);
    ctx.stroke();
  });

  // axis lines
  ctx.strokeStyle = "rgba(148,163,184,0.35)";
  ctx.beginPath();
  ctx.moveTo(x0 + 0.5, y0);
  ctx.lineTo(x0 + 0.5, y1 + 0.5);
  ctx.lineTo(x1, y1 + 0.5);
  ctx.stroke();

  // tick labels
  ctx.fillStyle = "#77879f";
  ctx.textAlign = "right";
  yt.forEach((t) => {
    if (t < ymin - 1e-9 || t > ymax + 1e-9) return;
    ctx.fillText(tickLabel(t, ystep), x0 - 7, sy(t));
  });
  ctx.textAlign = "center";
  xt.forEach((t) => {
    if (t < xmin - 1e-9 || t > xmax + 1e-9) return;
    ctx.fillText(tickLabel(t, xstep), sx(t), y1 + 13);
  });

  // axis labels
  if (cfg.x.label) {
    ctx.fillStyle = "#8b9bb3";
    ctx.fillText(cfg.x.label, (x0 + x1) / 2, H - 9);
  }
  if (cfg.y.label) {
    ctx.save();
    ctx.translate(11, (y0 + y1) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.fillStyle = "#8b9bb3";
    ctx.fillText(cfg.y.label, 0, 0);
    ctx.restore();
  }

  // horizontal reference lines
  (cfg.hlines || []).forEach((l) => {
    if (l.y === undefined || l.y < ymin || l.y > ymax) return;
    ctx.save();
    ctx.strokeStyle = l.color || "#fbbf24";
    ctx.lineWidth = l.width || 1;
    ctx.setLineDash(l.dash || [5, 4]);
    ctx.beginPath();
    ctx.moveTo(x0, sy(l.y));
    ctx.lineTo(x1, sy(l.y));
    ctx.stroke();
    ctx.restore();
    if (l.label) {
      ctx.fillStyle = l.color || "#fbbf24";
      ctx.textAlign = "right";
      ctx.font = '9.5px ui-monospace, Menlo, monospace';
      ctx.fillText(l.label, x1 - 3, sy(l.y) - 8);
      ctx.font = '10px ui-monospace, "SF Mono", Menlo, monospace';
    }
  });

  // vertical reference lines
  (cfg.vlines || []).forEach((l) => {
    if (l.x === undefined || l.x < xmin || l.x > xmax) return;
    ctx.save();
    ctx.strokeStyle = l.color || "#fbbf24";
    ctx.lineWidth = l.width || 1;
    ctx.setLineDash(l.dash || [5, 4]);
    ctx.beginPath();
    ctx.moveTo(sx(l.x), y0);
    ctx.lineTo(sx(l.x), y1);
    ctx.stroke();
    ctx.restore();
    if (l.label) {
      ctx.fillStyle = l.color || "#fbbf24";
      ctx.textAlign = "left";
      ctx.font = '9.5px ui-monospace, Menlo, monospace';
      ctx.fillText(l.label, sx(l.x) + 4, y0 + 8);
      ctx.font = '10px ui-monospace, "SF Mono", Menlo, monospace';
    }
  });

  // series
  (cfg.series || []).forEach((s) => {
    if (!s.points || s.points.length === 0) return;
    const pts = s.points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));

    if (s.fill) {
      ctx.save();
      const grad = ctx.createLinearGradient(0, y0, 0, y1);
      grad.addColorStop(0, s.fill);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx(pts[0][0]), sy(clamp(pts[0][1], ymin, ymax)));
      pts.forEach((p) => ctx.lineTo(sx(p[0]), sy(clamp(p[1], ymin, ymax))));
      const last = pts[pts.length - 1];
      ctx.lineTo(sx(last[0]), y1);
      ctx.lineTo(sx(pts[0][0]), y1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = s.color || "#ed456f";
    ctx.lineWidth = s.width || 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (s.dash) ctx.setLineDash(s.dash);
    ctx.beginPath();
    pts.forEach((p, i) => {
      const px = sx(p[0]);
      const py = sy(clamp(p[1], ymin, ymax));
      if (i === 0) ctx.moveTo(px, py);
      else if (s.step) {
        ctx.lineTo(px, sy(clamp(pts[i - 1][1], ymin, ymax)));
        ctx.lineTo(px, py);
      } else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();

    if (s.dots) {
      ctx.fillStyle = s.color || "#ed456f";
      pts.forEach((p) => {
        ctx.beginPath();
        ctx.arc(sx(p[0]), sy(clamp(p[1], ymin, ymax)), s.dotR || 2.4, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  });

  // markers
  (cfg.markers || []).forEach((m) => {
    if (m.x < xmin || m.x > xmax || m.y < ymin || m.y > ymax) return;
    const px = sx(m.x);
    const py = sy(m.y);
    ctx.fillStyle = m.color || "#34d399";
    ctx.strokeStyle = "rgba(6,10,18,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, m.r || 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (m.label) {
      ctx.fillStyle = m.color || "#34d399";
      ctx.textAlign = "left";
      ctx.font = '10px ui-monospace, Menlo, monospace';
      const lx = clamp(px + 9, x0, x1 - 64);
      ctx.fillText(m.label, lx, clamp(py - 8, y0 + 6, y1 - 6));
    }
  });

  ctx.restore();
  return { sx, sy };
}

/** Attach a responsive canvas chart. build(ctx, W, H) draws. Returns redraw(). */
export function chart(canvas, build) {
  if (!canvas) return () => {};
  const draw = () => {
    if (canvas.isConnected === false) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.max(220, canvas.clientWidth || 480);
    const hgt = Math.max(120, canvas.clientHeight || 260);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hgt * dpr);
    const ctx = canvas.getContext ? canvas.getContext("2d") : null;
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    build(ctx, w, hgt);
  };
  draw();
  if (canvas._ro) canvas._ro.disconnect();
  if (typeof ResizeObserver !== "undefined") {
    canvas._ro = new ResizeObserver(() => draw());
    canvas._ro.observe(canvas);
  }
  return draw;
}

/* ------------------------------------------------------------------ */
/* SVG helper                                                          */
/* ------------------------------------------------------------------ */

export function svg(inner, w = 600, hgt = 300, extra = "") {
  return `<div class="svg-wrap"><svg viewBox="0 0 ${w} ${hgt}" width="100%" role="img" ${extra}>${inner}</svg></div>`;
}

export function arrowDefs(id = "arr", color = "#3f5578") {
  return `<defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${color}"/></marker></defs>`;
}

