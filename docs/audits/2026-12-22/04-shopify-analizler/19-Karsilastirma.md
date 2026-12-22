# 19 · Dördüncü denetimin önceki kayıtlarla karşılaştırması

**Conversion için doğrulanan hesap kontrolü Funnel için yeterli değil.** 18-29 korunmalı. 15-01, 15-02 ve 18-01 ayrı kabul gerektiriyor. İkinci ana sonuç Klaviyo taşmasında tek düzeltmenin iki okuyucuya ve tüm tüketicilere ulaşması gereği.

18 serisi değiştirilmedi. İlk evren 11-Denetci-Dagilim içindeki 216 kimlik. 08 karar, 09 ölçüm koşulları aynı kimlikle okundu. 12 ve 15 bulguları ile açıklamaları, 13 ve 16 eşleşmeleri, 14 ve 17 planları ayrıca karşılaştırıldı. Bağlar elle sınıflandırıldı. Önceki bağlantılar otomatik devralınmadı. 19-Eslesmeler.json eksiksiz kayıt defteridir.

|Kaynak|Kimlik|Bağlı|Aynı sorun|Bağımlılık|Ortak ölçüm|
|---|---:|---:|---:|---:|---:|
|11|216|23|9|4|12|
|12|16|16|0|19|4|
|15|13|13|1|15|3|
|Toplam|245|52|10|38|19|

67 ilişki, 193 boş bağlantı listesi ve 29 hedeften 22 bağlantılı bulgu var. Birden çok satır aynı müdahaleye ait olabilir. Aynı sorun tek düzeltme ailesi, bağımlılık ortak veri veya kabul önkoşulu, ortak ölçüm ortak örneklemle ayrı sayaç anlamındadır. Bağımlılık etiketi kendiliğinden bütün işleri durduran bir sıra oluşturmaz.

## 15-01, 15-02 ve 18-29

- **18-29** yalnız Conversion. supabase/migrations/20261216210000_eo07a_shopify_conversions_delivery_authority.sql:28–52 içindeki read_closed_shopify_conversions kapanmış kaynak ve seçili bağlantıyı aynı SQL ifadesinde denetler. Google reporting_account_id, Klaviyo tek aktif uygun hesap bekler. Bu okuma sonraki HTTP anında seçimin değişmediğini kanıtlamaz.
- **15-01** Funnel. app/lib/reporting/shopify-product-funnel-delivery.server.js:12–20,64–79 içindeki readFunnel ve loadReport ilk sonuçtaki hesabı makbuzla sınar. İkinci okuma beklenen bağlantı ve hesabı parametre olarak almaz. supabase/migrations/20261220140000_eo07a_product_funnel.sql:10–16 kopyası, 20261218150000_eo07a_klaviyo_conversion_attribution.sql:47–69 seçimini kullanır. Aynı mağazada A makbuzu kaldığı sırada güncel seçim B olmuşsa iki farklı koşul aynı SQL ifadesinde sağlanabilir. İki çağrı arasında seçim yarışı şart değil. Başka mağazaya veri sızıntısı veya gerçek gönderim gözlenmedi.
- **15-02** aynı okuma zincirinin rol sınırı. 20261220090000_eo07a_google_search_report_scope.sql:7–11,208–209 ile 20261220140000_eo07a_product_funnel.sql:54–55 birlikte ele alınmalı. Runtime ikinci okuyucuya erişse de ilkine hazır yetkisi yok. Conversion rolünün sınırı kendi kapalı fonksiyonları. Enjekte edilen özel rol bilinmiyor. Mevcut duruş hesap bağının doğru olduğunu kanıtlamaz.
- **Sıra** önce 15-01 kapsamında A ile sıfır snapshot, B ile yalnız B kanıtı. Ardından ayrı yetki kararıyla 15-02 için yalnız uygun Funnel handle, snapshot, claim ve record sınırları. Genel tablo yetkisi açılmaz. 18-01 çağrı bağlantısı ancak bu koşullarla ele alınır. 18-08 satır izini, 18-28 tekrar korumasını ayrıca sınar.

## Eski planlarla uyum ve ayrım

13’teki 20 ve 16’daki 30 bağlı önceki kimlik yeni toplamın üstüne eklenmez. 14’ün 12-C01 koruması, Google → Klaviyo → Meta → Shopify sırası ve 17’nin 15-01 önceliği korunur. 12-G02 ardından 12-G03, 12-K05 ardından K07 değerlendirmesi ve 12-M02 ardından M01 kanıtı kendi aşamalarında kalır. 15-04 ve 15-05 sonrasında 15-07, 15-11 ve 15-13 sonrasında 15-08 ölçümü geçerlidir.

