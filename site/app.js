/* Kadro Takip — app.js (bağımlılıksız ES modülü)
 * Güvenlik notu: Veriden gelen her metin textContent ile yazılır; bağlantılar yalnızca http(s) ise kullanılır. */

const DATA_URL = 'data/listings.json';
const STORE_KEY = 'kadro-takip:v1';
const STALE_HOURS = 36;
const PAGE_SIZE = 40;
const TABS = ['bugun', 'ilanlar', 'basvurularim', 'belgeler', 'ayarlar'];
const TAB_TITLES = { bugun: 'Bugün', ilanlar: 'İlanlar', basvurularim: 'Başvurularım', belgeler: 'Belgeler', ayarlar: 'Ayarlar' };

const STATUSES = [
  ['yeni', 'Yeni'], ['inceliyorum', 'İnceliyorum'], ['basvurdum', 'Başvurdum'],
  ['sonuc_bekliyorum', 'Sonuç bekliyorum'], ['sonuclandi', 'Sonuçlandı'], ['ilgilenmiyorum', 'İlgilenmiyorum'],
];
const STATUS_LABEL = Object.fromEntries(STATUSES);
const APPLIED = new Set(['basvurdum', 'sonuc_bekliyorum', 'sonuclandi']);
const LEVELS = {
  uygun: { label: 'Uygun', icon: 'checkCircle', cls: 'badge--ok' },
  incele: { label: 'İncele', icon: 'eye', cls: 'badge--warn' },
  uygun_degil: { label: 'Uygun değil', icon: 'minusCircle', cls: '' },
};
const SCOPES = { antalya: 'Antalya', ulusal: 'Türkiye geneli', diger: 'Diğer iller' };
const CHECKS = [
  ['okudum', 'İlanı okudum'], ['sartlar', 'Şartları sağlıyorum'], ['belgeler', 'Belgeleri hazırladım'],
  ['gonderdim', 'Başvuruyu gönderdim'], ['kaydettim', 'Başvuru belgesini kaydettim'],
];
const SORTS = [['uygunluk', 'Uygunluğa göre'], ['sonbasvuru', 'Son başvuruya göre'], ['yeni', 'Yeni eklenene göre']];
const EDEVLET = 'https://www.turkiye.gov.tr/';
// e-Devlet hizmet adresleri 11.12.2026'da tek tek istekle doğrulandı; doğrulanamayanlar ana sayfaya gider.
const DOCS = [
  { id: 'kpss', title: 'KPSS sonuç belgesi', hint: 'ÖSYM sonuç sayfasından doğrulama kodlu sonuç belgenizi indirin.', url: 'https://sonuc.osym.gov.tr/', cta: 'ÖSYM Sonuç' },
  { id: 'diploma', title: 'Lise diploması / mezuniyet belgesi', hint: 'e-Devlet’te arama kutusuna “mezun belgesi” yazın; çıkmazsa aslını ya da onaylı örneğini okulunuzdan alın.', url: EDEVLET, cta: 'e-Devlet’te ara' },
  { id: 'adli', title: 'Adli sicil kaydı', hint: 'Belgenin verileceği yer olarak “resmî kurum” seçin; barkodlu belge yeterlidir.', url: 'https://www.turkiye.gov.tr/adli-sicil-kaydi', cta: 'e-Devlet’te aç' },
  { id: 'yerlesim', title: 'Yerleşim yeri (ikametgâh) belgesi', hint: 'Antalya’da oturduğunuzu gösterir; barkodlu belge oluşturup kaydedin.', url: 'https://www.turkiye.gov.tr/nvi-yerlesim-yeri-ve-diger-adres-belgesi-sorgulama', cta: 'e-Devlet’te aç' },
  { id: 'nufus', title: 'Nüfus kayıt örneği', hint: 'Bazı ilanlarda kimlik fotokopisiyle birlikte istenir.', url: 'https://www.turkiye.gov.tr/nvi-nufus-kayit-ornegi-belgesi-sorgulama', cta: 'e-Devlet’te aç' },
  { id: 'sgk', title: 'SGK hizmet dökümü', hint: 'Barkodlu “SGK Tescil ve Hizmet Dökümü” belgesini oluşturup PDF olarak kaydedin.', url: 'https://www.turkiye.gov.tr/sgk-tescil-ve-hizmet-dokumu', cta: 'e-Devlet’te aç' },
  { id: 'klavye', title: 'Klavye sertifikası', hint: 'Zabıt kâtipliği gibi ilanlarda istenir; aslını ve bir fotokopisini hazır tutun.' },
  { id: 'foto', title: 'Vesikalık fotoğraf', hint: 'Son altı ayda çekilmiş olsun; dijital kopyasını da telefonunuzda saklayın.' },
  { id: 'saglik', title: 'Sağlık raporu (gerekirse)', hint: 'Çoğunlukla yerleştirme sonrasında istenir; önce ilandaki şartı kontrol edin.' },
];
const QUICK_LINKS = [
  ['Kariyer Kapısı', 'https://kariyerkapisi.gov.tr/isealim'], ['İŞKUR e-Şube', 'https://esube.iskur.gov.tr/'],
  ['ÖSYM AİS', 'https://ais.osym.gov.tr/'], ['e-Devlet', EDEVLET],
];

/* ---------- İkonlar (sabit, tek çizgi stili) ---------- */
const ICONS = {
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.5"/>',
  minusCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  alert: '<path d="M12 4 2.8 19.5a.6.6 0 0 0 .5.9h17.4a.6.6 0 0 0 .5-.9z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  calendarPlus: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17M12 13v5M9.5 15.5h5"/>',
  share: '<path d="M12 15V3.5"/><path d="m7.5 8 4.5-4.5L16.5 8"/><path d="M5 12v6.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V12"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.3L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.3L20 15.5"/><path d="M20 20v-4.5h-4.5"/>',
  download: '<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/>',
  upload: '<path d="M12 15.5V4.5"/><path d="m7.5 9 4.5-4.5L16.5 9"/><path d="M5 20h14"/>',
  offline: '<path d="M3 3l18 18"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 13a10 10 0 0 1 4-2.6M19 13a10 10 0 0 0-5-3"/><path d="M12 20v.01"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21h4"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.01"/>',
  inbox: '<path d="M4 13 6.5 5h11L20 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 13h4.5l1 2.5h5l1-2.5H20"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
};
const SVG_NS = 'http://www.w3.org/2000/svg';
function icon(name, cls = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', ('icon ' + cls).trim());
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = ICONS[name] || ''; // yalnızca yukarıdaki sabitler
  return svg;
}

