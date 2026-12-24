// İlanları "olay" düzeyinde ele alan kurallar: hangi haber gerçekten ilan, hangi duyuru ÖSYM'nin aynı merkezi
// yerleştirmesine ait, farklı sitelerdeki iki başlık aynı ilan mı?
import { fold } from './normalize.mjs';
import { headline } from './roles.mjs';

/**
 * İlan ÖSYM merkezi yerleştirmesine mi ait? ("KPSS-2026/2")
 * @returns {string|null}  "2026/2" gibi dönem, "belirsiz" (dönemi yazmıyor) ya da null
 */
export function centralPeriod(title, extra = '') {
  const f = fold(`${title || ''} ${extra || ''}`);
  const m = /kpss[\s'-]*(20\d\d)\s*[/-]\s*([12])(?!\d)/.exec(f) || /(20\d\d)\s*\/\s*([12])\s+(?:osym\s+)?merkezi yerlestirme/.exec(f);
  if (m) return `${m[1]}/${m[2]}`;
  return /osym merkezi yerlestirme|merkezi yerlestirme (?:duyuru|\(osym\))/.test(f) ? 'belirsiz' : null;
}

// Tek bir ilanı değil, gündemi ya da toplam sayıları anlatan yazılar
const VAGUE_RE = /\?|yeterli mi|olacak mi|robotu|ucret|(?<![a-z])sirada|ilk etapta|(?<![a-z0-9])\d+ bin(?![a-z])|toplam \d|liste(?:si|leri)|detaylari geldi/;
// Yalnızca belirli bir hak sahipliğiyle başvurulan alımlar
const STATUS_RE = /(?<!\d)2828(?!\d)|e-?kpss|sehit yakin|gazi yakin|terorle mucadele/;

/** Haber başlığını sınıflar: ilan | merkezi (ÖSYM yerleştirmesindeki kurum payı) | statu (2828, EKPSS…) | haber */
export function newsKind(title, extra = '') {
  const t = fold(title);
  if (VAGUE_RE.test(t)) return 'haber';
  if (STATUS_RE.test(fold(`${title} ${extra}`))) return 'statu';
  return centralPeriod(title, extra) ? 'merkezi' : 'ilan';
}

const ACRONYM = { kpss: 'KPSS', osym: 'ÖSYM', tuik: 'TÜİK', teias: 'TEİAŞ', tcdd: 'TCDD', dhmi: 'DHMİ', dsi: 'DSİ', sydv: 'SYDV', sgk: 'SGK', iskur: 'İŞKUR', euas: 'EÜAŞ', tmo: 'TMO', ptt: 'PTT' };

/** "Kurum - Kurum – 4/b Alımı (Kpss)" → "Kurum – 4/B Alımı (KPSS)" */
export function tidyTitle(title) {
  const parts = String(title || '').split(/\s+[-–—]\s+/).map((p) => p.trim()).filter(Boolean);
  const key = (p) => fold(p).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const kept = [];
  for (const p of parts) {
    const k = key(p);
    if (kept.some((q) => key(q) === k)) continue;
    // "Kurum" ardından "Kurum Başkanlığı" geliyorsa uzun olan yeter
    if (kept.length && key(kept.at(-1)) && k.startsWith(key(kept.at(-1)))) kept.pop();
    kept.push(p);
  }
  return kept.join(' – ')
    .replace(/\p{L}+/gu, (w) => ACRONYM[fold(w)] || w)
    .replace(/(?<![\p{L}\d])4\/b(?!\p{L})/gu, '4/B')
    .replace(/A\.ş\./g, 'A.Ş.')
    .replace(/T\.c\./g, 'T.C.')
    .replace(/Ltd\. ?şti/g, 'Ltd. Şti')
    .trim();
}

const STOP_AT = /\d|(?<![a-z])(?:sozlesmeli|personel|memur|surekli|isci|kpss|sinavsiz|mulakatsiz|kadrolu|gecici|alim|alacak|ilan)/;
const GENERIC = new Set(['bakanligi', 'genel', 'mudurlugu', 'mudurlugunden', 'baskanligi', 'baskanligindan', 'rektorlugu', 'rektorlugunden', 'kurumu', 'turkiye', 'cumhuriyeti', 'anonim', 'sirketi', 'belediyesi', 'belediye', 'universitesi', 'ilgili', 'icin']);

/** Başlığın kurum bölümündeki ayırt edici sözcükler. */
function institutionTokens(title) {
  const f = fold(title).replace(/\([^)]*\)/g, ' ').replace(/(?<![a-z])t\.? ?c\.(?![a-z])/g, ' ')
    // "Kültür ve Turizm Bakanlığı Devlet Tiyatroları Genel Müdürlüğü" → bağlı kurumun kendi adı
    .replace(/^[a-z ]*?bakanligi (?=[a-z][a-z ]* (?:genel mudurlugu|baskanligi|kurumu))/, '');
  const cut = f.search(STOP_AT);
  const head = cut > 5 ? f.slice(0, cut) : f;
  return new Set(head.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !GENERIC.has(w)));
}

