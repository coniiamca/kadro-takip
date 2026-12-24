// Kaynak listesi. Sıra önceliktir: aynı ilan birden çok kaynakta varsa üstteki kalır.
import * as pinned from './pinned.mjs';
import * as memurlar from './memurlar.mjs';
import * as ilangov from './ilangov.mjs';
import * as kariyerkapisi from './kariyerkapisi.mjs';
import * as osym from './osym.mjs';
import { isinolsa, kpsshaber } from './rss.mjs';
import * as isinolsun from './isinolsun.mjs';
import * as isbul from './isbul.mjs';
import * as saatte24 from './saatte24.mjs';
import * as adalet from './adalet.mjs';
import * as kamuilan from './kamuilan.mjs';
import * as secretcv from './secretcv.mjs';
import * as elemannet from './elemannet.mjs';
import * as elemanonline from './elemanonline.mjs';

export const SOURCES = [
  // Kamu
  // Sıra güvenilirliğe göredir: resmî kaynak > ilan arşivi > haber sitesi
  pinned, osym, adalet, kariyerkapisi, ilangov, kamuilan, memurlar, isinolsa, kpsshaber,
  // Özel sektör (aynı işverenin aynı ilanı birden çok sitedeyse üstteki kalır).
  // Kariyer.net, Indeed, Yenibiris, Jooble ve Careerjet otomatik istekleri engelliyor (robot doğrulaması);
  // bu engel aşılmaz, o yüzden bu siteler taranmaz (uygulama arama bağlantısı verir). İŞKUR'un ilan araması da
  // otomatik isteği reddetti (24.12.2026, "Request Rejected").
  isbul, saatte24, secretcv, elemannet, elemanonline, isinolsun,
];
