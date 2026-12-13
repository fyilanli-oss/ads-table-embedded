# EO-07-A · Product Intent raporunu açma

13 Aralık 2026. Reports → Product → Intent satırındaki Page Add ikonu, açık mağazanın Shopify Analytics Yeni keşif sayfasına Product Intent sorgusunu taşır. Raporun kayıt adı **Product level intent**. Bu adı Shopify'ın Kaydet ekranında mağaza kullanıcısı girer.

| Durum | Ekran ve davranış |
|---|---|
| Başlangıç | Reports → Product → Intent. Erişilebilir ikon adı **Open Product level intent in Shopify Analytics**. |
| Açılış ve başarı | Shopify Analytics sorguyu yükler. İç içe düzen Product → Platform → Campaign → Channel, son sütun **View-to-Purchase Rate**. İlk dönem son yedi tamamlanmış gün. Kampanya veya sağlayıcı filtresi eklenmez. |
| Boş, hata veya erişim eksik | Shopify Analytics kendi durumunu ve metnini gösterir. AdsTable ek istek veya yeniden yetkilendirme akışı başlatmaz. |
| Vazgeçme | Shopify Analytics'ten geri dönüş. Kaydet'e basılmadığında rapor oluşmaz. |

Reports'un mevcut kart ve satır yapısı masaüstü ve 320 px mobil için geçerlidir. Sadece Product Intent için Polaris 2.0 s-button üzerinde icon=page-add, variant=tertiary, href ve target=_top kullanılır. Shopify App Bridge'in shopify://admin yolu etkin mağazayı seçer. Yeni keşif hedefindeki ql anahtarı Shopify'ın kendi View in admin bağlantısında kullanılır. Sorguda WHERE, Compare ve gün kırılımı yoktur. HAVING, Unknown satırlarını ve dört Intent metriğinin de eksik olduğu grupları sonuçtan çıkarır.

Sunucu oturumu, OAuth, kaynak okuma, Dataset, olay gönderimi, diğer rapor ikonları, yayın ve merge kapsam dışındadır. Yeni izin gerekmez. Shopify, mağaza kullanıcısının mevcut rapor erişimini uygular.

Yerelde yedi rapor satırından sadece Product Intent'in hedefi açılır ve ql içeriği doğrulanır. Native kabulde masaüstü ve en az 320 px mobilde tıklama, klavye, doğru mağaza, yükleme, boş/hata, iç içe tablo, ara toplamlar, hazır filtre alanı ve vazgeçme kontrol edilir. Kaydetme ve görsel kabul ürün sahibine aittir.

13 Aralık 2026 kaynak kontrolü. [Polaris Button](https://shopify.dev/docs/api/app-home/latest/web-components/actions/button), [App Bridge Navigation](https://shopify.dev/docs/api/app-home/latest/apis/user-interface-and-interactions/navigation-api), [ShopifyQL HAVING ve View in admin](https://shopify.dev/docs/api/shopifyql/latest/syntax/having), [Shopify Analytics Kaydet](https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/report-types/custom-reports/create-custom-explorations).
