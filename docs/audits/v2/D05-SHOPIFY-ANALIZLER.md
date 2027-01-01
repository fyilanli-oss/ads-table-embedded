# D05 · Shopify Analizler için D01’den devralınan kabul koşulları

28 Aralık 2026 · #529 · Tüm satırlar açık. Bu belge D01 senaryolarının Shopify’daki sonuçlarını tanımlar. Yeni senaryo numarası oluşturmaz ve A–F sonuçlarını değiştirmez.

D05 bağımsız incelemede aşağıdaki ürün kurallarını kullanır. Önceki denetim sonuçlarını ancak kendi raporunu sabitledikten sonra karşılaştırır. D02 otomatik başlatmayı doğrular. D05 aynı işin Dataset kaydı, gönderim makbuzu ve Shopify ekranındaki sonucunu karşılaştırır.

## Geçmiş ve yeniden bağlantı

[G04–G05 kararı](D01-G04-G05.md) · G04 ile silme tamamlandıktan sonra Meta, Google Ads ve Klaviyo ayrı ayrı yeni kurulum sayılır. Aynı gün aynı hesapla dönülse bile yalnız dün işlenir. Önceki bağlantının Shopify gönderimi araştırılmaz. Yeni bağlantıdaki aynı işin teknik tekrarı önlenir. G05.13 için Shopify toplamlarını teslim öncesi ve sonrası karşılaştır. Önceki teslimin etkisini kaydet. Bu denetim uygulamaya geçmiş gönderim sorgusu eklemez.

| D01 kaynağı | D05 kabul koşulu |
|---|---|
| A09.23 | Products izni kaldırılmadan önce ve sonra aynı tarih aralığını aç. Daha önce gönderilen kampanyaların kimlikleri, satırları ve toplamları değişmemeli. |
| A09.25 | Üç sağlayıcının dünü tamamlanmışsa Products yeniden bağlandığında yeni teslim oluşmamalı. Üç sağlayıcının rapor toplamları aynı kalmalı. |
| A09.26 | Üçü de başlamamışsa yeniden bağlantıdan sonra her sağlayıcının yalnız dünkü verisi bir kez görünmeli. |
| A09.27 | Meta ve Google tamamlanmışsa yalnız Klaviyo’nun eksik dünü eklenmeli. Diğer ikisinin gönderim sayısı ve toplamları değişmemeli. |
| A09.28 | Products 1 Aralık’ta kaldırılıp 11 Aralık’ta geri verilirse yalnız eksik 10 Aralık verisi eklenmeli. 1–9 Aralık doldurulmamalı, daha eski kayıtlar korunmalı. |
| B1 Meta B10.8 | 1 Aralık 2026’da iki onayla Disconnect ve silme tamamlanır. 11 Aralık’ta yeniden kurulum tamamlanır. Yalnız 10 Aralık işlenir. 1–9 Aralık doldurulmaz. Daha eski AdsTable geçmişi geri yüklenmez. Güncel Reporting Account ile gönder. |
| B2 Google Ads B10.8 | 1 Aralık 2026’da iki onayla Disconnect ve silme tamamlanır. 11 Aralık’ta yeniden kurulum tamamlanır. Yalnız 10 Aralık işlenir. 1–9 Aralık doldurulmaz. Daha eski AdsTable geçmişi geri yüklenmez. Güncel Merchant ile gönder. |
| B3 Klaviyo B10.8 | 1 Aralık 2026’da iki onayla Disconnect ve silme tamamlanır. 11 Aralık’ta yeniden kurulum tamamlanır. Yalnız 10 Aralık işlenir. 1–9 Aralık doldurulmaz. Daha eski AdsTable geçmişi geri yüklenmez. Eski maliyet dönemlerini kullanma. |

## Hesap ve Merchant ayrımı

| D01 kaynağı | D05 kabul koşulu |
|---|---|
| C02.1 | Aynı isimli farklı hesaplardan gelen aynı isimli, farklı Campaign ID’li kampanyalar varsayılan Shopify raporunda ayrı kalmalı. Gönderilen Campaign ID ile görünür ID sütununu ve gruplamayı ayrı kontrol et. Kullanıcının sonradan ID’yi kaldırdığı özel görünüm bu kabulün dışında. |
| C07.24 | Google’da hesap ve Merchant birlikte değişince yeni gönderimde yalnız yeni ikili kullanılmalı. |
| C07.34 | Değişiklikten önceki günü yeniden aç. Eski kayıtlar yeni Merchant ile yeniden eşleşmemeli. |
| C07.35 | İki Merchant’ta aynı ürün kodu varsa yalnız seçilen Merchant ve mağazada doğrulanan ürün görünmeli. |
| C07.36 | Aynı Merchant içindeki doğrudan ve çapraz satışların rolleri gönderimde ve ekranda korunmalı. |
| C07.37 | Çapraz satış doğrulanıp satılan ürün eşleşmezse Unknown Product ile adet ve tutar korunmalı. Diğer katalogda ürün aranmamalı. Product’ta Cross Sell ve katkı, hedef Channel bilinmiyorsa Channel’da yalnız satış korunmalı. |
| C07.38 | Aynı tarih aralığında Conversion, Funnel ve Contribution aynı Merchant kapsamını kullanmalı. |
| C07.39 | Her üç raporun Product ve Channel satırlarını ve dip toplamlarını kendi kurallarıyla karşılaştır. Seçilmeyen Merchant’ın verisi yeni gönderime karışmamalı. |
| E09.6 | Meta ve Google’da seçimden sonraki gönderimin hesap kimliğini ayrı ayrı doğrula. Eski kampanyalar görünür kalmalı. |
| E09.7 | Google’da yalnız Merchant değişince yeni seçimi ve değişim öncesindeki ürün ilişkilerini karşılaştır. |
| F05.10 | Reklam hesabı sabitken yalnız Merchant değişmesi aynı satışın ikinci kez gönderilmesine veya toplamın artmasına yol açmamalı. |

