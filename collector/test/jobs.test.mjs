// Özel sektör: sınıflandırma, şart çıkarımı, değerlendirme ve site okuyucuları.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, familyOf, relDate, analyzeText, eduLevels, expField, evaluateJob } from '../jobs.mjs';
import { readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { pipeText, jobPosting, nearDeadline, collectJobs } from '../sources/ozel.mjs';
import { cleanText, fold, parseTrDate } from '../normalize.mjs';
import * as isinolsun from '../sources/isinolsun.mjs';
import * as secretcv from '../sources/secretcv.mjs';
import * as elemannet from '../sources/elemannet.mjs';
import * as elemanonline from '../sources/elemanonline.mjs';

const TODAY = '2026-12-12';
const ctx = { cleanText, fold, parseTrDate, today: TODAY };
const profile = { iller: ['Antalya'], belgeler: ['klavye'] };
const fam = (title) => classify(title)?.family.id ?? null;

test('classify: başlığı iş alanına yerleştirir', () => {
  assert.equal(fam('Yönetici Asistanı'), 'asistan');
  assert.equal(fam('Genel Müdür Asistanı'), 'asistan');
  assert.equal(fam('Ofis Müdürü Asistanı'), 'asistan');
  assert.equal(fam('Ofis Elemanı'), 'ofis');
  assert.equal(fam('Büro Personeli'), 'ofis');
  assert.equal(fam('Avukat Katibi'), 'ofis');
  assert.equal(fam('Ön Muhasebe Elemanı'), 'muhasebe');
  assert.equal(fam('Muhasebe Asistanı'), 'muhasebe');
  assert.equal(fam('Tıbbi Sekreter'), 'saglik');
  assert.equal(fam('Hasta Kabul Personeli'), 'saglik');
  assert.equal(fam('Resepsiyonist'), 'resepsiyon');
  assert.equal(fam('Banko Elemanı'), 'resepsiyon');
  assert.equal(fam('Çağrı Merkezi Müşteri Temsilcisi'), 'musteri');
  assert.equal(fam('İnsan Kaynakları Asistanı'), 'ik');
  assert.equal(fam('Veri Giriş Elemanı'), 'operasyon');
});

test('classify: hedef dışı, engelli kadrosu ve yönetici unvanlarını eler', () => {
  for (const title of [
    'Muhasebe Müdürü', 'Mağaza Müdürü', 'Satış Danışmanı', 'Satış Asistanı', 'Ofisboy', 'Kat Hizmetleri Asistanı',
    'Diş Hekimi Asistanı', 'Proje Yönetimi Stajyeri', 'Backoffice Elemanı/ Engelli/ Antalya', 'Kurye', 'Gıda Mühendisi',
    'Antalya Teknik Servis Teknoloji Asistanı', 'Banka Şube Asistanı', 'Kıdemli Muhasebe Uzmanı', 'Genel Başvuru',
  ]) assert.equal(classify(title), null, title);
});

test('classify: uzman/sorumlu unvanı temkinli işaretlenir', () => {
  assert.equal(classify('Muhasebe Uzmanı').cautious, true);
  assert.equal(classify('İnsan Kaynakları Uzman Yardımcısı').cautious, false);
  assert.equal(classify('Muhasebe Elemanı').cautious, false);
});

test('familyOf: kamu ilanlarını da iş alanına bağlar', () => {
  assert.equal(familyOf('Adalet Bakanlığı zabıt katibi alımı'), 'ofis');
  assert.equal(familyOf('Tıbbi sekreter alınacak'), 'saglik');
  assert.equal(familyOf('Sürekli işçi alımı temizlik görevlisi'), null);
});

test('relDate: kartlardaki göreli tarihleri çözer', () => {
  assert.deepEqual(relDate('25 gün', TODAY), { publishedAt: '2026-11-17', deadline: null });
  assert.deepEqual(relDate('15+ gün', TODAY), { publishedAt: '2026-11-27', deadline: null, capped: true });
  assert.deepEqual(relDate('1 gün önce', TODAY), { publishedAt: '2026-12-11', deadline: null });
  assert.deepEqual(relDate('1 ay 15 gün önce', TODAY), { publishedAt: '2026-10-28', deadline: null });
  assert.deepEqual(relDate('Yeni', TODAY), { publishedAt: TODAY, deadline: null });
  assert.deepEqual(relDate('Son gün', TODAY), { publishedAt: null, deadline: TODAY });
  assert.deepEqual(relDate('', TODAY), { publishedAt: null, deadline: null });
});

test('analyzeText: öğrenim şartı ile tercihi ayırır', () => {
  const must = analyzeText('En az lise mezunu, MS Office programlarını kullanabilen çalışma arkadaşı arıyoruz.');
  assert.deepEqual(must.edu, ['lise']);
  assert.equal(must.eduPref, false);

  const pref = analyzeText('Lise mezunu | Tercihen üniversitelerin ilgili bölümlerinden mezun | Ofis programlarına hâkim');
  assert.deepEqual(pref.edu, ['lise']);
  assert.equal(pref.eduPref, true);

  const uni = analyzeText('Üniversitelerin işletme, iktisat bölümlerinden mezun, en az 3 yıl deneyimli.');
  assert.deepEqual(uni.edu, ['lisans']);
  assert.equal(uni.exp, 'var');
  assert.equal(uni.expYears, 3);

  assert.deepEqual(analyzeText('Ön lisans mezunu olmak.').edu, ['onlisans']);
  assert.equal(analyzeText('Güler yüzlü, iletişimi güçlü ekip arkadaşı.').edu, null);
});

test('analyzeText: deneyim, dil, yaş ve diğer şartlar', () => {
  assert.equal(analyzeText('Deneyimsiz adaylar yetiştirilmek üzere alınacaktır.').exp, 'yok');
  assert.equal(analyzeText('Alanında deneyimli muhasebe elemanı.').exp, 'var');
  const lang = analyzeText('İyi derecede İngilizce bilen | Tercihen Rusça bilen | 22 - 35 yaş arası | B sınıfı ehliyet sahibi');
  assert.deepEqual(lang.lang, ['İngilizce']);
  assert.deepEqual(lang.langPref, ['Rusça']);
  assert.deepEqual(lang.age, [22, 35]);
  assert.equal(lang.driving, true);
  assert.equal(analyzeText('Bay eleman aranıyor.').male, true);
  assert.equal(analyzeText('Bay / bayan eleman aranıyor.').male, false);
  assert.equal(analyzeText('Büro yönetimi bölümü mezunu.').office, true);
});

test('eduLevels ve expField: yapısal alanlar', () => {
  assert.deepEqual(eduLevels('Lise(Mezun), Ön Lisans(Mezun)'), ['lise', 'onlisans']);
  assert.deepEqual(eduLevels('Üniversite(Mezun), Yüksek Lisans(Mezun)'), ['lisans']);
  assert.equal(eduLevels(''), null);
  assert.deepEqual(expField('Tecrübeli / Tecrübesiz'), { exp: 'yok', expYears: null });
  assert.deepEqual(expField('En az 2 yıl tecrübeli'), { exp: 'var', expYears: 2 });
  assert.deepEqual(expField('Tecrübeli'), { exp: 'var', expYears: null });
});

test('evaluateJob: şartı tutan ilan uygun, şart bilinmiyorsa incele', () => {
  const ok = evaluateJob({ title: 'Ofis Elemanı', facts: { edu: ['lise', 'onlisans'], exp: 'yok', district: 'Muratpaşa', detail: true }, publishedAt: '2026-12-11' }, profile, TODAY);
  assert.equal(ok.match.level, 'uygun');
  assert.equal(ok.family, 'ofis');
  assert.ok(ok.match.reasons.some((r) => /Muratpaşa/.test(r)));
  assert.ok(ok.tags.includes('Lise'));

  const open = evaluateJob({ title: 'Ön Muhasebe Elemanı', facts: { detail: true } }, profile, TODAY);
  assert.equal(open.match.level, 'uygun');

  const unread = evaluateJob({ title: 'Ofis Elemanı', facts: {} }, profile, TODAY);
  assert.equal(unread.match.level, 'incele');
  assert.ok(unread.match.score < ok.match.score);
});

test('evaluateJob: deneyim, dil ve uzman unvanı incele; üniversite şartı uygun değil', () => {
  const exp = evaluateJob({ title: 'Muhasebe Elemanı', facts: { edu: ['lise'], exp: 'var', expYears: 2, detail: true } }, profile, TODAY);
  assert.equal(exp.match.level, 'incele');
  assert.ok(exp.match.warnings.some((w) => /2 yıl/.test(w)));

  const lang = evaluateJob({ title: 'Resepsiyonist', facts: { edu: ['lise'], lang: ['İngilizce'], detail: true } }, profile, TODAY);
  assert.equal(lang.match.level, 'incele');

  const senior = evaluateJob({ title: 'Muhasebe Uzmanı', facts: { edu: ['lise'], detail: true } }, profile, TODAY);
  assert.equal(senior.match.level, 'incele');

  const uni = evaluateJob({ title: 'Yönetici Asistanı', facts: { edu: ['lisans'], detail: true } }, profile, TODAY);
  assert.equal(uni.match.level, 'uygun_degil');

  const other = evaluateJob({ title: 'Satış Danışmanı', facts: { detail: true } }, profile, TODAY);
  assert.equal(other.match.level, 'uygun_degil');
  assert.equal(other.family, null);
});

test('evaluateJob: yaş aralığı ve tercih notu uygunluğu bozmaz', () => {
  const r = evaluateJob({ title: 'Sekreter', facts: { edu: ['lise'], eduPref: true, age: [20, 35], langPref: ['İngilizce'], detail: true } }, profile, TODAY);
  assert.equal(r.match.level, 'uygun');
  assert.equal(r.match.warnings.length, 3);
});

test('ozel: pipeText, jobPosting ve nearDeadline', () => {
  assert.equal(pipeText('<div><b>Eğitim Seviyesi</b><span>Lise&nbsp;(Mezun)</span></div><script>x()</script>'), '|Eğitim Seviyesi|Lise (Mezun)|');
  const job = jobPosting('<script type="application/ld+json">{"@type":"JobPosting","datePosted":"2026-12-09","validThrough":"2026-12-18"}</script>');
  assert.equal(job.datePosted, '2026-12-09');
  assert.equal(jobPosting('<p>yok</p>'), null);
  assert.equal(nearDeadline('2026-12-18', TODAY, ctx), '2026-12-18');
  assert.equal(nearDeadline('2027-02-10', TODAY, ctx), null);
  assert.equal(nearDeadline('2026-12-01', TODAY, ctx), null);
});

test('isinolsun: ilan kartlarını okur', () => {
  const html = '<article data-job-id="AB12CD34EF56GH78" class="x"><a href="/is-ilani/muhasebe-elemani-0iojAB12CD34EF56GH78" title="Muhasebe Elemanı-Örnek" data-job-link="">Muhasebe Elemanı</a><p class="y" data-preview="company"><em class="r">4.3</em><!-- -->ÖRNEK LTD. ŞTİ.</p><p title="Aksu, Antalya" data-preview="address" data-city="Antalya">Aksu, Antalya</p><span data-card-status="true" class="z">15+ gün</span></article>';
  const [card] = isinolsun.parseList(html, '', ctx);
  assert.equal(card.key, 'AB12CD34EF56GH78');
  assert.equal(card.title, 'Muhasebe Elemanı');
  assert.equal(card.company, 'ÖRNEK LTD. ŞTİ.');
  assert.equal(card.district, 'Aksu');
  assert.equal(card.antalya, true);
  assert.equal(card.dateText, '15+ gün');
  assert.deepEqual(isinolsun.parseList('<div>Sonuç bulunamadı</div>', '', ctx), []);
});

test('secretcv: başka illerin ilanlarını ayırır', () => {
  const html = `
  <a data-link-tooltip data-job-detail-link href="https://www.secretcv.com/ornek/muhasebe-elemani-is-ilanlari-123456" title="x" class="title lh-title "> Muhasebe Elemanı </a> <a data-company-link href="#" class="company "> Örnek A.Ş. </a> <span class="city d-grid "> <span> <i class="bi bi-geo-alt-fill"></i> Antalya </span> <i class="bi bi-building"></i> Kepez <small class="x"> İlan Tarihi: 2 gün önce </small></span>
  <a data-link-tooltip data-job-detail-link href="https://www.secretcv.com/baska/sekreter-is-ilanlari-654321" title="x" class="title lh-title "> Sekreter </a> <a data-company-link href="#" class="company "> Başka Ltd. </a> <span class="city d-grid "> <span> <i class="bi bi-geo-alt-fill"></i> İzmir </span> <small class="x"> İlan Tarihi: 1 gün önce </small></span>`;
  const cards = secretcv.parseList(html, '', ctx);
  assert.equal(cards.length, 2);
  assert.deepEqual([cards[0].key, cards[0].title, cards[0].company, cards[0].antalya, cards[0].district, cards[0].dateText], ['123456', 'Muhasebe Elemanı', 'Örnek A.Ş.', true, 'Kepez', '2 gün önce']);
  assert.equal(cards[1].antalya, false);
});

test('elemannet: kart ve ilan sayfası', () => {
  const list = '<div class="c-box__body ilan_listeleme_bol " id="ilan_id_4810484"> <a href="https://www.eleman.net/is-ilani/on-muhasebe-elemani-i4810484" title="x" target="_blank"> <h3 class="c-showcase-box__title">Ön Muhasebe Elemanı <div class="ilantik-grubu"></div> </h3> <span class="c-showcase-box__subtitle"> <i class="hgi hgi-stroke hgi-corporate"></i> Örnek Kırtasiye <br> <i class="hgi hgi-stroke hgi-location-01"></i> Antalya - Muratpaşa </span> </a></div>';
  const [card] = elemannet.parseList(list, '', ctx);
  assert.deepEqual([card.key, card.title, card.company, card.antalya, card.district], ['4810484', 'Ön Muhasebe Elemanı', 'Örnek Kırtasiye', true, 'Muratpaşa']);

  const detail = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"JobPosting","datePosted":"2026-12-09 09:07:26","validThrough":"2026-12-18","employmentType":"Tam Zamanlı","description":"Lise mezunu&lt;br&gt;Tercihen ön lisans mezunu&lt;br&gt;En az 1 yıl deneyimli"}</script><div><span>Kadın veya Erkek</span><span>18 - 40 arası</span></div>';
  const d = elemannet.parseDetail(detail, card, ctx);
  assert.equal(d.publishedAt, '2026-12-09');
  assert.equal(d.deadline, '2026-12-18');
  assert.deepEqual(d.facts.edu, ['lise']);
  assert.equal(d.facts.eduPref, true);
  assert.equal(d.facts.expYears, 1);
  assert.deepEqual(d.facts.age, [18, 40]);
  assert.equal(d.facts.male, false);
});

