// Listedeki her bilgi doğrulanabilir olmalı: eski ilan, süresi geçmiş ilan, başlığı yanıltan ilan, atlanan unvan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeText, evaluateJob, jobStillListed } from '../jobs.mjs';
import { jobChecks, kamuChecks } from '../checks.mjs';
import { rolesFromText, headline } from '../roles.mjs';
import { applyFromBody } from '../olay.mjs';
import { evaluate } from '../match.mjs';
import { parseDetail as isbulDetail } from '../sources/isbul.mjs';
import { cleanText, fold, parseTrDate } from '../normalize.mjs';

const TODAY = '2026-12-24';
const ctx = { cleanText, fold, parseTrDate, today: TODAY };
const profile = { iller: ['Antalya'], belgeler: ['klavye'], puan: 76 };
const job = (title, facts) => evaluateJob({ title, publishedAt: '2026-12-20', deadline: null, facts: { detail: true, edu: ['lise'], lang: [], langPref: [], ...facts } }, profile, TODAY);

test('taraması durdurulan sitenin ilanı listede tutulmaz', () => {
  const old = { lastSeen: '2026-12-21', firstSeen: '2026-12-10' };
  assert.equal(jobStillListed(old, 'durduruldu', TODAY), false);
  assert.equal(jobStillListed({ lastSeen: '2026-12-23' }, 'ok', TODAY), true);
  assert.equal(jobStillListed(old, 'ok', TODAY), false, 'kaynakta artık görünmüyor');
  assert.equal(jobStillListed(old, 'hata', TODAY), true, 'geçici erişim sorunu');
  assert.equal(jobStillListed({ lastSeen: '2026-12-20' }, 'hata', TODAY), false);
});

test('ilanda yazan son gün geçmişse "uygun" denmez', () => {
  const r = job('Müşteri Hizmetleri Ekip Üyesi', { until: '2026-12-17' });
  assert.equal(r.match.level, 'incele');
  assert.ok(r.match.warnings.some((w) => /17 Aralık/.test(w)));
  assert.equal(job('Müşteri Hizmetleri Ekip Üyesi', { until: '2027-01-06' }).match.level, 'uygun');
  assert.ok(jobChecks({ facts: { until: '2026-12-17', detail: true }, family: 'musteri' }, profile, TODAY).some((c) => c.k === 'sure' && c.s === 'uyari'));
});

test('başlığı ofis, işi çay servisi ve temizlik olan ilan "uygun" sayılmaz', () => {
  const d = isbulDetail(JSON.stringify({ data: { position: 'Çay Servis ve Temizlik Elemanı', description: 'inşaat ofisimizde karşılama,temizlik,çay kahve ikramı yapacak', is_open: true } }), {}, ctx);
  assert.equal(d.facts.service, true);
  assert.equal(job('Gündüzlü Ofis Personeli', { service: true }).match.level, 'incele');
  assert.equal(analyzeText('Misafirlerin karşılanması, telefon ve evrak takibi').service, false);
});

test('telefonla satış ve prim usulü işler belirtilir', () => {
  const s = analyzeText('Evden çalışabilecek Çağrı Merkezi Satış Temsilcileri arıyoruz. Asgari ücret SGK. Satışlardan ekstra prim imkânı');
  assert.equal(s.sales, true); assert.equal(s.commission, false);
  const c = analyzeText('Performansınıza dayalı prim kazanma fırsatı. Kendi ekibini oluşturma ve büyütme imkânı');
  assert.equal(c.commission, true);
  assert.equal(job('Home Office Çağrı Merkezi Personeli', { sales: true, remote: true }).match.level, 'incele');
  // Adaydan beklenen özellik, işin satış olduğu anlamına gelmez
  assert.equal(analyzeText('Faturalama, raporlama, tahsilat işlemleri. Aranan: MS Office, müşteri ve satış odaklı').sales, false);
  assert.equal(analyzeText('Müşterilerin satın almak istedikleri ürünlerle ilgili işlemleri yapar. Tercihen İngilizce bilgisi').sales, false);
});

test('Çince gibi diller de okunur; dil başlıkta şartsa ilan alınmaz', () => {
  assert.deepEqual(analyzeText('Çince bilmek zorunludur.').lang, ['Çince']);
  assert.equal(job('Çince Bilen Operasyon Asistanı', {}).match.level, 'uygun_degil');
});

const SAGLIK = `Bakanlığımız taşra teşkilatında istihdam edilmek üzere 8.939 sürekli işçi alımı yapılacaktır. İlanda belirtilen şartların tamamını taşıyan adaylar, Türkiye İş Kurumu (İŞKUR) esube.iskur.gov.tr adresi üzerinden 22/12/2026 – 28/12/2026 tarihleri arasında elektronik (online) kullanıcı girişi yaparak başvurularını yapabileceklerdir. Bakanlığımızın ihtiyaç duyduğu Klinik Destek Elemanı (Hastane), Güvenlik Görevlisi (Silahsız) ve Temizlik Görevlisi mesleklerinde alımların il düzeyinde karşılanması yoluna gidilecektir. Başvurularda kişilerin Adrese Dayalı Nüfus Kayıt Sisteminde kayıtlı olan adresleri dikkate alınacaktır. Asıl ve yedek aday sınava tabi tutulmaksızın noter kurası ile belirlenecektir. Aynı meslek için farklı öğrenim düzeyinden (ortaöğretim/ön lisans/lisans) mezun olmak öncelik teşkil etmeyecektir. ${'Açıklama metni sürer. '.repeat(40)}`;
const SAGLIK_TITLE = 'Sağlık Bakanlığı 8.939 Sürekli İşçi Alım İlanı';

test('ilanda sayılan meslekler eksiksiz ve ilandaki adıyla gösterilir', () => {
  assert.deepEqual(rolesFromText(SAGLIK_TITLE, SAGLIK).map((r) => r.name), ['Klinik Destek Elemanı (Hastane)', 'Güvenlik Görevlisi (Silahsız)', 'Temizlik Görevlisi']);
  // Cümle bir meslek listesi değilse uydurulmaz
  assert.deepEqual(rolesFromText('X Kurumu Personel Alımı', 'Kurumun ihtiyaç duyduğu aşağıda belirtilen mesleklerde alım yapılacaktır.'), []);
});

test('başvuru adresi ilan metninde yazan yerdir; il bazlı kura alımı anlatılır', () => {
  assert.match(applyFromBody(SAGLIK), /^https:\/\/esube\.iskur\.gov\.tr\//);
  assert.equal(applyFromBody('Başvurular Kariyer Kapısı üzerinden alınacaktır.'), null);
  const r = evaluate({ title: SAGLIK_TITLE, body: SAGLIK, summary: '', scope: 'ulusal', cities: [], deadline: '2026-12-28', publishedAt: '2026-12-22' }, profile, TODAY);
  const checks = kamuChecks({ scope: 'ulusal', cities: [], roles: rolesFromText(SAGLIK_TITLE, SAGLIK) }, r.criteria, profile);
  const by = Object.fromEntries(checks.map((c) => [c.k, c]));
  assert.match(by.konum.t, /adresi Antalya/);
  assert.match(by.kadro.t, /Klinik Destek Elemanı/);
  assert.equal(by.puan.s, 'ok');
  assert.match(by.puan.t, /kura/);
});

test('headline: "(12 Kişilik)" kişi sayısıdır', () => {
  assert.equal(headline('Kıyı Emniyeti Genel Müdürlüğü – Personel Alım İlanı (12 Kişilik)').count, 12);
});
