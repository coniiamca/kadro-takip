// Olay düzeyi kurallar: haber ayıklama, merkezi yerleştirme, başlık düzeltme, aynı ilanı tanıma, kontrol listesi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { centralPeriod, newsKind, tidyTitle, sameNotice, groupCentral } from '../olay.mjs';
import { evaluate, locate } from '../match.mjs';
import { kamuChecks, jobChecks } from '../checks.mjs';
import { headline, rolesFromText, plausibleCounts } from '../roles.mjs';
import { buildDigest } from '../notify.mjs';
import { pdfText } from '../pdf.mjs';
import { tableRows, rowsToRoles } from '../sources/osym.mjs';
import * as isbul from '../sources/isbul.mjs';
import * as saatte24 from '../sources/saatte24.mjs';
import { parseCards } from '../sources/memurlar.mjs';
import { parseRows } from '../sources/adalet.mjs';
import { cleanText, fold, parseTrDate, findDeadline } from '../normalize.mjs';

const TODAY = '2026-12-24';
const ctx = { cleanText, fold, parseTrDate, findDeadline, today: TODAY };
const profile = { puanTuru: 'P94', puan: 76, iller: ['Antalya'], belgeler: ['klavye'] };
const run = (l) => { const loc = locate(l, profile); return evaluate({ ...l, scope: loc.scope, cities: loc.cities, locationNote: loc.note }, profile, TODAY); };

test('centralPeriod: merkezi yerleştirme dönemi', () => {
  assert.equal(centralPeriod('DSİ KPSS 2026/2 İle 58 Memur Alımı Yapacak!'), '2026/2');
  assert.equal(centralPeriod('KPSS-2027/1: Bazı Kamu Kurum ve Kuruluşlarının Kadro ve Pozisyonlarına Yerleştirme'), '2027/1');
  assert.equal(centralPeriod('Hudut ve Sahiller 2026/2 Ösym Merkezi Yerleştirme Duyurusu'), '2026/2');
  assert.equal(centralPeriod('Et ve Süt Kurumu - Ösym Merkezi Yerleştirme Duyurusu'), 'belirsiz');
  assert.equal(centralPeriod('Adalet Bakanlığı 4.500 zabıt kâtibi alımı', '2026 KPSS P94 puanı'), null);
});

test('newsKind: ilan olmayan haberleri ve özel statü alımlarını ayırır', () => {
  assert.equal(newsKind('Devlet Tiyatroları 3 Sözleşmeli Personel Alacak'), 'ilan');
  assert.equal(newsKind('SGK 55 Memur Alımı Yapacak! KPSS 2026/2 İle'), 'merkezi');
  for (const t of ['KPSS 2026/2 Tercih Ücreti Olacak mı? ÖSYM’den 3778 Memur Alımı', 'ASHB 7 Bin Personel Alımı İçin 60 KPSS Yeterli mi?', 'Sağlık Bakanlığında İşçi Alımı Başladı: Sırada 29 Bin 61 Personel Alımı Var', 'KPSS 2026/2 İle Lisans Mezunu 2180 Memur Alımı Tercih Robotu'])
    assert.equal(newsKind(t), 'haber', t);
  assert.equal(newsKind('DSİ 36 Memur ve Hizmetli Alımı Yapacak! KPSS Şartı Yok', '2828 Aralık 2026 tercihlerinde 36 kontenjan'), 'statu');
});

test('tidyTitle: yinelenen kurum adını ve kısaltmaları düzeltir', () => {
  assert.equal(tidyTitle('Elektrik Üretim Anonim Şirketi - Elektrik Üretim Anonim Şirketi - Sözleşmeli Personel Alımı'), 'Elektrik Üretim Anonim Şirketi – Sözleşmeli Personel Alımı');
  assert.equal(tidyTitle('Türkiye İstatistik Kurumu (Tüik) - Türkiye İstatistik Kurumu Başkanlığı – Ösym Merkezi Yerleştirme'), 'Türkiye İstatistik Kurumu Başkanlığı – ÖSYM Merkezi Yerleştirme');
  assert.equal(tidyTitle('Alanya Üniversitesi - 4/b Sözleşmeli Personel Alımı (Kpss-2026)'), 'Alanya Üniversitesi – 4/B Sözleşmeli Personel Alımı (KPSS-2026)');
});

