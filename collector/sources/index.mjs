// Kaynak listesi. Sıra önceliktir: aynı ilan birden çok kaynakta varsa üstteki kalır.
import * as pinned from './pinned.mjs';
import * as memurlar from './memurlar.mjs';
import * as ilangov from './ilangov.mjs';
import * as kariyerkapisi from './kariyerkapisi.mjs';
import * as osym from './osym.mjs';
import { isinolsa, kpsshaber } from './rss.mjs';

export const SOURCES = [pinned, memurlar, ilangov, kariyerkapisi, osym, isinolsa, kpsshaber];
