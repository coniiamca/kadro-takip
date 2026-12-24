// İlanda aranan kadrolar: unvan, kişi sayısı, öğrenim düzeyi.
// Kariyer Kapısı gibi yapısal kaynaklar kadroları kendisi verir; burada kalan kaynaklar için
// başlık ve ilan metninden çıkarım yapılır ve tüm kadro listeleri ortak biçime getirilir.
import { fold } from './normalize.mjs';

// [etiket, katlanmış metinde aranan desen, bayrak]  —  bayrak: 't' hedef (büro/kâtiplik), 'g' genel sözcük
// Sıra önemlidir: özgül unvanlar önce gelir ve eşleştiği yer maskelenir ("büro memuru" ayrıca "memur" sayılmaz).
const ROLE_DEFS = [
  ['Zabıt Kâtibi', 'zabit katib[a-z]*', 't'],
  ['İcra Kâtibi', 'icra katib[a-z]*', 't'],
  ['Büro Personeli', 'buro personel[a-z]*', 't'],
  ['Büro Memuru', 'buro memur[a-z]*', 't'],
  ['Büro Görevlisi', 'buro (?:iscisi|gorevlisi|elemani)', 't'],
  ['Tıbbi Sekreter', 'tibbi sekreter[a-z]*', 't'],
  ['Hasta Kayıt Personeli', 'hasta (?:kayit|kabul|karsilama|danisma|yonlendirme)[a-z]*(?: (?:personeli|elemani|gorevlisi))?', 't'],
  ['VHKİ', 'veri hazirlama(?: ve kontrol isletmeni)?|(?<![a-z])v\\.?h\\.?k\\.?i\\.?(?![a-z])', 't'],
  ['Veri Giriş Elemanı', 'veri giris[a-z]*(?: (?:elemani|personeli|operatoru))?', 't'],
  ['Kâtip', '(?<![a-z])katip(?![a-z])|katib[ie]|katiplik', 't'],
  ['Sekreter', '(?<!genel )(?<![a-z])sekreter(?!li[gk])[a-z]*', 't'],
  ['Bilgisayar İşletmeni', 'bilgisayar isletmeni(?! sertifika)(?! belge)', 't'],
  ['Mübaşir', 'mubasir', 't'],
  ['Santral Memuru', 'santral (?:memur[a-z]*|operator[a-z]*|gorevli[a-z]*)', 't'],
  ['Tahsildar', 'tahsildar'],
  ['Veznedar', 'veznedar'],
  ['Ambar Memuru', 'ambar memur[a-z]*'],
  ['Zabıta Memuru', 'zabita(?: memur[a-z]*)?'],
  ['İtfaiye Eri', 'itfaiye(?: er[a-z]*)?'],
  ['İnfaz ve Koruma Memuru', 'infaz ve koruma(?: memur[a-z]*)?'],
  ['Orman Muhafaza Memuru', 'orman muhafaza(?: memur[a-z]*)?'],
  ['Polis Memuru', 'polis memur[a-z]*'],
  ['Koruma ve Güvenlik Görevlisi', 'koruma ve guvenlik(?: gorevlisi| personeli)?|ozel guvenlik(?: gorevlisi)?|guvenlik (?:gorevlisi|personeli)'],
  ['Temizlik Görevlisi', 'temizlik (?:gorevlisi|personeli|iscisi|elemani)'],
  ['Destek Personeli', 'destek personel[a-z]*'],
  ['Hasta Bakım Elemanı', '(?:hasta|yasli|engelli) bakim[a-z]*(?: (?:elemani|personeli|teknisyeni))?'],
  ['Şoför', '(?<![a-z])sofor[a-z]*'],
  ['Aşçı', '(?<![a-z])asci(?:si| yardimcisi)?(?![a-z])'],
  ['Garson', '(?<![a-z])garson'],
  ['Bahçıvan', 'bahcivan'],
  ['Hizmetli', '(?<![a-z])hizmetli(?![a-z])'],
  ['Kaloriferci', 'kaloriferci'],
  ['Elektrikçi', '(?<![a-z])elektrikci'],
  ['İş Makinesi Operatörü', 'is makinesi operator[a-z]*|(?<![a-z])operator(?!luk)[a-z]*'],
  ['Sağlık Teknikeri', 'saglik teknikeri'],
  ['Tekniker', '(?<![a-z])tekniker[a-z]*'],
  ['Teknisyen', '(?<![a-z])teknisyen[a-z]*'],
  ['Mühendis', '(?<![a-z])muhendis(?!lik)[a-z]*'],
  ['Mimar', '(?<![a-z])mimar(?!lik)(?![a-z])'],
  ['Şehir Plancısı', 'sehir plancisi'],
  ['Avukat', '(?<![a-z])avukat(?!lik)(?![a-z])'],
  ['Programcı', '(?<![a-z])programci'],
  ['Çözümleyici', 'cozumleyici'],
  ['Bilişim Personeli', 'bilisim personel[a-z]*'],
  ['Hemşire', '(?<![a-z])hemsire(?!lik)'],
  ['Ebe', '(?<![a-z])ebe(?![a-z])'],
  ['Eczacı', '(?<![a-z])eczaci(?![a-z])'],
  ['Diyetisyen', 'diyetisyen'],
  ['Fizyoterapist', 'fizyoterapist'],
  ['Psikolog', '(?<![a-z])psikolog(?![a-z])'],
  ['Sosyal Çalışmacı', 'sosyal calismaci'],
  ['Veteriner Hekim', 'veteriner(?: hekim[a-z]*)?'],
  ['Biyolog', '(?<![a-z])bi[y]?olog(?![a-z])'],
  ['Kimyager', 'kimyager'],
  ['Laborant', 'laborant'],
  ['Kütüphaneci', 'kutuphaneci'],
  ['Mütercim', 'mutercim|(?<![a-z])tercuman'],
  ['Öğretim Üyesi', 'ogretim uyesi'],
  ['Öğretim Görevlisi', 'ogretim gorevlisi'],
  ['Araştırma Görevlisi', 'arastirma gorevlisi'],
  ['Öğretim Elemanı', 'ogretim elemani'],
  ['Öğretmen', '(?<![a-z])ogretmen(?!lik)[a-z]*'],
  ['Usta Öğretici', 'usta ogretici'],
  ['İmam-Hatip', 'imam.hatip'],
  ['Müezzin-Kayyım', 'muezzin(?:.kayyim)?'],
  ["Kur'an Kursu Öğreticisi", "kur.?an kursu ogretici[a-z]*"],
  ['Uzman Yardımcısı', 'uzman yardimci[a-z]*'],
  ['Müfettiş Yardımcısı', 'mufettis yardimci[a-z]*'],
  ['Denetmen Yardımcısı', '(?:denetmen|denetci|kontrolor) yardimci[a-z]*'],
  ['Astsubay', '(?<![a-z])astsubay'],
  ['Subay', '(?<![a-z])subay'],
  ['Bekçi', '(?<![a-z])bekci(?![a-z])'],
  ['Gemi Adamı', 'gemi adam[a-z]*'],
  ['Beden İşçisi', '(?:beden|duz) isci[a-z]*'],
  ['Memur', '(?<![a-z])memur(?![a-z])', 'g'],
  ['İşçi', '(?<![a-z])isci(?:si)?(?![a-z])', 'g'],
];

