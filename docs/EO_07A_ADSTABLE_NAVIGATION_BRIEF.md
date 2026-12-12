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
