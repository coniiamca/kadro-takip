// ilan.gov.tr — Basın İlan Kurumu'nun resmî ilan portalı.
// Resmî Gazete'de çıkan personel alımı ilanlarının tam metni burada HTML olarak bulunur.
export const id = 'ilangov';
export const name = 'ilan.gov.tr (resmî ilan portalı)';
export const homepage = 'https://www.ilan.gov.tr/';
export const tier = 'resmi';
export const expectItems = true;

const API = 'https://www.ilan.gov.tr/api/api/services/app';
// İki özel başlık da zorunlu; biri eksikse sunucu 403 döndürür.
const HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'text/plain',
  'X-Request-Origin': 'IGT-UI',
  'X-Requested-With': 'XMLHttpRequest',
};
const PAGE_SIZE = 20; // sunucunun izin verdiği en büyük sayfa
const MAX_PAGES = 3;
const MAX_DETAILS = 30;
const LOCAL_RE = /belediye|il ozel idare|kaymakaml|valili|koylere hizmet|muhtarl|sosyal yardimlasma/;
const SKIP_TITLE_RE =/ogretim (?:uyesi|gorevlisi|elemani)|arastirma gorevlisi|akademik personel|ogrenci al/;

/** UTC zaman damgasını Türkiye tarihine çevirir (21:00Z ertesi gündür). */
function trDate(iso) {
  const t = Date.parse(iso || '');
  return Number.isNaN(t) ? null : new Date(t + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

function dotDate(text) {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(text || '');
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

/** "TARIM VE ORMAN BAKANLIĞI" → "Tarım ve Orman Bakanlığı" */
function tidyName(s) {
  const lower = String(s || '').trim().toLocaleLowerCase('tr');
  return lower
    .replace(/(^|[\s(\-])(\p{L})/gu, (_, pre, ch) => pre + ch.toLocaleUpperCase('tr'))
    .replace(/ (Ve|İle) /g, (m) => m.toLocaleLowerCase('tr'));
}

export async function fetchListings(ctx) {
  const ads = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    let data;
    try {
      data = await ctx.fetchJson(`${API}/Ad/AdsByFilter`, {
        method: 'POST',
        headers: HEADERS,
        // ats:[5] = personel alımı. Sıralama gönderilmez: varsayılan en yeni önce, alan adı verilirse sonuç boş döner.
        body: JSON.stringify({ keys: { ats: [5] }, skipCount: page * PAGE_SIZE, maxResultCount: PAGE_SIZE }),
        retries: 2,
      });
    } catch (err) {
      if (page === 0) throw err;
      break;
    }
    const list = data?.result?.ads || [];
    ads.push(...list);
    if (list.length < PAGE_SIZE) break;
  }

  const items = [];
  const seen = new Set();
  for (const ad of ads) {
    if (!ad?.id || !ad.title || ad.isArchived || seen.has(ad.id)) continue;
    seen.add(ad.id);
    let title = ctx.cleanText(ad.title);
    if (SKIP_TITLE_RE.test(ctx.fold(title))) continue;
    // Yerel kurumlarda (belediye, il özel idaresi…) ilin adı başlıkta yoksa ekle: il eşleştirmesi başlığa bakar
    const city = tidyName(ad.addressCityName);
    if (city && LOCAL_RE.test(ctx.fold(`${ad.advertiserName} ${title}`)) && !ctx.fold(title).includes(ctx.fold(city))) {
      title = `${title} (${city})`;
    }
    const url = `https://www.ilan.gov.tr${ad.urlStr || `/ilan/${ad.id}`}`;
    const endFilter = (ad.adTypeFilters || []).find((f) => /son ba[sş]vuru/i.test(f?.key || ''));
    items.push({
      adId: ad.id,
      idKey: `ilangov:${ad.id}`,
      title,
      institution: tidyName(ad.advertiserName),
      url,
      officialUrl: url,
      publishedAt: trDate(ad.publishStartDate),
      deadline: dotDate(endFilter?.value),
    });
  }

  // Ayrıntı: kadro tablosu ve aranan nitelikler ilan metninde
  await ctx.mapLimit(items.slice(0, MAX_DETAILS), 3, async (it) => {
    const detail = await ctx.fetchJson(`${API}/AdDetail/GetAdDetail?id=${encodeURIComponent(it.adId)}`, {
      headers: HEADERS,
      timeoutMs: 20000,
      retries: 1,
    });
    const content = detail?.result?.content || '';
    if (content) it.body = ctx.cleanText(content).slice(0, 30000);
  });

  return items.map(({ adId, ...rest }) => rest);
}
