# D03 · Ham kayıt ve Dataset · D01’den devralınan konular

<a id="g-ret-01"></a>
## G-RET-01 · Ürün doğrulama kayıtlarının kullanım durumu · Açık

28 Aralık 2026 · [F06.10 bulgusu](D01-F-V1-SONUCLAR.md#f06-kapanis) · [D04 ile ortak kanıt](D04-VERITABANI.md#g-ret-01)

Google günlük işi yalnız hesap ve ürün performansı paketlerini Dataset aktarımına veriyor. Merchant ve ürün eşlemesinde kullanılan altı grubun durumunun neden pending kaldığını her kayıt türü için belirle. Ürün dalı 52e11ff8, app/lib/refresh/google-raw-server.server.js, google-daily-product-identity.server.js ve google-source-mapping-flow.server.js.

Google, Meta ve Klaviyo için Shopify ürün doğrulaması dahil kaynak türü, gerçek tüketici, kullanım makbuzu ve son durumunu ayrı ayrı izle. Google bulgusunu diğer sağlayıcılara peşinen genelleme. Her türün Dataset tüketimi gerektirip gerektirmediğini ve başarılı kullanımın nerede kaydedildiğini göster. Tüketim kanıtı olmadan consumed yazma. D04’e aynı kayıtların bağımlılıklarını ve makbuzlarını aktar. Bu devir ürün değişikliği onayı vermez.

<a id="f1011-fx"></a>
### F10.11 · Klaviyo Email Plan Cost girdisi · Açık

[F10.11 bulgusu](D01-F-V1-SONUCLAR.md#f1011-devir). Ürün a979e70d üzerinde geçerli maliyet dönemi rapor okunurken seçiliyor. FX girişindeki e-posta satırlarında tutar ve fatura dövizi boştu. Dönemin doğru mağaza, hesap ve günle eşleştiğini, 90 USD ve 90 CAD tutarlarının kendi fatura dövizleriyle FX girdisine ulaştığını ve mükerrer maliyet oluşmadığını doğrula. Analiz dövizini fatura dövizi yerine koyma. [D02 günlük bağlantı](D02-REFRESH.md#f1011-fx) ve [kur kabulü](D01-B3-FX.md#f1011-fx).
