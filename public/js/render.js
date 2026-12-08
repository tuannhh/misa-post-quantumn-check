// Vẽ kết quả kiểm tra và thống kê. Chỉ dùng h()/textContent — không chèn HTML thô.
import { $, h, icon, gradeClass, fmtDateTime, reduceMotion } from './dom.js';
import { countUp } from './fx.js';

const PQ = 'X25519MLKEM768';

export const PROBE_TEXT = {
  pq_only: ['Chỉ chào nhóm hậu lượng tử', 'Máy chủ có chấp nhận X25519MLKEM768 không?'],
  browser_like: ['Giống trình duyệt hiện đại', 'Ưu tiên PQ, kèm X25519 dự phòng'],
  classical_first: ['Cổ điển đứng trước', 'Máy chủ có chủ động xin chuyển sang PQ không?'],
  classical_only: ['Client cũ, chỉ cổ điển', 'Còn kết nối được bằng TLS 1.3 không?'],
  tls12: ['TLS 1.2', 'Còn mở phiên bản cũ (ECDHE) không?'],
  aes256_gcm: ['AES-256-GCM', 'TLS 1.3 có nhận TLS_AES_256_GCM_SHA384?'],
  aes128_gcm: ['AES-128-GCM', 'TLS 1.3 có nhận TLS_AES_128_GCM_SHA256?'],
  chacha20: ['ChaCha20-Poly1305', 'TLS 1.3 có nhận TLS_CHACHA20_POLY1305_SHA256?'],
};

const STATUS = {
  quantum_safe: { tone: 'good', badge: 'QUANTUM-SAFE', title: 'Đã dùng trao đổi khoá hậu lượng tử', text: (d) => `${d} chấp nhận và ưu tiên X25519MLKEM768. Phiên nào thương lượng được nhóm này thì phần trao đổi khoá chống được kiểu tấn công “thu thập trước, giải mã sau”.` },
  partial: { tone: 'warn', badge: 'PARTIAL', title: 'Có hỗ trợ PQ nhưng chưa ưu tiên', text: (d) => `${d} chấp nhận X25519MLKEM768 khi client chỉ chào nhóm này, nhưng khi có lựa chọn thì vẫn chọn thuật toán cổ điển. Trình duyệt thật sẽ không được bảo vệ.` },
  classical: { tone: 'bad', badge: 'CLASSICAL ONLY', title: 'Chưa có trao đổi khoá hậu lượng tử', text: (d) => `${d} chỉ dùng trao đổi khoá cổ điển. Lưu lượng hôm nay có thể bị ghi lại và giải mã khi máy tính lượng tử đủ mạnh.` },
  legacy: { tone: 'bad', badge: 'LEGACY TLS', title: 'Máy chủ chưa có TLS 1.3', text: (d) => `${d} chỉ bắt tay được bằng TLS 1.2 trở xuống — chưa thể có trao đổi khoá hậu lượng tử. Bước đầu tiên: bật TLS 1.3.` },
  unreachable: { tone: 'bad', badge: 'UNREACHABLE', title: 'Không bắt tay TLS được', text: (d) => `Không có phép thử nào kết nối thành công tới ${d}. Kiểm tra cổng, tường lửa, hoặc máy chủ có thể đang chặn công cụ.` },
};

export const STATUS_META = {
  quantum_safe: { label: 'Quantum-safe', color: '#34f5b0' },
  partial: { label: 'Hỗ trợ một phần', color: '#22d3ee' },
  classical: { label: 'Chỉ cổ điển', color: '#fbbf24' },
  legacy: { label: 'Chưa có TLS 1.3', color: '#ff3355' },
  unreachable: { label: 'Không kết nối', color: '#5d6f88' },
};

