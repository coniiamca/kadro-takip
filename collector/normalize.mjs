// Metin normalleştirme, tarih ve il algılama yardımcıları.
import { createHash } from 'node:crypto';

const FOLD_MAP = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u', 'ê': 'e', 'ô': 'o' };

/** Türkçe duyarlı küçük harf + aksansız ASCII; eşleştirme için. */
export function fold(input) {
  if (!input) return '';
  return String(input)
    .toLocaleLowerCase('tr')
    .replace(/i̇/g, 'i')
    .replace(/[çğıöşüâîûêô]/g, (ch) => FOLD_MAP[ch] || ch)
    .replace(/[’`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

// Kamu sitelerinin metninde geçen adlı karakterler ("K&acirc;tibi", "S&Ouml;ZLEŞMELİ"); büyük-küçük harf ayrımı önemlidir
const ENTITIES = {
  Ccedil: 'Ç', ccedil: 'ç', Ouml: 'Ö', ouml: 'ö', Uuml: 'Ü', uuml: 'ü', Acirc: 'Â', acirc: 'â', Icirc: 'Î', icirc: 'î', Ucirc: 'Û', ucirc: 'û',
  Gbreve: 'Ğ', gbreve: 'ğ', Scedil: 'Ş', scedil: 'ş', Idot: 'İ', imath: 'ı', inodot: 'ı', eacute: 'é',
  ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·', deg: '°', sect: '§', shy: '',
};

export function cleanText(input) {
  if (!input) return '';
  return String(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&([A-Za-z]{3,7});/g, (all, name) => (Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : all))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function shortId(...parts) {
  return createHash('sha1').update(parts.filter(Boolean).join('|')).digest('hex').slice(0, 12);
}

/** İstanbul saatine göre bugünün tarihi (YYYY-AA-GG). */
export function todayTR(now = new Date()) {
  return now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
}

export function addDays(isoDate, days) {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86400000);
}

const MONTHS = {
  ocak: 1, subat: 2, mart: 3, nisan: 4, mayis: 5, haziran: 6,
  temmuz: 7, agustos: 8, eylul: 9, ekim: 10, kasim: 11, aralik: 12,
};
const MONTH_RE = Object.keys(MONTHS).join('|');
// Katlanmış (fold) metin üzerinde çalışır.
const DATE_RE_SRC = `(?:(\\d{1,2})\\s*[./-]\\s*(\\d{1,2})\\s*[./-]\\s*(\\d{4})|(\\d{1,2})\\s+(${MONTH_RE})\\s+(\\d{4})|(\\d{4})-(\\d{2})-(\\d{2}))`;

function toIso(y, m, d) {
  y = Number(y); m = Number(m); d = Number(d);
  if (!(y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return dt.toISOString().slice(0, 10);
}

function matchToIso(m, off = 0) {
  if (m[off + 1]) return toIso(m[off + 3], m[off + 2], m[off + 1]);
  if (m[off + 4]) return toIso(m[off + 6], MONTHS[m[off + 5]], m[off + 4]);
  if (m[off + 7]) return toIso(m[off + 7], m[off + 8], m[off + 9]);
  return null;
}

/** Tek bir tarih ifadesini YYYY-AA-GG'ye çevirir; bulamazsa null. */
export function parseTrDate(text) {
  if (!text) return null;
  const m = new RegExp(DATE_RE_SRC).exec(fold(text));
  return m ? matchToIso(m) : null;
}

export function allDates(text) {
  const out = [];
  const re = new RegExp(DATE_RE_SRC, 'g');
  const f = fold(text);
  let m;
  while ((m = re.exec(f))) {
    const iso = matchToIso(m);
    if (iso) out.push({ iso, index: m.index });
  }
  return out;
}

/**
 * Metinden son başvuru tarihini çıkarmaya çalışır.
 * @returns {{date: string, kind: 'acik'|'goreli'}|null}
 */
export function findDeadline(text, publishedAt = null) {
  if (!text) return null;
  const f = fold(text);
  const D = DATE_RE_SRC;

  // "10.12.2026 - 24.12.2026 tarihleri arasında" → ikinci tarih
  let m = new RegExp(`${D}\\s*(?:-|–|—|ile|ila|/|ve)\\s*${D}\\s*(?:tarihleri|tarihi|gunleri)?\\s*(?:arasi|arasinda)`).exec(f);
  if (m) {
    const second = matchToIso(m, 9);
    if (second) return { date: second, kind: 'acik' };
  }
  // "10 - 24 Aralık 2026 tarihleri arasında"
  m = new RegExp(`(\\d{1,2})\\s*(?:-|–|—|ile|ila)\\s*(\\d{1,2})\\s+(${MONTH_RE})\\s+(\\d{4})`).exec(f);
  if (m) {
    const iso = toIso(m[4], MONTHS[m[3]], m[2]);
    if (iso) return { date: iso, kind: 'acik' };
  }
  // "son başvuru tarihi: 24.12.2026" / "son başvuru 24 Aralık 2026"
  m = new RegExp(`son\\s+(?:basvuru|muracaat)(?:\\s+(?:tarihi|gunu|zamani))?[^0-9]{0,40}${D}`).exec(f);
  if (m) {
    const iso = matchToIso(m);
    if (iso) return { date: iso, kind: 'acik' };
  }
  // "başvurular 24.12.2026 tarihinde sona erecek / tarihine kadar"
  m = new RegExp(`${D}[^.]{0,40}?(?:tarihine kadar|tarihinde sona|gunu sona|mesai bitimine kadar|gunu mesai|tarihinde bit|saat \\d{1,2}[:.]\\d{2}'?[ae] kadar)`).exec(f);
  if (m) {
    const iso = matchToIso(m);
    if (iso) return { date: iso, kind: 'acik' };
  }
  // "ilanın yayımı tarihinden itibaren 15 gün içinde"
  m = /(?:yayim|yayin|ilan)[a-z']*\s+(?:tarihin(?:den|i)|gunun(?:den|u))[^.]{0,40}?(\d{1,2})\s*\(?[a-z]*\)?\s*(?:is\s+)?gun/.exec(f);
  if (m && publishedAt) {
    const n = Number(m[1]);
    if (n >= 3 && n <= 60) return { date: addDays(publishedAt, n), kind: 'goreli' };
  }
  return null;
}

export const PROVINCES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya', 'Ardahan', 'Artvin',
  'Aydın', 'Balıkesir', 'Bartın', 'Batman', 'Bayburt', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa',
  'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Düzce', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum',
  'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkâri', 'Hatay', 'Iğdır', 'Isparta', 'İstanbul', 'İzmir',
  'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars', 'Kastamonu', 'Kayseri', 'Kilis', 'Kırıkkale', 'Kırklareli',
  'Kırşehir', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa', 'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir',
  'Niğde', 'Ordu', 'Osmaniye', 'Rize', 'Sakarya', 'Samsun', 'Şanlıurfa', 'Siirt', 'Sinop', 'Sivas', 'Şırnak',
  'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak',
];

// İl adı geçmeyen ama yeri belli olan ifadeler → il
const PLACE_ALIASES = [
  // Antalya ilçeleri ve kurumları
  ['Alanya', 'Antalya'], ['Manavgat', 'Antalya'], ['Serik', 'Antalya'], ['Kumluca', 'Antalya'], ['Finike', 'Antalya'],
  ['Demre', 'Antalya'], ['Korkuteli', 'Antalya'], ['Gazipaşa', 'Antalya'], ['Akseki', 'Antalya'],
  ['Gündoğmuş', 'Antalya'], ['İbradı', 'Antalya'], ['Muratpaşa', 'Antalya'], ['Konyaaltı', 'Antalya'],
  ['Döşemealtı', 'Antalya'], ['Akdeniz Üniversitesi', 'Antalya'],
  // Adında il geçmeyen üniversiteler ve bilinen kısaltmalar
  ['Atatürk Üniversitesi', 'Erzurum'], ['Dicle Üniversitesi', 'Diyarbakır'], ['Fırat Üniversitesi', 'Elazığ'],
  ['İnönü Üniversitesi', 'Malatya'], ['Turgut Özal Üniversitesi', 'Malatya'], ['Ege Üniversitesi', 'İzmir'],
  ['Dokuz Eylül', 'İzmir'], ['Kâtip Çelebi', 'İzmir'], ['Katip Çelebi', 'İzmir'], ['Bakırçay', 'İzmir'],
  ['Hacettepe', 'Ankara'], ['Gazi Üniversitesi', 'Ankara'], ['Orta Doğu Teknik', 'Ankara'], ['Yıldırım Beyazıt', 'Ankara'],
  ['Hacı Bayram Veli', 'Ankara'], ['Selçuk Üniversitesi', 'Konya'], ['Necmettin Erbakan', 'Konya'],
  ['Uludağ', 'Bursa'], ['Çukurova', 'Adana'], ['Alparslan Türkeş', 'Adana'], ['Erciyes', 'Kayseri'],
  ['Abdullah Gül', 'Kayseri'], ['Cumhuriyet Üniversitesi', 'Sivas'], ['Ondokuz Mayıs', 'Samsun'],
  ['Karadeniz Teknik', 'Trabzon'], ['Süleyman Demirel', 'Isparta'], ['Pamukkale', 'Denizli'],
  ['Anadolu Üniversitesi', 'Eskişehir'], ['Osmangazi', 'Eskişehir'], ['Kocatepe', 'Afyonkarahisar'],
  ['Dumlupınar', 'Kütahya'], ['Celal Bayar', 'Manisa'], ['Adnan Menderes', 'Aydın'], ['Sütçü İmam', 'Kahramanmaraş'],
  ['Yüzüncü Yıl', 'Van'], ['Mustafa Kemal Üniversitesi', 'Hatay'], ['Abant İzzet Baysal', 'Bolu'],
  ['Gaziosmanpaşa', 'Tokat'], ['Harran', 'Şanlıurfa'], ['Kafkas', 'Kars'], ['Onsekiz Mart', 'Çanakkale'],
  ['Trakya Üniversitesi', 'Edirne'], ['Namık Kemal', 'Tekirdağ'], ['Marmara Üniversitesi', 'İstanbul'],
  ['Boğaziçi', 'İstanbul'], ['Yıldız Teknik', 'İstanbul'], ['Mimar Sinan', 'İstanbul'], ['Medeniyet Üniversitesi', 'İstanbul'],
  ['Bülent Ecevit', 'Zonguldak'], ['Recep Tayyip Erdoğan', 'Rize'], ['Hitit', 'Çorum'], ['Bozok', 'Yozgat'],
  ['Ahi Evran', 'Kırşehir'], ['Mehmet Akif Ersoy', 'Burdur'], ['Sıtkı Koçman', 'Muğla'], ['Onyedi Eylül', 'Balıkesir'],
  ['Ömer Halisdemir', 'Niğde'], ['Hacı Bektaş Veli', 'Nevşehir'], ['İbrahim Çeçen', 'Ağrı'], ['Binali Yıldırım', 'Erzincan'],
  ['Şeyh Edebali', 'Bilecik'], ['Korkut Ata', 'Osmaniye'], ['Mehmetbey', 'Karaman'], ['7 Aralık', 'Kilis'],
  ['Alparslan Üniversitesi', 'Muş'], ['Bitlis Eren', 'Bitlis'], ['Gebze Teknik', 'Kocaeli'], ['İskenderun Teknik', 'Hatay'],
  ['Afyon', 'Afyonkarahisar'], ['Urfa', 'Şanlıurfa'], ['Maraş', 'Kahramanmaraş'], ['Antep', 'Gaziantep'], ['Hakkari', 'Hakkâri'],
  ['İzmit', 'Kocaeli'], ['Adapazarı', 'Sakarya'], ['Antakya', 'Hatay'],
];

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Tek birleşik desen: yazım → il eşlemesi. Uzun ifadeler önce denenir.
const PLACE_LOOKUP = new Map();
for (const [needle, province] of [...PROVINCES.map((p) => [p, p]), ...PLACE_ALIASES]) {
  PLACE_LOOKUP.set(needle, province);
  PLACE_LOOKUP.set(needle.toLocaleUpperCase('tr'), province);
}
const PLACE_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(${[...PLACE_LOOKUP.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`,
  'gu',
);

/** Metinde geçen illeri (özgün yazım, büyük harf duyarlı) döndürür. */
export function detectCities(text) {
  if (!text) return [];
  const found = new Set();
  for (const m of String(text).matchAll(PLACE_RE)) found.add(PLACE_LOOKUP.get(m[1]));
  return [...found];
}

/** Başlık benzerliği için belirteç kümesi. */
export function titleTokens(title) {
  return new Set(
    fold(title)
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(' ')
      .filter((t) => t.length >= 3 && !['ile', 'icin', 'ilan', 'ilani', 'alimi', 'alacak', 'alim', 'yapacak', 'yapilacak', 'duyurusu', 'duyuru'].includes(t)),
  );
}

export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}
