// ÖSYM duyuruları — KPSS merkezi yerleştirme (tercih) duyurularını yakalar.
// Bunlar ilan değil duyurudur; eşleştirme kuralları yerine sabit bir değerlendirmeyle listelenir.
export const id = 'osym';
export const name = 'ÖSYM Duyurular';
export const homepage = 'https://www.osym.gov.tr/Duyurular/Index';

const MAX_AGE_DAYS = 21;
const TAG_RE = /<a\b[^>]*class="[^"]*duyuru-list-item[^"]*"[^>]*>/g;

function attr(tag, name) {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] || '';
}

function dotDate(text) {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(text || '');
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

function ageDays(today, date) {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86400000);
}

export async function fetchListings(ctx) {
  // Yılın tüm duyuruları tek sayfada gelir (en yeni üstte). Ocak ayında önceki yıl sayfası boşalır; sorun değil.
  const html = await ctx.fetchText(homepage, { timeoutMs: 20000, retries: 2 });
  const tags = html.match(TAG_RE) || [];
  if (!tags.length) throw new Error('Duyuru listesi okunamadı (sayfa yapısı değişmiş olabilir)');

  const items = [];
  for (const tag of tags) {
    const title = ctx.cleanText(attr(tag, 'title'));
    const href = attr(tag, 'href');
    if (!title || !href) continue;
    const f = ctx.fold(title);
    if (!/kpss/.test(f)) continue;
    const isSecondPlacement = /20\d\d\s*\/\s*2/.test(title);
    const isPlacement = /tercih|yerlestirme/.test(f);
    if (!isSecondPlacement && !isPlacement) continue;
    // Yalnızca lisans/önlisans ya da alan sınavlarına ait duyurular onu ilgilendirmez
    if (/oabt|dhbt|din hizmetleri|ogretmen/.test(f) && !/ortaogretim/.test(f)) continue;

    const publishedAt = dotDate(ctx.cleanText(attr(tag, 'data-search-text')));
    if (publishedAt && ageDays(ctx.today, publishedAt) > MAX_AGE_DAYS) continue;

    const strong = isSecondPlacement && isPlacement;
    const url = ctx.absoluteUrl(href.replace(/&amp;/g, '&'), 'https://www.osym.gov.tr/');
    items.push({
      idKey: `osym:${href}`,
      title: `ÖSYM duyurusu: ${title}`,
      institution: 'ÖSYM',
      url,
      officialUrl: url,
      applyUrl: 'https://ais.osym.gov.tr/',
      publishedAt,
      deadline: null,
      summary: 'ÖSYM’nin KPSS yerleştirme duyurusu. Tercih tarihleri, kılavuz ve kadro tabloları duyuru metninde.',
      fixed: {
        level: strong ? 'uygun' : 'incele',
        score: strong ? 95 : 60,
        scope: 'ulusal',
        positions: [],
        tags: ['ÖSYM duyurusu', 'P94'],
        reasons: [
          strong
            ? 'KPSS merkezi yerleştirme duyurusu: P94 puanınızla (76) tercih yapabilirsiniz'
            : 'ÖSYM’nin KPSS yerleştirme duyurusu; ortaöğretim kadrolarını kapsıyor mu bakın',
        ],
        warnings: [
          'Bu bir duyurudur; tarihleri ve koşulları duyuru metninden ve tercih kılavuzundan doğrulayın',
          'Kılavuzda ortaöğretim tablosunda nitelik kodu 2001 ve 2015 olan Antalya kadrolarına bakın',
        ],
      },
    });
  }
  return items;
}
