# EO-07-A · AdsTable gezinme ve Reports omurgası

12 Aralık 2026 ürün sahibi kapsamı. AdsTable sağ üstte ikonlu Home, Reports, Settings ve Help seçeneklerini gösterir. İlk açılış Home. Reports iki kart içerir. Settings'ten Reports kartı çıkarılır.

| Görünüm | İçerik ve davranış |
|---|---|
| Home | Yalnız gezinme. |
| Reports | Product kartında Intent, Conversions, Contributions, Comparison. Channel kartında Intent, Conversions, Contributions. Adlar düz metindir. Her satırın sağında Polaris page-add ikonu vardır. Bu adımda ikon devre dışıdır. |
| Settings | Reports kartı çıkarılır. Diğer içerik, eylemler, oturum denetimi ve izin akışları mevcut hâliyle çalışır. |
| Help | Yalnız gezinme. |

Home, Reports ve Help kök adresin görünümleridir. Settings mevcut adresini korur. Etkin seçenek adresle eşleşir. Settings’e giriş ve çıkışta mevcut gezinme kaydı değiştirilir. Diğer sekme geçişleri yeni kayıt ekler. Yükleme ve hata mevcut gömülü uygulama davranışına tabidir. Bu adımda kaydetme veya iptal işlemi yoktur. Rapor sorgusu, hedef bağlantı, mağazaya olay gönderimi, yeni izin veya yayın kapsam dışıdır.

12 Aralık 2026 resmî bileşen kontrolü. Sayfa için s-page, kartlar için s-section, satır için s-stack ve s-text kullanılır. Gezinme s-button-group ve ikonlu s-button bileşenleriyle kurulur. Etkin hedef aria-current ile belirtilir. Page Add ikonu s-button üzerinde erişilebilir bir adla görünür. [Gezinme](https://shopify.dev/docs/apps/build/app-home/migrate-from-polaris-react/tabs) · [Düğme](https://shopify.dev/docs/api/app-home/latest/web-components/actions/button) · [Yerleşim](https://shopify.dev/docs/api/app-home/latest/web-components/layout-and-structure/stack)

Kabulde gerçek Shopify Admin masaüstü ve 320 px mobilde dört seçenek, iki kart, etkin durum, klavye ve geri/ileri gezinme, Settings kartları ve devre dışı rapor ikonları kontrol edilir. Settings geri oku Shopify Admin ekranında ayrıca kontrol edilir. Görsel kabul ürün sahibine aittir.

12 Aralık düzeltmesinde menü s-stack ile sağa hizalanır ve Settings geçişleri React Router replace seçeneğini kullanır. [App Bridge gezinmesi](https://shopify.dev/docs/api/app-home/latest/apis/user-interface-and-interactions/navigation-api) · [React Router gezinmesi](https://reactrouter.com/api/hooks/useNavigate) · [Polaris ikonları](https://shopify.dev/docs/api/app-home/latest/web-components/media-and-visuals/icon#available-icons)

## 12 Aralık · Üst çubuk ve kart yerleşimi

Ürün sahibi ekran görüntüsü üzerinden menüyü Shopify üst çubuğunun sağındaki eylemlere almayı ve Reports ile Settings kartlarını ekrana göre yerleştirmeyi onayladı. Home, Reports, Settings ve Help ortak gezinme olarak üst çubukta görünür. Shopify’ın kendi geri oku görsel kontrolde ayrı değerlendirilir.

| Ekran | Masaüstü | Dar ekran |
|---|---|---|
| Reports | Product ve Channel yan yana. | Product ve Channel alt alta. |
| Settings | Shopify ve Meta ilk sırada, Google Ads ve Klaviyo ikinci sırada. | Dört kart aynı sırayla alt alta. |

Sayfalar geniş içerik için `s-page inlineSize="large"` kullanır. Sağ üstteki `s-button-group slot="secondary-actions"`, doğrudan `s-page` çocuğudur. Kartlar `s-query-container` içindeki `s-grid` ile 720 px üzerinde iki eşit sütuna geçer. Görünen kart ve düğme adları önceki tablodaki metinleri korur. Yükleme, boş, hata, iptal, kurulum sürdürme ve bağlı durumlar mevcut Settings bileşenlerinden gelir. Sunucu davranışı, yetkilendirme, modal adımları, rapor içeriği ve rapor bağlantıları bu yerleşim çalışmasının dışında kalır.

Shopify belgeleri 12 Aralık 2026’da kontrol edildi. Yerel testlerde ortak menü ve kart düzeni doğrulanır. Shopify Admin’de masaüstü ve 320 px görünüm, üst çubuk düğmelerinin tıklama ve klavye davranışı, Settings kartları, mevcut modallar ve geri oku ürün sahibiyle kontrol edilir. [Page](https://shopify.dev/docs/api/app-home/latest/web-components/layout-and-structure/page) · [Grid](https://shopify.dev/docs/api/app-home/latest/web-components/layout-and-structure/grid) · [Button group](https://shopify.dev/docs/api/app-home/latest/web-components/actions/button-group)

## 12 Aralık · Kart sütunu düzeltmesi

Canlı ekranda Reports ve Settings kartları tek sütunda genişledi. Ürün sahibi yalnız kart diziliminin düzeltilmesini onayladı. Polaris belgelerindeki basit sütun dizilimi kullanılır. İçerik alanı 720 px’i geçince iki eşit sütun, dar alanda tek sütun beklenir. Üst çubuk, `/settings` adresi, geri oku, kart içerikleri ve yetkilendirme akışı önceki tanımlarını korur. Yerelde kullanılan Polaris sürümüyle kart konumları ölçülür. Shopify Admin masaüstü ve 320 px doğrulaması ayrı kabul adımıdır. Belgeler 12 Aralık 2026’da kontrol edildi. [Polaris Grid](https://shopify.dev/docs/api/app-home/latest/web-components/layout-and-structure/grid) · [Yerleşim rehberi](https://shopify.dev/docs/apps/build/app-home/migrate-from-polaris-react/layout)

Tarayıcı ölçümü 12 Aralık 2026’da uygulamanın kullandığı Shopify CDN Polaris 2.0 betiğiyle, kimlik doğrulaması gerektirmeyen yerel kart örneğinde yapıldı. 1280 px’de canlı sürüm kuralı her iki grupta bir sütun verdi. Düzeltilen kural Reports için 2 sütun ve 1 satır, Settings için 2 sütun ve 2 satır verdi. 320 px’de Reports 2 ve Settings 4 kartı tek sütunda gösterdi. 77 ilgili yerel test, typecheck, build ve iki anayasa kontrolü geçti. Shopify Admin ekran kabulü açıktır.
