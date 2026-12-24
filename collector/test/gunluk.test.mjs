import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, needsHomeTrigger } from '../gunluk.mjs';
import { buildDigest, wasNotified } from '../notify.mjs';

// Türkiye saati = UTC+3
const at = (iso) => new Date(iso);
const SABAH = at('2026-12-13T07:47:00Z'); // 10:47
const GECE = at('2026-12-12T23:22:30Z'); // 13 Aralık 02:22 — 12 Aralık'ın 15,5 saat geciken tetiği

// Son taramanın üzerinden geçen süre (saat) → generatedAt
const once = (now, saat) => new Date(now.getTime() - saat * 3600e3).toISOString();
const karar = (o) => { const d = decide(o); return [d.scan, d.notify]; };

test('zamanlanmış tetik: bildirim saatinde ilk gelen tarar ve bildirir (veri taze olsa da)', () => {
  const now = at('2026-12-14T08:37:00Z'); // 11:37
  assert.deepEqual(karar({ event: 'schedule', now, digestDate: '2026-12-13', lastScan: once(now, 1) }), [true, true]);
});

test('zamanlanmış tetik: gece gelen gecikmiş tetik bildirim göndermez ama bayat veriyi tazeler', () => {
  // 13 Aralık'ın gündüz tetikleri 14 Aralık 02.08 ve 04.55'te geldi; veri 23 saatlikti, yine de taranmadı
  const now = at('2026-12-13T23:08:01Z');
  assert.deepEqual(karar({ event: 'schedule', now, digestDate: null, lastScan: '2026-12-13T02:39:53.212Z' }), [true, false]);
  assert.deepEqual(karar({ event: 'schedule', now: GECE, digestDate: '2026-12-11', lastScan: once(GECE, 7) }), [true, false]);
  // Veri tazeyse gece tetiği hiçbir şey yapmaz
  assert.deepEqual(karar({ event: 'schedule', now: GECE, digestDate: '2026-12-11', lastScan: once(GECE, 2) }), [false, false]);
});

test('zamanlanmış tetik: son tarama bilinmiyorsa veri bayat sayılır', () => {
  assert.deepEqual(karar({ event: 'schedule', now: GECE, digestDate: null }), [true, false]);
  assert.deepEqual(karar({ event: 'schedule', now: GECE, digestDate: null, lastScan: 'bozuk' }), [true, false]);
});

test('zamanlanmış tetik: 11.00 öncesinde bildirimi üstlenmez (10.15 ev görevi öncelikli)', () => {
  const now = at('2026-12-14T07:37:00Z'); // 10:37
  assert.deepEqual(karar({ event: 'schedule', now, digestDate: '2026-12-13', lastScan: once(now, 1) }), [false, false]);
  assert.deepEqual(karar({ event: 'schedule', now, digestDate: '2026-12-13', lastScan: once(now, 7) }), [true, false]);
});

test('zamanlanmış tetik: bildirim saatleri 11.00–21.00', () => {
  const taze = (iso) => karar({ event: 'schedule', now: at(iso), digestDate: null, lastScan: once(at(iso), 1) });
  assert.deepEqual(taze('2026-12-14T07:59:00Z'), [false, false]); // 10:59
  assert.deepEqual(taze('2026-12-14T08:00:00Z'), [true, true]); // 11:00
  assert.deepEqual(taze('2026-12-14T17:59:00Z'), [true, true]); // 20:59
  assert.deepEqual(taze('2026-12-14T18:00:00Z'), [false, false]); // 21:00
});

test('zamanlanmış tetik: günün bildirimi gittiyse yinelenmez; veri bayatladıkça sessizce tazelenir', () => {
  const now = at('2026-12-14T13:37:00Z'); // 16:37
  assert.deepEqual(karar({ event: 'schedule', now, digestDate: '2026-12-14', lastScan: once(now, 3) }), [false, false]);
  assert.deepEqual(karar({ event: 'schedule', now, digestDate: '2026-12-14', lastScan: once(now, 6.3) }), [true, false]);
});

test('ev görevi: önbellek değişmediği gün de gündüzse ve bildirim gitmediyse taramayı tetikler', () => {
  // 13 Aralık 10.15: İşin Olsun sabaha karşı taranmıştı, gönderilecek değişiklik yoktu, o gün bildirim gitmedi
  assert.equal(needsHomeTrigger({ digestDate: null, now: at('2026-12-13T07:15:19Z') }), true);
  assert.equal(needsHomeTrigger({ digestDate: '2026-12-12', now: at('2026-12-13T07:15:19Z') }), true);
  // Bildirim gittiyse ya da gece çalıştıysa tetik göndermez
  assert.equal(needsHomeTrigger({ digestDate: '2026-12-13', now: at('2026-12-13T07:15:19Z') }), false);
  assert.equal(needsHomeTrigger({ digestDate: null, now: at('2026-12-13T02:36:50Z') }), false); // 05:36
  assert.equal(needsHomeTrigger({ digestDate: null, now: at('2026-12-13T18:00:00Z') }), false); // 21:00
});