/* ---------- Küçük yardımcılar ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const list = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const ymd = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(v)); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };

function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false || c === '') continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}
function safeUrl(v) {
  const s = str(v);
  if (!s) return null;
  try { const u = new URL(s); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null; } catch { return null; }
}
function extLink(url, cls, ...children) {
  return h('a', { class: cls, href: url, target: '_blank', rel: 'noopener noreferrer' }, ...children);
}
const fold = (s) => str(s).toLocaleLowerCase('tr-TR')
  .replace(/̇/g, '').replace(/ı/g, 'i').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u')
  .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u');

/* ---------- Tarihler ---------- */
const fmtLong = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtFull = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
const fmtShort = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
const fmtDayMonth = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' });
const fmtTime = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const parseYmd = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const toYmd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function daysLeft(s) { const d = parseYmd(s); return d ? Math.round((d - today()) / 864e5) : null; }
function deadlineInfo(s) {
  const n = daysLeft(s);
  if (n == null) return { kind: 'none', text: 'Tarih belirtilmemiş', date: '' };
  const date = fmtShort.format(parseYmd(s));
  if (n < 0) return { kind: 'expired', text: 'Süresi geçti', date };
  if (n === 0) return { kind: 'urgent', text: 'Bugün son gün', date };
  if (n === 1) return { kind: 'urgent', text: 'Yarın son gün', date };
  if (n <= 3) return { kind: 'urgent', text: `Son ${n} gün`, date };
  if (n <= 7) return { kind: 'soon', text: `${n} gün kaldı`, date };
  return { kind: 'normal', text: `${n} gün kaldı`, date };
}
function relTime(d) {
  const day = new Date(d); day.setHours(0, 0, 0, 0);
  const diff = Math.round((today() - day) / 864e5);
  const t = fmtTime.format(d);
  if (diff === 0) return `bugün ${t}`;
  if (diff === 1) return `dün ${t}`;
  return `${fmtDayMonth.format(d)} ${t}`;
}
const fmtYmd = (s, f = fmtLong) => { const d = parseYmd(s); return d ? f.format(d) : ''; };

/* ---------- Kalıcı kullanıcı verisi ---------- */
const DEFAULT_FILTERS = () => ({ konum: ['antalya', 'ulusal'], uygunluk: ['uygun', 'incele'], durum: [], hideExpired: true });
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function cleanStore(raw) {
  const out = { v: 1, items: {}, docs: {}, prefs: { theme: 'system', sort: 'uygunluk', filters: DEFAULT_FILTERS(), filtersOpen: false } };
  if (!isObj(raw)) return out;
  if (isObj(raw.items)) for (const [id, it] of Object.entries(raw.items)) {
    if (BAD_KEYS.has(id) || !isObj(it)) continue;
    const item = {};
    if (STATUS_LABEL[it.status]) item.status = it.status;
    if (typeof it.note === 'string' && it.note) item.note = it.note.slice(0, 5000);
    if (it.seen === true) item.seen = true;
    if (ymd(it.appliedAt)) item.appliedAt = ymd(it.appliedAt);
    if (typeof it.updatedAt === 'string') item.updatedAt = it.updatedAt.slice(0, 40);
    if (isObj(it.checks)) { item.checks = {}; for (const [k] of CHECKS) if (it.checks[k] === true) item.checks[k] = true; }
    if (isObj(it.snap) && str(it.snap.id)) item.snap = it.snap;
    out.items[id] = item;
  }
  if (isObj(raw.docs)) for (const d of DOCS) if (raw.docs[d.id] === true) out.docs[d.id] = true;
  const p = isObj(raw.prefs) ? raw.prefs : {};
  if (['system', 'light', 'dark'].includes(p.theme)) out.prefs.theme = p.theme;
  if (SORTS.some(([k]) => k === p.sort)) out.prefs.sort = p.sort;
  out.prefs.filtersOpen = p.filtersOpen === true;
  if (isObj(p.filters)) {
    const f = out.prefs.filters;
    if (Array.isArray(p.filters.konum)) f.konum = p.filters.konum.filter((k) => SCOPES[k]);
    if (Array.isArray(p.filters.uygunluk)) f.uygunluk = p.filters.uygunluk.filter((k) => LEVELS[k]);
    if (Array.isArray(p.filters.durum)) f.durum = p.filters.durum.filter((k) => STATUS_LABEL[k]);
    f.hideExpired = p.filters.hideExpired !== false;
  }
  return out;
}
let store = (() => { try { return cleanStore(JSON.parse(localStorage.getItem(STORE_KEY))); } catch { return cleanStore(null); } })();
function saveStore() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); return true; }
  catch { announce('Değişiklik kaydedilemedi: tarayıcı depolaması kapalı ya da dolu.'); return false; }
}
const itemOf = (id) => store.items[id] || {};
const statusOf = (id) => itemOf(id).status || 'yeni';
function patchItem(id, patch, listing) {
  const next = { ...itemOf(id), ...patch, updatedAt: new Date().toISOString() };
  for (const k of Object.keys(next)) if (next[k] == null) delete next[k];
  if (listing && listing.raw) next.snap = listing.raw;
  store.items[id] = next;
  saveStore();
}

/* ---------- Veri ---------- */
const state = {
  tab: 'bugun', data: null, loading: true, error: null, fromCache: false, refreshFailed: false,
  detailId: null, detailFromApp: false, pendingDetail: null, limit: PAGE_SIZE, query: '', lastFetch: 0,
};

