// Khởi động trang: splash, hero, cuộn, quét tên miền, thống kê, kiến thức, kiểm tra trình duyệt.
import { $, $$, toast, reduceMotion, isMobile } from './dom.js';
import { checkDomain, getStats, checkBrowser } from './api.js';
import { startLattice, runConsole, daysTo2030, buildTicker, countUp } from './fx.js';
import { renderResult, renderStats, PROBE_TEXT } from './render.js';
import { initMobile, showTab, closeSheet } from './mobile.js';

const gsap = window.gsap;
if (gsap) gsap.registerPlugin(window.ScrollTrigger, window.ScrambleTextPlugin);

let lastResult = null;

/* ================= Splash + intro ================= */
function intro() {
  const splash = $('#splash');
  const done = () => {
    document.body.classList.add('is-ready');
    if (!gsap || reduceMotion()) {
      splash.remove();
      return;
    }
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.to(splash, { opacity: 0, duration: 0.6, ease: 'power2.inOut', onComplete: () => splash.remove() })
      .from('.hero__img--desk, .hero__img--mob', { scale: 1.18, opacity: 0, duration: 2.2, ease: 'power3.out' }, 0.1)
      .from('.nav, .appbar', { y: -30, opacity: 0, duration: 1 }, 0.3)
      .from('.eyebrow', { y: 20, opacity: 0, duration: 0.9 }, 0.4)
      .from('.hero__title .line__in', { yPercent: 110, duration: 1.2, stagger: 0.1 }, 0.45)
      .to('#heroScramble', { duration: 1.6, scrambleText: { text: 'giải mã ngày mai?', chars: '01<>/#$%&ΣΨΩ', speed: 0.5, revealDelay: 0.3 } }, 0.8)
      .from('.hero__lead', { y: 24, opacity: 0, duration: 1 }, 0.9)
      .from('.hero__cta .btn', { y: 20, opacity: 0, duration: 0.8, stagger: 0.08 }, 1.05)
      .from('.hero__facts li', { y: 24, opacity: 0, duration: 0.8, stagger: 0.08 }, 1.15)
      .from('.hero__console', { x: 60, opacity: 0, duration: 1.3, ease: 'power4.out' }, 0.9)
      .from('.ticker', { y: 40, opacity: 0, duration: 1 }, 1.2);
    $$('.hero__facts .count').forEach((el) => setTimeout(() => countUp(el, Number(el.dataset.to), { duration: 1.8 }), 1300));
  };
  const minDelay = new Promise((r) => setTimeout(r, reduceMotion() ? 0 : 900));
  Promise.all([minDelay, document.fonts ? document.fonts.ready : null]).then(done);
}

