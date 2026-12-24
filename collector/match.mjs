// İlanı profile göre değerlendirir: uygunluk düzeyi, puan, nedenler, uyarılar.
import { fold, detectCities, daysBetween } from './normalize.mjs';

const POSITIONS = [
  { label: 'Zabıt Kâtibi', re: /zabit katib/, w: 26, target: true, group: 'katip' },
  { label: 'İcra Kâtibi', re: /icra katib/, w: 22, target: true, group: 'katip' },
  { label: 'Kâtip', re: /(?<![a-z])katip(?![a-z])|katib[ie]|katiplik/, w: 18, target: true, group: 'katip' },
  { label: 'Büro Personeli', re: /buro personel/, w: 26, target: true },
  { label: 'Büro Memuru', re: /buro memur/, w: 22, target: true },
  { label: 'Büro İşçisi', re: /buro (?:iscisi|gorevlisi|elemani|destek|hizmet)/, w: 20, target: true },
  { label: 'Tıbbi Sekreter', re: /tibbi sekreter/, w: 18, target: true, group: 'sekreter', medical: true },
  { label: 'Sekreter', re: /(?<!genel )sekreter(?!li[gk])/, w: 14, target: true, group: 'sekreter' },
  { label: 'Hasta Kayıt', re: /hasta (?:kayit|kabul|karsilama|danisman|yonlendirme)/, w: 18, target: true },
  { label: 'VHKİ', re: /veri hazirlama|(?<![a-z])v\.?h\.?k\.?i\.?(?![a-z])/, w: 18, target: true },
  { label: 'Veri Giriş', re: /veri giris/, w: 16, target: true },
  { label: 'Bilgisayar İşletmeni', re: /bilgisayar isletmeni(?! sertifika)(?! belge)/, w: 12 },
  { label: 'Memur', re: /(?<![a-z])memur (?:al(?:im|acak|inacak)|kadro|unvan|pozisyon)|(?:unvani?|kadrosu?|pozisyonu?)\s*:?\s*memur(?![a-z])|\d+ memur(?![a-z])/, w: 12 },
  { label: 'Destek Personeli', re: /destek personel/, w: 8 },
  { label: 'Mübaşir', re: /mubasir/, w: 10 },
  { label: 'Santral Memuru', re: /santral (?:memur|operator|gorevli)/, w: 10 },
  { label: 'Tahsildar', re: /tahsildar/, w: 8 },
  { label: 'Veznedar', re: /veznedar/, w: 8 },
  { label: 'Ambar Memuru', re: /ambar memur/, w: 8 },
];

// Başlıkta geçtiğinde ilanın başka bir meslek grubuna yönelik olduğunu gösteren ifadeler
const OTHER_ROLE_RE = /ogretim (?:uyesi|gorevlisi|elemani)|arastirma gorevlisi|akademik personel|profesor|docent|uzman yardimci|mufettis yardimci|denetmen yardimci|denetci yardimci|kontrolor yardimci|yarisma sinavi|giris sinavi|yurt disina gonder|hakim|savci|avukat|muhendis|mimar|sehir plancisi|(?<![a-z])tabip|hekim|doktor|hemsire|(?<![a-z])ebe(?![a-z])|eczaci|ogretmen|subay|astsubay|uzman erbas|bekci|polis memuru|komiser|jandarma|sozlesmeli er(?![a-z])|komando|uzman cavus|erbas|bekci|imam|muezzin|kur'?an kursu|vaiz|pilot|kaptan|veteriner|psikolog|diyetisyen|fizyoterapist|bilisim personeli|ic denetci|itfaiye|irfaiye|zabita|restorator|kontrolor|alan uzmani|koruma ve guvenlik|infaz ve koruma|ozel guvenlik|guvenlik gorevlisi|sofor|tekniker|teknisyen|programci|cozumleyici|saglik personeli|uzman personel|gemi adami|orman muhafaza/;
const ACADEMIC_RE = /ogretim (?:uyesi|gorevlisi|elemani)|arastirma gorevlisi|akademik personel/;

