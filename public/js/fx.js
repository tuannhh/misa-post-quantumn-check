// Hiệu ứng: nền mạng tinh thể (canvas), nhật ký bắt tay mô phỏng, đếm ngược 2030, ticker.
import { $, h, reduceMotion, gradeClass } from './dom.js';

/* ---------- Nền mạng tinh thể (lattice) ---------- */
export function startLattice(canvas) {
  const ctx = canvas.getContext('2d');
  let w, hgt, dpr, nodes = [], raf, mouse = { x: -999, y: -999 };
  const COLORS = ['34,211,238', '52,245,176'];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    hgt = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = hgt * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(90, (w * hgt) / 22000));
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * hgt,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      c: COLORS[Math.random() < 0.7 ? 0 : 1],
      r: Math.random() * 1.6 + 0.6,
    }));
  }

  function frame() {
    ctx.clearRect(0, 0, w, hgt);
    const LINK = 140;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      a.x += a.vx; a.y += a.vy;
      if (a.x < -20) a.x = w + 20; if (a.x > w + 20) a.x = -20;
      if (a.y < -20) a.y = hgt + 20; if (a.y > hgt + 20) a.y = -20;
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < LINK * LINK) {
          const alpha = (1 - Math.sqrt(d2) / LINK) * 0.22;
          ctx.strokeStyle = `rgba(${a.c},${alpha})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      const md = Math.hypot(a.x - mouse.x, a.y - mouse.y);
      const glow = md < 160 ? 1 - md / 160 : 0;
      ctx.fillStyle = `rgba(${a.c},${0.45 + glow * 0.55})`;
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r + glow * 2, 0, Math.PI * 2); ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', () => { cancelAnimationFrame(raf); resize(); if (!reduceMotion()) frame(); });
  window.addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !reduceMotion()) frame();
  });
  if (reduceMotion()) frame(), cancelAnimationFrame(raf);
  else frame();
}

/* ---------- Nhật ký bắt tay mô phỏng trong hero ---------- */
const SCENARIOS = [
  [
    ['dim', '$ pqc-shield scan secure-bank.example:443'],
    ['', '→ ClientHello  groups=[X25519MLKEM768, X25519]'],
    ['cy', '  key_share    1216 B  (X25519 32 B + ML-KEM 1184 B)'],
    ['', '← ServerHello  group=X25519MLKEM768'],
    ['', '  HKDF         secret = ss_ecdh ‖ ss_mlkem'],
    ['', '  cipher       TLS_AES_256_GCM_SHA384 · ALPN h2'],
    ['ok', '✔ HYBRID KEX — harvest-now-decrypt-later: BLOCKED'],
  ],
  [
    ['dim', '$ pqc-shield scan legacy-portal.example:443'],
    ['', '→ ClientHello  groups=[X25519MLKEM768, X25519]'],
    ['cy', '  key_share    1216 B  (X25519 32 B + ML-KEM 1184 B)'],
    ['warn', '← ServerHello  group=X25519  (fallback)'],
    ['', '  HKDF         secret = ss_ecdh'],
    ['', '  cipher       TLS_AES_128_GCM_SHA256'],
    ['bad', '✘ CLASSICAL ONLY — traffic can be recorded today'],
  ],
];

export function runConsole(el) {
  if (!el) return;
  let s = 0;
  const caret = h('span', { class: 'caret' });

  async function play() {
    el.textContent = '';
    for (const [cls, text] of SCENARIOS[s % SCENARIOS.length]) {
      const line = h('span', { class: cls });
      el.append(line, caret);
      if (reduceMotion()) {
        line.textContent = text;
      } else {
        for (let i = 1; i <= text.length; i++) {
          line.textContent = text.slice(0, i);
          await sleep(text.startsWith('$') ? 34 : 12);
        }
      }
      el.insertBefore(document.createTextNode('\n'), caret);
      await sleep(260);
    }
    s += 1;
    await sleep(3200);
    play();
  }
  play();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Số ngày còn lại tới 01/01/2030 (mốc NIST bắt đầu loại dần RSA/ECDH). */
export function daysTo2030() {
  return Math.max(0, Math.ceil((Date.UTC(2030, 0, 1) - Date.now()) / 86400000));
}

/* ---------- Ticker watchlist ---------- */
export function buildTicker(row, watchlist) {
  if (!row || !watchlist || !watchlist.length) return;
  const items = watchlist.slice(0, 30).map((w) =>
    h('span', { class: 'ticker__item' },
      h('span', { class: `grade-badge ${gradeClass(w.grade)}` }, w.grade),
      h('b', {}, w.domain),
      w.kx_group || '—'),
  );
  row.replaceChildren(...items, ...items.map((n) => n.cloneNode(true)));
  if (window.gsap && !reduceMotion()) {
    const half = row.scrollWidth / 2;
    window.gsap.fromTo(row, { x: 0 }, { x: -half, duration: half / 45, ease: 'none', repeat: -1 });
  }
}

/** Đếm số tăng dần cho phần tử. */
export function countUp(el, to, { duration = 1.4, decimals = 0, suffix = '' } = {}) {
  if (!el) return;
  if (!window.gsap || reduceMotion()) {
    el.textContent = to.toFixed(decimals) + suffix;
    return;
  }
  const o = { v: 0 };
  window.gsap.to(o, {
    v: to,
    duration,
    ease: 'power2.out',
    onUpdate: () => { el.textContent = o.v.toLocaleString('vi-VN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix; },
  });
}

export { $ };
