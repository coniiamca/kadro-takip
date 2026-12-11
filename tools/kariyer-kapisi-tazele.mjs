// Kariyer Kapısı önbelleğini bu bilgisayardan tazeler ve depoya gönderir.
//
// Kariyer Kapısı'nın ayrıntı servisi yalnızca Türkiye'den açılıyor; GitHub'daki günlük tarama
// collector/cache/kariyerkapisi.json dosyasındaki kopyayı kullanıyor. Bu betik o kopyayı yeniler:
//   1. depoyu günceller,
//   2. yalnızca Kariyer Kapısı kaynağını tarar (bildirim göndermez, listings.json'a dokunmaz),
//   3. önbellek değiştiyse commit edip gönderir; gönderim GitHub'daki taramayı tetikler.
//
//   node tools/kariyer-kapisi-tazele.mjs            → çalışma kopyası temizse çalışır
//   node tools/kariyer-kapisi-tazele.mjs --sifirla  → yalnızca bu işe ayrılmış kopyada: önce origin/main'e sıfırlar
//   node tools/kariyer-kapisi-tazele.mjs --dene     → commit ve gönderim yapmaz; gönderim yetkisini sınar
//
// Sonuç depo kökündeki tazele.log dosyasına yazılır (git bu dosyayı yok sayar).
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync, statSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = 'collector/cache/kariyerkapisi.json';
const CACHE_PATH = path.join(ROOT, CACHE);
const TMP_OUT = path.join(ROOT, 'collector', '.tmp-tazele.json');
const LOG = process.env.KADRO_LOG || path.join(ROOT, 'tazele.log');
const LOG_LINES = 300;

const args = process.argv.slice(2);
const RESET = args.includes('--sifirla');
const DRY = args.includes('--dene');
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

function readCache() {
  try {
    const text = readFileSync(CACHE_PATH, 'utf8');
    const data = JSON.parse(text);
    return { text, items: Array.isArray(data.items) ? data.items : [], savedAt: data.savedAt || null, mtime: statSync(CACHE_PATH).mtimeMs };
  } catch {
    return { text: null, items: [], savedAt: null, mtime: 0 };
  }
}

function restore(before) {
  if (before.text != null) writeFileSync(CACHE_PATH, before.text, 'utf8');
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

function collect() {
  const run = spawnSync(process.execPath, ['collector/collect.mjs', '--no-notify', '--only=kariyerkapisi'], {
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
  log(`Başladı${RESET ? ' · ayrılmış kopya' : ''}${DRY ? ' · deneme' : ''}`);
  syncRepo();

  const before = readCache();
  collect();
  const after = readCache();

  if (after.mtime === before.mtime) {
    log('Kariyer Kapısı servisine ulaşılamadı; önbellek olduğu gibi kaldı');
    if (DRY) git(['push', '--dry-run', '--quiet', 'origin', 'HEAD:main'], { timeout: 90000, tries: 3 });
    if (DRY) log('Deneme: gönderim yetkisi tamam');
    return 3;
  }
  if (!after.items.length && before.items.length) {
    restore(before);
    log(`Servis boş liste döndürdü; eldeki ${before.items.length} ilan korundu`);
    return 3;
  }

  const { items, kept } = keepDetails(after.items, before.items);
  const withRoles = items.filter((it) => it.roles?.length).length;
  const changed = JSON.stringify(items) !== JSON.stringify(before.items);
  const summary = `${items.length} ilan, ${withRoles} tanesinde kadro dökümü${kept ? `, ${kept} ilanda eski ayrıntı korundu` : ''}`;

  if (DRY) {
    restore(before);
    git(['push', '--dry-run', '--quiet', 'origin', 'HEAD:main'], { timeout: 90000, tries: 3 });
    log(`Deneme: servis açık (${summary}); ${changed ? 'önbellek değişmiş' : 'değişiklik yok'}; gönderim yetkisi tamam`);
    return 0;
  }
  if (!changed) {
    restore(before);
    log(`Değişiklik yok (${summary})`);
    return 0;
  }

  writeFileSync(CACHE_PATH, `${JSON.stringify({ savedAt: after.savedAt, items }, null, 1)}\n`, 'utf8');
  git(['add', CACHE]);
  git(['commit', '--quiet', '-m', `Önbellek: Kariyer Kapısı ${after.savedAt || stamp().slice(0, 10)}`]);
  push();
  log(`Gönderildi (${summary})`);
  return 0;
}

try {
  process.exitCode = main();
} catch (err) {
  log(`HATA: ${err.message}`);
  process.exitCode = 1;
}
