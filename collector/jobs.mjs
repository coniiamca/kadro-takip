// Özel sektör ilanları: iş alanları, başlıktan sınıflandırma, ilan metninden şart çıkarımı, değerlendirme.
// İlan metni yalnızca şartları anlamak için okunur; saklanan şey çıkarılan bilgilerdir (öğrenim, deneyim, dil…).
import { fold, addDays, daysBetween, parseTrDate } from './normalize.mjs';

/**
 * İş alanları. Sıra önemlidir: başlık ilk uyan alana girer ("Muhasebe Asistanı" → muhasebe, "Asistan" → asistan).
 * core: lise büro yönetimi mezununun doğrudan hedefi olan alanlar.
 */
export const FAMILIES = [
  {
    id: 'saglik', label: 'Tıbbi Sekreter & Hasta Kabul', short: 'Hasta kabul', core: true,
    re: /tibbi sekreter|tip sekreter|medikal sekreter|hasta (?:kabul|kayit|danisma|hizmetleri|iliskileri|koordinat|karsilama|yonlendirme)|(?:klinik|poliklinik|hastane|muayenehane) (?:sekreter|danisma|kayit|banko)/,
  },
  {
    id: 'muhasebe', label: 'Muhasebe', short: 'Muhasebe',
    re: /muhasebe|finans (?:elemani|asistani|personeli|gorevlisi)|faturalama|fatura (?:elemani|operatoru|personeli)|bordro|tahsilat (?:elemani|sorumlusu|personeli)|(?<![a-z])vezne|cari hesap/,
  },
  {
    id: 'ik', label: 'İnsan Kaynakları', short: 'İnsan kaynakları',
    re: /insan kaynaklari|(?<![a-z])ik (?:asistan|eleman|personel|destek|uzman yardimci)|personel (?:isleri|ozluk)|ozluk isleri|ise alim (?:asistan|eleman|destek)/,
  },
  {
    id: 'resepsiyon', label: 'Resepsiyon & Ön Büro', short: 'Resepsiyon',
    re: /resepsiyon|on buro|(?<![a-z])banko(?![a-z])|karsilama (?:gorevlisi|elemani|personeli)|danisma (?:gorevlisi|elemani|personeli|memuru)|santral|misafir iliskileri|guest relation/,
  },
  {
    id: 'musteri', label: 'Müşteri Hizmetleri', short: 'Müşteri hizmetleri',
    re: /musteri (?:hizmetleri|temsilcisi|danismani|iliskileri|deneyimi)|cagri merkezi|call ?center|canli destek|cozum merkezi/,
  },
  {
    id: 'ofis', label: 'Ofis & Büro', short: 'Ofis', core: true,
    re: /ofis (?:elemani|personeli|gorevlisi|asistani|sorumlusu|calisani|destek|memuru)|buro (?:elemani|personeli|gorevlisi|memuru|iscisi|asistani|sorumlusu|ve dokumantasyon)|gise (?:gorevlisi|elemani|personeli|memuru)|idari (?:isler|personel|asistan|destek)|dokumantasyon|arsiv (?:elemani|gorevlisi|personeli|sorumlusu)|evrak|muhaberat|back ?office|office (?:assistant|staff)|(?<![a-z])katip(?![a-z])|katib[ie]|katiplik/,
  },
  {
    id: 'operasyon', label: 'Operasyon & Veri Giriş', short: 'Operasyon',
    re: /veri giris|data entry|operasyon (?:elemani|asistani|destek|gorevlisi|personeli|sorumlusu)|satis destek|siparis (?:elemani|sorumlusu|personeli)|rezervasyon (?:elemani|gorevlisi|personeli|asistani|sorumlusu)|planlama (?:elemani|asistani)|satinalma (?:asistani|elemani)|sigorta (?:ofis|elemani|personeli)|e-?ticaret (?:elemani|asistani|operasyon)|vize (?:islemleri|danismani)/,
  },
  {
    id: 'asistan', label: 'Sekreter & Asistan', short: 'Asistan', core: true,
    // "Teknoloji Asistanı", "Şube Asistanı" gibi başka işlere ait asistanlıklar alınmaz
    re: /sekreter|(?:yonetici|yonetim kurulu(?: baskani)?|mudur(?:u|lugu)?|baskan(?:i)?|ceo|patron|kurucu|departman|ekip|proje|kisisel|ozel|sirket|isletme|bolum) asistan|^asistan(?:i|lik)?(?![a-z])|(?:personal|executive) assistant/,
  },
  // Evden çalışılan işler ayrı gösterilir. Başlıktan değil çalışma biçiminden anlaşılır (bkz. isRemote); bu ifade hiçbir başlığa uymaz.
  { id: 'evden', label: 'Home Ofis (Evden Çalışma)', short: 'Home ofis', re: /(?!)/ },
];
export const FAMILY_BY_ID = new Map(FAMILIES.map((f) => [f.id, f]));