// Site otomatik isteği reddederse tarama kalıcı olarak durmalı (engel aşılmaya çalışılmaz)
const fakeSource = (id, error) => {
  const state = { calls: 0, file: new URL(`../cache/${id}.json`, import.meta.url) };
  state.ctx = { ...ctx, fetchText: async () => { state.calls++; throw new Error(error); } };
  state.def = { id, pages: ['https://ornek.test/a', 'https://ornek.test/b', 'https://ornek.test/c'], parseList: () => [], parseDetail: () => null, gapMs: 0 };
  return state;
};

test('collectJobs: site isteği reddederse işaret koyar ve bir daha istek göndermez', async () => {
  const s = fakeSource('_test-ret', 'HTTP 403');
  await rm(s.file, { force: true });
  try {
    await assert.rejects(collectJobs(s.ctx, s.def), /HTTP 403/);
    assert.equal(s.calls, 1, 'ilk retten sonra durmalı');
    assert.equal(JSON.parse(await readFile(s.file, 'utf8')).refused, TODAY);
    await assert.rejects(collectJobs(s.ctx, s.def), /tarama durduruldu/);
    assert.equal(s.calls, 1, 'işaret varken istek gönderilmemeli');
  } finally {
    await rm(s.file, { force: true });
  }
});

test('collectJobs: geçici hata kalıcı durdurmaz', async () => {
  for (const [error, calls] of [['HTTP 503', 1], ['Zaman aşımı (20 sn)', 2]]) {
    const s = fakeSource('_test-gecici', error);
    await rm(s.file, { force: true });
    await assert.rejects(collectJobs(s.ctx, s.def));
    assert.equal(s.calls, calls, error);
    assert.equal(existsSync(s.file), false, `${error}: işaret yazılmamalı`);
  }
});