## Teslim ve kapanış

Aynı etkin bağlantı, mağaza, kurulum, sağlayıcı, hesap ve iş günü için kaynak çekimi, Dataset yazımı ve Shopify teslimini ayrı değerlendir. Aynı gün iki ayrı hesabın geçerli satışlarını birbirinin tekrarı sayma. Tamamlanmış aşamayı yineleme. Eksik teslimde yalnız eksik kısmı tamamla. Sonucu belirsiz teslimde önce önceki gönderimi doğrula. Sağlayıcı kaynaklı gerçek düzeltmeleri mükerrer işlemle karıştırma.

Her satırda ilgili sağlayıcı, iş günü, önceki ve sonraki değerler, gönderim sayısı, makbuz ve ekran sonucunu kaydet. Ortak kanıtı tekrar kullanabilirsin ancak her kimliğe ayrı sonuç ver. Simüle edilmiş teslim veya Dataset makbuzu Shopify ekran kabulünü kapatmaz. Gerçek ekran kontrolü için ilgili erişim ve kullanıcı kabulü gerekir.

<a id="g-ret-02"></a>
## [G-RET-02 · Açık](https://github.com/fyilanli-oss/ads-table-embedded/pull/529#issuecomment-8161223734) · 28 Aralık 2026

D06 ile sağlayıcı verisinin Shopify’a aktarım yetkisini, ilk bağlantı ve Disconnect bilgilendirmesini, gönderilmiş App Events kayıtlarının silme sınırlarını doğrula. Sorgulama süresini fiziksel silme kanıtı sayma.

## D01 · G grubu devri · 28 Aralık 2026

[G01–G10 V1](D01-G-V1.md) · [Aşama dağılımı](D01-G-DEVIR.md) · [EO-07-F](EO-07-F-G.md) · 112 kimlik, 91 yerel kontrol, 21 tamamen devredilen. Sonuçlar açık. Bu denetim için D05 satırlarını kullan.

<a id="y01-1-b4"></a>

## Y01.1 · Bulgu 4 · Rapor ve seviye bazında teslim kontrolü · Açık

[4. adımın bağımsız denetimi](README.md#y01-1-adim4-denetim) · 1 Ocak 2027 · Önceki sürümde Meta için eksik teslim her zaman `delivery_unavailable` görünüyordu. Yerel `d89e8fbb` sürümünde doğrulanmış satışsız Meta dahil üç sağlayıcının iki günlük Conversions teslimi iki seviyede doğrulandı. Funnel ve Contribution kabulü açık. Bu denetimde iki seviye de başlangıçta eksikti. [Yalnız bir seviyenin eksikliği](#y01-1-b5) ayrıca sınanmalı.

[Ortak kabulde](README.md#y01-1-devir) Meta, Google Ads ve Klaviyo için Conversions, Funnel ve Contribution teslimlerini Product ve Channel düzeylerinde ayrı doğrula. Eksik, desteklenmeyen veya sonucu bilinmeyen teslimi başarılı sayma. Doğrulanmış boş raporu eksik rapordan ayır. Shopify’ın isteği kabulü ve rapor ekranında görünürlük ayrı doğrulanmalı.

[Meta satışlı teslimin açık kaydı ve kapanış koşulları](D03-HAM-KAYIT.md#y01-1-meta-satis) · D03 satış bağını doğruladıktan sonra D05 aynı işin dolu Conversions Product ve Channel teslimlerini ve kilit davranışını burada sınar. Sonuç D03’teki tek kayda işlenir.

<a id="y01-1-b5"></a>

## Y01.1 · Bulgu 5 · Yalnız eksik teslimi hazırlama · Açık

Yeniden başlatma kodu eksik görünümleri iletiyor, Conversions göndericisi iki görünümü de hazırlıyor (`products-resume-worker.server.js` 41–44, `shopify-conversions-delivery.server.js` 95–108). Bu bulgu tek başına iki kez gönderim olduğunu göstermez.

27’de Product teslim edilmiş ve Channel hiç başlamamışsa yalnız Channel’ı hazırla ve eksik satırlarını gönder. Product için hazırlık ve gönderim girişimi sıfır olmalı. Tersini de doğrula. Sonuçsuz teslimi otomatik tekrarlama, [Y01.9 makbuz kuralını](D04-VERITABANI.md#y01-9-shopify) uygula. [28 Aralık korunmalı](README.md#y01-1-devir).

[Ortak ilerleme tasarımı · 4 ve 5 · Rapor, seviye ve satır bazında teslim](README.md#y01-1-ortak-ilerleme) · Kısmi doğrulama [4. adım kaydında](README.md#y01-1-adim4-denetim). Kalan kabul koşulları açık.

[Y01.1 · Dört adım](README.md#y01-1-dort-adim) · 4 ve 5 · Gönderim çalışanını ve satır rezervasyonlarını ayrı doğrula. Belirsiz teslimi yenileme, doğrulanmış teslimi tekrarlama.
