// "Sana uyuyor mu?" kontrol listesi: her ölçüt için durum ve tek cümlelik açıklama.
//   k: ölçüt   s: ok (tutuyor) | uyari (dikkat) | yok (tutmuyor) | soru (ilanda yazmıyor)   t: açıklama
import { FAMILY_BY_ID, dayMonth } from './jobs.mjs';

const LEVEL_NAME = { ilk: 'İlköğretim', lise: 'Lise', onlisans: 'Önlisans', lisans: 'Lisans' };
const list = (arr, n = 3) => [...new Set(arr)].slice(0, n).join(', ');

/**
 * @param {object} l  yayımlanacak kayıt (scope, cities, roles, locationNote)
 * @param {object} c  evaluate().criteria
 */
export function kamuChecks(l, c, profile) {
  const il = (profile.iller || [])[0] || 'Seçili il';
  const out = [];
  const roles = l.roles || [];
  const open = roles.filter((r) => r.fit === 'hedef' || (r.fit === 'acik' && r.level));
  const structured = roles.some((r) => r.level);
  const local = open.filter((r) => r.local);

  // Konum
  if (local.length) out.push({ k: 'konum', s: 'ok', t: `${il}: ${list(local.flatMap((r) => r.places || []), 4) || `${local.reduce((n, r) => n + r.local, 0)} kişilik kontenjan`}` });
  else if (l.scope === 'antalya') out.push(l.locationNote === 'govde' ? { k: 'konum', s: 'uyari', t: `İlan metninde ${il} geçiyor; hangi kadro için olduğuna bakın` } : { k: 'konum', s: 'ok', t: `${il} ilinde` });
  else if (l.scope === 'diger') out.push({ k: 'konum', s: 'yok', t: `${il} dışında${l.cities?.length ? `: ${list(l.cities)}` : ''}` });
  else if (c?.byProvince) out.push({ k: 'konum', s: 'soru', t: `İl bazında alım: adresi ${il} olanlar ${il} kadrolarına başvuruyor; kişi sayısına İŞKUR'dan bakın` });
  else if (l.locationNote === 'liste-disi') out.push({ k: 'konum', s: 'uyari', t: `İlanda sayılan iller arasında ${il} görünmüyor; ilandan kontrol edin` });
  else out.push({ k: 'konum', s: 'soru', t: `Türkiye geneli; ${il} kontenjanını ilandan kontrol edin` });

  // Kadro
  const targets = structured ? open.filter((r) => r.fit === 'hedef').map((r) => r.name) : c?.targets || [];
  const others = structured ? open.map((r) => r.name) : c?.support || [];
  if (targets.length) out.push({ k: 'kadro', s: c?.edu === 'yuksek' && !structured ? 'uyari' : 'ok', t: `Hedef kadro: ${list(targets)}` });
  else if (others.length) out.push({ k: 'kadro', s: 'uyari', t: `Büro kadrosu yok; açık olan: ${list(others)}` });
  else if (roles.length) out.push({ k: 'kadro', s: 'uyari', t: `Büro kadrosu görünmüyor; aranan: ${list(roles.map((r) => r.name), 4)}` });
  else out.push({ k: 'kadro', s: 'soru', t: 'Aranan unvanlar ilandan net okunamadı' });

  // Öğrenim
  if (structured) out.push(open.length ? { k: 'ogrenim', s: 'ok', t: 'Lise mezunları başvurabiliyor' } : { k: 'ogrenim', s: 'yok', t: 'Kadroların tümü önlisans ya da lisans istiyor' });
  else if (c?.edu === 'lise') out.push({ k: 'ogrenim', s: 'ok', t: 'Lise mezunları başvurabiliyor' });
  else if (c?.edu === 'yuksek') out.push({ k: 'ogrenim', s: c.orta ? 'uyari' : 'yok', t: c.orta ? 'Büro kadrosu önlisans/lisans istiyor; lise yalnızca diğer kadrolarda' : 'Önlisans ya da lisans isteniyor' });
  else if (c?.edu === 'belirsiz') out.push({ k: 'ogrenim', s: 'uyari', t: 'İlanda lise de geçiyor ama hangi kadro için olduğu net değil' });
  else out.push({ k: 'ogrenim', s: 'soru', t: 'Öğrenim şartı okunamadı; ilandan kontrol edin' });

  // Puan
  const puan = profile.puan;
  if (c?.kpssFree) out.push({ k: 'puan', s: 'ok', t: 'KPSS şartı aranmıyor' });
  else if (c?.min != null) out.push(puan >= c.min ? { k: 'puan', s: 'ok', t: `En az ${c.min} isteniyor, puanınız ${puan}` } : { k: 'puan', s: 'yok', t: `En az ${c.min} isteniyor, puanınız ${puan}` });
  else if (c?.p94) out.push({ k: 'puan', s: 'ok', t: `P94 puanıyla başvuruluyor (puanınız ${puan})` });
  else if (c?.byLot) out.push({ k: 'puan', s: 'ok', t: 'KPSS ve sınav yok; noter kurasıyla alım' });
  else out.push({ k: 'puan', s: 'soru', t: 'KPSS şartı metinde net değil' });

  // Belgeler: yalnızca istenen bir şey varsa
  const has = (b) => (profile.belgeler || []).includes(b);
  if (c?.computerCert && !has('bilgisayar')) out.push({ k: 'belge', s: 'uyari', t: 'Bilgisayar işletmenliği sertifikası istenebilir (profilinizde yok)' });
  else if (c?.keyboard) out.push(has('klavye') ? { k: 'belge', s: 'ok', t: 'Klavye sertifikası isteniyor; belgeniz var' } : { k: 'belge', s: 'uyari', t: 'Klavye sertifikası isteniyor' });
  return out;
}