export function renderResult(r) {
  const s = STATUS[r.status] || STATUS.unreachable;
  const verdict = $('#verdict');
  verdict.dataset.tone = s.tone;
  verdict.style.setProperty('--verdict-glow', s.tone === 'good' ? 'rgba(52,245,176,.2)' : s.tone === 'warn' ? 'rgba(251,191,36,.16)' : 'rgba(255,51,85,.18)');

  $('#verdictStatus').replaceChildren(icon(s.tone === 'good' ? 'shield' : 'alert'), s.badge);
  $('#verdictStatus svg').classList.add('vs-icon');
  $('#verdictTitle').textContent = s.title;
  $('#verdictText').textContent = s.text(r.domain);
  $('#verdictMeta').replaceChildren(
    h('b', {}, `${r.domain}:${r.port}`), ' · IP đã dò ', h('b', {}, r.ip), r.ip_family ? ` (IPv${r.ip_family})` : '',
    ' · ', fmtDateTime(r.checked_at), r.cached ? ' · (kết quả lưu tạm)' : '',
  );

  // Đồng hồ điểm
  const C = 527.79;
  const gv = $('#gaugeValue');
  const target = C * (1 - r.score / 100);
  $('#gaugeGrade').textContent = r.grade;
  if (window.gsap && !reduceMotion()) {
    window.gsap.fromTo(gv, { strokeDashoffset: C }, { strokeDashoffset: target, duration: 1.6, ease: 'power3.out' });
    window.gsap.fromTo('#gaugeGrade', { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.8, delay: 0.5, ease: 'back.out(2)' });
  } else gv.style.strokeDashoffset = String(target);
  countUp($('#gaugeScore'), r.score, { duration: 1.6 });

  renderHybrid(r);
  renderChecks(r);
  renderProbes(r.probes);
  renderAddresses(r);
  renderCert(r.certificate);
  $('#recs').replaceChildren(...r.recommendations.map((x) => h('li', { class: x.level }, x.text)));
}

function renderHybrid(r) {
  const on = r.pqc.preferred || r.pqc.supported;
  const flow = $('.hybrid__flow');
  flow.classList.toggle('is-on', r.pqc.preferred);
  const classic = $('#legClassic');
  const pq = $('#legPq');
  const reachable = r.status !== 'unreachable';
  classic.classList.toggle('is-on', reachable && r.pqc.preferred);
  classic.classList.toggle('is-warn', reachable && !r.pqc.preferred);
  pq.classList.toggle('is-on', r.pqc.preferred);
  pq.classList.toggle('is-off', !r.pqc.preferred);
  $('em', classic).textContent = reachable ? (r.pqc.preferred ? 'Dùng trong nhóm lai' : 'Đang gánh một mình') : 'Không kết nối';
  $('em', pq).textContent = r.pqc.preferred ? 'Dùng trong nhóm lai' : on ? 'Có nhưng không được chọn' : 'Không có';
  $('#legKey').classList.toggle('is-on', r.pqc.preferred);
  $('#legKeyText').textContent = r.pqc.preferred ? 'Ghép từ cả hai nhánh — phải phá được cả hai' : 'Chỉ từ nhánh cổ điển — Shor phá được';
}

function renderChecks(r) {
  const items = [
    [r.pqc.supported, 'Hỗ trợ X25519MLKEM768', 'Máy chủ bắt tay thành công bằng nhóm lai.', 'Máy chủ từ chối khi client chỉ chào nhóm lai.'],
    [r.pqc.preferred, 'Ưu tiên PQ', 'Chọn PQ khi trình duyệt chào PQ trước.', 'Vẫn chọn cổ điển dù trình duyệt chào PQ trước.'],
    [r.pqc.enforced, 'Chủ động chuyển sang PQ', 'Gửi HelloRetryRequest để xin khoá PQ dù client đưa X25519 trước.', 'Không chủ động xin chuyển sang PQ.'],
    [r.pqc.classical_fallback, 'Client cũ vẫn vào được', 'Thiết bị chưa biết PQ vẫn dùng TLS 1.3.', 'Client chỉ cổ điển không bắt tay TLS 1.3 được.'],
  ];
  $('#checks').replaceChildren(...items.map(([yes, title, okText, noText]) =>
    h('div', { class: `check-card ${yes ? 'is-yes' : 'is-no'}` },
      h('div', { class: 'check-card__state' }, icon(yes ? 'check' : 'x'), yes ? 'CÓ' : 'KHÔNG'),
      h('h4', {}, title),
      h('p', {}, yes ? okText : noText)),
  ));
}