test('headline: binlik ayraç okunur, KPSS puanı kişi sayısı sanılmaz', () => {
  assert.equal(headline('Sağlık Bakanlığı 8.939 Sürekli İşçi Alacak').count, 8939);
  assert.equal(headline('Devlet Tiyatroları 60 KPSS ile Mülakatsız Personel Alacak').count, null);
});

test('sameNotice: aynı ilanı farklı başlıklarda tanır, farklı kurumu karıştırmaz', () => {
  const a = { title: 'Alanya Alaaddin Keykubat Üniversitesi Rektörlüğü – 4/B Sözleşmeli Personel Alım İlanı', headcount: 23, deadline: '2026-12-28' };
  const b = { title: 'Alanya Alaaddin Keykubat Üniversitesi 23 Sözleşmeli Personel Alacak', headcount: 23, deadline: '2026-12-28' };
  assert.equal(sameNotice(a, b), true);
  const c = { title: 'Kültür ve Turizm Bakanlığı Devlet Tiyatroları Genel Müdürlüğünden Sözleşmeli Personel Alım İlanı', headcount: null, deadline: '2027-01-04' };
  assert.equal(sameNotice(c, { title: 'Devlet Tiyatroları sınavsız 3 sözleşmeli personel alacak', headcount: 3, deadline: '2027-01-04' }), true);
  assert.equal(sameNotice({ title: 'Sağlık Bakanlığı 8.939 Sürekli İşçi Alacak', headcount: 8939, deadline: '2026-12-28' }, { title: 'Hudut ve Sahiller Sağlık Genel Müdürlüğü 12 Personel Alacak', headcount: 12, deadline: '2026-12-28' }), false);
  assert.equal(sameNotice(b, { ...b, headcount: 5, title: 'Alanya Alaaddin Keykubat Üniversitesi 5 Sürekli İşçi Alacak' }), false);
});

test('groupCentral: kurum payı haberleri tek ÖSYM kaydında toplanır', () => {
  const ev = { id: 'e', title: 'KPSS-2026/2 Tercihleri', central: '2026/2', source: 'sabit', centralEvent: true };
  const out = groupCentral([ev, { id: 'a', title: 'DSİ', central: '2026/2', source: 'isinolsa', tier: 'haber' }, { id: 'b', title: 'TÜİK', central: 'belirsiz', source: 'kariyerkapisi' }, { id: 'c', title: 'Başka ilan', central: null }]);
  assert.deepEqual(out.map((x) => x.id), ['e', 'c']);
  assert.equal(out[0].related, 2);
  // ÖSYM kaydı yoksa haberler tek başına ilan olmaz; resmî duyurulardan yalnızca biri kalır
  const no = groupCentral([{ id: 'a', title: 'DSİ', central: '2027/1', tier: 'haber' }, { id: 'b', title: 'TÜİK', central: '2027/1', tier: 'resmi' }, { id: 'd', title: 'TMO', central: '2027/1', tier: 'resmi' }]);
  assert.equal(no.length, 1);
  assert.match(no[0].title, /KPSS-2027\/1/);
});

test('evaluate: lise ile büro kadrosu ayrı kadrolara aitse "uygun" denmez', () => {
  const dolgu = 'Başvuru yapacak adayların ilanda belirtilen koşulları taşıması gerekir. '.repeat(20);
  const r = run({ title: 'Akdeniz Üniversitesi 40 Sözleşmeli Personel Alacak', deadline: '2027-01-05',
    body: `${dolgu} Büro Personeli 4 kişi: Önlisans düzeyinde büro yönetimi mezunu olmak, KPSS P93. Destek Personeli 10 kişi: Ortaöğretim mezunu olmak, KPSS P94, temizlik. ${dolgu}` });
  assert.equal(r.match.level, 'incele');
  assert.equal(r.criteria.edu, 'yuksek');
  const ok = run({ title: 'Akdeniz Üniversitesi 40 Sözleşmeli Personel Alacak', deadline: '2027-01-05',
    body: `${dolgu} Büro Personeli 4 kişi: Ortaöğretim mezunu olmak, KPSS P94 puanı en az 60 puan. Hemşire 10 kişi: Lisans mezunu olmak. ${dolgu}` });
  assert.equal(ok.match.level, 'uygun');
  assert.equal(ok.criteria.edu, 'lise');
});

