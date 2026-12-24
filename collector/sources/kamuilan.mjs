// Kamu Personeli Alım İlanları (Cumhurbaşkanlığı Strateji ve Bütçe Başkanlığı) — bütün kamu alımlarının resmî listesi.
// Güvenlik ağıdır: başka kaynağın kaçırdığı ilan buradan listeye girer. Liste sayfası kurum, kişi sayısı ve başvuru
// tarihlerini verir. İlan metinleri (PDF) yalnızca sitenin kendi içinden açıldığı için okunmaz; şartlar "ilandan
// kontrol edin" diye görünür ve bağlantı sitenin ana sayfasına gider (ilan bağlantıları kalıcı değildir).
export const id = 'kamuilan';
export const name = 'Kamu İlan (Strateji ve Bütçe Bşk.)';
export const homepage = 'https://kamuilan.sbb.gov.tr/';
export const tier = 'resmi';
export const expectItems = true;

const MONTHS = { ocak: 1, subat: 2, mart: 3, nisan: 4, mayis: 5, haziran: 6, temmuz: 7, agustos: 8, eylul: 9, ekim: 10, kasim: 11, aralik: 12 };
// Lise mezununun başvuramayacağı meslekler ve yeni alım olmayan duyurular
const SKIP_RE = /uzman(?! cavus)|mufettis|kontrolor|denet(?:ci|men)|komiser|subay|sozlesmeli er(?![a-z])|muhendis|bilisim|ogretim (?:uye|gorev|elem)|arastirma gorevli|stajyer|gemi adami|pilot|avukat|hekim|tabip|hakim|savci|kaymakam|sure uzatim|iptal|duzeltme|sonuc/;

const tidy = (s) => String(s || '').toLocaleLowerCase('tr')
  .replace(/(^|[\s(\-./])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('tr'))
  .replace(/ (Ve|İle) /g, (m) => m.toLocaleLowerCase('tr'));

/** "28 Aralık - 15 Ocak" → { start, end }. Yıl yazmaz: bitiş, bugüne en yakın olan yıla yerleştirilir. */
export function dateRange(text, ctx) {
  const m = /(\d{1,2}) ([a-z]+)\s*-\s*(\d{1,2}) ([a-z]+)/.exec(ctx.fold(text));
  if (!m || !MONTHS[m[2]] || !MONTHS[m[4]]) return null;
  const iso = (y, mo, d) => `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const year = Number(ctx.today.slice(0, 4));
  const gap = (y) => Math.abs(Date.parse(iso(y, MONTHS[m[4]], m[3])) - Date.parse(ctx.today));
  const y = [year - 1, year, year + 1].sort((a, b) => gap(a) - gap(b))[0];
  const end = iso(y, MONTHS[m[4]], m[3]);
  const same = iso(y, MONTHS[m[2]], m[1]);
  return { start: same > end ? iso(y - 1, MONTHS[m[2]], m[1]) : same, end };
}

export function parseList(html, ctx) {
  const out = new Map();
  for (const m of String(html).matchAll(/<a href='ilanDetay\.aspx\?kod=[^']+'[^>]*>([\s\S]*?)<\/a>/g)) {
    const part = (cls) => ctx.cleanText(new RegExp(`class ?= ?'${cls}' ?>([^<]*)`).exec(m[1])?.[1] || '');
    const inst = part('black');
    const what = part('patrol');
    const dates = dateRange(part('h5date'), ctx);
    if (!inst || !what || !dates || dates.end < ctx.today || SKIP_RE.test(ctx.fold(what))) continue;
    const key = ctx.fold(`${inst}|${what}|${dates.end}`);
    if (out.has(key)) continue; // aynı ilan manşette, kategoride ve arşivde yinelenir
    const count = /^\D{0,12}(\d{1,2}\.\d{3}|\d{1,5})(?!\d)/.exec(what)?.[1];
    out.set(key, {
      idKey: `ki:${key}`,
      title: `${tidy(inst)} ${tidy(what)}`,
      institution: tidy(inst),
      url: homepage,
      officialUrl: homepage,
      deadline: dates.end,
      headcount: count ? Number(count.replace('.', '')) : null,
      summary: `Resmî listede: başvuru ${dates.start.split('-').reverse().join('.')} – ${dates.end.split('-').reverse().join('.')}. Şartları sitedeki ilan metninden kontrol edin.`,
    });
  }
  return [...out.values()];
}

export const fetchListings = async (ctx) => parseList(await ctx.fetchText(homepage, { timeoutMs: 25000, retries: 1 }), ctx);
