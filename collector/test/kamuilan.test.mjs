import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../normalize.mjs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseList, dateRange, fetchListings } from '../sources/kamuilan.mjs';
import { coveredBy } from '../olay.mjs';
import { health } from '../durum.mjs';

const ctx = { ...N, today: '2026-12-24' };
const card = (inst, what, date, kod = 'A%2bB') => `<li><a href='ilanDetay.aspx?kod=${kod}' class='xx' target='_blank'><div class='avatar'><img src='./x.png'/></div><h5><span class ='black'>${inst}</span></br><span class='patrol'> ${what}</span></br><span class='h5date' >${date}</span></h5></a></li>`;

test('kamuilan: tarih aralığında yıl doğru yerleştirilir', () => {
  assert.deepEqual(dateRange('28 Aralık - 15 Ocak', ctx), { start: '2026-12-28', end: '2027-01-15' });
  assert.deepEqual(dateRange('21 Aralık - 25 Aralık', ctx), { start: '2026-12-21', end: '2026-12-25' });
  assert.deepEqual(dateRange('28 Aralık - 15 Ocak', { ...ctx, today: '2027-01-03' }), { start: '2026-12-28', end: '2027-01-15' });
  assert.deepEqual(dateRange('1 Mart - 12 Mart', ctx), { start: '2027-03-01', end: '2027-03-12' });
  assert.equal(dateRange('yakında', ctx), null);
});

test('kamuilan: liste okunur; yinelenen, süresi geçen ve lise mezununa kapalı meslek ilanları alınmaz', () => {
  const html = [
    card('AKDENİZ ÜNİVERSİTESİ', '40 SÖZLEŞMELİ PERSONEL ALACAK', '24 Aralık - 7 Ocak'),
    card('AKDENİZ ÜNİVERSİTESİ', '40 SÖZLEŞMELİ PERSONEL ALACAK', '24 Aralık - 7 Ocak', 'BASKA'),
    card('SAĞLIK BAKANLIĞI', '8939 SüREKLİ İŞÇİ ALACAK', '22 Aralık - 28 Aralık'),
    card('VAKIFLAR GENEL MÜDÜRLÜĞÜ', '8 MÜFETTİŞ YARDIMCISI ALACAK', '28 Aralık - 15 Ocak'),
    card('EGE ÜNİVERSİTESİ', '5 SÖZLEŞMELİ PERSONEL ALACAK', '10 Aralık - 23 Aralık'),
  ].join('');
  const list = parseList(html, ctx);
  assert.deepEqual(list.map((l) => [l.title, l.deadline, l.headcount]), [
    ['Akdeniz Üniversitesi 40 Sözleşmeli Personel Alacak', '2027-01-07', 40],
    ['Sağlık Bakanlığı 8939 Sürekli İşçi Alacak', '2026-12-28', 8939],
  ]);
  assert.equal(new Set(list.map((l) => l.idKey)).size, 2);
});

test('kamuilan: ayrıntılı kaynakta olan ilan yinelenmez, daha büyük ayrı alım gizlenmez', () => {
  const known = { title: 'Kıyı Emniyeti Genel Müdürlüğü – Personel Alım İlanı (12 Kişilik)', deadline: '2026-12-25', headcount: 12 };
  const item = (title, deadline, headcount) => ({ title, deadline, headcount });
  assert.equal(coveredBy(known, item('Kıyı Emniyeti Genel Müdürlüğü 10 Sürekli İşçi Alacak', '2026-12-25', 10)), true);
  assert.equal(coveredBy(known, item('Kıyı Emniyeti Genel Müdürlüğü 40 Sözleşmeli Personel Alacak', '2026-12-25', 40)), false);
  assert.equal(coveredBy(known, item('Kıyı Emniyeti Genel Müdürlüğü 10 Sürekli İşçi Alacak', '2027-01-05', 10)), false);
  assert.equal(coveredBy(known, item('Akdeniz Üniversitesi 10 Sürekli İşçi Alacak', '2026-12-25', 10)), false);
});

test('kaynak durumu: günlük kayıt taze, eskiyen kayıt "son kayıt kullanıldı" görünür', () => {
  const kk = { id: 'kariyerkapisi', name: 'Kariyer Kapısı', homepage: 'x', cacheDays: 1 };
  const state = (cachedAt, source = kk) => health(source, null, '2026-12-24', { count: 5, cachedAt }).state;
  assert.equal(state('2026-12-24'), 'ok');
  assert.equal(state('2026-12-23'), 'ok');
  assert.equal(state('2026-12-22'), 'onbellek');
  assert.equal(state('2026-12-24', { ...kk, cacheDays: undefined }), 'onbellek');
  assert.equal(state(null), 'ok');
  assert.equal(health(kk, { failDays: 2, checked: '2026-12-23', lastOk: '2026-12-21' }, '2026-12-24', { error: 'HTTP 500' }).failDays, 3);
});

test('kamuilan: ev bilgisayarı okur ve kaydeder, GitHub istek göndermeden kaydı kullanır, ret kalıcıdır', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'kamuilan-'));
  const cacheUrl = pathToFileURL(path.join(dir, 'k.json'));
  const html = card('AKDENİZ ÜNİVERSİTESİ', '40 SÖZLEŞMELİ PERSONEL ALACAK', '24 Aralık - 7 Ocak');
  let calls = 0;
  const run = (answer, remote, today = '2026-12-24') => fetchListings({ ...ctx, today, fetchText: async () => { calls++; if (answer instanceof Error) throw answer; return answer; } }, { cacheUrl, remote });
  const saved = async () => JSON.parse(await readFile(cacheUrl, 'utf8'));
  try {
    await assert.rejects(run(html, true), /kayıt yok/); // GitHub, kayıt gelmeden
    assert.equal(calls, 0);
    assert.equal((await run(html, false)).length, 1);
    const cached = await run(html, true, '2026-12-25');
    assert.deepEqual([calls, cached.length, cached.cachedAt], [1, 1, '2026-12-24']);
    assert.equal((await run(html, true, '2027-01-08')).length, 0); // süresi dolan ilan kayıttan gelmez
    // Geçici hata ve boş sayfa eldeki kaydı bozmaz
    assert.equal((await run(new Error('HTTP 503'), false)).cachedAt, '2026-12-24');
    assert.equal((await run('<html></html>', false)).length, 1);
    assert.equal((await saved()).items.length, 1);
    await assert.rejects(run(new Error('HTTP 403'), false), /tarama durduruldu/);
    assert.equal((await saved()).refused, '2026-12-24');
    const before = calls;
    await assert.rejects(run(html, false), /tarama durduruldu/);
    await assert.rejects(run(html, true), /tarama durduruldu/);
    assert.equal(calls, before);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