/** İlan evden çalışma ilanı mı? (başlık ya da çalışma biçimi metninden) */
export const isRemote = (text) => /home ?offi[cs]e?|home ?ofis|evden calis|uzaktan|remote/.test(fold(text));

// Başka bir işe ait olduğu başlıktan belli olan ilanlar
const EXCLUDE_RE = /engelli|stajyer|kidemli|senior|teknik servis|(?<![a-z])staj(?![a-z])|ofis ?boy|kat hizmetleri|housekeeping|mutfak|(?<![a-z])asci|garson|(?<![a-z])komi(?![a-z])|barmen|barista|kurye|sofor|surucu|(?<![a-z])depo|uretim|montaj|(?<![a-z])usta(?![a-z])|teknisyen|tekniker|muhendis|mimar|avukat(?! (?:katib|sekreter))|ogretmen|egitmen|hemsire|(?:dis hekimi|dis klinigi|hekim|doktor|dis) asistan|eczane|laborant|fizyoterap|diyetisyen|psikolog|temizlik|guvenlik|bahce|animat|(?<![a-z])spa(?![a-z])|kuafor|estetisyen|guzellik|(?:emlak|gayrimenkul|sigorta|satis|egitim|yatirim|finansal) danisman|satis temsilci|satis (?:elemani|personeli|uzmani|asistan)|pazarlama|(?<![a-z])saha(?![a-z])|plasiyer|tezgahtar|kasiyer|magaza|market|reyon|mali musavir|smmm|(?<![a-z])ymm(?![a-z])|denetci|yazilim|developer|grafik|tasarim|sosyal medya|dijital|icerik|editor|ceviri|tercuman|rehber|kariyer danismanligi|is ortagi|franchise|(?<![a-z])bayi|arastirma gorevlisi|ogretim/;
// Yönetici düzeyi unvanlar (asistan/sekreter başlıklarında aranmaz: "Genel Müdür Asistanı" uygundur)
const SENIOR_RE = /mudur(?:u|lugu)?(?![a-z])|direktor|koordinator|(?<![a-z])sef(?:i)?(?![a-z])|takim lideri|(?<![a-z])lider(?:i)?(?![a-z])|supervi[sz]or|yonetici(?:si)?(?![a-z])|yonetmen/;
// Deneyim isteyebilecek unvanlar: elenmez, "incele" olur
const CAUTIOUS_RE = /uzman(?:i)?(?![a-z])(?! yardimci)|sorumlu(?:su)?(?![a-z])|spe[zc]ialist/;
const JUNIOR_RE = /eleman|personel|gorevli|asistan|sekreter|memur|temsilci|yardimci/;

/**
 * Başlığı bir iş alanına yerleştirir.
 * @returns {{ family: object, cautious: boolean } | null}  null: hedef dışı ilan
 */
export function classify(title) {
  const f = fold(title);
  if (!f) return null;
  const family = FAMILIES.find((fam) => fam.re.test(f));
  if (!family) return null;
  if (EXCLUDE_RE.test(f)) return null;
  if (SENIOR_RE.test(f) && !/asistan|sekreter/.test(f)) return null;
  return { family, cautious: CAUTIOUS_RE.test(f) };
}

/** Kamu ilanlarını da aynı alanlarla etiketlemek için: başlık ve kadro adlarından alan bulur. */
export function familyOf(text) {
  const f = fold(text);
  if (/zabit katib|icra katib|(?<![a-z])katip(?![a-z])|katib[ie]|buro personel|buro memur|veri hazirlama|bilgisayar isletmeni/.test(f)) return 'ofis';
  return FAMILIES.find((fam) => fam.re.test(f))?.id || null;
}

/* ---------- Tarih ---------- */