1. Q09’un yedi eşik yolu, 15-13 ve 18-02 tek taşma çalışmasıdır. 18-05 ayrıca tüketicinin kapsam kaybını inceler. Q08 ana hata ve Channel işareti karşılaştırma ölçümleridir. G03 paket ve 12-K02 ilk gün sınırını 20.000 okuma eşiği ile birleştirmedim.
2. K07-02/03 ile 18-24 metin ölçüsünü tek örneklem ve ortak doğrulama kararıyla ele alır. 12-S01 upstream başlık kaybı ayrı ölçülür. K07-11/12/13 bir yanıtın kesinlik sınıfını, 18-20 toplu kısmi duruşu, 18-21 ekran görünürlüğünü, 15-10 ve 18-07 sürüm erişimi ile olay düzeltmesini ayrı sınar.
3. D03-04 ve 12-M02’nin tarama tamlığı bir kez çözülür. 18-15 reklam bakiyesi bunun tüketicisidir. 15-03 tahmin seçimini, 18-17 günlük hesabı belirler. 12-K06 para birimi kanıtı, 18-18 hassasiyet ile aynı sorun değildir.
4. 18-04 ve 18-17 için ilk önerilerdeki olası bakiye paylaştırması bu planda kullanılmaz. Kaynağın doğrulanmış maliyet ağırlıkları ile sonradan çıkan mutabakat farkı ayrıdır. Fark ürüne aktarılmaz. USD prova kapsamı ve Conversion Purchase çıkarma kararı açık. Funnel Purchase oranlara girer, Units Sold ek bilgidir.
5. Bağımsız kalan yedi başlık aşağıda gösterildi. Ortak dosya, sağlayıcı veya tarih tek başına bağ kurmadı. Örneğin Search kapsamı ile 12-G01 Merchant eksikliği ve uygulama teslimi ile OAuth keşfi farklı sorunlar.

## Her bulgunun eşleşmesi

### 18-29 · Hesap ve mağaza ayrımı

- 12-C01 · Bağımlılık — Kaynak makbuzu, tüketim ve güncel sahiplik kanıtlarını ayrı doğrula.
- 15-01 · Bağımlılık — Conversion hesap kontrolünü Funnel’a genelleme. Önce beklenen hesap ve bağlantıyı tek okumada bağla.
- 15-02 · Bağımlılık — Conversion yetkisinin Funnel’a geçmediğini olumlu ve olumsuz rol matrisiyle göster.

### 18-28 · Belirsiz cevapta kör tekrar yok

- K07-05 · Ortak ölçüm — Tekilleştirmede kullanılan publicationKey uzunluğunu iç ve iletilen anahtardan ayrı ölç.
- K07-07 · Ortak ölçüm — Satır boyutları değiştiğinde rowKey uzunluğu ve tekilliğini aynı denemede izle.
- 12-C01 · Bağımlılık — Önceki yazımın belirsizliği teslimi başlatamaz. HTTP ve DB alındılarını ayır.

### 18-24 · Şema değişikliği dağınık

- K07-02 · Aynı sorun — Snapshot byte kontrolünün geçerli Unicode başlıkları elemesi aynı şema uyumsuzluğu.
- K07-03 · Aynı sorun — Olay metninde karakter ve bayt ayrımını aynı örnekle çöz. Kırpma yapma.
- 12-S01 · Ortak ölçüm — Başlık doğrulama ile olay metnini aynı çok baytlı örneklerde ölç.
- 15-12 · Bağımlılık — Ortak şema değişiminde dondurulan Funnel ve güncel Conversion okuyucularını ayrı sürümle.

### 18-08 · Makbuz ve gerçek katkı satırları farklı ayrıntıda

- 12-C01 · Bağımlılık — Her türetilmiş satırı kaynak ve tüketici makbuzuna ayrı bağla.
- 15-01 · Bağımlılık — Olay soyu için doğru hesapla okunan gerçek satırları kaydetmek gerekir.
- 15-05 · Bağımlılık — Satır soyunda superseded kayıt kaynak olarak geri gelmemeli.
- 15-09 · Bağımlılık — Yeni soy kayıtları silme bağımlılıklarına eklenirse kilitli kayıtların yeniden ziyaretini kanıtla.

### 18-19 · Yalnız USD kabul ediliyor

- 12-K06 · Bağımlılık — USD prova dışındaki bilinmeyen maliyeti sıfıra çevirmeden koru.

### 18-05 · Eksik kapsam ve tahmin etiketi kaybolur

