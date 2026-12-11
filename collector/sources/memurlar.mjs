// ilan.memurlar.net — resmî ilanların tam metnini yayımlayan ilan arşivi.
// Giriş noktaları: iş ilanı site haritası (son ~2 gün) + kategori sayfaları (geriye dönük).
export const id = 'memurlar';
export const name = 'Memurlar.net İlan';
export const homepage = 'https://ilan.memurlar.net/';

const SITEMAP = 'https://www.memurlar.net/sitemap-job.xml';
const CATEGORIES = [
  'https://ilan.memurlar.net/kategori/4b-ilanlari/?Expire=false',
  'https://ilan.memurlar.net/kategori/kpss-b-ilanlari/?Expire=false',
  'https://ilan.memurlar.net/kategori/daimi-isci-ilanlari/?Expire=false',
  'https://ilan.memurlar.net/kategori/genel-ilanlar/?Expire=false',
];
const MAX_DETAILS = 45;
const SKIP_TITLE_RE = /ogretim (?:uyesi|gorevlisi|elemani)|arastirma gorevlisi|akademik personel|ogrenci al/;

function ilanId(url) {
  return /\/ilan\/(\d+)/.exec(url)?.[1] || null;
}

function tag(block, name) {
  const m = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(block);
  return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : '';
}

export async function fetchListings(ctx) {
  const found = new Map(); // ilan no → kayıt

  // 1) Site haritası: başlık, yayın tarihi ve anahtar sözcüklerde son başvuru tarihi
  try {
    const xml = await ctx.fetchText(SITEMAP);
    for (const block of xml.split('<url>').slice(1)) {
      const url = tag(block, 'loc');
      const no = ilanId(url);
      if (!no) continue;
      const keywords = tag(block, 'news:keywords');
      found.set(no, {
        title: tag(block, 'news:title'),
        url,
        publishedAt: tag(block, 'news:publication_date').slice(0, 10),
        deadline: ctx.findDeadline(keywords)?.date || null,
      });
    }
  } catch (err) {
    if (!CATEGORIES.length) throw err;
  }

  // 2) Kategori sayfaları: son haftaların açık ilanları
  const pages = await ctx.mapLimit(CATEGORIES, 2, (u) => ctx.fetchText(u));
  for (const html of pages) {
    if (!html) continue;
    // Sayfa sonundaki "tüm kategorilerden son ilanlar" bloğu da gelir; kimlikle tekilleştirilir.
    const re = /<a[^>]+href="(\/ilan\/(\d+)\/[^"]*)"[^>]*title="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = re.exec(html))) {
      const [, href, no, title, inner] = m;
      if (found.has(no)) continue;
      const stamp = /datetime="(\d{4}-\d{2}-\d{2})/.exec(inner)?.[1] || null;
      found.set(no, { title, url: ctx.absoluteUrl(href, homepage), publishedAt: stamp, deadline: null });
    }
  }
  if (!found.size) throw new Error('İlan bulunamadı (sayfa yapısı değişmiş olabilir)');

  // 3) Ayrıntı sayfası: resmî ilan metni (öğrenim, puan türü, kadrolar burada)
  const candidates = [...found.values()]
    .filter((it) => !SKIP_TITLE_RE.test(ctx.fold(it.title)))
    .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))
    .slice(0, MAX_DETAILS);
  await ctx.mapLimit(candidates, 4, async (it) => {
    const html = await ctx.fetchText(it.url, { timeoutMs: 20000, retries: 0 });
    const desc = /<meta[^>]+name="description"[^>]+content="([^"]*)"/i.exec(html)?.[1] || '';
    // Yalnızca ilan metni: <article> içi, ayrıntı bloğundan sonrası (menü ve yan sütun hariç)
    const a0 = html.search(/<article[\s>]/i);
    const a1 = a0 >= 0 ? html.indexOf('</article', a0) : -1;
    if (a0 < 0 || a1 < 0) return;
    const article = html.slice(a0, a1);
    const d0 = article.search(/<[a-z]+[^>]*class="[^"]*detail/i);
    it.body = ctx.cleanText(d0 >= 0 ? article.slice(d0) : article).slice(0, 30000);
    it.summary = ctx.cleanText(desc);
    if (!it.deadline) it.deadline = ctx.findDeadline(desc)?.date || null;
  });

  return [...found.values()].filter((it) => !SKIP_TITLE_RE.test(ctx.fold(it.title)));
}
