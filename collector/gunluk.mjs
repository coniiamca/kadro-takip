// Bir iş akışı tetiğinde tarama yapılacak mı, telefona bildirim gidecek mi?
//
// GitHub'ın zamanlayıcısı güvenilir değil: bu depoda tetikler yaklaşık 15,5 saat geç geliyor (12–14 Aralık'taki
// üç çalışmanın üçü de: 10.47 tetiği gece 02.22'de, sonrakiler 02.08 ve 04.55'te). Belirli bir saate kurulmuş
// tetik bu yüzden işe yaramaz. Tasarım saatten bağımsızdır:
//   - zamanlanmış tetik her saat dener; ne zaman gelirse gelsin veri bayatsa sessizce tarar,
//   - bildirim günde bir kez, yalnızca gündüz gider: önce Türkiye'deki bilgisayarın 10.15'teki gönderimi
//     ("Önbellek: …" commit'i) üstlenir, o gelmezse 11.00'den sonra gelen ilk zamanlanmış tetik,
//   - listings.json'daki digestDate o günü "bildirildi" diye işaretler; sonraki tetikler yinelemez.
//
//   node collector/gunluk.mjs   → GITHUB_OUTPUT için "tara=…" ve "bildir=…" satırlarını yazar
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { todayTR } from './normalize.mjs';

/** Bildirim gönderilebilecek saatler (Türkiye saati, bitiş hariç). */
export const DAY_START = 9;
export const DAY_END = 21;
/** Zamanlanmış tetik bildirimi bu saatten sonra üstlenir: 10.15'teki ev görevi İşin Olsun'u tazeleyip gelsin diye. */
export const SCHEDULE_START = 11;
/** Son taramanın üzerinden bu kadar saat geçtiyse zamanlanmış tetik veriyi sessizce tazeler. */
export const STALE_HOURS = 4;
/** Ev görevi (10.15, 14.15, 18.15) çalıştığında son tarama bu kadar saatten eskiyse yeni tarama başlatır. */
export const HOME_STALE_HOURS = 2;

const trHour = (now) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', hourCycle: 'h23' }).format(now));

/**
 * @param {object} o
 * @param {string} o.event            GitHub olayı: schedule | push | workflow_dispatch
 * @param {string} [o.headMessage]    push olayında en son commit'in iletisi
 * @param {boolean} [o.dispatchNotify] elle başlatmada "bildirim gönderilsin" seçimi
 * @param {string|null} [o.digestDate] günlük bildirim taramasının en son tamamlandığı gün (YYYY-AA-GG, Türkiye)
 * @param {string|null} [o.lastScan]  son taramanın zamanı (listings.json → generatedAt)
 * @returns {{ scan: boolean, notify: boolean, reason: string }}
 */
export function decide({ event, headMessage = '', dispatchNotify = false, digestDate = null, lastScan = null, now = new Date() }) {
  const hour = trHour(now);
  const daytime = hour >= DAY_START && hour < DAY_END;
  const done = digestDate === todayTR(now);

  if (event === 'workflow_dispatch') {
    return { scan: true, notify: dispatchNotify === true, reason: 'Elle başlatıldı' };
  }
  if (event === 'schedule') {
    if (!done && hour >= SCHEDULE_START && hour < DAY_END) return { scan: true, notify: true, reason: 'Günün taraması' };
    const neden = done ? 'bugünün bildirimi gitmiş' : `bildirim saati değil (saat ${hour})`;
    const scanned = lastScan ? new Date(lastScan).getTime() : NaN;
    const age = Number.isNaN(scanned) ? Infinity : (now.getTime() - scanned) / 3600e3;
    if (age >= STALE_HOURS) {
      const sure = Number.isFinite(age) ? `son tarama ${Math.floor(age)} saat önce` : 'son tarama bilinmiyor';
      return { scan: true, notify: false, reason: `Sessiz tazeleme: ${sure}; ${neden}` };
    }
    return { scan: false, notify: false, reason: `Veri taze, ${neden}; tetik çıkıyor` };
  }
  // push: kod ya da veri gönderimi her zaman taranıp yayınlanır
  if (/^Önbellek:/.test(headMessage.trim())) {
    if (done) return { scan: true, notify: false, reason: 'Önbellek gönderimi; bugünün bildirimi gitmiş' };
    if (!daytime) return { scan: true, notify: false, reason: `Önbellek gönderimi gece geldi (saat ${hour}); bildirim gündüz tetiğine kaldı` };
    return { scan: true, notify: true, reason: 'Önbellek gönderimi: günün taraması' };
  }
  return { scan: true, notify: false, reason: 'Kod gönderimi: sessiz tarama' };
}

/**
 * Evdeki görev (tools/kariyer-kapisi-tazele.mjs) önbellek değişmediği gün de GitHub'daki taramayı başlatmalı mı?
 * Gündüz çalıştıysa ve bugünün bildirimi henüz gitmediyse evet: görev yalnızca "değişiklik varsa" gönderdiği
 * gün (13 Aralık) hiçbir tetik gelmedi ve o gün bildirim gitmedi. Bildirim gittiyse de son tarama eskidiyse evet:
 * GitHub'ın zamanlayıcısı aksasa bile gündüz taramaları belli saatlerde yapılır.
 * @param {{ digestDate?: string|null, lastScan?: string|null, now?: Date }} o
 */
export function needsHomeTrigger({ digestDate = null, lastScan = null, now = new Date() } = {}) {
  const hour = trHour(now);
  if (hour < DAY_START || hour >= DAY_END) return false;
  const age = lastScan ? (now.getTime() - new Date(lastScan).getTime()) / 3600e3 : 0;
  return digestDate !== todayTR(now) || age >= HOME_STALE_HOURS;
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  let digestDate = null;
  let lastScan = null;
  try {
    const data = JSON.parse(await readFile(path.join(root, 'site', 'data', 'listings.json'), 'utf8'));
    digestDate = data.digestDate || null;
    lastScan = data.generatedAt || null;
  } catch {
    // Veri dosyası yoksa ilk tarama sayılır
  }
  const d = decide({
    event: process.env.GITHUB_EVENT_NAME || 'push',
    headMessage: process.env.ILETI || '',
    dispatchNotify: process.env.BILDIRIM_ISTENDI === 'true',
    digestDate,
    lastScan,
  });
  // Açıklama günlüğe (stderr), sonuç GITHUB_OUTPUT'a (stdout)
  console.error(`Karar: ${d.reason} → tarama ${d.scan ? 'var' : 'yok'}, bildirim ${d.notify ? 'var' : 'yok'} (son bildirim günü: ${digestDate || 'yok'}, son tarama: ${lastScan || 'yok'})`);
  console.log(`tara=${d.scan}`);
  console.log(`bildir=${d.notify}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