- 12-K01 · Bağımlılık — Eksik atıf kaydı günlük kapsamın tam sayılmasını engellemeli.
- 12-G02 · Bağımlılık — Kaynakta kısmi toplam present olmuşsa sonradan kapsam etiketiyle kurtarılamaz.
- 15-11 · Bağımlılık — Kapsam üretmeden önce destek, gözlem ve değer durumlarını doğrula.
- 15-13 · Bağımlılık — Açık taşma durumu uygulamada complete olarak yutulmamalı.

### 18-26 · Doğrulanmış ana ürün ve Search sınırı

- 12-G04 · Ortak ölçüm — Başlık farkı ile gerçek ürün kimliğini aynı varyant örnekleminde karşılaştır.

### 18-12 · Eski yolda Search için ayrı davranış var

Önceki kayıtlarda aynı müdahale, teknik girdi veya ortak ölçüm belirlenmedi. Bu denetimde bağımsız ele alındı.

### 18-03 · Aynı adlı kayıtlar ayırt edilemiyor

- 12-S01 · Bağımlılık — Başlık kaybında aynı adı taşıyan ürünlerin kararlı kimlikleri korunmalı.

### 18-06 · Çözülemeyen kanal tüm görünümü durdurabilir

- 12-G03 · Bağımlılık — Düşen niyet grubu ve var olan fakat kanalı belirsiz satırı ayrı uzlaştır.

### 18-11 · Lead Units ile tüm satılan adetler farklı

- 12-G01 · Bağımlılık — Merchant kanıtı olmayan PMax için ürün adedi kapsamı üretilemez. Yokluğu açık tut.
- 12-G03 · Bağımlılık — Eşleşmeyen niyetin düşmesi adet birleştirme tabanını eksiltir.

### 18-04 · Net tutar ve para toplamları ayrışabilir

Önceki kayıtlarda aynı müdahale, teknik girdi veya ortak ölçüm belirlenmedi. Bu denetimde bağımsız ele alındı.

### 18-02 · Taşma gerçek boş sonuç gibi taşınıyor

- Q08-02 · Ortak ölçüm — Ana fact 54000 duruşunu yardımcı satır kaybına karşı aynı eşik çevresinde kontrol et.
- Q08-04 · Ortak ölçüm — Channel intent taşma işaretini yardımcı kümelerin boş dizi sonucuyla karşılaştır.
- Q09-02 · Aynı sorun — tıklama dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-03 · Aynı sorun — tıklama iç satır toplamı 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-05 · Aynı sorun — ürün niyeti dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-06 · Aynı sorun — ürün niyeti iç satır toplamı 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-08 · Aynı sorun — niyet tıklamaları dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-09 · Aynı sorun — niyet tıklamaları iç satır toplamı 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-11 · Aynı sorun — açılış satışları dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- 15-12 · Bağımlılık — Taşma çözümü dondurulmuş kopyada da uygulanmalı.
- 15-13 · Aynı sorun — Aynı dört Klaviyo ailesinde aynı boş dizi kaybı. Tek SQL çözümü ve iki tüketici kabulü.

### 18-16 · MMS ve Push kapsamı kanıtlanmıyor

- 12-K05 · Bağımlılık — Mesajın ortam ve varyasyon kimliği servis sınıflamasını belirler.
- 12-K07 · Bağımlılık — Üst mesaj ve varyasyonun birlikte sayılmasını servis ağırlıklarından önce dışla.
- 15-04 · Bağımlılık — Eski mesaja bağlanan servis yolunun geçmiş erişimi kurulum sırasından bağımsız kanıtlanmalı.

### 18-09 · Purchase ürün başına sipariş sayısıdır

- 12-K03 · Bağımlılık — Mantıksal tamlık yoksa sipariş tekilliği doğrulanamaz.
- 15-11 · Bağımlılık — Gerçek sıfır, eksik sayaç ve kesirli değer anlamını oran hesabından önce bağla.

### 18-10 · Yalnız adet kanıtı olan satır eklenmez

- 12-K01 · Bağımlılık — Atfı olmayan satır ile atfı sağlam yalnız adedi olan satırı ayır.
- 12-K03 · Bağımlılık — Eksik paket nedeniyle düşen satışları miktar birleştirmesiyle geri üretme.

### 18-17 · Günlük tahmin ile aylık tutar farkı

- 15-03 · Bağımlılık — Günlük tahmini dağıtmadan önce aynı gün geçerli tek sürümü belirle.

### 18-18 · Mobil maliyet erken yuvarlanır

- 12-K06 · Bağımlılık — Mobil tutarın para kanıtı kesinleşmeden kuruş mutabakatı geçmez.

