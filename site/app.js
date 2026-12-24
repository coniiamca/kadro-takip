/* Kadro Takip — app.js (bağımlılıksız ES modülü)
 * Güvenlik notu: Veriden gelen her metin textContent ile yazılır; bağlantılar yalnızca http(s) ise kullanılır. */

const DATA_URL = 'data/listings.json';
const STORE_KEY = 'kadro-takip:v1';
const STALE_HOURS = 20;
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
  copy: '<rect x="9" y="9" width="11.5" height="11.5" rx="2.5"/><path d="M5.8 15H5.5A2 2 0 0 1 3.5 13V5.5a2 2 0 0 1 2-2H13a2 2 0 0 1 2 2v.3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.7 2.2c-.9.5-1.3 1-1.3 1.9M12 16.6v.01"/>',
  bookmark: '<path d="M6.5 3.75h11a1 1 0 0 1 1 1v15.5L12 16l-6.5 4.25V4.75a1 1 0 0 1 1-1z"/>',
  undo: '<path d="M8.5 5 4 9.5 8.5 14M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3"/>',
  xCircle: '<circle cx="12" cy="12" r="9"/><path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6"/>',
  send: '<path d="M20.5 3.5 10.8 13.2M20.5 3.5l-6 17-3.7-7.3-7.3-3.7z"/>',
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
const fmtDay = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
const fmtShort = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
const fmtDayMonth = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' });
const fmtTime = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const parseYmd = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const toYmd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
function daysLeft(s) { const d = parseYmd(s); return d ? Math.round((d - today()) / 864e5) : null; }
/* Başvurunun kapandığı an; saat yazmıyorsa gün sonu kabul edilir. */
function endOf(l) {
  const d = parseYmd(l.deadline);
  if (!d) return null;
  const [hr, min] = (l.deadlineTime || '23:59').split(':').map(Number);
  d.setHours(hr, min, 59, 0);
  return d;
}
function leftText(ms) {
  if (ms <= 0) return 'Süre doldu';
  const min = Math.floor(ms / 6e4), hr = Math.floor(min / 60), day = Math.floor(hr / 24);
  if (day >= 2) return `${day} gün`;
  if (day === 1) return hr % 24 ? `1 gün ${hr % 24} sa` : '1 gün';
  return hr ? `${hr} sa ${min % 60} dk` : `${min} dk`;
}
/* Canlı geri sayım: metin düzenli olarak yenilenir (dosya sonundaki tick) */
function paintLeft(el, text) {
  if (el.dataset.t === text) return;
  el.dataset.t = text;
  // "20 sa 27 dk" → rakamlar öne çıkar, birimler küçük yazılır
  el.replaceChildren(...(/^\d/.test(text) ? text.split(' ').map((p) => (/^\d+$/.test(p) ? p : h('small', null, `${p} `))) : [text]));
}
const countdown = (l) => { const e = endOf(l), el = h('b', { 'data-until': e.getTime() }); paintLeft(el, leftText(e - Date.now())); return el; };
const clockText = (l) => (l.deadlineTime ? l.deadlineTime.replace(':', '.') : '');
function deadlineInfo(l) {
  const n = daysLeft(l.deadline);
  if (n == null) return { kind: 'none', text: 'Tarih belirtilmemiş', date: '', days: null };
  const date = fmtShort.format(parseYmd(l.deadline));
  if (isExpired(l)) return { kind: 'expired', text: 'Süresi geçti', date, days: Math.min(n, -1) };
  if (n === 0) return { kind: 'urgent', text: 'Bugün son gün', date: clockText(l) || date, days: n };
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
    for (const k of ['appliedAt', 'openedAt', 'followAt']) if (ymd(it[k])) item[k] = ymd(it[k]);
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
    out.push({ name: str(r.name).slice(0, 90), count: posInt(r.count), level: EDU[r.level] ? r.level : null, fit: FITS.has(r.fit) ? r.fit : null, local: posInt(r.local), places: list(r.places).slice(0, 6), code: /^\d{6,12}$/.test(str(r.code)) ? str(r.code) : '' });
    if (out.length >= 40) break;
  }
  return out;
}
const CHECK_LABEL = { konum: 'Konum', kadro: 'Kadro', ogrenim: 'Öğrenim', puan: 'KPSS puanı', belge: 'Belge ve koşul', deneyim: 'Deneyim', dil: 'Yabancı dil', sure: 'Süre' };
const CHECK_STATE = { ok: ['checkCircle', 'Uyuyor: '], uyari: ['alert', 'Dikkat: '], yok: ['xCircle', 'Uymuyor: '], soru: ['help', 'İlandan bakın: '] };
/** Şart listesi: { k: konu, s: ok | uyari | yok | soru, t: açıklama } */
const normChecks = (v) => (Array.isArray(v) ? v : []).filter((c) => isObj(c) && Object.hasOwn(CHECK_LABEL, c.k) && Object.hasOwn(CHECK_STATE, c.s) && str(c.t))
  .map((c) => ({ k: c.k, s: c.s, t: str(c.t).slice(0, 220) })).slice(0, 8);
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
    remote: f.remote === true, local: f.local !== false, salary: str(f.salary).slice(0, 40), count: posInt(f.count),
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
    important: isObj(raw.important) && ['katip', 'kpss'].includes(raw.important.kind)
      ? { kind: raw.important.kind, roles: list(raw.important.roles).slice(0, 3) } : null,
    checks: normChecks(m.checks), tier: str(raw.tier), aka: list(raw.aka).filter((x) => !BAD_KEYS.has(x)).slice(0, 12),
    deadlineTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(str(raw.deadlineTime)) ? str(raw.deadlineTime) : '',
    also: (Array.isArray(raw.also) ? raw.also : []).filter(isObj).map((x) => ({ name: str(x.name).slice(0, 60), url: safeUrl(x.url) })).filter((x) => x.name && x.url).slice(0, 3),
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
    state: ['ok', 'onbellek', 'hata', 'durduruldu'].includes(s.state) ? s.state : s.ok === true ? 'ok' : 'hata', lastOk: ymd(s.lastOk),
    id: str(s.id), name: str(s.name) || str(s.id) || 'Kaynak', url: safeUrl(s.url), ok: s.ok === true, sector: s.sector === 'ozel' ? 'ozel' : 'kamu',
    count: Number.isFinite(Number(s.count)) ? Number(s.count) : 0, error: str(s.error),
    cachedAt: /^\d{4}-\d{2}-\d{2}$/.test(s.cachedAt) ? s.cachedAt : null, // site yanıt vermedi, bu tarihli tarama kullanıldı
  }));
  const gen = j.generatedAt ? new Date(j.generatedAt) : null;
  return { generatedAt: gen && !Number.isNaN(gen.getTime()) ? gen : null, profile: isObj(j.profile) ? j.profile : null, sources, families, listings: [...byId.values()], byId, aka: new Map([...byId.values()].flatMap((l) => l.aka.map((a) => [a, l.id]))) };
}
function getListing(id) {
  const live = state.data && (state.data.byId.get(id) || state.data.byId.get(state.data.aka.get(id)));
  if (live) return live;
  const snap = normListing(itemOf(id).snap);
  if (snap) { snap.archived = true; snap.isNew = false; }
  return snap;
}
/* Aynı ilanı artık başka bir kaynak temsil ediyorsa kullanıcının durumu ve notu yeni kayda taşınır. */
function migrateIds() {
  let changed = false;
  for (const [old, id] of state.data.aka) {
    const from = store.items[old];
    if (!from || old === id || state.data.byId.has(old)) continue;
    const to = store.items[id];
    const merged = to && to.status && to.status !== 'yeni' ? { ...from, ...to } : { ...to, ...from };
    const note = [...new Set([to && to.note, from.note].filter(Boolean))].join('\n');
    if (note) merged.note = note;
    store.items[id] = merged;
    delete store.items[old];
    changed = true;
  }
  if (changed) saveStore();
}
function pruneStore() {
  if (!state.data) return;
  let changed = false;
  for (const [id, it] of Object.entries(store.items)) {
    const keep = state.data.byId.has(id) || (it.status && it.status !== 'yeni') || it.note || it.openedAt || (it.checks && Object.keys(it.checks).length);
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
    migrateIds();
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
const isExpired = (l) => { const e = endOf(l); return e ? e.getTime() < Date.now() : false; };
const LEVEL_RANK = { uygun: 0, incele: 1, uygun_degil: 2 };
const byScore = (a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || b.score - a.score || cmpDeadline(a, b);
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
  if (/isbul/.test(f)) return ['search', 'blue'];
  if (/24 saatte/.test(f)) return ['clock', 'teal'];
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
const fmtNum = (n) => n.toLocaleString('tr-TR');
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
  if (title.length > 64 && l.headcount && l.kind) title = `${fmtNum(l.headcount)} ${l.kind} alımı`;
  return { inst: (inst || l.sourceName || 'Kurum belirtilmemiş').replace(/[\s,;:–-]+$/, ''), title };
}
const homeCity = () => list(state.data?.profile?.iller)[0] || 'Antalya';
const mineRoles = (l) => l.roles.filter((r) => r.fit === 'hedef' || r.fit === 'acik');
const ROLE_SR = { hedef: 'Hedef kadro: ', acik: 'Lise mezununa açık: ', kapali: 'Önlisans ya da lisans ister: ' };
/* Kadro türü: simge + renk. Ad, Türkçe harfleri sadeleştirilmiş (fold) metinle eşleştirilir; ilk uyan kazanır. */
const JOBS = [
  [/tibbi sekreter|saglik|klinik|hemsire|hasta|eczane|laborant|hekim|doktor|veteriner/, 'cross', 'red'],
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
    ['İşin Olsun', 'https://isinolsun.com/is-ilanlari/antalya'],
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
/* Ana sayfadaki özel sektör kartı: iş, firma, yer, ücret ve en önemli şart */
function jobCard(l, i = 0) {
  const f = l.facts, n = isExpired(l) ? null : daysLeft(l.deadline);
  const isNew = l.isNew && itemOf(l.id).seen !== true;
  const when = n != null ? h('span', { class: 'jc-when' + (n <= 3 ? ' is-urgent' : '') }, n === 0 ? 'Bugün son gün' : n === 1 ? 'Yarın son gün' : `${n} gün kaldı`)
    : h('span', { class: 'jc-when' }, isNew ? h('b', null, 'Yeni') : postedText(l));
  const key = factChips(l, 1)[0];
  const el = h('a', { class: 'jc', href: '#ilan/' + encodeURIComponent(l.id), 'data-open': l.id },
    h('span', { class: 'jc-top' }, famGlyph(l.family, 'glyph--sm'), when),
    h('span', { class: 'jc-name' }, l.title),
    h('span', { class: 'jc-firm' }, l.institution || 'Firma belirtilmemiş'),
    h('span', { class: 'jc-foot' },
      f.salary ? h('span', { class: 'jc-pay' }, h('span', null, f.salary)) : null,
      key ? h('span', { class: 'jc-key' + (key[0] ? ` jc-key--${key[0]}` : '') }, h('span', null, key[1])) : null,
      h('span', { class: 'jc-place' }, icon(f.remote ? 'house' : 'pin', 'icon--xs'), h('span', null, f.remote ? 'Evden çalışma' : f.district || homeCity()))));
  el.style.setProperty('--i', String(Math.min(i, 9)));
  return el;
}
/* "Destek Personeli (Şoför)" → asıl ad "Şoför", üst satır "Destek Personeli". */
function splitRole(full) {
  // "Destek Personeli (Temizlik) · DSİ" → görev, unvan ve kurum
  const [name, org = ''] = full.split(/\s+·\s+/);
  return { ...splitName(name), org };
}
function splitName(name) {
  const m = /^(.+?)\s*\(([^()]+)\)\s*$/.exec(name);
  if (!m) return { main: name, over: '' };
  const base = m[1].trim(), par = m[2].trim();
  if (/^(kadin|erkek)$/.test(fold(par))) return { main: base, over: par };
  if (/^(destek personeli|surekli isci|gecici isci|isci|personel|sozlesmeli personel)$/.test(fold(base))) return { main: capFirst(par), over: base };
  return { main: base, over: par };
}
function openDetail(id) { state.detailFromApp = true; location.hash = '#ilan/' + encodeURIComponent(id); }

/* Ayrıntı sayfasındaki kadro satırı: iş, kurum, yer ve kişi sayısı */
function roleRow(r) {
  const closed = r.fit === 'kapali', city = homeCity(), n = splitRole(r.name);
  let where = null;
  if (r.local && !closed) {
    const all = !r.count || r.local >= r.count, places = localPlaces(r);
    where = [h('span', { class: 'role-local' }, places.length ? places.join(', ') : city), ` · ${r.local} kişi`, all ? '' : `, Türkiye geneli ${fmtNum(r.count)}`];
  } else where = [closed && r.level ? EDU[r.level] : '', r.count ? `${fmtNum(r.count)} kişi` : ''].filter(Boolean).join(' · ');
  const sub = n.org || n.over;
  const code = r.code ? h('button', { class: 'code-btn', type: 'button', 'aria-label': `Tercih kodu ${r.code}. Kopyala`, onclick: () => copyText(r.code, `${r.code} kopyalandı`) }, r.code, icon('copy', 'icon--xs')) : null;
  return h('li', { class: `role role--${r.fit || 'none'}` }, closed ? lockGlyph() : jobGlyph(r.name),
    h('span', { class: 'role-body' }, r.fit ? h('span', { class: 'sr-only' }, ROLE_SR[r.fit]) : null,
      h('span', { class: 'role-name' }, n.main),
      sub ? h('span', { class: 'role-meta' }, sub) : null,
      where && where.length ? h('span', { class: 'role-meta' }, where) : null),
    code || (r.fit === 'hedef' ? h('span', { class: 'pill pill--ok pill--plain' }, 'Hedef') : null));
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
/* Aynı ilandaki aynı iş tek kutuda toplanır: "Temizlik · 4 kişi · Alanya, Finike…" */
function groupRoles(roles) {
  const groups = new Map();
  for (const r of roles) {
    const s = splitRole(r.name), key = `${fold(s.main)}|${r.fit}|${r.local ? 1 : 0}`;
    let g = groups.get(key);
    if (!g) groups.set(key, g = { r: { ...r, count: 0, local: 0, places: [] }, s, orgs: [], size: 0 });
    g.size++; g.r.count += r.count || 0; g.r.local += r.local || 0;
    for (const p of r.places) if (!g.r.places.includes(p)) g.r.places.push(p);
    if (s.org && !g.orgs.includes(s.org)) g.orgs.push(s.org);
  }
  return [...groups.values()];
}
/* Antalya içindeki yerler: "Antalya Merkez" → "Merkez" */
function localPlaces(r) {
  const city = homeCity();
  return r.local ? r.places.map((p) => (p.startsWith(city + ' ') ? p.slice(city.length + 1) : p)).filter((p) => fold(p) !== fold(city)) : [];
}
/* İlan kartındaki küçük kadro kartı */
function miniRole({ r, s, orgs }) {
  const closed = r.fit === 'kapali';
  const meta = [s.over, closed && r.level ? EDU[r.level] : '', r.count ? `${fmtNum(r.count)} kişi` : '', closed ? '' : [orgs.join(', '), localPlaces(r).join(', ')].filter(Boolean).join(': ')].filter(Boolean).join(' · ');
  return h('li', { class: 'mini' + (closed ? ' mini--closed' : ` tone--${jobType(r.name)[1]}`) },
    h('span', { class: 'mini-top' }, closed ? lockGlyph() : jobGlyph(r.name),
      r.local && !closed ? h('span', { class: 'mini-loc' }, `${homeCity()} ${r.local}`) : null),
    h('span', { class: 'mini-name' }, r.fit ? h('span', { class: 'sr-only' }, ROLE_SR[r.fit]) : null, s.main),
    meta ? h('span', { class: 'mini-meta' }, meta) : null);
}
/* İlan kartında kadrolar: yana kaydırılan küçük kartlar. Dokununca ilan açılır. */
function kadroStrip(l, max = 8) {
  const total = l.headcount ? h('span', { class: 'roles-total' }, icon('users', 'icon--xs'), `${fmtNum(l.headcount)} kişi`) : null;
  const head = (label) => h('div', { class: 'roles-head' }, h('span', { class: 'roles-label' + (label.ok ? ' roles-label--ok' : '') }, label.text), total);
  if (!l.roles.length) {
    const note = l.rolesNote || (l.kind ? `${capFirst(l.kind)} alımı. Unvanlar ilan metninde.` : '');
    if (!note && !total) return null;
    return h('div', { class: 'roles' }, head({ text: 'Aranan kadrolar', ok: false }), note ? h('p', { class: 'roles-note' }, note) : null);
  }
  const shown = groupRoles(orderedRoles(l)).slice(0, max);
  const rest = Math.max(l.rolesTotal || 0, l.roles.length) - shown.reduce((n, g) => n + g.size, 0);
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
    for (const { r, s, orgs } of groupRoles(l.roles.filter((x) => x.fit !== 'kapali'))) out.push({ l, r, s, orgs, away: hasLocal && !r.local, rank: r.fit === 'hedef' ? 0 : r.local ? 1 : hasLocal ? 4 : 2 });
  }
  const cnt = (e) => (e.r && e.r.count) || 0;
  return out.sort((a, b) => a.rank - b.rank || cmpDeadline(a.l, b.l) || cnt(b) - cnt(a));
}
const isWideTile = (e) => (e.r ? e.r.fit === 'hedef' || e.r.places.length > 2 : e.l.level === 'uygun');
function roleTile(e, i = 0) {
  const { l, r } = e, v = display(l), wide = isWideTile(e), n = daysLeft(l.deadline);
  const shortInst = v.inst.split(' – ')[0];
  let ic, tone, over = '', main, sub, count;
  if (r) {
    [ic, tone] = jobType(r.name);
    const s = e.s;
    main = s.main; over = s.over; count = r.count;
    sub = [e.orgs.length ? e.orgs.join(', ') : shortInst, localPlaces(r).join(', ')].filter(Boolean).join(' · ');
  } else {
    [ic, tone] = instType(v.inst);
    if (tone === 'gray') tone = 'slate';
    count = l.headcount;
    if (wide) { over = v.inst; main = v.title; sub = l.rolesNote; } else { main = l.kind ? capFirst(l.kind) : v.title; sub = shortInst; }
  }
  const due = n == null || isExpired(l) ? null : h('span', { class: 'rt-due' + (n <= 3 ? ' rt-due--urgent' : '') }, icon('clock', 'icon--xs'),
    n === 0 ? 'Bugün' : n === 1 ? 'Yarın' : `${n} gün`, h('span', { class: 'sr-only' }, n > 1 ? ' kaldı' : ' son gün'));
  const flag = r && r.fit === 'hedef' ? h('span', { class: 'rt-flag' }, icon('star', 'icon--xs'), 'Hedef kadro')
    : !r && wide ? h('span', { class: 'rt-flag' }, icon('checkCircle', 'icon--xs'), 'Uygun') : null;
  const loc = r && r.local ? h('span', { class: 'rt-loc rt-loc--local' }, icon('pin', 'icon--xs'), r.count && r.local < r.count ? `${homeCity()} ${r.local}` : homeCity())
    : h('span', { class: 'rt-loc' }, e.away ? 'Diğer iller' : locText(l));
  const isNew = l.isNew && itemOf(l.id).seen !== true;
  const countEl = count ? h('span', { class: 'rt-count' }, h('b', null, fmtNum(count)), 'kişi') : r && r.level ? h('span', { class: 'rt-count' }, EDU[r.level]) : null;
  const el = h('a', { class: `rt tone--${tone}${wide ? ' rt--wide' : ''}${isNew ? ' is-new' : ''}`, href: '#ilan/' + encodeURIComponent(l.id), 'data-open': l.id },
    h('span', { class: 'rt-top' }, h('span', { class: 'rt-glyph', 'aria-hidden': 'true' }, icon(ic)), flag, due),
    h('span', { class: 'rt-name' }, main),
    sub || over ? h('span', { class: 'rt-inst' }, [over, sub].filter(Boolean).join(' · ')) : null,
    h('span', { class: 'rt-foot' }, countEl, loc),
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
function deadlineEl(info, withDate = true) {
  const frac = info.days == null || info.days < 0 ? 0 : Math.max(0.07, Math.min(1, info.days / 14));
  return h('span', { class: `deadline deadline--${info.kind}` }, ring(frac),
    h('span', { class: 'deadline-text' }, info.text), info.date && withDate ? h('span', { class: 'deadline-date' }, '· ' + info.date) : null);
}
const shortSource = (l) => l.sourceName.replace(/\s*\(.*\)\s*$/, '');
/* Son başvuru tarihi olmayan özel sektör ilanında yayın tarihi gösterilir */
function postedEl(l) {
  const t = postedText(l);
  return h('span', { class: 'deadline deadline--posted' }, icon('clock', 'icon--sm'),
    h('span', { class: 'deadline-text' }, t ? [h('span', { class: 'sr-only' }, 'Yayın: '), t] : 'Açık ilan'));
}
/* Karttaki hızlı işlemler: ilanı açmadan kaydet ya da gizle */
function quickActions(l) {
  const st = statusOf(l.id), title = display(l).title;
  if (APPLIED.has(st)) return null;
  const redraw = (btn, sel) => {
    const next = card(l);
    next.style.animation = 'none';
    btn.closest('.card').replaceWith(next);
    next.querySelector(sel)?.focus({ preventScroll: true });
  };
  if (st === 'ilgilenmiyorum') {
    return h('span', { class: 'card-acts' }, h('button', { class: 'card-act', type: 'button', 'aria-label': `${title}: yeniden göster`, onclick: () => {
      patchItem(l.id, { status: 'yeni' }); announce('İlan yeniden listede'); renderCurrent();
    } }, icon('undo')));
  }
  const saved = st === 'inceliyorum';
  const save = h('button', { class: 'card-act card-save' + (saved ? ' is-on' : ''), type: 'button', 'aria-pressed': String(saved), 'aria-label': `${title}: kaydet` }, icon('bookmark'));
  save.addEventListener('click', () => {
    patchItem(l.id, { status: saved ? 'yeni' : 'inceliyorum' }, l);
    announce(saved ? 'Kayıtlardan çıkarıldı' : 'Kaydedildi. Başvurular bölümünde bulabilirsiniz');
    if (state.tab === 'basvurularim') renderCurrent(); else redraw(save, '.card-save');
  });
  const hide = h('button', { class: 'card-act', type: 'button', 'aria-label': `${title}: gizle` }, icon('x'));
  hide.addEventListener('click', () => {
    const before = store.items[l.id] ? { ...store.items[l.id] } : null;
    patchItem(l.id, { status: 'ilgilenmiyorum' }, l);
    const el = hide.closest('.card'), near = el.nextElementSibling || el.previousElementSibling;
    el.classList.add('is-leaving');
    setTimeout(() => {
      renderCurrent();
      if (near) document.querySelector(`[data-card-id="${CSS.escape(near.dataset.cardId)}"] .card-link`)?.focus({ preventScroll: true });
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200);
    announce('İlan gizlendi', ['Geri al', () => {
      if (before) store.items[l.id] = before; else delete store.items[l.id];
      saveStore(); renderCurrent();
    }]);
  });
  return h('span', { class: 'card-acts' }, save, hide);
}
function card(l) {
  const st = statusOf(l.id), info = deadlineInfo(l), seen = itemOf(l.id).seen === true, v = display(l), oz = isOzel(l);
  const chips = oz ? [...(l.facts.salary ? [['pay', l.facts.salary]] : []), ...factChips(l)].slice(0, 4) : [];
  const middle = !oz ? kadroStrip(l)
    : chips.length ? h('ul', { class: 'jchips' }, chips.map(([tone, text]) => h('li', { class: 'jchip' + (tone ? ` jchip--${tone}` : '') }, text))) : null;
  return h('article', { class: `card card--${l.level}${st === 'ilgilenmiyorum' ? ' card--dim' : ''}`, 'data-card-id': l.id },
    h('div', { class: 'card-head' }, oz ? famGlyph(l.family) : glyph(v.inst),
      h('div', { class: 'card-headtext' }, h('span', { class: 'card-inst' }, v.inst),
        h('span', { class: 'card-sub' }, h('span', null, [oz ? ozelPlace(l) : locText(l), shortSource(l)].filter(Boolean).join(' · ')))),
      quickActions(l)),
    h('h3', { class: 'card-title' }, h('a', { class: 'card-link', href: '#ilan/' + encodeURIComponent(l.id), 'data-open': l.id }, v.title)),
    middle,
    h('div', { class: 'card-foot' }, oz && !l.deadline ? postedEl(l) : deadlineEl(info, st === 'yeni'),
      h('span', { class: 'card-pills' }, l.isNew && !seen && st === 'yeni' ? h('span', { class: 'new-pill' }, 'Yeni') : null, st !== 'yeni' ? statusChip(l.id) : matchBadge(l.level))));
}
/* Sıkışık liste satırı: takvim ve "şartına bakılacak" bölümlerinde kullanılır */
function lrow(l, note = '', when = null) {
  const v = display(l), oz = isOzel(l), info = deadlineInfo(l);
  const side = when !== null ? when : info.days == null ? (oz ? postedText(l) : '') : info.days === 0 ? `Bugün${clockText(l) ? ' ' + clockText(l) : ''}` : info.days === 1 ? 'Yarın' : info.date;
  return h('a', { class: 'lrow', href: '#ilan/' + encodeURIComponent(l.id), 'data-open': l.id },
    oz ? famGlyph(l.family, 'glyph--row') : glyph(v.inst, 'glyph--row'),
    h('span', { class: 'lrow-main' }, h('span', { class: 'lrow-title' }, v.title),
      h('span', { class: 'lrow-sub' }, note || [v.inst, oz ? ozelPlace(l) : locText(l)].filter(Boolean).join(' · '))),
    side ? h('span', { class: `lrow-side lrow-side--${info.kind}` }, side) : null, icon('chevronRight', 'icon--sm lrow-go'));
}
/* İlanda önce bakılması gereken nokta */
function openQuestion(l) {
  const c = l.checks.find((x) => x.s === 'yok') || l.checks.find((x) => x.s === 'uyari') || l.checks.find((x) => x.s === 'soru');
  return c ? c.t : l.warnings[0] || '';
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
function greeting(d) { const hr = d.getHours(); return hr < 5 || hr >= 23 ? 'İyi geceler' : hr < 12 ? 'Günaydın' : hr < 18 ? 'İyi günler' : 'İyi akşamlar'; }
const isLive = (l) => statusOf(l.id) !== 'ilgilenmiyorum';
const applyTarget = (l) => (isOzel(l) ? l.url : l.applyUrl || l.officialUrl || l.url);
/* Başvuru bağlantısı: açıldığı hatırlanır, dönünce "Başvurdunuz mu?" diye sorulur */
function applyLink(l, cls, ...children) {
  const a = extLink(applyTarget(l), cls, ...children, h('span', { class: 'sr-only' }, ' (yeni sekmede açılır)'));
  a.addEventListener('click', () => {
    if (APPLIED.has(statusOf(l.id))) return;
    patchItem(l.id, { openedAt: toYmd(new Date()) }, l);
    state.homeDirty = true;
  });
  return a;
}
function markApplied(l) {
  patchItem(l.id, { status: 'basvurdum', appliedAt: itemOf(l.id).appliedAt || toYmd(new Date()), openedAt: null }, l);
  announce('Başvurunuz kaydedildi');
  if (dlg.open && state.detailId === l.id) buildDetail(l);
  renderCurrent();
}
/* Bu kart yalnızca önemli ilanlara ayrılmıştır: Antalya'da KPSS ile alınan, liseye uygun kadrolar ve kâtiplik.
 * Aralarında öncelik yoktur; son günü yakın olan üstte durur.
 * Seçim taramada yapılır (collector/onem.mjs); temizlik kadroları bu karta girmez, listelerde durur. */
const FOR_NAME = 'Reyhan';
const IMPORTANT_KIND = { katip: 'Kâtiplik alımı', kpss: 'Antalya KPSS alımı' };
const importantOf = (open) => open.filter((l) => l.important && !APPLIED.has(statusOf(l.id))).sort((a, b) => cmpDeadline(a, b) || b.score - a.score);
const forLine = (text = `${FOR_NAME}, senin için önemli`) => h('p', { class: 'tk-for' }, icon('star'), text);
/* Önemli ilan olmayan gün: kart yerinde kalır, nereye bakıldığını ve sonucu söyler */
const KEY_SOURCES = { adalet: 'Adalet Bakanlığı', kariyerkapisi: 'Kariyer Kapısı', osym: 'ÖSYM', ilangov: 'ilan.gov.tr' };
function calmCard(d) {
  const handled = d.listings.some((l) => l.important && !isExpired(l));
  const name = (x) => KEY_SOURCES[x.id], keys = d.sources.filter(name), down = keys.filter((x) => x.state !== 'ok'), up = keys.filter((x) => x.state === 'ok');
  const join = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} ve ${a.at(-1)}` : a[0]);
  return h('section', { class: 'tk tk--calm', 'aria-labelledby': 'hero-h' },
    h('div', { class: 'tk-top' }, forLine(FOR_NAME),
      h('h2', { class: 'tk-title', id: 'hero-h' }, handled ? 'Önemli ilanların hepsi elden geçti' : 'Bugün senin için uygun bir şey yok'),
      h('p', { class: 'tk-sub' }, d.generatedAt ? `Son tarama ${relTime(d.generatedAt)}` : '')),
    h('div', { class: 'tk-stub' }, h('ul', { class: 'tk-checks' },
      up.length ? h('li', null, icon('checkCircle'), h('span', null, `${join(up.map(name))} tarandı`)) : null,
      down.length ? h('li', { class: 'is-warn' }, icon('alert'), h('span', null, `${join(down.map(name))} bu taramada okunamadı; sitesinden bakın`)) : null,
      h('li', null, icon('bell'), h('span', null, 'Kâtiplik ya da Antalya KPSS alımı çıktığı gün burada görünür, telefona bildirim gelir')))));
}
/* Kapanış bileti: üstte kalan süre, altta uygunluk ve yapılacak iş; öteki önemli ilanlar koçanda sıralanır */
function heroCard(l, others = []) {
  const v = display(l), n = daysLeft(l.deadline), near = n != null && n <= 3, end = endOf(l);
  const ok = l.checks.filter((c) => c.s === 'ok').length, warn = l.checks.find((c) => c.s === 'uyari' || c.s === 'yok') || l.checks.find((c) => (c.k === 'konum' || c.k === 'ogrenim') && c.s === 'soru');
  // Bakanlık başlıkları çok uzun olabilir: "… Üzere Sözleşmeli Personel Alımı İlanı [Zabıt Kâtibi, Mübaşir, …]"
  const names = l.important.roles.join(', '), long = v.title.length > 80 && names;
  const place = isOzel(l) ? ozelPlace(l) : locText(l);
  const link = { href: '#ilan/' + encodeURIComponent(l.id), 'data-open': l.id };
  let route = null;
  if (end) {
    // Yayın gününden kapanışa kadar geçen sürenin oranı; yayın günü bilinmiyorsa son iki hafta esas alınır
    const from = parseYmd(l.publishedAt), start = from && from < end ? from.getTime() : end.getTime() - 14 * 864e5;
    const track = h('i');
    track.style.setProperty('--p', Math.max(.03, Math.min(.97, (Date.now() - start) / (end.getTime() - start))).toFixed(3));
    route = h('div', { class: 'tk-route' }, h('div', { class: 'tk-track', 'aria-hidden': 'true' }, track),
      h('p', { class: 'tk-ends' }, h('span', null, from ? `Yayın ${fmtYmd(l.publishedAt, fmtDayMonth)}` : ''),
        h('span', null, `Kapanış ${n === 0 ? 'bugün' : fmtYmd(l.deadline, fmtDayMonth)} ${clockText(l)}`.trim())));
  }
  return h('section', { class: 'tk' + (near ? ' tk--near' : '') + (end ? ' has-clock' : ''), 'aria-labelledby': 'hero-h' },
    h('div', { class: 'tk-top' }, forLine(),
      h('div', { class: 'tk-head' }, h('span', { class: 'tk-kicker' }, IMPORTANT_KIND[l.important.kind]), h('span', { class: 'tk-org' }, v.inst)),
      end ? h('p', { class: 'tk-clock' }, countdown(l), h('span', { class: 'sr-only' }, ' kaldı')) : null,
      h('h2', { class: 'tk-title', id: 'hero-h' }, h('a', link, long ? `${names} alımı` : v.title)),
      h('p', { class: 'tk-sub' }, [long ? '' : names, place, l.headcount ? `${fmtNum(l.headcount)} kişi` : ''].filter(Boolean).join(' · ')),
      route),
    h('div', { class: 'tk-stub' },
      ok || warn ? h('ul', { class: 'tk-checks' },
        ok ? h('li', null, icon('checkCircle'), h('span', null, `${ok} şart size uyuyor`)) : null,
        warn ? h('li', { class: 'is-warn' }, icon('alert'), h('span', null, warn.t)) : null) : null,
      h('div', { class: 'tk-actions' },
        h('a', { class: 'btn btn--primary', ...link }, 'Ayrıntılar'),
        applyTarget(l) ? applyLink(l, 'btn btn--secondary', isOzel(l) ? 'İlanı aç' : 'Başvuruya git', icon('external')) : null),
      others.length ? h('div', { class: 'tk-more' }, h('h3', null, 'Bunlar da önemli'), others.slice(0, 4).map((o) => lrow(o, `${IMPORTANT_KIND[o.important.kind]} · ${display(o).inst}`))) : null));
}
/* Ana sayfanın başlığı günün özetidir: ne kapanıyor, ne yeni */
function headline(open, fresh, hasKey) {
  const closing = open.filter((l) => daysLeft(l.deadline) === 0 && !APPLIED.has(statusOf(l.id)) && (l.level === 'uygun' || statusOf(l.id) === 'inceliyorum')).length;
  const qty = (n) => (n === 1 ? 'bir ilan' : `${n} ilan`), time = (t) => h('span', { class: 'hl hl--time' }, t), mark = (t) => h('span', { class: 'hl' }, t);
  if (closing && fresh.length) return ['Bugün ', time(qty(closing)), ' kapanıyor, ', mark(`${fresh.length} yeni ilan`), ' var.'];
  if (closing) return ['Bugün ', time(qty(closing)), ' kapanıyor.'];
  if (fresh.length) return [hasKey ? 'Size uyabilecek ' : 'Bugün ', mark(fresh.length === 1 ? 'yeni bir ilan' : `${fresh.length} yeni ilan`), ' var.'];
  const ok = open.filter((l) => l.level === 'uygun').length;
  return ok ? ['Yeni ilan yok, ', mark(`${ok} ilan`), hasKey ? ' size açık.' : ' açık.'] : ['Bugün yeni ilan yok.'];
}
/* Yapılacaklar: kullanıcının kendi kayıtlarından ve son günlerden üretilir */
function buildTodos(open, heroId, fresh, showFresh) {
  const out = [];
  const go = (id) => () => openDetail(id);
  for (const id of Object.keys(store.items)) {
    const it = itemOf(id), st = statusOf(id);
    if (st === 'ilgilenmiyorum' || (st === 'yeni' && !it.openedAt)) continue;
    const l = getListing(id);
    if (!l) continue;
    const title = display(l).title;
    if (it.openedAt && !APPLIED.has(st)) {
      out.push({ rank: 1, ic: 'send', tone: 'blue', title: 'Başvuruyu tamamladınız mı?', sub: title, onclick: go(l.id),
        actions: [['Evet', () => markApplied(l)], ['Hayır', () => { patchItem(l.id, { openedAt: null }); renderCurrent(); }]] });
    } else if (st === 'basvurdum' || st === 'sonuc_bekliyorum') {
      const since = Math.max(0, -(daysLeft(it.appliedAt || ymd(it.updatedAt)) ?? 0));
      if (it.followAt ? daysLeft(it.followAt) <= 0 : since >= (isOzel(l) ? 7 : 14)) {
        out.push({ rank: 3, ic: 'bell', tone: 'amber', title: isOzel(l) ? 'Geri dönüş geldi mi?' : 'Sonuç açıklandı mı?', sub: `${title} · başvurudan ${since} gün geçti`, onclick: go(l.id),
          actions: [['Baktım', () => { patchItem(l.id, { followAt: toYmd(addDays(today(), 7)) }); announce('Bir hafta sonra yeniden hatırlatılacak'); renderCurrent(); }]] });
      }
    } else if (st === 'inceliyorum' && l.id !== heroId && !isExpired(l)) {
      const d = -(daysLeft(ymd(it.updatedAt)) ?? 0), n = daysLeft(l.deadline);
      if (d >= 3 && (n == null || n > 3)) out.push({ rank: 4, ic: 'eye', tone: 'purple', title: `${d} gündür inceliyorsunuz`, sub: title, onclick: go(l.id) });
    }
  }
  for (const l of open) {
    const n = daysLeft(l.deadline), st = statusOf(l.id);
    if (l.id === heroId || n == null || n > 3 || APPLIED.has(st) || itemOf(l.id).openedAt || !(l.level === 'uygun' || st === 'inceliyorum')) continue;
    out.push({ rank: 2, ic: 'clock', tone: 'red', title: n === 0 ? 'Bugün son gün' : n === 1 ? 'Yarın son gün' : `Son ${n} gün`, sub: display(l).title, onclick: go(l.id) });
  }
  if (fresh.length) out.push({ rank: 5, ic: 'sparkles', tone: 'teal', title: `${fresh.length} yeni ilan`, sub: [...new Set(fresh.map((l) => (isOzel(l) ? l.title : display(l).inst.split(' – ')[0])))].slice(0, 3).join(', '), onclick: showFresh });
  const done = DOCS.filter((d) => store.docs[d.id]).length;
  if (done < DOCS.length) out.push({ rank: 6, ic: 'doc', tone: 'slate', title: done ? 'Eksik belgeleri tamamlayın' : 'Belgelerinizi hazırlayın', sub: `${DOCS.length} belgeden ${done} tanesi hazır`, onclick: () => goTab('belgeler') });
  return out.sort((a, b) => a.rank - b.rank).slice(0, 6);
}
function todoRow(t) {
  return h('li', { class: 'todo' },
    h('button', { class: 'todo-main', type: 'button', onclick: t.onclick },
      h('span', { class: `jg todo-ic tone--${t.tone}`, 'aria-hidden': 'true' }, icon(t.ic)),
      h('span', { class: 'todo-text' }, h('span', { class: 'todo-title' }, t.title), h('span', { class: 'todo-sub' }, t.sub)),
      t.actions ? null : icon('chevronRight', 'icon--sm lrow-go')),
    t.actions ? h('span', { class: 'todo-acts' }, t.actions.map(([label, fn], i) => h('button', { class: 'todo-btn' + (i ? '' : ' is-main'), type: 'button', onclick: fn }, label))) : null);
}
/* Son gün takvimi: üç haftalık şerit; güne dokununca o gün kapanan ilanlar görünür */
const CAL_DAYS = 21;
const fmtWeekday = new Intl.DateTimeFormat('tr-TR', { weekday: 'short' });
const fmtMonth = new Intl.DateTimeFormat('tr-TR', { month: 'short' });
function calendarStrip(items) {
  const by = new Map();
  for (const l of [...items].sort(cmpDeadline)) {
    const n = daysLeft(l.deadline);
    if (n == null || n < 0 || n >= CAL_DAYS) continue;
    if (!by.has(n)) by.set(n, []);
    by.get(n).push(l);
  }
  if (!by.size) return null;
  const out = h('div', { class: 'cal-list' });
  const strip = h('div', { class: 'cal', role: 'group', 'aria-label': 'Son başvuru günleri' });
  const pick = (n) => {
    for (const b of strip.children) b.setAttribute('aria-pressed', String(b.dataset.n === String(n)));
    const rows = by.get(n);
    out.replaceChildren(...rows.slice(0, 6).map((l) => lrow(l, '', clockText(l)))); // gün zaten seçili; yalnızca saat yazılır
    if (rows.length > 6) out.append(h('p', { class: 'cal-more' }, `+${rows.length - 6} ilan daha`));
  };
  for (let n = 0; n < CAL_DAYS; n++) {
    const d = addDays(today(), n), rows = by.get(n);
    strip.append(h('button', { class: 'cal-day' + (n === 0 ? ' is-today' : ''), type: 'button', disabled: !rows, 'data-n': n, 'aria-pressed': 'false',
      'aria-label': `${fmtDayMonth.format(d)}: ${rows ? `${rows.length} son başvuru` : 'son başvuru yok'}`, onclick: () => pick(n) },
    h('span', { class: 'cal-w' }, d.getDate() === 1 ? fmtMonth.format(d) : n === 0 ? 'Bugün' : fmtWeekday.format(d)), h('b', null, String(d.getDate())),
    h('span', { class: 'cal-n', 'aria-hidden': 'true' }, rows ? rows.slice(0, 3).map(() => h('i')) : null)));
  }
  pick(Math.min(...by.keys()));
  return h('div', { class: 'panel cal-panel' }, strip, out);
}
const SRC_STATE = { ok: ['', 'Çalışıyor'], onbellek: [' dot--warn', 'Son kayıt kullanıldı'], hata: [' dot--bad', 'Hata'], durduruldu: [' dot--off', 'Durduruldu'] };
function healthCard(d) {
  // KPSS (kamu) kaynakları; taraması bilinçli olarak durdurulan site eksik sayılmaz, Ayarlar'da yazar
  const kamu = d.sources.filter((x) => x.sector !== 'ozel' && x.state !== 'durduruldu' && x.id !== 'sabit');
  const good = kamu.filter((x) => x.state === 'ok').length, bad = kamu.filter((x) => x.state !== 'ok');
  if (!kamu.length) return null;
  return h('button', { class: 'health', type: 'button', onclick: () => { goTab('ayarlar'); document.getElementById('h-kaynak')?.scrollIntoView({ block: 'start' }); } },
    h('span', { class: 'dot' + (bad.length ? ' dot--warn' : ''), 'aria-hidden': 'true' }),
    h('span', { class: 'health-text' }, h('strong', null, bad.length ? `${kamu.length} KPSS kaynağından ${good} tanesi okundu` : `${good} KPSS kaynağının tamamı okundu`),
      h('span', null, [d.generatedAt ? `Son tarama ${relTime(d.generatedAt)}` : '', bad.length ? `eksik: ${bad.map((x) => x.name.replace(/\s*\(.*\)\s*$/, '')).join(', ')}` : ''].filter(Boolean).join(' · '))),
    icon('chevronRight', 'icon--sm lrow-go'));
}
/* Özel sektör listesinin tazeliği: kaç site ne zaman okundu, bugün kaç ilan eklendi */
function freshNote(d, ozel) {
  const sites = d.sources.filter((x) => x.sector === 'ozel' && x.state !== 'durduruldu'), ok = sites.filter((x) => x.state === 'ok').length;
  if (!ok || !d.generatedAt) return null;
  const n = ozel.filter((l) => l.isNew).length;
  return h('p', { class: 'fresh-note' }, icon('refresh', 'icon--sm'), h('span', null, `${ok === sites.length ? `${ok} site` : `${sites.length} siteden ${ok} tanesi`} ${relTime(d.generatedAt)} tarandı · ${n ? `bugün ${n} yeni ilan` : 'bugün yeni ilan yok'}`));
}
const WIDE = window.matchMedia('(min-width: 1080px)');
WIDE.addEventListener('change', () => { if (state.tab === 'bugun' && state.data) renderCurrent(); });
function renderBugun(root) {
  const now = new Date();
  state.homeDirty = false; state.homeDay = toYmd(now);
  if (!state.data) { root.append(viewHead('bugun', greeting(now), fmtDay.format(now)), loadingOrError()); return; }
  const d = state.data;
  const open = d.listings.filter((l) => isRelevant(l) && !isExpired(l) && isLive(l));
  const kamu = open.filter((l) => !isOzel(l)), ozel = open.filter(isOzel);
  const fresh = open.filter((l) => l.isNew && itemOf(l.id).seen !== true).sort((a, b) => isOzel(a) - isOzel(b) || byScore(a, b));
  const nKamu = kamu.filter((l) => l.level === 'uygun').length, nOzel = ozel.filter((l) => l.level === 'uygun').length;
  const [hero, ...others] = importantOf(open);
  // Kart "uygun bir şey yok" derken üstündeki cümle tersini söylememeli
  const lead = !hero && open.length ? `Aşağıda bakabileceğiniz ${open.length} açık ilan var.`
    : nKamu || nOzel ? `Şartları size uyan ${[nKamu ? `${nKamu} kamu` : '', nOzel ? `${nOzel} özel sektör` : ''].filter(Boolean).join(' ve ')} ilanı açık.`
    : open.length ? `${open.length} açık ilanın şartlarına bakmanız gerekiyor.` : 'Bugün açık ilan yok.';
  const head = viewHead('bugun', headline(open, fresh, Boolean(hero)), `${greeting(now)}, ${fmtDay.format(now)}`, lead);
  head.classList.add('view-head--home');
  // Geniş ekranda takvim ve yapılacaklar sağ sütuna geçer; telefonda her şey tek sıra akar
  const wide = WIDE.matches, main = h('div', { class: 'home-main' }), side = wide ? h('div', { class: 'home-side' }) : main;
  root.append(head, wide ? h('div', { class: 'home-cols' }, main, side) : main);

  const showAll = (filters, sort) => () => {
    store.prefs.filters = { ...DEFAULT_FILTERS(), ...filters };
    if (sort) store.prefs.sort = sort;
    state.query = ''; state.limit = PAGE_SIZE; ilanlarBuilt = false; saveStore(); goTab('ilanlar');
  };
  const moreLink = (label, onclick) => h('button', { class: 'link-more', type: 'button', onclick }, label, icon('chevronRight', 'icon--sm'));
  const section = (id, title, count, body, more) => h('section', { class: 'section', id, 'aria-labelledby': id + '-h' },
    h('div', { class: 'section-head' }, h('h2', { id: id + '-h', tabindex: '-1' }, title, count ? h('span', { class: 'count' }, String(count)) : null), more || null), body);

  if (d.generatedAt && (Date.now() - d.generatedAt.getTime()) / 36e5 > STALE_HOURS) {
    main.append(h('p', { class: 'notice notice--warn' }, icon('info'),
      h('span', null, `Liste ${relTime(d.generatedAt)} güncellendi; tarama aksamış olabilir. Önemli bir ilanı kaçırmamak için bugün resmî siteleri de kontrol etmenizde fayda var.`)));
  }
  main.append(hero ? heroCard(hero, others) : calmCard(d));

  const todos = buildTodos(open, hero && hero.id, fresh, showAll({}, 'yeni'));
  if (todos.length) side.append(section('sec-yap', 'Yapılacaklar', 0, h('ul', { class: 'panel todos' }, todos.map(todoRow))));

  // Kadro kartları: hangi işlerin arandığı ilana girmeden görünür
  const entries = roleEntries(kamu);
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
    main.append(section('sec-kadro', 'Kamu kadroları', 0, h('div', null, grid, more), moreLink('Tümü', showAll({ sektor: ['kamu'] }))));
  } else {
    main.append(section('sec-kadro', 'Kamu kadroları', 0, emptyBox('landmark', 'Şu an açık kamu kadrosu yok', 'Kaynaklar her gün taranıyor. Yeni kadro açılınca burada görünür ve bildirim gelir.')));
  }

  const cal = calendarStrip(open);
  if (cal) side.append(section('sec-takvim', 'Son gün takvimi', 0, cal));

  if (ozel.length) {
    const byFresh = (a, b) => (a.level === 'uygun' ? 0 : 1) - (b.level === 'uygun' ? 0 : 1) || (b.publishedAt || '').localeCompare(a.publishedAt || '') || b.score - a.score;
    const order = (id) => { const i = FAMILY_ORDER.indexOf(id); return i < 0 ? 99 : i; };
    const fams = d.families.map((f) => ({ ...f, items: ozel.filter((l) => l.family === f.id).sort(byFresh) }))
      .filter((f) => f.items.length).sort((a, b) => order(a.id) - order(b.id));
    if (!fams.some((f) => f.id === state.homeFam)) state.homeFam = '';
    // "Tümü": her alandan sırayla birer ilan alınır ki ilk bakışta iş çeşitleri görünsün
    const mixed = [];
    const longest = Math.max(0, ...fams.map((f) => f.items.length));
    for (let i = 0; i < longest; i++) for (const f of fams) if (f.items[i]) mixed.push(f.items[i]);
    const perPage = 6;
    const grid = h('div', { class: 'jc-grid' });
    const allBtn = h('button', { class: 'btn btn--secondary btn--block rt-more', type: 'button' });
    const chipRow = h('div', { class: 'fam-row', role: 'group', 'aria-label': 'İş alanı' });
    const sites = h('p', { class: 'xsites' });
    const paint = () => {
      const fam = fams.find((f) => f.id === state.homeFam);
      const items = fam ? fam.items : mixed;
      grid.replaceChildren(...items.slice(0, perPage).map(jobCard));
      allBtn.textContent = fam ? `${fam.short} ilanlarının tümü (${items.length})` : `Özel sektör ilanlarının tümü (${ozel.length})`;
      allBtn.onclick = showAll({ sektor: ['ozel'], alan: fam ? [fam.id] : [] });
      sites.replaceChildren(h('span', null, 'Otomatik taranamayan sitelerde arayın:'), ...siteSearch(state.homeFam).map(([name, url]) =>
        extLink(url, 'xsite', name, icon('external', 'icon--xs'), h('span', { class: 'sr-only' }, ' (yeni sekmede açılır)'))));
      for (const b of chipRow.children) b.setAttribute('aria-pressed', String(b.dataset.fam === state.homeFam));
    };
    const famChip = (id, label, count) => h('button', { class: 'fam', type: 'button', 'data-fam': id, 'aria-pressed': 'false',
      onclick: () => { state.homeFam = id; paint(); announce(`${label}: ${count} ilan`); } }, label, h('span', { class: 'fam-n' }, String(count)));
    chipRow.append(famChip('', 'Tümü', ozel.length), ...fams.map((f) => famChip(f.id, f.short, f.items.length)));
    paint();
    main.append(section('sec-ozel', 'Özel sektör', ozel.length, h('div', null, freshNote(d, ozel), chipRow, grid, allBtn, sites)));
  }

  // Kesinleşmeyen kamu ilanları: her satırda ilanda neye bakılacağı yazar
  const check = kamu.filter((l) => l.level === 'incele' && (!hero || l.id !== hero.id)).sort(byScore);
  if (check.length) {
    main.append(section('sec-kontrol', 'Şartına bakılacak kamu ilanları', check.length,
      h('div', { class: 'panel' }, check.slice(0, 6).map((l) => lrow(l, openQuestion(l)))),
      check.length > 6 ? moreLink('Tümü', showAll({ sektor: ['kamu'], uygunluk: ['incele'] })) : null));
  }
  const health = healthCard(d);
  if (health) side.append(h('div', { class: 'section' }, health));
}

/* ---------- İlanlar ---------- */
let ilanlarBuilt = false;
function filteredListings() {
  const f = store.prefs.filters, q = fold(state.query).split(/\s+/).filter(Boolean);
  const out = state.data.listings.filter((l) => {
    if (f.konum.length && !f.konum.includes(l.scope)) return false;
    if (f.uygunluk.length && !f.uygunluk.includes(l.level)) return false;
    if (f.durum.length ? !f.durum.includes(statusOf(l.id)) : statusOf(l.id) === 'ilgilenmiyorum') return false;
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
  // Hızlı kapsam: en sık kullanılan ayrım, süzgeç panelini açmadan seçilir
  const SCOPE_SET = [['tumu', 'Tümü', [], []], ['kamu', 'Kamu', ['kamu'], []], ['ozel', 'Özel', ['ozel'], []], ['evden', 'Evden', ['ozel'], ['evden']]];
  const current = f.sektor.length !== 1 ? 'tumu' : f.sektor[0] === 'kamu' ? 'kamu' : f.alan.length === 1 && f.alan[0] === 'evden' ? 'evden' : 'ozel';
  const scopeSeg = segmented('kapsam', SCOPE_SET.map(([k, label]) => [k, label]), current, (k) => {
    const [, , sektor, alan] = SCOPE_SET.find((x) => x[0] === k);
    f.sektor = sektor; f.alan = alan; state.limit = PAGE_SIZE; ilanlarBuilt = false; saveStore(); renderCurrent();
    $(`input[name="kapsam"][value="${k}"]`)?.focus({ preventScroll: true });
  });
  scopeSeg.setAttribute('aria-label', 'İlan türü');
  let timer;
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { state.query = search.value; state.limit = PAGE_SIZE; renderIlanList(); }, 120); });
  const panel = h('div', { class: 'filter-panel', id: 'filter-panel', hidden: !store.prefs.filtersOpen },
    families.length && current !== 'kamu' && current !== 'evden' ? group('İş alanı', 'alan', families.map((x) => [x.id, x.short])) : null,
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
    onclick: () => { const open = panel.hidden; panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); store.prefs.filtersOpen = open; saveStore(); } }, icon('filter'), 'Filtreler', h('span', { class: 'filter-n', id: 'filter-n' }));
  const sort = h('select', { class: 'select', id: 'sort', 'aria-label': 'Sıralama' }, SORTS.map(([k, label]) => h('option', { value: k, selected: store.prefs.sort === k }, label)));
  sort.addEventListener('change', () => { store.prefs.sort = sort.value; changed(); });
  root.append(viewHead('ilanlar', 'İlanlar'),
    h('div', { class: 'toolbar' }, h('div', { class: 'search' }, icon('search'), search), scopeSeg,
      h('div', { class: 'toolbar-row' }, toggle, h('div', { class: 'select-wrap' }, sort, icon('chevronDown', 'icon--sm')))),
    panel,
    h('div', { class: 'section' }, h('h2', { class: 'sr-only' }, 'Sonuçlar'),
      h('p', { class: 'result-line', id: 'result-line', role: 'status' }), h('div', { id: 'ilan-list' })));
}
function renderIlanList() {
  const host = $('#ilan-list'); if (!host || !state.data) return;
  const f = store.prefs.filters, items = filteredListings(), total = state.data.listings.length;
  const base = DEFAULT_FILTERS(), same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  const nFilter = ['konum', 'uygunluk', 'durum'].filter((k) => !same(f[k], base[k])).length + (f.alan.length && !same(f.alan, ['evden']) ? 1 : 0) + (f.hideExpired ? 0 : 1);
  const badge = $('#filter-n');
  if (badge) { badge.textContent = nFilter ? String(nFilter) : ''; badge.hidden = !nFilter; }
  const parts = [];
  if (f.sektor.length === 1) parts.push(SECTORS[f.sektor[0]]);
  if (f.alan.length) parts.push(f.alan.map((k) => familyName(k, true)).filter(Boolean).join(', '));
  if (f.konum.length && f.konum.length < 3 && !same(f.konum, base.konum)) parts.push(f.konum.map((k) => SCOPES[k]).join(', '));
  if (f.uygunluk.length && f.uygunluk.length < 3 && !same(f.uygunluk, base.uygunluk)) parts.push(f.uygunluk.map((k) => LEVELS[k].label).join(', '));
  if (f.durum.length) parts.push(f.durum.map((k) => STATUS_LABEL[k]).join(', '));
  $('#result-line').replaceChildren(h('strong', null, `${items.length} ilan`), parts.length ? ' · ' + parts.join(' · ') : items.length < total ? ` · size uyabilecekler (taranan ${total})` : '');
  host.replaceChildren();
  if (!items.length) {
    host.append(total === 0
      ? emptyBox('inbox', 'Henüz ilan yok', 'Liste her sabah yeniden taranır. Yeni ilan çıktığında burada görünecek.')
      : emptyBox('search', 'Bu filtrelerle ilan bulunamadı', 'Aramayı kısaltmayı ya da filtreleri genişletmeyi deneyin.',
        h('button', { class: 'btn btn--secondary btn--sm', type: 'button', onclick: () => { store.prefs.filters = { konum: [], uygunluk: [], durum: [], sektor: [], alan: [], hideExpired: false }; state.query = ''; ilanlarBuilt = false; saveStore(); renderCurrent(); } }, 'Tüm ilanları göster')));
    return;
  }
  const shown = items.slice(0, state.limit);
  if (store.prefs.sort === 'uygunluk') {
    for (const [level, title] of [['uygun', 'Şartları size uyan'], ['incele', 'Bir şartına bakılacak'], ['uygun_degil', 'Size uygun görünmeyen']]) {
      const part = shown.filter((l) => l.level === level);
      if (part.length) host.append(h('h3', { class: 'group-h' }, title, h('span', { class: 'count' }, String(items.filter((l) => l.level === level).length))), cardGrid(part));
    }
  } else host.append(cardGrid(shown));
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
    root.append(emptyBox('inbox', 'Henüz takip ettiğiniz ilan yok', 'Beğendiğiniz ilanın kartındaki yer imine dokunun; burada toplanır, son günü yaklaşınca hatırlatılır.',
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
  const colors = { light: '#F2F5F3', dark: '#0A1211' };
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
    h('div', { class: 'row-main' }, h('span', { class: 'row-title' }, s.name.replace(/\s*\(.*\)\s*$/, '')), h('span', { class: 'row-sub' }, s.state === 'durduruldu' ? 'Site otomatik okumaya izin vermiyor; ilanlarına kendi sitesinden bakın'
      : !s.ok ? [s.error || 'Kaynağa ulaşılamadı', s.lastOk ? `son okuma ${fmtYmd(s.lastOk, fmtShort)}` : ''].filter(Boolean).join(' · ')
      : s.cachedAt ? `${fmtShort.format(parseYmd(s.cachedAt))} taraması · ${s.count} ilan` : `${s.count} ilan tarandı`)),
    h('span', { class: 'dot' + SRC_STATE[s.state][0] }), h('span', { class: 'sr-only' }, SRC_STATE[s.state][1]));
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
    h('p', { class: 'small' }, 'Yeni uygun ilan bulunduğunda ve uygun bir ilanın son günü geldiğinde ntfy uygulaması üzerinden bildirim gelir. Tek ilan varsa bildirime dokununca doğrudan o ilan açılır.'),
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
  await copyText(url, 'Bağlantı kopyalandı');
}
async function copyText(text, done) {
  try { await navigator.clipboard.writeText(text); announce(done); }
  catch {
    const ta = h('textarea', { class: 'sr-only', readonly: true }); ta.value = text; dlg.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* yoksay */ }
    ta.remove(); announce(ok ? done : 'Kopyalanamadı; elle seçip kopyalayın');
  }
}
/* "Size uyuyor mu?": her şart için durum ve gerekçe */
function checksEl(l) {
  if (!l.checks.length) return null;
  return h('ul', { class: 'checks' }, l.checks.map((c) => {
    const [ic, sr] = CHECK_STATE[c.s];
    return h('li', { class: `check check--${c.s}` }, icon(ic), h('span', { class: 'check-body' }, h('span', { class: 'check-k' }, CHECK_LABEL[c.k]),
      h('span', { class: 'check-t' }, h('span', { class: 'sr-only' }, sr), c.t)));
  }));
}
/* Başvuru sayfasından dönünce sayfanın altında tek soruyla durum kaydedilir */
function askApplied(l) {
  const foot = $('.sheet-foot', dlg);
  if (!foot || foot.classList.contains('is-asking')) return;
  foot.classList.add('is-asking');
  foot.replaceChildren(h('p', { class: 'ask-q', role: 'status' }, 'Başvuruyu tamamladınız mı?'),
    h('button', { class: 'btn btn--secondary', type: 'button', onclick: () => { patchItem(l.id, { openedAt: null }); buildDetail(l); renderCurrent(); } }, 'Henüz değil'),
    h('button', { class: 'btn btn--primary', type: 'button', onclick: () => markApplied(l) }, 'Evet, başvurdum'));
}
function buildDetail(l) {
  flushNote();
  const it = itemOf(l.id), info = deadlineInfo(l), near = info.days != null && info.days >= 0 && info.days <= 3;
  const block = (title, ...body) => h('section', { class: 'block' }, h('h3', { class: 'block-title' }, title), ...body);
  const meta = [l.sourceName ? `Kaynak: ${l.sourceName}` : '', l.publishedAt ? `Yayın: ${fmtYmd(l.publishedAt)}` : ''].filter(Boolean).join(' · ');

  const appliedLine = h('p', { class: 'small muted', role: 'status' });
  const syncApplied = () => { const a = itemOf(l.id).appliedAt; appliedLine.textContent = a ? `Başvuru tarihi: ${fmtYmd(a)}` : ''; appliedLine.hidden = !a; };
  syncApplied();
  const statusSeg = stepper(statusOf(l.id), (k) => {
    const patch = { status: k, openedAt: null };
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
    h('dt', { class: 'fact-cap' }, cap), h('dd', { class: 'fact-val' + (typeof val === 'string' && val.split(/\s+/).some((w) => w.length > 8) ? ' fact-val--long' : '') }, val), sub ? h('dd', { class: 'fact-sub' }, sub) : null);
  const roleCount = Math.max(l.rolesTotal || 0, l.roles.length);
  const dueTone = info.kind === 'urgent' || info.kind === 'soon' ? info.kind : '';
  const f = l.facts, eduMin = oz ? minEdu(f) : null;
  const facts = oz ? h('dl', { class: 'facts' },
    l.deadline ? fact('Son tarih', fmtShort.format(parseYmd(l.deadline)), info.text, dueTone)
      : f.salary ? fact('Ücret', h('span', { class: 'fact-pay' }, f.salary), 'ilanda yazan')
      : fact('Yayın', l.publishedAt ? fmtShort.format(parseYmd(l.publishedAt)) : '—', postedText(l) || 'Tarih belirtilmemiş'),
    fact('Öğrenim', eduMin ? EDU[eduMin] : '—', eduMin ? (eduMin === 'ilk' || eduMin === 'lise' ? 'yeterli' : 'en az') : f.detail ? 'Şart belirtilmemiş' : 'İlanda yazıyor'),
    f.remote ? fact('Konum', 'Evden', 'şehir fark etmez') : fact('Konum', f.district || homeCity(), f.district ? homeCity() : f.multiCity ? 've başka iller' : ''))
    : h('dl', { class: 'facts' },
      fact('Son tarih', l.deadline ? fmtShort.format(parseYmd(l.deadline)) : '—', !l.deadline ? 'İlandan kontrol edin' : info.days === 0 ? `bugün ${clockText(l)}`.trim() : info.text, dueTone),
      fact('Alınacak', l.headcount ? fmtNum(l.headcount) : roleCount ? String(roleCount) : '—', l.headcount ? 'kişi' : roleCount ? 'kadro' : 'İlanda yazıyor'),
      fact('Konum', l.scope === 'antalya' ? homeCity() : l.scope === 'ulusal' ? 'Türkiye' : (l.cities[0] || 'Diğer il'),
        localSum ? `${localSum} kontenjan` : l.scope === 'ulusal' ? 'geneli' : l.scope === 'diger' && l.cities.length > 1 ? `+${l.cities.length - 1} il` : ''));

  // Özel sektör: ilan metninden çıkarılan iş bilgileri
  let jobEl = null;
  if (oz) {
    const rows = [];
    const fam = familyName(l.family);
    if (f.salary) rows.push(['Ücret', f.salary]);
    if (fam) rows.push(['İş alanı', fam]);
    if (f.count) rows.push(['Alınacak', `${f.count} kişi`]);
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
    if (mine.length) rolesEl.append(h('p', { class: 'role-group' }, 'Lise mezununa açık'), h('ul', { class: 'role-list' }, mine.map((r) => roleRow(r))));
    if (unknown.length) rolesEl.append(h('ul', { class: 'role-list' }, unknown.map((r) => roleRow(r))));
    if (closed.length) rolesEl.append(h('details', { class: 'more-roles', open: !mine.length && !unknown.length },
      h('summary', null, `Önlisans ya da lisans isteyen ${closed.length} kadro`, icon('chevronDown', 'icon--sm')),
      h('ul', { class: 'role-list' }, closed.map((r) => roleRow(r)))));
    const codes = l.roles.map((r) => r.code).filter(Boolean);
    if (codes.length > 1) rolesEl.append(h('button', { class: 'codes-all', type: 'button', onclick: () => copyText(codes.join('\n'), `${codes.length} tercih kodu kopyalandı`) }, icon('copy', 'icon--sm'), 'Tüm tercih kodlarını kopyala'));
    if (l.rolesNote) rolesEl.append(h('p', { class: 'roles-more' }, l.rolesNote));
    if (roleCount > l.roles.length) rolesEl.append(h('p', { class: 'roles-more' }, `+${roleCount - l.roles.length} kadro daha; tümü resmî ilanda.`));
  } else if (l.rolesNote || l.kind) {
    rolesEl = h('div', { class: 'roles' }, h('p', { class: 'roles-note' }, l.rolesNote || `${l.kind.charAt(0).toLocaleUpperCase('tr-TR') + l.kind.slice(1)} alımı. Unvanlar ve şartlar ilan metninde yazıyor.`));
  }

  const reasonLists = [
    l.reasons.length ? h('ul', { class: 'reasons reasons--ok' }, l.reasons.map((r) => h('li', null, icon('checkCircle'), h('span', null, h('span', { class: 'sr-only' }, 'Olumlu: '), r)))) : null,
    l.warnings.length ? h('ul', { class: 'reasons reasons--warn' }, l.warnings.map((r) => h('li', null, icon('alert'), h('span', null, h('span', { class: 'sr-only' }, 'Dikkat: '), r)))) : null,
  ];
  const checks = checksEl(l), hasNotes = l.reasons.length > 0 || l.warnings.length > 0;
  const fitEl = h('div', { class: 'fit' }, checks,
    checks && hasNotes ? h('details', { class: 'more-roles fit-more' }, h('summary', null, 'Değerlendirme notları', icon('chevronDown', 'icon--sm')), reasonLists) : hasNotes ? reasonLists : null,
    !checks && !hasNotes ? h('p', { class: 'fit-none' }, 'Bu ilan için ayrıntılı değerlendirme yok; şartlara ilanın kendisinden bakın.') : null);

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
    l.title.length - v.title.length > 45 ? h('p', { class: 'detail-full' }, l.title) : null,
    near ? h('p', { class: 'due-bar' }, icon('clock'), h('span', null, info.days === 0 ? `Bugün ${clockText(l) || 'gün sonunda'} kapanıyor` : `${fmtYmd(l.deadline, fmtDayMonth)}${clockText(l) ? ' ' + clockText(l) : ''} kapanıyor`), countdown(l)) : null,
    h('div', { class: 'detail-pills' }, matchBadge(l.level), l.isNew ? h('span', { class: 'pill pill--accent pill--plain' }, 'Yeni') : null,
      l.tags.slice(0, 3).map((t) => h('span', { class: 'pill pill--plain' }, t))),
    facts,
    l.archived ? h('p', { class: 'notice' }, icon('info'), h('span', null, 'Bu ilan güncel listede artık yer almıyor; kayıtlı bilgiler gösteriliyor.')) : null,
    l.tier === 'haber' ? h('p', { class: 'notice notice--warn' }, icon('info'), h('span', null, 'Bu kayıt bir haber sitesinden geldi. Başvurmadan önce kurumun resmî ilanını bulup şartları oradan doğrulayın.')) : null,
    block('Size uyuyor mu?', fitEl),
    rolesEl ? h('section', { class: 'block' }, h('h3', { class: 'block-title' }, 'Aranan kadrolar', l.headcount ? h('span', { class: 'hint' }, `Toplam ${fmtNum(l.headcount)} kişi`) : null), rolesEl) : null,
    jobEl ? block('İş bilgileri', jobEl) : null,
    summaryEl ? block('İlan özeti', summaryEl) : null,
    l.also.length ? block('Aynı ilan başka kaynaklarda', h('div', { class: 'panel' }, l.also.map((x) => extLink(x.url, 'row', h('span', { class: 'row-main row-title' }, x.name.replace(/\s*\(.*\)\s*$/, '')), icon('external', 'icon--sm'), h('span', { class: 'sr-only' }, ' (yeni sekmede açılır)'))))) : null,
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
    l.url ? applyLink(l, 'btn btn--primary', 'İlanı aç ve başvur', icon('external', 'icon--sm'))
      : h('p', { class: 'small muted' }, 'Bu ilanın bağlantısı bulunamadı.'))
    : h('div', { class: 'sheet-foot' },
      official ? extLink(official, apply ? 'btn btn--secondary' : 'btn btn--primary', apply ? 'Resmî ilan' : 'Resmî ilanı aç', apply ? null : icon('external', 'icon--sm'), newTab()) : null,
      apply ? applyLink(l, 'btn btn--primary', 'Başvuruya git', icon('external', 'icon--sm')) : null,
      !official && !apply ? h('p', { class: 'small muted' }, 'Bu ilan için resmî bağlantı bulunamadı; kurumun sitesinden kontrol edin.') : null);
  const hadToast = dlg.contains(toastEl);
  dlg.replaceChildren(head, body, foot);
  if (hadToast) dlg.append(toastEl); // onay balonu yeniden çizimde kaybolmasın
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
  if (l) id = l.id; // eski kimlikle gelen bağlantı (bildirim) güncel kayda açılır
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
  if (firstOpen) for (const el of document.querySelectorAll('[data-card-id]')) if (el.dataset.cardId === id) $('.new-pill', el)?.remove();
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
function announce(msg, action) {
  toastEl.textContent = '';
  requestAnimationFrame(() => {
    toastEl.replaceChildren(h('span', null, msg), action ? h('button', { type: 'button', onclick: () => { toastEl.classList.remove('is-visible'); action[1](); } }, action[0]) : '');
    toastEl.classList.toggle('has-action', Boolean(action));
    toastEl.classList.add('is-visible');
  });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), action ? 6000 : 2800);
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
  else {
    tick();
    const l = dlg.open && state.detailId ? getListing(state.detailId) : null;
    if (l && itemOf(l.id).openedAt) askApplied(l);
    if (Date.now() - state.lastFetch > 10 * 60 * 1000 && !state.loading) loadData();
    else if (state.tab === 'bugun' && state.data && (state.homeDirty || state.homeDay !== toYmd(new Date()))) renderCurrent();
  }
});
/* Geri sayımlar */
function tick() {
  for (const el of document.querySelectorAll('[data-until]')) {
    paintLeft(el, leftText(Number(el.dataset.until) - Date.now()));
  }
}
setInterval(tick, 15000);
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
