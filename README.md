# Kadro Takip

KPSS puanına ve mezuniyete uygun kamu personel alım ilanlarını ve Antalya'daki özel sektör büro, sekreterlik, muhasebe ve benzeri iş ilanlarını her gün toplayan, profile göre değerlendiren ve telefona bildiren kişisel takip uygulaması.

- **Uygulama:** https://coniiamca.github.io/kadro-takip/ (telefonda "Ana ekrana ekle" ile uygulama gibi açılır)
- **Tarama:** GitHub Actions üzerinde çalışır; veri en geç 6–7 saatte bir tazelenir, bildirim günde bir kez gelir.
  GitHub'ın zamanlayıcısı bu depoda tetikleri yaklaşık 15,5 saat geç gönderdiği için belirli bir saate bağlı değildir:
  zamanlanmış tetik her saat dener ve ne zaman gelirse gelsin veri 6 saatten eskiyse sessizce tarar.
  Bildirimi Türkiye'deki bilgisayarın 10.15'teki gönderimi başlatır (önbellek değişmese de küçük bir tetik gönderir);
  o gelmezse 11.00–21.00 arasında gelen ilk zamanlanmış tetik üstlenir. Gece telefon çalmaz (`collector/gunluk.mjs`).
  Sessiz bir taramada bulunan ilan bir sonraki bildirime kadar bekler (`notified` alanı), kaybolmaz