/* ================= Cuộn & hiệu ứng xuất hiện ================= */
function scrollFx() {
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 20);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Đánh dấu mục đang xem trên thanh điều hướng
  const links = $$('.nav__links a');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) links.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${e.target.id}`));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  ['threat', 'check', 'stats', 'knowledge', 'glossary'].forEach((id) => io.observe(document.getElementById(id)));

  if (!gsap || reduceMotion() || isMobile()) return;
  // Dùng fromTo với giá trị cuối cố định: from() + ScrollTrigger.refresh có thể ghi nhận nhầm
  // trạng thái ẩn làm trạng thái cuối (xem memory-bank/09-technical-traps.md).
  const appear = (targets, from, trigger, extra = {}) => gsap.fromTo(targets, { opacity: 0, ...from }, {
    opacity: 1, x: 0, y: 0, scale: 1, duration: 0.9, ease: 'power3.out', ...extra,
    scrollTrigger: { trigger, start: 'top 82%', once: true },
  });
  gsap.utils.toArray('.reveal').forEach((el) => appear(el, { y: 40 }, el));
  gsap.utils.toArray('.section-head').forEach((el) => appear(el.children, { y: 30 }, el, { stagger: 0.1 }));
  appear('.scanner', { y: 60, scale: 0.97 }, '.scanner', { duration: 1.1 });
  appear('.stats__grid > *', { y: 50 }, '.stats__grid', { stagger: 0.12, duration: 1 });
  appear('.know__tabs button', { x: -30 }, '.know', { stagger: 0.05, duration: 0.7 });
  appear('.term', { y: 30 }, '#gloss', { stagger: 0.05, duration: 0.7 });
  gsap.to('.threat__visual img', { yPercent: -8, scale: 1.12, ease: 'none', scrollTrigger: { trigger: '.threat', start: 'top bottom', end: 'bottom top', scrub: true } });
  gsap.to('.hero__inner', { yPercent: 14, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
}

/* ================= Quét tên miền ================= */
const PROBE_ORDER = Object.keys(PROBE_TEXT);

function initScanner() {
  const form = $('#checkForm');
  const input = $('#domainInput');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    runCheck(input.value, form.port.value);
  });
  $$('[data-try]').forEach((b) => b.addEventListener('click', () => {
    input.value = b.dataset.try;
    runCheck(b.dataset.try, form.port.value);
  }));

  $$('.verdict__actions [data-action]').forEach((b) => b.addEventListener('click', () => onAction(b.dataset.action)));

  const params = new URLSearchParams(location.search);
  if (params.get('domain')) {
    input.value = params.get('domain');
    const port = params.get('port') === '8443' ? '8443' : '443';
    form.querySelector(`input[name="port"][value="${port}"]`).checked = true;
    setTimeout(() => { if (isMobile()) showTab('check'); else $('#check').scrollIntoView(); runCheck(input.value, port); }, 1400);
  }
}

let scanning = false;
export async function runCheck(domain, port, refresh = false) {
  const err = $('#formError');
  err.hidden = true;
  if (!domain || !domain.trim()) {
    err.textContent = 'Hãy nhập tên miền. Ví dụ hợp lệ: misa.vn';
    err.hidden = false;
    $('#domainInput').focus();
    return;
  }
  if (scanning) return;
  scanning = true;
  const btn = $('#checkBtn');
  btn.disabled = true;
  $('.btn__label', btn).textContent = 'Đang quét…';
  if (isMobile()) {
    closeSheet();
    $('#resultReopen').hidden = true;
    showTab('check');
  }
  $('#result').hidden = true;

  const target = domain.trim().replace(/^https?:\/\//i, '').split('/')[0];
  $('#scanTarget').textContent = `${target}:${port}`;
  const steps = $('#scanSteps');
  steps.replaceChildren(...PROBE_ORDER.map((k) => {
    const li = document.createElement('li');
    li.textContent = PROBE_TEXT[k][0];
    return li;
  }));
  const scanBox = $('#scanning');
  scanBox.hidden = false;
  if (gsap && !reduceMotion()) gsap.from(scanBox, { height: 0, opacity: 0, duration: 0.5, ease: 'power3.out', clearProps: 'height' });

  // Hiệu ứng tiến trình trong lúc chờ server (server chạy song song 8 phép thử).
  const lis = $$('li', steps);
  let i = 0;
  lis[0].classList.add('is-active');
  const ticker = setInterval(() => {
    if (i < lis.length - 1) {
      lis[i].classList.replace('is-active', 'is-done');
      i += 1;
      lis[i].classList.add('is-active');
    }
  }, 380);

  try {
    const result = await checkDomain(domain, port, refresh);
    clearInterval(ticker);
    lis.forEach((li) => { li.classList.remove('is-active'); li.classList.add('is-done'); });
    await new Promise((r) => setTimeout(r, 350));
    lastResult = result;
    showResult(result);
    const url = new URL(location.href);
    url.searchParams.set('domain', result.domain);
    url.searchParams.set('port', String(result.port));
    history.replaceState(null, '', url);
  } catch (e) {
    clearInterval(ticker);
    err.textContent = e.message;
    err.hidden = false;
  } finally {
    scanBox.hidden = true;
    scanning = false;
    btn.disabled = false;
    $('.btn__label', btn).textContent = 'Quét ngay';
  }
}

function showResult(result) {
  const box = $('#result');
  box.hidden = false;
  renderResult(result);
  if (isMobile()) {
    window.dispatchEvent(new CustomEvent('pqc:result', { detail: result }));
  } else {
    box.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
  }
  if (gsap && !reduceMotion()) {
    gsap.fromTo('#result > *', { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, stagger: 0.1, ease: 'power3.out' });
    gsap.fromTo('.check-card', { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.07, delay: 0.3, ease: 'back.out(1.6)' });
    gsap.fromTo('.probe', { x: -20, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, stagger: 0.05, delay: 0.5, ease: 'power2.out' });
  }
}

async function onAction(action) {
  if (!lastResult) return;
  const json = JSON.stringify(lastResult, null, 2);
  try {
    if (action === 'copy-link') {
      await navigator.clipboard.writeText(location.href);
      toast('Đã sao chép liên kết kết quả');
    } else if (action === 'copy-json') {
      await navigator.clipboard.writeText(json);
      toast('Đã sao chép JSON');
    } else if (action === 'download-json') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = `pqc-${lastResult.domain}-${lastResult.port}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } else if (action === 'print') {
      window.print();
    } else if (action === 'recheck') {
      runCheck(lastResult.domain, lastResult.port, true);
    }
  } catch {
    toast('Trình duyệt không cho phép thao tác này');
  }
}

