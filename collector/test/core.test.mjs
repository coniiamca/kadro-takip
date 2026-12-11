import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fold, parseTrDate, findDeadline, detectCities, cleanText, jaccard, titleTokens } from '../normalize.mjs';
import { evaluate, locate } from '../match.mjs';

const profile = { puanTuru: 'P94', puan: 76, iller: ['Antalya'], belgeler: ['klavye'] };
const TODAY = '2026-12-11';

function run(listing) {
  const loc = locate(listing, profile);
  const full = { ...listing, scope: loc.scope, cities: loc.cities, locationNote: loc.note };
  return { ...evaluate(full, profile, TODAY), scope: loc.scope, cities: loc.cities };
}

test('fold: Türkçe harfleri katlar', () => {
  assert.equal(fold('ZABIT KÂTİBİ Alımı'), 'zabit katibi alimi');
  assert.equal(fold('İŞÇİ  ÖĞRENİM'), 'isci ogrenim');
  assert.equal(fold('Iğdır'), 'igdir');
});

test('parseTrDate: yaygın biçimler', () => {
  assert.equal(parseTrDate('24.12.2026'), '2026-12-24');
  assert.equal(parseTrDate('5/1/2027'), '2027-01-05');
  assert.equal(parseTrDate('24 Aralık 2026 Perşembe'), '2026-12-24');
  assert.equal(parseTrDate('3 ŞUBAT 2027'), '2027-02-03');
  assert.equal(parseTrDate('2026-12-24T10:00:00'), '2026-12-24');
  assert.equal(parseTrDate('31.02.2026'), null);
  assert.equal(parseTrDate('tarih yok'), null);
});

test('findDeadline: aralık, son başvuru, göreli süre', () => {
  assert.deepEqual(findDeadline('Başvurular 10.12.2026 - 24.12.2026 tarihleri arasında alınacaktır.'), { date: '2026-12-24', kind: 'acik' });
  assert.deepEqual(findDeadline('Başvurular 10-24 Aralık 2026 tarihleri arasında yapılacak'), { date: '2026-12-24', kind: 'acik' });
  assert.deepEqual(findDeadline('Son başvuru tarihi: 19 Aralık 2026'), { date: '2026-12-19', kind: 'acik' });
  assert.deepEqual(findDeadline('Müracaatlar 18/12/2026 tarihine kadar kabul edilir'), { date: '2026-12-18', kind: 'acik' });
  assert.deepEqual(
    findDeadline('İlanın Resmî Gazete’de yayımı tarihinden itibaren 15 gün içinde başvurulmalıdır', '2026-12-10'),
    { date: '2026-12-25', kind: 'goreli' },
  );
  assert.equal(findDeadline('Yayımı tarihinden itibaren 15 gün içinde'), null);
  assert.equal(findDeadline('Bir tarih belirtilmemiş'), null);
});

test('detectCities: iller, ilçeler, üniversite adları', () => {
  assert.deepEqual(detectCities('Akdeniz Üniversitesi Rektörlüğünden'), ['Antalya']);
  assert.deepEqual(detectCities('ALANYA ALAADDİN KEYKUBAT ÜNİVERSİTESİ'), ['Antalya']);
  assert.deepEqual(detectCities("Antalya'da 35 memur alınacak"), ['Antalya']);
  assert.deepEqual(detectCities('Atatürk Üniversitesi 20 personel'), ['Erzurum']);
  assert.deepEqual(detectCities('kara kuvvetlerinde ordu mensubu'), []);
  assert.deepEqual(detectCities('Vanilya ve Konyaaltında'), []);
  assert.deepEqual(detectCities('Konyaaltı Belediyesi'), ['Antalya']);
});

test('cleanText: etiketleri ve varlıkları temizler', () => {
  assert.equal(cleanText('<p>Son&nbsp;başvuru <b>24.12.2026</b> &amp; sonrası</p>'), 'Son başvuru 24.12.2026 & sonrası');
});

test('jaccard: aynı ilanın farklı başlıkları benzer', () => {
  const a = titleTokens('Akdeniz Üniversitesi 62 Sözleşmeli Personel Alacak');
  const b = titleTokens('Akdeniz Üniversitesi 62 sözleşmeli personel alımı ilanı');
  const c = titleTokens('Adalet Bakanlığı 4500 zabıt kâtibi alımı');
  assert.ok(jaccard(a, b) >= 0.7);
  assert.ok(jaccard(a, c) < 0.3);
});

