// Yalnızca Türkiye'den açılan kaynakların önbelleğini bu bilgisayardan tazeler ve depoya gönderir.
//
// Kariyer Kapısı'nın ayrıntı servisi, resmî kamu ilan listesi (kamuilan.sbb.gov.tr) ve İşin Olsun yurt dışındaki
// sunuculara yanıt vermiyor. Görev günde üç kez (10.15, 14.15, 18.15) çalışır; GitHub'daki tarama bu kaynaklar için collector/cache/<kaynak>.json dosyasındaki kopyayı kullanıyor.
// Bu betik o kopyaları yeniler:
//   1. depoyu günceller,
//   2. yalnızca bu kaynakları tarar (bildirim göndermez, listings.json'a dokunmaz),
//   3. önbellek değiştiyse commit edip gönderir; gönderim GitHub'daki taramayı ve günün bildirimini başlatır,
//   4. önbellek değişmediyse ama gündüzse ve bugünün bildirimi gitmediyse ya da son tarama 2 saatten eskiyse küçük bir tetik dosyası
//      (collector/tetik.json) gönderir: GitHub'ın kendi zamanlayıcısı saatlerce geciktiği için günün
//      taraması bu gönderime dayanır, "değişiklik yok" diye atlanamaz.
//
//   node tools/kariyer-kapisi-tazele.mjs            → çalışma kopyası temizse çalışır
//   node tools/kariyer-kapisi-tazele.mjs --sifirla  → yalnızca bu işe ayrılmış kopyada: önce origin/main'e sıfırlar
//   node tools/kariyer-kapisi-tazele.mjs --dene     → commit ve gönderim yapmaz; gönderim yetkisini sınar
//   node tools/kariyer-kapisi-tazele.mjs --zorla    → İşin Olsun bugün taranmış olsa da yeniden tarar
//
// İşin Olsun günde en çok bir kez taranır. Site otomatik isteği reddederse (403, robot doğrulaması, hız sınırı)
// toplayıcı önbelleğe "refused" tarihi yazar; bu betik o işareti depoya gönderir ve siteyi bir daha taramaz.
//
// Sonuç depo kökündeki tazele.log dosyasına yazılır (git bu dosyayı yok sayar).
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync, statSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { needsHomeTrigger } from '../collector/gunluk.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = [
  { id: 'kariyerkapisi', name: 'Kariyer Kapısı', kpss: true },
  { id: 'kamuilan', name: 'Kamu İlan', kpss: true },
  { id: 'isinolsun', name: 'İşin Olsun', oncePerDay: true },
];
const cacheRel = (id) => `collector/cache/${id}.json`;
const cachePath = (id) => path.join(ROOT, 'collector', 'cache', `${id}.json`);
const TMP_OUT = path.join(ROOT, 'collector', '.tmp-tazele.json');
const TRIGGER_REL = 'collector/tetik.json';
const LISTINGS = path.join(ROOT, 'site', 'data', 'listings.json');
const LOG = process.env.KADRO_LOG || path.join(ROOT, 'tazele.log');
const LOG_LINES = 300;

const args = process.argv.slice(2);
const RESET = args.includes('--sifirla');
const DRY = args.includes('--dene');
const FORCE = args.includes('--zorla');
// Görev penceresiz çalışır: git parola sormak yerine hata versin
const GIT_ENV = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };

const stamp = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'medium' }).format(new Date());

function log(msg) {
  const line = `[${stamp()}] ${msg}`;
  console.log(line);
  try {
    appendFileSync(LOG, `${line}\n`, 'utf8');
  } catch {
    // Günlük yazılamazsa iş yine sürer
  }
}

function trimLog() {
  try {
    const lines = readFileSync(LOG, 'utf8').split('\n');
    if (lines.length > LOG_LINES) writeFileSync(LOG, lines.slice(-LOG_LINES).join('\n'), 'utf8');
  } catch {
    // Henüz günlük yok
  }
}

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function git(argv, { timeout = 60000, tries = 1 } = {}) {
  for (let i = 1; ; i++) {
    try {
      return execFileSync('git', argv, {
        cwd: ROOT, env: GIT_ENV, encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
      }).trim();
    } catch (err) {
      if (i >= tries) {
        const why = String(err.stderr || err.message || '').trim().split('\n').slice(-2).join(' | ');
        throw new Error(`git ${argv[0]}: ${why}`);
      }
      sleep(8000);
    }
  }
}

function tryGit(argv) {
  try {
    git(argv);
  } catch {
    // Yapılacak bir şey yoksa hata verir; önemsenmez
  }
}

function readCache(id) {
  try {
    const text = readFileSync(cachePath(id), 'utf8');
    const data = JSON.parse(text);
    return {
      text, items: Array.isArray(data.items) ? data.items : [], savedAt: data.savedAt || null,
      refused: typeof data.refused === 'string' ? data.refused : null, mtime: statSync(cachePath(id)).mtimeMs,
    };
  } catch {
    return { text: null, items: [], savedAt: null, refused: null, mtime: 0 };
  }
}