/**
 * Kartlardaki göreli tarihleri çözer: "25 gün", "15+ gün", "1 gün önce", "Bugün", "Dün", "Son gün", "10-12-2026".
 * "15+ gün" gibi üst sınırlı sürelerde capped: true döner (gerçek tarih daha eski olabilir).
 * @returns {{ publishedAt: string|null, deadline: string|null, capped?: boolean }}
 */
export function relDate(text, today) {
  const f = fold(text);
  if (!f) return { publishedAt: null, deadline: null };
  if (/son gun/.test(f)) return { publishedAt: null, deadline: today };
  const abs = parseTrDate(f);
  if (abs) return { publishedAt: abs, deadline: null };
  if (/bugun|yeni|az once|saat|dakika/.test(f)) return { publishedAt: today, deadline: null };
  if (/(?<![a-z])dun(?![a-z])/.test(f)) return { publishedAt: addDays(today, -1), deadline: null };
  // "1 ay 15 gün önce" gibi birleşik süreler toplanır
  const num = (re) => Number(re.exec(f)?.[1] || 0);
  const days = num(/(\d{1,3})\s*\+?\s*gun/) + 7 * num(/(\d{1,2})\s*hafta/) + 30 * num(/(\d{1,2})\s*ay(?![a-z])/);
  const out = { publishedAt: days > 0 ? addDays(today, -days) : null, deadline: null };
  if (/\d\s*\+\s*gun/.test(f)) out.capped = true;
  return out;
}

/* ---------- İlan metninden şartlar ---------- */

const LEVEL_ORDER = ['ilk', 'lise', 'onlisans', 'lisans'];
const PREF_RE = /tercihen|tercih (?:sebebi|edilir|nedeni|edilmektedir)|tercihimizdir|arti (?:olarak|deger|sayilir)|avantaj/;
const SEGMENT_END = /[|.;•\n]/;

/** Bir eşleşmenin "tercihen" bağlamında geçip geçmediğine bakar: aynı madde ya da cümlenin içine bakılır. */
function isPreference(f, index, length) {
  const head = f.slice(Math.max(0, index - 220), index);
  let cut = -1;
  for (let i = head.length - 1; i >= 0; i--) if (SEGMENT_END.test(head[i])) { cut = i; break; }
  const tail = f.slice(index + length, index + length + 160);
  const stop = tail.search(SEGMENT_END);
  return PREF_RE.test(head.slice(cut + 1)) || PREF_RE.test(stop >= 0 ? tail.slice(0, stop) : tail);
}

function mentions(f, re) {
  const out = { required: false, preferred: false };
  const g = new RegExp(re.source, 'g');
  let m;
  while ((m = g.exec(f))) {
    if (!m[0]) { g.lastIndex++; continue; }
    if (isPreference(f, m.index, m[0].length)) out.preferred = true;
    else out.required = true;
  }
  return out;
}

const EDU_RE = {
  ilk: /ilkogretim|ilkokul|ortaokul|okur ?yazar/,
  lise: /(?<![a-z])lise(?![a-z])|ortaogretim/,
  onlisans: /on ?lisans|meslek yuksek ?okul|(?<![a-z])myo(?![a-z])|yuksek ?okul/,
  lisans: /universite|(?<!on)(?<!on )(?<!yuksek )(?<![a-z])lisans(?! ?ustu)(?![a-z])|fakulte/,
};
const LANGS = [
  ['İngilizce', /ingilizce|english/], ['Rusça', /rusca|russian/], ['Almanca', /almanca|german/], ['Arapça', /arapca/],
  ['Fransızca', /fransizca|french/], ['Flemenkçe', /flemenkce|hollandaca|dutch/], ['İspanyolca', /ispanyolca/], ['İtalyanca', /italyanca/],
  ['Lehçe', /lehce|polonyaca/], ['Çince', /(?<![a-z])cince(?![a-z])/], ['Japonca', /japonca/], ['Korece', /(?<![a-z])korece/], ['Farsça', /farsca/],
  ['Ukraynaca', /ukraynaca/], ['Portekizce', /portekizce/], ['Yunanca', /yunanca/], ['İbranice', /ibranice/], ['Yabancı dil', /yabanci dil/],
];