/* ================= Thống kê ================= */
async function initStats() {
  try {
    const s = await getStats();
    renderStats(s, (domain) => {
      $('#domainInput').value = domain;
      if (isMobile()) showTab('check');
      else $('#check').scrollIntoView({ behavior: 'smooth' });
      runCheck(domain, 443);
    });
    buildTicker($('#tickerRow'), s.watchlist);
  } catch (e) {
    $('#board').replaceChildren(Object.assign(document.createElement('li'), { className: 'empty', textContent: e.message }));
  }
}

/* ================= Kiến thức (tabs) ================= */
function initKnowledge() {
  const tabs = $$('.know__tabs [role="tab"]');
  const select = (tab) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    if (gsap && !reduceMotion()) gsap.fromTo(panel.children, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.06, ease: 'power2.out' });
  };
  tabs.forEach((t, idx) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', (e) => {
      const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      const next = tabs[(idx + dir + tabs.length) % tabs.length];
      next.focus();
      select(next);
    });
  });
  // Gắn nhãn cột cho từng ô để bảng hiện thành thẻ xếp dọc trên mobile (xem mobile.css).
  $$('.know__panels table').forEach((table) => {
    const labels = $$('thead th', table).map((th) => th.textContent.trim());
    $$('tbody tr', table).forEach((tr) => {
      [...tr.cells].forEach((td, i) => { if (labels[i]) td.dataset.label = labels[i]; });
    });
  });
  $$('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(b.dataset.copy);
      toast('Đã sao chép cấu hình');
    } catch {
      toast('Không sao chép được');
    }
  }));
}

/* ================= Kiểm tra trình duyệt ================= */
async function initBrowserCheck() {
  const pill = $('#browserPill');
  const text = $('.browser-pill__text', pill);
  const appBtn = $('#appbarBrowser');
  const set = (state, msg) => {
    pill.dataset.state = state;
    appBtn.dataset.state = state;
    text.textContent = msg;
    pill.title = msg;
    appBtn.setAttribute('aria-label', msg);
    appBtn.dataset.msg = msg;
  };
  try {
    const { kex, pq } = await checkBrowser();
    if (pq) set('pq', `Trình duyệt của bạn: ${kex} ✓`);
    else set('classic', `Trình duyệt dùng ${kex || 'nhóm cổ điển'} — chưa PQ`);
  } catch {
    set('unknown', 'Không đo được trình duyệt');
  }
}

/* ================= Khởi động ================= */
function boot() {
  $('#year').textContent = String(new Date().getFullYear());
  $('#heroCountdown').dataset.to = String(daysTo2030());
  startLattice($('#latticeBg'));
  runConsole($('#heroConsole'));
  intro();
  scrollFx();
  initScanner();
  initKnowledge();
  initStats();
  initBrowserCheck();
  initMobile();
}

boot();
