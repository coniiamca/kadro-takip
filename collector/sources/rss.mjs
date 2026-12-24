// RSS tabanlı haber kaynakları için ortak okuyucu ve kaynak tanımları.
// Haber siteleri ilanın kendisi değildir: metinleri yayımlanmaz, resmî kaynakta karşılığı bulunan haber o ilana
// eklenir, bulunmayan en fazla "kontrol et" olarak listelenir (bkz. olay.mjs, match.mjs).
import { newsKind, centralPeriod } from '../olay.mjs';
function field(block, name) {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(block);
  return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : '';
}

function isoFromRfc822(value) {
  const t = Date.parse(value);
  if (Number.isNaN(t)) return null;
  return new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
}

export async function readFeed(ctx, url) {
  const xml = await ctx.fetchText(url);
  return xml.split(/<item[\s>]/).slice(1).map((block) => ({
    title: field(block, 'title'),
    url: field(block, 'link'),
    publishedAt: isoFromRfc822(field(block, 'pubDate')),
    summary: field(block, 'description'),
    body: field(block, 'content:encoded'),
    categories: [...block.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/g)].map((m) => m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim()),
  }));
}

async function readFeeds(ctx, urls) {
  const errors = [];
  const lists = await ctx.mapLimit(urls, 3, (u) => readFeed(ctx, u).catch((err) => { errors.push(err.message); return null; }));
  const ok = lists.filter(Boolean);
  if (!ok.length) {
    console.log(`    rss: ${[...new Set(errors)].join(' | ')}`);
    throw new Error('Beslemeler okunamadı');
  }
  const byUrl = new Map();
  for (const item of ok.flat()) if (item.url && !byUrl.has(item.url)) byUrl.set(item.url, item);
  return [...byUrl.values()];
}

// Yeni ilan olmayan, her yıl yeniden tarihlenen rehber yazıları ve derlemeler
const EVERGREEN_RE = /sartlar|taban puan|ne zaman|nasil yapilir|nedir|kimler basvurabilir|maaslari|aciklandi|beklenen|bekleniyor|mujde|son durum|sonuc|sinav yer|bitiyor|rekor|butce|2828|ekpss|\d+ belediye|\d+ ilde|\d+ kurum|kamuya \d+|bu hafta|haftanin|kontenjan|duzeltildi|yarin basliyor|basvuru formu/;
// Gerçek ilan haberi: "… 45 personel alacak", "… 3 işçi alımı"
const ANNOUNCE_RE = /\d[\d.]*\s+[a-z ()\/-]{0,60}?(?:alacak|aliyor|alinacak|alimi|alim)(?![a-z])|alimi: \d+ kadro/;
const isAnnouncement = (ctx, title) => { const f = ctx.fold(title); return ANNOUNCE_RE.test(f) && !EVERGREEN_RE.test(f); };

/** Haberi toplayıcı kaydına çevirir; ilan olmayan yazılar ve özel statü alımları (2828, EKPSS) atılır. */
function toItem(ctx, it) {
  const lead = `${it.summary || ''} ${ctx.cleanText(it.body || '').slice(0, 600)}`;
  const kind = newsKind(it.title, lead);
  if (kind === 'haber' || kind === 'statu') return null;
  return {
    title: it.title, url: it.url, publishedAt: it.publishedAt, summary: it.summary, body: it.body,
    central: kind === 'merkezi' ? centralPeriod(it.title, lead) : null,
    applyUrl: /kariyerkapisi/.test(it.body || '') ? 'https://kariyerkapisi.gov.tr/isealim' : null,
    officialUrl: firstOfficialLink(it.body),
  };
}

function firstOfficialLink(html) {
  const m = /href="(https?:\/\/(?:www\.)?(?:resmigazete\.gov\.tr|isealimkariyerkapisi\.cbiko\.gov\.tr|[\w.-]+\.gov\.tr|[\w.-]+\.edu\.tr)[^"]*)"/i.exec(html || '');
  return m ? m[1] : null;
}

export const isinolsa = {
  id: 'isinolsa',
  name: 'İşin Olsa',
  homepage: 'https://www.isinolsa.com/',
  tier: 'haber',
  needsFilter: true,
  async fetchListings(ctx) {
    const items = await readFeeds(ctx, [
      'https://www.isinolsa.com/sozlesmeli-personel-alimi/feed/',
      'https://www.isinolsa.com/personel-alimi/feed/',
      'https://www.isinolsa.com/memur-alimi/feed/',
      'https://www.isinolsa.com/kamu-personeli-alimi/feed/',
      'https://www.isinolsa.com/belediye-personel-alimi/feed/',
    ]);
    return items
      .filter((it) => isAnnouncement(ctx, it.title))
      .map((it) => toItem(ctx, it))
      .filter(Boolean);
  },
};

export const kpsshaber = {
  id: 'kpsshaber',
  name: 'KPSS Haber',
  homepage: 'https://kpsshaber.net/',
  tier: 'haber',
  needsFilter: true,
  async fetchListings(ctx) {
    const items = await readFeeds(ctx, ['https://kpsshaber.net/category/kamu-alimlari/feed/']);
    return items
      .filter((it) => isAnnouncement(ctx, it.title))
      .map((it) => toItem(ctx, it))
      .filter(Boolean);
  },
};
