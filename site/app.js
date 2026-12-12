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
  uygun: { label: 'Uygun', icon: 'checkCircle', cls: 'pill--ok' },
  incele: { label: 'İncele', icon: 'eye', cls: 'pill--warn' },
  uygun_degil: { label: 'Uygun değil', icon: 'minusCircle', cls: '' },
};
const SCOPES = { antalya: 'Antalya', ulusal: 'Türkiye geneli', diger: 'Diğer iller' };
const CHECKS = [
  ['okudum', 'İlanı okudum'], ['sartlar', 'Şartları sağlıyorum'], ['belgeler', 'Belgeleri hazırladım'],
  ['gonderdim', 'Başvuruyu gönderdim'], ['kaydettim', 'Başvuru belgesini kaydettim'],
];
// Özel sektör başvurusunun adımları farklıdır (belge yerine özgeçmiş, sonuç yerine geri dönüş)
const CHECKS_OZEL = [
  ['okudum', 'İlanı okudum'], ['sartlar', 'Şartları sağlıyorum'], ['cv', 'Özgeçmişimi güncelledim'],
  ['gonderdim', 'Başvuruyu gönderdim'], ['donus', 'Geri dönüş aldım'],
];
const CHECK_KEYS = [...new Set([...CHECKS, ...CHECKS_OZEL].map(([k]) => k))];
const SECTORS = { kamu: 'Kamu', ozel: 'Özel sektör' };
const FAMILY_ID = /^[a-z]{2,16}$/;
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
  { id: 'cv', title: 'Özgeçmiş (CV)', hint: 'Özel sektör başvurularında istenir. Güncel hâlini PDF olarak telefonunuzda tutun; iş sitelerindeki profilinizi de aynı bilgilerle doldurun.' },
  { id: 'foto', title: 'Vesikalık fotoğraf', hint: 'Son altı ayda çekilmiş olsun; dijital kopyasını da telefonunuzda saklayın.' },
  { id: 'saglik', title: 'Sağlık raporu (gerekirse)', hint: 'Çoğunlukla yerleştirme sonrasında istenir; önce ilandaki şartı kontrol edin.' },
];
const QUICK_LINKS = [
  ['Kariyer Kapısı', 'https://kariyerkapisi.gov.tr/isealim'], ['İŞKUR iş ilanları', 'https://esube.iskur.gov.tr/Istihdam/AcikIsIlanAra.aspx'],
  ['ÖSYM AİS', 'https://ais.osym.gov.tr/'], ['e-Devlet', EDEVLET],
  ['Kariyer.net', 'https://www.kariyer.net/is-ilanlari/antalya'], ['İşin Olsun', 'https://isinolsun.com/is-ilanlari/antalya'],
];

