// Günlük toplayıcı: kaynakları tarar, ilanları profile göre değerlendirir,
// site/data/listings.json dosyasını yazar ve ntfy bildirimi gönderir.
//
//   node collector/collect.mjs            → tara, yaz, bildir
//   node collector/collect.mjs --no-notify → bildirim gönderme
//   node collector/collect.mjs --only=resmigazete,osym → yalnızca seçili kaynaklar
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { SOURCES } from './sources/index.mjs';
import { fetchText, fetchJson, fetchBytes, mapLimit, absoluteUrl } from './http.mjs';
import { cleanText, fold, shortId, todayTR, addDays, daysBetween, parseTrDate, findDeadline, titleTokens, jaccard } from './normalize.mjs';
import { evaluate, locate } from './match.mjs';
import { rolesFromText, headline, plausibleCounts, tidyRoles } from './roles.mjs';
import { evaluateJob, familyOf, FAMILIES, jobStillListed } from './jobs.mjs';
import { centralPeriod, groupCentral, sameNotice, tidyTitle, applyFromBody } from './olay.mjs';
import { kamuChecks, jobChecks } from './checks.mjs';
import { importance } from './onem.mjs';
import { buildDigest, sendNtfy, wasNotified } from './notify.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.KADRO_OUT || path.join(ROOT, 'site', 'data', 'listings.json');
const SOURCE_TIMEOUT_MS = 120000;
const MAX_LISTINGS = 700;
// Kurallar değişince artırılır: eski kurallarla değerlendirilmiş ve bugün görülmeyen kayıtlar taşınmaz
const RULES = 2;
// Resmî karşılığı bulunmayan haber en çok bu kadar gün listede kalır
const HABER_DAYS = 10;

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);

const RELEVANT_RE = /alim|alacak|alinacak|personel|memur|isci|katip|katib|sozlesmeli|kadro|yerlestirme|tercih|istihdam|sekreter/;
const INSTITUTION_RE = /^(.{3,120}?(?:Üniversitesi|Bakanlığı|Başkanlığı|Belediyesi|Müdürlüğü|Kurumu|Kurulu|Rektörlüğü|Valiliği|Kaymakamlığı|Komisyonu|Enstitüsü|Ajansı|Bankası|Hastanesi|Birliği|ÜNİVERSİTESİ|BAKANLIĞI|BAŞKANLIĞI|BELEDİYESİ|MÜDÜRLÜĞÜ|KURUMU|REKTÖRLÜĞÜ))/u;