test('evaluate: haber kaynağı hiçbir zaman "uygun" olamaz', () => {
  const r = run({ tier: 'haber', title: 'Akdeniz Üniversitesi 62 Büro Personeli Alacak', summary: 'Büro personeli; ortaöğretim mezunu, P94.', deadline: '2027-01-05' });
  assert.equal(r.match.level, 'incele');
  assert.ok(r.match.warnings.some((w) => /haber/i.test(w)));
});

test('kamuChecks: her ölçüt durumuyla birlikte gelir', () => {
  const r = run({ title: 'Akdeniz Üniversitesi 62 Sözleşmeli Personel Alacak', summary: 'Büro personeli; ortaöğretim mezunu, KPSS P94 en az 70 puan. Klavye sertifikası.', deadline: '2027-01-05' });
  const by = Object.fromEntries(kamuChecks({ scope: 'antalya', cities: ['Antalya'], roles: [] }, r.criteria, profile).map((c) => [c.k, c]));
  assert.equal(by.konum.s, 'ok'); assert.equal(by.ogrenim.s, 'ok'); assert.equal(by.kadro.s, 'ok'); assert.equal(by.puan.s, 'ok'); assert.equal(by.belge.s, 'ok');
  const low = Object.fromEntries(kamuChecks({ scope: 'ulusal', cities: [], roles: [] }, { edu: null, targets: [], min: 80 }, profile).map((c) => [c.k, c.s]));
  assert.deepEqual([low.konum, low.ogrenim, low.puan], ['soru', 'soru', 'yok']);
});

test('jobChecks: özel sektör ölçütleri', () => {
  const by = Object.fromEntries(jobChecks({ facts: { edu: ['lise'], exp: 'var', expYears: 2, lang: ['İngilizce'], detail: true, district: 'Kepez' }, family: 'ofis' }, profile).map((c) => [c.k, c.s]));
  assert.deepEqual([by.konum, by.ogrenim, by.deneyim, by.dil], ['ok', 'ok', 'uyari', 'uyari']);
});

test('buildDigest: bugün kapanan ilan öne geçer ve bildirimden açılır', () => {
  const base = { scope: 'antalya', sector: 'kamu', notified: true, roles: [] };
  const d = buildDigest([
    { ...base, id: 'x1', title: 'KPSS-2026/2 Tercihleri', deadline: TODAY, deadlineTime: '23:59', match: { level: 'uygun', score: 96 } },
    { ...base, id: 'x2', title: 'Ofis Elemanı', notified: false, sector: 'ozel', institution: 'Örnek', deadline: null, match: { level: 'uygun', score: 80 } },
  ], TODAY, { site: 'https://ornek.test/app/' });
  assert.match(d.title, /^Bugün son gün/);
  assert.equal(d.click, 'https://ornek.test/app/#ilan/x1');
  assert.match(d.message, /Ofis Elemanı/);
  assert.equal(d.priority, 5);
});

/* ---------- Kaynak okuyucuları ---------- */

// Tek sayfalık, sıkıştırılmış içerikli en küçük PDF
function miniPdf(content) {
  const z = deflateSync(Buffer.from(content, 'latin1'));
  const head = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>endobj\n5 0 obj<</Type/Font/Subtype/TrueType/Encoding/WinAnsiEncoding>>endobj\n';
  return Buffer.concat([Buffer.from(`${head}4 0 obj<</Filter/FlateDecode/Length ${z.length}>>stream\n`, 'latin1'), z, Buffer.from('\nendstream endobj\ntrailer<</Root 1 0 R>>', 'latin1')]);
}
const cell = (x, y, t) => `BT /F1 7 Tf 1 0 0 1 ${x} ${y} Tm [(${t})] TJ ET\n`;

