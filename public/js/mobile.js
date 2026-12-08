// Giao diện mobile kiểu native app: tab bar, chuyển màn hình, bottom sheet kết quả kéo để đóng.
import { $, $$, toast, reduceMotion } from './dom.js';

const mq = window.matchMedia('(max-width: 767px)');
const TITLES = { home: 'PQC Shield', check: 'Quét tên miền', stats: 'Radar .vn', learn: 'Kiến thức' };
const HASH_TO_TAB = { top: 'home', hero: 'home', threat: 'home', check: 'check', stats: 'stats', knowledge: 'learn', glossary: 'learn' };
const scrollMemory = {};
let current = 'home';

const haptic = (ms = 8) => { if (navigator.vibrate) navigator.vibrate(ms); };

export function showTab(tab, { anchor } = {}) {
  if (!mq.matches) return;
  if (tab !== current) scrollMemory[current] = window.scrollY;
  const changed = tab !== current;
  current = tab;
  const views = $$('.view');
  views.forEach((v) => v.classList.toggle('is-current', v.dataset.view === tab));
  $$('.tabbar button').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('#appbarTitle').textContent = TITLES[tab] || 'PQC Shield';

  if (anchor) {
    const el = document.getElementById(anchor);
    window.scrollTo({ top: el ? el.getBoundingClientRect().top + window.scrollY - 64 : 0, behavior: 'instant' });
  } else {
    window.scrollTo({ top: changed ? scrollMemory[tab] || 0 : 0, behavior: changed ? 'instant' : 'smooth' });
  }

  if (changed && window.gsap && !reduceMotion()) {
    const shown = views.filter((v) => v.dataset.view === tab);
    window.gsap.fromTo(shown, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out', clearProps: 'transform' });
  }
  if (tab === 'check' && changed) setTimeout(() => { if (!$('#domainInput').value) $('#domainInput').focus({ preventScroll: true }); }, 350);
}

/* ---------- Bottom sheet kết quả ---------- */
function openSheet() {
  if (!mq.matches) return;
  const sheet = $('#result');
  sheet.hidden = false;
  sheet.scrollTop = 0;
  $('#sheetBackdrop').classList.add('is-on');
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => requestAnimationFrame(() => sheet.classList.add('is-open')));
  $('#resultReopen').hidden = true;
  haptic([10, 40, 10]);
}

export function closeSheet() {
  const sheet = $('#result');
  sheet.classList.remove('is-open');
  sheet.style.transform = '';
  $('#sheetBackdrop').classList.remove('is-on');
  document.body.style.overflow = '';
  $('#resultReopen').hidden = false;
}

function initSheetDrag() {
  const sheet = $('#result');
  const handle = $('#sheetHandle');
  let startY = 0;
  let dy = 0;
  let dragging = false;
  handle.addEventListener('pointerdown', (e) => {
    if (!mq.matches || e.target.closest('.sheet-close')) return;
    dragging = true;
    startY = e.clientY;
    dy = 0;
    sheet.classList.add('is-dragging');
    handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dy = Math.max(0, e.clientY - startY);
    sheet.style.transform = `translateY(${dy}px)`;
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    sheet.classList.remove('is-dragging');
    if (dy > 110) closeSheet();
    else sheet.style.transform = '';
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

export function initMobile() {
  $$('.tabbar button').forEach((b) => b.addEventListener('click', () => {
    haptic();
    showTab(b.dataset.tab);
  }));

  // Liên kết nội trang (#check, #threat…) → chuyển tab tương ứng khi ở mobile.
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || !mq.matches) return;
    const id = a.getAttribute('href').slice(1);
    const tab = HASH_TO_TAB[id];
    if (!tab) return;
    e.preventDefault();
    showTab(tab, { anchor: tab === 'home' && id === 'threat' ? 'threat' : null });
  });

  $('#appbarBrowser').addEventListener('click', () => toast($('#appbarBrowser').dataset.msg || 'Đang đo trình duyệt…'));
  $('#sheetClose').addEventListener('click', closeSheet);
  $('#sheetBackdrop').addEventListener('click', closeSheet);
  $('#resultReopen').addEventListener('click', openSheet);
  window.addEventListener('pqc:result', openSheet);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#result').classList.contains('is-open')) closeSheet(); });
  initSheetDrag();

  const apply = () => {
    if (mq.matches) {
      showTab(current);
    } else {
      $$('.view').forEach((v) => v.classList.remove('is-current'));
      closeSheet();
      $('#resultReopen').hidden = true;
      if (!$('#result').hidden) $('#result').style.transform = '';
    }
  };
  mq.addEventListener('change', apply);
  apply();
}