/* ---------- İkonlar (sabit, tek çizgi stili) ---------- */
const ICONS = {
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.5"/>',
  minusCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  alert: '<path d="M12 4 2.8 19.5a.6.6 0 0 0 .5.9h17.4a.6.6 0 0 0 .5-.9z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  house: '<path d="M4 11.2 12 4.5l8 6.7"/><path d="M6.2 9.8V19h11.6V9.8"/><path d="M10 19v-5h4v5"/>',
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
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5a6 6 0 0 1 12 0"/><path d="M16 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.2a6 6 0 0 1 3.5 5.3"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  dot: '<circle cx="12" cy="12" r="3"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>',
  cap: '<path d="m2.5 9.5 9.5-4.5 9.5 4.5-9.5 4.5z"/><path d="M6.5 11.6V16c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4.4"/><path d="M21.5 9.5v5"/>',
  landmark: '<path d="M3 9.5 12 4l9 5.5z"/><path d="M5.5 10v7M9.8 10v7M14.2 10v7M18.5 10v7"/><path d="M3.5 20h17M4.5 17h15"/>',
  building: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M9 8h1.5M13.5 8H15M9 12h1.5M13.5 12H15M10.5 20.5v-4h3v4"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z"/>',
  scale: '<path d="M12 4v16M7 20h10M5 7h14"/><path d="M5 7 2.5 13a2.7 2.7 0 0 0 5 0zM19 7l-2.5 6a2.7 2.7 0 0 0 5 0z"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
  cross: '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z"/>',
  car: '<path d="M5.3 10.8 6.8 7a2.3 2.3 0 0 1 2.1-1.5h6.2A2.3 2.3 0 0 1 17.2 7l1.5 3.8"/><rect x="3.5" y="10.8" width="17" height="6.2" rx="2.2"/><path d="M6.7 17v1.6M17.3 17v1.6M7 13.9h1.6M15.4 13.9H17"/>',
  sparkles: '<path d="M10 4.5 11.5 9l4.5 1.5-4.5 1.5L10 16.5 8.5 12 4 10.5 8.5 9z"/><path d="m17.5 14 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/><path d="m17.5 3.5.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z"/>',
  shield: '<path d="M12 3.5 5 6.2v5.2c0 4.4 2.9 7.7 7 9.1 4.1-1.4 7-4.7 7-9.1V6.2z"/><path d="m9 12 2.2 2.2 3.9-4.2"/>',
  chef: '<path d="M7.5 14.2A3.8 3.8 0 1 1 9 7a3.8 3.8 0 0 1 6 0 3.8 3.8 0 1 1 1.5 7.2"/><path d="M7.5 14.2V19a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-4.8M7.5 17h9"/>',
  keyboard: '<rect x="2.5" y="6.5" width="19" height="11" rx="2.6"/><path d="M6.2 10.2h.01M9.1 10.2h.01M12 10.2h.01M14.9 10.2h.01M17.8 10.2h.01M6.2 13.8h.01M17.8 13.8h.01M9.2 13.8h5.6"/>',
  wrench: '<path d="M20 7.2a4.2 4.2 0 0 1-5.6 4L7 18.6A1.8 1.8 0 0 1 4.4 16l7.4-7.4a4.2 4.2 0 0 1 5-5.4l-2.4 2.4.6 2.4 2.4.6 2.3-2.4c.2.3.3.6.3 1z"/>',
  hardhat: '<path d="M4.5 16.5v-1a7.5 7.5 0 0 1 15 0v1"/><path d="M2.8 16.5h18.4v1.6a1.2 1.2 0 0 1-1.2 1.2H4a1.2 1.2 0 0 1-1.2-1.2z"/><path d="M10 8.3v4.2M14 8.3v4.2"/>',
  leaf: '<path d="M5.5 18.5C5 10.5 10 5.5 19 5c.5 9-4.5 14-12.5 13.5z"/><path d="M5 19.5c2.5-4.5 5.5-7.5 9.5-9.5"/>',
  bolt: '<path d="M13.2 3 5.8 13.2h5.4L10.4 21l7.8-10.6h-5.6z"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7"/><path d="M3 12.5h18"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2.6"/><path d="M8.5 7.5h7"/><path d="M8.6 11.8h.01M12 11.8h.01M15.4 11.8h.01M8.6 14.8h.01M12 14.8h.01M15.4 14.8h.01M8.6 17.8h.01M12 17.8h.01M15.4 17.8h.01"/>',
  headset: '<path d="M4.5 14v-2a7.5 7.5 0 0 1 15 0v2"/><rect x="3" y="13" width="4.2" height="6.2" rx="1.7"/><rect x="16.8" y="13" width="4.2" height="6.2" rx="1.7"/><path d="M19 19.2v.4a2.4 2.4 0 0 1-2.4 2.4H13"/>',
  desk: '<path d="M4 17.5a8 8 0 0 1 16 0z"/><path d="M2.5 20.5h19M12 9.5V7M10 7h4"/>',
  clipboard: '<rect x="5" y="4.5" width="14" height="16.5" rx="2.2"/><path d="M9 4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6H9z"/><path d="m8.8 12.4 1.6 1.6 3-3.2M8.8 17h6.4"/>',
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
  if (n == null) return { kind: 'none', text: 'Tarih belirtilmemiş', date: '', days: null };
  const date = fmtShort.format(parseYmd(s));
  if (n < 0) return { kind: 'expired', text: 'Süresi geçti', date, days: n };
  if (n === 0) return { kind: 'urgent', text: 'Bugün son gün', date, days: n };
  if (n === 1) return { kind: 'urgent', text: 'Yarın son gün', date, days: n };
  if (n <= 3) return { kind: 'urgent', text: `Son ${n} gün`, date, days: n };
  if (n <= 7) return { kind: 'soon', text: `${n} gün kaldı`, date, days: n };
  return { kind: 'normal', text: `${n} gün kaldı`, date, days: n };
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
const DEFAULT_FILTERS = () => ({ konum: ['antalya', 'ulusal'], uygunluk: ['uygun', 'incele'], durum: [], sektor: [], alan: [], hideExpired: true });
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
    if (isObj(it.checks)) { item.checks = {}; for (const k of CHECK_KEYS) if (it.checks[k] === true) item.checks[k] = true; }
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
    if (Array.isArray(p.filters.sektor)) f.sektor = p.filters.sektor.filter((k) => SECTORS[k]);
    if (Array.isArray(p.filters.alan)) f.alan = p.filters.alan.filter((k) => typeof k === 'string' && FAMILY_ID.test(k)).slice(0, 12);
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

const FITS = new Set(['hedef', 'acik', 'kapali']);
const EDU = { ilk: 'İlköğretim', lise: 'Lise', onlisans: 'Önlisans', lisans: 'Lisans' };
const posInt = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : null; };
/** Aranan kadrolar: { name, count, level, fit, local, places } — fit: hedef (büro), acik (lise), kapali (önlisans/lisans) */
function normRoles(v) {
  const out = [];
  for (const r of Array.isArray(v) ? v : []) {
    if (!isObj(r) || !str(r.name)) continue;
    out.push({ name: str(r.name).slice(0, 90), count: posInt(r.count), level: EDU[r.level] ? r.level : null, fit: FITS.has(r.fit) ? r.fit : null, local: posInt(r.local), places: list(r.places).slice(0, 6) });
    if (out.length >= 40) break;
  }
  return out;
}
/** Özel sektör ilanının ilan metninden çıkarılmış şartları */
function normFacts(v) {
  const f = isObj(v) ? v : {};
  const age = Array.isArray(f.age) && f.age.length === 2 && f.age.every((n) => Number.isInteger(n) && n >= 15 && n <= 70) ? [f.age[0], f.age[1]] : null;
  return {
    district: str(f.district).slice(0, 40), work: str(f.work).slice(0, 40), model: str(f.model).slice(0, 40), branch: str(f.branch).slice(0, 70),
    edu: list(f.edu).filter((k) => EDU[k]), eduPref: f.eduPref === true,
    exp: f.exp === 'yok' || f.exp === 'var' ? f.exp : null, expYears: posInt(f.expYears),
    lang: list(f.lang).slice(0, 4), langPref: list(f.langPref).slice(0, 4), age,
    male: f.male === true, driving: f.driving === true, detail: f.detail === true, multiCity: f.multiCity === true,
    remote: f.remote === true, local: f.local !== false,
  };
}
function normListing(raw) {
  if (!isObj(raw)) return null;
  const id = str(raw.id);
  if (!id || BAD_KEYS.has(id)) return null;
  const sector = raw.sector === 'ozel' ? 'ozel' : 'kamu';
  const m = isObj(raw.match) ? raw.match : {};
  const cities = list(raw.cities);
  let scope = SCOPES[raw.scope] ? raw.scope : null;
  if (!scope) scope = cities.some((c) => fold(c) === 'antalya') ? 'antalya' : cities.length ? 'diger' : 'ulusal';
  const score = Number(m.score);
  return {
    id, raw, sector,
    family: FAMILY_ID.test(str(raw.family)) ? str(raw.family) : '',
    facts: sector === 'ozel' ? normFacts(raw.facts) : null,
    title: str(raw.title) || 'Başlıksız ilan',
    institution: str(raw.institution), source: str(raw.source), sourceName: str(raw.sourceName),
    url: safeUrl(raw.url), applyUrl: safeUrl(raw.applyUrl), officialUrl: safeUrl(raw.officialUrl),
    publishedAt: ymd(raw.publishedAt), firstSeen: ymd(raw.firstSeen), deadline: ymd(raw.deadline),
    cities, scope, positions: list(raw.positions), summary: str(raw.summary),
    roles: normRoles(raw.roles), rolesTotal: posInt(raw.rolesTotal), rolesNote: str(raw.rolesNote),
    headcount: posInt(raw.headcount), kind: str(raw.kind),
    level: LEVELS[m.level] ? m.level : 'incele',
    score: Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : 0,
    reasons: list(m.reasons), warnings: list(m.warnings), tags: list(raw.tags), isNew: raw.isNew === true,
  };
}
function normData(json) {
  const j = isObj(json) ? json : {};
  const byId = new Map();
  const families = (Array.isArray(j.families) ? j.families : []).filter(isObj)
    .map((f) => ({ id: str(f.id), label: str(f.label).slice(0, 40), short: (str(f.short) || str(f.label)).slice(0, 24) }))
    .filter((f) => FAMILY_ID.test(f.id) && f.label).slice(0, 12);
  const famLabel = new Map(families.map((f) => [f.id, f.label]));
  for (const raw of Array.isArray(j.listings) ? j.listings : []) {
    const l = normListing(raw);
    if (!l || byId.has(l.id)) continue;
    const extra = l.facts ? [l.facts.district, l.facts.branch, l.facts.work, 'özel sektör'] : ['kamu'];
    l.haystack = fold([l.title, l.institution, l.sourceName, l.summary, famLabel.get(l.family) || '', ...extra, ...l.positions, ...l.roles.map((r) => r.name), ...l.tags, ...l.cities].join(' '));
    byId.set(l.id, l);
  }
  const sources = (Array.isArray(j.sources) ? j.sources : []).filter(isObj).map((s) => ({
    name: str(s.name) || str(s.id) || 'Kaynak', url: safeUrl(s.url), ok: s.ok === true, sector: s.sector === 'ozel' ? 'ozel' : 'kamu',
    count: Number.isFinite(Number(s.count)) ? Number(s.count) : 0, error: str(s.error),
    cachedAt: /^\d{4}-\d{2}-\d{2}$/.test(s.cachedAt) ? s.cachedAt : null, // site yanıt vermedi, bu tarihli tarama kullanıldı
  }));
  const gen = j.generatedAt ? new Date(j.generatedAt) : null;
  return { generatedAt: gen && !Number.isNaN(gen.getTime()) ? gen : null, profile: isObj(j.profile) ? j.profile : null, sources, families, listings: [...byId.values()], byId };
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
  return h('span', { class: `pill ${L.cls}` }, icon(L.icon, 'icon--sm'), L.label);
}
/* Halka: kalan süreyi ya da ilerlemeyi gösterir (0–1). Yalnızca sayılardan üretilir. */
const RING_C = 2 * Math.PI * 15;
function ring(frac, cls = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 36 36');
  svg.setAttribute('class', ('ring ' + cls).trim());
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = '<circle class="ring-track" cx="18" cy="18" r="15"/><circle class="ring-value" cx="18" cy="18" r="15" transform="rotate(-90 18 18)"/>';
  setRing(svg, frac);
  return svg;
}
function setRing(svg, frac) {
  const f = Math.max(0, Math.min(1, Number(frac) || 0));
  svg.querySelector('.ring-value').setAttribute('stroke-dasharray', `${(RING_C * f).toFixed(1)} ${RING_C.toFixed(1)}`);
}
/* Kurum türüne göre simge ve renk */
function instType(name) {
  const f = fold(name);
  if (/osym|olcme secme/.test(f)) return ['doc', 'orange'];
  if (/universite|rektorlu|fakulte|enstitu/.test(f)) return ['cap', 'indigo'];
  if (/adalet|adliye|mahkeme|hakimler|yargitay|danistay|icra/.test(f)) return ['scale', 'purple'];
  if (/hastane|saglik|tip merkezi/.test(f)) return ['cross', 'red'];
  if (/sydv|sosyal yardimlasma|vakfi|vakif/.test(f)) return ['heart', 'pink'];
  if (/belediye/.test(f)) return ['building', 'teal'];
  if (/bakanlig|baskanlig|mudurlu|kurumu|kurulu|valili|kaymakamlig/.test(f)) return ['landmark', 'blue'];
  // İlan kaynakları (Ayarlar > Kaynaklar)
  if (/ilan\.gov/.test(f)) return ['landmark', 'blue'];
  if (/kariyer kapisi/.test(f)) return ['briefcase', 'indigo'];
  if (/memurlar/.test(f)) return ['users', 'purple'];
  if (/isin olsa/.test(f)) return ['search', 'teal'];
  if (/kariyer\.net/.test(f)) return ['briefcase', 'purple'];
  if (/isin olsun/.test(f)) return ['users', 'orange'];
  if (/secretcv/.test(f)) return ['doc', 'pink'];
  if (/eleman\.net/.test(f)) return ['user', 'green'];
  if (/kpss haber/.test(f)) return ['bell', 'pink'];
  if (/elle eklenen/.test(f)) return ['star', 'green'];
  return ['briefcase', 'gray'];
}
function glyph(name, cls = '') {
  const [ic, tone] = instType(name);
  return h('span', { class: `glyph glyph--${tone} ${cls}`.trim(), 'aria-hidden': 'true' }, icon(ic));
}
/* Kartta kurum adı ayrı satırda durur; başlıktaki tekrarını ayıklar. */
function display(l) {
  if (l.sector === 'ozel') return { inst: l.institution || 'Firma belirtilmemiş', title: l.title };
  let inst = l.institution;
  if (!inst) {
    const m = /^(.{4,70}?)\s+(?:(?:geçici|sürekli|daimi)\s+)?\d{1,5}\s+\p{L}/iu.exec(l.title);
    if (m) inst = m[1];
  }
  let title = l.title;
  if (inst) {
    const iw = inst.split(' – ')[0].split(/\s+/), tw = l.title.split(/\s+/);
    if (iw.length < tw.length && iw.every((w, i) => fold(w) === fold(tw[i]))) {
      const rest = tw.slice(iw.length).join(' ').replace(/^[-–—:·\s]+/, '');
      if (rest.length >= 8) title = rest.charAt(0).toLocaleUpperCase('tr-TR') + rest.slice(1);
    }
  }
  return { inst: inst || l.sourceName || 'Kurum belirtilmemiş', title };
}
const homeCity = () => list(state.data?.profile?.iller)[0] || 'Antalya';
const mineRoles = (l) => l.roles.filter((r) => r.fit === 'hedef' || r.fit === 'acik');
const ROLE_SR = { hedef: 'Hedef kadro: ', acik: 'Lise mezununa açık: ', kapali: 'Önlisans ya da lisans ister: ' };
/* Kadro türü: simge + renk. Ad, Türkçe harfleri sadeleştirilmiş (fold) metinle eşleştirilir; ilk uyan kazanır. */
const JOBS = [
  [/tibbi sekreter|saglik|hemsire|hasta|eczane|laborant|hekim|doktor|veteriner/, 'cross', 'red'],
  [/zabit|mubasir|icra|infaz|avukat|hukuk/, 'scale', 'purple'],
  [/guvenlik|koruma|bekci|muhafaza|gardiyan|zabita|itfaiye/, 'shield', 'indigo'],
  [/ogretmen|egitmen|ogretici/, 'cap', 'indigo'],
  [/buro|katip|katib|sekreter|memur|veri hazirlama|santral|tahsildar|ambar|bilgisayar islet/, 'keyboard', 'purple'],
  [/sofor|surucu|operator/, 'car', 'blue'],
  [/temizlik|hizmetli|bulasik|camasir/, 'sparkles', 'teal'],
  [/asci|mutfak|garson|kasap|firin/, 'chef', 'orange'],
  [/elektrik|elektronik/, 'bolt', 'amber'],
  [/teknisyen|tekniker|muhendis|mimar|tesisat|kalorifer|bakim|onarim|usta|kaynak|marangoz|boya/, 'wrench', 'slate'],
  [/bahce|bahcivan|peyzaj|ziraat|biolog|biyolog/, 'leaf', 'green'],
  [/isci|beden|vasifsiz/, 'hardhat', 'amber'],
];
function jobType(name) {
  const f = fold(name);
  for (const [re, ic, tone] of JOBS) if (re.test(f)) return [ic, tone];
  return ['briefcase', 'blue'];
}
function jobGlyph(name) {
  const [ic, tone] = jobType(name);
  return h('span', { class: `jg tone--${tone}`, 'aria-hidden': 'true' }, icon(ic));
}
const lockGlyph = () => h('span', { class: 'jg jg--off', 'aria-hidden': 'true' }, icon('lock'));
const capFirst = (s) => (s ? s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) : '');

