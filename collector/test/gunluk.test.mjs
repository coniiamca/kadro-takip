import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../gunluk.mjs';
import { buildDigest, wasNotified } from '../notify.mjs';

// Türkiye saati = UTC+3
const at = (iso) => new Date(iso);
const SABAH = at('2026-12-13T07:47:00Z'); // 10:47
const GECE = at('2026-12-12T23:22:30Z'); // 13 Aralık 02:22 — 12 Aralık'ın 15,5 saat geciken tetiği

test('zamanlanmış tetik: gün içinde ilk gelen tarar ve bildirir', () => {
  const d = decide({ event: 'schedule', now: SABAH, digestDate: '2026-12-12' });
  assert.equal(d.scan, true);
  assert.equal(d.notify, true);
});

test('zamanlanmış tetik: günün taraması yapıldıysa yedek tetikler hiçbir şey yapmaz', () => {
  const d = decide({ event: 'schedule', now: at('2026-12-13T10:17:00Z'), digestDate: '2026-12-13' });
  assert.equal(d.scan, false);
  assert.equal(d.notify, false);
});

test('zamanlanmış tetik: gece gelen gecikmiş tetik telefona bildirim göndermez, taramaz', () => {
  const d = decide({ event: 'schedule', now: GECE, digestDate: '2026-12-11' });
  assert.equal(d.scan, false);
  assert.equal(d.notify, false);
  // Gün sınırları: 09.00–21.00
  assert.equal(decide({ event: 'schedule', now: at('2026-12-13T05:59:00Z'), digestDate: null }).scan, false); // 08:59
  assert.equal(decide({ event: 'schedule', now: at('2026-12-13T06:00:00Z'), digestDate: null }).scan, true); // 09:00
  assert.equal(decide({ event: 'schedule', now: at('2026-12-13T18:00:00Z'), digestDate: null }).scan, false); // 21:00
});

test('ev bilgisayarının önbellek gönderimi günün taramasını ve bildirimini başlatır', () => {
  const msg = 'Önbellek: İşin Olsun 2026-12-13';
  const gunduz = decide({ event: 'push', headMessage: msg, now: at('2026-12-13T07:16:00Z'), digestDate: '2026-12-12' });
  assert.deepEqual([gunduz.scan, gunduz.notify], [true, true]);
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