const RE = {
  orta: /ortaogretim|ortaogrenim|lise ve dengi|lise mezun|en az lise|(?<![a-z])lise(?![a-z])/,
  ilk: /ilkogretim|ilkokul|ortaokul|okur ?yazar/,
  onlisans: /on ?lisans|meslek yuksekokul/,
  lisans: /(?<!on)(?<!on )(?<!yuksek )(?<![a-z])lisans(?! ?ustu)(?![a-z])|fakulte(?:si|ler)/,
  // "P94", "P-94", "KPSSP94", "KPSSP(94)" yazımlarının hepsi
  p94: /(?:(?<![a-z0-9])|kpss\s?-?)p\s?-?\(?\s?94(?!\d)/,
  p93: /(?:(?<![a-z0-9])|kpss\s?-?)p\s?-?\(?\s?93(?!\d)/,
  p3: /(?:(?<![a-z0-9])|kpss\s?-?)p\s?-?\(?\s?3(?!\d)/,
  kpss: /kpss|kamu personel(?:i)? secme sinav/,
  kpssFree: /kpss (?:sarti |puani |puan sarti )?(?:aranmaz|aranmayacak|aranmaksizin|aranmamakta|sartsiz|sarti yok|istenmez)|kpss'?siz|kpss sartsiz/,
  contract: /sozlesmeli personel|4\/b(?![a-z])|4-b(?![a-z])/,
  worker: /surekli isci|isci alim|isci alacak|isci alinacak|kamu iscisi/,
  lottery: /(?<![a-z])kura(?![a-z])|kura cekimi|kurayla|kura ile|noter kura/,
  oral: /(?:sozlu sinav|mulakat)(?!a? ?(?:yapilmaksizin|yapilmadan|olmaksizin))(?!siz)/,
  noExam: /sinav yapilmaksizin|sinavsiz|mulakatsiz|mulakat yapilmaksizin/,
  practical: /uygulama(?:li)? sinav/,
  central: /merkezi yerlestirme|tercih kilavuzu|tercih islemleri|kpss-?\s?20\d\d\/\d/,
  keyboard: /klavye|daktilo|on parmak/,
  computerCert: /bilgisayar isletmen(?:i|ligi) (?:sertifika|belge|kurs)|operatorluk (?:sertifika|belge)|bilgisayar (?:sertifika|kursu belge)/,
  driving: /surucu belgesi|ehliyet/,
  maleOnly: /cinsiyet[^.]{0,20}erkek|erkek olmak|\(erkek\)|yalnizca erkek|sadece erkek|erkek aday|bay aday/,
  female: /kadin|bayan/,
  officeField: /buro yonetimi/,
  medicalField: /tibbi sekreterlik|tibbi dokumantasyon|saglik kurumlari isletmeciligi/,
};

function minScore(f) {
  const patterns = [
    /p\s?-?\(?\s?94\)?[^.;]{0,80}?(?:en az|asgari)\s*(\d{2})(?!\d)/,
    /(?:en az|asgari)\s*(\d{2})(?:[.,]\d+)?\s*(?:\(?[a-z]+\)?\s*)?(?:ve uzeri\s*|ve ustu\s*)?(?:kpss\s*)?(?:p\s?-?94\s*)?puan/,
    /(\d{2})\s*(?:ve uzeri|ve ustu|ve daha yukari)\s*(?:kpss\s*)?(?:p\s?-?94\s*)?puan/,
    /kpss[^.;]{0,60}?(\d{2})\s*(?:ve uzeri|ve ustu)?\s*puan (?:almis|almak|ve uzeri)/,
  ];
  for (const re of patterns) {
    const m = re.exec(f);
    if (m) {
      const n = Number(m[1]);
      if (n >= 50 && n <= 95) return n;
    }
  }
  return null;
}

// Yeri kendi adıyla belli olan yerel kurumlar
const LOCAL_INSTITUTION_RE = /universite|belediye|kaymakamlig|valiligi|sydv|sosyal yardimlasma|il ozel idare|koylere hizmet|il mudurlugu|ilce mudurlugu|hastanesi|(?<![a-z])turizm(?![a-z])|a\.s\.|ltd/;
// Başka illerde adaşı olabilen Antalya ilçeleri: yalnızca yerel kurum adıyla birlikte sayılır
const ANTALYA_LOCAL_RE = /(?<![a-z])(?:kas|kemer|aksu|elmali|kepez) (?:belediye|kaymakamlig|sydv|ilce|sosyal yardimlasma)/;

// Kadro adları arasındaki sınırlar: bir unvanın şartı, sonraki unvan başlayana kadar sürer
const ROLE_BREAK = /zabit katib|icra katib|buro personel|buro memur|buro iscisi|tibbi sekreter|hasta kayit|veri hazirlama|veri giris|bilgisayar isletmeni|destek personel|mubasir|koruma ve guvenlik|(?<![a-z])(?:sofor|asci|garson|hizmetli|tekniker|teknisyen|muhendis|mimar|avukat|hemsire|ebe|eczaci|diyetisyen|fizyoterapist|psikolog|laborant|programci|cozumleyici|biyolog|kimyager|kutuphaneci|mutercim)(?![a-z])/g;

/** Metin parçasındaki öğrenim düzeyi: lise varsa "lise", yalnızca üstü varsa "yuksek". */
function levelOf(seg) {
  if (RE.orta.test(seg) || RE.p94.test(seg)) return 'lise';
  if (RE.onlisans.test(seg) || RE.lisans.test(seg) || RE.p93.test(seg) || RE.p3.test(seg)) return 'yuksek';
  return null;
}

/**
 * Hedef kadronun öğrenim şartını, kadronun geçtiği yerin çevresinden okur. Uzun ilanlarda "lise" ile
 * "büro personeli" ayrı kadrolara ait olabilir; ikisinin metinde bulunması tek başına yetmez.
 * @returns {'lise'|'yuksek'|null}
 */
function targetEducation(f, targets) {
  let higher = false;
  const breaks = [...f.matchAll(ROLE_BREAK)].map((m) => ({ at: m.index, end: m.index + m[0].length, t: m[0] }));
  for (const p of targets) {
    for (const m of f.matchAll(new RegExp(p.re.source, 'g'))) {
      const end = m.index + m[0].length;
      const next = breaks.find((b) => b.at >= end && !m[0].startsWith(b.t) && !b.t.startsWith(m[0]));
      let level = levelOf(f.slice(m.index, Math.min(end + 450, next ? next.at : Infinity)));
      if (!level) {
        const prev = breaks.filter((b) => b.end <= m.index).at(-1);
        level = levelOf(f.slice(Math.max(prev ? prev.end : 0, m.index - 140), m.index));
      }
      if (level === 'lise') return 'lise';
      if (level) higher = true;
    }
  }
  return higher ? 'yuksek' : null;
}

/** "Nevşehir'de bulunan birimlerinde istihdam etmek üzere": bakanlığa bağlı olsa da tek yerdeki kurumun ili. */
function workplaceCity(body, cities) {
  const f = fold(body);
  if (/tasra/.test(f)) return null;
  return cities.find((c) => new RegExp(`(?<![a-z])${fold(c)}(?:['’ ]?[dt][ae])?(?: il(?:i|inde))?(?: bulunan)? [^.]{0,70}(?:birim|teskilat|isyer|tesis|mudurlu|baskanli)[^.]{0,60}(?:istihdam|calistir|gorevlendir)`).test(f)) || null;
}

/** Başlık + kurum + gövdeden illeri ve kapsamı çıkarır. */
export function locate(listing, profile) {
  const wanted = new Set(profile.iller || []);
  const headCities = detectCities(`${listing.title || ''} ${listing.institution || ''}`);
  const bodyCities = detectCities(`${listing.summary || ''} ${listing.body || ''}`);
  const given = listing.cities || [];
  const head = [...new Set([...given, ...headCities])];
  const all = [...new Set([...head, ...bodyCities])];
  const inWanted = (list) => list.filter((c) => wanted.has(c));

  if (inWanted(head).length) return { scope: 'antalya', cities: inWanted(head), note: null };
  // Yapısal kaynak seçili ilde kontenjan bildirdiyse metinden tahmine gerek yok
  if ((listing.roles || []).some((r) => r.local && r.fit !== 'kapali')) return { scope: 'antalya', cities: [...wanted].slice(0, 1), note: null };
  // Başlık belirli bir başka ili gösteriyorsa gövdede Antalya geçmesi yeterli değildir
  if (head.length) return { scope: 'diger', cities: head.slice(0, 3), note: null };
  const headF = fold(`${listing.title || ''} ${listing.institution || ''}`);
  if (wanted.has('Antalya') && ANTALYA_LOCAL_RE.test(headF)) return { scope: 'antalya', cities: ['Antalya'], note: null };
  // Yerel kurum (üniversite, belediye, SYDV…) başlıkta seçili il yoksa başka bir yerdedir
  const national = /bakanlig|baskanlig|genel mudurlu|kurumu(?![a-z])|kurulu(?![a-z])/.test(headF);
  if (!national && LOCAL_INSTITUTION_RE.test(headF)) return { scope: 'diger', cities: [], note: 'yerel' };
  if (inWanted(all).length) return { scope: 'antalya', cities: inWanted(all), note: 'govde' };
  const only = workplaceCity(listing.body || '', bodyCities);
  if (only) return { scope: 'diger', cities: [only], note: null };
  // Başlıkta il yok: ülke geneli ya da konumu belirsiz
  const manyOthers = bodyCities.length >= 6;
  return { scope: 'ulusal', cities: [], note: manyOthers ? 'liste-disi' : null };
}

/**
 * @param {object} listing  title, institution, summary, body, deadline, scope, cities
 * @param {object} profile  puan, puanTuru, iller, belgeler
 * @param {string} today    YYYY-AA-GG
 */
export function evaluate(listing, profile, today) {
  const puan = profile.puan;
  const has = (b) => (profile.belgeler || []).includes(b);
  const il = (profile.iller || [])[0] || 'Seçili il';
  const titleF = fold(`${listing.title || ''} ${listing.institution || ''}`);
  const f = fold(`${listing.title || ''} ${listing.institution || ''} ${listing.summary || ''} ${listing.body || ''}`);

  const reasons = [];
  const warnings = [];
  const tags = [];
  let score = 20;

  // --- Konum
  const scope = listing.scope || 'ulusal';
  if (scope === 'antalya') {
    score += 20;
    reasons.push(listing.locationNote === 'govde' ? `İlan metninde ${il} geçiyor` : `${il} ilinde`);
  } else if (scope === 'ulusal') {
    score += 5;
    warnings.push(
      listing.locationNote === 'liste-disi'
        ? `İlanda sayılan iller arasında ${il} görünmüyor; kontrol edin`
        : `Türkiye geneli ya da ili belirsiz ilan: ${il} kontenjanını ilandan kontrol edin`,
    );
  } else {
    warnings.push(`${il} dışında${(listing.cities || []).length ? ` (${listing.cities.join(', ')})` : ' (başka ildeki yerel kurum)'}`);
  }

  // --- Kadrolar
  const matched = [];
  const seenGroups = new Set();
  for (const p of POSITIONS) {
    if (!p.re.test(f)) continue;
    if (p.group) {
      if (seenGroups.has(p.group)) continue;
      seenGroups.add(p.group);
    }
    matched.push(p);
  }
  // "Büro memuru" varsa ayrıca "Memur" sayma
  const labels = matched.map((p) => p.label);
  const filtered = matched.filter((p) => !(p.label === 'Memur' && labels.some((l) => /Memuru$/.test(l))));
  const targetFound = filtered.some((p) => p.target);
  const posScore = filtered.map((p) => p.w).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0);
  score += Math.min(28, posScore);
  const targets = filtered.filter((p) => p.target).map((p) => p.label);
  // Kadroları yapısal olarak veren kaynakta (Kariyer Kapısı) hedef kadronun lise düzeyinde açık olduğu bilinir
  const structuredOpen = (listing.roles || []).some((r) => r.fit === 'hedef');
  if (targets.length) reasons.push(`Hedef kadro: ${targets.slice(0, 3).join(', ')}`);
  else if (filtered.length) reasons.push(`${filtered[0].label} kadrosu var`);
  // Destek personeli büro işi değildir; hedef kadro yoksa bunu açıkça söyle
  if (!targetFound && filtered.some((p) => p.label === 'Destek Personeli')) {
    const kinds = [/temizlik/.test(f) && 'temizlik', /hizmetli/.test(f) && 'hizmetli', /sofor/.test(f) && 'şoför'].filter(Boolean);
    warnings.push(`Büro kadrosu görünmüyor; kadro destek personeli${kinds.length ? ` (${kinds.join(', ')})` : ''}`);
  }

  if (RE.contract.test(f)) { score += 4; tags.push('4/B Sözleşmeli'); }
  if (RE.worker.test(f)) { score += 4; tags.push('Sürekli işçi'); }
  if (RE.lottery.test(f) && RE.worker.test(f)) tags.push('Kura');
  if (RE.noExam.test(f)) tags.push('Mülakatsız');
  else if (RE.oral.test(f)) tags.push('Sözlü sınav');
  if (RE.practical.test(f)) tags.push('Uygulama sınavı');
  if (RE.central.test(f)) {
    score += 12;
    tags.push('ÖSYM yerleştirme');
    reasons.push('KPSS puanıyla merkezi yerleştirme');
  }

  // --- Öğrenim
  const orta = RE.orta.test(f);
  const ilk = RE.ilk.test(f);
  const higher = RE.onlisans.test(f) || RE.lisans.test(f);
  let eduNegative = false;
  let edu = null; // başvurulabilecek kadronun öğrenim düzeyi: lise | yuksek | belirsiz | null
  if (structuredOpen) edu = 'lise';
  else if (targetFound) {
    edu = targetEducation(f, filtered.filter((p) => p.target));
    if (!edu && orta) edu = higher && f.length > 1200 ? 'belirsiz' : 'lise';
    if (!edu && higher) edu = 'yuksek';
  } else if (orta || ilk) edu = 'lise';
  else if (higher) edu = 'yuksek';
  if (orta && edu === 'yuksek') {
    warnings.push('Büro kadrosu önlisans/lisans istiyor; lise düzeyi yalnızca diğer kadrolarda geçiyor');
  } else if (orta && edu === 'belirsiz') {
    score += 8; tags.push('Lise');
    warnings.push('İlanda lise düzeyi geçiyor ama hangi kadro için olduğu metinden ayrılamadı');
  } else if (orta || structuredOpen) {
    score += 18; tags.push('Lise');
    reasons.push('Lise mezunları başvurabiliyor');
  } else if (ilk) {
    score += 16;
    reasons.push('En az ilköğretim mezunu olmak yeterli');
  } else if (higher) {
    score -= 30; eduNegative = true;
    warnings.push('Öğrenim şartı önlisans/lisans görünüyor; lise kadrosu olup olmadığını kontrol edin');
  } else {
    warnings.push('Öğrenim şartı özetten anlaşılamadı; ilandan kontrol edin');
  }
  if (RE.officeField.test(f)) {
    score += 8;
    reasons.push('Büro yönetimi alanı aranıyor (alanınız)');
  }

  // --- KPSS
  let minFail = false;
  const p94 = RE.p94.test(f);
  const min = minScore(f);
  const minApplies = min !== null && (p94 || orta || !(RE.p93.test(f) || RE.p3.test(f)));
  if (minApplies) {
    if (puan >= min) {
      score += p94 ? 16 : 10;
      reasons.push(`KPSS en az ${min} isteniyor (puanınız ${puan})`);
      tags.push(`${p94 ? 'P94' : 'KPSS'} ≥ ${min}`);
    } else {
      minFail = true;
      warnings.push(`KPSS en az ${min} isteniyor (puanınız ${puan})`);
    }
  } else if (p94) {
    score += 10; tags.push('P94');
    reasons.push(`KPSS P94 isteniyor (puanınız ${puan})`);
  } else if ((RE.p93.test(f) || RE.p3.test(f)) && !orta) {
    score -= 20;
    warnings.push('KPSS puan türü P93/P3 (önlisans/lisans) görünüyor');
  }
  if (RE.kpssFree.test(f)) {
    score += 5; tags.push("KPSS'siz");
    reasons.push('KPSS şartı aranmıyor');
  }

  // --- Belgeler ve özel şartlar
  if (RE.keyboard.test(f)) {
    if (has('klavye')) { score += 4; reasons.push('Klavye/daktilo şartı var; sertifikanız mevcut'); }
    else warnings.push('Klavye/daktilo sertifikası istenebilir');
  }
  if (RE.computerCert.test(f) && !has('bilgisayar')) {
    score -= 8;
    warnings.push('Bilgisayar işletmenliği sertifikası istenebilir (sizde yok)');
  }
  if (RE.driving.test(f) && !has('ehliyet')) warnings.push('Sürücü belgesi şartı olabilir');
  // "Erkek adaylar için askerlikle ilişiği bulunmamak" genel şarttır, cinsiyet şartı değildir
  const genderText = f.replace(/erkek aday[a-z]*(?: icin| bakimindan|in)? asker[a-z]*/g, ' ');
  if (RE.maleOnly.test(genderText) && !RE.female.test(genderText)) {
    score -= 10;
    warnings.push('Bazı kadrolar yalnızca erkek adaylar için olabilir');
  }
  if (filtered.some((p) => p.medical) || RE.medicalField.test(f)) {
    // Sağlık Bakanlığı tıbbi sekreter kadroları lise düzeyinde nitelik kodu 2101 ister
    if (/tip sekreter|tibbi sekreter/.test(fold(profile.dal || ''))) {
      score += 8;
      reasons.push('Diploma dalınız Tıp Sekreterliği: tıbbi sekreter kadrosuna uygun');
    } else {
      warnings.push('Tıbbi sekreter kadroları diplomada "Tıp Sekreterliği" dalı ister (nitelik kodu 2101); diplomanızdaki dalı kontrol edin');
    }
  }
  // Geçerliliği dolmuş sınav dönemi
  if (/2024[\s-]*(?:yili\s*)?kpss|kpss[\s-]*2024/.test(f) && !/2026[\s-]*(?:yili\s*)?kpss|kpss[\s-]*2026/.test(f)) {
    score -= 25;
    warnings.push('İlan 2024 KPSS puanı istiyor görünüyor; 2026 puanının geçerli olup olmadığını kontrol edin');
  }

  // --- Başka meslek grubu
  const academic = ACADEMIC_RE.test(titleF) && !RE.contract.test(titleF);
  const otherRole = OTHER_ROLE_RE.test(titleF) && !targetFound;
  if (academic || otherRole) {
    score -= 35;
    warnings.push('Bu ilan farklı bir meslek grubuna yönelik görünüyor');
  }

  // --- Son başvuru
  let expired = false;
  if (listing.deadline) {
    if (daysBetween(today, listing.deadline) < 0) {
      expired = true;
      warnings.push('Başvuru süresi dolmuş');
    }
  } else {
    warnings.push('Son başvuru tarihi belirlenemedi; ilandan kontrol edin');
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  // Tam metinde lise düzeyi hiç geçmiyorsa hedef kadro olsa bile başvurulamaz
  const fullText = f.length > 1500;
  const hardFail = scope === 'diger' || minFail || academic || otherRole || (eduNegative && (fullText || !targetFound)) || score < 25;
  // Yalnızca destek personeli (temizlik, şoför, hizmetli) bulunan ilan "uygun" sayılmaz; en fazla "incele"
  const supportOnly = !targetFound && filtered.some((p) => p.label === 'Destek Personeli');
  let level;
  if (hardFail) {
    level = 'uygun_degil';
    score = Math.min(score, 30);
  } else if (score >= 66 && edu === 'lise' && filtered.length > 0 && !supportOnly && listing.tier !== 'haber') {
    level = 'uygun';
  } else {
    level = 'incele';
    // Puan, "uygun" ilanların altında kalmalı: sıralama da bunu yansıtır
    score = Math.min(score, supportOnly ? 55 : 62);
  }
  if (listing.tier === 'haber' && level !== 'uygun_degil') {
    score = Math.min(score, 50);
    warnings.unshift('Haber sitesinden; resmî ilanı henüz bulunamadı, başvurmadan önce doğrulayın');
  }

  return {
    match: { level, score, reasons, warnings },
    tags: [...new Set(tags)].slice(0, 5),
    positions: filtered.map((p) => p.label).slice(0, 4),
    expired,
    criteria: {
      edu, orta, targets, support: filtered.filter((p) => !p.target).map((p) => p.label),
      min: minApplies ? min : null, p94, kpssFree: RE.kpssFree.test(f),
      // 4/B ve ilk defa atama alımları mevzuat gereği KPSS puanıyla yapılır
      kpss: !RE.kpssFree.test(f) && (RE.kpss.test(f) || p94 || RE.central.test(f) || RE.contract.test(f) || /ilk defa atan/.test(f)),
      byLot: RE.worker.test(f) && RE.lottery.test(f) && f.length > 1200 && !RE.kpss.test(f), byProvince: /il duzeyinde/.test(f) && /adrese dayali|ikamet/.test(f), keyboard: RE.keyboard.test(f), computerCert: RE.computerCert.test(f),
    },
  };
}