test('pdfText + tableRows: ÖSYM kadro tablosundan Antalya satırlarını çıkarır', () => {
  const pdf = miniPdf([
    cell(689, 529, 'ADET'), cell(709, 529, 'Nit1'), cell(521, 529, 'IL'),
    cell(26, 372, '102010584'), cell(77, 372, '76581'), cell(111, 372, 'DEVLET SU ISLERI'), cell(309, 372, 'SOZLESMELI PERSONEL'), cell(394, 372, 'DESTEK PERSONELI'), cell(493, 372, 'ANTALYA'), cell(557, 372, 'ALANYA'), cell(609, 372, 'TASRA'), cell(695, 372, '1'), cell(708, 372, '2001'), cell(726, 372, '6262'),
    cell(26, 363, '102010999'), cell(77, 363, '1'), cell(111, 363, 'BIR KURUM'), cell(309, 363, 'KADROLU'), cell(394, 363, 'BURO MEMURU'), cell(493, 363, 'ANTALYA'), cell(557, 363, 'MERKEZ'), cell(609, 363, 'TASRA'), cell(695, 363, '2'), cell(708, 363, '2071'),
    cell(26, 354, '102010115'), cell(77, 354, '1'), cell(111, 354, 'BASKA'), cell(309, 354, 'KADROLU'), cell(394, 354, 'MEMUR'), cell(493, 354, 'ANKARA'), cell(557, 354, 'MERKEZ'), cell(609, 354, 'TASRA'), cell(695, 354, '3'), cell(708, 354, '2015'),
  ].join(''));
  const rows = tableRows(pdfText(pdf));
  assert.equal(rows.length, 3);
  assert.deepEqual([rows[0].code, rows[0].title, rows[0].il, rows[0].ilce, rows[0].count, rows[0].nits], ['102010584', 'DESTEK PERSONELI', 'ANTALYA', 'ALANYA', 1, ['2001', '6262']]);
  const roles = rowsToRoles(rows, 'Antalya');
  assert.equal(roles.length, 2, 'yalnızca Antalya');
  assert.equal(roles[0].fit, 'acik');
  assert.equal(roles[0].code, '102010584');
  assert.equal(roles[1].fit, 'kapali', 'başka alanın nitelik kodu (2071) sana kapalı');
});

test('isbul: resmî arayüz yanıtını okur', () => {
  const list = JSON.stringify({ data: [
    { id: 'a', title: 'Muratpaşa, Antalya - Gündüzlü Ofis Personeli', company: 'X', city: 'Antalya', district: 'Muratpaşa', work_type: 'Tam Zamanlı', salary: '30000 - 35000', published_at: '2026-12-19T07:05:23.000000Z', url: 'https://www.isbul.net/is-ilani/a-1', slug: 'a-1' },
    { id: 'b', title: 'Sekreter', company: 'Y', city: 'İzmir', district: 'Konak', url: 'https://www.isbul.net/is-ilani/b-2', slug: 'b-2' },
    { id: 'c', title: 'Müşteri Temsilcisi', company: 'Z', city: null, district: null, url: 'https://www.isbul.net/is-ilani/c-3', slug: 'c-3' },
  ] });
  const cards = isbul.parseList(list, '', ctx);
  assert.deepEqual(cards.map((c) => [c.title, c.antalya, c.multiCity === true]), [['Gündüzlü Ofis Personeli', true, false], ['Sekreter', false, false], ['Müşteri Temsilcisi', true, true]]);
  assert.equal(cards[0].salary, '30.000–35.000 TL');
  const d = isbul.parseDetail(JSON.stringify({ data: { education_level: 'Lise', description: 'Tercihen İngilizce bilen. Deneyimsiz olabilir.', is_open: true, vacancy_count: 2, published_at: '2026-12-19T07:05:23Z' } }), cards[0], ctx);
  assert.deepEqual(d.facts.edu, ['lise']);
  assert.equal(d.facts.salary, '30.000–35.000 TL');
  assert.deepEqual(isbul.parseDetail(JSON.stringify({ data: { is_open: false } }), cards[0], ctx), { gone: true });
});

