# D03 · Ham kayıt ve Dataset · D01’den devralınan konular

<a id="g-ret-01"></a>
## G-RET-01 · Ürün doğrulama kayıtlarının kullanım durumu · Açık

28 Aralık 2026 · [F06.10 bulgusu](D01-F-V1-SONUCLAR.md#f06-kapanis) · [D04 ile ortak kanıt](D04-VERITABANI.md#g-ret-01)

Google günlük işi yalnız hesap ve ürün performansı paketlerini Dataset aktarımına veriyor. Merchant ve ürün eşlemesinde kullanılan altı grubun durumunun neden pending kaldığını her kayıt türü için belirle. Ürün dalı 52e11ff8, app/lib/refresh/google-raw-server.server.js, google-daily-product-identity.server.js ve google-source-mapping-flow.server.js.

Google, Meta ve Klaviyo için Shopify ürün doğrulaması dahil kaynak türü, gerçek tüketici, kullanım makbuzu ve son durumunu ayrı ayrı izle. Google bulgusunu diğer sağlayıcılara peşinen genelleme. Her türün Dataset tüketimi gerektirip gerektirmediğini ve başarılı kullanımın nerede kaydedildiğini göster. Tüketim kanıtı olmadan consumed yazma. D04’e aynı kayıtların bağımlılıklarını ve makbuzlarını aktar. Bu devir ürün değişikliği onayı vermez.

<a id="f1011-fx"></a>
### F10.11 · Klaviyo Email Plan Cost girdisi · Açık

[F10.11 bulgusu](D01-F-V1-SONUCLAR.md#f1011-devir). Ürün a979e70d üzerinde geçerli maliyet dönemi rapor okunurken seçiliyor. FX girişindeki e-posta satırlarında tutar ve fatura dövizi boştu. Dönemin doğru mağaza, hesap ve günle eşleştiğini, 90 USD ve 90 CAD tutarlarının kendi fatura dövizleriyle FX girdisine ulaştığını ve mükerrer maliyet oluşmadığını doğrula. Analiz dövizini fatura dövizi yerine koyma. [D02 günlük bağlantı](D02-REFRESH.md#f1011-fx) ve [kur kabulü](D01-B3-FX.md#f1011-fx).

<a id="g-ret-02"></a>
## [G-RET-02 · Açık](https://github.com/fyilanli-oss/ads-table-embedded/pull/529#issuecomment-8161223734) · 28 Aralık 2026

Rapora bağlı olmayan ham kayıtların 90 günlük süresini ve üç yıllık rapor geçmişi için hangi kaynakların gerekli olduğunu Shopify, Meta, Google ve Klaviyo için ayrı incele.

## D01 · G grubu devri · 28 Aralık 2026

[G01–G10 V1](D01-G-V1.md) · [Aşama dağılımı](D01-G-DEVIR.md) · [EO-07-F](EO-07-F-G.md) · 112 kimlik, 91 yerel kontrol, 21 tamamen devredilen. Sonuçlar açık. Bu denetim için D03 satırlarını kullan.

<a id="y01-1-b3"></a>

## Y01.1 · Bulgu 3 · Saklanan paketlerden Dataset’e devam · Açık

Günlük ilerleme okuyucusu aynı denemenin sıralı paketlerini tanıyor. Yeniden başlatma yolundaki yazım planı yalnız ilk paketi ve en fazla üç farklı denemeyi kabul ediyor (`daily-progress.server.js` 21–28, `products-resume-worker.server.js` 41–55, `dataset-server.server.js` 23–25).

[Ortak kabulde](README.md#y01-1-devir) 27’nin paket sahipliğini, sırasını ve bütünlüğünü doğrula. Mevcut günlük yazıcıyla eksiksiz paketleri kaynaktan tekrar almadan Dataset’e aktar. Geri okumada aynı paketlerin ve doğru dönemin işlendiğini D04 ile göster. Önceden doğrulanmış yazımı tekrarlama. 28 için okuma işi veya yazım başlatma.

[Ortak ilerleme tasarımı · 3 · Tam grupları koruyarak Dataset’e devam](README.md#y01-1-ortak-ilerleme) · Kısmi doğrulama aşağıdaki 4. adım kaydında. Kalan kabul koşulları açık.

[4. adımın bağımsız denetimi](README.md#y01-1-adim4-denetim) · 1 Ocak 2027 · Üç sağlayıcıda da 27 Aralık’ın eksik Dataset yazımı, doğrulanmış ham paketlerle tamamlandı. Yarım grubun yenilenmesi ve aynı grup içinde birden fazla paketin devamı ayrıca doğrulanmalı. Meta’da dolu teslim yalnız doğrulanmış satışsız günle sınandı.

[Y01.1 · Dört adım](README.md#y01-1-dort-adim) · 3 · Özgün iş bağını ve tam grupları koru. Çalışan değiştiğinde iş emri ve makbuzlar korunur. Yalnız güvenli duruş ve güncel yetki doğrulandıktan sonra yarım kaldığı kesinleşen okuma grubunu baştan al.

<a id="y01-1-meta-satis"></a>

## Y01.1 · Meta satış eşlemesi ve dolu Shopify teslimi · Açık

1 Ocak 2027 · [Üçüncü adımın bağımsız denetimi](README.md#y01-1-adim3-denetim) · Yerel ürün sürümü `02198a1f` · İlk inceleme D03, teslim doğrulaması [D05](D05-SHOPIFY-ANALIZLER.md#y01-1-b4). Tek açık kayıt burada tutulur.

**Gözlenen.** Satışlı günlük Meta örneğinde iki ham paket doğrulandı. `shopify_product_verification` sonrasında iş `awaiting_dataset` durumunda `meta_sale_evidence_unresolved` gerekçesiyle bekledi. Yayın ve Shopify teslimi oluşmadı. Kullanıcı bu satış için güncel rapor satırı alamaz. Kaynakta satış olmaması sonucu çıkarılamaz.

**İlk eksik bağlantı.** `app/lib/database/dataset-reconciliation.server.js` 143–152 günlük Meta aktarımına doğrulanmış `saleEvidence` vermiyor. `app/lib/providers/stored-meta-dataset.server.js` 211–213 satış satırlarını üretmek için bu kanıtı arıyor. Bu gözlem tek başına sağlayıcının veriyi sunmadığını veya kilit düzeltmesinin başarısız olduğunu göstermez.

**Kapanış ölçütü.** D03, olağan satışlı günlük akışta doğrulanmış ürün ve satış bağını kaynaktan Dataset yazımına ve geri okumaya kadar göstermeli. D05, aynı kayıttan gelen dolu Conversions Product ve Channel satırlarını gerçek teslim rolüyle doğrulamalı. Yalnız son kilit bırakma çağrısını keserek aktif, eksik ve belirsiz teslimde kilidin korunduğunu, tüm satırlar doğrulanıp süre dolduğunda yalnız ilgili kilidin kalktığını ve tekrar gönderim olmadığını bağımsız olarak sınamalı. İki kanıt da gelene kadar kayıt açık kalır.

**Kanıt sınırı.** `independent-current.log` içindeki `M-sale` satışlı denemedir. `M-delivery` ise geniş yerel test rolüyle USD Contribution için iki doğrulanmış boş görünüm üretti. Sıfır HTTP isteğiyle süre sonunda kilit kalktı. Bu ikinci sonuç dolu Conversions teslimini doğrulamaz.