function renderProbes(probes) {
  $('#probes').replaceChildren(...probes.map((p) => {
    const [name, desc] = PROBE_TEXT[p.name] || [p.name, ''];
    return h('div', { class: `probe ${p.ok ? 'is-ok' : 'is-fail'}` },
      h('div', { class: 'probe__icon' }, icon(p.ok ? 'check' : 'x')),
      h('div', {},
        h('div', { class: 'probe__name' }, name),
        h('div', { class: 'probe__desc' }, desc),
        h('div', { class: 'probe__offer' }, ...p.offered_groups.map((g) => h('span', { class: g === PQ ? 'pq' : '' }, g)))),
      h('div', { class: 'probe__res' },
        p.ok
          ? [h('b', { class: p.kx_group === PQ ? 'pq' : '' }, p.kx_group || '—'), `${p.tls_version || ''} · ${p.cipher_suite || ''}`, h('br'), `${p.alpn ? 'ALPN ' + p.alpn + ' · ' : ''}${p.handshake_ms} ms`]
          : [h('b', {}, 'Thất bại'), h('span', { class: 'err' }, p.error || '')]),
    );
  }));
}

const IPV6_NOTE = {
  used: () => 'Đã đo qua IPv6 — đường kết nối được ưu tiên.',
  none: () => 'Tên miền chưa có địa chỉ IPv6 (bản ghi AAAA) nên đo qua IPv4.',
  no_route: () => 'Máy đo chưa có kết nối IPv6 nên đã đo qua IPv4. Tên miền vẫn có địa chỉ IPv6 ở trên.',
  unreachable: (r) => `Không kết nối được tới IPv6 ${r.ipv6[0]} (${r.ipv6_error || 'không phản hồi'}) nên đã đo qua IPv4. Nên kiểm tra cấu hình IPv6 của máy chủ.`,
};

/** Danh sách IPv6 (ưu tiên) và IPv4, đánh dấu địa chỉ đang dùng để đo. */
function renderAddresses(r) {
  // Kết quả cũ (trước khi có ipv4/ipv6) chỉ có all_ips.
  const all = r.all_ips || [r.ip];
  const ipv6 = r.ipv6 || all.filter((a) => a.includes(':'));
  const ipv4 = r.ipv4 || all.filter((a) => !a.includes(':'));
  const group = (family, list) => h('div', { class: 'addr__group' },
    h('div', { class: 'addr__head' },
      h('b', { class: 'mono' }, `IPv${family}`),
      family === 6 ? h('span', { class: 'tag tag--cyan' }, 'Ưu tiên') : null,
      h('span', { class: 'addr__count mono' }, `${list.length} địa chỉ`)),
    list.length
      ? h('ul', { class: 'addr__list' }, ...list.map((ip) => h('li', { class: ip === r.ip ? 'is-used' : '' },
        h('span', { class: 'mono' }, ip),
        ip === r.ip ? h('span', { class: 'tag tag--green' }, 'Đang đo') : null)))
      : h('p', { class: 'addr__empty' }, family === 6 ? 'Không có bản ghi AAAA' : 'Không có bản ghi A'));
  $('#addr').replaceChildren(group(6, ipv6), group(4, ipv4));
  const note = IPV6_NOTE[r.ipv6_status];
  $('#addrNote').textContent = note ? note(r) : '';
  $('#addrNote').classList.toggle('is-warn', r.ipv6_status === 'unreachable');
}

function renderCert(c) {
  const dl = $('#cert');
  if (!c) {
    dl.replaceChildren(h('dd', { class: 'empty' }, 'Không lấy được chứng chỉ.'));
    return;
  }
  const days = c.days_remaining;
  const rows = [
    ['Cấp cho', c.subject],
    ['Cấp bởi', c.issuer],
    ['Hiệu lực', [`${fmtDateTime(c.not_before)} → ${fmtDateTime(c.not_after)}`, h('span', { class: `tag ${days < 0 ? 'tag--red' : days < 30 ? 'tag--amber' : 'tag--green'}` }, days < 0 ? 'Đã hết hạn' : `Còn ${days} ngày`)]],
    ['Tên miền (SAN)', c.san.slice(0, 8).join(', ') + (c.san.length > 8 ? ` … (+${c.san.length - 8})` : '')],
    ['Khoá công khai', `${c.public_key_algorithm || '?'} ${c.public_key_bits ? c.public_key_bits + ' bit' : ''}${c.public_key_curve ? ' · ' + c.public_key_curve : ''}`],
    ['Chữ ký', [c.signature_algorithm || '?', h('span', { class: `tag ${c.pq_signature ? 'tag--green' : 'tag--amber'}` }, c.pq_signature ? 'Hậu lượng tử' : 'Cổ điển')]],
    ['Chuỗi gửi kèm', `${c.chain_length} chứng chỉ`],
  ];
  dl.replaceChildren(...rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, ...[].concat(v))]));
}