/** Bugünün bildirimi gitti mi, son tarama ne zaman? GitHub'daki tarama bunları listings.json'a yazar. */
function published() {
  try {
    const data = JSON.parse(readFileSync(LISTINGS, 'utf8'));
    return { digestDate: data.digestDate || null, lastScan: data.generatedAt || null };
  } catch {
    return { digestDate: null, lastScan: null };
  }
}

function restore(id, before) {
  if (before.text != null) writeFileSync(cachePath(id), before.text, 'utf8');
}

function syncRepo() {
  if (RESET) {
    tryGit(['rebase', '--abort']);
    git(['fetch', '--quiet', 'origin', 'main'], { timeout: 90000, tries: 5 });
    git(['checkout', '--quiet', '--force', 'main']);
    git(['reset', '--quiet', '--hard', 'origin/main']);
    return;
  }
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branch !== 'main') throw new Error(`Dal main değil (${branch}); hiçbir şeye dokunulmadı`);
  if (git(['status', '--porcelain'])) throw new Error('Çalışma kopyasında kaydedilmemiş değişiklik var; hiçbir şeye dokunulmadı');
  git(['fetch', '--quiet', 'origin', 'main'], { timeout: 90000, tries: 5 });
  try {
    git(['rebase', '--quiet', 'origin/main']);
  } catch (err) {
    tryGit(['rebase', '--abort']);
    throw err;
  }
}

// Görev 15 dakikada kesilir; yeniden deneme ancak bu süre dolmadan başlar
const RETRY_UNTIL_MS = 8 * 60e3;
const STARTED = Date.now();

function collect(ids) {
  const run = spawnSync(process.execPath, ['collector/collect.mjs', '--no-notify', `--only=${ids.join(',')}`], {
    cwd: ROOT, env: { ...process.env, KADRO_OUT: TMP_OUT }, encoding: 'utf8', timeout: 240000, windowsHide: true,
  });
  rmSync(TMP_OUT, { force: true });
  if (run.status !== 0) {
    const why = String(run.stderr || run.stdout || run.error?.message || '').trim().split('\n').slice(-2).join(' | ');
    throw new Error(`Tarama başarısız: ${why}`);
  }
}

/** Ayrıntısı bu kez çekilemeyen ilanlarda bir önceki taramanın ayrıntısını korur. */
function keepDetails(fresh, old) {
  const oldById = new Map(old.map((it) => [it.idKey, it]));
  let kept = 0;
  const items = fresh.map((it) => {
    const prev = oldById.get(it.idKey);
    if (it.roles || it.body || !prev || !(prev.roles || prev.body)) return it;
    kept += 1;
    return { ...prev, title: it.title, deadline: it.deadline ?? prev.deadline };
  });
  return { items, kept };
}

/** Kariyer Kapısı: önbelleği yeni taramayla birleştirir. { ok, changed, note } döndürür; dosyayı son hâline getirir. */
function settleKariyerKapisi(id, before, after) {
  if (after.mtime === before.mtime) return { ok: false, changed: false, note: 'servise ulaşılamadı; önbellek olduğu gibi kaldı' };
  if (!after.items.length && before.items.length) {
    restore(id, before);
    return { ok: false, changed: false, note: `servis boş liste döndürdü; eldeki ${before.items.length} ilan korundu` };
  }
  const { items, kept } = keepDetails(after.items, before.items);
  const withRoles = items.filter((it) => it.roles?.length).length;
  // Kaydın günü de yenilenir: "bugün okundu, değişiklik yok" ile "günlerdir okunamıyor" birbirinden ayrılsın
  const changed = after.savedAt !== before.savedAt || JSON.stringify(items) !== JSON.stringify(before.items);
  const note = `${items.length} ilan, ${withRoles} tanesinde kadro dökümü${kept ? `, ${kept} ilanda eski ayrıntı korundu` : ''}`;
  if (changed) writeFileSync(cachePath(id), `${JSON.stringify({ savedAt: after.savedAt, items }, null, 1)}\n`, 'utf8');
  else restore(id, before);
  return { ok: true, changed, note: changed ? note : `değişiklik yok (${note})` };
}

/** Resmî kamu ilan listesi: önbelleği toplayıcı yazar; boş ya da okunamayan listede toplayıcı eski kaydı korur. */
function settleList(before, after) {
  if (after.mtime === before.mtime) return { ok: false, changed: false, note: 'siteye ulaşılamadı; önbellek olduğu gibi kaldı' };
  if (after.refused) return { ok: false, changed: true, note: 'site otomatik isteği reddetti; tarama kalıcı olarak durduruldu' };
  const changed = after.text !== before.text;
  return { ok: true, changed, note: `${changed ? '' : 'değişiklik yok, '}${after.items.length} ilan` };
}