- **Bildirim:** [ntfy](https://ntfy.sh) uygulaması üzerinden; kanal adı depoda değil, `NTFY_TOPIC` gizli değişkeninde durur

## Nasıl çalışır?

```
GitHub Actions (her gün)
  └─ collector/collect.mjs
       ├─ sources/*      kaynaklardan ilanları çeker
       ├─ normalize.mjs  metni temizler, tarihleri ve illeri algılar
       ├─ olay.mjs       aynı ilanın farklı sitelerdeki kopyalarını tek kayıtta toplar, haberi ilandan ayırır
       ├─ match.mjs      profile göre puanlar: Uygun / İncele / Uygun değil
       ├─ checks.mjs     "Size uyuyor mu?" listesini üretir (konum, kadro, öğrenim, puan, belge…)
       ├─ notify.mjs     yeni uygun ilanları ve bugün kapanan başvuruları ntfy ile bildirir
       └─ site/data/listings.json dosyasını yazar ve depoya kaydeder
  └─ site/ klasörünü GitHub Pages'e yayınlar
```

Arayüz (`site/`) derleme gerektirmeyen düz HTML/CSS/JS'tir. Başvuru durumu, notlar ve belge listesi yalnızca kullanılan cihazın tarayıcısında saklanır; depoya ya da başka bir yere gönderilmez. Cihaz değiştirirken Ayarlar → "Yedeği indir / yükle" kullanılır.

Tasarım: en acil ilan, kalkış saati gibi son başvuru saatini gösteren bir "kapanış bileti"dir. Yeşil size uyanı, turuncu zamanı anlatır; iş türleri aynı açıklıkta soluk tonlarla ayrılır (`styles.css` başındaki değişkenler). Yazı tipi Instrument Sans, `site/fonts/` içinden gelir (SIL Open Font License, `OFL.txt`); dışarıya istek yapılmaz. Kabuk dosyalarından biri değişince `site/sw.js` içindeki `VERSION` artırılmalıdır.

**En baştaki kart** yalnızca önemli ilanlara ayrılmıştır (`collector/onem.mjs`): Antalya’da KPSS ile alınan, liseye uygun kadrolar ve kâtiplik. Son günü yakın olan üstte durur. Temizlik kadroları bu karta girmez, listelerde durur. Böyle bir ilan yoksa kart bunu ve hangi kaynakların tarandığını yazar.

## Profili değiştirmek

`collector/profile.json`:

| Alan | Anlamı |
|---|---|
| `puanTuru`, `puan` | KPSS puan türü ve puanı (P94 = ortaöğretim) |
| `iller` | İlanların aranacağı iller. Başka ildeki yerel kurumlar "Uygun değil" olur; ülke geneli ilanlar uyarıyla gösterilir |
| `belgeler` | Sahip olunan belgeler: `klavye`, `bilgisayar`, `ehliyet` |
| `bildirim.yeniIlanYoksaDaHaberVer` | `true` ise yeni ilan olmayan günlerde de sessiz bir "tarandı" bildirimi gider |

Dosyayı GitHub'da düzenleyip kaydetmek yeterlidir; iş akışı kendiliğinden yeniden çalışır.

## Bildirimleri telefona kurmak

1. Telefona **ntfy** uygulamasını kurun (Google Play / App Store).
2. Uygulamada "Subscribe to topic" ile size verilen kanal adını yazın (sunucu: `ntfy.sh`).
3. Bildirime dokununca ilgili ilan açılır.

Kanal adını değiştirmek için: depo → Settings → Secrets and variables → Actions → `NTFY_TOPIC`.

## Elle çalıştırmak

- GitHub'da: Actions → "Günlük ilan taraması" → "Run workflow".
- Bilgisayarda (Node.js 22+):

```
npm test
npm run collect:sessiz
npm run site
```

## Kaynak eklemek

`collector/sources/` altına `id`, `name`, `homepage` ve `fetchListings(ctx)` dışa aktaran bir modül ekleyip `sources/index.mjs` listesine yazın. `fetchListings`, `{ title, url, publishedAt, deadline, summary, body, institution, applyUrl, officialUrl }` alanlarından bildiklerini içeren bir dizi döndürür; gerisini toplayıcı yapar. Bir kaynak hata verirse diğerleri çalışmaya devam eder ve durum uygulamanın Ayarlar ekranında görünür.

## Sınırlar

- Eşleştirme kural tabanlıdır; ilan metnini okuyup karar vermenize yardım eder, resmî ilanın yerini tutmaz. Başvurmadan önce şartları her zaman resmî ilandan doğrulayın.
- Kaynak sitelerin yapısı değişirse ilgili kaynak "hata" durumuna düşer; `collector/sources/` altındaki ayrıştırıcının güncellenmesi gerekir.
- Uygulama başvuruyu sizin yerinize yapmaz; resmî başvuru sayfasına (Kariyer Kapısı, e-Devlet, İŞKUR, ÖSYM) yönlendirir.

## Kaynaklar (güncel)

| Kaynak | Ne getirir |
|---|---|
| `pinned` | `collector/pinned.json` içindeki elle eklenen kayıtlar |
| `memurlar` | memurlar.net/ilan: resmî ilanlar. Metin yalnızca şartları anlamak için okunur, yayımlanmaz. **24 Aralık 2026'da durduruldu:** site GitHub'dan gelen isteği reddediyor (403) |
| `ilangov` | ilan.gov.tr (Basın İlan Kurumu): Resmî Gazete personel alımı ilanları, tam metin |
| `kariyerkapisi` | Kariyer Kapısı / e-Devlet: son başvuru tarihi, kadro bazında öğrenim şartı ve il kontenjanı. Servise ulaşılamazsa RSS'e düşer (yalnızca başlık) |
| `osym` | ÖSYM duyuruları: KPSS tercih/yerleştirme duyuruları. Tercih kılavuzunun kadro tablosu (PDF) okunur, seçili ildeki kadrolar tercih kodlarıyla çıkarılır (`pdf.mjs`) |
| `kamuilan` | kamuilan.sbb.gov.tr (Strateji ve Bütçe Başkanlığı): bütün kamu alımlarının resmî listesi. Güvenlik ağıdır; yalnızca başka kaynakta olmayan ilan eklenir (kurum, kişi sayısı, başvuru tarihleri). Site GitHub'ı reddettiği için (403) yalnızca Türkiye'deki bilgisayardan okunur; GitHub o kaydı kullanır |
| `adalet` | Adalet Bakanlığı Personel Genel Müdürlüğü: zabıt kâtibi ve benzeri alım duyuruları |
| `isinolsa`, `kpsshaber` | Haber beslemeleri (yalnızca gerçek ilan haberleri) |
| `isbul`, `saatte24`, `secretcv`, `elemannet`, `elemanonline`, `isinolsun` | Özel sektör: isbul.net, 24 Saatte İş, SecretCV, Eleman.net, Eleman Online ve İşin Olsun'daki Antalya ilanları (iş alanına göre arama sayfaları + ilan sayfası). İşin Olsun 14 Aralık 2026'da otomatik isteği reddettiği için durduruldu |

Kariyer Kapısı ilanlarında değerlendirme kadro bazında yapılır: büro kadrosu lise düzeyinde değilse ya da
lise düzeyindeki kadroların Antalya kontenjanı yoksa ilan "uygun" sayılmaz.

Bir ilan birden çok kaynakta varsa tek kart olur; diğer bağlantılar ayrıntıda "Aynı ilan başka kaynaklarda" altında durur
ve eski kimlikler `aka` alanında tutulur, böylece telefondaki durum ve notlar yeni kayda taşınır.
Metinden okunan kişi sayısı ilanın toplamıyla çelişirse gösterilmez.

### Özel sektör ilanları

- İş alanları `collector/jobs.mjs` içindeki `FAMILIES` listesindedir (ofis/büro ve kâtiplik, sekreter/asistan, tıbbi sekreter ve hasta kabul, muhasebe, insan kaynakları, resepsiyon, müşteri hizmetleri, operasyon/veri giriş). Yeni bir unvan eklemek için ilgili alanın düzenli ifadesini genişletin; `collector/test/jobs.test.mjs` örnekleri gösterir.
- Evden çalışma (home ofis) ilanları ayrı bir kategoride (`evden`) gösterilir: başlığından ya da sitenin home ofis sayfasından (SecretCV, Eleman.net) tanınır, il şartı aranmaz, yabancı dil isteyen ilan listeye alınmaz.
- İlan sayfası bir kez okunur; öğrenim, deneyim, yabancı dil, yaş gibi şartlar çıkarılıp `collector/cache/<kaynak>.json` içinde saklanır. İlan metninin kendisi saklanmaz ve yayımlanmaz.
- Değerlendirme: lise mezununun başvurabildiği, deneyim/dil şartı olmayan ilan "uygun"; şartı okunamayan ya da bakılması gereken bir şartı olan ilan "incele"; lisans şartı arayan ilan listeye alınmaz.
- İstekler sırayla ve aralıklı gönderilir, sitelerin `robots.txt` kurallarına uyulur. Bir site otomatik isteği reddederse (401/403/429: erişim engeli, robot doğrulaması, hız sınırı) önbellek dosyasına `"refused"` tarihi yazılır ve o siteye **bir daha istek gönderilmez**; engel aşılmaya çalışılmaz. Taramayı yeniden açmak bilinçli bir karardır: o alanı elle silmek gerekir. 503 gibi geçici hatalarda yalnızca o gün durulur.
- Kariyer.net, Indeed, Yenibiris, Jooble ve Careerjet otomatik istekleri engellediği (robot doğrulaması), İŞKUR ilan araması da otomatik sorguyu reddettiği için **taranmaz**; bu engeller aşılmaz. Uygulama bu siteler için seçili iş alanının arama bağlantısını verir.

### Yalnızca Türkiye'den açılan kaynaklar

Kariyer Kapısı'nın ayrıntı servisi ve İşin Olsun yalnızca Türkiye'den açılıyor; GitHub sunucularından ulaşılamıyor.
GitHub'daki günlük tarama bu yüzden `collector/cache/kariyerkapisi.json` ve `collector/cache/isinolsun.json`
önbelleklerini (Kariyer Kapısı için ayrıca RSS başlıklarını) kullanır. İşin Olsun önbelleği en çok 3 gün geçerlidir.
Önbellekleri tazelemek için Türkiye'deki bir bilgisayarda (Node 22+ ve git yeterli):

```
node tools/kariyer-kapisi-tazele.mjs
```

Betik depoyu günceller, yalnızca Kariyer Kapısı'nı, resmî kamu ilan listesini ve (durdurulmadıysa) İşin Olsun'u tarar (bildirim göndermez) ve önbellek değiştiyse
commit edip gönderir; gönderim GitHub'daki taramayı ve günün bildirimini başlatır. Önbellek değişmediyse ama
gündüzse ve o günün bildirimi henüz gitmediyse ya da son tarama 2 saatten eskiyse `collector/tetik.json` dosyasını güncelleyip onu gönderir:
günün taraması bu gönderime dayanır. Sonuç `tazele.log` dosyasına yazılır.
`--dene` hiçbir şey göndermeden servisi ve gönderim yetkisini sınar.

İşin Olsun günde en çok bir kez, aralıklı isteklerle taranır (`--zorla` aynı gün yeniden taratır).
Site isteği reddederse betik bunu önbellekteki `"refused"` işaretiyle depoya gönderir ve siteyi bir daha taramaz.

Her gün kendiliğinden çalışması için depoyu yalnızca bu işe ayrılmış bir klasöre klonlayıp betiği
zamanlanmış görev olarak `--sifirla` ile çalıştırın (Windows Görev Zamanlayıcı, GitHub taramasından
önceki bir saatte). `--sifirla` her çalışmada kopyayı `origin/main` ile eşitler; içinde elle değişiklik
yapılan bir klasörde kullanmayın. Betiğin kendisi güncellendiğinde yeni sürüm bir sonraki çalışmada devreye girer.

Bu yapılmazsa yeni Kariyer Kapısı ilanları yalnızca başlıkla (ve varsa diğer kaynaklardaki tam metinle) değerlendirilir;
İşin Olsun ilanları ise önbellek eskiyince listeden düşer.