/* ---------- Özel sektör ilanları ---------- */
const isOzel = (l) => l.sector === 'ozel';
/* İş alanına göre simge ve renk */
const FAMILY_STYLE = {
  saglik: ['cross', 'red'], muhasebe: ['calc', 'green'], ik: ['users', 'pink'], resepsiyon: ['desk', 'orange'],
  musteri: ['headset', 'teal'], ofis: ['keyboard', 'purple'], operasyon: ['clipboard', 'indigo'], asistan: ['briefcase', 'blue'],
  evden: ['house', 'amber'],
};
const FAMILY_ORDER = ['evden', 'ofis', 'asistan', 'saglik', 'muhasebe', 'resepsiyon', 'musteri', 'ik', 'operasyon'];
// Otomatik taranamayan siteler için arama bağlantıları: [aranacak söz, Kariyer.net adres parçası]
const SITE_SEARCH = {
  '': ['ofis elemanı', 'ofis+elemani'], ofis: ['ofis elemanı', 'ofis+elemani'], asistan: ['sekreter', 'sekreter'],
  saglik: ['tıbbi sekreter', 'tibbi+sekreter'], muhasebe: ['muhasebe elemanı', 'muhasebe+elemani'], resepsiyon: ['resepsiyonist', 'resepsiyonist'],
  evden: ['evden çalışma müşteri temsilcisi', 'musteri+temsilcisi'], musteri: ['müşteri temsilcisi', 'musteri+temsilcisi'], ik: ['insan kaynakları', 'insan+kaynaklari+elemani'], operasyon: ['veri giriş', 'buro+elemani'],
};
const siteSearch = (fam) => {
  const [term, slug] = SITE_SEARCH[fam] || SITE_SEARCH[''];
  return [
    ['Kariyer.net', `https://www.kariyer.net/is-ilanlari/antalya-${slug}`],
    ['Indeed', `https://tr.indeed.com/jobs?q=${encodeURIComponent(term)}&l=Antalya`],
    ['İŞKUR', 'https://esube.iskur.gov.tr/Istihdam/AcikIsIlanAra.aspx'],
  ];
};
const familyStyle = (id) => FAMILY_STYLE[id] || ['briefcase', 'slate'];
function familyName(id, short = false) {
  const f = (state.data?.families || []).find((x) => x.id === id);
  return f ? (short ? f.short : f.label) : '';
}
function famGlyph(id, cls = '') {
  const [ic, tone] = familyStyle(id);
  return h('span', { class: `glyph glyph--tone tone--${tone} ${cls}`.trim(), 'aria-hidden': 'true' }, icon(ic));
}
const tidyCase = (s) => capFirst(str(s).toLocaleLowerCase('tr-TR'));
const minEdu = (f) => ['ilk', 'lise', 'onlisans', 'lisans'].find((k) => f.edu.includes(k)) || null;
/* "3 gün önce" — ilanın yayın tarihi */
function postedText(l) {
  const left = daysLeft(l.publishedAt);
  if (left == null) return '';
  const n = Math.max(0, -left);
  if (n === 0) return 'Bugün';
  if (n === 1) return 'Dün';
  return n <= 44 ? `${n} gün önce` : `${Math.round(n / 30)} ay önce`;
}
/* Kartta küçük etiketler: öğrenim, deneyim, dil, çalışma şekli. [ton, metin] */
function factChips(l, max = 4) {
  const f = l.facts, out = [];
  if (!f) return out;
  const min = minEdu(f);
  if (min === 'ilk' || min === 'lise') out.push(['ok', `${EDU[min]} yeterli`]);
  else if (min) out.push(['warn', `En az ${EDU[min].toLocaleLowerCase('tr-TR')}`]);
  if (f.exp === 'yok') out.push(['ok', 'Deneyim şartı yok']);
  else if (f.exp === 'var') out.push(['warn', f.expYears ? `${f.expYears}+ yıl deneyim` : 'Deneyim isteniyor']);
  for (const lang of f.lang) out.push(['warn', lang]);
  if (f.work) out.push(['', tidyCase(f.work)]);
  if (f.model && !/is yerinde/.test(fold(f.model))) out.push(['', tidyCase(f.model)]);
  if (!f.detail) out.push(['', 'Şartlar ilanda']);
  return out.slice(0, max);
}
const ozelPlace = (l) => (l.facts && l.facts.remote ? 'Evden çalışma' : l.facts && l.facts.district ? `${l.facts.district}, ${homeCity()}` : homeCity());
/* Ana sayfadaki özel sektör kartı: iş, firma, ilçe ve en önemli şart */
function jobTile(l, i = 0) {
  const [ic, tone] = familyStyle(l.family), f = l.facts, n = daysLeft(l.deadline);
  const isNew = l.isNew && itemOf(l.id).seen !== true;
  const posted = postedText(l);
  // Üst satır dar: yalnızca "Uygun" rozeti ya da yaklaşan son gün. Yayın tarihi başlığın üstündeki küçük satırda durur.
  const due = n != null && n >= 0
    ? h('span', { class: 'rt-due' + (n <= 3 ? ' rt-due--urgent' : '') }, icon('clock', 'icon--xs'), n === 0 ? 'Bugün' : n === 1 ? 'Yarın' : `${n} gün`, h('span', { class: 'sr-only' }, n > 1 ? ' kaldı' : ' son gün'))
    : null;
  const flag = l.level === 'uygun' && !due ? h('span', { class: 'rt-flag' }, icon('checkCircle', 'icon--xs'), 'Uygun') : null;
  const over = due && l.level === 'uygun' ? 'Uygun' : posted === 'Bugün' || posted === 'Dün' ? `${posted} yayınlandı` : posted;
  const key = f && factChips(l, 1)[0];
  const el = h('a', { class: `rt tone--${tone}${isNew ? ' is-new' : ''}`, href: '#ilan/' + encodeURIComponent(l.id), 'data-open': l.id },
    icon(ic, 'rt-bg'),
    h('span', { class: 'rt-top' }, h('span', { class: 'rt-glyph', 'aria-hidden': 'true' }, icon(ic)), flag, due),
    over ? h('span', { class: 'rt-over' }, over) : null,
    h('span', { class: 'rt-name' }, l.title),
    h('span', { class: 'rt-inst' }, l.institution || 'Firma belirtilmemiş'),
    h('span', { class: 'rt-foot' }, key ? h('span', { class: 'rt-count' }, key[1]) : null,
      h('span', { class: 'rt-loc rt-loc--soft' }, icon(f && f.remote ? 'house' : 'pin', 'icon--xs'), f && f.remote ? 'Evden' : (f && f.district) || homeCity())),
    isNew ? h('span', { class: 'sr-only' }, ' Yeni ilan.') : null);
  el.style.setProperty('--i', String(Math.min(i, 9)));
  return el;
}
/* "Destek Personeli (Şoför)" → asıl ad "Şoför", üst satır "Destek Personeli". */
function splitRole(name) {
  const m = /^(.+?)\s*\(([^()]+)\)\s*$/.exec(name);
  if (!m) return { main: name, over: '' };
  const base = m[1].trim(), par = m[2].trim();
  if (/^(kadin|erkek)$/.test(fold(par))) return { main: base, over: par };
  if (/^(destek personeli|surekli isci|gecici isci|isci|personel|sozlesmeli personel)$/.test(fold(base))) return { main: capFirst(par), over: base };
  return { main: base, over: par };
}
function openDetail(id) { state.detailFromApp = true; location.hash = '#ilan/' + encodeURIComponent(id); }