/* ---------- Thống kê ---------- */
export function renderStats(s, onPick) {
  countUp($('#pqRate'), s.pq_rate, { decimals: s.pq_rate % 1 ? 1 : 0, suffix: '%' });
  // Donut
  const C = 2 * Math.PI * 88;
  let offset = 0;
  const g = $('#donutSegs');
  g.replaceChildren();
  const total = Object.values(s.by_status).reduce((a, b) => a + b, 0) || 1;
  for (const [key, meta] of Object.entries(STATUS_META)) {
    const n = s.by_status[key] || 0;
    if (!n) continue;
    const len = (n / total) * C;
    const seg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    seg.setAttribute('class', 'donut__seg');
    seg.setAttribute('cx', '110'); seg.setAttribute('cy', '110'); seg.setAttribute('r', '88');
    seg.setAttribute('stroke', meta.color);
    seg.setAttribute('stroke-dasharray', `${Math.max(0, len - 3)} ${C}`);
    seg.setAttribute('stroke-dashoffset', String(-offset));
    g.append(seg);
    if (window.gsap && !reduceMotion()) {
      window.gsap.fromTo(seg, { attr: { 'stroke-dasharray': `0 ${C}` } }, { attr: { 'stroke-dasharray': `${Math.max(0, len - 3)} ${C}` }, duration: 1.2, ease: 'power2.out', delay: offset / C, scrollTrigger: { trigger: '#stats', start: 'top 70%', once: true } });
    }
    offset += len;
  }
  $('#legend').replaceChildren(...Object.entries(STATUS_META).map(([key, meta]) => {
    const i = h('i');
    i.style.background = meta.color;
    return h('li', {}, i, meta.label, h('b', {}, String(s.by_status[key] || 0)));
  }));
  $('#statsUpdated').textContent = s.updated_at ? `${s.total} tên miền · cập nhật ${fmtDateTime(s.updated_at)}` : 'Chưa có dữ liệu';

  // Bảng xếp hạng
  const board = $('#board');
  const drawBoard = (filter) => {
    const list = s.watchlist.filter((w) => filter === 'all' || (filter === 'pq' ? w.status === 'quantum_safe' || w.status === 'partial' : w.status !== 'quantum_safe' && w.status !== 'partial'));
    board.replaceChildren(...(list.length ? list.map((w) => h('li', { tabindex: '0', title: `Quét lại ${w.domain}`, onclick: () => onPick(w.domain), onkeydown: (e) => { if (e.key === 'Enter') onPick(w.domain); } },
      h('span', { class: 'board__name' }, w.domain),
      h('span', { class: 'board__score' }, `${w.score}đ`),
      h('span', { class: `grade-badge ${gradeClass(w.grade)}` }, w.grade))) : [h('li', { class: 'empty' }, 'Chưa có dữ liệu')]));
  };
  drawBoard('all');
  document.querySelectorAll('.stats__board [data-filter]').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('.stats__board [data-filter]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      drawBoard(b.dataset.filter);
    };
  });

  // Theo phần mở rộng
  $('#suffixBars').replaceChildren(...s.suffixes.map((x) => {
    const fill = h('div', { class: 'bars__fill' });
    fill.dataset.w = String(x.pq_rate);
    return h('li', { title: `${x.pq}/${x.total} tên miền` }, `.${x.name}`, h('div', { class: 'bars__track' }, fill), h('b', {}, `${x.pq_rate}%`));
  }));
  const fills = document.querySelectorAll('.bars__fill');
  if (window.gsap && !reduceMotion()) {
    window.gsap.to(fills, { width: (i, el) => `${el.dataset.w}%`, duration: 1.2, ease: 'power3.out', stagger: 0.06, scrollTrigger: { trigger: '#suffixBars', start: 'top 85%' } });
  } else fills.forEach((f) => { f.style.width = `${f.dataset.w}%`; });
}