test('home ofis: ayrı kategori, şehir aranmaz, yabancı dil isteyen alınmaz', () => {
  const profile = { iller: ['Antalya'], belgeler: [] };
  const base = { publishedAt: TODAY, deadline: null, facts: { detail: true, edu: ['lise'], lang: [], langPref: [] } };
  const ok = evaluateJob({ ...base, title: 'Home Office Müşteri Temsilcisi', facts: { ...base.facts, remote: true, local: false } }, profile, TODAY);
  assert.equal(ok.family, 'evden');
  assert.equal(ok.match.level, 'uygun');
  assert.ok(ok.match.warnings.some((w) => /başka bir şehirden/.test(w)));
  // Başlıktan da anlaşılır (önbellekteki eski kayıtlar)
  assert.equal(evaluateJob({ ...base, title: 'Çağrı Merkezi Müşteri Temsilcisi (Uzaktan)' }, profile, TODAY).family, 'evden');
  // Yabancı dil: başlıkta ya da şartlarda
  assert.equal(evaluateJob({ ...base, title: 'Almanca Bilen Müşteri Temsilcisi - Home Office' }, profile, TODAY).match.level, 'uygun_degil');
  assert.equal(evaluateJob({ ...base, title: 'Flemenkçe / Hollandaca Bilen Müşteri Temsilcisi', facts: { ...base.facts, remote: true } }, profile, TODAY).match.level, 'uygun_degil');
  assert.equal(evaluateJob({ ...base, title: 'Müşteri Temsilcisi (Evden Çalışma)', facts: { ...base.facts, lang: ['İngilizce'] } }, profile, TODAY).match.level, 'uygun_degil');
  // İş yerindeki ilanda dil şartı eskisi gibi "incele"
  const yerinde = evaluateJob({ ...base, title: 'Resepsiyonist', facts: { ...base.facts, lang: ['İngilizce'] } }, profile, TODAY);
  assert.equal(yerinde.match.level, 'incele');
  assert.equal(yerinde.family, 'resepsiyon');
  assert.equal(classify('Home Office Yazılım Geliştirici'), null);
});

