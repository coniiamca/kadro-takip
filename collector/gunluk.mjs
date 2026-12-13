// Bir iş akışı tetiğinde tarama yapılacak mı, telefona bildirim gidecek mi?
//
// GitHub'ın zamanlayıcısı güvenilir değil: tetik saatlerce gecikebiliyor (ilk çalışma 10.47 yerine gece 02.22'de
// geldi) ya da hiç gelmeyebiliyor. Bu yüzden günlük tarama tek tetiğe bağlı değildir:
//   - gün içinde birkaç zamanlanmış tetik vardır,
//   - Türkiye'deki bilgisayarın önbellek gönderimi ("Önbellek: …" commit'i) de günün taramasını başlatır.
// İlk gelen tarar ve bildirimi gönderir; listings.json'daki digestDate o günü "yapıldı" diye işaretler,
// sonraki tetikler bunu görüp çıkar. Gece gelen tetik telefonu çaldırmaz.
//
//   node collector/gunluk.mjs   → GITHUB_OUTPUT için "tara=…" ve "bildir=…" satırlarını yazar
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { todayTR } from './normalize.mjs';

/** Bildirim gönderilebilecek saatler (Türkiye saati, bitiş hariç). */
export const DAY_START = 9;
export const DAY_END = 21;

const trHour = (now) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', hourCycle: 'h23' }).format(now));

/**
 * @param {object} o
 * @param {string} o.event            GitHub olayı: schedule | push | workflow_dispatch
 * @param {string} [o.headMessage]    push olayında en son commit'in iletisi
 * @param {boolean} [o.dispatchNotify] elle başlatmada "bildirim gönderilsin" seçimi
 * @param {string|null} [o.digestDate] günlük bildirim taramasının en son tamamlandığı gün (YYYY-AA-GG, Türkiye)
 * @returns {{ scan: boolean, notify: boolean, reason: string }}
 */
export function decide({ event, headMessage = '', dispatchNotify = false, digestDate = null, now = new Date() }) {
  const hour = trHour(now);
  const daytime = hour >= DAY_START && hour < DAY_END;
  const done = digestDate === todayTR(now);

  if (event === 'workflow_dispatch') {
    return { scan: true, notify: dispatchNotify === true, reason: 'Elle başlatıldı' };
  }
  if (event === 'schedule') {
    if (done) return { scan: false, notify: false, reason: 'Bugünün taraması ve bildirimi yapılmış; yedek tetik çıkıyor' };
    if (!daytime) return { scan: false, notify: false, reason: `Tetik gece geldi (saat ${hour}); gündüz tetiği bekleniyor` };
    return { scan: true, notify: true, reason: 'Günün taraması' };
  }
  // push: kod ya da veri gönderimi her zaman taranıp yayınlanır
  if (/^Önbellek:/.test(headMessage.trim())) {
    if (done) return { scan: true, notify: false, reason: 'Önbellek gönderimi; bugünün bildirimi gitmiş' };
    if (!daytime) return { scan: true, notify: false, reason: `Önbellek gönderimi gece geldi (saat ${hour}); bildirim gündüz tetiğine kaldı` };
    return { scan: true, notify: true, reason: 'Önbellek gönderimi: günün taraması' };
  }
  return { scan: true, notify: false, reason: 'Kod gönderimi: sessiz tarama' };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  let digestDate = null;
  try {
    digestDate = JSON.parse(await readFile(path.join(root, 'site', 'data', 'listings.json'), 'utf8')).digestDate || null;
  } catch {
    // Veri dosyası yoksa ilk tarama sayılır
  }
  const d = decide({
    event: process.env.GITHUB_EVENT_NAME || 'push',
    headMessage: process.env.ILETI || '',
    dispatchNotify: process.env.BILDIRIM_ISTENDI === 'true',
    digestDate,
  });
  // Açıklama günlüğe (stderr), sonuç GITHUB_OUTPUT'a (stdout)
  console.error(`Karar: ${d.reason} → tarama ${d.scan ? 'var' : 'yok'}, bildirim ${d.notify ? 'var' : 'yok'} (son günlük tarama: ${digestDate || 'yok'})`);
  console.log(`tara=${d.scan}`);
  console.log(`bildir=${d.notify}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
