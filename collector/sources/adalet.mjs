// Adalet Bakanlığı Personel Genel Müdürlüğü duyuruları — zabıt kâtibi, mübaşir ve büro personeli alımları.
// Klavye sertifikasının doğrudan işe yaradığı ilanlar önce burada duyurulur.
export const id = 'adalet';
export const name = 'Adalet Bakanlığı (Personel GM)';
export const homepage = 'https://pgm.adalet.gov.tr/Home/TumHaberler/1';
export const tier = 'resmi';

const MAX_AGE_DAYS = 45;
const WANT_RE = /katib|katipli[gk]|mubasir|buro personeli|personel(?:i)? alim|destek personeli/;
const SKIP_RE = /sonuc|sinav (?:yeri|tarih|metin)|uygulamali sinav|itiraz|mulakat tarih|yerlestirme sonuc|muhendis|bilisim|nakil|unvan degisikligi|gorevde yukselme|hakim ve savci/;

export function parseRows(html, ctx) {
  const out = [];
  for (const m of String(html).matchAll(/<a[^>]+href='(\/Home\/SayfaDetay\/[^']+)'[^>]*>((?:(?!<\/a>)[\s\S])*)<\/a>\s*<\/td>\s*<td>\s*([\d.]+)/g)) {
    const title = ctx.cleanText(m[2]);
    const f = ctx.fold(title);
    const publishedAt = ctx.parseTrDate(m[3]);
    if (!publishedAt || !WANT_RE.test(f) || SKIP_RE.test(f)) continue;
    if ((Date.parse(ctx.today) - Date.parse(publishedAt)) / 864e5 > MAX_AGE_DAYS) continue;
    out.push({ idKey: `adalet:${m[1]}`, title: `Adalet Bakanlığı – ${title}`, institution: 'Adalet Bakanlığı', url: `https://pgm.adalet.gov.tr${m[1]}`, officialUrl: `https://pgm.adalet.gov.tr${m[1]}`, publishedAt });
  }
  return out;
}

/** İlanın kendi metni: sitenin menüsü ve ek dosya listesi dışarıda kalır. */
export function noticeText(page, ctx) {
  const html = String(page), at = html.search(/<div[^>]*class=["'][^"']*icerik-yazi/i);
  if (at < 0) {
    const from = html.search(/<h[1-4][^>]*>/i);
    return ctx.cleanText(from > 0 ? html.slice(from) : html).slice(0, 30000);
  }
  const rest = html.slice(at), end = rest.search(/<div[^>]*class=["'][^"']*(?:haber-galeri|document-baslik|footer)/i);
  return ctx.cleanText(end > 0 ? rest.slice(0, end) : rest).slice(0, 30000);
}

export async function fetchListings(ctx) {
  const html = await ctx.fetchText(homepage, { timeoutMs: 20000, retries: 1 });
  if (!/SayfaDetay/.test(html)) throw new Error('Duyuru listesi okunamadı (sayfa yapısı değişmiş olabilir)');
  const items = parseRows(html, ctx).slice(0, 8);
  await ctx.mapLimit(items, 2, async (it) => {
    const page = await ctx.fetchText(it.url, { timeoutMs: 20000, retries: 0 });
    it.body = noticeText(page, ctx);
  });
  return items;
}