const ADJ = '(?:adet|kisi|kisilik|kadrolu|sozlesmeli|surekli|gecici|daimi|mevsimlik|engelli|eski hukumlu|erkek|kadin|bayan|yeni|tam zamanli|yari zamanli|vasifsiz|vasifli) ';
const COUNT = `(?:(?<![\\d.,/:-])(\\d{1,4})\\s*(?:\\([a-z ]{2,20}\\)\\s*)?(?:${ADJ}){0,3})?`;
const COMPILED = ROLE_DEFS.map(([label, re, flag]) => ({ label, flag: flag || '', re: new RegExp(`${COUNT}(${re})`, 'g') }));

// Tablo satırı: "Büro Görevlisi 3 Ön lisans 70" → sayı unvandan sonra gelir, sondaki 70 taban puandır
const SCORE_BEFORE = /(?:lisans|lise|ogretim|dengi|kpss|puan[a-z]*|en az|asgari|yok)\s*$/;
const ROW_AFTER = /^\s*(?:\((?:erkek|kadin|bayan|silahli|silahsiz)\)\s*)?(\d{1,3})\s+(?:on ?lisans|lisans|lise|ortaogretim|ilkogretim|ilkokul)(?![a-z])/;
const isYear = (n) => n >= 1990 && n <= 2100;

/** Katlanmış metinde unvanları arar; eşleşen yerleri boşlukla maskeleyip kalan metni döndürür. */
function scan(folded, onHit) {
  let text = folded;
  for (const def of COMPILED) {
    def.re.lastIndex = 0;
    const spans = [];
    let m;
    while ((m = def.re.exec(text))) {
      if (!m[0]) { def.re.lastIndex++; continue; }
      const row = ROW_AFTER.exec(text.slice(m.index + m[0].length, m.index + m[0].length + 40));
      const n = row ? Number(row[1]) : m[1] && !SCORE_BEFORE.test(text.slice(Math.max(0, m.index - 24), m.index)) ? Number(m[1]) : null;
      onHit(def, n != null && n > 0 && !isYear(n) ? n : null, Boolean(row));
      spans.push([m.index, m.index + m[0].length]);
    }
    for (const [a, b] of spans) text = text.slice(0, a) + ' '.repeat(b - a) + text.slice(b);
  }
  return text;
}