test('ev bilgisayarının önbellek gönderimi günün taramasını ve bildirimini başlatır', () => {
  const msg = 'Önbellek: İşin Olsun 2026-12-13';
  const gunduz = decide({ event: 'push', headMessage: msg, now: at('2026-12-13T07:16:00Z'), digestDate: '2026-12-12' });
  assert.deepEqual([gunduz.scan, gunduz.notify], [true, true]);
  // Önbellek değişmediği gün gönderilen tetik de aynı işi görür
  const tetik = decide({ event: 'push', headMessage: 'Önbellek: günlük tetik 2026-12-13', now: at('2026-12-13T07:15:19Z'), digestDate: null });
  assert.deepEqual([tetik.scan, tetik.notify], [true, true]);
  // Gece elle çalıştırılırsa veri tazelenir ama bildirim gitmez
  const gece = decide({ event: 'push', headMessage: msg, now: at('2026-12-13T01:13:00Z'), digestDate: '2026-12-12' });
  assert.deepEqual([gece.scan, gece.notify], [true, false]);
  // Günün bildirimi gittiyse yinelenmez
  const sonra = decide({ event: 'push', headMessage: msg, now: at('2026-12-13T10:00:00Z'), digestDate: '2026-12-13' });
  assert.deepEqual([sonra.scan, sonra.notify], [true, false]);
});

test('kod gönderimi tarar ve yayınlar ama bildirim göndermez', () => {
  const d = decide({ event: 'push', headMessage: 'Arayüz: küçük düzeltme', now: SABAH, digestDate: '2026-12-12' });
  assert.deepEqual([d.scan, d.notify], [true, false]);
});

test('elle başlatma isteneni yapar', () => {
  assert.deepEqual(Object.values(decide({ event: 'workflow_dispatch', dispatchNotify: true, now: GECE, digestDate: '2026-12-13' })).slice(0, 2), [true, true]);
  assert.deepEqual(Object.values(decide({ event: 'workflow_dispatch', dispatchNotify: false, now: SABAH, digestDate: null })).slice(0, 2), [true, false]);
});

const L = (o) => ({
  id: 'x', title: 'Büro Personeli', sector: 'kamu', scope: 'antalya', match: { level: 'uygun' }, deadline: null, isNew: false, notified: true, roles: [], ...o,
});

test('bildirim: henüz bildirilmemiş ilan önceki gün bulunmuş olsa da yer alır', () => {
  const d = buildDigest([L({ title: 'Dün gece bulunan', notified: false }), L({ title: 'Eski ilan' })], '2026-12-13', { notifyWhenEmpty: false });
  assert.match(d.title, /^1 yeni uygun ilan/);
  assert.ok(d.message.includes('Dün gece bulunan'));
  assert.ok(!d.message.includes('Eski ilan'));
});

test('bildirim: bildirilmiş ilan yinelenmez; alanı olmayan eski kayıt bildirilmiş sayılır', () => {
  assert.equal(buildDigest([L({ isNew: true, notified: true })], '2026-12-13', { notifyWhenEmpty: false }), null);
  const eski = L({ isNew: true });
  delete eski.notified;
  assert.equal(buildDigest([eski], '2026-12-13', { notifyWhenEmpty: false }), null);
});

test('bildirim durumu taramalar arasında taşınır', () => {
  // Bugün ilk kez görülen ilan bekler
  assert.equal(wasNotified(undefined, '2026-12-13', '2026-12-13'), false);
  // Sessiz taramada bulunup bildirilmemiş ilan ertesi gün de bekler
  assert.equal(wasNotified({ notified: false }, '2026-12-12', '2026-12-13'), false);
  assert.equal(wasNotified({ notified: true }, '2026-12-12', '2026-12-13'), true);
  // Bu alan eklenmeden önceki kayıtlar bildirilmiş sayılır
  assert.equal(wasNotified({}, '2026-12-10', '2026-12-13'), true);
  // Kimliği değişmiş eski ilan (birleştirme) yeniden bildirilmez
  assert.equal(wasNotified(undefined, '2026-12-10', '2026-12-13'), true);
});

test('zamanlanmış tetik: 4 saatten eski veri sessizce tazelenir', () => {
  const at4 = (lastScan) => decide({ event: 'schedule', now: new Date('2026-12-14T15:00:00Z'), digestDate: '2026-12-14', lastScan });
  assert.equal(at4('2026-12-14T10:55:00Z').scan, true);
  assert.equal(at4('2026-12-14T11:30:00Z').scan, false);
});

test('ev görevi: bildirim gitmiş olsa da son tarama 2 saatten eskiyse taramayı başlatır', () => {
  const need = (now, lastScan) => needsHomeTrigger({ digestDate: '2026-12-25', lastScan, now: new Date(now) });
  assert.equal(need('2026-12-25T11:15:00Z', '2026-12-25T07:16:00Z'), true); // 14:15, son tarama 10:16
  assert.equal(need('2026-12-25T11:15:00Z', '2026-12-25T10:00:00Z'), false); // 14:15, son tarama 13:00
  assert.equal(need('2026-12-25T19:15:00Z', '2026-12-25T07:16:00Z'), false); // 22:15: gece başlatmaz
});
