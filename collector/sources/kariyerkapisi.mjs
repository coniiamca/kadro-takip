// Kariyer Kapısı (Cumhurbaşkanlığı İnsan Kaynakları Ofisi) — e-Devlet üzerinden başvurulan kamu ilanları.
// Önce JSON servisi denenir (son başvuru tarihi ve kadro koşulları gelir). Servis yurt dışından
// zaman aşımına uğrayabildiği için yedek olarak RSS okunur (yalnızca başlık ve bağlantı).
//
// Servis yalnızca Türkiye'den açılıyor (GitHub sunucularından zaman aşımı). Bu yüzden Türkiye'deki bir
// bilgisayardan yapılan her başarılı tarama sonucu collector/cache/kariyerkapisi.json dosyasına yazılır;
// servise ulaşılamayan taramalar bu önbelleği (süresi dolmamış ilanlar) + RSS'teki yeni başlıkları kullanır.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { readFeed } from './rss.mjs';
import { tidyTitle, centralPeriod } from '../olay.mjs';

export const id = 'kariyerkapisi';
export const name = 'Kariyer Kapısı (e-Devlet)';
export const homepage = 'https://kariyerkapisi.gov.tr/isealim';
export const tier = 'resmi';
export const expectItems = true;
/** Ayrıntı servisi yurt dışından açılmaz; ev görevi her gün tazeler. Kayıt en çok bu kadar günlükse kaynak "çalışıyor" sayılır. */
export const cacheDays = 1;

const API = process.env.KK_API_BASE || 'https://api.kariyerkapisi.gov.tr/api';
const CACHE_URL = new URL('../cache/kariyerkapisi.json', import.meta.url);

async function readCache(ctx) {
  try {
    const data = JSON.parse(await readFile(CACHE_URL, 'utf8'));
    return { savedAt: data.savedAt || null, items: (data.items || []).filter((it) => it?.idKey && (!it.deadline || it.deadline >= ctx.today)) };
  } catch {
    return { savedAt: null, items: [] };
  }
}

async function writeCache(ctx, items) {
  try {
    await mkdir(new URL('./', CACHE_URL), { recursive: true });
    const slim = items.map((it) => ({ ...it, body: (it.body || '').slice(0, 8000) }));
    await writeFile(CACHE_URL, `${JSON.stringify({ savedAt: ctx.today, items: slim }, null, 1)}\n`, 'utf8');
  } catch {
    // Önbellek yazılamazsa tarama yine de sürer
  }
}
const RSS = 'https://kariyerkapisi.gov.tr/RSS';
const MAX_DETAILS = 90;
const ANTALYA_RE = /antalya|alanya|manavgat|serik|kumluca|korkuteli|gazipasa|finike|elmali|akdeniz universitesi/;
const OFFICE_RE = /buro|katip|sekreter|memur|veri hazirlama|veri giris|bilgisayar isletmeni|hasta kayit|mubasir|santral|vhki|idari destek/;
const SKIP_RE =/ogretim (?:uyesi|gorevlisi|elemani)|arastirma gorevlisi|akademik|ogrenci al|stajyer|staj /;

function post(ctx, path, body, opts = {}) {
  return ctx.fetchJson(API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    timeoutMs: 12000,
    retries: 0,
    ...opts,
  });
}

/** "TARIM VE ORMAN BAKANLIĞI" → "Tarım ve Orman Bakanlığı" */
function tidyName(s) {
  const lower = String(s || '').trim().toLocaleLowerCase('tr');
  return lower
    .replace(/(^|[\s(\-])(\p{L})/gu, (_, pre, ch) => pre + ch.toLocaleUpperCase('tr'))
    .replace(/ (Ve|İle) /g, (m) => m.toLocaleLowerCase('tr'));
}

/** İlan metinlerindeki [justify], [size=14pt] gibi biçim etiketlerini atar. */
function plain(ctx, text) {
  return ctx.cleanText(String(text || '').replace(/\[\/?[a-z*][^\]\n]{0,40}\]/gi, ' '));
}

const clock = (stamp) => { const t = /T(\d{2}:\d{2})/.exec(stamp || '')?.[1]; return t && t !== '00:00' ? t : null; };
const day = (stamp) => (/^\d{4}-\d{2}-\d{2}/.test(stamp || '') ? stamp.slice(0, 10) : null);

