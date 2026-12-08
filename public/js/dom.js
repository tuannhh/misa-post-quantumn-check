// Tiện ích DOM dùng chung. Mọi dữ liệu từ API đi qua textContent — không chèn HTML thô.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/**
 * Tạo phần tử: h('div', { class: 'x', dataset: { a: 1 } }, 'text', child)
 * Chuỗi con luôn được chèn dạng text (an toàn XSS).
 */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** SVG icon nhỏ từ danh sách path cố định (không nhận dữ liệu ngoài). */
const ICONS = {
  check: ['M5 12l5 5L20 7'],
  x: ['M6 6l12 12', 'M18 6 6 18'],
  shield: ['M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z'],
  alert: ['M12 3 2 21h20L12 3Z', 'M12 10v5', 'M12 18h.01'],
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name] || []) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

let toastTimer;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 2200);
}

export const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isMobile = () => window.matchMedia('(max-width: 767px)').matches;

export function gradeClass(grade) {
  if (!grade || grade === '–') return 'g-x';
  const g = grade[0].toLowerCase();
  return `g-${g === 'a' || g === 'b' || g === 'c' || g === 'd' ? g : 'f'}`;
}

export function fmtDateTime(iso) {
  try {
    return new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return iso;
  }
}