function normListing(raw) {
  if (!isObj(raw)) return null;
  const id = str(raw.id);
  if (!id || BAD_KEYS.has(id)) return null;
  const m = isObj(raw.match) ? raw.match : {};
  const cities = list(raw.cities);
  let scope = SCOPES[raw.scope] ? raw.scope : null;
  if (!scope) scope = cities.some((c) => fold(c) === 'antalya') ? 'antalya' : cities.length ? 'diger' : 'ulusal';
  const score = Number(m.score);
  return {
    id, raw,
    title: str(raw.title) || 'Başlıksız ilan',
    institution: str(raw.institution), source: str(raw.source), sourceName: str(raw.sourceName),
    url: safeUrl(raw.url), applyUrl: safeUrl(raw.applyUrl), officialUrl: safeUrl(raw.officialUrl),
    publishedAt: ymd(raw.publishedAt), firstSeen: ymd(raw.firstSeen), deadline: ymd(raw.deadline),
    cities, scope, positions: list(raw.positions), summary: str(raw.summary),
    level: LEVELS[m.level] ? m.level : 'incele',
    score: Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : 0,
    reasons: list(m.reasons), warnings: list(m.warnings), tags: list(raw.tags), isNew: raw.isNew === true,
  };
}
function normData(json) {
  const j = isObj(json) ? json : {};
  const byId = new Map();
  for (const raw of Array.isArray(j.listings) ? j.listings : []) {
    const l = normListing(raw);
    if (l && !byId.has(l.id)) { l.haystack = fold([l.title, l.institution, l.sourceName, l.summary, ...l.positions, ...l.tags, ...l.cities].join(' ')); byId.set(l.id, l); }
  }
  const sources = (Array.isArray(j.sources) ? j.sources : []).filter(isObj).map((s) => ({
    name: str(s.name) || str(s.id) || 'Kaynak', url: safeUrl(s.url), ok: s.ok === true,
    count: Number.isFinite(Number(s.count)) ? Number(s.count) : 0, error: str(s.error),
  }));
  const gen = j.generatedAt ? new Date(j.generatedAt) : null;
  return { generatedAt: gen && !Number.isNaN(gen.getTime()) ? gen : null, profile: isObj(j.profile) ? j.profile : null, sources, listings: [...byId.values()], byId };
}
function getListing(id) {
  const live = state.data && state.data.byId.get(id);
  if (live) return live;
  const snap = normListing(itemOf(id).snap);
  if (snap) { snap.archived = true; snap.isNew = false; }
  return snap;
}
function pruneStore() {
  if (!state.data) return;
  let changed = false;
  for (const [id, it] of Object.entries(store.items)) {
    const keep = state.data.byId.has(id) || (it.status && it.status !== 'yeni') || it.note || (it.checks && Object.keys(it.checks).length);
    if (!keep) { delete store.items[id]; changed = true; }
  }
  if (changed) saveStore();
}
async function loadData() {
  state.loading = true; state.error = null; state.refreshFailed = false;
  document.documentElement.classList.add('is-loading');
  if (state.data) renderCurrent();
  try {
    const res = await fetch(DATA_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    state.fromCache = res.headers.get('X-Kadro-Cache') === '1';
    state.data = normData(json);
    state.lastFetch = Date.now();
    pruneStore();
  } catch (err) {
    if (state.data) state.refreshFailed = true; else state.error = err;
  }
  state.loading = false;
  document.documentElement.classList.remove('is-loading');
  renderBanner();
  renderCurrent();
  if (state.pendingDetail) { const id = state.pendingDetail; state.pendingDetail = null; openDetailUI(id); }
  else if (state.detailId && dlg.open) { const l = getListing(state.detailId); if (l) buildDetail(l); }
}

/* ---------- Ortak parçalar ---------- */
const isRelevant = (l) => (l.level === 'uygun' || l.level === 'incele') && l.scope !== 'diger';
const isExpired = (l) => { const n = daysLeft(l.deadline); return n != null && n < 0; };
const byScore = (a, b) => b.score - a.score || cmpDeadline(a, b);
function cmpDeadline(a, b) {
  const rank = (l) => { const n = daysLeft(l.deadline); return n == null ? 1e6 : n < 0 ? 2e6 - n : n; };
  return rank(a) - rank(b) || b.score - a.score;
}
const byNewest = (a, b) => (b.firstSeen || b.publishedAt || '').localeCompare(a.firstSeen || a.publishedAt || '') || b.score - a.score;

function matchBadge(level) {
  const L = LEVELS[level] || LEVELS.incele;
  return h('span', { class: `badge ${L.cls}` }, icon(L.icon, 'icon--sm'), L.label);
}
function locText(l) {
  if (l.scope === 'antalya') return 'Antalya';
  if (l.scope === 'ulusal') return 'Türkiye geneli';
  return l.cities.length ? l.cities[0] + (l.cities.length > 1 ? ` +${l.cities.length - 1}` : '') : 'Diğer iller';
}
function statusChip(id) {
  const st = statusOf(id), it = itemOf(id);
  const extra = st === 'basvurdum' && it.appliedAt ? ` · ${fmtYmd(it.appliedAt, fmtShort)}` : '';
  return h('span', { class: 'badge badge--accent badge--plain' }, STATUS_LABEL[st] + extra);
}
function deadlineEl(info) {
  return h('span', { class: `deadline deadline--${info.kind}` }, icon(info.kind === 'urgent' ? 'alert' : 'clock', 'icon--sm'),
    h('span', { class: 'deadline-text' }, info.text), info.date ? h('span', { class: 'deadline-date' }, '· ' + info.date) : null);
}
function card(l) {
  const st = statusOf(l.id), info = deadlineInfo(l.deadline), seen = itemOf(l.id).seen === true;
  return h('article', { class: `card card--${info.kind}${st === 'ilgilenmiyorum' ? ' card--dim' : ''}`, 'data-card-id': l.id },
    h('div', { class: 'card-top' },
      h('span', { class: 'card-inst' }, l.institution || l.sourceName || 'Kurum belirtilmemiş'),
      l.isNew ? h('span', { class: 'new-pill' + (seen ? ' is-seen' : '') }, 'Yeni') : null),
    h('h3', { class: 'card-title' }, h('a', { class: 'card-link', href: '#ilan/' + encodeURIComponent(l.id), 'data-open': l.id }, l.title)),
    h('div', { class: 'card-meta' }, matchBadge(l.level),
      h('span', { class: 'badge badge--outline' }, icon('pin', 'icon--sm'), locText(l)),
      st !== 'yeni' ? statusChip(l.id) : null),
    l.tags.length ? h('ul', { class: 'tags', 'aria-label': 'Etiketler' }, l.tags.slice(0, 3).map((t) => h('li', { class: 'tag' }, t))) : null,
    h('div', { class: 'card-foot' }, deadlineEl(info), icon('chevronRight', 'card-chev')));
}
function cardGrid(items) { return h('div', { class: 'card-grid' }, items.map(card)); }
function emptyBox(iconName, title, text, action) {
  return h('div', { class: 'empty' }, h('span', { class: 'empty-icon' }, icon(iconName, 'icon--lg')), h('strong', null, title), text ? h('p', null, text) : null, action || null);
}
function viewHead(tab, title, eyebrow, lead) {
  return h('header', { class: 'view-head' }, eyebrow ? h('p', { class: 'eyebrow' }, eyebrow) : null,
    h('h1', { id: 'h-' + tab, tabindex: '-1' }, title), lead ? h('p', { class: 'lead' }, lead) : null);
}
function loadingOrError() {
  if (state.error) {
    return emptyBox('offline', 'İlanlar yüklenemedi', 'İnternet bağlantınızı kontrol edip yeniden deneyin. Kayıtlı durumlarınız ve notlarınız güvende.',
      h('button', { class: 'btn btn--primary', type: 'button', onclick: loadData }, icon('refresh'), 'Tekrar dene'));
  }
  return h('div', { class: 'skeleton-stack', role: 'status', 'aria-label': 'İlanlar yükleniyor' },
    h('div', { class: 'skeleton skeleton--tiles' }), h('div', { class: 'skeleton skeleton--card' }), h('div', { class: 'skeleton skeleton--card' }));
}
function goTab(tab) { history.replaceState(null, '', '#' + tab); route(); }

/* ---------- Üst bildirimler ---------- */
function renderBanner() {
  const box = $('#banner'); box.replaceChildren();
  const d = state.data;
  if (d && (state.fromCache || !navigator.onLine || state.refreshFailed)) {
    const when = d.generatedAt ? `son güncelleme ${relTime(d.generatedAt)}` : 'kayıtlı liste gösteriliyor';
    box.append(h('p', { class: 'notice notice--info', role: 'status' }, icon('offline'), h('span', null, `Çevrimdışı — ${when}. Bağlantı gelince liste kendiliğinden yenilenir.`)));
  }
}

/* ---------- Bugün ---------- */
function greeting(d) { const hr = d.getHours(); return hr >= 5 && hr < 12 ? 'Günaydın' : hr < 18 ? 'İyi günler' : hr < 23 ? 'İyi akşamlar' : 'İyi geceler'; }
function renderBugun(root) {
  const now = new Date();
  root.append(viewHead('bugun', greeting(now), fmtFull.format(now)));
  if (!state.data) { root.append(loadingOrError()); return; }
  const d = state.data, all = d.listings;
  const live = (l) => statusOf(l.id) !== 'ilgilenmiyorum';
  const fresh = all.filter((l) => l.isNew && isRelevant(l) && !isExpired(l) && live(l)).sort(byScore);
  const closing = all.filter((l) => {
    const n = daysLeft(l.deadline), st = statusOf(l.id);
    return n != null && n >= 0 && n <= 3 && (isRelevant(l) || st === 'inceliyorum') && !APPLIED.has(st) && live(l);
  }).sort(cmpDeadline);
  const shown = new Set([...fresh, ...closing].map((l) => l.id));
  const others = all.filter((l) => isRelevant(l) && !isExpired(l) && !shown.has(l.id) && live(l)).sort(byScore);
  const appliedCount = Object.keys(store.items).filter((id) => APPLIED.has(statusOf(id))).length;

  root.append(h('div', { class: 'update-row' },
    h('span', { class: 'update-text' }, icon('clock', 'icon--sm'), d.generatedAt ? `Son güncelleme: ${relTime(d.generatedAt)}` : 'Son güncelleme zamanı bilinmiyor')));
  if (d.generatedAt && (Date.now() - d.generatedAt.getTime()) / 36e5 > STALE_HOURS) {
    root.append(h('p', { class: 'notice notice--warn' }, icon('info'),
      h('span', null, 'Liste bir süredir güncellenmedi. Önemli bir ilanı kaçırmamak için bugün resmî siteleri de kontrol etmenizde fayda var.')));
  }
  const tile = (iconName, num, label, tone, onclick) => h('button', { class: `tile ${tone}`, type: 'button', onclick },
    h('span', { class: 'tile-icon' }, icon(iconName)), h('span', { class: 'tile-num' }, String(num)), h('span', { class: 'tile-label' }, label));
  const jump = (id) => () => { const el = document.getElementById(id); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.querySelector('h2')?.focus({ preventScroll: true }); } };
  root.append(h('div', { class: 'tiles' },
    tile('bell', fresh.length, 'Yeni ilan', fresh.length ? 'tile--accent' : '', jump('sec-yeni')),
    tile('clock', closing.length, 'Süresi doluyor', closing.length ? 'tile--danger' : '', jump('sec-yaklasan')),
    tile('check', appliedCount, 'Başvurdum', appliedCount ? 'tile--ok' : '', () => goTab('basvurularim'))));

  const section = (id, title, items, empty, more) => h('section', { class: 'section', id, 'aria-labelledby': id + '-h' },
    h('div', { class: 'section-head' }, h('h2', { id: id + '-h', tabindex: '-1' }, title, items.length ? h('span', { class: 'count' }, String(items.length)) : null), more || null),
    items.length ? cardGrid(items) : empty);
  root.append(section('sec-yeni', 'Yeni ve uygun', fresh,
    emptyBox('inbox', 'Bugün yeni uygun ilan yok', 'Yarın sabah liste yeniden taranacak. O zamana kadar belgelerinizi hazır tutabilirsiniz.',
      h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: () => goTab('belgeler') }, 'Belgelere göz at'))));
  root.append(section('sec-yaklasan', 'Süresi dolmak üzere', closing,
    h('p', { class: 'empty empty--inline' }, 'Önümüzdeki üç gün içinde süresi dolan ilan yok.')));
  if (others.length) {
    const top = others.slice(0, 6);
    root.append(section('sec-diger', 'Diğer uygun ilanlar', top, null,
      h('a', { class: 'link-more', href: '#ilanlar', 'data-tab': 'ilanlar' }, others.length > top.length ? `Tümünü gör (${others.length})` : 'Tüm ilanlar', icon('chevronRight', 'icon--sm'))));
  }
}