const JOB_WORD = /(?:eleman|gorevli|isci|personel|memur|operator|teknisyen|tekniker|sofor|asci|usta|bekci|katib|sekreter|hemsire|garson)[a-z]*/;
/** "…ihtiyaç duyduğu A, B ve C mesleklerinde" cümlesindeki adları olduğu gibi alır; liste değilse null. */
function listedJobs(body) {
  const m = /ihtiyaç duyduğu\s+([^.;:|]{5,220}?)\s+mesle[kğ]/iu.exec(String(body || ''));
  if (!m) return null;
  const names = m[1].split(/\s*,\s*|\s+ve\s+/).map((s) => s.trim()).filter(Boolean);
  if (!names.length || names.some((n) => n.length > 60 || !JOB_WORD.test(fold(n)))) return null;
  return names.map((name) => ({ name, count: null, level: null, fit: ROLE_DEFS.some(([, re, flag]) => flag === 't' && new RegExp(re).test(fold(name))) ? 'hedef' : null }));
}

/**
 * Başlık ve ilan metninden kadroları çıkarır.
 * Hedef (büro) kadrolar metinde geçmesiyle; diğerleri başlıkta geçiyorsa ya da başında kişi sayısı varsa alınır.
 */
export function rolesFromText(title, body) {
  const listed = listedJobs(body);
  if (listed) return listed;
  const found = new Map();
  const note = (source) => (def, count, row) => {
    const cur = found.get(def.label) || { name: def.label, count: null, flag: def.flag, inTitle: false, counted: false };
    if (source === 'title') cur.inTitle = true;
    if (count != null) {
      cur.counted = true;
      if (row) { cur.count = (cur.rows ? cur.count : 0) + count; cur.rows = true; } // aynı unvanın tablo satırları toplanır
      else if (cur.count == null) cur.count = count;
    }
    found.set(def.label, cur);
  };
  scan(fold(title || ''), note('title'));
  scan(fold(body || '').slice(0, 40000), note('body'));
  const roles = [];
  for (const r of found.values()) {
    const target = r.flag === 't';
    if (!(r.inTitle || r.counted || target)) continue;
    roles.push({ name: r.name, count: r.count, level: null, fit: target ? 'hedef' : null });
  }
  return roles;
}

/** Metinden okunan sayılar ilanın toplamıyla çelişiyorsa sayı hiç gösterilmez; yanlış sayı eksik bilgiden kötüdür. */
export function plausibleCounts(roles, headcount) {
  if (!headcount) return roles;
  const sum = roles.reduce((n, r) => n + (r.count || 0), 0);
  const off = sum > headcount || (headcount >= 100 && sum < headcount * 0.1);
  return off ? roles.map((r) => ({ ...r, count: null })) : roles;
}

/** "… 406 Sözleşmeli Personel Alacak" → { count: 406, kind: 'sözleşmeli personel' } */
export function headline(title) {
  const t = String(title || '');
  // "60 KPSS ile", "7 bin", "10 ilde" kişi sayısı değildir
  const m = /(?<![\d.,/])(\d{1,3}(?:\.\d{3})+|\d{1,5})(?!\s+(?:y[ıi]l|kpss|bin(?!\p{L})|il(?:de)?(?!\p{L})|puan|farklı|bölüm|şehir))\s+((?:[\p{L}\d/().'’-]+\s+){1,4}?)al(?:acak|ınacak|ım)/iu.exec(t);
  if (m) {
    const count = Number(m[1].replace(/\./g, ''));
    const kind = m[2].trim().toLocaleLowerCase('tr');
    if (count > 0 && !isYear(count) && kind.length >= 3) return { count, kind };
  }
  const k = /(sözleşmeli personel|sürekli işçi|geçici işçi|işçi|memur|personel)\s+al(?:acak|ınacak|ım)/iu.exec(t);
  const n = Number(/\((\d{1,4})\s*kişilik\)/iu.exec(t)?.[1] || 0);
  return { count: n || null, kind: k ? k[1].toLocaleLowerCase('tr') : null };
}

const FIT_ORDER = { hedef: 0, acik: 1, kapali: 3 };
const LEVELS = new Set(['ilk', 'lise', 'onlisans', 'lisans']);

/** Kadro listesini ortak biçime getirir, sıralar ve kırpar. */
export function tidyRoles(roles, max = 24) {
  const out = [];
  for (const r of Array.isArray(roles) ? roles : []) {
    const name = String(r?.name || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (!name) continue;
    const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : null);
    out.push({
      name,
      count: num(r.count),
      level: LEVELS.has(r.level) ? r.level : null,
      fit: r.fit in FIT_ORDER ? r.fit : null,
      local: num(r.local),
      ...(/^\d{6,12}$/.test(r.code || '') ? { code: String(r.code) } : {}),
      ...(Array.isArray(r.notes) && r.notes.length ? { notes: r.notes.map((n) => String(n).slice(0, 40)).slice(0, 4) } : {}),
      places: Array.isArray(r.places) ? r.places.map((p) => String(p).slice(0, 40)).filter(Boolean).slice(0, 6) : [],
    });
  }
  const rank = (r) => FIT_ORDER[r.fit] ?? 2;
  out.sort((a, b) => rank(a) - rank(b) || (b.local || 0) - (a.local || 0) || (b.count || 0) - (a.count || 0) || a.name.localeCompare(b.name, 'tr'));
  return { roles: out.slice(0, max), total: out.length };
}