// Başlığın söylemediği iş: telefonla satış, prim usulü kazanç, çay servisi ve temizlik
const SALES_RE = /satis temsilci|satis(?:lar)?(?:dan|tan)? (?:ekstra |ek )?prim|(?:paket|urun)[a-z]* satis|satis ve tanitim|telefonla satis|satis hedef/;
const COMMISSION_RE = /performans[a-z]* dayali|kendi ekibini|ekibini (?:olustur|buyut|kur)|sadece prim|prim usulu|komisyon usulu|ek gelir elde/;
const BASE_PAY_RE = /asgari ucret|sabit (?:maas|ucret)|maas \+|(?<![a-z])sgk(?![a-z])|sigorta/;
const SERVICE_RE = /cay[- ]?(?:servis|kahve|ve kahve|ocag)|bulasik|ofis temizli/;
/** Kurallar değişince artırılır: eski kurallarla okunmuş ilan sayfası bir kez yeniden okunur. */
export const FACTS_V = 3;

/**
 * Serbest ilan metninden şartları çıkarır.
 * @returns {{ edu: string[]|null, eduPref: boolean, exp: 'yok'|'var'|null, expYears: number|null,
 *            lang: string[], langPref: string[], age: number[]|null, male: boolean, driving: boolean, office: boolean }}
 */
export function analyzeText(text) {
  const f = fold(text);
  const out = { edu: null, eduPref: false, exp: null, expYears: null, lang: [], langPref: [], age: null, male: false, driving: false, office: false, sales: false, commission: false, service: false };
  if (!f) return out;
  out.sales = SALES_RE.test(f);
  out.commission = COMMISSION_RE.test(f) && !BASE_PAY_RE.test(f);
  out.service = SERVICE_RE.test(f);

  // Öğrenim: şart olarak geçen düzeyler; yalnızca "tercihen" geçenler eduPref olur
  const required = [];
  for (const level of LEVEL_ORDER) {
    const hit = mentions(f, EDU_RE[level]);
    if (hit.required) required.push(level);
    else if (hit.preferred && (level === 'onlisans' || level === 'lisans')) out.eduPref = true;
  }
  if (required.length) out.edu = required;

  // Deneyim
  const years = /(?:en az|minimum|min\.?|asgari)\s*(\d{1,2})\s*(?:(?:-|,?\s*en (?:fazla|cok))\s*\d{1,2}\s*)?(?:yil|sene)(?:lik)?/.exec(f) || /(\d{1,2})\s*(?:\+\s*)?(?:yil|sene)(?:lik)?\s*(?:ve uzeri\s*)?(?:is\s*)?(?:deneyim|tecrube)/.exec(f);
  const none = /deneyimsiz|tecrubesiz|(?:deneyim|tecrube)(?: sarti)? (?:aranmamaktadir|aranmaz|aranmiyor|gerekmez|gerekmiyor|sart degil|onemli degil)|yetistirilmek uzere|(?:deneyimli|tecrubeli)[a-z ]{0,20} (?:veya|ya da|yada) (?:ogrenmeye|yetismeye|yetistirilmeye)/.test(f);
  const some = mentions(f, /deneyimli|tecrubeli|(?:deneyim|tecrube) sahibi|deneyimi olan|tecrubesi olan|calismis/);
  if (years && Number(years[1]) > 0 && Number(years[1]) <= 20 && !isPreference(f, years.index, years[0].length)) {
    out.exp = 'var';
    out.expYears = Number(years[1]);
  } else if (none) out.exp = 'yok';
  else if (some.required) out.exp = 'var';

  // Yabancı dil
  for (const [label, re] of LANGS) {
    const hit = mentions(f, re);
    if (hit.required) out.lang.push(label);
    else if (hit.preferred) out.langPref.push(label);
  }

  const age = /(\d{2})\s*(?:-|–|ile|ila)\s*(\d{2})\s*yas/.exec(f);
  if (age && Number(age[1]) >= 16 && Number(age[2]) <= 65 && Number(age[1]) < Number(age[2])) out.age = [Number(age[1]), Number(age[2])];

  const maleAd = /(?<![a-z])(?:bay|erkek) (?:eleman|personel|aday|calisan|sekreter|asistan|ofis|muhasebe)/.test(f);
  out.male = maleAd && !/bayan|kadin/.test(f);
  out.driving = /ehliyet|surucu belgesi/.test(f);
  out.office = /buro yonetimi/.test(f);
  return out;
}