test('saatte24: kart ve yapısal ilan verisi', () => {
  const html = '<article class="x"><a href="/is-ilani/muhasebe-personeli/antalya/6e37cb83-c61f-44a7-adce-70bb2974cc1c"><img alt="q"/></a><p class="k">Muratpaşa, Antalya</p><a href="/is-ilani/muhasebe-personeli/antalya/6e37cb83-c61f-44a7-adce-70bb2974cc1c"><h2 class="z">Muhasebe Personeli Aranıyor!</h2></a><p class="c">Mira Dan. AŞ.</p></article>';
  const [c] = saatte24.parseList(html, '', ctx);
  assert.deepEqual([c.title, c.company, c.district, c.antalya], ['Muhasebe Personeli', 'Mira Dan. AŞ.', 'Muratpaşa', true]);
  const det = saatte24.parseDetail('<script type="application/ld+json">{"@type":"JobPosting","description":"<p>En az lise mezunu</p>","datePosted":"2026-12-02T11:38:47.000Z","validThrough":"2027-12-17","experienceRequirements":{"monthsOfExperience":12}}</script>', c, ctx);
  assert.deepEqual([det.facts.edu, det.facts.expYears, det.publishedAt], [['lise'], 1, '2026-12-02']);
});

test('memurlar: yeni liste sayfasındaki kartlar', () => {
  const html = '<article class="card"> <time class="badge" datetime="2026-12-23T14:09:00+0300">14:09</time> <div> <h3><a href="/ilan/87354/x-belediyesi-1-memur-alacak.html" title="Kepez Belediyesi 4 b&#xFC;ro personeli alacak">Kepez</a></h3> <p>Kepez. son ba&#x15F;vuru tarihi 3 &#x15E;ubat 2027.</p> </div> </article>';
  assert.deepEqual(parseCards(html, ctx), [{ no: '87354', title: 'Kepez Belediyesi 4 büro personeli alacak', url: 'https://www.memurlar.net/ilan/87354/x-belediyesi-1-memur-alacak.html', publishedAt: '2026-12-23', deadline: '2027-02-03' }]);
});

test('adalet: yalnızca lise düzeyindeki personel alım ilanları', () => {
  const row = (t, d) => `<tr><td><a href='/Home/SayfaDetay/${d}'> ${t}</a></td><td>${d}</td></tr>`;
  const html = [row('Sözleşmeli Personel Alımı İlanı [Zabıt Kâtibi, Mübaşir]', '20.12.2026'), row('2026 Yılı Sözleşmeli Mühendis Alımı İlanı', '15.12.2026'), row('Sözleşmeli Personel Alımı [Zabıt Kâtibi] Başvuru Sonuçları', '17.12.2026'), row('Sözleşmeli Zabıt Kâtibi Alımı İlanı', '6.06.2026')].join('');
  const out = parseRows(html, ctx);
  assert.equal(out.length, 1);
  assert.equal(out[0].publishedAt, '2026-12-20');
});

test('sameNotice: kişi sayısı ayırt ediciyse son gün farkı ilanı ikiye bölmez', () => {
  const kk = { title: 'Sağlık Bakanlığı – T.C. Sağlık Bakanlığı Taşra Teşkilatı Hizmet Birimlerinde İstihdam Edilmek Üzere 8.939 Sürekli İşçi Alım İlanı', deadline: '2026-12-28', headcount: 8939 };
  assert.equal(sameNotice(kk, { title: 'Sağlık Bakanlığı 8.939 İşçi Alacak', deadline: '2026-12-27' }), true);
  assert.equal(sameNotice({ title: 'Samsun Üniversitesi 3 personel alacak', deadline: '2026-12-28' }, { title: 'Samsun Üniversitesi 3 personel alacak', deadline: '2026-12-27' }), false);
});

test('centralPeriod: Kariyer Kapısı ilan türünden de anlaşılır', () => {
  assert.equal(centralPeriod('Elektrik Üretim Anonim Şirketi – Sözleşmeli Personel Alımı', 'Merkezi Yerleştirme (ÖSYM) · Başvuru başlangıcı: 17.12.2026'), 'belirsiz');
});

