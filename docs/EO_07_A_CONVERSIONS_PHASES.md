# Conversion geliştirme planı

## Faz 1 — Satışların doğruluğu

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 1.1 | Klaviyo | Açılış atıflı mükerrer satışın düzeltilmesi | 205 TL satış 280 TL görünüyor. | Yerel test geçti | 3 birim ve 75 TRY tek sipariş. Product ve Channel ayrı ayrı 9 birim ve 205 TRY. Önceki sonuç 280 TRY idi. |
| 1.2 | Klaviyo | Organik siparişlerin ayrıştırılması | Klaviyo'nun katkısı olmayan satışlar rapora giriyor. | Yerel test geçti | 25 USD organik sipariş Dataset’te korundu, iki raporun satışına eklenmedi. USD provasında 9 birim, 6 Purchase ve 205 USD satış. |
| 1.3 | Klaviyo | Gönderim günü ile satış günü ilişkisinin düzeltilmesi | Farklı günlerde aynı satışın iki defa sayılma riski var. | Yerel yeniden hesaplama geçti. Otomatik güncelleme açık | Campaign ve Flow ayrı ayrı sınandı. Pazartesi gönderilen mesajın perşembe satışları Conversions’da pazartesiye 2 birim ve 50 USD olarak yazıldı. Perşembe tekrar sayılmadı. Intent satın alma günü perşembe kaldı. Yayımlanmış günün otomatik düzeltilmesi [EO-07-A ortak işinde](https://github.com/fyilanli-oss/ads-table-embedded/blob/fbb983140ad4ce066936ac119518903d6e9a4683/docs/EO_06_V1_REPORT_READ_CONTRACT.md#geçmiş-gün-kayıtlarının-güncellenmesi) izleniyor. |
| 1.4 | Klaviyo | Campaign ve Flow mesaj varyasyonlarının doğrulanması | Click ve maliyet dağıtımı kaybolabilir. | Click ve maliyet dağıtımı yerel testten geçti | [Düzeltme](https://github.com/fyilanli-oss/ads-table-embedded/commit/9f0e362e201c160369bd806b309fe35c90726f0c) · Campaign ve Flow için e-posta A/B, SMS A/B ve tek WhatsApp mesajı. Her seviyede 12 → 14 Click, 142 USD Spend, 9 adet, 6 Purchase ve 205 USD Sales. E-posta 60 ve 40 USD doğru ürünlere döndü. Her SMS mesajı 12 USD’yi 8 ve 4 USD olarak dağıttı. Formül farkı 4.4 ve 4.5’te açık. |

Fazın hedefi: Her satışın doğru kampanyaya, doğru Channel'a, doğru güne ve yalnızca bir kez yazılması.

## Faz 2 — Ürün ve Channel kimlikleri

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 2.1 | Google | Varyantların doğrulanmış Shopify ana ürününde birleştirilmesi | Aynı ürün farklı varyantlarla ayrı görünebilir. | Yerel test ve çift denetim geçti | [#523](https://github.com/fyilanli-oss/ads-table-embedded/commit/6610eb889380fb456e1314d644bfb624019aa93b) · İki varyant tek ana ürün. Shopping ve PMax ayrı ayrı 15 Click, 30 USD Spend, 2 USD CPC, 5 Quantity Ordered, 3 Purchase, 120 USD Sales, 90 USD Sales After Spend ve 4 ROAS. Search ürününde 5 adet ve 120 USD. Search Channel altındaki Unknown 2.4’te açık. Katalogsuz Search yalnız Channel. 3 normal test geçti. Ham kayıt eşlemesi ayrı sınandı. İzole PostgreSQL’de sınırlı şemaya girilen sentetik Dataset’ten yerel HTTP alıcısına 3 Product ve 4 Channel olayı ulaştı. Kısmi veri ve bölünmüş atıf test edilmedi. CI, ortak DB, gerçek gönderim ve ekran kabulü yapılmadı. |
| 2.2 | Klaviyo | Doğrulanmış Shopify ana ürün bilgisinin Conversions'a taşınması | Dataset'teki doğrulanmış kimlik kullanılmıyor. | Yerel test ve çift denetim geçti | [Kod](https://github.com/fyilanli-oss/ads-table-embedded/commit/7b09eed25e0c20940e5d9cd8f9baefbbdb62d945) · Campaign ve Flow için e-posta, SMS ve WhatsApp. 6 normal test ve iki bağımsız denetim geçti. Dataset okuması simüle edildi. 6 satış satırında ana ürün hem Product hem Channel altında doğrulandı. USD yerel gönderiminde her düzeyde 14 Click, 142 USD Spend, 9 adet, 6 Purchase ve 205 USD Sales. Ürün etiketleri hâlâ sayısal (2.3). Eksik veya çelişkili kanıt test edilmedi. 4.4 ve 4.5 açık. CI, merge ve Development kabulü yapılmadı. |
| 2.3 | Google + Klaviyo | Product ve Channel isimlerinin taşınması | Raporda isim yerine ID görünüyor. | Yerel test ve çift denetim geçti | [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/f81c72a70e1700647b4da619417f0d15a1f17634) · [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/8ce3da21a35690c83bbf1e1f658ab00c78b4a00d) · 4 Google ve 6 Klaviyo normal test. İki düzeyde doğrulanmış ürün ve Channel adları. Başlıksız eski kayıtta başka doğrulanmış ad yoksa ID korunur. Google okuması ve 7 yerel olay, Klaviyo SQL okumasında 6 mesaj ve ayrıca simüle Dataset üzerinden yerel gönderim. Ortak SQL sayaç hatası düzeltildi. 3 izole INSERT yalnız ilgili koşulu sınadı. CI, merge, ortak DB ve Shopify ekranı doğrulanmadı. |
| 2.4 | Google | Search Channel altında bilinen ürünlerin gösterilmesi | Satılan ürün bilindiği halde Unknown görünüyor. | Yerel test ve çift denetim geçti | [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/cbd0d0d3d58666bfd99c653c1516663150c42aa0) · Jewelry Search altında Unknown yerine Lotus Bracelet, iki düzeyde 5 adet ve 120 USD. Ürün bilgisi olmayan Brand Search yalnız Channel, Unknown. Çok ürünlü iki Search türünde ürünler 30 ve 90 USD, Channel only satırı kanal ölçülerini tek kez taşır. İki yuvarlama örneğinde toplamlar 201 sent. 6 yerel test, iki bağımsız kod denetimi. İzole SQL okumasından yerel alıcıya 3 Product ve 4 Channel olayı. Kısmi ve çelişkili veriler sınanmadı. 3.2 ve 3.5 açık. CI sonucu, merge, ortak DB, gerçek gönderim ve Shopify ekran kabulü bu doğrulamaya dahil değil. |
| 2.5 | Google + Klaviyo | Aynı isimli farklı ürün ve kampanyaların kontrolü | Shopify gruplamasında yanlış birleşme riski var. | Contributions tasarımı onaylandı · Shopify gruplama kabulü açık | 18.12.2026 · [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/cbd0d0d3d58666bfd99c653c1516663150c42aa0) Shopping, PMax ve iki Search türü, [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/8ce3da21a35690c83bbf1e1f658ab00c78b4a00d) Campaign ve Flow e-posta, SMS, WhatsApp. Sentetik aynı adlar, farklı kimlikler. Yerel satır anahtarı sayısı → dört görünür boyutla grup sayısı Google Product 6→1, Channel 8→2, Klaviyo her düzeyde 16→6 (yardımcı satırlar dahil). E-posta 75 ve 50 USD aynı grupta. Google Dataset girdisinden, Klaviyo yerel günlük akışından sınandı. Development ekranında 1–17 Aralık Product Conversions verisinde Product yalnız SHOW’dan çıkarılıp GROUP BY içinde tutulduğunda sütun görünür kaldı, iki sorgu da 30 veri satırı döndürdü. Product ID, Campaign ID ve Channel ID görünür olabilir. Açık kabul kontrolü (5.2) · Product ve Channel raporlarında kullanıcı her bir ID sütununu arayüzden ayrı ayrı gizlediğinde veya kaldırdığında GROUP BY değişiyor mu? Aynı adlı farklı kimlikler, ayrıntı satırları, ara toplamlar ve genel toplam önce, sonra ve kaydedip yeniden açınca karşılaştırılacak. Gizleme seçeneği yoksa ayrıca belirtilecek. Onaylanan alan sırası belgenin sonundaki 2.5 tablosunda. Gerçek ID alanlarıyla bu kontrol ve günler arası ad değişimi henüz sınanmadı. Şema veya etiket değiştirilmedi. |

Fazın hedefi: Kullanıcının hangi ürünün hangi kampanya ve Channel altında satıldığını doğru görebilmesi.

## Faz 3 — Purchase ve Quantity Ordered

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 3.1 | Google | Shopping ve PMax Purchase eşlemesinin kontrolü | Performans eşleşmesi sırasında Purchase kaybolabilir. | Normal akış yerel test ve çift denetim geçti | [#523 testleri](https://github.com/fyilanli-oss/ads-table-embedded/commit/f79667e300348568c5a274fd6243f50ca5fd5136) · 8 test. Şifreli sentetik Shopping ve PMax ham kayıtlarından ürün performansında 1 Purchase, satışta 2 adet. İki Search kontrolü. Ayrı Dataset örneğinde iki ana ürün 1 ve 2 Purchase, Channel 3 Purchase ve 5 adet. Ayrı izole SQL okuması ve yerel HTTP alıcısında 3 Product ve 4 Channel olayı. Tek kesintisiz hat testi 5.1’de. 3.2 yerelde düzeltildi. 4.3 açık. CI, merge ve Development kapsam dışı. |
| 3.2 | Google | Channel Purchase'ın tek ürün üzerinde taşınmasının düzeltilmesi | Kanalın bütün satın almaları tek ürüne aitmiş gibi görünebilir. | Normal akış yerel test ve çift denetim geçti | [#523](https://github.com/fyilanli-oss/ads-table-embedded/commit/f67d9effe77648893f03fa840a95219c96d3eac6) · Shopping ve PMax için Channel altında önce Lotus 3, Silver boş. Artık iki düzeyde Lotus Bracelet 1 Purchase ve 2 adet, Silver Earring 2 Purchase ve 3 adet. Her kanalda 3 Purchase, 5 adet, 15 Click, 30 USD Spend, 2 USD CPC, 120 USD Sales, 90 USD Sales After Spend ve 4 ROAS. Channel Intent 8/6/3 bir kez. 8 test ve korumalar geçti. Sentetik Dataset’ten yerel alıcıya 5 Product ve 6 Channel olayı. Ayrı izole SQL okumasında 3 Product ve 4 Channel. 4.3 ve 5.1 açık. CI, merge ve Development kabulü yapılmadı. |
| 3.3 | Klaviyo | Çok ürünlü siparişlerde Product Purchase kontrolü | Ürün bazındaki satın alma sayısı ile sipariş sayısı ayrışabilir. | Normal akış yerel test ve çift denetim geçti | [Klaviyo testleri](https://github.com/fyilanli-oss/ads-table-embedded/commit/baf3da7971f46ac5b9195bd1add75cb80e4cb856) · Campaign ve Flow için e-posta, SMS ve WhatsApp. Her siparişte iki farklı ürün. Product 12 ürün–sipariş eşleşmesi, Channel 6 sipariş. İki düzeyde 13 adet, 16 Click, 142 USD Spend, 205 USD Sales ve 63 USD Sales After Spend. Eski test mevcut Shopify ana ürün doğrulamasına bağlandı. Tekrarlanan Silver satırları 3 adet ve 1 Purchase. 8 yerel test ve korumalar geçti. Sentetik kaynak, taklit veritabanı ve yerel gönderim. 3.4 ve 3.5 açık. CI sonucu, merge ve Development kabulü bu kayda dahil değil. |
| 3.4 | Klaviyo | Channel Purchase için oluşturulan Unknown satırlarının değerlendirilmesi | Gereksiz ürün satırları oluşuyor. | Karar değişti · Yerel test ve çift denetim geçti | [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/158152847cbe581371f770c828da5a3bd7f3bad0) · 18.12.2026 Fırat onayıyla iki Conversions raporundan Purchase kaldırıldı. Önceki 3.3 ve 3.4 Purchase gösterim beklentileri tarihsel. Campaign ve Flow e-posta, SMS, WhatsApp için 6 çok ürünlü veya 12 ayrı siparişte Product ve Channel başına 12 satır, 13 adet, 16 Click, 142 USD Spend, 205 USD Sales ve 63 USD Sales After Spend. Yalnız Purchase için üretilen Unknown kalmadı. 7 yerel test. Sentetik kaynak ve yerel alıcı. |
| 3.5 | Google + Klaviyo | Quantity Ordered ve Purchase ara toplamlarının doğrulanması | Ürün adedi ile satın alma sayısının karışmasını önlemek gerekiyor. | Karar değişti · Yerel test ve çift denetim geçti | [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/2fef69233fa9c132f5d8a46402b9a1efc56184b8) · 8 yerel test. Shopping ve PMax örneklerinde Channel başına 2 + 3 = 5 adet. Search ürün bilgisi varsa 5, yoksa boş. Google ham kayıt ve gönderim aşamaları ayrı sınandı. Klaviyo 3.4. İki düzeyde Click, Spend, CPC, Quantity Ordered, Sales, Sales After Spend ve ROAS. Ham kayıt, Dataset, Intent ve eski kayıt doğrulaması korundu. 3.1–3.3 eski Purchase sütunu kuralları geçersiz. Shopify olay tanımları değişmedi. İki dal ayrı. 5.1–5.6, ortak veritabanı, Meta doğrulaması, Shopify ekranı ve gerçek kabul açık. |

Fazın hedefi: Product ve Channel seviyelerinde her metriğin kendi anlamını koruması.

## Faz 4 — Maliyet dağıtımı ve formüller

| Sıra | Sağlayıcı | Yapılacak iş | Neden gerekli? | Durum | Test sonucu |
| --- | --- | --- | --- | --- | --- |
| 4.1 | Klaviyo | Email Estimated Spend dağıtımının yeniden doğrulanması | Atıf düzeltmelerinin maliyet dağıtımına etkisi kontrol edilmeli. | Nizami yerel test ve çift denetim geçti | [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/ff78a9e21469d11234f20bf7fe238c4089bbcc2f) · 8 test. Sentetik 2.400 USD / 30 = 80 USD. Campaign 600 teslimat ve 3:1 tıklama ile 36 + 12 = 48 USD. Flow 400 teslimat ve 1:3 tıklama ile 8 + 24 = 32 USD. Product ve Channel ayrı ayrı 8 Click, 80 USD Spend, 5 adet, 125 USD Sales, 45 USD Sales After Spend. Campaign açılış ve doğrudan mesaj, Flow doğrudan mesaj, A/B açık ve kapalı. Önceki gönderimin tıklaması bugüne eklenmedi. Mobil tutarlar ayrı. Ham kayıt yerel, aylık tutar ve DB simüle, yerel gönderim. Hesaplama kodu değişmedi. CI sonucu, gerçek SQL ve Shopify ekranı kapsam dışı. |
| 4.2 | Klaviyo | SMS ve WhatsApp maliyet dağıtımının doğrulanması | Ürün paylarının Channel toplamıyla tutması gerekiyor. | Nizami USD yerel test ve çift denetim geçti | [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/9ec8b4378f3d1bdf5e6d194d6291007cd2df7e81) · 9 test. Campaign SMS 8+4, Flow SMS 2+4, Campaign WhatsApp 3+6, Flow WhatsApp 2+1 USD. SMS A/B açık ve kapalı. Product ve Channel mobil toplamı ayrı ayrı 12 Click, 30 USD Spend, 8 adet, 80 USD Sales, 50 USD Sales After Spend. E-posta 100 USD ile toplam 130 USD. Ham kayıtta text_message_spend sentetik, DB ve alıcı yerel simülasyon. WhatsApp gerçek alan erişimi, canlı SQL ve Shopify ekranı doğrulanmadı. TRY EO-07-A döviz maddesinde. Hesaplama kodu değişmedi. |
| 4.3 | Google + Klaviyo | Gerçek sıfır ile eksik veri ayrımı | Satışsız ürünün maliyeti doğru hesaplanmalı. | Nizami yerel test ve çift denetim geçti · Shopify görünümü açık | [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/459cf9a192a35a0ac0168d09da66c67fe3d908b7) 9 test. Shopping ve PMax sıfır Click ve Spend, satış satırı yoksa boş. Search ürün harcaması yoksa boş. Katalogsuz Search satış 0, Spend 10, sonuç −10 USD. Yeni sıfır testi Dataset örneğinden gönderim taslağına kadar. [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/51ef58320e64d52bd6526972b1127b252cd3b792) 11 test. Campaign ve Flow e-posta, SMS, WhatsApp. Sıfır sipariş ve sıfır gelir varsa yeni tıklama satırlarında adet ve tutar 0. Tüm gelir ürünlerle eşleştiyse kalan tıklama satırlarında yalnız tutar 0. Siparişsiz günde 142 USD gider ve −142 USD sonuç. Sentetik kaynak, simüle DB ve yerel gönderim. 3.1 Purchase varyant konusu artık Conversions sütunu değil. Shopify ekranı, canlı DB ve CI sonucu doğrulanmadı. |
| 4.4 | Google + Klaviyo | Product Sales After Spend düzeltmesi | Klaviyo provasında 14 USD fark oluştu. | Nizami yerel test ve çift denetim geçti | [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/c2e868b272fdf02dccee1835e6604cf7b795167b) dalı 10 test. Shopping ve PMax ayrı ayrı 120 − 30 = 90 USD. Ürün toplamı ve grafik 180 USD. Search ürün gideri yoksa o satır, dahil olduğu toplam ve grafik boş. Dataset örneğinden taslağa. [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/52702b7862c023bd49202c1c63a8b94d04e153e4) dalı 11 test. Campaign ve Flow e-posta, SMS, WhatsApp için on ürün satırı taslak ve yerel gönderimde eşleşti. Satışsız dört ürünün 14 USD gideri dahil toplam ve grafik 205 − 142 = 63 USD. 4.3 düzeltmesi yeterli oldu. Sentetik veri, simüle DB. CI ve Shopify ekranı doğrulanmadı. |
| 4.5 | Google + Klaviyo | Channel Sales After Spend düzeltmesi | Ürün satırlarından gelen toplam kanal sonucunu bozabiliyor. | Nizami yerel test ve çift denetim geçti | [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/7c97a3ec76a538c120421287a6ed19771c120f76) dalı 11 test. Shopping, PMax, feed bağlı ve bağlı olmayan Search. İki günlük örneğin ayrı Channel toplamları ve grafik değerleri 480 − 120 = 360 ve 420 − 120 = 300 USD. Çok ürünlü Search gideri ve neti yalnız Channel only satırında bir kez. Dataset örneğinden taslağa. [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/a5496b6b65f0cf7836438a16c72156486b40e0ff) dalı 11 test. Campaign ve Flow e-posta, SMS, WhatsApp için 10 ürün satırı, 6 kanal ve günlük grafik eşleşti. 14 USD gider dahil 205 − 142 = 63 USD. 4.3 düzeltmesi yeterli oldu. Sentetik veri ve simüle gönderim. CI ve Shopify ekranı doğrulanmadı. |
| 4.6 | Google + Klaviyo | CPC ve ROAS kapsam kontrolü | Eksik verilerle yanıltıcı oranlar oluşabilir. | Yerel düzeltme, nizami test ve çift denetim geçti · Shopify toplamları açık | [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/3bca51c3ee3a2f4a58f65030bc7391461a580636) dalı 11 test. Product toplamı artık farklı kapsamlı Channel oranlarını devralmıyor. Shopping ve PMax birlikte CPC 2 USD ve ROAS 4. Maliyeti bilinmeyen Search ürünü dahilse Product toplam oranları boş. Channel CPC 2 ve ROAS senaryoya göre 4 veya 3,5. [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/1f41e9b3439aeaf380335711e6f7b75380c7db0a) dalı 11 test. Campaign ve Flow e-posta, SMS, WhatsApp için iki düzeyde CPC 142/14 ve ROAS 205/142. 5.2 ve EO-07-A ekran kabulünde eksik maliyetli Search ile karma Product ara ve genel toplamlarını doğrula. Kapsam işaretleri Shopify’a gitmiyor, ShopifyQL oranları yeniden hesaplıyor. CI ve Shopify ekranı doğrulanmadı. |
| 4.7 | Google + Klaviyo | Kuruş yuvarlama ve dip toplam kontrolü | Satır toplamları ile genel toplam farklılaşabilir. | Yerel kontrol tamamlandı · Klaviyo ortak maliyet dağıtımı onaylandı | [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/3e85123792ccc20f7a9480d1552793cbbf865c00) Search Product ve Channel satışlarında yuvarlama farkı ürünler arasında taşınmıyor. 1,005 USD ayrı ayrı 101 cent. Shopping ve PMax 1,234567 USD ayrı ayrı 123 cent. Yuvarlanan satır toplamı ile ham toplamın yuvarlanmış hali farklı olabilir. Sales After Spend bağımsız yuvarlanır. Her iki dalda 11 yerel test geçti. Klaviyo gönderimi satır bazında. İki denetçi de önceki aşamada divideKlaviyoSpend işlevinin ortak maliyetin kalan centlerini ürünlere paylaştırdığını belirledi. Fırat 18 Aralık 2026’da bu dağıtımın korunmasını onayladı. Ortak maliyetin tamamı dağıtılır. Örneğin üç eşit pay için 10 USD, 3,34 + 3,33 + 3,33 USD olarak bölünür. Gönderim sırasında ürünler arasında ayrıca yuvarlama farkı aktarılmaz. CI ve Shopify ekranı doğrulanmadı. |

Fazın hedefi: Harcama ve satışların bütün hesaplamalarda matematiksel olarak tutarlı olması.

## Faz 5 — Birleşik kontrol ve teslim hazırlığı

| Sıra | Yapılacak iş | Durum | Test sonucu |
| --- | --- | --- | --- |
| 5.1 | Google ve Klaviyo bütün normal kampanya senaryolarının ham kayıttan yerel gönderime kadar çalıştırılması | Yerel normal testler geçti · CI ayrı | 19.12.2026 · [Google #523](https://github.com/fyilanli-oss/ads-table-embedded/commit/3e2db114c4545e049161270b9fdeab090853b46c) 13/13. İlk DATASET_GOOGLE_PRODUCT_TITLE_INVALID hatası giderildi, sağlayıcı owner.provider üzerinden doğrulanıyor. Shopping, PMax, feed’li ve feedsiz Search aynı gün normal akışında ham kayıt → Dataset → kapanış → 4 Product ve 4 Channel, 8 yerel received. İki düzeyde 8 adet, 80 USD. Channel 20 tıklama, 35 USD harcama, 45 USD net. Search maliyeti Product’a dağıtılmadı. Geçmiş gün tekrarında feed’li Search belirsiz kaldı, satış korundu. [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/1f41e9b3439aeaf380335711e6f7b75380c7db0a) ayrı dalda Campaign ve Flow dahil 11/11. SQL, eşleme ve HTTP yerel simülasyon. İki bağımsız kod incelemesi tamamlandı. Canlı işlem, Shopify ekran kabulü ve merge yapılmadı. |
| 5.2 | Product ve Channel bütün sütunlarının karşılaştırılması | Normal yerel karşılaştırma geçti · ekran ve gecikme açık | 19.12.2026 · 11 sütun, her düzeyde 4 Google ve 12 Klaviyo satırı. İki bağımsız statik inceleme. Ayrıntılar belgenin sonunda. 2.5 kimlikler, 4.6 toplamlar, iki Asset Group oranları ve gecikmeli güncelleme açık. |
| 5.3 | Yapılan değişikliklerin Intent ve Contribution üzerindeki etkilerinin kontrolü | Kısmi · birleşik kontrol ve USD Contribution açık | 19.12.2026 · Ayrıntılar belgenin sonunda. |
| 5.4 | İki bağımsız denetçinin son incelemesi | Açık | — |
| 5.5 | #507 ile geçmiş bulguların karşılaştırılması | Açık | — |
| 5.6 | Eksikliklerin giderilmesi, CI ve F01 kapsamında son doğrulama | Açık | 2.3 sonrası dalları birleştirirken iki sağlayıcının Dataset alan izinlerini, koruma kayıtlarını ve migration sırasını birlikte kontrol et. Tam yazım tetikleyicisi ve iki sağlayıcının ortak akışı ayrıca sınanacak. |

## Şimdilik ayrı tuttuğumuz işler

| Konu | Durum |
| --- | --- |
| Meta | Mevcut bekleme kararı |
| Raporlama dövizi | Ortak rapor kararları |
| Shopify yeni olay tanımlamaları | Rapor geliştirmelerinden sonra |
| Ortak veritabanına uygulama | Planlanan sonraki aşama |
| Development gönderimi ve Shopify ekran kabulü | Birleşik rapor kontrolünden sonra |
| Comparison | En son |

**1.4 doğrulama sınırı.** 13 normal yerel test geçti. Birleşik e-posta ve SMS A/B provasının varsayılan 100 satırlık test planı ürün kaydında durdu. Aynı girdilerle yalnızca bu test için 200 satır kullanıldı. Günlük çalışma sınırları değişmedi. İki bağımsız denetçi ön incelemede aynı mesajın tıklama kaybını belirledi. İlk test sonrası iki inceleme, mobil varyasyon kapsamını eksik buldu. SMS A/B testi eklendi. Son iki bağımsız incelemede aynı dosya kümesinde (df8a2691) 1.4 için engel bulunmadı. WhatsApp tek mesajla sınandı. Simüle Dataset ve yerel gönderim kullanıldı. Gerçek Shopify gönderimi, ekran kabulü, CI, F01 ve merge yapılmadı.

**1.1–1.3 kod ve test kaydı.** [Klaviyo değişikliği 0a683bea](https://github.com/fyilanli-oss/ads-table-embedded/commit/0a683bea6b44279a0cca933b02b3a4f6bdbd4199) ve [normal akış testleri](https://github.com/fyilanli-oss/ads-table-embedded/blob/0a683bea6b44279a0cca933b02b3a4f6bdbd4199/tests/eo-07a-klaviyo-daily-refresh.test.js). 11 yerel test geçti. İzole PostgreSQL’de okuma işlevi sınırlı şemada ayrıca çalıştırıldı. Son denetimin eksik tutar bulgusu üzerine koruma eklendi. Son kod sürümünde çift denetim kapanışı, tam veritabanı akışı, CI, merge ve Development doğrulaması açık. Kod ayrı dalda. Önceki migration [#523](https://github.com/fyilanli-oss/ads-table-embedded/pull/523) ile sıralı.

Yapılmadı → Geliştirme tamamlandı → Yerel test geçti → Çift denetim geçti → CI geçti → Merge edildi → Development doğrulandı.

## Kritik Google senaryoları

### Aynı ürün, iki PMax Asset Group ve iki Search kampanyası — açık

**5.1 ve 5.2** kapsamında aynı mağaza, gün ve ürün için PMax 40 ve 41’de birer adet ve 10’ar USD, kataloglu Search 81’de 2 adet ve 20 USD, katalogsuz Search 91’de 3 adet ve 30 USD satış sınanacak. İki Search satışında da satılan ürün kimliği sepet verisinde var.

[Mevcut yerel test](https://github.com/fyilanli-oss/ads-table-embedded/commit/f9daf3645b5091e307b22d3644f3fd936849fcbf) her iki düzeyde 7 adet ve 70 USD’yi birer kez korudu. SQL okuması ve Shopify ürün eşlemesi simüle edildi. PMax tek satırda kaldı. Product’ta Unknown, Channel’da Asset Group belirsiz. Bu, mevcut kuralın sonucu. İki gruba ayrı atıf doğrulanmadı.

Product ve Channel için tüm sütunları, Search’te ürün harcaması yokken boş kalan alanları ve dip toplamları Shopify ekranına kadar karşılaştır. PMax’i iki gruba tahminen dağıtma. **5.3** kapsamında Contribution’da reklam ürünü, satılan ürün, rol ve Asset Group eşlemesini ayrıca sınayıp sonucu kaydet.

### Google verisinin bir saat gecikmesi — açık

**5.1 ve 5.2** kapsamında aynı mağaza, ürün, kampanya ve rapor günü için aşağıdaki iki başlangıcı ayrı ayrı çalıştır. Her birinde ilk okuma, bir saat sonraki okuma ve aynı sonucun tekrar işlenmesi sırasında ham kayıt, Dataset, gönderim ve Shopify Product ile Channel ekranlarını karşılaştır.

- **09.00, satış verisi eksik.** Click 10, Spend 20 USD, CPC 2 USD. Quantity Ordered, Sales, Sales After Spend ve ROAS eksik. Gerçek sıfırdan ayrıldığını kontrol et. Shopify’ın 0 mı yoksa — mı gösterdiği doğrulanmadı.
- **09.00, hiç kayıt gelmedi.** İlk okumada yeni satış veya sıfır satırı üretilmemeli. Başarılı boş yanıtı başarısız istekten ayır. Daha önce gösterilen verinin durumunu ve iş emrinin tekrar çalışıp çalışamadığını kaydet.
- **10.00, veri tamamlandı.** Her iki başlangıçta da aynı güne ait son sonuç 10 Click, 20 USD Spend, 2 USD CPC, 3 Quantity Ordered, 150 USD Sales, 130 USD Sales After Spend ve 7,5 ROAS olmalı. İlk durumda mevcut satır düzelmeli, ikinci durumda eksik satır oluşmalı. Tekrar işleme tıklama, gider, adet ve satışı çoğaltmamalı.

Bir saat örnek gecikmedir. Saatlik refresh kararı alınmadı. Her iki senaryonun geliştirmesi ve uçtan uca kabulü [EO-07-A · Geçmiş Gün Kayıtlarının Güncellenmesi](https://github.com/fyilanli-oss/ads-table-embedded/blob/a413612590d260609d721a70ba899905a13cf3b1/docs/EO_06_V1_REPORT_READ_CONTRACT.md#geçmiş-gün-kayıtlarının-güncellenmesi) maddesine bağlandı. Günlük akış ilk yazımı seçiyor. Aynı günün düzeltmesi ve tekrarda tutarların korunması henüz doğrulanmadı.

## 2.5 kapsamında onaylanan Contributions tasarımı · 19 Aralık 2026

| Sıra | Product Level | Channel Level |
|---:|---|---|
| 1 | Product ID | Platform |
| 2 | Product | Campaign ID |
| 3 | Platform | Campaign |
| 4 | Campaign ID | Channel ID |
| 5 | Campaign | Channel |
| 6 | Channel ID | Interactivity |
| 7 | Channel | Interacted Channel ID |
| 8 | Contribution Roles | Interacted Channel |
| 9 | Related Product ID | Product ID |
| 10 | Related Product | Product |
| 11 | Quantity Ordered (From) | Contribution Roles |
| 12 | Quantity Ordered (To) | Related Product ID |
| 13 | — | Related Product |
| 14 | — | Quantity Ordered (From) |
| 15 | — | Quantity Ordered (To) |

Product 12/15 (3 boş), Channel 15/15 (yer kalmadı). ID ve ad birlikte gruplanır. Contribution From satırında Product satılan üründür, Related Product katkı sağlayan üründür. Adet Quantity Ordered (From) alanına yazılır. Contribution To satırında Product katkı sağlayan üründür, Related Product satılan üründür. Adet Quantity Ordered (To) alanına yazılır. İki yönün adetleri satış toplamı olarak birbirine eklenmez.

Bu karar tasarımı kapsar. Yeni olay tanımı veya yayın yapılmadı. 5.2’de ID gizleme, aynı adlı farklı kimlikler, ara toplamlar ve yeniden açılış kontrolü sürüyor.

## 5.2 · Yerel Conversions sütun karşılaştırması · 19 Aralık 2026

1 Kasım 2026 sentetik günü, USD. [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/3e2db114c4545e049161270b9fdeab090853b46c) ve [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/1f41e9b3439aeaf380335711e6f7b75380c7db0a) farklı dallarda ayrı çalıştı. Yerel gönderimden dört boyut ve beş ölçü okundu. CPC ve ROAS gönderilen değerlerden bağımsız hesaplanıp yerel sonuçlarla karşılaştırıldı. Shopify ekranı açılmadı. Klaviyo SMS varyasyonlu ve varyasyonsuz koşular aynı sonuçları verdi, aşağıda tek kez gösterildi. E-posta harcaması tahmini. Çizgi eksik değeri gösterir.

### Product

| Product | Platform | Campaign | Channel | Click | Spend | CPC | Quantity Ordered | Sales | Sales After Spend | ROAS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Lotus Bracelet | Google Ads | PMax | PMax Group | 10 | 15 | 1,5 | 3 | 30 | 15 | 2 |
| Lotus Bracelet | Google Ads | Search Feed | Group 81 | — | — | — | 1 | 10 | — | — |
| Lotus Bracelet | Google Ads | Search Plain | Group 91 | — | — | — | 2 | 20 | — | — |
| Lotus Bracelet | Google Ads | Shopping | Shopping Group | 5 | 10 | 2 | 2 | 20 | 10 | 2 |
| Lotus Bracelet | Klaviyo | Launch | Launch sms | 2 | 8 | 4 | 1 | 10 | 2 | 1,25 |
| Silver Earring | Klaviyo | Launch | Launch sms | 1 | 4 | 4 | 1 | 10 | 6 | 2,5 |
| Lotus Bracelet | Klaviyo | Launch | Launch whatsapp | 1 | 3 | 3 | 1 | 10 | 7 | 3,333333 |
| Silver Earring | Klaviyo | Launch | Launch whatsapp | 2 | 6 | 3 | 1 | 10 | 4 | 1,666667 |
| Lotus Bracelet | Klaviyo | Launch | Launch | 1 | 30 | 30 | 2 | 50 | 20 | 1,666667 |
| Silver Earring | Klaviyo | Launch | Launch | 1 | 30 | 30 | 1 | 25 | -5 | 0,833333 |
| Lotus Bracelet | Klaviyo | Welcome | Welcome sms | 1 | 2 | 2 | 1 | 10 | 8 | 5 |
| Silver Earring | Klaviyo | Welcome | Welcome sms | 2 | 4 | 2 | 1 | 10 | 6 | 2,5 |
| Lotus Bracelet | Klaviyo | Welcome | Welcome whatsapp | 2 | 2 | 1 | 1 | 10 | 8 | 5 |
| Silver Earring | Klaviyo | Welcome | Welcome whatsapp | 1 | 1 | 1 | 1 | 10 | 9 | 10 |
| Lotus Bracelet | Klaviyo | Welcome | Welcome | 1 | 20 | 20 | 1 | 25 | 5 | 1,25 |
| Silver Earring | Klaviyo | Welcome | Welcome | 1 | 20 | 20 | 1 | 25 | 5 | 1,25 |

### Channel · ürün alt satırları

| Platform | Campaign | Channel | Product | Click | Spend | CPC | Quantity Ordered | Sales | Sales After Spend | ROAS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Google Ads | PMax | PMax Group | Lotus Bracelet | 10 | 15 | 1,5 | 3 | 30 | 15 | 2 |
| Google Ads | Search Feed | Group 81 | Lotus Bracelet | 2 | 4 | 2 | 1 | 10 | 6 | 2,5 |
| Google Ads | Search Plain | Group 91 | Lotus Bracelet | 3 | 6 | 2 | 2 | 20 | 14 | 3,333333 |
| Google Ads | Shopping | Shopping Group | Lotus Bracelet | 5 | 10 | 2 | 2 | 20 | 10 | 2 |
| Klaviyo | Launch | Launch sms | Lotus Bracelet | 2 | 8 | 4 | 1 | 10 | 2 | 1,25 |
| Klaviyo | Launch | Launch sms | Silver Earring | 1 | 4 | 4 | 1 | 10 | 6 | 2,5 |
| Klaviyo | Launch | Launch whatsapp | Lotus Bracelet | 1 | 3 | 3 | 1 | 10 | 7 | 3,333333 |
| Klaviyo | Launch | Launch whatsapp | Silver Earring | 2 | 6 | 3 | 1 | 10 | 4 | 1,666667 |
| Klaviyo | Launch | Launch | Lotus Bracelet | 1 | 30 | 30 | 2 | 50 | 20 | 1,666667 |
| Klaviyo | Launch | Launch | Silver Earring | 1 | 30 | 30 | 1 | 25 | -5 | 0,833333 |
| Klaviyo | Welcome | Welcome sms | Lotus Bracelet | 1 | 2 | 2 | 1 | 10 | 8 | 5 |
| Klaviyo | Welcome | Welcome sms | Silver Earring | 2 | 4 | 2 | 1 | 10 | 6 | 2,5 |
| Klaviyo | Welcome | Welcome whatsapp | Lotus Bracelet | 2 | 2 | 1 | 1 | 10 | 8 | 5 |
| Klaviyo | Welcome | Welcome whatsapp | Silver Earring | 1 | 1 | 1 | 1 | 10 | 9 | 10 |
| Klaviyo | Welcome | Welcome | Lotus Bracelet | 1 | 20 | 20 | 1 | 25 | 5 | 1,25 |
| Klaviyo | Welcome | Welcome | Silver Earring | 1 | 20 | 20 | 1 | 25 | 5 | 1,25 |

### Dip toplamlar ve açık kontroller

- Google iki düzeyde 8 adet ve 80 USD satış. Channel 20 Click, 35 Spend, 1,75 CPC, 45 Sales After Spend ve 2,285714 ROAS. Product 15 Click ve 25 Spend yalnız Shopping ile PMax’i kapsıyor. İki Search satırının 30 USD satışı dahil olduğunda yerel net ve oranlar boş. ShopifyQL bu kapsam bilgisini almıyor. Eksikleri atlayarak toplarsa net 25, CPC 1,666667 ve ROAS 3,2 gösterebilir. Bunlar ekran sonucu değildir.
- Klaviyo iki düzeyde 16 Click, 130 Spend, 8,125 CPC, 13 Quantity Ordered, 205 Sales, 75 Sales After Spend ve 1,576923 ROAS. Campaign ve Flow için altı Channel toplamı kontrol edildi.
- Ayrı iki Asset Group testinde Search dahil 7 adet ve 70 USD korundu. PMax yerel Product CPC 0,617284 ve ROAS 16,200012. Channel’da grup belirsiz olduğundan oranlar boş. İki taslağa da 2 Click, 1,23 Spend ve 20 Sales gidiyor. Bu tutarlardan hesaplanan oranlar 0,615 ve 16,260163. Gerçek rapor ve grup toplamı açık.
- Bir saat gecikme ve tekrar işleme uçtan uca doğrulanmadı. İlk gönderim yazıcısı revizyon 1 kabul ediyor. İncelenen geçmiş düzeltme işlevi iki eski TRY prova olayına bağlı. USD Conversions düzeltmesi EO-07-A kapsamında açık. 2.5 kimlik gizleme, aynı adlar ve yeniden açılış ile 4.6 Shopify ara toplamları da açık.

## 5.3 · Conversions değişikliklerinin etkisi · 19 Aralık 2026

**Kısmi.** [Google](https://github.com/fyilanli-oss/ads-table-embedded/commit/3e2db114c4545e049161270b9fdeab090853b46c) ve [Klaviyo](https://github.com/fyilanli-oss/ads-table-embedded/commit/1f41e9b3439aeaf380335711e6f7b75380c7db0a) ayrı dallarda incelendi. İki bağımsız statik denetim yapıldı. Ortak SQL, Shopify ekranı ve birleşik dal sınanmadı. 5.4 ayrı kalır.

- **Google Intent.** Yerel rapor girdisinde Click / Add to Cart / Checkout / Purchases ve üç geçiş oranı beklenenle eşleşti. Product ve Channel Shopping 10/5/2/1 (%50, %40, %50), PMax 10/4/2/1 (%40, %50, %50). İki Search türü ayrı ayrı yalnız Channel 20/5/2/1 (%25, %40, %50). Search burada Ad Group düzeyinde, katalog tespiti sınanmadı. Mevcut kesirli sepet testi çalıştırıldı ancak nizami kabule dahil edilmedi. Ayrı günlük PMax testi tek Asset Group’ta geçti.
- **Google Contribution.** Mevcut TRY testinde yerel ürün eşlemesi ve SQL okuması simüle edildi. Her iki düzeyde Shopping ve PMax ayrı ayrı 2 adet, 12,50 TRY, Direct. İki Search türü ayrı ayrı 2 adet, 20 TRY, Indirect. Bu mevcut davranış, yeni rapor tasarımının kabulü değildir.
- **İki Asset Group.** 40 ve 41 için aynı teklifin reklam ve satış kimliği shopify_US_123_456. Dataset tek Advertised kaydı, 2 adet, 20 USD, kanal unresolved. Search 81 ve 91 sırasıyla 2/20 USD ve 3/30 USD, reklam ürünü yok, satılan aynı teklif, Assisted. PMax satırını mevcut Contribution işlevi TRY beklediği için currency_mismatch ile durdurdu. USD rapor satırı ve toplam doğrulanmadı, döviz veya dağılım değiştirilmedi.
- **Klaviyo.** Campaign ve Flow e-posta, SMS, WhatsApp için yerel Intent adımları kontrol edildi. Satın alma işlem gününde, Conversions gönderim günü kullanabiliyor. Ayrı TRY günlük provasında SQL okuması taklit edilerek Contribution Product ve Channel’da aynı 9 adet, 205 TRY, Indirect görüldü. Her iki düzeyde Campaign e-posta/SMS/WhatsApp 3/75, 1/20, 1/20 ve Flow 2/50, 1/20, 1/20. MMS ayrı sınanmadı. Intent ham ürün kimliği ile Conversions doğrulanmış ürün anahtarının uyumu ayrıca kontrol edilecek.
- **Dallar arası açık risk.** Klaviyo 20261218130000 SQL’i Google Search toplamını searchChannelSales altında veriyor. Klaviyo dalındaki Contribution okuyucusu bunu kullanmıyor. Google dalındaki okuyucu doğrulanmış ürün satışlarından kalanı Channel’da Unknown altında gösteriyor. İki değişiklik birlikte sınanmadan eksiksiz toplam kabul edilmez. Canlı kayıp gözlenmedi.