const BELGE_LABELS = { klavye: 'Klavye sertifikası', bilgisayar: 'Bilgisayar işletmenliği sertifikası', ehliyet: 'B sınıfı ehliyet' };

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Zaman aşımı (${Math.round(ms / 1000)} sn)`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function canonicalUrl(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    for (const key of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(key)) u.searchParams.delete(key);
    return u.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

function inferApplyUrl(f) {
  if (/kariyer kapisi|isealimkariyerkapisi|kariyerkapisi/.test(f)) return 'https://kariyerkapisi.gov.tr/isealim';
  if (/iskur|is-kur|turkiye is kurumu/.test(f)) return 'https://esube.iskur.gov.tr/';
  if (/osym|merkezi yerlestirme|tercih kilavuzu/.test(f)) return 'https://ais.osym.gov.tr/';
  return null;
}

/** Gövdede desenin geçtiği yerin çevresini, sözcük sınırına hizalayarak döndürür. */
function snippet(body, foldedBody, re, radius = 150) {
  const m = re.exec(foldedBody);
  if (!m) return null;
  const start = Math.max(0, m.index - radius);
  const end = Math.min(body.length, m.index + m[0].length + radius);
  let s = body.slice(start, end);
  if (start > 0) s = s.replace(/^\S*\s/, '');
  if (end < body.length) s = s.replace(/\s\S*$/, '');
  return { text: s.trim(), start, end };
}

/** Kısa özetleri ilan metnindeki öğrenim/puan ve kadro cümleleriyle zenginleştirir. */
function buildSummary(summary, body) {
  if (!body || body.length < 400 || summary.length > 220) return summary;
  const fb = fold(body);
  if (fb.length !== body.length) return summary; // dizinler kaymışsa dokunma
  const picks = [
    snippet(body, fb, /ortaogretim|lise ve dengi|lise mezun|en az lise|p\s?\(?94/),
    snippet(body, fb, /buro personeli|zabit katib|veri hazirlama|tibbi sekreter|hasta kayit|destek personeli|buro memur|memur kadro/),
  ].filter(Boolean);
  if (!picks.length) return summary;
  const parts = [];
  if (picks.length === 2 && picks[0].start < picks[1].end && picks[1].start < picks[0].end) {
    parts.push(body.slice(Math.min(picks[0].start, picks[1].start), Math.max(picks[0].end, picks[1].end)).replace(/^\S*\s/, '').replace(/\s\S*$/, '').trim());
  } else {
    for (const p of picks.sort((a, b) => a.start - b.start)) parts.push(p.text);
  }
  return `${summary ? summary + ' ' : ''}İlan metninden: “…${parts.join('… …')}…”`.slice(0, 900);
}

function normalizeItem(raw, source, today) {
  const sector = source.sector === 'ozel' || raw.sector === 'ozel' ? 'ozel' : 'kamu';
  // Kaynak site "PART TIME" sözünü Türkçe kurala göre küçültünce "Part Tıme" oluyor
  const title = (sector === 'kamu' ? tidyTitle(cleanText(raw.title)) : cleanText(raw.title).replace(/(part|full)([ -])tıme/gi, (_, a, b) => `${a}${b}Time`)).slice(0, 220);
  const url = canonicalUrl(raw.url);
  if (!title || !url || !/^https?:/i.test(url)) return null;
  const body = cleanText(raw.body).slice(0, 30000);
  const tier = source.tier || (sector === 'ozel' ? 'ozel' : 'arsiv');
  // İlan metninden alıntı yalnızca resmî kaynakta yapılır; haber ve arşiv sitelerinin metni yayımlanmaz
  const rawSummary = cleanText(raw.summary).slice(0, 600);
  const summary = tier === 'resmi' && !raw.fixed ? buildSummary(rawSummary, body) : rawSummary;
  let publishedAt = raw.publishedAt ? parseTrDate(String(raw.publishedAt)) : null;
  if (publishedAt && daysBetween(today, publishedAt) > 1) publishedAt = null;
  let deadline = raw.deadline ? parseTrDate(String(raw.deadline)) : null;
  if (!deadline) deadline = findDeadline(`${title}. ${summary}. ${body}`, publishedAt)?.date || null;
  // Yayım tarihinden önceki ya da 1 yıldan uzak "son tarih" hatalı ayrıştırmadır
  if (deadline && ((publishedAt && deadline < publishedAt) || daysBetween(today, deadline) > 365)) deadline = null;
  // Arşivden gelen eski kayıtlar: 60 günden eski ve geçerli son tarihi olmayan ilanları alma
  if (publishedAt && daysBetween(publishedAt, today) > 60 && !(deadline && deadline >= today)) return null;
  const institution = cleanText(raw.institution).slice(0, 140) || (sector === 'kamu' ? INSTITUTION_RE.exec(title)?.[1]?.trim() : null) || null;
  const f = fold(`${title} ${summary} ${body}`);
  return {
    id: shortId(raw.idKey || url),
    sector,
    facts: sector === 'ozel' && raw.facts && typeof raw.facts === 'object' ? raw.facts : null,
    multiCity: raw.multiCity === true,
    fixed: raw.fixed || null,
    roles: Array.isArray(raw.roles) && raw.roles.length ? raw.roles : null,
    headcount: Number.isFinite(raw.headcount) && raw.headcount > 0 ? raw.headcount : sector === 'kamu' ? headline(title).count : null,
    rolesNote: cleanText(raw.rolesNote).slice(0, 200) || null,
    title,
    institution,
    source: source.id,
    sourceName: source.name,
    tier,
    central: sector === 'kamu' ? raw.central || centralPeriod(title, tier === 'haber' ? '' : rawSummary) : null,
    centralEvent: raw.centralEvent === true,
    deadlineTime: /^\d{2}:\d{2}$/.test(raw.deadlineTime || '') ? raw.deadlineTime : null,
    url,
    applyUrl: canonicalUrl(raw.applyUrl || '') || (sector === 'kamu' ? inferApplyUrl(f) : null),
    officialUrl: canonicalUrl(raw.officialUrl || '') || null,
    publishedAt,
    deadline,
    cities: Array.isArray(raw.cities) ? raw.cities : [],
    summary,
    body,
    priority: source.priority,
  };
}

/** Kaynağın sağlık bilgisi: bugün okundu mu, okunmadıysa kaç gündür okunamıyor? */
function health(source, prev, today, { count = 0, error = null, cachedAt = null }) {
  const stopped = /tarama durduruldu/.test(error || '');
  const ok = !error;
  return {
    id: source.id, name: source.name, sector: source.sector === 'ozel' ? 'ozel' : 'kamu', tier: source.tier || null, url: source.homepage,
    ok, state: stopped ? 'durduruldu' : !ok ? 'hata' : cachedAt ? 'onbellek' : 'ok',
    count, error, cachedAt,
    lastOk: ok ? cachedAt || today : prev?.lastOk || null,
    failDays: ok ? 0 : (prev?.failDays || 0) + (prev?.checked === today && prev?.ok === false ? 0 : 1),
    checked: today,
  };
}

async function runSource(source, ctx, prev) {
  const started = Date.now();
  try {
    const items = await withTimeout(source.fetchListings(ctx), source.timeoutMs || SOURCE_TIMEOUT_MS, source.id);
    const cachedAt = items?.cachedAt || null; // site yanıt vermedi, depodaki önbellek kullanıldı
    const list = (items || []).map((raw) => normalizeItem(raw, source, ctx.today)).filter(Boolean);
    const kept = source.needsFilter ? list.filter((l) => RELEVANT_RE.test(fold(`${l.title} ${l.summary}`))) : list;
    // Önbellekten gelen ilan bugün görülmüş sayılmaz
    if (cachedAt && source.sector === 'ozel') for (const it of kept) it.seenAt = cachedAt;
    // Her gün onlarca ilan veren kaynak birden boş dönerse bu "ilan yok" değil, bozulmuş okuma demektir
    if (source.expectItems && !kept.length && (prev?.count || 0) >= 5) throw new Error('Hiç ilan okunamadı (sayfa yapısı değişmiş olabilir)');
    console.log(`  ✓ ${source.name}: ${kept.length} ilan (${Date.now() - started} ms)`);
    return { status: health(source, prev, ctx.today, { count: kept.length, cachedAt }), items: kept };
  } catch (err) {
    console.log(`  ✗ ${source.name}: ${err.message}`);
    return { status: health(source, prev, ctx.today, { error: String(err.message).slice(0, 160) }), items: [] };
  }
}

const COMPANY_NOISE = new Set(['a.s', 'as', 'a.s.', 'ltd', 'sti', 'ltd.sti', 'san', 'tic', 've', 'anonim', 'limited', 'sirketi', 'sirket', 'ins', 'tur', 'turizm', 'gida', 'ith', 'ihr', 'paz', 'hiz', 'ozel', 'grup', 'group', 'gizli', 'firma']);
const companyKey = (name) => fold(name).replace(/[.,/()\-–]+/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !COMPANY_NOISE.has(w)).slice(0, 2).join(' ');
const titleKey = (title) => fold(title).replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Özel sektör: aynı işverenin aynı unvanlı ilanı farklı sitelerde ya da ilçelerde yinelenir; tek kayıt kalır. */
const jobKey = (item) => {
  const company = companyKey(item.institution || '');
  return company ? `${company}|${titleKey(item.title)}` : null;
};

function dedupeJobs(items) {
  const kept = new Map();
  for (const item of [...items].sort((a, b) => a.priority - b.priority)) {
    const key = jobKey(item) || `id|${item.id}`;
    const twin = kept.get(key);
    if (!twin) { kept.set(key, { ...item, mergedIds: [item.id] }); continue; }
    twin.mergedIds.push(item.id);
    if (!item.seenAt) twin.seenAt = null; // kopyalardan biri bugün görüldü
    if (!twin.facts?.detail && item.facts?.detail) twin.facts = { ...item.facts, district: twin.facts?.district || item.facts.district };
    if (!twin.deadline && item.deadline) twin.deadline = item.deadline;
    if (item.publishedAt && (!twin.publishedAt || item.publishedAt > twin.publishedAt)) twin.publishedAt = item.publishedAt;
  }
  return [...kept.values()];
}

/** Aynı ilanın farklı kaynaklardaki kopyalarını birleştirir (öncelikli kaynak kalır). */
function dedupe(items) {
  const sorted = [...items].sort((a, b) => a.priority - b.priority);
  const kept = [];
  for (const item of sorted) {
    const tokens = titleTokens(item.title);
    const twin = kept.find((k) => {
      if (k.id === item.id) return true;
      // ÖSYM yerleştirme kaydı kendi başınadır
      if (k.centralEvent || item.centralEvent) return false;
      if (k.source !== item.source && sameNotice(k, item)) return true;
      if (k.deadline && item.deadline && k.deadline !== item.deadline) return false;
      if (k.publishedAt && item.publishedAt && Math.abs(daysBetween(k.publishedAt, item.publishedAt)) > 4) return false;
      const sim = jaccard(k.tokens, tokens);
      // Farklı kaynaklar aynı ilana farklı başlık atar; son başvuru günü aynıysa daha gevşek eşik yeter
      if (k.deadline && k.deadline === item.deadline && k.source && item.source && k.source !== item.source) {
        if (sim >= 0.5) return true;
        // Biri diğerinin uzun hâli olabilir ("Bakanlık – Genel Müdürlük – …"): kısa başlığın çoğu ortaksa aynı ilandır
        const a = new Set(k.tokens);
        const b = new Set(tokens);
        let shared = 0;
        for (const t of b) if (a.has(t)) shared++;
        if (shared >= 3 && shared / Math.min(a.size, b.size) >= 0.6) return true;
      }
      return sim >= 0.72;
    });
    if (twin) {
      twin.mergedIds.push(item.id);
      if (!twin.deadline && item.deadline) twin.deadline = item.deadline;
      if (!twin.publishedAt && item.publishedAt) twin.publishedAt = item.publishedAt;
      if (!twin.applyUrl && item.applyUrl) twin.applyUrl = item.applyUrl;
      if (!twin.officialUrl && item.officialUrl) twin.officialUrl = item.officialUrl;
      if (!twin.institution && item.institution) twin.institution = item.institution;
      // Kadro bazında (yapısal) değerlendirme varsa, metinden tahmin edilene tercih edilir
      if (!twin.fixed && item.fixed) twin.fixed = item.fixed;
      if (!twin.roles && item.roles) { twin.roles = item.roles; twin.headcount = item.headcount || twin.headcount; }
      if (!twin.rolesNote && item.rolesNote) twin.rolesNote = item.rolesNote;
      if (item.tier === 'resmi' && (item.summary || '').length > (twin.summary || '').length) twin.summary = item.summary;
      // Resmî metin varken haber metni kullanılmaz
      const official = item.tier === 'resmi';
      if (item.body && (official === twin.bodyOfficial ? item.body.length > (twin.body || '').length : official || !twin.body)) { twin.body = item.body; twin.bodyOfficial = official; }
      if (!twin.deadlineTime && item.deadlineTime && item.deadline === twin.deadline) twin.deadlineTime = item.deadlineTime;
      if (!twin.headcount && item.headcount) twin.headcount = item.headcount;
      if (item.source !== twin.source && !twin.also.some((x) => x.name === item.sourceName)) twin.also.push({ name: item.sourceName, url: item.url });
    } else {
      kept.push({ ...item, tokens, bodyOfficial: item.tier === 'resmi' && Boolean(item.body), also: [], mergedIds: item.mergedIds || [item.id] });
    }
  }
  return kept;
}

async function readPrevious() {
  try {
    const data = JSON.parse(await readFile(OUT, 'utf8'));
    return { listings: Array.isArray(data.listings) ? data.listings : [], digestDate: data.digestDate || null, warnDate: data.warnDate || null, rules: data.rules || 1, sources: Array.isArray(data.sources) ? data.sources : [] };
  } catch {
    return { listings: [], digestDate: null, warnDate: null, rules: RULES, sources: [] };
  }
}

const LEVEL_ORDER = { uygun: 0, incele: 1, uygun_degil: 2 };

async function main() {
  const profile = JSON.parse(await readFile(path.join(ROOT, 'collector', 'profile.json'), 'utf8'));
  const today = todayTR();
  const active = SOURCES.filter((s) => !only.length || only.includes(s.id)).map((s, i) => ({ priority: i, ...s }));
  console.log(`Kadro Takip toplayıcı — ${today} — ${active.length} kaynak`);

  const { listings: previous, digestDate: prevDigestDate, warnDate: prevWarnDate, rules: prevRules, sources: prevSources } = await readPrevious();
  const prevStatus = new Map(prevSources.map((x) => [x.id, x]));
  // Özel sektör kaynakları daha önce okunan ilanın şartlarını yeniden okumaz
  const prevByUrl = new Map(previous.filter((p) => p.url).map((p) => [p.url, p]));
  const known = (url) => prevByUrl.get(canonicalUrl(url)) || null;
  const ctx = { today, profile, fetchText, fetchJson, fetchBytes, mapLimit, absoluteUrl, cleanText, fold, parseTrDate, findDeadline, addDays, known };
  const results = await Promise.all(active.map((s) => runSource(s, ctx, prevStatus.get(s.id))));
  const all = results.flatMap((r) => r.items);
  const kamu = groupCentral(all.filter((i) => i.sector !== 'ozel').sort((a, b) => a.priority - b.priority));
  const fetched = [...dedupe(kamu), ...dedupeJobs(all.filter((i) => i.sector === 'ozel'))];

  const validSources = new Set(SOURCES.map((s) => s.id));
  // Kaynak listesinden çıkarılan bir özel sektör sitesinin ilanları jobStillListed kuralıyla düşer
  const prevById = new Map(previous.filter((p) => validSources.has(p.source) || p.sector === 'ozel').map((p) => [p.id, p]));

  const listings = [];
  const seenIds = new Set();
  for (const item of fetched) {
    // Kayıt önceki taramada başka bir kaynağın kimliğiyle yayımlandıysa o kimlik korunur: kullanıcının notu ve durumu kaybolmaz
    item.id = item.mergedIds.find((id) => prevById.has(id)) || item.id;
    const aka = item.mergedIds.filter((id) => id !== item.id);
    if (item.sector === 'ozel') {
      const result = evaluateJob(item, profile, today);
      for (const id of item.mergedIds) seenIds.add(id);
      // Hedef dışı ya da şartı tutmayan özel sektör ilanı listeye alınmaz
      if (result.match.level === 'uygun_degil') continue;
      const firstSeen = item.mergedIds.map((id) => prevById.get(id)?.firstSeen).filter(Boolean).sort()[0] || today;
      const f = item.facts || {};
      listings.push({
        id: item.id,
        sector: 'ozel',
        family: result.family,
        title: item.title,
        institution: item.institution,
        source: item.source,
        sourceName: item.sourceName,
        url: item.url,
        applyUrl: item.applyUrl || item.url,
        officialUrl: null,
        publishedAt: item.publishedAt,
        firstSeen,
        lastSeen: item.seenAt || today,
        deadline: item.deadline,
        cities: ['Antalya'],
        scope: 'antalya',
        positions: [],
        roles: [],
        rolesTotal: 0,
        rolesNote: null,
        headcount: null,
        kind: null,
        summary: '',
        facts: {
          district: f.district || null, work: f.work || null, model: f.model || null, branch: f.branch || null,
          edu: f.edu || null, eduPref: f.eduPref === true, exp: f.exp || null, expYears: f.expYears || null,
          lang: f.lang || [], langPref: f.langPref || [], age: f.age || null, male: f.male === true, driving: f.driving === true,
          office: f.office === true, detail: f.detail === true, multiCity: item.multiCity === true,
          sales: f.sales === true, commission: f.commission === true, service: f.service === true, until: f.until || null, v: f.v || 1,
          remote: result.remote === true, local: f.local !== false, salary: f.salary || null, count: f.count || null,
        },
        match: { ...result.match, checks: jobChecks({ facts: { ...f, remote: result.remote }, family: result.family === 'evden' ? familyOf(item.title) : result.family, multiCity: item.multiCity }, profile, today) },
        ...(aka.length ? { aka } : {}),
        tags: result.tags,
        isNew: firstSeen === today,
      });
      continue;
    }
    let loc = locate(item, profile);
    let result;
    if (item.fixed) {
      // Elle eklenen ilan: değerlendirme dosyada verilmiştir
      const fx = item.fixed;
      loc = { scope: fx.scope || 'ulusal', cities: fx.cities || [], note: null };
      const text = evaluate({ ...item, scope: loc.scope, cities: loc.cities, locationNote: loc.note }, profile, today);
      result = {
        criteria: text.criteria,
        match: { level: fx.level || 'incele', score: fx.score ?? 60, reasons: fx.reasons || [], warnings: fx.warnings || [] },
        tags: fx.tags || [],
        positions: fx.positions || [],
      };
    } else {
      result = evaluate({ ...item, scope: loc.scope, cities: loc.cities, locationNote: loc.note }, profile, today);
    }
    // Aranan kadrolar: yapısal kaynak verdiyse o, yoksa başlık ve metinden çıkarım
    const head = headline(item.title);
    let rawRoles = item.roles;
    if (!rawRoles) {
      const eduClosed = result.match.warnings.some((w) => w.startsWith('Öğrenim şartı önlisans/lisans'));
      rawRoles = plausibleCounts(rolesFromText(item.title, item.body), item.headcount || head.count).map((r) => (eduClosed && r.fit === 'hedef' ? { ...r, fit: null } : r));
    }
    const tidy = tidyRoles(rawRoles);
    const firstSeen = item.mergedIds.map((id) => prevById.get(id)?.firstSeen).filter(Boolean).sort()[0] || today;
    for (const id of item.mergedIds) seenIds.add(id);
    const base = {
      id: item.id,
      sector: 'kamu',
      title: item.title,
      institution: item.institution,
      source: item.source,
      sourceName: item.sourceName,
      tier: item.tier,
      url: item.url,
      publishedAt: item.publishedAt,
      firstSeen,
      deadline: item.deadline,
      cities: loc.cities,
      scope: loc.scope,
      headcount: item.headcount || head.count || null,
      kind: head.kind,
      ...(aka.length ? { aka } : {}),
      isNew: firstSeen === today,
    };
    // Başvurulamayacak ilanın yalnızca künyesi yayımlanır (dosya küçük kalır)
    if (result.match.level === 'uygun_degil') {
      listings.push({ ...base, match: { level: 'uygun_degil', score: result.match.score, reasons: [], warnings: result.match.warnings.slice(0, 2) }, tags: [], roles: [] });
      continue;
    }
    const checks = item.fixed?.checks || kamuChecks({ scope: loc.scope, cities: loc.cities, locationNote: loc.note, roles: tidy.roles }, result.criteria, profile);
    const important = importance({ title: item.title, tier: item.tier, scope: loc.scope, locationNote: loc.note, level: result.match.level, roles: tidy.roles }, result.criteria, profile);
    listings.push({
      ...base,
      ...(important ? { important } : {}),
      family: familyOf(`${item.title} ${result.positions.join(' ')} ${tidy.roles.filter((r) => r.fit === 'hedef').map((r) => r.name).join(' ')}`),
      applyUrl: (item.bodyOfficial && applyFromBody(item.body)) || item.applyUrl,
      officialUrl: item.officialUrl || null,
      ...(item.deadlineTime ? { deadlineTime: item.deadlineTime } : {}),
      ...(item.related ? { related: item.related } : {}),
      ...(item.also?.length ? { also: item.also.slice(0, 3) } : {}),
      positions: result.positions,
      roles: tidy.roles,
      rolesTotal: tidy.total,
      rolesNote: item.rolesNote || null,
      summary: item.tier === 'resmi' ? item.summary : '',
      match: { ...result.match, checks },
      tags: result.tags,
    });
  }

  // Bugün kaynakta görünmeyen ama süresi dolmamış eski ilanları koru
  const sourceState = new Map(results.map((r) => [r.status.id, r.status.state]));
  const liveJobKeys = new Set(listings.filter((l) => l.sector === 'ozel').map(jobKey).filter(Boolean));
  for (const old of prevById.values()) {
    if (seenIds.has(old.id)) continue;
    if (only.length && !only.includes(old.source)) { listings.push({ ...old, isNew: false }); continue; }
    if (old.sector !== 'ozel') {
      const haber = SOURCES.find((x) => x.id === old.source)?.tier === 'haber';
      if (prevRules !== RULES && (haber || old.match?.level !== 'uygun_degil')) continue;
      if (centralPeriod(old.title) || (haber && daysBetween(old.firstSeen || today, today) > HABER_DAYS)) continue;
      // Aynı ilan bugün başka bir kaynaktan geldiyse eskisi taşınmaz
      if (listings.some((l) => l.sector === 'kamu' && sameNotice(l, old))) continue;
    }
    // Özel sektör ilanı kaynağından kalktıysa (doldu ya da kapandı) birkaç gün sonra listeden düşer
    if (old.sector === 'ozel') {
      const key = jobKey(old);
      if (key && liveJobKeys.has(key)) continue; // aynı ilan bugün başka bir kaynaktan geldi
      if (!jobStillListed(old, sourceState.get(old.source), today)) continue;
    }
    listings.push({ ...old, isNew: old.firstSeen === today });
  }

  const pruned = listings.filter((l) => {
    const age = daysBetween(l.firstSeen || today, today);
    if (l.deadline) return l.deadline >= today; // süresi dolan ilan listeden düşer; başvurulanlar uygulamada saklıdır
    if (l.sector === 'ozel') return true; // kaynağında göründüğü sürece kalır
    if (l.match?.level === 'uygun_degil') return age <= 10;
    return age <= 30;
  });
  pruned.sort(
    (a, b) =>
      (LEVEL_ORDER[a.match.level] ?? 3) - (LEVEL_ORDER[b.match.level] ?? 3) ||
      b.match.score - a.match.score ||
      String(a.deadline || '9999').localeCompare(String(b.deadline || '9999')),
  );
  const finalList = pruned.slice(0, MAX_LISTINGS);
  for (const l of finalList) l.notified = wasNotified(prevById.get(l.id), l.firstSeen, today);

  // Bildirim veriden önce: gönderilen ilanlar "bildirildi" diye işaretlenip öyle kaydedilir.
  // digestDate = günlük bildirim taramasının tamamlandığı gün; iş akışı aynı gün ikinci kez tarayıp bildirmez.
  const okSources = results.filter((r) => r.status.ok).length;
  let digestDate = prevDigestDate;
  let warnDate = prevWarnDate;
  if (!flag('no-notify')) {
    const ntfy = { topic: process.env.NTFY_TOPIC, server: process.env.NTFY_SERVER || undefined, click: process.env.SITE_URL };
    if (okSources === 0) {
      // Hiçbir kaynağa ulaşılamadı: gün işaretlenmez, sonraki tetik yeniden dener. Uyarı günde bir kez gider.
      if (warnDate !== today) {
        const sent = await sendNtfy({ title: 'İlan kaynaklarına ulaşılamadı', message: 'Tarama başarısız oldu; gün içinde yeniden denenecek.', priority: 3, tags: ['warning'] }, ntfy);
        console.log(sent.sent ? 'Bildirim gönderildi: kaynaklara ulaşılamadı' : `Bildirim gönderilmedi: ${sent.reason}`);
        if (sent.sent) warnDate = today;
      }
    } else {
      const digest = buildDigest(finalList, today, { notifyWhenEmpty: profile.bildirim?.yeniIlanYoksaDaHaberVer !== false, site: process.env.SITE_URL || '' });
      let delivered = true;
      if (digest) {
        const sent = await sendNtfy(digest, ntfy);
        delivered = sent.sent;
        console.log(sent.sent ? `Bildirim gönderildi: ${digest.title}` : `Bildirim gönderilmedi: ${sent.reason}`);
      } else {
        console.log('Bildirilecek yeni ilan yok.');
      }
      if (delivered) {
        for (const l of finalList) l.notified = true;
        digestDate = today;
      }
    }
  }

  const output = {
    generatedAt: new Date().toISOString(),
    rules: RULES,
    digestDate,
    warnDate,
    profile: {
      puanTuru: profile.puanTuru,
      puan: profile.puan,
      ogrenim: profile.ogrenim,
      alan: profile.alan,
      iller: profile.iller,
      belgeler: (profile.belgeler || []).map((b) => BELGE_LABELS[b] || b),
    },
    families: FAMILIES.map(({ id, label, short }) => ({ id, label, short })),
    sources: results.map((r) => r.status),
    listings: finalList,
  };
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(output) + '\n', 'utf8');

  const counts = finalList.reduce((acc, l) => ((acc[l.match.level] = (acc[l.match.level] || 0) + 1), acc), {});
  const nOzel = finalList.filter((l) => l.sector === 'ozel').length;
  const fresh = finalList.filter((l) => l.isNew && l.scope !== 'diger' && l.match.level !== 'uygun_degil');
  console.log(`Toplam ${finalList.length} ilan (kamu ${finalList.length - nOzel}, özel ${nOzel}) — uygun ${counts.uygun || 0}, incele ${counts.incele || 0}, uygun değil ${counts.uygun_degil || 0}; bugün yeni ve ilgili: ${fresh.length}`);

  const waiting = finalList.filter((l) => l.notified === false && l.scope !== 'diger' && l.match.level !== 'uygun_degil').length;
  if (waiting) console.log(`Bildirim bekleyen ilan: ${waiting} (bir sonraki günlük bildirimde yer alacak)`);
  if (okSources === 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
