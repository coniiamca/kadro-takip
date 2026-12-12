// Kaynak listesi. Sıra önceliktir: aynı ilan birden çok kaynakta varsa üstteki kalır.
import * as pinned from './pinned.mjs';
import * as memurlar from './memurlar.mjs';
import * as ilangov from './ilangov.mjs';
import * as kariyerkapisi from './kariyerkapisi.mjs';
import * as osym from './osym.mjs';
import { isinolsa, kpsshaber } from './rss.mjs';
import * as isinolsun from './isinolsun.mjs';
import * as secretcv from './secretcv.mjs';
import * as elemannet from './elemannet.mjs';

export const SOURCES = [
  // Kamu
  pinned, memurlar, ilangov, kariyerkapisi, osym, isinolsa, kpsshaber,
  // Özel sektör (aynı işverenin aynı ilanı birden çok sitedeyse üstteki kalır).
  // Kariyer.net, Indeed, Yenibiris, Jooble ve Careerjet otomatik istekleri engelliyor (robot doğrulaması);
  // bu engel aşılmaz, o yüzden bu siteler taranmaz (uygulama arama bağlantısı verir).
  isinolsun, secretcv, elemannet,
];