/* Ayrıntı sayfasındaki kadro satırı */
function roleRow(r, full = false) {
  const closed = r.fit === 'kapali';
  const meta = [r.level ? EDU[r.level] : '', r.count ? `${r.count} kişi` : ''].filter(Boolean).join(' · ');
  let local = null;
  if (r.local && !closed) {
    const city = homeCity();
    const places = full ? r.places.filter((p) => fold(p) !== fold(city)) : [];
    local = h('span', { class: 'role-local' }, `${city} ${r.local}`, places.length ? ` (${places.join(', ')})` : '');
  }
  return h('li', { class: `role role--${r.fit || 'none'}` }, closed ? lockGlyph() : jobGlyph(r.name),
    h('span', { class: 'role-body' }, r.fit ? h('span', { class: 'sr-only' }, ROLE_SR[r.fit]) : null,
      h('span', { class: 'role-name' }, r.name),
      meta || local ? h('span', { class: 'role-meta' }, meta, meta && local ? ' · ' : '', local) : null),
    r.fit === 'hedef' ? h('span', { class: 'pill pill--ok pill--plain' }, 'Hedef') : null);
}
const OFFICE_NAME_RE = /buro|katip|katib|sekreter|memur|veri|santral|mubasir/;
/* Kadroları kullanıcı açısından sıralar: başvurabilecekleri, belirsizler, sonra kapalılar (büro olanlar önde). */
function orderedRoles(l) {
  const closed = l.roles.filter((r) => r.fit === 'kapali').sort((a, b) => OFFICE_NAME_RE.test(fold(b.name)) - OFFICE_NAME_RE.test(fold(a.name)));
  return [...mineRoles(l), ...l.roles.filter((r) => !r.fit), ...closed];
}
function rolesLabel(l) {
  const structured = l.roles.some((r) => r.fit === 'acik' || r.fit === 'kapali');
  const mine = mineRoles(l).length;
  if (structured) return mine ? { text: `Lise mezununa açık ${mine} kadro`, ok: true } : { text: 'Lise düzeyinde kadro yok', ok: false };
  return { text: 'Aranan kadrolar', ok: false };
}
/* İlan kartındaki küçük kadro kartı */
function miniRole(r) {
  const closed = r.fit === 'kapali', s = splitRole(r.name);
  const meta = [s.over, closed && r.level ? EDU[r.level] : '', r.count ? `${r.count} kişi` : ''].filter(Boolean).join(' · ');
  return h('li', { class: 'mini' + (closed ? ' mini--closed' : '') },
    h('span', { class: 'mini-top' }, closed ? lockGlyph() : jobGlyph(r.name),
      r.local && !closed ? h('span', { class: 'mini-loc' }, `${homeCity()} ${r.local}`) : null),
    h('span', { class: 'mini-name' }, r.fit ? h('span', { class: 'sr-only' }, ROLE_SR[r.fit]) : null, s.main),
    meta ? h('span', { class: 'mini-meta' }, meta) : null);
}
/* İlan kartında kadrolar: yana kaydırılan küçük kartlar. Dokununca ilan açılır. */
function kadroStrip(l, max = 8) {
  const total = l.headcount ? h('span', { class: 'roles-total' }, icon('users', 'icon--xs'), `${l.headcount} kişi`) : null;
  const head = (label) => h('div', { class: 'roles-head' }, h('span', { class: 'roles-label' + (label.ok ? ' roles-label--ok' : '') }, label.text), total);
  if (!l.roles.length) {
    const note = l.rolesNote || (l.kind ? `${capFirst(l.kind)} alımı. Unvanlar ilan metninde.` : '');
    if (!note && !total) return null;
    return h('div', { class: 'roles' }, head({ text: 'Aranan kadrolar', ok: false }), note ? h('p', { class: 'roles-note' }, note) : null);
  }
  const shown = orderedRoles(l).slice(0, max);
  const rest = Math.max(l.rolesTotal || 0, l.roles.length) - shown.length;
  return h('div', { class: 'kadro' }, head(rolesLabel(l)),
    h('ul', { class: 'minis', onclick: () => openDetail(l.id) }, shown.map(miniRole),
      rest > 0 ? h('li', { class: 'mini mini--more' }, `+${rest}`, h('span', null, 'kadro daha')) : null));
}

/* ---------- Ana sayfa: kadro kartları ---------- */
/* Her açık kadro ayrı bir kart olur; kadrosu belli olmayan ilan tek kartla temsil edilir.
 * Sıra: hedef (büro) kadrolar ve tam uygun ilanlar, Antalya kontenjanı olanlar, yeri belirsizler, başka illerdekiler. */