/** Özel sektör kaynağı: önbelleği toplayıcı yazar; burada yalnızca sonucu değerlendirilir. */
function settleJobs(id, before, after) {
  if (after.mtime === before.mtime) return { ok: false, changed: false, note: 'siteye ulaşılamadı; önbellek olduğu gibi kaldı' };
  if (after.refused) {
    // İşaret depoya gönderilir ki GitHub'daki tarama da siteye istek göndermesin
    return { ok: false, changed: after.text !== before.text, note: 'site otomatik isteği reddetti; tarama kalıcı olarak durduruldu' };
  }
  if (!after.items.length && before.items.length) {
    restore(id, before);
    return { ok: false, changed: false, note: `site boş liste döndürdü; eldeki ${before.items.length} ilan korundu` };
  }
  const read = after.items.filter((it) => it.facts?.detail).length;
  return { ok: true, changed: after.text !== before.text, note: `${after.items.length} ilan, ${read} tanesinin şartları okundu` };
}

function push() {
  for (let i = 1; ; i++) {
    try {
      git(['push', '--quiet', 'origin', 'HEAD:main'], { timeout: 90000 });
      return;
    } catch (err) {
      if (i >= 5) throw err;
      sleep(8000);
      // Arada GitHub'daki tarama veri göndermiş olabilir: üstüne al, yeniden dene
      try {
        git(['fetch', '--quiet', 'origin', 'main'], { timeout: 90000 });
        git(['rebase', '--quiet', 'origin/main']);
      } catch {
        tryGit(['rebase', '--abort']);
      }
    }
  }
}

function main() {
  trimLog();
  log(`Başladı${RESET ? ' · ayrılmış kopya' : ''}${DRY ? ' · deneme' : ''}${FORCE ? ' · zorla' : ''}`);
  syncRepo();

  const today = stamp().slice(0, 10);
  const plan = SOURCES.map((s) => ({ ...s, before: readCache(s.id) }));
  const active = plan.filter((s) => {
    if (s.before.refused) {
      log(`${s.name}: site ${s.before.refused} tarihinde otomatik isteği reddetti; taranmıyor`);
      return false;
    }
    if (s.oncePerDay && !FORCE && s.before.savedAt === today) {
      log(`${s.name}: bugün zaten tarandı; atlandı`);
      return false;
    }
    return true;
  });
  let results = [];
  if (active.length) {
    collect(active.map((s) => s.id));
    // Bilgisayar yeni açıldıysa ağ hazır olmayabilir (24 Aralık 2026): okunamayan KPSS kaynağı bekleyip yeniden denenir.
    // Reddeden site denenmez: ret önbelleğe yazıldığı için dosyası değişmiş olur.
    for (const wait of [45e3, 90e3]) {
      const missed = active.filter((s) => s.kpss && readCache(s.id).mtime === s.before.mtime);
      if (!missed.length || Date.now() - STARTED > RETRY_UNTIL_MS) break;
      log(`${missed.map((s) => s.name).join(', ')}: ulaşılamadı; ${wait / 1000} sn sonra yeniden denenecek`);
      sleep(wait);
      collect(missed.map((s) => s.id));
    }
    results = active.map((s) => {
      const after = readCache(s.id);
      const r = s.id === 'kariyerkapisi' ? settleKariyerKapisi(s.id, s.before, after) : s.id === 'kamuilan' ? settleList(s.before, after) : settleJobs(s.id, s.before, after);
      log(`${s.name}: ${r.note}`);
      return { ...s, ...r };
    });
  } else {
    log('Taranacak kaynak yok');
  }
  const changed = results.filter((r) => r.changed);
  const code = !active.length || results.some((r) => r.ok) ? 0 : 3;
  // Önbellek gönderimi zaten tetikler; değişiklik yoksa günün taraması için ayrıca tetik gerekir
  const trigger = !changed.length && needsHomeTrigger(published());
  const names = changed.map((r) => r.name).join(', ');

  if (DRY) {
    for (const s of active) restore(s.id, s.before);
    git(['push', '--dry-run', '--quiet', 'origin', 'HEAD:main'], { timeout: 90000, tries: 3 });
    log(`Deneme: ${changed.length ? `${names} önbelleği değişmiş` : 'değişiklik yok'}${trigger ? '; günün taraması için tetik gönderilecekti' : ''}; gönderim yetkisi tamam`);
    return code;
  }
  if (!changed.length && !trigger) {
    log('Gönderilecek değişiklik yok');
    return code;
  }

  if (trigger) {
    writeFileSync(path.join(ROOT, TRIGGER_REL), `${JSON.stringify({ at: stamp() })}\n`, 'utf8');
    git(['add', TRIGGER_REL]);
  }
  for (const r of changed) git(['add', cacheRel(r.id)]);
  git(['commit', '--quiet', '-m', `Önbellek: ${changed.length ? names : 'günlük tetik'} ${today}`]);
  push();
  log(changed.length ? `Gönderildi (${names})` : 'Önbellek değişmedi; günün taraması için tetik gönderildi');
  return code;
}

try {
  process.exitCode = main();
} catch (err) {
  log(`HATA: ${err.message}`);
  process.exitCode = 1;
}