### 18-15 · Yerel katalog kırılımı reklam farkını taşımaz

- D03-04 · Bağımlılık — Katalog taraması eksikse reklam farkı sınıflandırılamaz. 12-M02 ile bir kez tamlık kaydet.
- 12-M01 · Bağımlılık — Pozitif katalog satışının kanıtı çözülmeden reklamla satış mutabakatı kapanmaz.
- 12-M02 · Bağımlılık — Eksik yapılandırma taraması ile gerçek katalogsuz reklamı ayır.

### 18-27 · Karşı bacak ayrı ölçüdür

Önceki kayıtlarda aynı müdahale, teknik girdi veya ortak ölçüm belirlenmedi. Bu denetimde bağımsız ele alındı.

### 18-14 · Karşı bacak her zaman iki seviyede oluşmuyor

Önceki kayıtlarda aynı müdahale, teknik girdi veya ortak ölçüm belirlenmedi. Bu denetimde bağımsız ele alındı.

### 18-13 · Yeni kimlikli taslak ile eski gönderim ayrışıyor

Önceki kayıtlarda aynı müdahale, teknik girdi veya ortak ölçüm belirlenmedi. Bu denetimde bağımsız ele alındı.

### 18-20 · Kısmi teslim toplu belirsizliğe döner

- K07-11 · Bağımlılık — 404 sonucunun kesinlik sınıfını koruyarak toplu duruşa aktar.
- K07-12 · Bağımlılık — 413 sonucunun kesinlik sınıfını koruyarak toplu duruşa aktar.
- K07-13 · Bağımlılık — 422 sonucunun kesinlik sınıfını koruyarak toplu duruşa aktar.
- Q10-02 · Ortak ölçüm — Yanıt kesintisinin hangi sırada kısmi teslim ürettiğini kaydet.

### 18-07 · Geç düzeltme güncel olaylara bağlı değil

- Q12-03 · Ortak ölçüm — Yedinci gün ve sonrasındaki farkları revizyon ve rapor bazında ölç.
- 15-05 · Bağımlılık — Düzeltme girdisinden geçersiz eski paketleri dışla.
- 15-10 · Bağımlılık — Okunabilir revizyon aralığını ve olay farkı uygulamasını ayrı doğrula.

### 18-22 · ShopifyQL toplam davranışı açık

Önceki kayıtlarda aynı müdahale, teknik girdi veya ortak ölçüm belirlenmedi. Bu denetimde bağımsız ele alındı.

### 18-01 · Tek otomatik zincir yok

- 15-02 · Bağımlılık — Funnel işinden önce 15-01 kanıtı ve ayrı dar rol kabulü gerekir.

### 18-23 · Seri ağ ve veri tabanı yükü

- K07-01 · Ortak ölçüm — 1000 satırlık şifreli sayfanın bellek ve süresini aynı yükte kaydet.
- K09-05 · Ortak ölçüm — Development havuz bekleme p99 ölçümünü seri teslim süresinden ayır.
- K09-06 · Ortak ölçüm — Development bağlantı kurulma ve başlama hatalarını aynı kapasite örnekleminde ayır.
- K09-07 · Ortak ölçüm — Development sorgu zaman aşımında kilit, yürütme ve ağ payını ayır.
- Q08-02 · Ortak ölçüm — 20.001. uygun satıra ulaşan günlerde SQL süresini hacimle ilişkilendir.
- Q10-02 · Ortak ölçüm — 15 saniyelik gönderim sınırı ve kalan süre kesintilerini p99 yanında ayır.
- 12-G05 · Ortak ölçüm — Eşleme maliyetlerini teslim maliyetinden ayrı aynı gün hacminde ölç.
- 15-06 · Ortak ölçüm — Mağazalar arası ortak kilit beklemesini teslim süresinden ayır.
- 15-07 · Ortak ölçüm — Geçmiş RPC sayısı ve ağ hacmini seyrek gönderim gününde ölç.
- 15-08 · Ortak ölçüm — Tıklama sayısı başına alt sorgu ve gerçek tarama maliyetini ayır.

### 18-21 · 202 görünürlük teyidi sağlamaz

Önceki kayıtlarda aynı müdahale, teknik girdi veya ortak ölçüm belirlenmedi. Bu denetimde bağımsız ele alındı.

### 18-25 · Yerel test uçtan uca kabul sağlamaz

- 12-K02 · Bağımlılık — İlk gün 201 satırda duran yolu teslim kanıtında tamamlandı sayma.
- 12-K04 · Ortak ölçüm — Gece yarısı sınırını kaynak, Dataset ve rapor zamanlarıyla ayrı gözle.