/* ---------- İlanlar ---------- */
let ilanlarBuilt = false;
function filteredListings() {
  const f = store.prefs.filters, q = fold(state.query).split(/\s+/).filter(Boolean);
  const out = state.data.listings.filter((l) => {
    if (f.konum.length && !f.konum.includes(l.scope)) return false;
    if (f.uygunluk.length && !f.uygunluk.includes(l.level)) return false;
    if (f.durum.length && !f.durum.includes(statusOf(l.id))) return false;
    if (f.hideExpired && isExpired(l)) return false;
    return q.every((w) => l.haystack.includes(w));
  });
  return out.sort(store.prefs.sort === 'sonbasvuru' ? cmpDeadline : store.prefs.sort === 'yeni' ? byNewest : byScore);
}
function renderIlanlar(root) {
  if (!state.data) { ilanlarBuilt = false; root.replaceChildren(viewHead('ilanlar', 'İlanlar'), loadingOrError()); return; }
  if (!ilanlarBuilt || !$('#ilan-list', root)) { root.replaceChildren(); buildIlanlar(root); ilanlarBuilt = true; }
  renderIlanList();
}
function buildIlanlar(root) {
  const f = store.prefs.filters;
  const changed = () => { state.limit = PAGE_SIZE; saveStore(); renderIlanList(); };
  const chip = (group, key, label) => h('button', {
    class: 'chip', type: 'button', 'aria-pressed': String(f[group].includes(key)),
    onclick: (e) => {
      const on = !f[group].includes(key);
      f[group] = on ? [...f[group], key] : f[group].filter((k) => k !== key);
      e.currentTarget.setAttribute('aria-pressed', String(on)); changed();
    },
  }, icon('check', 'icon--sm'), label);
  const group = (legend, groupKey, entries) => h('fieldset', { class: 'chip-group' }, h('legend', null, legend),
    h('div', { class: 'chips' }, entries.map(([k, label]) => chip(groupKey, k, label))));
  const search = h('input', { class: 'input', type: 'search', id: 'q', placeholder: 'Kurum, kadro ya da şehir ara', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'İlanlarda ara', value: state.query });
  let timer;
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { state.query = search.value; state.limit = PAGE_SIZE; renderIlanList(); }, 120); });
  const panel = h('div', { class: 'filter-panel', id: 'filter-panel', hidden: !store.prefs.filtersOpen },
    group('Konum', 'konum', Object.entries(SCOPES)),
    group('Uygunluk', 'uygunluk', Object.entries(LEVELS).map(([k, v]) => [k, v.label])),
    group('Durum', 'durum', STATUSES),
    h('div', { class: 'chip-group' },
      h('label', { class: 'switch-row' }, h('span', null, 'Süresi geçenleri gizle'), (() => {
        const cb = h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: f.hideExpired });
        cb.addEventListener('change', () => { f.hideExpired = cb.checked; changed(); });
        return cb;
      })()),
      h('button', { class: 'btn btn--ghost btn--sm', type: 'button', onclick: () => { store.prefs.filters = DEFAULT_FILTERS(); state.query = ''; ilanlarBuilt = false; store.prefs.filtersOpen = true; saveStore(); renderCurrent(); announce('Filtreler sıfırlandı'); } }, 'Filtreleri sıfırla')));
  const toggle = h('button', { class: 'btn btn--secondary btn--sm filter-toggle', type: 'button', 'aria-expanded': String(store.prefs.filtersOpen), 'aria-controls': 'filter-panel',
    onclick: () => { const open = panel.hidden; panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); store.prefs.filtersOpen = open; saveStore(); } }, icon('filter'), 'Filtreler');
  const sort = h('select', { class: 'select', id: 'sort', 'aria-label': 'Sıralama' }, SORTS.map(([k, label]) => h('option', { value: k, selected: store.prefs.sort === k }, label)));
  sort.addEventListener('change', () => { store.prefs.sort = sort.value; changed(); });
  root.append(viewHead('ilanlar', 'İlanlar'),
    h('div', { class: 'toolbar' }, h('div', { class: 'search' }, icon('search'), search),
      h('div', { class: 'toolbar-row' }, toggle, h('div', { class: 'select-wrap' }, sort, icon('chevronDown', 'icon--sm')))),
    panel,
    h('div', { class: 'section' }, h('h2', { class: 'sr-only' }, 'Sonuçlar'),
      h('p', { class: 'result-line', id: 'result-line', role: 'status' }), h('div', { id: 'ilan-list' })));
}
function renderIlanList() {
  const host = $('#ilan-list'); if (!host || !state.data) return;
  const f = store.prefs.filters, items = filteredListings(), total = state.data.listings.length;
  const parts = [];
  if (f.konum.length && f.konum.length < 3) parts.push(f.konum.map((k) => SCOPES[k]).join(', '));
  if (f.uygunluk.length && f.uygunluk.length < 3) parts.push(f.uygunluk.map((k) => LEVELS[k].label).join(', '));
  if (f.durum.length) parts.push(f.durum.map((k) => STATUS_LABEL[k]).join(', '));
  $('#result-line').replaceChildren(h('strong', null, `${items.length} ilan`), items.length < total ? ` (toplam ${total})` : '', parts.length ? ' · ' + parts.join(' · ') : '');
  host.replaceChildren();
  if (!items.length) {
    host.append(total === 0
      ? emptyBox('inbox', 'Henüz ilan yok', 'Liste her sabah yeniden taranır. Yeni ilan çıktığında burada görünecek.')
      : emptyBox('search', 'Bu filtrelerle ilan bulunamadı', 'Aramayı kısaltmayı ya da filtreleri genişletmeyi deneyin.',
        h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: () => { store.prefs.filters = { konum: [], uygunluk: [], durum: [], hideExpired: false }; state.query = ''; ilanlarBuilt = false; saveStore(); renderCurrent(); } }, 'Tüm ilanları göster')));
    return;
  }
  host.append(cardGrid(items.slice(0, state.limit)));
  if (items.length > state.limit) {
    host.append(h('button', { class: 'btn btn--secondary btn--block', type: 'button', style: 'margin-top:16px', onclick: () => { state.limit += PAGE_SIZE; renderIlanList(); } }, `Daha fazla göster (${items.length - state.limit} ilan daha)`));
  }
}