/** Özel sektör ilanı için kontrol listesi. */
export function jobChecks(l, profile, today = '') {
  const il = (profile.iller || [])[0] || 'Seçili il';
  const f = l.facts || {};
  const out = [];
  if (f.remote) out.push({ k: 'konum', s: 'ok', t: 'Evden çalışma; şehir fark etmiyor' });
  else if (l.multiCity || f.multiCity) out.push({ k: 'konum', s: 'uyari', t: `Birden çok ilde açılmış; ${il} için geçerli mi sorun` });
  else out.push({ k: 'konum', s: 'ok', t: f.district ? `${f.district}, ${il}` : `${il} ilinde` });

  const fam = FAMILY_BY_ID.get(l.family);
  if (f.service) out.push({ k: 'kadro', s: 'uyari', t: 'İşin içinde çay servisi ve temizlik var' });
  else if (f.commission) out.push({ k: 'kadro', s: 'uyari', t: 'Satış işi; sabit maaş yazmıyor, kazanç prime bağlı' });
  else if (f.sales) out.push({ k: 'kadro', s: 'uyari', t: `${fam ? `${fam.label}; ` : ''}metne göre satış ağırlıklı` });
  else if (fam) out.push({ k: 'kadro', s: 'ok', t: `İş alanı: ${fam.label}` });

  const min = ['ilk', 'lise', 'onlisans', 'lisans'].find((x) => (f.edu || []).includes(x));
  if (min === 'ilk' || min === 'lise') out.push({ k: 'ogrenim', s: 'ok', t: f.eduPref ? 'Lise yeterli (tercihen önlisans/lisans)' : 'Lise mezunları başvurabiliyor' });
  else if (min) out.push({ k: 'ogrenim', s: min === 'lisans' ? 'yok' : 'uyari', t: `En az ${LEVEL_NAME[min].toLocaleLowerCase('tr')} isteniyor` });
  else out.push(f.detail ? { k: 'ogrenim', s: 'ok', t: 'Öğrenim şartı yazmıyor' } : { k: 'ogrenim', s: 'soru', t: 'Şartlar henüz okunamadı' });

  if (f.exp === 'yok') out.push({ k: 'deneyim', s: 'ok', t: 'Deneyim şartı yok' });
  else if (f.exp === 'var') out.push({ k: 'deneyim', s: 'uyari', t: f.expYears ? `En az ${f.expYears} yıl deneyim isteniyor` : 'Deneyim isteniyor' });
  else out.push({ k: 'deneyim', s: 'soru', t: 'Deneyim şartı yazmıyor' });

  if ((f.lang || []).length) out.push({ k: 'dil', s: 'uyari', t: `${list(f.lang)} isteniyor` });
  else if ((f.langPref || []).length) out.push({ k: 'dil', s: 'ok', t: `Şart değil; tercihen ${list(f.langPref)}` });
  if (f.until && today && f.until < today) out.push({ k: 'sure', s: 'uyari', t: `İlanda yazan son gün ${dayMonth(f.until)}; hâlâ açık mı sorun` });
  return out;
}