function roleEntries(listings) {
  const out = [];
  for (const l of listings) {
    if (!l.roles.length) { out.push({ l, r: null, away: false, rank: l.level === 'uygun' ? 0 : 3 }); continue; }
    const hasLocal = l.roles.some((r) => r.local);
    for (const r of l.roles) {
      if (r.fit === 'kapali') continue;
      out.push({ l, r, away: hasLocal && !r.local, rank: r.fit === 'hedef' ? 0 : r.local ? 1 : hasLocal ? 4 : 2 });
    }
  }
  const cnt = (e) => (e.r && e.r.count) || 0;
  return out.sort((a, b) => a.rank - b.rank || cmpDeadline(a.l, b.l) || cnt(b) - cnt(a));
}
const isWideTile = (e) => (e.r ? e.r.fit === 'hedef' : e.l.level === 'uygun');
function roleTile(e, i = 0) {
  const { l, r } = e, v = display(l), wide = isWideTile(e), n = daysLeft(l.deadline);
  let ic, tone, over = '', main, sub, count;
  if (r) {
    [ic, tone] = jobType(r.name);
    const s = splitRole(r.name);
    main = s.main; over = s.over; sub = v.inst; count = r.count;
  } else {
    [ic, tone] = instType(v.inst);
    if (tone === 'gray') tone = 'slate';
    count = l.headcount;
    if (wide) { over = v.inst; main = v.title; sub = l.rolesNote; } else { main = l.kind ? capFirst(l.kind) : v.title; sub = v.inst; }
  }
  const due = n == null || n < 0 ? null : h('span', { class: 'rt-due' + (n <= 3 ? ' rt-due--urgent' : '') }, icon('clock', 'icon--xs'),
    n === 0 ? 'Bugün' : n === 1 ? 'Yarın' : `${n} gün`, h('span', { class: 'sr-only' }, n > 1 ? ' kaldı' : ' son gün'));
  const flag = r && r.fit === 'hedef' ? h('span', { class: 'rt-flag' }, icon('star', 'icon--xs'), 'Hedef')
    : !r && wide ? h('span', { class: 'rt-flag' }, icon('checkCircle', 'icon--xs'), 'Uygun') : null;
  const loc = r && r.local ? h('span', { class: 'rt-loc' }, icon('pin', 'icon--xs'), `${homeCity()} · ${r.local}`, h('span', { class: 'sr-only' }, ' kontenjan'))
    : e.away ? h('span', { class: 'rt-loc rt-loc--away' }, 'Diğer iller')
      : h('span', { class: 'rt-loc rt-loc--soft' }, icon('pin', 'icon--xs'), locText(l));
  const isNew = l.isNew && itemOf(l.id).seen !== true;
  const countEl = count ? h('span', { class: 'rt-count' }, h('b', null, String(count)), 'kişi') : r && r.level ? h('span', { class: 'rt-count' }, EDU[r.level]) : null;
  const inTop = wide && !countEl;
  const el = h('a', { class: `rt tone--${tone}${wide ? ' rt--wide' : ''}${isNew ? ' is-new' : ''}`, href: '#ilan/' + encodeURIComponent(l.id), 'data-open': l.id },
    icon(ic, 'rt-bg'),
    h('span', { class: 'rt-top' }, h('span', { class: 'rt-glyph', 'aria-hidden': 'true' }, icon(ic)), flag, inTop ? loc : null, due),
    over ? h('span', { class: 'rt-over' }, over) : null,
    h('span', { class: 'rt-name' }, main),
    sub ? h('span', { class: 'rt-inst' }, sub) : null,
    inTop ? null : h('span', { class: 'rt-foot' }, countEl, loc),
    isNew ? h('span', { class: 'sr-only' }, ' Yeni ilan.') : null);
  el.style.setProperty('--i', String(Math.min(i, 9)));
  return el;
}
function locText(l) {
  if (l.scope === 'antalya') return 'Antalya';
  if (l.scope === 'ulusal') return 'Türkiye geneli';
  return l.cities.length ? l.cities[0] + (l.cities.length > 1 ? ` +${l.cities.length - 1}` : '') : 'Diğer iller';
}
function statusChip(id) {
  const st = statusOf(id), it = itemOf(id);
  const extra = st === 'basvurdum' && it.appliedAt ? ` · ${fmtYmd(it.appliedAt, fmtShort)}` : '';
  return h('span', { class: 'pill pill--accent pill--plain' }, STATUS_LABEL[st] + extra);
}
function deadlineEl(info) {
  const frac = info.days == null || info.days < 0 ? 0 : Math.max(0.07, Math.min(1, info.days / 14));
  return h('span', { class: `deadline deadline--${info.kind}` }, ring(frac),
    h('span', { class: 'deadline-text' }, info.text), info.date ? h('span', { class: 'deadline-date' }, '· ' + info.date) : null);
}
const shortSource = (l) => l.sourceName.replace(/\s*\(.*\)\s*$/, '');
/* Son başvuru tarihi olmayan özel sektör ilanında yayın tarihi gösterilir */
function postedEl(l) {
  const t = postedText(l);
  return h('span', { class: 'deadline deadline--posted' }, icon('clock', 'icon--sm'),
    h('span', { class: 'deadline-text' }, t ? `${t} yayınlandı` : 'Açık ilan'));
}
function card(l) {
  const st = statusOf(l.id), info = deadlineInfo(l.deadline), seen = itemOf(l.id).seen === true, v = display(l), oz = isOzel(l);
  const chips = oz ? factChips(l) : [];
  const middle = !oz ? kadroStrip(l)
    : chips.length ? h('ul', { class: 'jchips' }, chips.map(([tone, text]) => h('li', { class: 'jchip' + (tone ? ` jchip--${tone}` : '') }, text))) : null;
  return h('article', { class: `card card--${l.level}${st === 'ilgilenmiyorum' ? ' card--dim' : ''}`, 'data-card-id': l.id },
    h('div', { class: 'card-head' }, oz ? famGlyph(l.family) : glyph(v.inst),
      h('div', { class: 'card-headtext' }, h('span', { class: 'card-inst' }, v.inst),
        h('span', { class: 'card-sub' }, icon('pin', 'icon--xs'), h('span', null, [oz ? ozelPlace(l) : locText(l), shortSource(l)].filter(Boolean).join(' · ')))),
      l.isNew ? h('span', { class: 'new-pill' + (seen ? ' is-seen' : '') }, 'Yeni') : null),
    h('h3', { class: 'card-title' }, h('a', { class: 'card-link', href: '#ilan/' + encodeURIComponent(l.id), 'data-open': l.id }, v.title)),
    middle,
    h('div', { class: 'card-foot' }, oz && !l.deadline ? postedEl(l) : deadlineEl(info),
      h('span', { class: 'card-pills' }, st !== 'yeni' ? statusChip(l.id) : matchBadge(l.level))));
}
/* Süresi dolanlar şeridindeki küçük kart: kalan gün öne çıkar. */
function railCard(l) {
  const n = daysLeft(l.deadline), v = display(l), mine = mineRoles(l);
  const big = n === 0 ? 'Bugün' : n === 1 ? 'Yarın' : String(n);
  const role = mine.length ? mine.slice(0, 2).map((r) => r.name).join(', ') : l.roles.length ? l.roles[0].name : l.kind;
  return h('article', { class: 'rail-card', 'data-card-id': l.id },
    h('div', { class: 'rail-top' },
      h('span', { class: 'rail-days' }, h('span', { class: 'rail-num' }, big), h('span', { class: 'rail-unit' }, n > 1 ? 'gün kaldı' : 'son gün')),
      isOzel(l) ? famGlyph(l.family) : glyph(v.inst)),
    h('span', { class: 'rail-inst' }, v.inst),
    h('h3', { class: 'rail-title' }, h('a', { class: 'card-link', href: '#ilan/' + encodeURIComponent(l.id), 'data-open': l.id }, v.title)),
    role ? h('p', { class: 'rail-role' }, mine.length ? icon('checkCircle', 'icon--sm') : null, h('span', null, role)) : null);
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
  if (!state.data) { root.append(viewHead('bugun', greeting(now), fmtFull.format(now)), loadingOrError()); return; }
  const d = state.data, all = d.listings;
  const live = (l) => statusOf(l.id) !== 'ilgilenmiyorum';
  // Yeni ilanlarda kamu önce gelir: sayıları az, başvuru süreleri kısadır
  const fresh = all.filter((l) => l.isNew && isRelevant(l) && !isExpired(l) && live(l)).sort((a, b) => isOzel(a) - isOzel(b) || byScore(a, b));
  const closing = all.filter((l) => {
    const n = daysLeft(l.deadline), st = statusOf(l.id);
    return n != null && n >= 0 && n <= 3 && (isRelevant(l) || st === 'inceliyorum') && !APPLIED.has(st) && live(l);
  }).sort(cmpDeadline);
  const appliedCount = Object.keys(store.items).filter((id) => APPLIED.has(statusOf(id))).length;
  const open = all.filter((l) => isRelevant(l) && !isExpired(l) && live(l));
  const openKamu = open.filter((l) => !isOzel(l)), openOzel = open.filter(isOzel);
  const entries = roleEntries(openKamu);
  const nKadro = entries.filter((e) => e.r).length;

  // Başlık: tek cümlelik özet
  const kamuText = nKadro ? `${nKadro} kadro` : openKamu.length ? `${openKamu.length} ilan` : '';
  const lead = kamuText && openOzel.length ? `Kamuda ${kamuText}, özel sektörde ${openOzel.length} ilan açık.`
    : kamuText ? `Kamuda size uygun olabilecek ${kamuText} var.`
      : openOzel.length ? `Özel sektörde ${openOzel.length} açık ilan var.` : 'Bugün açık ilan yok.';
  root.append(viewHead('bugun', greeting(now), fmtFull.format(now), lead));

  const jump = (id) => () => { const el = document.getElementById(id); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.querySelector('h2')?.focus({ preventScroll: true }); } };
  const quick = (num, label, tone, onclick) => h('button', { class: 'quick-cell' + (num ? ` is-${tone}` : ''), type: 'button', onclick },
    h('span', { class: 'quick-num' }, String(num)), h('span', { class: 'quick-cap' }, label));
  root.append(h('div', { class: 'quick' },
    quick(fresh.length, 'Yeni ilan', 'tint', jump('sec-yeni')),
    quick(closing.length, 'Süresi doluyor', 'red', jump(closing.length ? 'sec-yaklasan' : 'sec-yeni')),
    quick(appliedCount, 'Başvurdum', 'green', () => goTab('basvurularim'))));
  if (d.generatedAt && (Date.now() - d.generatedAt.getTime()) / 36e5 > STALE_HOURS) {
    root.append(h('p', { class: 'notice notice--warn' }, icon('info'),
      h('span', null, 'Liste bir süredir güncellenmedi. Önemli bir ilanı kaçırmamak için bugün resmî siteleri de kontrol etmenizde fayda var.')));
  }

  const section = (id, title, count, body, more) => h('section', { class: 'section', id, 'aria-labelledby': id + '-h' },
    h('div', { class: 'section-head' }, h('h2', { id: id + '-h', tabindex: '-1' }, title, count ? h('span', { class: 'count' }, String(count)) : null), more || null), body);

  // Kadro kartları: ilk ekranda hangi işlerin arandığı görünür
  if (entries.length) {
    const limit = state.allTiles ? entries.length : Math.min(entries.length, entries.slice(0, 6).some(isWideTile) ? 7 : 6);
    const grid = h('div', { class: 'rt-grid' }, entries.slice(0, limit).map(roleTile));
    const more = entries.length > limit ? h('button', { class: 'btn btn--secondary btn--block rt-more', type: 'button' }, `${entries.length - limit} kadro daha göster`) : null;
    if (more) more.addEventListener('click', () => {
      state.allTiles = true;
      grid.append(...entries.slice(limit).map((e, i) => roleTile(e, i)));
      more.remove();
      announce(`${entries.length} kadro gösteriliyor`);
    });
    const stamp = d.generatedAt ? h('span', { class: 'stamp' }, icon('clock', 'icon--xs'), h('span', { class: 'sr-only' }, 'Son güncelleme: '), relTime(d.generatedAt)) : null;
    root.append(section('sec-kadro', 'Kamu kadroları', 0, h('div', null, grid, more), stamp));
  }

  // Özel sektör: iş alanı seçilir, o alandaki ilanlar kart olarak görünür
  const showAll = (filters, sort) => () => {
    store.prefs.filters = { ...DEFAULT_FILTERS(), ...filters };
    if (sort) store.prefs.sort = sort;
    state.query = ''; state.limit = PAGE_SIZE; ilanlarBuilt = false; saveStore(); goTab('ilanlar');
  };
  const moreLink = (label, onclick) => h('button', { class: 'link-more', type: 'button', onclick }, label, icon('chevronRight', 'icon--sm'));
  if (openOzel.length) {
    const byFresh = (a, b) => (a.level === 'uygun' ? 0 : 1) - (b.level === 'uygun' ? 0 : 1) || (b.publishedAt || '').localeCompare(a.publishedAt || '') || b.score - a.score;
    // Önce büro yönetimi mezununun doğrudan hedefi olan alanlar
    const order = (id) => { const i = FAMILY_ORDER.indexOf(id); return i < 0 ? 99 : i; };
    const fams = d.families.map((f) => ({ ...f, items: openOzel.filter((l) => l.family === f.id).sort(byFresh) }))
      .filter((f) => f.items.length).sort((a, b) => order(a.id) - order(b.id));
    if (!fams.some((f) => f.id === state.homeFam)) state.homeFam = '';
    // "Tümü": her alandan sırayla birer ilan alınır ki ilk bakışta iş çeşitleri görünsün
    const mixed = [];
    for (let i = 0; mixed.length < openOzel.length; i++) for (const f of fams) if (f.items[i]) mixed.push(f.items[i]);
    const perPage = window.matchMedia('(min-width: 760px)').matches ? 8 : 6;
    const grid = h('div', { class: 'rt-grid' });
    const allBtn = h('button', { class: 'btn btn--secondary btn--block rt-more', type: 'button' });
    const chipRow = h('div', { class: 'fam-row', role: 'group', 'aria-label': 'İş alanı' });
    const sites = h('p', { class: 'xsites' });
    const paint = () => {
      const fam = fams.find((f) => f.id === state.homeFam);
      const items = fam ? fam.items : mixed;
      grid.replaceChildren(...items.slice(0, perPage).map(jobTile));
      allBtn.textContent = fam ? `${fam.short} ilanlarının tümü (${items.length})` : `Özel sektör ilanlarının tümü (${items.length})`;
      allBtn.onclick = showAll({ sektor: ['ozel'], alan: fam ? [fam.id] : [] });
      sites.replaceChildren(h('span', null, 'Başka sitelerde ara:'), ...siteSearch(state.homeFam).map(([name, url]) =>
        extLink(url, 'xsite', name, icon('external', 'icon--xs'), h('span', { class: 'sr-only' }, ' (yeni sekmede açılır)'))));
      for (const b of chipRow.children) b.setAttribute('aria-pressed', String(b.dataset.fam === state.homeFam));
    };
    const famChip = (id, label, count) => h('button', { class: 'fam', type: 'button', 'data-fam': id, 'aria-pressed': 'false',
      onclick: () => { state.homeFam = id; paint(); announce(`${label}: ${count} ilan`); } }, label, h('span', { class: 'fam-n' }, String(count)));
    chipRow.append(famChip('', 'Tümü', openOzel.length), ...fams.map((f) => famChip(f.id, f.short, f.items.length)));
    paint();
    const nFit = openOzel.filter((l) => l.level === 'uygun').length;
    root.append(section('sec-ozel', 'Özel sektör', openOzel.length, h('div', null,
      h('p', { class: 'sec-lead' }, nFit ? `${nFit} ilanın şartları profilinize uyuyor; diğerlerinde bakılması gereken bir şart var.` : 'İlanların şartlarına tek tek bakmanız gerekiyor.'),
      chipRow, grid, allBtn, sites)));
  }

  if (closing.length) root.append(section('sec-yaklasan', 'Süresi dolmak üzere', closing.length, h('div', { class: 'rail' }, closing.map(railCard))));
  const FRESH_MAX = 6;
  root.append(section('sec-yeni', 'Yeni ilanlar', fresh.length, fresh.length ? cardGrid(fresh.slice(0, FRESH_MAX))
    : emptyBox('inbox', 'Bugün yeni uygun ilan yok', 'Yarın sabah liste yeniden taranacak. O zamana kadar belgelerinizi hazır tutabilirsiniz.',
      h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: () => goTab('belgeler') }, 'Belgelere göz at')),
  fresh.length > FRESH_MAX ? moreLink('Tümünü gör', showAll({}, 'yeni')) : null));
  const freshIds = new Set(fresh.map((l) => l.id));
  const others = openKamu.filter((l) => !freshIds.has(l.id)).sort(byScore);
  if (others.length) {
    const top = others.slice(0, 6);
    root.append(section('sec-diger', 'Açık kamu ilanları', others.length, cardGrid(top),
      others.length > top.length ? moreLink('Tümünü gör', showAll({ sektor: ['kamu'] })) : null));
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
    if (f.sektor.length && !f.sektor.includes(l.sector)) return false;
    if (f.alan.length && !f.alan.includes(l.family)) return false;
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
  const search = h('input', { class: 'input', type: 'search', id: 'q', placeholder: 'Kurum, firma ya da iş ara', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'İlanlarda ara', value: state.query });
  const famRank = (id) => { const i = FAMILY_ORDER.indexOf(id); return i < 0 ? 99 : i; };
  const families = [...state.data.families].sort((a, b) => famRank(a.id) - famRank(b.id));
  let timer;
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { state.query = search.value; state.limit = PAGE_SIZE; renderIlanList(); }, 120); });
  const panel = h('div', { class: 'filter-panel', id: 'filter-panel', hidden: !store.prefs.filtersOpen },
    group('Sektör', 'sektor', Object.entries(SECTORS)),
    families.length ? group('İş alanı', 'alan', families.map((x) => [x.id, x.short])) : null,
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
  if (f.sektor.length === 1) parts.push(SECTORS[f.sektor[0]]);
  if (f.alan.length) parts.push(f.alan.map((k) => familyName(k, true)).filter(Boolean).join(', '));
  if (f.konum.length && f.konum.length < 3) parts.push(f.konum.map((k) => SCOPES[k]).join(', '));
  if (f.uygunluk.length && f.uygunluk.length < 3) parts.push(f.uygunluk.map((k) => LEVELS[k].label).join(', '));
  if (f.durum.length) parts.push(f.durum.map((k) => STATUS_LABEL[k]).join(', '));
  $('#result-line').replaceChildren(h('strong', null, `${items.length} ilan`), items.length < total ? ` (toplam ${total})` : '', parts.length ? ' · ' + parts.join(' · ') : '');
  host.replaceChildren();
  if (!items.length) {
    host.append(total === 0
      ? emptyBox('inbox', 'Henüz ilan yok', 'Liste her sabah yeniden taranır. Yeni ilan çıktığında burada görünecek.')
      : emptyBox('search', 'Bu filtrelerle ilan bulunamadı', 'Aramayı kısaltmayı ya da filtreleri genişletmeyi deneyin.',
        h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: () => { store.prefs.filters = { konum: [], uygunluk: [], durum: [], sektor: [], alan: [], hideExpired: false }; state.query = ''; ilanlarBuilt = false; saveStore(); renderCurrent(); } }, 'Tüm ilanları göster')));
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
    const caps = { inceliyorum: 'İnceliyorum', basvurdum: 'Başvurdum', sonuc_bekliyorum: 'Sonuç bekliyor', sonuclandi: 'Sonuçlandı' };
    root.append(h('dl', { class: 'pipe', 'aria-label': 'Aşamalara göre ilan sayısı' }, tracked.map((k) =>
      h('div', { class: 'pipe-cell' + (groups[k].length ? ' has' : '') }, h('dd', { class: 'pipe-num' }, String(groups[k].length)), h('dt', { class: 'pipe-cap' }, caps[k])))));
    for (const k of tracked) {
      const items = groups[k].sort(cmpDeadline);
      if (!items.length) continue;
      root.append(h('section', { class: 'section', 'aria-labelledby': 'grp-' + k },
        h('div', { class: 'section-head' }, h('h2', { id: 'grp-' + k }, STATUS_LABEL[k], h('span', { class: 'count' }, String(items.length)))),
        cardGrid(items)));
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
  const meter = ring(0, 'ring--tint'), num = h('b', { 'aria-hidden': 'true' }), label = h('strong', { role: 'status' }), tip = h('p', null);
  const sync = () => {
    const n = done(), left = DOCS.length - n;
    setRing(meter, n / DOCS.length); num.textContent = `${n}/${DOCS.length}`;
    label.textContent = left ? `${DOCS.length} belgeden ${n} tanesi hazır` : 'Tüm belgeler hazır';
    tip.textContent = left ? `${left} belge daha hazırlanınca başvuruya hazırsınız.` : 'İlan çıktığında doğrudan başvurabilirsiniz.';
  };
  sync();
  root.append(h('div', { class: 'doc-hero' }, h('span', { class: 'ring-wrap' }, meter, num), h('div', null, label, tip)));
  const panel = h('div', { class: 'panel' });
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
    const rows = [['Öğrenim', [str(p.ogrenim), str(p.alan)].filter(Boolean).join(' · ')], ['İller', list(p.iller).join(', ')], ['Belgeler', list(p.belgeler).join(', ')]].filter(([, v]) => v);
    root.append(sec('h-profil', 'Profil',
      h('div', { class: 'profile' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, icon('user')),
        h('div', { class: 'profile-main' }, h('span', { class: 'profile-name' }, [str(p.puanTuru) ? `KPSS ${str(p.puanTuru)}` : 'KPSS', str(p.puan) ? `${str(p.puan)} puan` : ''].filter(Boolean).join(' · ')),
          h('span', { class: 'profile-sub' }, 'İlanlar bu profile göre değerlendirilir'))),
      h('dl', { class: 'panel' }, rows.map(([k, v]) => h('div', { class: 'row' }, h('dt', { class: 'row-main row-title' }, k), h('dd', { class: 'row-value' }, v)))),
      h('p', { class: 'small muted' }, 'Profil ayarları depodaki collector/profile.json dosyasından değişir.')));
  } else {
    root.append(sec('h-profil', 'Profil', h('p', { class: 'small muted' }, d ? 'Profil bilgisi bulunamadı. Profil ayarları depodaki collector/profile.json dosyasından değişir.' : 'Profil bilgisi liste yüklenince görünür.')));
  }

  const srcRow = (s) => h('div', { class: 'row' }, glyph(s.name, 'glyph--sm'),
    h('div', { class: 'row-main' }, h('span', { class: 'row-title' }, s.name.replace(/\s*\(.*\)\s*$/, '')), h('span', { class: 'row-sub' }, !s.ok ? (s.error || 'Kaynağa ulaşılamadı')
      : s.cachedAt ? `${fmtShort.format(parseYmd(s.cachedAt))} taraması · ${s.count} ilan` : `${s.count} ilan tarandı`)),
    h('span', { class: 'dot' + (s.ok ? '' : ' dot--bad') }), h('span', { class: 'sr-only' }, s.ok ? 'Çalışıyor' : 'Hata'));
  const srcGroup = (cap, items) => (items.length ? [h('p', { class: 'src-cap' }, cap), h('div', { class: 'panel' }, items.map(srcRow))] : []);
  const srcs = d ? d.sources : [];
  root.append(sec('h-kaynak', 'Kaynaklar',
    srcs.length ? [...srcGroup('Kamu ilanları', srcs.filter((s) => s.sector !== 'ozel')), ...srcGroup('Özel sektör ilanları', srcs.filter((s) => s.sector === 'ozel'))]
      : h('p', { class: 'small muted' }, 'Kaynak bilgisi yok.'),
    d && d.generatedAt ? h('p', { class: 'small muted' }, `Son tarama: ${relTime(d.generatedAt)}. Hata veren bir kaynak varsa o siteyi ara sıra elle kontrol edin. Özel sektör sitelerinde yalnızca Antalya’daki büro, sekreterlik, muhasebe, resepsiyon ve müşteri hizmetleri ilanlarına bakılır.`) : null));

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

  root.append(h('p', { class: 'disclaimer' }, 'Kadro Takip resmî bir kurum uygulaması değildir; ilan sitelerinin de ortağı değildir. Uygunluk değerlendirmesi otomatik yapılır; başvurmadan önce her zaman ilanın kendisini okuyun.'));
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
  const desc = [l.institution, 'Son başvuru: ' + fmtLong.format(d), l.url ? (isOzel(l) ? 'İlan: ' : 'Resmî ilan: ') + l.url : '', l.applyUrl && l.applyUrl !== l.url ? 'Başvuru: ' + l.applyUrl : ''].filter(Boolean).join('\n');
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
  const statusSeg = stepper(statusOf(l.id), (k) => {
    const patch = { status: k };
    if (k === 'basvurdum') patch.appliedAt = itemOf(l.id).appliedAt || toYmd(new Date());
    else if (!APPLIED.has(k)) patch.appliedAt = null;
    patchItem(l.id, patch, l); syncApplied(); announce('Durum güncellendi: ' + STATUS_LABEL[k]); renderCurrent();
  });

  const saved = h('span', { class: 'hint', 'aria-hidden': 'true' });
  const note = h('textarea', { class: 'textarea', id: 'note', rows: '3', maxlength: '5000', placeholder: 'Örn. Başvuru numarası, eksik belge, hatırlatma…' });
  note.value = it.note || '';
  let dirty = false;
  flushNote = () => { clearTimeout(noteTimer); if (!dirty) return; dirty = false; patchItem(l.id, { note: note.value.trim() ? note.value : null }, l); saved.textContent = 'Kaydedildi'; };
  note.addEventListener('input', () => { dirty = true; saved.textContent = 'Kaydediliyor…'; clearTimeout(noteTimer); noteTimer = setTimeout(flushNote, 500); });
  note.addEventListener('blur', () => flushNote());

  const oz = isOzel(l), steps = oz ? CHECKS_OZEL : CHECKS;
  const doneCount = h('span', { class: 'hint' });
  const syncChecks = () => { const c = itemOf(l.id).checks || {}; doneCount.textContent = `${steps.filter(([k]) => c[k]).length}/${steps.length}`; };
  syncChecks();
  const checklist = h('div', { class: 'checklist' }, steps.map(([k, label]) => {
    const cb = h('input', { class: 'checkbox', type: 'checkbox', checked: !!(it.checks && it.checks[k]) });
    cb.addEventListener('change', () => { const c = { ...(itemOf(l.id).checks || {}) }; if (cb.checked) c[k] = true; else delete c[k]; patchItem(l.id, { checks: c }, l); syncChecks(); });
    return h('label', { class: 'check-row' }, cb, label);
  }));

  const head = h('div', { class: 'sheet-head' }, h('span', { class: 'sheet-grabber', 'aria-hidden': 'true' }),
    h('span', { class: 'sheet-kicker' }, 'İlan ayrıntısı'),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Ayrıntıyı kapat', onclick: closeDetail }, icon('x')));
  enableSheetDrag(head);

  const v = display(l), mine = mineRoles(l), localSum = mine.reduce((n, r) => n + (r.local || 0), 0);
  const fact = (cap, val, sub, tone) => h('div', { class: 'fact' + (tone ? ` fact--${tone}` : '') },
    h('dt', { class: 'fact-cap' }, cap), h('dd', { class: 'fact-val' }, val), sub ? h('dd', { class: 'fact-sub' }, sub) : null);
  const roleCount = Math.max(l.rolesTotal || 0, l.roles.length);
  const dueTone = info.kind === 'urgent' || info.kind === 'soon' ? info.kind : '';
  const f = l.facts, eduMin = oz ? minEdu(f) : null;
  const facts = oz ? h('dl', { class: 'facts' },
    l.deadline ? fact('Son tarih', fmtShort.format(parseYmd(l.deadline)), info.text, dueTone)
      : fact('Yayın', l.publishedAt ? fmtShort.format(parseYmd(l.publishedAt)) : '—', postedText(l) || 'Tarih belirtilmemiş'),
    fact('Öğrenim', eduMin ? EDU[eduMin] : '—', eduMin ? (eduMin === 'ilk' || eduMin === 'lise' ? 'yeterli' : 'en az') : f.detail ? 'Şart belirtilmemiş' : 'İlanda yazıyor'),
    f.remote ? fact('Konum', 'Evden', 'şehir fark etmez') : fact('Konum', f.district || homeCity(), f.district ? homeCity() : f.multiCity ? 've başka iller' : ''))
    : h('dl', { class: 'facts' },
      fact('Son tarih', l.deadline ? fmtShort.format(parseYmd(l.deadline)) : '—', l.deadline ? info.text : 'İlandan kontrol edin', dueTone),
      fact('Alınacak', l.headcount ? String(l.headcount) : roleCount ? String(roleCount) : '—', l.headcount ? 'kişi' : roleCount ? 'kadro' : 'İlanda yazıyor'),
      fact('Konum', l.scope === 'antalya' ? homeCity() : l.scope === 'ulusal' ? 'Türkiye' : (l.cities[0] || 'Diğer il'),
        localSum ? `${localSum} kontenjan` : l.scope === 'ulusal' ? 'geneli' : l.scope === 'diger' && l.cities.length > 1 ? `+${l.cities.length - 1} il` : ''));

  // Özel sektör: ilan metninden çıkarılan iş bilgileri
  let jobEl = null;
  if (oz) {
    const rows = [];
    const fam = familyName(l.family);
    if (fam) rows.push(['İş alanı', fam]);
    const how = [f.work && tidyCase(f.work), f.model && tidyCase(f.model)].filter(Boolean).join(' · ');
    if (how) rows.push(['Çalışma şekli', how]);
    if (f.detail || f.exp) rows.push(['Deneyim', f.exp === 'yok' ? 'Şart değil' : f.exp === 'var' ? (f.expYears ? `En az ${f.expYears} yıl` : 'İsteniyor') : 'Belirtilmemiş']);
    const langs = [...f.lang, ...f.langPref.map((x) => `${x} (tercihen)`)].join(', ');
    if (langs) rows.push(['Yabancı dil', langs]);
    if (f.age) rows.push(['Yaş aralığı', `${f.age[0]}–${f.age[1]}`]);
    if (f.branch) rows.push(['Sektör', f.branch]);
    jobEl = h('div', null,
      rows.length ? h('dl', { class: 'panel info-rows' }, rows.map(([k, val]) => h('div', { class: 'row' }, h('dt', { class: 'row-main row-title' }, k), h('dd', { class: 'row-value' }, val)))) : null,
      f.detail ? null : h('p', { class: 'small muted info-note' }, 'Bu ilanın sayfası okunmadı; öğrenim ve deneyim şartları ilanın kendisinde yazıyor.'));
  }

  // Aranan kadrolar: önce başvurulabilecekler, kapalı olanlar açılır listede
  let rolesEl = null;
  if (l.roles.length) {
    const unknown = l.roles.filter((r) => !r.fit), closed = orderedRoles(l).filter((r) => r.fit === 'kapali');
    rolesEl = h('div', { class: 'roles' });
    if (mine.length) rolesEl.append(h('p', { class: 'role-group' }, 'Lise mezununa açık'), h('ul', { class: 'role-list' }, mine.map((r) => roleRow(r, true))));
    if (unknown.length) rolesEl.append(h('ul', { class: 'role-list' }, unknown.map((r) => roleRow(r, true))));
    if (closed.length) rolesEl.append(h('details', { class: 'more-roles', open: !mine.length && !unknown.length },
      h('summary', null, `Önlisans ya da lisans isteyen ${closed.length} kadro`, icon('chevronDown', 'icon--sm')),
      h('ul', { class: 'role-list' }, closed.map((r) => roleRow(r, true)))));
    if (roleCount > l.roles.length) rolesEl.append(h('p', { class: 'roles-more' }, `+${roleCount - l.roles.length} kadro daha; tümü resmî ilanda.`));
  } else if (l.rolesNote || l.kind) {
    rolesEl = h('div', { class: 'roles' }, h('p', { class: 'roles-note' }, l.rolesNote || `${l.kind.charAt(0).toLocaleUpperCase('tr-TR') + l.kind.slice(1)} alımı. Unvanlar ve şartlar ilan metninde yazıyor.`));
  }

  const bar = h('span', null); bar.style.width = `${Math.max(4, Math.round(l.score))}%`;
  const fitEl = h('div', { class: 'fit' },
    h('div', { class: 'fit-top' }, matchBadge(l.level), h('span', { class: 'fit-score' }, 'Uyum ', h('b', null, String(Math.round(l.score))), ' / 100')),
    h('div', { class: `meter meter--${l.level}`, 'aria-hidden': 'true' }, bar),
    l.reasons.length ? h('ul', { class: 'reasons reasons--ok' }, l.reasons.map((r) => h('li', null, icon('checkCircle'), h('span', null, h('span', { class: 'sr-only' }, 'Olumlu: '), r)))) : null,
    l.warnings.length ? h('ul', { class: 'reasons reasons--warn' }, l.warnings.map((r) => h('li', null, icon('alert'), h('span', null, h('span', { class: 'sr-only' }, 'Dikkat: '), r)))) : null);

  let summaryEl = null;
  if (l.summary) {
    const long = l.summary.length > 260, text = h('p', { class: long ? 'is-clamped' : '' }, l.summary);
    const more = long ? h('button', { class: 'link-btn', type: 'button', 'aria-expanded': 'false' }, 'Devamını göster') : null;
    if (more) more.addEventListener('click', () => {
      const open = !text.classList.toggle('is-clamped');
      more.textContent = open ? 'Daha az göster' : 'Devamını göster'; more.setAttribute('aria-expanded', String(open));
    });
    summaryEl = h('div', { class: 'summary' }, text, more);
  }
  const addToCalendar = () => { download(new Blob([buildIcs(l)], { type: 'text/calendar;charset=utf-8' }), `son-basvuru-${l.id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) || 'ilan'}.ics`); announce('Takvim dosyası indirildi'); };

  const body = h('div', { class: 'sheet-body' },
    h('div', { class: 'd-hero' }, oz ? famGlyph(l.family, 'glyph--lg') : glyph(v.inst, 'glyph--lg'),
      h('div', { class: 'd-hero-text' }, h('span', { class: 'd-inst' }, v.inst), meta ? h('span', { class: 'd-src' }, meta) : null)),
    h('h2', { class: 'detail-title', id: 'detail-title', tabindex: '-1' }, v.title),
    h('div', { class: 'detail-pills' }, matchBadge(l.level), l.isNew ? h('span', { class: 'pill pill--accent pill--plain' }, 'Yeni') : null,
      l.tags.slice(0, 3).map((t) => h('span', { class: 'pill pill--plain' }, t))),
    facts,
    l.archived ? h('p', { class: 'notice' }, icon('info'), h('span', null, 'Bu ilan güncel listede artık yer almıyor; kayıtlı bilgiler gösteriliyor.')) : null,
    rolesEl ? h('section', { class: 'block' }, h('h3', { class: 'block-title' }, 'Aranan kadrolar', l.headcount ? h('span', { class: 'hint' }, `Toplam ${l.headcount} kişi`) : null), rolesEl) : null,
    jobEl ? block('İş bilgileri', jobEl) : null,
    block('Uygunluk', fitEl),
    summaryEl ? block('İlan özeti', summaryEl) : null,
    h('div', { class: 'actions' },
      l.deadline && info.kind !== 'expired' ? h('button', { class: 'action', type: 'button', onclick: addToCalendar }, icon('calendarPlus'), 'Takvime ekle') : null,
      h('button', { class: 'action', type: 'button', onclick: () => shareListing(l) }, icon('share'), 'Paylaş')),
    block('Başvuru durumu', statusSeg, appliedLine),
    h('section', { class: 'block' }, h('h3', { class: 'block-title' }, h('label', { for: 'note' }, 'Notum'), saved), note),
    h('section', { class: 'block' }, h('h3', { class: 'block-title' }, 'Başvuru adımları', doneCount), checklist),
    h('p', { class: 'disclaimer' }, oz
      ? 'Şartlar ilan metninden otomatik çıkarılır; başvurmadan önce ilanın kendisini okuyun. Başvuru ya da işe giriş için sizden para isteyen ilanlara itibar etmeyin.'
      : 'Uygunluk değerlendirmesi otomatik yapılır. Kesin şartlar ve tarihler için resmî ilanı esas alın.'));
  const newTab = () => h('span', { class: 'sr-only' }, ' (yeni sekmede açılır)');
  const official = l.officialUrl || l.url, apply = l.applyUrl && l.applyUrl !== official ? l.applyUrl : null;
  const foot = oz ? h('div', { class: 'sheet-foot' },
    l.url ? extLink(l.url, 'btn btn--primary', 'İlanı aç ve başvur', icon('external', 'icon--sm'), newTab())
      : h('p', { class: 'small muted' }, 'Bu ilanın bağlantısı bulunamadı.'))
    : h('div', { class: 'sheet-foot' },
      official ? extLink(official, apply ? 'btn btn--secondary' : 'btn btn--primary', apply ? 'Resmî ilan' : 'Resmî ilanı aç', apply ? null : icon('external', 'icon--sm'), newTab()) : null,
      apply ? extLink(apply, 'btn btn--primary', 'Başvuruya git', icon('external', 'icon--sm'), newTab()) : null,
      !official && !apply ? h('p', { class: 'small muted' }, 'Bu ilan için resmî bağlantı bulunamadı; kurumun sitesinden kontrol edin.') : null);
  dlg.replaceChildren(head, body, foot);
}
/* Başvuru durumu: beş adımlı izleyici + "ilgilenmiyorum" seçeneği (tek radyo grubu). */
const STEP_KEYS = ['yeni', 'inceliyorum', 'basvurdum', 'sonuc_bekliyorum', 'sonuclandi'];
const STEP_SHORT = { yeni: 'Yeni', inceliyorum: 'İnceleme', basvurdum: 'Başvuru', sonuc_bekliyorum: 'Bekleme', sonuclandi: 'Sonuç' };
function stepper(value, onChange) {
  const fill = h('span', { class: 'steps-fill', 'aria-hidden': 'true' });
  const steps = STEP_KEYS.map((k) => {
    const input = h('input', { type: 'radio', name: 'status', value: k, checked: k === value, 'aria-label': STATUS_LABEL[k] });
    return { input, el: h('label', { class: 'step' }, input, h('span', { class: 'step-node' }, icon('check')), h('span', { class: 'step-label', 'aria-hidden': 'true' }, STEP_SHORT[k])) };
  });
  const skip = h('input', { type: 'radio', name: 'status', value: 'ilgilenmiyorum', checked: value === 'ilgilenmiyorum' });
  const row = h('div', { class: 'steps-row' }, fill, steps.map((s) => s.el));
  const box = h('div', { class: 'stepper', role: 'radiogroup', 'aria-label': 'Başvuru durumu' }, row,
    h('label', { class: 'skip-opt' }, skip, icon('ban', 'icon--sm'), 'Bu ilanla ilgilenmiyorum'));
  const sync = (val) => {
    const idx = STEP_KEYS.indexOf(val);
    box.classList.toggle('is-skipped', idx < 0);
    steps.forEach((s, i) => { s.el.classList.toggle('is-done', idx >= 0 && i < idx); s.el.classList.toggle('is-current', i === idx); });
    row.style.setProperty('--p', String(idx <= 0 ? 0 : idx / (STEP_KEYS.length - 1)));
  };
  sync(value);
  for (const input of [...steps.map((s) => s.input), skip]) {
    input.addEventListener('change', () => { if (input.checked) { sync(input.value); onChange(input.value); } });
  }
  return box;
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