/** "Lise(Mezun), Ön Lisans(Mezun)" gibi yapısal öğrenim alanını düzey listesine çevirir. */
export function eduLevels(text) {
  const f = fold(text);
  if (!f) return null;
  const out = [];
  if (/ilkogretim|ilkokul|ortaokul/.test(f)) out.push('ilk');
  if (/(?<![a-z])lise|ortaogretim/.test(f)) out.push('lise');
  if (/on ?lisans|yuksek ?okul|meslek yuksek/.test(f)) out.push('onlisans');
  if (/universite|(?<!on)(?<!on )(?<!yuksek )(?<![a-z])lisans/.test(f)) out.push('lisans');
  if (!out.length && /yuksek lisans|doktora|master/.test(f)) out.push('lisans');
  return out.length ? out : null;
}

/** "Tecrübeli / Tecrübesiz", "En az 2 yıl", "Tecrübesiz" gibi yapısal deneyim alanı. */
export function expField(text) {
  const f = fold(text);
  if (!f) return { exp: null, expYears: null };
  if (/tecrubesiz|deneyimsiz|farketmez|fark etmez/.test(f)) return { exp: 'yok', expYears: null };
  const y = /(\d{1,2})\s*(?:-\s*\d{1,2}\s*)?(?:yil|sene)/.exec(f);
  if (y && Number(y[1]) > 0) return { exp: 'var', expYears: Number(y[1]) };
  if (/tecrubeli|deneyimli/.test(f)) return { exp: 'var', expYears: null };
  return { exp: null, expYears: null };
}

/* ---------- Değerlendirme ---------- */

// İlan kaynağında görünmez olduktan sonra listede kalacağı en uzun süre (gün). Siteye geçici olarak ulaşılamıyorsa biraz
// beklenir; taraması durdurulan sitenin ilanları doğrulanamadığı için hiç tutulmaz.
const KEEP_DAYS = { ok: 2, onbellek: 2, hata: 3, durduruldu: 0 };