/**
 * Resmî listedeki (kamuilan) kayıt, ayrıntılı bir kaynaktan gelen ilanda zaten var mı? Liste bir ilanı kadro türüne göre
 * bölebilir (12 kişilik ilan → "10 işçi" + "2 işçi"); kişi sayısı daha büyükse ayrı ilandır ve gizlenmez.
 */
export function coveredBy(known, item) {
  const a = institutionTokens(known.title);
  const b = institutionTokens(item.title);
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  if (!small.size || small.size / large.size < 0.5 || ![...small].every((t) => large.has(t))) return false;
  if (known.deadline && item.deadline && known.deadline !== item.deadline) return false;
  const n = known.headcount || headline(known.title).count;
  return !n || !item.headcount || item.headcount <= n;
}

/** İki kamu kaydı aynı ilan mı? Kurum + kişi sayısı + son gün birlikte değerlendirilir. */
export function sameNotice(a, b) {
  const ta = institutionTokens(a.title);
  const tb = institutionTokens(b.title);
  const [small, large] = ta.size <= tb.size ? [ta, tb] : [tb, ta];
  if (!small.size || ![...small].every((t) => large.has(t))) return false;
  const na = a.headcount || headline(a.title).count;
  const nb = b.headcount || headline(b.title).count;
  // Kişi sayısı ayırt ediciyse (ör. 8.939) kaynakların son günü bir iki gün farklı yazması ayrı ilan demek değildir
  const gap = a.deadline && b.deadline ? Math.abs(Date.parse(a.deadline) - Date.parse(b.deadline)) / 864e5 : 0;
  if (na && na === nb && na >= 40 && gap <= 2) return true;
  if (a.deadline && b.deadline && a.deadline !== b.deadline) return false;
  if (na && nb) return na === nb && (small.size >= 2 || large.size <= 2);
  if (a.deadline && a.deadline === b.deadline) return small.size / large.size >= 0.5;
  return small.size === large.size && small.size >= 2;
}

/**
 * ÖSYM merkezi yerleştirmesine ait kurum duyurularını ve haberlerini tek kayıtta toplar.
 * Asıl kayıt (centralEvent) ÖSYM'nin kendi duyurusu ya da elle doğrulanmış kayıttır; diğerleri yalnızca sayılır.
 */
export function groupCentral(items) {
  const events = items.filter((i) => i.centralEvent);
  const periods = items.map((i) => i.central).filter((c) => c && c !== 'belirsiz').sort();
  const latest = events[0]?.central || periods.at(-1) || 'belirsiz';
  const lead = new Map();
  const out = [];
  for (const it of items) {
    if (!it.central) { out.push(it); continue; }
    const period = it.central === 'belirsiz' ? latest : it.central;
    if (!it.centralEvent) continue;
    const cur = lead.get(period);
    if (cur) { cur.mergedIds = [...(cur.mergedIds || [cur.id]), it.id]; continue; } // önce gelen (elle doğrulanan) kalır
    const event = { ...it, central: period, related: 0 };
    lead.set(period, event);
    out.push(event);
  }
  for (const it of items) {
    if (!it.central || it.centralEvent) continue;
    const period = it.central === 'belirsiz' ? latest : it.central;
    const cur = lead.get(period);
    if (cur) { cur.related++; continue; }
    if (it.tier === 'haber') continue; // haber tek başına yerleştirme kaydı oluşturmaz
    const event = {
      ...it, central: period, related: 1, headcount: null, roles: null,
      title: period === 'belirsiz' ? 'ÖSYM merkezi yerleştirme tercihleri' : `KPSS-${period} merkezi yerleştirme tercihleri`,
    };
    lead.set(period, event);
    out.push(event);
  }
  return out;
}

/** Resmî ilan metni başvurunun İŞKUR'dan yapılacağını söylüyorsa o adres; yoksa null. */
export function applyFromBody(body) {
  const f = fold(body || '');
  return /iskur[^.]{0,40}(?:\.[a-z][^.]{0,60}){0,4}[^.]{0,200}basvuru[a-z]* (?:yap|alin)/.test(f) && /esube\.iskur\.gov\.tr/.test(f) ? 'https://esube.iskur.gov.tr/istihdam/AcikisilanAra.aspx' : null;
}
