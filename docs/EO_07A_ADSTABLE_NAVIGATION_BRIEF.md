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

## 13 Aralık · Product Intent raporunu açma

13 Aralık 2026. Reports → Product → Intent satırındaki Page Add ikonu, açık mağazanın Shopify Analytics Yeni keşif sayfasına Product Intent sorgusunu taşır. Raporun kayıt adı **Product level intent**. Bu adı Shopify'ın Kaydet ekranında mağaza kullanıcısı girer.

| Durum | Ekran ve davranış |
|---|---|
| Başlangıç | Reports → Product → Intent. Erişilebilir ikon adı **Open Product level intent in Shopify Analytics**. |
| Açılış ve başarı | Shopify Analytics sorguyu yükler. İç içe düzen Product → Platform → Campaign → Channel, son sütun **View-to-Purchase Rate**. İlk dönem son yedi tamamlanmış gün. Kampanya veya sağlayıcı filtresi eklenmez. |
| Boş, hata veya erişim eksik | Shopify Analytics kendi durumunu ve metnini gösterir. AdsTable ek istek veya yeniden yetkilendirme akışı başlatmaz. |
| Vazgeçme | Shopify Analytics'ten geri dönüş. Kaydet'e basılmadığında rapor oluşmaz. |

Reports'un mevcut kart ve satır yapısı masaüstü ve 320 px mobil için geçerlidir. Sadece Product Intent için Polaris 2.0 s-button üzerinde icon=page-add, variant=tertiary, href ve target=_top kullanılır. Shopify App Bridge'in shopify://admin yolu etkin mağazayı seçer. Yeni keşif hedefindeki ql anahtarı Shopify'ın kendi View in admin bağlantısında kullanılır. Sorguda WHERE, HAVING, Compare veya gün kırılımı bulunmaz. Shopify keşfine uygulanan filtre gönderilmez. Ürün kapsamı rapora gönderilen olaylardan gelir.

Sunucu oturumu, OAuth, kaynak okuma, Dataset, olay gönderimi, diğer rapor ikonları, yayın ve merge kapsam dışındadır. Yeni izin gerekmez. Shopify, mağaza kullanıcısının mevcut rapor erişimini uygular.

Yerelde yedi rapor satırından sadece Product Intent'in hedefi açılır ve ql içeriği doğrulanır. Native kabulde masaüstü ve en az 320 px mobilde tıklama, klavye, doğru mağaza, yükleme, boş/hata, iç içe tablo, ara toplamlar, hazır filtre alanı ve vazgeçme kontrol edilir. Kaydetme ve görsel kabul ürün sahibine aittir.

13 Aralık 2026 kaynak kontrolü. [Polaris Button](https://shopify.dev/docs/api/app-home/latest/web-components/actions/button), [App Bridge Navigation](https://shopify.dev/docs/api/app-home/latest/apis/user-interface-and-interactions/navigation-api), [ShopifyQL HAVING ve View in admin](https://shopify.dev/docs/api/shopifyql/latest/syntax/having), [Shopify Analytics Kaydet](https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/report-types/custom-reports/create-custom-explorations).
