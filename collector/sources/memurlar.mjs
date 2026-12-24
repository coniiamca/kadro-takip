// memurlar.net — resmî ilanların tam metnini yayımlayan ilan arşivi.
// Site herkese açık ilan sayfalarının okunmasına izin veriyor (robots.txt, llms.txt); içeriğin birebir kopyalanmasını
// istemiyor. Bu yüzden metin yalnızca şartları anlamak için okunur, yayımlanan şey çıkarılan bilgiler ve bağlantıdır.
// Site isteği reddederse (401/403/429) collector/cache/memurlar.json dosyasına "refused" tarihi yazılır ve bir daha
// istek gönderilmez; yeniden açmak bir insanın kararıdır (dosyadaki "refused" alanını silmek).
import { readFile, writeFile } from 'node:fs/promises';

export const id = 'memurlar';
export const name = 'Memurlar.net İlan';
export const homepage = 'https://www.memurlar.net/ilan';
export const tier = 'arsiv';
export const expectItems = true;

const BASE = 'https://www.memurlar.net';
const CACHE_URL = new URL('../cache/memurlar.json', import.meta.url);
const stopped = (date) => new Error(`Site ${date} tarihinde otomatik isteği reddetti; tarama durduruldu`);
const PAGES = [
  '/son-dakika-ilanlar', '/ilankategori/kpss-b-ilanlari', '/ilankategori/4b-ilanlari',
  '/ilankategori/daimi-isci-ilanlari', '/ilankategori/mahalli-ilanlari', '/ilankategori/genel-ilanlar',
];
const MAX_DETAILS = 80;
const MAX_AGE_DAYS = 45; // son günü yazmayan eski ilan kapanmış sayılır (kategori sayfaları geçen yılın ilanlarını da gösteriyor)
const SKIP_TITLE_RE = /ogretim (?:uyesi|gorevlisi|elemani)|arastirma gorevlisi|akademik personel|ogrenci al|(?<![a-z])avukat|muhendis alacak|itfaiye eri|(?<![a-z])mimar/;

/** Liste sayfasındaki ilan kartları. */
export function parseCards(html, ctx) {
  const out = [];
  for (const chunk of String(html).split(/<article[\s>]/).slice(1)) {
    const a = /<a[^>]+href="(\/ilan\/(\d+)\/[^"]*)"[^>]*title="([^"]+)"/.exec(chunk);
    if (!a) continue;
    out.push({
      no: a[2],
      title: ctx.cleanText(a[3]),
      url: BASE + a[1],
      publishedAt: /datetime="(\d{4}-\d{2}-\d{2})/.exec(chunk)?.[1] || null,
      deadline: ctx.findDeadline(ctx.cleanText(/<p[^>]*>([\s\S]*?)<\/p>/.exec(chunk)?.[1] || ''))?.date || null,
    });
  }
  return out;
}

/** İlan sayfasının yalnızca ilan metni: paylaşım düğmeleri, forum ve "ilgili ilanlar" bölümü atılır. */
export function articleText(html, ctx) {
  const a0 = html.indexOf('data-name="article"');
  const a1 = html.indexOf('</article', a0);
  if (a0 < 0 || a1 < 0) return null;
  const article = html.slice(a0, a1);
  const h = article.indexOf('</header>');
  let text = ctx.cleanText(h > 0 ? article.slice(h) : article);
  const start = text.indexOf('Kaynak Olarak Ekleyin');
  if (start >= 0 && start < 600) text = text.slice(start + 'Kaynak Olarak Ekleyin'.length);
  const end = text.search(/Haberlerimizi Google'da Takip Edin|Daha Fazlasını Bul :|Forumda Bu Konuda|Bu İlanlar Tam Sana Göre|İlgili İlanlar/);
  return (end > 0 ? text.slice(0, end) : text).trim().slice(0, 30000);
}

export async function fetchListings(ctx, cacheUrl = CACHE_URL) {
  const refused = await readFile(cacheUrl, 'utf8').then((t) => JSON.parse(t).refused, () => null);
  if (refused) throw stopped(refused);
  // İlk sayfa tek başına istenir: site erişimi reddederse öbür sayfalara hiç istek gitmez
  const get = (p, retries) => ctx.fetchText(BASE + p, { timeoutMs: 20000, retries });
  let first;
  try {
    first = await get(PAGES[0], 0);
  } catch (err) {
    console.log(`    memurlar: ${err.message}`);
    if (!/HTTP (?:401|403|429)/.test(err.message)) throw new Error('Siteye ulaşılamadı');
    await writeFile(cacheUrl, `${JSON.stringify({ refused: ctx.today }, null, 1)}\n`, 'utf8');
    throw stopped(ctx.today);
  }
  const pages = [first, ...await ctx.mapLimit(PAGES.slice(1), 2, (p) => get(p, 1))];
  const found = new Map();
  for (const html of pages) for (const c of html ? parseCards(html, ctx) : []) if (!found.has(c.no)) found.set(c.no, c);
  if (!found.size) throw new Error('İlan bulunamadı (sayfa yapısı değişmiş olabilir)');

  const oldest = ctx.addDays(ctx.today, -MAX_AGE_DAYS);
  const open = [...found.values()]
    .filter((it) => it.deadline || !it.publishedAt || it.publishedAt >= oldest)
    .filter((it) => !SKIP_TITLE_RE.test(ctx.fold(it.title)) && !(it.deadline && it.deadline < ctx.today))
    .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
  const picked = open.slice(0, MAX_DETAILS);
  await ctx.mapLimit(picked, 3, async (it) => {
    const html = await ctx.fetchText(it.url, { timeoutMs: 20000, retries: 0 });
    const text = html && articleText(html, ctx);
    if (text) it.body = text;
    // Bazı kartlarda tarih yok; ilan sayfasındaki yayın tarihi esastır
    if (html && !it.publishedAt) it.publishedAt = /"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})/.exec(html)?.[1] || null;
  });
  return open.filter((it) => it.deadline || !it.publishedAt || it.publishedAt >= oldest).map(({ no, ...rest }) => ({ ...rest, idKey: `memurlar:${no}` }));
}