test('elemanonline: liste ve ilan sayfası', () => {
  const page = (props) => `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: props } })}</script></html>`;
  const job = (o) => ({ _id: '6b23', slug: '/is-ilani/on-muhasebe-personeli/6b23', position: 'Ön Muhasebe Personeli ', workingTypeText: 'Tam Zamanlı', publishDate: '2026-12-17T14:22:32.986Z', salary: null, location: [{ provinceText: 'Antalya', townText: 'Kepez' }], company: { title: 'Örnek Ltd. Şti. ' }, ...o });
  const cards = elemanonline.parseList(page({ jobs: { jobs: [job({}), job({ _id: 'b', location: [{ provinceText: 'Türkiye Geneli', townText: 'Türkiye Geneli' }], salary: 60000 }), job({ _id: 'c', location: [{ provinceText: 'İzmir', townText: 'Bornova' }] })] } }), '', ctx);
  assert.deepEqual([cards[0].title, cards[0].company, cards[0].district, cards[0].antalya, cards[0].multiCity, cards[0].publishedAt], ['Ön Muhasebe Personeli', 'Örnek Ltd. Şti.', 'Kepez', true, false, '2026-12-17']);
  assert.deepEqual([cards[1].antalya, cards[1].multiCity, cards[1].district, cards[1].salary], [true, true, null, '60.000 TL']);
  assert.equal(cards[2].antalya, false);
  const d = elemanonline.parseDetail(page({ job: { ...job({}), status: 'APPROVE', content: 'Genel Nitelikler\nEn az Lise mezunu\nEn az 3, en fazla 5 yıl deneyim', genderText: 'Erkek' } }), cards[0], ctx);
  assert.ok(d.facts.edu.includes('lise'));
  assert.equal(d.facts.male, true);
  assert.equal(elemanonline.parseDetail(page({ job: null }), cards[0], ctx).gone, true);
  assert.equal(elemanonline.parseDetail('<html></html>', cards[0], ctx), null);
  assert.deepEqual(elemanonline.parseList('<html></html>', '', ctx), []);
});

test('deneyim: yıl aralığı ve "öğrenmeye açık" doğru okunur', () => {
  const exp = (s) => { const f = analyzeText(s); return [f.exp, f.expYears]; };
  assert.deepEqual(exp('En az 3, en fazla 5 yıl Ön Muhasebe Elemanı pozisyonunda deneyim'), ['var', 3]);
  assert.deepEqual(exp('Tecrübeli veya öğrenmeye açık'), ['yok', null]);
  assert.deepEqual(exp('En az 2-5 yıl deneyimli'), ['var', 2]);
  assert.deepEqual(exp('Tercihen döviz bürosu, banka veya benzer alanlarda deneyimli'), [null, null]);
});