test('memurlar: site reddederse durulur, bir daha istek gitmez', async () => {
  const { fetchListings } = await import('../sources/memurlar.mjs');
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { pathToFileURL } = await import('node:url');
  const path = await import('node:path');
  const dir = await mkdtemp(path.join((await import('node:os')).tmpdir(), 'memurlar-'));
  const file = pathToFileURL(path.join(dir, 'memurlar.json'));
  let calls = 0;
  const fake = { ...ctx, today: '2026-12-24', fetchText: async () => { calls++; throw new Error('HTTP 403'); } };
  try {
    await assert.rejects(fetchListings(fake, file), /tarama durduruldu/);
    await assert.rejects(fetchListings({ ...fake, today: '2026-12-25' }, file), /2026-12-24 .*tarama durduruldu/);
    assert.equal(calls, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('memurlar: ilgili ilanlar bölümü ilan metnine karışmaz', async () => {
  const { articleText } = await import('../sources/memurlar.mjs');
  const { cleanText } = await import('../normalize.mjs');
  const html = '<div data-name="article"><header>Başlık</header><p>Paylaş : Memurlar.Net\'i Tercih Edilen Kaynak Olarak Ekleyin</p><p>Kurum 2 büro personeli alacak.</p><p>Haberlerimizi Google\'da Takip Edin</p><p>İlgili İlanlar 8 müfettiş yardımcısı alacak</p></article>';
  assert.equal(articleText(html, { cleanText }), 'Kurum 2 büro personeli alacak.');
});

test('rolesFromText: tabloda sayı unvandan sonra gelir, taban puan kişi sayısı sanılmaz', () => {
  const roles = rolesFromText('Kültür Bakanlığı 15 Personel Alacak', 'Pozisyon Kontenjan Mezuniyet KPSS Mimar 1 Lisans 70 Mimar 1 Lisans KPSS yok Avukat 1 Lisans 70 Büro Görevlisi 3 Ön lisans 70 Şoför 1 Lise 60 Aşçı 1 Lise 60');
  const by = Object.fromEntries(roles.map((r) => [r.name, r.count]));
  assert.equal(by['Mimar'], 2);
  assert.equal(by['Büro Görevlisi'], 3);
  assert.equal(by['Şoför'], 1);
  assert.equal(by['Aşçı'], 1);
});

test('plausibleCounts: toplamla çelişen sayılar gösterilmez', () => {
  assert.deepEqual(plausibleCounts([{ name: 'Temizlik', count: 1 }, { name: 'Güvenlik', count: 2 }], 8939).map((r) => r.count), [null, null]);
  assert.deepEqual(plausibleCounts([{ name: 'Büro', count: 70 }], 15).map((r) => r.count), [null]);
  assert.deepEqual(plausibleCounts([{ name: 'Büro', count: 3 }], 15).map((r) => r.count), [3]);
});

test('locate: bakanlığa bağlı ama tek ildeki kurum başka il sayılır', () => {
  const l = { title: 'Kültür Bakanlığı 15 Personel Alacak', body: "Kapadokya Alan Başkanlığı, Nevşehir'de bulunan birimlerinde istihdam etmek üzere 15 personel alacak." };
  assert.deepEqual(locate(l, profile), { scope: 'diger', cities: ['Nevşehir'], note: null });
  assert.equal(locate({ title: 'Sağlık Bakanlığı 100 İşçi Alacak', body: "Ankara'da bulunan merkez ve taşra teşkilatı birimlerinde istihdam edilmek üzere" }, profile).scope, 'ulusal');
});

test('sameNotice: bakanlık adıyla yazılan bağlı kurum aynı ilandır', () => {
  assert.ok(sameNotice(
    { title: 'Kültür ve Turizm Bakanlığı Devlet Tiyatroları Genel Müdürlüğünden Sözleşmeli Personel Alım İlanı', deadline: null },
    { title: 'Devlet Tiyatroları Genel Müdürlüğü 4/B Sözleşmeli Personel Alımı İlanı', deadline: '2027-01-04', headcount: 3 }));
});
