import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importance, isCleaning } from '../onem.mjs';
import { evaluate, locate } from '../match.mjs';
import { buildDigest } from '../notify.mjs';

const P = { puanTuru: 'P94', puan: 76, iller: ['Antalya'], belgeler: ['klavye'] };
const TODAY = '2026-12-24';
const run = (x) => {
  const item = { tier: 'resmi', deadline: '2027-01-15', summary: '', body: '', institution: '', ...x };
  const loc = locate(item, P);
  const r = evaluate({ ...item, scope: loc.scope, cities: loc.cities, locationNote: loc.note }, P, TODAY);
  return { level: r.match.level, imp: importance({ title: item.title, tier: item.tier, roles: item.roles || [], scope: loc.scope, locationNote: loc.note, level: r.match.level }, r.criteria, P) };
};
const role = (name, o = {}) => ({ name, fit: 'acik', level: 'lise', local: 1, places: ['Antalya'], ...o });

test('kâtiplik: Türkiye geneli Adalet Bakanlığı alımı karta girer', () => {
  const { imp } = run({
    title: 'Adalet Bakanlığı – Sözleşmeli Zabıt Kâtibi Alım İlanı', institution: 'Adalet Bakanlığı',
    body: 'Adalet Bakanlığı taşra teşkilatında istihdam edilmek üzere sözleşmeli zabıt kâtibi alınacaktır. En az lise veya dengi okul mezunu olmak, KPSS P94 puan türünden en az 70 puan almış olmak, klavye uygulama sınavında başarılı olmak.',
  });
  assert.deepEqual([imp?.kind, imp?.rank], ['katip', 1]);
  assert.match(imp.roles[0], /Kâtib/);
});

test('kâtiplik: Antalya kadrosu Türkiye genelinden, kâtiplik de öteki alımlardan önce gelir', () => {
  const a = run({ title: 'Antalya Adliyesi Zabıt Kâtibi Alımı', institution: 'Adalet Bakanlığı', body: 'Lise mezunu, KPSS P94 en az 70 puan. Klavye uygulama sınavı yapılacaktır.' }).imp;
  const b = run({ title: 'Akdeniz Üniversitesi Sözleşmeli Personel Alımı (Antalya)', body: 'KPSS P94 lise', roles: [role('Büro Personeli', { fit: 'hedef' })] }).imp;
  assert.deepEqual([a.kind, a.rank, b.kind, b.rank], ['katip', 0, 'kpss', 2]);
});

test('kâtiplik: başka ildeki ya da Antalya kontenjanı olmayan kâtip kadrosu girmez', () => {
  assert.equal(run({ title: 'Kayseri Adliyesi Zabıt Kâtibi Alımı', body: 'Lise mezunu, KPSS P94' }).imp, null);
  assert.equal(run({ title: 'Bakanlık Sözleşmeli Personel Alımı', institution: 'Tarım Bakanlığı', body: 'KPSS P94 lise', roles: [role('Zabıt Kâtibi', { local: null, places: ['Ankara'] }), role('Destek Personeli (Temizlik)')] }).imp, null);
});

test('temizlik: yalnızca hizmetli ya da temizlik kadrosu olan Antalya KPSS alımı girmez', () => {
  for (const name of ['Destek Personeli (temizlik) · DSİ', 'Hizmetli', 'Temizlik Görevlisi', 'Destek Personeli', 'Destek Personeli (Kadın)']) {
    assert.equal(isCleaning(name), true, name);
    assert.equal(run({ title: 'Kurum Sözleşmeli Personel Alımı', institution: 'DSİ Genel Müdürlüğü', body: 'KPSS P94 lise', roles: [role(name)] }).imp, null, name);
  }
  assert.equal(isCleaning('Destek Personeli (Aşçı)'), false);
});

test('temizlikle birlikte başka kadro varsa kartta yalnızca öteki kadro yazar', () => {
  const { imp } = run({ title: 'Kurum Sözleşmeli Personel Alımı', institution: 'DSİ Genel Müdürlüğü', body: 'KPSS P94 lise', roles: [role('Destek Personeli (Temizlik)'), role('Büro Personeli', { fit: 'hedef' }), role('Mühendis', { fit: 'kapali', level: 'lisans' })] });
  assert.deepEqual(imp, { kind: 'kpss', rank: 2, roles: ['Büro Personeli'] });
});

test('ehliyet isteyen şoför kadrosu ve KPSS aranmayan alım girmez', () => {
  assert.equal(run({ title: 'Kurum Sözleşmeli Personel Alımı', institution: 'DSİ Genel Müdürlüğü', body: 'KPSS P94 lise', roles: [role('Destek Personeli (Şoför)')] }).imp, null);
  assert.equal(run({ title: 'Antalya Kepez SYDV Büro Görevlisi Alımı', body: 'Lise mezunu. KPSS şartı aranmaz.' }).imp, null);
  assert.equal(run({ title: 'Antalya Demre 1 Sürekli İşçi Alımı', body: 'Lise mezunu işçi' }).imp, null);
});

test('haber metninde Antalya geçmesi yetmez', () => {
  assert.equal(run({ tier: 'haber', title: 'TEİAŞ KPSS 2026/2 ile 174 Memur Alımı Yapacak', body: 'Lise mezunu memur. Ankara, Antalya, İzmir' }).imp, null);
});

test('bildirimde önemli ilan başa geçer', () => {
  const L = (o) => ({ id: o.title, sector: 'kamu', scope: 'ulusal', match: { level: 'incele', score: 50 }, deadline: null, notified: false, roles: [], ...o });
  const d = buildDigest([
    ...[1, 2, 3, 4, 5, 6].map((n) => L({ title: `Özel ${n}`, sector: 'ozel', match: { level: 'uygun', score: 90 } })),
    L({ title: 'Zabıt Kâtibi Alımı', important: { kind: 'katip', rank: 1, roles: ['Zabıt Kâtibi'] } }),
  ], TODAY, { notifyWhenEmpty: false, site: 'https://ornek.test/' });
  assert.match(d.title, /^Kâtiplik alımı çıktı · 6 yeni uygun ilan/);
  assert.match(d.message.split('\n')[0], /Zabıt Kâtibi Alımı/);
  assert.ok(d.click.includes('#ilan/Zab'));
  assert.equal(d.message.match(/Zabıt Kâtibi Alımı/g).length, 1);
});
