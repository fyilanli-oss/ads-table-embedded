# D05 · Shopify Analizler için D01’den devralınan kabul koşulları

28 Aralık 2026 · #529 · Tüm satırlar açık. Bu belge D01 senaryolarının Shopify’daki sonuçlarını tanımlar. Yeni senaryo numarası oluşturmaz ve A–F sonuçlarını değiştirmez.

D05 bağımsız incelemede aşağıdaki ürün kurallarını kullanır. Önceki denetim sonuçlarını ancak kendi raporunu sabitledikten sonra karşılaştırır. D02 otomatik başlatmayı doğrular. D05 aynı işin Dataset kaydı, gönderim makbuzu ve Shopify ekranındaki sonucunu karşılaştırır.

## Geçmiş ve yeniden bağlantı

| D01 kaynağı | D05 kabul koşulu |
|---|---|
| A09.23 | Products izni kaldırılmadan önce ve sonra aynı tarih aralığını aç. Daha önce gönderilen kampanyaların kimlikleri, satırları ve toplamları değişmemeli. |
| A09.25 | Üç sağlayıcının dünü tamamlanmışsa Products yeniden bağlandığında yeni teslim oluşmamalı. Üç sağlayıcının rapor toplamları aynı kalmalı. |
| A09.26 | Üçü de başlamamışsa yeniden bağlantıdan sonra her sağlayıcının yalnız dünkü verisi bir kez görünmeli. |
| A09.27 | Meta ve Google tamamlanmışsa yalnız Klaviyo’nun eksik dünü eklenmeli. Diğer ikisinin gönderim sayısı ve toplamları değişmemeli. |
| A09.28 | Products 1 Aralık’ta kaldırılıp 11 Aralık’ta geri verilirse yalnız eksik 10 Aralık verisi eklenmeli. 1–9 Aralık doldurulmamalı, daha eski kayıtlar korunmalı. |
| B1 Meta B10.8 | 1–11 Aralık bağlantı kesintisinden sonra güncel reklam hesabının yalnız eksik 10 Aralık verisini doğrula. Önceki kampanyalar korunmalı. |
| B2 Google Ads B10.8 | Aynı kesintide güncel hesap ve Merchant ile yalnız eksik 10 Aralık verisini doğrula. Önceki kayıtlar yeni Merchant’a taşınmamalı. |
| B3 Klaviyo B10.8 | Aynı kesintide bağlı hesabın yalnız eksik 10 Aralık verisini doğrula. Geçmiş kampanya, Flow ve maliyetler korunmalı. D04.6 gereği eski hesabın maliyeti yeni hesaba aktarılmamalı. |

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

Aynı mağaza, kurulum, sağlayıcı, hesap ve iş günü için kaynak çekimi, Dataset yazımı ve Shopify teslimini ayrı değerlendir. Aynı gün iki ayrı hesabın geçerli satışlarını birbirinin tekrarı sayma. Tamamlanmış aşamayı yineleme. Eksik teslimde yalnız eksik kısmı tamamla. Sonucu belirsiz teslimde önce önceki gönderimi doğrula. Sağlayıcı kaynaklı gerçek düzeltmeleri mükerrer işlemle karıştırma.

Her satırda ilgili sağlayıcı, iş günü, önceki ve sonraki değerler, gönderim sayısı, makbuz ve ekran sonucunu kaydet. Ortak kanıtı tekrar kullanabilirsin ancak her kimliğe ayrı sonuç ver. Simüle edilmiş teslim veya Dataset makbuzu Shopify ekran kabulünü kapatmaz. Gerçek ekran kontrolü için ilgili erişim ve kullanıcı kabulü gerekir.

<a id="g-ret-02"></a>
## [G-RET-02 · Açık](https://github.com/fyilanli-oss/ads-table-embedded/pull/529#issuecomment-8161223734) · 28 Aralık 2026

D06 ile sağlayıcı verisinin Shopify’a aktarım yetkisini, ilk bağlantı ve Disconnect bilgilendirmesini, gönderilmiş App Events kayıtlarının silme sınırlarını doğrula. Sorgulama süresini fiziksel silme kanıtı sayma.