/* ---------- Başvurularım ---------- */
function renderBasvurularim(root) {
  root.append(viewHead('basvurularim', 'Başvurularım', null, 'İlgilendiğiniz ve başvurduğunuz ilanlar, adım adım.'));
  const groups = Object.fromEntries(STATUSES.map(([k]) => [k, []]));
  for (const id of Object.keys(store.items)) {
    const st = statusOf(id);
    if (st === 'yeni') continue;
    const l = getListing(id);
    if (l) groups[st].push(l);
  }
  const tracked = ['inceliyorum', 'basvurdum', 'sonuc_bekliyorum', 'sonuclandi'];
  const any = tracked.some((k) => groups[k].length);
  if (!any) {
    root.append(emptyBox('inbox', 'Henüz takip ettiğiniz ilan yok', 'Bir ilanı açıp durumunu “İnceliyorum” ya da “Başvurdum” yaptığınızda burada görünür.',
      h('button', { class: 'btn btn--primary', type: 'button', onclick: () => goTab('ilanlar') }, 'İlanlara göz at')));
  } else {
    const hints = { inceliyorum: 'İncelediğiniz ilan yok.', basvurdum: 'Henüz başvuru kaydı yok.', sonuc_bekliyorum: 'Sonucu beklenen başvuru yok.', sonuclandi: 'Sonuçlanan başvuru yok.' };
    for (const k of tracked) {
      const items = groups[k].sort(cmpDeadline);
      root.append(h('section', { class: 'section', 'aria-labelledby': 'grp-' + k },
        h('div', { class: 'section-head' }, h('h2', { id: 'grp-' + k }, STATUS_LABEL[k], h('span', { class: 'count' }, String(items.length)))),
        items.length ? cardGrid(items) : h('p', { class: 'small muted' }, hints[k])));
    }
  }
  const skipped = groups.ilgilenmiyorum;
  if (skipped.length) {
    root.append(h('details', { class: 'group' },
      h('summary', null, h('span', { class: 'sum-left' }, 'İlgilenmiyorum', h('span', { class: 'count' }, String(skipped.length))), icon('chevronDown')),
      cardGrid(skipped)));
  }
}

/* ---------- Belgeler ---------- */
function renderBelgeler(root) {
  root.classList.add('view-narrow');
  root.append(viewHead('belgeler', 'Belgeler', null, 'Başvurularda en sık istenen belgeler. Hazır olanları işaretleyin; ilan çıktığında vakit kaybetmezsiniz.'));
  const done = () => DOCS.filter((d) => store.docs[d.id]).length;
  const bar = h('span', null), label = h('p', { class: 'small', role: 'status' });
  const sync = () => { const n = done(); bar.style.width = `${Math.round((n / DOCS.length) * 100)}%`; label.textContent = n === DOCS.length ? 'Tüm belgeler hazır. Harika!' : `${DOCS.length} belgeden ${n} tanesi hazır`; };
  sync();
  const panel = h('div', { class: 'panel' }, h('div', { class: 'panel-pad progress' }, label, h('div', { class: 'progress-bar', 'aria-hidden': 'true' }, bar)));
  for (const d of DOCS) {
    const cb = h('input', { class: 'checkbox', type: 'checkbox', id: 'doc-' + d.id, checked: store.docs[d.id] === true });
    const row = h('div', { class: 'doc' + (store.docs[d.id] ? ' is-done' : '') },
      h('label', { class: 'doc-check', for: 'doc-' + d.id }, cb, h('span', { class: 'sr-only' }, d.title + ' hazır')),
      h('label', { class: 'doc-title', for: 'doc-' + d.id }, d.title),
      h('div', { class: 'doc-body' }, h('p', { class: 'doc-hint' }, d.hint),
        d.url ? extLink(d.url, 'btn btn--secondary btn--sm', d.cta, icon('external', 'icon--sm'), h('span', { class: 'sr-only' }, ' (yeni sekmede açılır)')) : null));
    cb.addEventListener('change', () => {
      if (cb.checked) store.docs[d.id] = true; else delete store.docs[d.id];
      row.classList.toggle('is-done', cb.checked); saveStore(); sync();
    });
    panel.append(row);
  }
  root.append(panel, h('section', { class: 'section', 'aria-labelledby': 'h-links' },
    h('div', { class: 'section-head' }, h('h2', { id: 'h-links' }, 'Hızlı bağlantılar')),
    h('div', { class: 'quick-links' }, QUICK_LINKS.map(([name, url]) => extLink(url, 'quick-link', h('span', null, name), icon('external', 'icon--sm'))))));
}