/** "Destek Personeli (Dp01) (Kadın) - B Sınıfı Ehliyet Şartı Olan Birimler" → "Destek Personeli (Kadın)" */
function roleName(title) {
  return String(title || '')
    .split(/\s+[-–—]\s+/)[0]
    .replace(/\(\s*[A-Za-zÇĞİÖŞÜçğıöşü]{1,4}\s?-?\d{1,3}\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "ANTALYA / MURATPAŞA" → "Muratpaşa", "ANTALYA" → "Antalya" */
function placeName(il) {
  const parts = String(il || '').split('/').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  return tidyName(parts[parts.length - 1]);
}

async function fromRss(ctx) {
  const feed = await readFeed(ctx, RSS);
  return feed
    .filter((it) => it.title && it.url && !SKIP_RE.test(ctx.fold(`${it.title} ${(it.categories || []).join(' ')}`)))
    .map((it) => ({
      idKey: `kk:${/[?&]i=([\w-]+)/.exec(it.url)?.[1] || it.url}`,
      title: tidyName(ctx.cleanText(it.title)),
      url: it.url,
      officialUrl: it.url,
      applyUrl: it.url,
      publishedAt: it.publishedAt || null,
      deadline: null,
      summary: (it.categories || []).join(', '),
    }));
}

export async function fetchListings(ctx) {
  let list;
  try {
    list = await post(ctx, '/ilan/SearchIlanPublic', { krM_ID: 0, searchText: '', il: '0', ilanTuru: '0' });
    if (!Array.isArray(list)) throw new Error('Beklenmeyen yanıt');
  } catch {
    const [{ savedAt, items: cached }, feed] = await Promise.all([readCache(ctx), fromRss(ctx).catch(() => [])]);
    if (!cached.length && !feed.length) throw new Error('Servise ve RSS beslemesine ulaşılamadı');
    const known = new Set(cached.map((it) => it.idKey));
    const merged = [...cached, ...feed.filter((it) => !known.has(it.idKey))];
    merged.cachedAt = savedAt || '1970-01-01';
    return merged;
  }

  const items = [];
  for (const row of list) {
    if (!row?.guid || !row.ilanBaslik) continue;
    if (row.sonDurumu && !/aktif/i.test(row.sonDurumu)) continue;
    if (SKIP_RE.test(ctx.fold(`${row.ilanBaslik} ${row.ilanTuru || ''}`))) continue;
    const url = `https://kariyerkapisi.gov.tr/IlanDetay?i=${row.guid}`;
    const unit = row.birimAdi && row.birimAdi !== row.kurumAdi ? ` – ${tidyName(row.birimAdi)}` : '';
    items.push({
      guid: row.guid,
      idKey: `kk:${row.guid}`,
      title: tidyTitle(tidyName(ctx.cleanText(row.ilanBaslik))),
      institution: tidyName(row.kurumAdi) + unit,
      url,
      officialUrl: url,
      applyUrl: /^https?:\/\//.test(row.basvuruLinki || '') ? row.basvuruLinki : url,
      // Onay tarihi ilan düzeltilince yenilenir; başvuru başlangıcı daha eskiyse yayın günü odur
      publishedAt: [day(row.onayDate), day(row.basTarih)].filter(Boolean).sort()[0] || null,
      deadline: day(row.bitTarih),
      deadlineTime: clock(row.bitTarih),
      summary: [row.ilanTuru, day(row.basTarih) && `Başvuru başlangıcı: ${day(row.basTarih).split('-').reverse().join('.')}`].filter(Boolean).join(' · '),
    });
  }

  // Ayrıntı: ilan metni + alt ilanlar (unvan ve aranan nitelikler)
  // ÖSYM yerleştirmesine ait kurum duyuruları tek kayıtta toplanacağı için ayrıntıları istenmez
  await ctx.mapLimit(items.filter((it) => !centralPeriod(it.title, it.summary)).slice(0, MAX_DETAILS), 4, async (it) => {
    const [preview, subs] = await Promise.all([
      post(ctx, '/ilan/GetIlanPreviewPublic', { ilanGuid: it.guid }, { retries: 0 }).catch(() => null),
      post(ctx, '/altilan/GetAltIlanInfoByIlanIdPublic', { ilanGuid: it.guid }, { retries: 0 }).catch(() => null),
    ]);
    const parts = [];
    if (preview?.ilanMetni) parts.push(plain(ctx, preview.ilanMetni));
    if (/^https?:\/\//.test(preview?.eDevletServisURL || '')) it.applyUrl = preview.eDevletServisURL;

    // Kadro bazında değerlendirme: hangi unvan lise düzeyinde ve Antalya'da kontenjanı var mı?
    const homeLocal = ANTALYA_RE.test(ctx.fold(`${it.title} ${it.institution}`));
    const all = (Array.isArray(subs) ? subs : []).map((sub) => {
      const title = plain(ctx, sub.ilanBaslik);
      const text = plain(ctx, sub.ilanMetni);
      const f = ctx.fold(`${title} ${text}`);
      const lise = /ortaogretim|(?<![a-z])lise(?![a-z])/.test(f);
      const higher = /lisans|yuksekogretim|yuksekokul|fakulte/.test(f);
      const quotas = Array.isArray(sub.kontenjanList) ? sub.kontenjanList : [];
      const count = (list) => list.reduce((n, q) => n + (Number(q?.kontenjan) || 0), 0);
      const localQuotas = homeLocal ? quotas : quotas.filter((q) => ANTALYA_RE.test(ctx.fold(q?.il || '')));
      const local = count(localQuotas);
      const level = lise ? 'lise' : /on ?lisans|meslek yuksekokul/.test(f) ? 'onlisans' : higher ? 'lisans' : /ilkogretim|ilkokul|ortaokul/.test(f) ? 'ilk' : null;
      return {
        title: tidyName(title), text, open: lise || !higher, office: OFFICE_RE.test(ctx.fold(title)), hasQuota: quotas.length > 0, local,
        total: count(quotas), level, places: [...new Set(localQuotas.map((q) => placeName(q?.il)).filter(Boolean))],
      };
    });
    // Arayüz için kadro listesi: aynı unvanın alt kırılımları ("… - B sınıfı ehliyet") tek satırda toplanır
    const byName = new Map();
    const levelRank = { ilk: 0, lise: 1, onlisans: 2, lisans: 3 };
    for (const s of all) {
      const name = roleName(s.title);
      if (!name) continue;
      const cur = byName.get(name) || { name, count: 0, local: 0, level: null, open: false, office: false, places: [] };
      cur.count += s.total;
      cur.local += s.open ? s.local : 0;
      cur.open = cur.open || s.open;
      cur.office = cur.office || (s.open && s.office);
      if (s.level && (cur.level == null || levelRank[s.level] < levelRank[cur.level])) cur.level = s.level;
      for (const p of s.open ? s.places : []) if (!cur.places.includes(p)) cur.places.push(p);
      byName.set(name, cur);
    }
    if (byName.size) {
      it.roles = [...byName.values()].map((r) => ({
        name: r.name, count: r.count || null, level: r.level, local: r.local || null, places: r.places.slice(0, 6),
        fit: !r.open ? 'kapali' : r.office ? 'hedef' : 'acik',
      }));
      const sum = it.roles.reduce((n, r) => n + (r.count || 0), 0);
      if (sum) it.headcount = sum;
    }
    const open = all.filter((s) => s.open);
    for (const s of open.length ? open : all) {
      parts.push(`${s.title}: ${s.text}${s.open && s.local ? ` Antalya kontenjanı: ${s.local}.` : ''}`);
    }
    if (parts.length) it.body = parts.join('\n').slice(0, 30000);
    if (!all.length) return;

    const names = (list) => [...new Set(list.map((s) => s.title))].slice(0, 5).join(', ');
    const office = open.filter((s) => s.office);
    const quotaKnown = open.length > 0 && open.every((s) => s.hasQuota);
    const localOpen = open.filter((s) => s.local > 0);
    const localOffice = office.filter((s) => s.local > 0);
    const localLine = (list) => `Antalya kontenjanı var: ${[...new Set(list.map((s) => `${s.title} (${s.local})`))].slice(0, 5).join(', ')}`;
    const base = { scope: 'ulusal', positions: [], tags: ['Kariyer Kapısı'] };
    if (open.length) it.summary += ` · Lise mezunlarına açık görünen kadrolar: ${names(open)}`;

    if (!open.length) {
      it.fixed = { ...base, level: 'uygun_degil', score: 12, reasons: [], warnings: ['İlandaki kadroların tümü önlisans ya da lisans mezuniyeti istiyor'] };
    } else if (quotaKnown && !localOpen.length) {
      it.fixed = { ...base, level: 'uygun_degil', score: 18, reasons: [`Lise mezunlarına açık görünen kadro: ${names(open)}`], warnings: ['Bu kadroların Antalya kontenjanı yok'] };
    } else if (!office.length) {
      it.fixed = {
        ...base,
        scope: localOpen.length ? 'antalya' : 'ulusal',
        cities: localOpen.length ? ['Antalya'] : [],
        level: 'incele',
        score: 48,
        tags: ['Kariyer Kapısı', 'Lise'],
        reasons: [`Lise mezunlarına açık görünen kadro: ${names(open)}`, localOpen.length ? localLine(localOpen) : null].filter(Boolean),
        warnings: ['Büro/kâtiplik kadrosu yok ya da önlisans–lisans istiyor; lise düzeyinde yalnızca bu kadrolar açık'],
      };
    } else if (quotaKnown && !localOffice.length) {
      it.fixed = {
        ...base,
        level: 'incele',
        score: 50,
        positions: [...new Set(office.map((s) => s.title))].slice(0, 4),
        tags: ['Kariyer Kapısı', 'Lise'],
        reasons: [`Lise düzeyinde büro kadrosu var: ${names(office)}`],
        warnings: ['Bu büro kadrosunun Antalya kontenjanı görünmüyor; başka ilde çalışmayı düşünüyorsanız inceleyin'],
      };
    } else if (localOffice.length) {
      it.summary += ` · ${localLine(localOffice)}`;
    }
  });

  const out = items.map(({ guid, ...rest }) => rest);
  await writeCache(ctx, out);
  return out;
}