/** Bugün görülmeyen özel sektör ilanı listede kalsın mı? */
export function jobStillListed(old, sourceState, today) {
  const unseen = daysBetween(old.lastSeen || old.firstSeen || today, today);
  return unseen <= (KEEP_DAYS[sourceState] ?? 0);
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const dayMonth = (iso) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

const minLevel = (edu) => (Array.isArray(edu) && edu.length ? LEVEL_ORDER.find((l) => edu.includes(l)) || null : null);

/**
 * Özel sektör ilanını profile göre değerlendirir.
 * @param {object} listing  title, institution, publishedAt, deadline, facts, multiCity
 * @returns {{ match: {level, score, reasons, warnings}, tags: string[], family: string|null, expired: boolean }}
 */
export function evaluateJob(listing, profile, today) {
  const il = (profile.iller || [])[0] || 'Seçili il';
  const cls = classify(listing.title);
  const facts = listing.facts || {};
  const reasons = [];
  const tags = [];
  if (!cls) {
    return { match: { level: 'uygun_degil', score: 10, reasons, warnings: ['Aradığınız iş alanlarının dışında'] }, tags, family: null, expired: false };
  }
  const { family, cautious } = cls;
  // blockers: ilanı "incele"ye düşüren şartlar; notes: bilgi notları (uygunluğu değiştirmez)
  const blockers = [];
  const notes = [];
  let score = 20;
  let hardFail = false;

  // Evden çalışma: şehir fark etmez, ama yabancı dil isteyen ilan alınmaz
  const remote = facts.remote === true || isRemote(`${listing.title} ${facts.model || ''}`);
  // Başlıkta geçen dil ("Almanca Bilen …") şarttır
  const inTitle = analyzeText(listing.title);
  const titleLangs = [...inTitle.lang, ...inTitle.langPref];
  const langs = [...new Set([...(facts.lang || []), ...titleLangs])];

  // Konum
  if (remote) {
    score += 12; reasons.push('Evden çalışma: şehir fark etmiyor'); tags.push('Home ofis');
    if (facts.local === false) notes.push('İlan başka bir şehirden verilmiş; oturulan şehir şartı var mı ilandan kontrol edin');
  } else if (listing.multiCity) { score += 9; reasons.push(`${il} dahil birden çok ilde`); }
  else { score += 12; reasons.push(facts.district ? `${facts.district}, ${il}` : `${il} ilinde`); }

  // İş alanı
  score += family.core ? 22 : 14;
  reasons.push(family.core ? `İş alanı: ${family.label} (büro yönetimi alanınıza uygun)` : `İş alanı: ${family.label}`);
  tags.push(family.short);
  if (JUNIOR_RE.test(fold(listing.title))) score += 4;
  if (cautious) { score -= 8; blockers.push('Uzman/sorumlu düzeyi bir unvan; deneyim istenebilir'); }

  // Öğrenim
  const min = minLevel(facts.edu);
  let eduOk = false;
  if (min === 'ilk' || min === 'lise') {
    score += 16; eduOk = true; tags.push('Lise');
    reasons.push('Lise mezunları başvurabiliyor');
  } else if (min === 'onlisans') {
    score -= 12;
    blockers.push('En az önlisans mezuniyeti isteniyor');
  } else if (min === 'lisans') {
    score -= 35; hardFail = true;
    blockers.push('Üniversite mezuniyeti isteniyor');
  } else if (facts.detail) {
    // Öğrenim şartı yazmayan ilan lise mezununa açık sayılır
    score += 8; eduOk = true;
    reasons.push('İlanda öğrenim şartı belirtilmemiş');
  } else {
    blockers.push('Şartlar henüz okunamadı; ilan sayfasından kontrol edin');
  }
  if (facts.eduPref && min !== 'lisans' && min !== 'onlisans') notes.push('Tercihen önlisans/lisans mezunu aranıyor');
  if (facts.office) { score += 6; reasons.push('Büro yönetimi alanı aranıyor (alanınız)'); }

  // Deneyim
  if (facts.exp === 'yok') {
    score += 8; tags.push('Deneyimsiz olur');
    reasons.push('Deneyim şartı yok');
  } else if (facts.exp === 'var') {
    if (facts.expYears >= 3) { score -= 12; blockers.push(`En az ${facts.expYears} yıl deneyim isteniyor`); }
    else if (facts.expYears) { score -= 5; blockers.push(`En az ${facts.expYears} yıl deneyim isteniyor`); }
    else { score -= 4; blockers.push('Deneyim isteniyor'); }
  }

  // Yabancı dil, yaş, diğer şartlar
  if (langs.length) {
    score -= 12; tags.push(langs[0]);
    blockers.push(`${langs.join(', ')} bilgisi isteniyor`);
    if (remote || titleLangs.length) hardFail = true; // home ofiste ya da başlıkta dil şartı varsa ilan alınmaz
  } else if ((facts.langPref || []).length) {
    notes.push(`Tercihen ${facts.langPref.join(', ')} bilen aranıyor`);
  }
  // Başlığın söylemediği iş
  if (facts.service) { score -= 14; blockers.push('İşin içinde çay servisi ve temizlik var'); }
  if (facts.sales) { score -= 8; blockers.push('İlan metnine göre iş satış ağırlıklı'); }
  if (facts.commission) { score -= 14; blockers.push('Sabit maaş yazmıyor; kazanç satış primine bağlı'); }
  if (Array.isArray(facts.age)) notes.push(`İlanda yaş aralığı var: ${facts.age[0]}–${facts.age[1]}`);
  if (facts.male) { score -= 20; blockers.push('İlan erkek aday arıyor görünüyor'); }
  if (facts.driving && !(profile.belgeler || []).includes('ehliyet')) notes.push('Sürücü belgesi istenebilir');
  if (facts.work && /yari|part|donemsel|gecici|sezon/.test(fold(facts.work))) tags.push(facts.work);

  // Tazelik ve son gün
  let expired = false;
  if (listing.deadline && daysBetween(today, listing.deadline) < 0) { expired = true; blockers.push('Başvuru süresi dolmuş'); }
  else if (facts.until && facts.until < today) { score -= 10; blockers.push(`İlanda yazan son gün (${dayMonth(facts.until)}) geçmiş; hâlâ açık mı sorun`); }
  if (listing.publishedAt) {
    const age = daysBetween(listing.publishedAt, today);
    if (age <= 2) score += 4;
    else if (age > 90) { score -= 14; blockers.push('İlan üç aydan eski; dolmuş olabilir'); }
    else if (age > 30) { score -= 6; notes.push('İlan bir aydan eski; hâlâ açık mı kontrol edin'); }
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const warnings = [...blockers, ...notes];
  let level;
  if (hardFail || score < 25) { level = 'uygun_degil'; score = Math.min(score, 30); }
  else if (eduOk && !blockers.length) { level = 'uygun'; score = Math.max(score, 60); }
  else { level = 'incele'; score = Math.min(score, 59); }
  return { match: { level, score, reasons, warnings }, tags: [...new Set(tags)].slice(0, 5), family: remote ? 'evden' : family.id, remote, expired };
}