/* ---------- Ayarlar ---------- */
function applyTheme() {
  const t = store.prefs.theme, root = document.documentElement;
  if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
  const colors = { light: '#F2F2F7', dark: '#000000' };
  for (const m of document.querySelectorAll('meta[data-theme-color]')) m.setAttribute('content', colors[t === 'system' ? m.dataset.themeColor : t]);
}
function segmented(name, options, value, onChange, cols) {
  return h('div', { class: 'seg' + (cols === 2 ? ' seg--2' : ''), role: 'radiogroup' }, options.map(([k, label]) => {
    const input = h('input', { type: 'radio', name, value: k, checked: k === value });
    input.addEventListener('change', () => { if (input.checked) onChange(k); });
    return h('label', { class: 'seg-opt' }, input, h('span', null, icon('check', 'icon--sm'), label));
  }));
}
function download(blob, name) {
  const url = URL.createObjectURL(blob), a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function exportBackup() {
  const body = JSON.stringify({ app: 'kadro-takip', version: 1, exportedAt: new Date().toISOString(), data: store }, null, 2);
  download(new Blob([body], { type: 'application/json' }), `kadro-takip-yedek-${toYmd(new Date())}.json`);
  announce('Yedek indirildi');
}
async function importBackup(file) {
  try {
    if (!file || file.size > 5e6) throw new Error('size');
    const json = JSON.parse(await file.text());
    if (!isObj(json) || json.app !== 'kadro-takip' || !isObj(json.data)) throw new Error('format');
    const next = cleanStore(json.data), n = Object.keys(next.items).length;
    if (!window.confirm(`Yedekte ${n} ilan kaydı var. Bu cihazdaki kayıtların yerine yedek yüklensin mi?`)) return;
    store = next; saveStore(); applyTheme(); ilanlarBuilt = false; renderCurrent(); announce('Yedek yüklendi');
  } catch { announce('Bu dosya geçerli bir Kadro Takip yedeği değil.'); }
}
function renderAyarlar(root) {
  root.classList.add('view-narrow');
  root.append(viewHead('ayarlar', 'Ayarlar'));
  const sec = (id, title, ...body) => h('section', { class: 'section', 'aria-labelledby': id }, h('div', { class: 'section-head' }, h('h2', { id }, title)), ...body);
  const d = state.data, p = d && d.profile;

  if (p) {
    const rows = [['Puan türü', str(p.puanTuru)], ['Puan', str(p.puan)], ['Öğrenim', [str(p.ogrenim), str(p.alan)].filter(Boolean).join(' · ')], ['İller', list(p.iller).join(', ')], ['Belgeler', list(p.belgeler).join(', ')]].filter(([, v]) => v);
    root.append(sec('h-profil', 'Profil', h('div', { class: 'panel' },
      h('dl', { class: 'panel-pad kv' }, rows.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
      h('p', { class: 'panel-pad small muted' }, 'İlanlar bu bilgilere göre değerlendirilir. Profil ayarları depodaki collector/profile.json dosyasından değişir.'))));
  } else {
    root.append(sec('h-profil', 'Profil', h('p', { class: 'small muted' }, d ? 'Profil bilgisi bulunamadı. Profil ayarları depodaki collector/profile.json dosyasından değişir.' : 'Profil bilgisi liste yüklenince görünür.')));
  }

  const srcPanel = h('div', { class: 'panel' });
  for (const s of (d ? d.sources : [])) {
    srcPanel.append(h('div', { class: 'row' },
      h('div', { class: 'row-main' }, h('span', { class: 'row-title' }, s.name), h('span', { class: 'row-sub' }, s.ok ? `${s.count} ilan tarandı` : (s.error || 'Kaynağa ulaşılamadı'))),
      s.ok ? h('span', { class: 'badge badge--ok' }, icon('checkCircle', 'icon--sm'), 'Çalışıyor') : h('span', { class: 'badge badge--danger' }, icon('alert', 'icon--sm'), 'Hata')));
  }
  root.append(sec('h-kaynak', 'Kaynaklar',
    d && d.sources.length ? srcPanel : h('p', { class: 'small muted' }, 'Kaynak bilgisi yok.'),
    d && d.generatedAt ? h('p', { class: 'small muted' }, `Son tarama: ${relTime(d.generatedAt)}. Hata veren bir kaynak varsa o siteyi ara sıra elle kontrol edin.`) : null));

  root.append(sec('h-tema', 'Görünüm', segmented('theme', [['system', 'Sistem'], ['light', 'Açık'], ['dark', 'Koyu']], store.prefs.theme, (k) => { store.prefs.theme = k; saveStore(); applyTheme(); announce('Tema değiştirildi'); })));

  const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true' });
  file.addEventListener('change', () => { importBackup(file.files[0]); file.value = ''; });
  root.append(sec('h-yedek', 'Yedekleme', h('div', { class: 'panel' }, h('div', { class: 'panel-pad' },
    h('p', { class: 'small muted' }, 'Durumlarınız, notlarınız ve işaretleriniz yalnızca bu cihazda saklanır. Telefon değiştirmeden ya da tarayıcı verilerini silmeden önce yedek alın.'),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn btn--secondary', type: 'button', onclick: exportBackup }, icon('download'), 'Yedeği indir'),
      h('button', { class: 'btn btn--secondary', type: 'button', onclick: () => file.click() }, icon('upload'), 'Yedeği yükle')), file))));

  const steps = (items) => h('ol', { class: 'steps' }, items.map((t) => h('li', null, h('span', null, t))));
  root.append(sec('h-kur', 'Telefona nasıl eklenir', h('div', { class: 'panel' },
    h('div', { class: 'panel-pad' }, h('h3', { class: 'h3' }, icon('phone'), 'Android (Chrome)'),
      steps(['Sağ üstteki üç nokta menüsüne dokunun.', '“Ana ekrana ekle” ya da “Uygulamayı yükle” seçeneğini seçin.', '“Ekle”ye dokunun; simge ana ekranınıza gelir.'])),
    h('div', { class: 'panel-pad' }, h('h3', { class: 'h3' }, icon('phone'), 'iPhone (Safari)'),
      steps(['Sayfayı Safari’de açın ve alttaki Paylaş düğmesine dokunun.', 'Listeyi kaydırıp “Ana Ekrana Ekle”yi seçin.', 'Sağ üstteki “Ekle”ye dokunun.'])))));

  root.append(sec('h-bildirim', 'Bildirimler', h('div', { class: 'panel' }, h('div', { class: 'panel-pad' },
    h('p', { class: 'small' }, 'Sabah taramasında yeni uygun ilan bulunursa bildirim, ntfy uygulaması üzerinden telefonunuza gelir.'),
    steps(['ntfy uygulamasını Play Store ya da App Store’dan yükleyin.', 'Uygulamada “Konuya abone ol” deyip size özel olarak verilen konu adını yazın.', 'Konu adını kimseyle paylaşmayın; bildirim gelince bu uygulamayı açıp ilanlara bakın.'])))));

  root.append(h('p', { class: 'disclaimer' }, 'Kadro Takip resmî bir kurum uygulaması değildir. Uygunluk değerlendirmesi otomatik yapılır; başvurmadan önce her zaman resmî ilanı okuyun.'));
}

/* ---------- Ayrıntı ---------- */
const dlg = $('#detail');
let noteTimer = null, flushNote = () => {};
function icsEscape(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function icsFold(line) {
  const enc = new TextEncoder(); let out = '', cur = '', bytes = 0;
  for (const ch of line) { const n = enc.encode(ch).length; if (bytes + n > 73) { out += cur + '\r\n '; cur = ''; bytes = 1; } cur += ch; bytes += n; }
  return out + cur;
}
function buildIcs(l) {
  const d = parseYmd(l.deadline), prev = addDays(d, -1);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const day = (x) => toYmd(x).replace(/-/g, '');
  const uid = l.id.replace(/[^A-Za-z0-9_-]/g, '') || 'ilan';
  const desc = [l.institution, 'Son başvuru: ' + fmtLong.format(d), l.url ? 'Resmî ilan: ' + l.url : '', l.applyUrl ? 'Başvuru: ' + l.applyUrl : ''].filter(Boolean).join('\n');
  const ev = (date, prefix, n) => ['BEGIN:VEVENT', `UID:${uid}-${n}@kadro-takip`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${day(date)}`, `DTEND;VALUE=DATE:${day(addDays(date, 1))}`,
    `SUMMARY:${icsEscape(prefix + l.title)}`, `DESCRIPTION:${icsEscape(desc)}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(prefix + l.title)}`, 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT'];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kadro Takip//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    ...(prev >= today() ? ev(prev, 'Yarın son gün: ', 1) : []), ...ev(d, 'Bugün son gün: ', 2), 'END:VCALENDAR'];
  return lines.map(icsFold).join('\r\n') + '\r\n';
}
async function shareListing(l) {
  const url = l.url || location.href;
  if (navigator.share) {
    try { await navigator.share({ title: l.title, text: [l.title, l.institution].filter(Boolean).join(' — '), url }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); announce('Bağlantı kopyalandı'); }
  catch {
    const ta = h('textarea', { class: 'sr-only', readonly: true }); ta.value = url; dlg.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* yoksay */ }
    ta.remove(); announce(ok ? 'Bağlantı kopyalandı' : 'Bağlantı kopyalanamadı');
  }
}
function buildDetail(l) {
  flushNote();
  const it = itemOf(l.id), info = deadlineInfo(l.deadline);
  const block = (title, ...body) => h('section', { class: 'block' }, h('h3', { class: 'block-title' }, title), ...body);
  const meta = [l.sourceName ? `Kaynak: ${l.sourceName}` : '', l.publishedAt ? `Yayın: ${fmtYmd(l.publishedAt)}` : ''].filter(Boolean).join(' · ');

  const appliedLine = h('p', { class: 'small muted', role: 'status' });
  const syncApplied = () => { const a = itemOf(l.id).appliedAt; appliedLine.textContent = a ? `Başvuru tarihi: ${fmtYmd(a)}` : ''; appliedLine.hidden = !a; };
  syncApplied();
  const statusSeg = segmented('status', STATUSES, statusOf(l.id), (k) => {
    const patch = { status: k };
    if (k === 'basvurdum') patch.appliedAt = itemOf(l.id).appliedAt || toYmd(new Date());
    else if (!APPLIED.has(k)) patch.appliedAt = null;
    patchItem(l.id, patch, l); syncApplied(); announce('Durum güncellendi: ' + STATUS_LABEL[k]); renderCurrent();
  }, 2);
  statusSeg.setAttribute('aria-label', 'Başvuru durumu');

  const saved = h('span', { class: 'hint', 'aria-hidden': 'true' });
  const note = h('textarea', { class: 'textarea', id: 'note', rows: '3', maxlength: '5000', placeholder: 'Örn. Başvuru numarası, eksik belge, hatırlatma…' });
  note.value = it.note || '';
  let dirty = false;
  flushNote = () => { clearTimeout(noteTimer); if (!dirty) return; dirty = false; patchItem(l.id, { note: note.value.trim() ? note.value : null }, l); saved.textContent = 'Kaydedildi'; };
  note.addEventListener('input', () => { dirty = true; saved.textContent = 'Kaydediliyor…'; clearTimeout(noteTimer); noteTimer = setTimeout(flushNote, 500); });
  note.addEventListener('blur', () => flushNote());

  const doneCount = h('span', { class: 'hint' });
  const syncChecks = () => { const c = itemOf(l.id).checks || {}; doneCount.textContent = `${CHECKS.filter(([k]) => c[k]).length}/${CHECKS.length}`; };
  syncChecks();
  const checklist = h('div', { class: 'checklist' }, CHECKS.map(([k, label]) => {
    const cb = h('input', { class: 'checkbox', type: 'checkbox', checked: !!(it.checks && it.checks[k]) });
    cb.addEventListener('change', () => { const c = { ...(itemOf(l.id).checks || {}) }; if (cb.checked) c[k] = true; else delete c[k]; patchItem(l.id, { checks: c }, l); syncChecks(); });
    return h('label', { class: 'check-row' }, cb, label);
  }));

  const head = h('div', { class: 'sheet-head' }, h('span', { class: 'sheet-grabber', 'aria-hidden': 'true' }),
    h('span', { class: 'sheet-kicker' }, l.institution || l.sourceName || 'İlan ayrıntısı'),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Ayrıntıyı kapat', onclick: closeDetail }, icon('x')));
  enableSheetDrag(head);
  const ddSub = l.deadline ? `Son başvuru: ${fmtYmd(l.deadline, fmtFull)}` : 'Son başvuru tarihini resmî ilandan kontrol edin.';
  const body = h('div', { class: 'sheet-body' },
    h('div', { class: 'detail-head' },
      h('h2', { class: 'detail-title', id: 'detail-title', tabindex: '-1' }, l.title),
      h('div', { class: 'card-meta' }, matchBadge(l.level), h('span', { class: 'badge badge--outline' }, icon('pin', 'icon--sm'), l.scope === 'diger' && l.cities.length ? l.cities.join(', ') : locText(l)), l.isNew ? h('span', { class: 'new-pill' }, 'Yeni') : null),
      meta ? h('p', { class: 'small muted' }, meta) : null,
      h('div', { class: `detail-deadline detail-deadline--${info.kind}` }, icon(info.kind === 'urgent' ? 'alert' : 'clock', 'icon--lg'),
        h('div', null, h('p', { class: 'dd-main' }, info.text), h('p', { class: 'dd-sub' }, ddSub))),
      l.archived ? h('p', { class: 'notice' }, icon('info'), h('span', null, 'Bu ilan güncel listede artık yer almıyor; kayıtlı bilgiler gösteriliyor.')) : null),
    l.reasons.length ? block('Neden uygun?', h('ul', { class: 'reasons reasons--ok' }, l.reasons.map((r) => h('li', null, icon('checkCircle'), h('span', null, r))))) : null,
    l.warnings.length ? block('Dikkat', h('ul', { class: 'reasons reasons--warn' }, l.warnings.map((r) => h('li', null, icon('alert'), h('span', null, r))))) : null,
    l.summary ? block('Özet', h('p', null, l.summary)) : null,
    l.positions.length ? block('Kadrolar', h('ul', { class: 'tags' }, l.positions.map((t) => h('li', { class: 'badge badge--accent badge--plain' }, t)))) : null,
    l.tags.length ? block('Etiketler', h('ul', { class: 'tags' }, l.tags.map((t) => h('li', { class: 'tag' }, t)))) : null,
    h('div', { class: 'btn-row' },
      l.deadline && info.kind !== 'expired' ? h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: () => { download(new Blob([buildIcs(l)], { type: 'text/calendar;charset=utf-8' }), `son-basvuru-${l.id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) || 'ilan'}.ics`); announce('Takvim dosyası indirildi'); } }, icon('calendarPlus'), 'Takvime ekle') : null,
      h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: () => shareListing(l) }, icon('share'), 'Paylaş')),
    block('Durumum', statusSeg, appliedLine),
    h('section', { class: 'block' }, h('h3', { class: 'block-title' }, h('label', { for: 'note' }, 'Notum'), saved), note),
    h('section', { class: 'block' }, h('h3', { class: 'block-title' }, 'Başvuru adımları', doneCount), checklist),
    h('p', { class: 'disclaimer' }, 'Uygunluk değerlendirmesi otomatik yapılır. Kesin şartlar ve tarihler için resmî ilanı esas alın.'));
  const newTab = () => h('span', { class: 'sr-only' }, ' (yeni sekmede açılır)');
  const foot = h('div', { class: 'sheet-foot' },
    l.applyUrl ? extLink(l.applyUrl, 'btn btn--secondary', 'Başvuru sayfasını aç', newTab()) : null,
    (l.officialUrl || l.url) ? extLink(l.officialUrl || l.url, 'btn btn--primary', l.officialUrl ? 'Resmî ilanı aç' : 'İlan metnini aç', icon('external', 'icon--sm'), newTab())
      : h('p', { class: 'small muted' }, 'Bu ilan için resmî bağlantı bulunamadı; kurumun sitesinden kontrol edin.'));
  dlg.replaceChildren(head, body, foot);
}
function openDetailUI(id) {
  const l = getListing(id);
  if (!l) { announce('Bu ilan artık listede yok.'); history.replaceState(null, '', '#' + state.tab); state.detailFromApp = false; return; }
  state.detailId = id;
  if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; dlg.classList.remove('is-closing'); dlg.style.transform = ''; }
  const firstOpen = !itemOf(id).seen;
  if (firstOpen) patchItem(id, { seen: true });
  buildDetail(l);
  if (!dlg.open) { dlg.showModal(); document.documentElement.classList.add('has-modal'); }
  dlg.append(toastEl);
  $('.sheet-body', dlg).scrollTop = 0;
  $('#detail-title', dlg)?.focus({ preventScroll: true });
  document.title = `${l.title} — Kadro Takip`;
  if (firstOpen) for (const el of document.querySelectorAll('[data-card-id]')) if (el.dataset.cardId === id) $('.new-pill', el)?.classList.add('is-seen');
}
/* Alt sayfa aşağı kayarak kapanır; animasyon bitince iletişim kutusu gerçekten kapatılır. */
let closeTimer = null;
function hideSheet(after) {
  const finish = () => {
    closeTimer = null;
    dlg.classList.remove('is-closing');
    dlg.style.transform = '';
    document.body.append(toastEl);
    if (dlg.open) dlg.close();
    document.documentElement.classList.remove('has-modal');
    if (after) after();
  };
  clearTimeout(closeTimer);
  if (!dlg.open || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
  dlg.classList.add('is-closing');
  closeTimer = setTimeout(finish, 270);
}
/* Başlık çubuğundan aşağı sürükleyerek kapatma (iOS alt sayfa davranışı). */
function enableSheetDrag(handle) {
  let startY = 0, dy = 0, t0 = 0, active = false;
  handle.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1 || closeTimer) return;
    active = true; startY = e.touches[0].clientY; dy = 0; t0 = e.timeStamp; dlg.style.transition = 'none';
  }, { passive: true });
  handle.addEventListener('touchmove', (e) => {
    if (!active) return;
    dy = Math.max(0, e.touches[0].clientY - startY);
    dlg.style.transform = dy ? `translateY(${dy}px)` : '';
  }, { passive: true });
  const end = (e) => {
    if (!active) return;
    active = false; dlg.style.transition = '';
    const fast = dy > 24 && dy / Math.max(1, e.timeStamp - t0) > 0.55;
    if (dy > 120 || fast) closeDetail(); else dlg.style.transform = '';
  };
  handle.addEventListener('touchend', end);
  handle.addEventListener('touchcancel', end);
}
function closeDetailUI(after) {
  if (!state.detailId && (!dlg.open || closeTimer)) return null;
  flushNote(); flushNote = () => {};
  const id = state.detailId; state.detailId = null; state.detailFromApp = false;
  hideSheet(after);
  document.title = `${TAB_TITLES[state.tab]} — Kadro Takip`;
  return id;
}
function focusCard(id) {
  const root = views[state.tab];
  for (const el of root.querySelectorAll('[data-card-id]')) if (el.dataset.cardId === id) { $('.card-link', el)?.focus({ preventScroll: true }); return; }
  $('h1', root)?.focus({ preventScroll: true });
}
function closeDetail() {
  if (state.detailFromApp) history.back();
  else { history.replaceState(null, '', '#' + state.tab); route(); }
}
dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeDetail(); });
dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDetail(); });

/* ---------- Bildirim balonu (canlı bölge) ---------- */
const toastEl = $('#toast');
let toastTimer;
function announce(msg) {
  toastEl.textContent = '';
  requestAnimationFrame(() => { toastEl.textContent = msg; toastEl.classList.add('is-visible'); });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2800);
}

/* ---------- Görünüm ve yönlendirme ---------- */
const views = Object.fromEntries(TABS.map((t) => [t, $('#view-' + t)]));
/* Üst çubuk: büyük başlık çubuğun altına girince ortada küçük başlık belirir (iOS gezinme çubuğu). */
const navTitle = $('#navbar-title');
let scrollRaf = 0;
function syncScrolled() { scrollRaf = 0; document.documentElement.classList.toggle('is-scrolled', window.scrollY > 52); }
window.addEventListener('scroll', () => { if (!scrollRaf) scrollRaf = requestAnimationFrame(syncScrolled); }, { passive: true });
$('#nav-refresh')?.addEventListener('click', () => { if (!state.loading) loadData(); });
const RENDER = { bugun: renderBugun, ilanlar: renderIlanlar, basvurularim: renderBasvurularim, belgeler: renderBelgeler, ayarlar: renderAyarlar };
function renderCurrent() {
  const root = views[state.tab];
  if (state.tab === 'ilanlar') { renderIlanlar(root); return; }
  const keep = document.activeElement && root.contains(document.activeElement) ? document.activeElement.id : null;
  root.replaceChildren();
  RENDER[state.tab](root);
  if (keep) document.getElementById(keep)?.focus({ preventScroll: true });
}
function setTab(tab, { scroll = true } = {}) {
  const changed = tab !== state.tab;
  state.tab = tab;
  for (const t of TABS) views[t].hidden = t !== tab;
  for (const a of document.querySelectorAll('.nav-item')) { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  if (changed) { state.limit = PAGE_SIZE; ilanlarBuilt = false; }
  renderCurrent();
  if (navTitle) navTitle.textContent = TAB_TITLES[tab];
  if (!dlg.open) document.title = `${TAB_TITLES[tab]} — Kadro Takip`;
  if (changed && scroll) window.scrollTo(0, 0);
  syncScrolled();
}
function parseHash() {
  let hash = location.hash.replace(/^#\/?/, '');
  try { hash = decodeURIComponent(hash); } catch { /* olduğu gibi kullan */ }
  if (hash.startsWith('ilan/')) return { detail: hash.slice(5) };
  return { tab: TABS.includes(hash) ? hash : null };
}
function route() {
  const r = parseHash();
  if (r.detail) {
    if (!state.data && !itemOf(r.detail).snap) { state.pendingDetail = state.error ? null : r.detail; return; }
    openDetailUI(r.detail);
    return;
  }
  let closedId = null;
  closedId = closeDetailUI(() => { if (closedId) focusCard(closedId); });
  setTab(r.tab || state.tab);
  if (closedId && !dlg.open) focusCard(closedId);
}
window.addEventListener('hashchange', route);
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[data-tab], a[data-open]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  if (a.dataset.open) { state.detailFromApp = true; return; }
  e.preventDefault();
  if (a.dataset.tab === state.tab && !dlg.open) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  goTab(a.dataset.tab);
});

/* ---------- Başlangıç ---------- */
applyTheme();
{
  const r = parseHash();
  setTab(r.tab || 'bugun', { scroll: false });
  if (r.detail) state.pendingDetail = r.detail;
}
loadData();
window.addEventListener('online', () => { renderBanner(); loadData(); });
window.addEventListener('offline', renderBanner);
window.addEventListener('pagehide', () => flushNote());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushNote();
  else if (Date.now() - state.lastFetch > 10 * 60 * 1000 && !state.loading) loadData();
});
window.addEventListener('storage', (e) => {
  if (e.key !== STORE_KEY) return;
  try { store = cleanStore(JSON.parse(e.newValue)); applyTheme(); ilanlarBuilt = false; if (!dlg.open) renderCurrent(); } catch { /* yoksay */ }
});
if ('serviceWorker' in navigator && !new URLSearchParams(location.search).has('nosw')) {
  // Yeni sürüm devreye girince sayfayı bir kez yenile: güncel arayüz aynı açılışta görünsün
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true; flushNote(); location.reload();
  });
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