test('Antalya üniversitesi büro personeli, lise, P94 → uygun', () => {
  const r = run({
    title: 'Akdeniz Üniversitesi 62 Sözleşmeli Personel Alacak',
    summary: '4/B kapsamında büro personeli alınacak. Ortaöğretim mezunu olmak ve 2026 KPSS P94 puanına sahip olmak şarttır.',
    deadline: '2026-12-24',
  });
  assert.equal(r.scope, 'antalya');
  assert.equal(r.match.level, 'uygun');
  assert.ok(r.match.score >= 85);
  assert.ok(r.positions.includes('Büro Personeli'));
  assert.ok(r.tags.includes('Lise'));
});

test('Ülke geneli zabıt kâtibi, en az 70 → uygun ve Antalya uyarısı', () => {
  const r = run({
    title: 'Adalet Bakanlığı 4.500 Zabıt Kâtibi Alımı',
    summary: 'En az lise mezunu olmak, KPSS P94 puan türünden en az 70 puan almış olmak ve klavye sertifikasına sahip olmak gerekir.',
    deadline: '2026-12-19',
  });
  assert.equal(r.scope, 'ulusal');
  assert.equal(r.match.level, 'uygun');
  assert.ok(r.match.reasons.some((x) => x.includes('en az 70')));
  assert.ok(r.match.reasons.some((x) => x.includes('Klavye')));
  assert.ok(r.match.warnings.some((x) => x.includes('Antalya')));
});

test('Taban puan 80 → uygun değil', () => {
  const r = run({
    title: 'Antalya Büyükşehir Belediyesi memur alımı',
    summary: 'Lise mezunu olmak ve KPSS P94 puan türünden en az 80 puan almış olmak.',
    deadline: '2026-12-20',
  });
  assert.equal(r.match.level, 'uygun_degil');
  assert.ok(r.match.warnings.some((x) => x.includes('en az 80')));
});

test('Başka ildeki üniversite → uygun değil', () => {
  const r = run({
    title: 'Atatürk Üniversitesi 20 Sözleşmeli Personel Alımı',
    summary: 'Büro personeli; ortaöğretim mezunu, P94.',
    deadline: '2026-12-25',
  });
  assert.equal(r.scope, 'diger');
  assert.equal(r.match.level, 'uygun_degil');
});

test('Akademik ilan → uygun değil', () => {
  const r = run({ title: 'Akdeniz Üniversitesi Öğretim Üyesi Alım İlanı', summary: '', deadline: '2026-12-25' });
  assert.equal(r.match.level, 'uygun_degil');
});

test('Yalnızca lisans istenen uzman yardımcılığı → uygun değil', () => {
  const r = run({
    title: 'Hazine ve Maliye Bakanlığı 100 Uzman Yardımcısı Alacak',
    summary: 'Lisans mezunu olmak, KPSS P3 puan türünden en az 80 almış olmak.',
    deadline: '2026-12-25',
  });
  assert.equal(r.match.level, 'uygun_degil');
});

test('Antalya, yalnızca başlık bilinen ilan → incele', () => {
  const r = run({ title: 'Antalya İl Sağlık Müdürlüğü personel alımı yapacak', summary: '', deadline: null });
  assert.equal(r.scope, 'antalya');
  assert.equal(r.match.level, 'incele');
  assert.ok(r.match.warnings.some((x) => x.includes('Son başvuru')));
});

test('İŞKUR kura ile hasta kayıt, Alanya → uygun', () => {
  const r = run({
    title: 'Alanya Alaaddin Keykubat Üniversitesi 12 Sürekli İşçi Alımı',
    summary: 'Hasta kayıt görevlisi ve büro işçisi alınacak. En az lise mezunu olmak. KPSS şartı aranmaksızın kura ile.',
    deadline: '2026-12-15',
  });
  assert.equal(r.match.level, 'uygun');
  assert.ok(r.tags.includes("KPSS'siz"));
  assert.ok(r.tags.includes('Kura'));
});

test('Tıbbi sekreter → mezuniyet uyarısı', () => {
  const r = run({
    title: 'Sağlık Bakanlığı sözleşmeli personel alımı',
    summary: 'Tıbbi sekreter ve büro personeli kadroları. Ortaöğretim, P94.',
    deadline: '2026-12-16',
  });
  assert.ok(r.match.warnings.some((x) => x.includes('tıbbi sekreterlik')));
  assert.notEqual(r.match.level, 'uygun_degil');
});

test('Genel Sekreterlik kurum adı sekreter kadrosu sayılmaz', () => {
  const r = run({ title: 'YÖK Genel Sekreterliği duyurusu', summary: '', deadline: null });
  assert.ok(!r.positions.includes('Sekreter'));
});

test('Süresi geçmiş ilan işaretlenir', () => {
  const r = run({ title: 'Antalya memur alımı', summary: 'Lise mezunu', deadline: '2026-12-01' });
  assert.equal(r.expired, true);
});
