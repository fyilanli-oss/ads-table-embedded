# 18 · Dataset → Shopify Analizler bağımsız statik denetim

**Sonuç hayır.** Doğru Dataset tek başına yeterli değil. İlk açık kayıp Klaviyo yardımcı kümelerinin taşmada boşaltılması. Sonraki kayıplar arasında Conversion kimlikleri ve ölçü kapsamı var. Günlük yayın ile Analizler’de doğru görünüm arasında ayrıca yetkili çağrı, yayımlanmış şema, görünürlük ve toplam doğrulaması gerekiyor.

Kaynak yalnız codex/eo07a-product-funnel, 8c20cbab ve diskteki altı fark. Bunlar Google ürün dönüşüm modülü, migration lineage, OAuth ve raw-source makine sözleşmeleri, 20261222200000 migration metni ve google-conversion-cross-sale testi. Son ikisi izlenmiyor. SQL metni statik incelendi, çalıştırılmadı. 22 Aralık 2026. Canlı veri, tarayıcı, CI, provider isteği, test yürütme, deploy, OAuth akışı, diğer incelemeler ve karşılaştırma yok. Yeni izin gerekmedi. Örnekler hesap veya koşullu kod sonucu. Gözlenmiş ekran değeri yok. P0 teslim öncesi engel, P1 rapor kabulü öncesi, P2 bakım ve ek kanıt. Koru için öncelik regresyon korumasını gösterir.

## Resmî platform doğrulaması · 22 Aralık 2026

[App Events 2026-10](https://shopify.dev/docs/api/app-events/latest) her istekte bir olay, kurulmuş uygulama ve yayımlanmış analytics_app_events bildirimi gerektiriyor. [Olay oluşturma](https://shopify.dev/docs/api/app-events/latest/creating-events) en fazla 15 skaler alan, 64 karakter anahtar, 128 karakter metin, 64 karakter idempotency_key, normal olaylarda 24 saat tekilleştirme ve geleceğe en fazla 5 dakika belirtiyor. [Analytics](https://shopify.dev/docs/apps/build/app-events/analytics) para için tanımlı döviz ve tam alt birim, asenkron doğrulama, boyutlar için 730 gün, boyutsuz saatlik ölçüler için en fazla 1095 gün veriyor. 202 yalnız alındıdır. [ShopifyQL](https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/report-types/shopifyql-editor/shopifyql-syntax) sorgu sırası ve toplam anahtarlarını açıklıyor. Bu kaynaklar belirli mağazada ilgili şemaların yayında olduğunu, bölme ve grup toplamı sonuçlarını, negatif düzeltme kabulünü veya ekranı doğrulamaz.

## Yol matrisi

Her hücre Product / Channel sırasındadır. C yerel Conversion ve çağrılırsa HTTP fabrikası, F yerel Funnel ve harici taşıyıcılı fabrika, K yeni Contribution taslağı, L yerel hesap, ? açık kanıt, — hedef satır yok. Bu işaretlerin hiçbiri gerçek gönderim veya görsel kabul değildir. Her hücre aşağıdaki sütun sözlüğünün tamamına uygulanır.

|Sağlayıcı ve tür|Conversion|Funnel|Contribution|Kanıt ve kapsam|
|---|---|---|---|---|
|Google Merchant PMax|C/C|F/F|K/K|7,11,27 · asset group ve offer, tek hedef veya unresolved|
|PMax ürün kanıtsız|—/—|—/—|?/ ?|7:84–87 PD tek başına ürün değildir, 27:179–186 yalnız açık eksik eşleme Unknown olabilir|
|Shopping ürünlü|C/C|F/F|K/K|7:6,46–77 ad group, 11:54–119, 27:274–350|
|Shopping ürün kanıtsız|—/—|—/—|?/ ?|Ürün performansı veya satış kanıtı olmadan ürün türetilmez. Kampanya türünün sağlayıcıda mümkün olduğu iddia edilmiyor|
|Search ürünlü ve ürünsüz|—/—|—/—|—/—|20261220110000:13–20 limitten önce, 7:225,21:106,27:255–277. Dataset silinmez. Eski dal 18-12|
|Meta kataloglu|L/L|—/—|K/K koşullu|9:21–75, 22:65, 27:282–321. Verified reklam ürünü, eski intent ayrı|
|Meta katalogsuz|—/L|—/—|—/— satış özeti|9:50–53,27:224–249 taslak atlar, eski sales-only iki Unknown görünüm|
|Meta katalog kanıtı belirsiz|L/L Unknown|—/—|?/ ?|9:54–61,27:179–186 Meta eksik eşleme istisnasında yok|
|Klaviyo Campaign Email|C/C|F/F|K/K koşullu|9:237–275,21:54–77,27:329–335 açma ve doğrulanmış mesaj|
|Flow Email|C/C|F/F|K/K koşullu|9:243–249 açma istisnası Campaign, Flow için verified gerekir|
|Campaign SMS|C/C|F/F|K/K koşullu|8:20–49,9:229–234,11:146–198|
|Flow SMS|C/C|F/F|K/K koşullu|Aynı yollar, flow_message kimliği|
|Campaign MMS|?/ ?|?/ ?|?/ ?|tests/eo-07a-product-funnel.test.js:88 SMS’e çeviriyor|
|Flow MMS|?/ ?|?/ ?|?/ ?|Ayrı mms ağırlık desteği yok|
|Campaign WhatsApp|C/C|F/F|K/K koşullu|8:21,9:229,21:39–48|
|Flow WhatsApp|C/C|F/F|K/K koşullu|Aynı yollar, Flow kimliği|
|Campaign ve Flow Push, push-notification, diğer|?/ ?|?/ ?|?/ ?|app/lib/providers/klaviyo-reporting.server.js:29–31 etiket desteği, 8:21 ağırlık yok. Genel mesaj projeksiyonu özel servis kanıtı sağlamaz|

Klaviyo K için medium ayrı boyut değil. Eşleme, satış rolü, para ve adet desteği gerekir. Meta yeni teslim fabrikalarının sağlayıcı listesinde yok. Her sağlayıcı atfı kendi iddiası. Ortak Shopify sipariş anahtarı olmadan sağlayıcılar toplamı benzersiz mağaza satışı sayılmaz.

## Sütun ve hesap sözlüğü

- Conversion Product → Product, Platform, Campaign, Channel. Channel → Platform, Campaign, Channel, Product. Click ve Quantity Ordered ondalık sayaç, Spend, Sales ve Sales After Spend USD cent. CPC = ΣSpend / ΣClick ve ROAS = ΣSales / ΣSpend. Net yalnız aynı kapsamda ΣSales − ΣSpend. 14:3–22 dün, WHERE yok, GROUP_TOTALS ve TOTALS, satış azalan. 15:188–215 çocuklar veya Unknown, Google’da ayrıca yalnız net Channel only satırı. Ürün filtresi bu düzeltmeyi dışarıda bırakabilir. 19:47–51 eski Purchase kabulü yeni sütun değildir. 15:71–77 yeni olayda beş ölçü, dört metin. Yerel CPC, ROAS, coverage ve intent ayrıntıları taşınmaz.
- Funnel Product → product_id, product, platform, campaign_id, campaign, channel_id, channel. Channel aynı yedili, ürün sonda. Click, Add to Cart, Checkout, Purchase, Units Sold beş bağımsız sayıdır. Oranlar ΣATC/ΣClick, ΣCheckout/ΣATC, ΣPurchase/ΣCheckout ve ΣPurchase/ΣClick. 11:202–220 yerel oran, 22:43–54 yalnız çocuklar. 21:121–134 eski Channel niyet mutabakatı 11:226 tarafından alınmıyor. Kanal PD toplamı eşit varsayılamaz. docs/evidence/eo07a-shopify-product-funnel-draft/{product-funnel,channel-funnel}.toml:1,64–91 yerel parçalar. Eski Intent sorguları yeni olayların kanıtı değil.
- Contribution Product → Product ID, Product, Platform, Campaign ID, Campaign, Channel ID, Channel, Contribution Roles, Related Product ID, Related Product. Channel → Platform ve kampanya/kanal çiftleri, Interactivity, Interacted Channel ID, Interacted Channel, ürün çifti, katkı rolü ve ilişkili ürün çifti. İkisinde Quantity Ordered From ve To. 3:2–46. Direct From, çapraz ters ürünlü To. Eski 29:3–89 day, platform, campaign, channel, Product için product_name, Channel için interactivity/interacted_channel, contribution_role, sales_role, advertised/sold SKU ve ürün, quantity_ordered, sales, quantity_contributed_to, contribution_to. Bugün, artan boyut sırası. TRY ve USD handle ayrı, eski sorgu USD son ekini kullanmıyor.
- Ölçü paydası 0 veya eksikse oran yok, geçerli 0 pay korunur. Kanal, ürün, gün ve platform kaldırıldığında aynı hesap yeniden yapılmalı. Örneğin iki satır 2/10 ile 1/100 için oran 3/110, ortalama %10,5 değil. Tam eşleşmeyen gözlemler için yalnız bilinen alt kapsam ya da açık eksik durum gerekir. Gerçek Shopify sonucu tüm hücrelerde görülmedi.

## İşlem ve kanıt zinciri

app/lib/refresh/development-conversions-start.server.js:20–27,82–103 runDevelopmentConversions → 13:49–70 → 20:23–74 → 26:48–112 → 17:90–139 → 25:46–93. Başlangıç ve Funnel fabrika isimleri app içinde tanım seviyesinde. 18:11–26 eski Contribution gönderim bileşimi, 24:43–52 eksik ürün koruması. Klaviyo Email için 20261222180000:14–41 tık günü, mobil 8:46 gönderim günü, satış 9:239–276 send_date veya kanıtlı bakiye, Funnel 21:54–77 eylem günü. 20:64–66 mağaza yerel gün başı kullanır, bu hesap saatlerini mağaza saatine yeniden dağıtmaz. 17:74–80 eski Klaviyo atıf gününü ayrıca doğrular. Gece sınırı ve yaz saati kabulü açık.

Google yerel değişikliği 20261222200000:14–24 yalnız Conversion okuyucusuna advertised ID ekler. 20261220140000:10–22 Funnel önceki okuyucuyu kopyalar. Bu yüzden sonraki SQL değişiklikleri otomatik paylaşılmaz. Yeni metrik için en az okuyucu, hesap, satır eşleme, olay doğrulama, TOML, ShopifyQL ve regresyon olmak üzere yedi temas noktası var. Snapshot, düzeltme ve geçmiş uyumluluk ayrıca kontrol edilmeli. Kimlik doğrulama, tekrar engeli, sahiplik, şifreleme ve teslim kaydı ayrı korunmalı.

Test kaynakları yalnız okundu. tests/google-conversion-cross-sale.test.js:7–65 doğrudan ve çapraz örnek toplamı 20 tık, 40 gider, 6 adet, 280 satış, 240 net, 7 ROAS. tests/eo-07a-product-funnel.test.js:224–339 alt satır, açılma, farklı gün ve çapraz kısıt. tests/shopify-contribution-draft.test.js:6–49 aynı ad ve Search. tests/shopify-google-conversions-delivery.test.js:55 sahte fetch. Hiçbiri bu incelemede çalıştırılmadı. Gerçek yetkili kabul için her satırın kaynak ID, okuma, projeksiyon, gönderilen değer, HTTP sonucu ve ekran hücresini, sıfır ile beklenen yokluğu ayrı kaydetmek gerekir.

## Bulgular

### 18-01 · Tek otomatik zincir yok

P0 · Mimari risk · Tümü · Üçü · Product ve Channel

`app/lib/reporting/shopify-conversions-delivery.server.js:11–20,73–91 createConversionsReportDelivery`

HTTP taşıyıcısı Google ve Klaviyo Conversion için mevcut. runDevelopmentConversions sadece tanım ve testlerde. Funnel dış submit bekliyor, Contribution taslak.

Örnek — Bir günlük Dataset kapanır, üç çift raporun yayımlandığı çıkarılamaz. Etki alanı — Tüm sütunlar. Müdahalesiz sonuç — Teslim boşluğu.

Öneri — Her onaylı rapor için ayrı yetkili işi kapalı makbuza bağla, destek matrisini doğrula. Yan etki — Kuyruk yükü artar. Kabul — Her uygun makbuzdan beklenen handle ve satır kadar doğrulanmış sonuç. Bağımlılık — Yayın ve sağlayıcı yetkileri.

### 18-02 · Taşma gerçek boş sonuç gibi taşınıyor

P0 · Kod hatası · Klaviyo · Conversion,Funnel · Product ve Channel

`supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:262–293 analytics.read_conversions_facts`

Ana facts hata verirken link, ürün niyeti, niyet tıklamaları ve open purchases sınır aşımında [] olur. Funnel aynı tanımı kopyaladı.

Örnek — 20.001 tıklama alt satırı → 0 taşınan kayıt, satışlar kalabilir. Etki alanı — Click, CPC, maliyet payı, ATC, Checkout, Purchase, oranlar. Müdahalesiz sonuç — Eksik kapsam complete olur.

Öneri — Her aile için overflow durumunu döndür, ilgili yayını beklet, tutarlı sayfala. Yan etki — Büyük gün gecikir. Kabul — 19.999/20.000/20.001 için tam sayım veya açık duruş. Bağımlılık — SQL okuma ve iki yükleyici.

### 18-03 · Aynı adlı kayıtlar ayırt edilemiyor

P0 · Kod hatası · Google,Klaviyo · Conversion · Product ve Channel

`app/lib/reporting/shopify-conversions-draft.server.js:55–95 reportRow`

Kimlikler rowKey içinde kalır. ShopifyQL yalnız ürün, platform, kampanya ve kanal adlarını gruplar.

Örnek — İki farklı Kupa ürünü aynı kanalda 3 ve 5 tık → tek 8. Etki alanı — Tüm boyutlar ve ölçüler. Müdahalesiz sonuç — Aynı ad birleşir, yeniden adlandırma böler.

Öneri — Kararlı ürün, kampanya ve kanal kimliği yayımla, anahtarla grupla. Başlık değişimini ayrıca yönet. Yan etki — Alan bütçesi +3. Kabul — İki ayrı kimlik ve 8 dip toplamı, isim değişimi senaryosu. Bağımlılık — TOML ve sorgu sürümü.

### 18-04 · Net tutar ve para toplamları ayrışabilir

P0 · Kod hatası · Google,Klaviyo · Conversion · Product ve Channel

`app/lib/reporting/shopify-conversions-draft.server.js:41–52,71–77 usdCents / reportRow`

Satış, gider ve fark ayrı ayrı satır bazında yuvarlanıyor.

Örnek — USD 1.004 satış, 0.005 gider → 100−1=99 cent, net 0.999 →100 cent. Etki alanı — Spend, Sales, Sales After Spend, ROAS, CPC. Müdahalesiz sonuç — Ekran aritmetiği tutmaz.

Öneri — Kaynak hassasiyetinde mutabakat yap, kuruş kalanı belirlenmiş tek sıra ile paylaştır, gösterilen neti aynı tahsisle üret. Yan etki — Bazı satırlar bir cent değişir. Kabul — Satır, ara toplam ve dipte fark 0 cent, pozitif ve negatif örnekler. Bağımlılık — Para politikası.

### 18-05 · Eksik kapsam ve tahmin etiketi kaybolur

P0 · Mimari risk · Google,Klaviyo · Conversion · Product ve Channel

`app/lib/reporting/shopify-conversions-delivery.server.js:57–70 loadReport`

Taslak coverage nesnesi atılır, complete sabit. Sorgu kapsama bakmadan bölüyor.

Örnek — A gider 10 ve 2 tık, B gider 20 ve tık eksik → gözlenen toplam 30/2 güvenilir CPC olamaz. Etki alanı — CPC, ROAS, net, tahmini gider. Müdahalesiz sonuç — Kısmi oran kesin görünür.

Öneri — Ölçü bazında kapsam sayaçlarıyla tam olmayan grubu gizle, ayrı tahmin göstergesi taşı. Alan yetmezse yayını beklet. Yan etki — Bazı toplamlar boş kalır. Kabul — Eksik, sıfır, eski, desteklenmeyen ve tahmin için ayrı kanıt. Bağımlılık — ShopifyQL ve alan sınırı.

### 18-06 · Çözülemeyen kanal tüm görünümü durdurabilir

P0 · Kod hatası · Google · Funnel · Product ve Channel

`app/lib/reporting/shopify-product-funnel-delivery.server.js:22–38 productFunnelEventRow`

googleRows null channelId ile bağımsız PMax adet satırı oluşturabilir. validateFunnelFields yedi dolu string istiyor.

Örnek — Kanalı bilinmeyen lead_units 2 → channel_id null, doğrulama hatası. Etki alanı — İki seviyede günün tüm ölçüleri. Müdahalesiz sonuç — Doğru diğer satırlar da gönderilemez.

Öneri — Çözülemeyen için ayrılmış, gerçek ID ile çakışmayan boyut ve açık durum tanımla, kanıt yoksa o kapsamı beklet. Yan etki — Unknown grubu oluşur. Kabul — Belirsiz ve doğrulanmış kanal aynı günde, uydurma atama yok. Bağımlılık — 11 googleRows 115–138 ve 19 validateFunnelFields.

### 18-07 · Geç düzeltme güncel olaylara bağlı değil

P0 · Mimari risk · Tümü · Üçü · Product ve Channel

`app/lib/reporting/shopify-reread-report-delivery.server.js:3–19 createShopifyRereadReportDelivery`

Revizyon 2 yolu eski ecosystem probe handle çiftini kullanır, ilk yazıcı yalnız revizyon 1 kabul eder.

Örnek — Dün 100 satış bugün 110 → yeni handle için +10 yolu kanıtsız. Etki alanı — Geç satış, iade, maliyet, tarih, kimlik. Müdahalesiz sonuç — Eski toplam kalır ya da tam tekrar mükerrer olur.

Öneri — Güncel şema bazında teyitli önceki görünümden fark planla. Negatif sayı desteklenmezse yayımlamadan önce kesinleşmeyi bekle. Yan etki — Gecikme veya yeni sürüm. Kabul — 100→110, isim değişimi, silme ve unknown için tek nihai değer veya açık bekleme. Bağımlılık — Platform düzeltme yeteneği ve kalıcı kayıt.

### 18-08 · Makbuz ve gerçek katkı satırları farklı ayrıntıda

P1 · Mimari risk · Tümü · Üçü · Product ve Channel

`supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql:47–74,124–155 analytics.read_conversions_facts`

Seçili hesap ve tüketilmiş geçerli batch kapsamı güçlü. Gün okuması tek makbuzun ID listesiyle sınırlandırılmıyor, snapshot tek sourceBatchId tutuyor.

Örnek — D+2 satışının D gönderimine katkısını D makbuzundan tek başına geri bulmak mümkün olmayabilir. Etki alanı — Tüm tutarlar ve atıf. Müdahalesiz sonuç — Farkın kaynağı belirsiz.

Öneri — Katkı yapan tüm fact sürümü, anahtarı, kaynak ve projeksiyon sürümünü özel satır soy ağacına bağla. Geç satışları kesme. Yan etki — Ek depolama ve silme yükü. Kabul — Her olaydan tüm girdi satırlarına ve tersine birebir iz, başka hesap yok. Bağımlılık — Saklama ve silme kapıları.

### 18-09 · Purchase ürün başına sipariş sayısıdır

P1 · Ürün kararı · Klaviyo · Funnel · Product ve Channel

`app/lib/reporting/shopify-intent-draft.server.js:54–76 joinKlaviyoProductIntent`

Girdi siparişi ürün bazında tekilleştirir. Channel olayları çocuk sayaçlarını aynen taşır.

Örnek — Tek sipariş A×2 B×1 → Purchase toplamı 2, Units Sold 3, benzersiz sipariş 1. Etki alanı — Purchase ve iki satın alma oranı. Müdahalesiz sonuç — Dönüşüm oranı yanlış yorumlanır.

Öneri — Ölçüye ürün-sipariş anlamını açıkça ver veya kanal için ayrı tekil sipariş ölçüsü tasarla. Yan etki — Ürün toplamı ile benzersiz sipariş ayrışır. Kabul — Aynı ürün çok satır, iki ürün tek sipariş, açık ve doğrudan atıf ayrı mutabık. Bağımlılık — Sipariş tanımı.

### 18-10 · Yalnız adet kanıtı olan satır eklenmez

P1 · Kod hatası · Klaviyo · Funnel · Product ve Channel

`app/lib/reporting/product-funnel.server.js:146–198 klaviyoRows`

Miktar haritası kurulur ama yalnız mevcut Intent satırları dolaşılır. hasCounts Units Sold içermez.

Örnek — Açılma atfıyla iki ürün satırı, birinde purchase kanıtı ve başka aksiyon yoksa o ürünün adedi çıkmayabilir. Etki alanı — Units Sold. Müdahalesiz sonuç — Adet eksikliği.

Öneri — Tam ve yetkili miktar anahtarlarını aksiyon anahtarlarıyla birleştir. Purchase bilinmiyorsa boş bırak. Yan etki — Yeni yalnız adet satırı. Kabul — Tıklamasız ve purchase sayacı olmayan destekli satışta adet korunur. Bağımlılık — 21:28,119 ve SQL kapsamı.

### 18-11 · Lead Units ile tüm satılan adetler farklı

P1 · Ürün kararı · Google · Funnel · Product ve Channel

`app/lib/reporting/product-funnel.server.js:54–69,101–119 googleRows`

Yalnız native advertised=sold satırında lead_units kullanılır. Bir varyantta eksik gözlem ebeveyn toplamını null yapar.

Örnek — A→B satışında B miktarı Conversion’da olabilir ama A huni adedi artmaz. Etki alanı — Units Sold, Purchase. Müdahalesiz sonuç — Satış farkı hata sanılır.

Öneri — Etiketi doğrudan lead adedi olarak netleştir. Satılan tüm adetler istenirse ayrı ölçü aç. Yan etki — Raporlar arası anlam değişir. Kabul — Varyant A1→A2, çapraz ve direkt örneklerin beklenen adetleri imzalı. Bağımlılık — Metrik sözlüğü.

### 18-12 · Eski yolda Search için ayrı davranış var

P1 · Mimari risk · Google · Contribution · Product ve Channel

`app/lib/reporting/shopify-report-row.server.js:251–277,363–371 projectRows`

Taslak Search kampanyasını dışlar. draft=false dalı searchChannelSales verilirse kalanı Channel satışına ekler.

Örnek — Search toplamı 30 ve bilinen satış 20 → 10 eski yola girebilir. Etki alanı — Sales, Channel, Unknown. Müdahalesiz sonuç — Yanlış şablon Search taşır.

Öneri — Rapor kapsamını iki projeksiyon öncesinde tek yerde uygula, Dataset’i değiştirme. Yan etki — Eski sonuçlar değişebilir. Kabul — İki Search türü Dataset’te kalır, hedef iki görünümde sıfır satır. Bağımlılık — SQL girdisi ve şema seçimi.

### 18-13 · Yeni kimlikli taslak ile eski gönderim ayrışıyor

P1 · Mimari risk · Tümü · Contribution · Product ve Channel

`app/lib/reporting/contribution-draft.js:15–46 contributionDraftRow`

Yeni Product 10+2, Channel 13+2 alan. Eski gönderici farklı SKU ve para alanları bekler, taslakta eventHandle yok.

Örnek — Yeni Channel’a tek ek alan 16 eder. Etki alanı — Kimlik, From/To, satış, SKU. Müdahalesiz sonuç — Yanlış başlık veya reddedilen alan.

Öneri — Onaylı alan setiyle sürümlü olay ve sorgu oluştur, 15 sınırını üretim öncesi doğrula. Yan etki — Şema geçişi gerekir. Kabul — İki görünümde birebir TOML, payload ve sorgu sözleşmesi. Bağımlılık — Yayın kararı.

### 18-14 · Karşı bacak her zaman iki seviyede oluşmuyor

P1 · Doğrulama gerekli · Google · Contribution · Product ve Channel

`app/lib/reporting/shopify-report-row.server.js:329–350 projectRows`

Product To daima eklenir. Channel To için ilişki veya doğrulanmış Google kaynağı gerekir.

Örnek — A→B 2 adet, kaynak ve hedef çözümsüzse Product To 2, Channel To yok. Etki alanı — To, Interactivity, ara toplam. Müdahalesiz sonuç — İki seviye farklı görünür.

Öneri — Çözümsüz bakiyeyi ayrı mutabakat kaydında tut. Ürün kararıyla Unknown ilişki ekle. Yan etki — Yeni ayrım. Kabul — Product To = Channel To + gerekçeli dışlanan To. Bağımlılık — Çözümsüz kanal politikası.

### 18-15 · Yerel katalog kırılımı reklam farkını taşımaz

P1 · Mimari risk · Meta · Conversion · Product ve Channel

`app/lib/reporting/meta-klaviyo-conversions.server.js:21–75 projectMeta`

Katalogda yalnız verified ürün hareketi, eşleşmeyen reklam toplamında oran bastırılır. Unknown satırı sales alır, gerçek reklam cost farkı ayrıca gitmez.

Örnek — Reklam 100, ürünler 80 → 20 ayrı bakiye gerekli. Etki alanı — Spend, click, CPC, ROAS. Müdahalesiz sonuç — Reklamla toplam tutmaz.

Öneri — Reklam bazında kanıtlı kalanı ayrı tut, doğrulanmamış ürüne dağıtma. Yan etki — Yeni bakiye grubu. Kabul — 80+20=100, katalogsuz satış sadece uygun düzeyde. Bağımlılık — Meta rol ve yayın kabulü.

### 18-16 · MMS ve Push kapsamı kanıtlanmıyor

P1 · Doğrulama gerekli · Klaviyo · Conversion,Funnel · Product ve Channel

`app/lib/reporting/klaviyo-conversion-clicks.server.js:14–49,59–67 klaviyoClickWeights`

Ağırlık email, sms, whatsapp için. MMS testte SMS olur. Anahtar medium/gün/message kullanır, campaign/flow ayrımı bu noktada yok.

Örnek — Aynı mesaj ID iki tipte mümkünse aynı tıklama ağırlığı iki defa kullanılabilir. Etki alanı — Click ve maliyet payları. Müdahalesiz sonuç — Yanlış atıf veya kayıp.

Öneri — Doğrulanmış servis eşlemesi ve mesaj ID tekillik kontrolü ekle. Bilinmeyeni ayrı tut. Yan etki — Kısmi kapsam bekler. Kabul — Her tipte gerçek medium kanıtı, mesaj çakışması halinde duruş. Bağımlılık — Sağlayıcı sözleşmesi.

### 18-17 · Günlük tahmin ile aylık tutar farkı

P1 · Ürün kararı · Klaviyo · Conversion · Product ve Channel

`app/lib/reporting/meta-klaviyo-conversions.server.js:163–195 allocateKlaviyoEstimates`

30 günlük cent tutarı günlük yuvarlanır. Sıfır ağırlık veya eksik tıklamada tek kanal korunur, çoklu Unknown olur.

Örnek — 10 USD /30 → 33 cent ×30=9.90 USD. Etki alanı — Spend, net, ROAS. Müdahalesiz sonuç — Tahmin yanlış kesinlikte okunur.

Öneri — 30 günlük tam tutar hedefse dönem bazında kalan centi dağıt, gerçek sıfır ile eksik ağırlığı ayrı işaretle. Yan etki — Tarihe göre bir cent fark. Kabul — 30 gün ve değişim tarihinde tutar mutabakatı. Bağımlılık — Tahmin dönemi.

### 18-18 · Mobil maliyet erken yuvarlanır

P1 · Mimari risk · Klaviyo · Conversion · Product ve Channel

`app/lib/reporting/meta-klaviyo-conversions.server.js:91–96,310–325 mobileReportSpend / projectKlaviyo`

Mesaj toplamı cent olur, ardından ağırlıklar dağıtılır. Email tıklama günü, mobil gönderim günü kullanır.

Örnek — İki mesaj 0.004 USD ise ikisi de 0, toplam yuvarlandığında 1 cent. Etki alanı — Spend, CPC, ROAS. Müdahalesiz sonuç — Küçük giderler silinir.

Öneri — Kaynak hassasiyetini son tahsise dek koru, dönem ve mesaj kalanını uzlaştır. Yan etki — Önceki tahminlerle fark. Kabul — Gecikmiş SMS ve WhatsApp tıklarında toplam cent korunur. Bağımlılık — Kaynak hassasiyet kanıtı.

### 18-19 · Yalnız USD kabul ediliyor

P1 · Mimari risk · Google,Klaviyo · Conversion,Funnel · Product ve Channel

`app/lib/reporting/shopify-product-funnel-delivery.server.js:64–79 loadReport`

Funnel para sayacı içermese de farklı para birimi tüm görünümü bekletir. Conversion reportRow da USD ister.

Örnek — EUR hesabında 10 tık bile yayımlanamaz. Etki alanı — Tüm sütunlar. Müdahalesiz sonuç — Sessiz bekleme.

Öneri — Açık destek matrisi ve engel nedeni üret, sayım için para bağımlılığını ürün kararıyla ayır. Kur uydurma. Yan etki — Yeni kapsam testi. Kabul — USD, EUR, TRY ve karışık günde açık sonuç. Bağımlılık — FX ve destek kararı.

### 18-20 · Kısmi teslim toplu belirsizliğe döner

P1 · Mimari risk · Tümü · Üçü · Product ve Channel

`app/lib/reporting/shopify-initial-report-snapshot-writer.server.js:59–80 saveInitialShopifyReport`

Product sonra Channel gönderilir. Alt nedenler yakalanarak tek unconfirmed hatasına çevrilir.

Örnek — Product 10 kabul, Channel 3. olay ret → öncekiler kalır. Etki alanı — Tüm toplamlar. Müdahalesiz sonuç — Kısmi gün tam sanılır.

Öneri — Özel iş kaydında handle, sıra, ret ve belirsizliği ayrı sakla, açık uzlaştırma olmadan tekrar yapma. Yan etki — Operasyonel iz artar. Kabul — Ret, kayıt kaybı ve zaman aşımında önceki alındılar korunur. Bağımlılık — Teslim defteri.

### 18-21 · 202 görünürlük teyidi sağlamaz

P1 · Shopify kısıtı · Tümü · Üçü · Product ve Channel

`app/lib/reporting/shopify-report-event.server.js:76–93 sendShopifyReportEvent`

Kod 202 ve success ile received der. Analizler denetimi eşzamansız, boyut geçmişi sınırlı.

Örnek — Dev Dashboard’da kabul, sorguda satır yok olabilir. Etki alanı — Tüm ekranlar. Müdahalesiz sonuç — Teslim yanlış yorumlanır.

Öneri — Yayımlanmış şema ve mağaza bazında sorgu kontrolünü ayrı durum yap, 730 gün sonrası kırılım vaat etme. Yan etki — Gecikmeli kabul. Kabul — Her çiftte görünür satır ve toplam kanıtı, 731. gün ayrı durum. Bağımlılık — Resmî App Events belgesi.

### 18-22 · ShopifyQL toplam davranışı açık

P1 · Doğrulama gerekli · Tümü · Üçü · Product ve Channel

`app/lib/reporting/shopify-conversions-draft-templates.js:3–26 conversionsQuery`

Conversion dün ve sales DESC, oranlar alias üzerinden. Temel rapor bugün. Yeni Funnel ve Contribution sorgusu uygulama içinde doğrulanamadı.

Örnek — 1/1 ve 9/3 gider/tık → toplam CPC 10/4=2.5. Etki alanı — Oranlar, filtre, sıralama, toplam. Müdahalesiz sonuç — Yanlış oran veya farklı gün.

Öneri — Toplam taban sayılarından bölüm yap. Eşit satış için ID sırası, eksik/sıfır payda, boyut kaldırma ve tarih denetimi ekle. Yan etki — Sorgu değişir. Kabul — Aynı tarihte Product/Channel alt ve dip sonuçlar beklenenle birebir. Bağımlılık — Gerçek Analizler kabulü.

### 18-23 · Seri ağ ve veri tabanı yükü

P1 · Ölçüm gerekli · Tümü · Üçü · Product ve Channel

`app/lib/reporting/shopify-initial-report-dispatch.server.js:71–115 dispatch`

Her yeni olay için claim, tek HTTP ve record. Önce tüm olaylar hazırlanır. Development teslimi 60 saniye.

Örnek — 1000 mağaza ×100 çocuk ×2 düzey = 200.000 HTTP ve 400.000 kayıt çağrısı, tek rapor varsayımı. Etki alanı — Gecikme, kısmi gün. Müdahalesiz sonuç — Zaman aşımı.

Öneri — Mağaza adaleti ve sınırlı iş kuyruğu ölç, aynı teslimde sıralı duruşu koru. Yan etki — Bellek ve kuyruk gideri. Kabul — p50/95/99 okuma, bellek, şifreleme, kuyruk yaşı, ret, kilit ve maliyet ölçümleri. Bağımlılık — İzole yük yetkisi.

### 18-24 · Şema değişikliği dağınık

P2 · Mimari risk · Tümü · Üçü · Product ve Channel

`app/lib/reporting/shopify-initial-report-schema.server.js:11–61 validateFunnelFields / validateConversionsReportFields`

Funnel sayaçları ortak listede, Conversion alanları ayrıca elle yazılır. Eski snapshot metni byte, yeniler karakter sayar.

Örnek — 70 Türkçe çift baytlı harf eski kolda 140 byte. Etki alanı — Metin ve yeni metrikler. Müdahalesiz sonuç — Sürüm sapması.

Öneri — Sürüm bazlı alan türü ve hassasiyet sözlüğünden doğrulayıcıları üret, güvenlik doğrulamalarını koru. Yan etki — Uyumluluk testi artar. Kabul — 128/129 karakter, çok bayt ve eski snapshot regresyonu. Bağımlılık — Şema sürümü.

### 18-25 · Yerel test uçtan uca kabul sağlamaz

P2 · Doğrulama gerekli · Google,Klaviyo · Üçü · Product ve Channel

`tests/shopify-google-conversions-delivery.test.js:6–55 test / fetchFn`

Sahte taşıyıcı, yerel taslak ve fixture farklı katmanları inceler.

Örnek — Dört sahte alındı gerçek Shopify ekranını ispatlamaz. Etki alanı — Tüm sütunlar. Müdahalesiz sonuç — Kapsam olduğundan geniş sanılır.

Öneri — Aynı özel satır kimliğiyle her aşamanın beklenen/görülen defterini üret. Yan etki — Ek kanıt maliyeti. Kabul — Her zorunlu hücre ve beklenen satır yokluğu ayrı kaydedilir. Bağımlılık — Ayrı prova izinleri.

### 18-26 · Doğrulanmış ana ürün ve Search sınırı

P1 · Koru · Google · Conversion,Funnel · Product ve Channel

`app/lib/reporting/google-product-conversions.server.js:11–38,46–77,224–232 verifiedParent / salePlacements / projectGoogleConversionFacts`

Satılan ürün tek yerleşime yönelir, gider reklamda kalır. Çelişen yerleşim belirsiz. Search projeksiyonda çıkar.

Örnek — A maliyet 5, B satış 20 → 5 B’ye taşınmaz. Etki alanı — Click, spend, quantity, sales. Müdahalesiz sonuç — Yanlış ürün veya Search sızıntısı.

Öneri — SQL limit öncesi filtreyi ve kimlik kanıtını koru, iki yerleşim testini ekle. Yan etki — Ek test. Kabul — PMax ve Shopping için tek/çok yerleşim, Search iki tipte dışarıda. Bağımlılık — Yerel migration uygulanması ayrıca gerekli.

### 18-27 · Karşı bacak ayrı ölçüdür

P1 · Koru · Tümü · Contribution · Product ve Channel

`app/lib/reporting/shopify-report-row.server.js:46–67,332–349 toShopifyReportRow / projectRows`

From gerçek adet ve satış, To katkı miktarı alır. Yönler ayrı anahtarlıdır.

Örnek — A→B 2, B→A 3 ise From=5 ve To=5, gerçek adet 5. Etki alanı — Quantity Ordered From/To. Müdahalesiz sonuç — 10 adet yanılsaması.

Öneri — İki sütunu tek satış toplamına ekleme. Yönlü anahtar ve seen kontrolünü koru. Yan etki — İki görünümde daha çok satır. Kabul — Her iki yönde tekil satır ve ayrı sütun toplamı. Bağımlılık — Rol kanıtı.

### 18-28 · Belirsiz cevapta kör tekrar yok

P1 · Koru · Tümü · Üçü · Product ve Channel

`app/lib/reporting/shopify-initial-report-dispatch.server.js:90–115 dispatch`

Kayıtlı received atlanır, önceki tamamlanmamış claim bekler. Payload kimliği mağaza, olay, yayın ve satıra bağlı.

Örnek — Üçüncü yanıt kaybında dördüncü gönderilmez. Etki alanı — Mükerrer koruması. Müdahalesiz sonuç — 24 saat dışı duplikasyon riski.

Öneri — Kalıcı kayıt ve sahiplik kontrollerini koru. Yeni yayın kimliğiyle otomatik tekrar açma. Yan etki — Elle uzlaştırma gerekir. Kabul — Kayıp cevap, kayıt kaybı ve yeniden başlatmada ikinci yazma yok. Bağımlılık — Kalıcı ledger.

### 18-29 · Hesap ve mağaza ayrımı

P1 · Koru · Google,Klaviyo · Conversion · Product ve Channel

`supabase/migrations/20261216210000_eo07a_shopify_conversions_delivery_authority.sql:28–52 analytics.read_closed_shopify_conversions`

Kapanan kaynak, sağlayıcı ve bağlantı kontrol edilir. Google raporlama hesabı, Klaviyo tek aktif uygun hesap ister.

Örnek — Etkin hesap B iken A makbuzu yetki vermez. Etki alanı — Tüm ölçüler. Müdahalesiz sonuç — Eski hesap güncel sanılabilir.

Öneri — SQL ve snapshot sahiplik kontrollerini koru, hesap geçişini dispatch öncesinde de doğrula. Yan etki — Ek doğrulama. Kabul — İki mağaza, değişen nesil ve hesapta çapraz veri yok. Bağımlılık — Yetkili okuma.

## Metindeki kaynak numaraları

- 0 · `app/lib/reporting/channel-intent.server.js`
- 1 · `app/lib/reporting/compare-calendar.server.js`
- 2 · `app/lib/reporting/compare-request.server.js`
- 3 · `app/lib/reporting/contribution-draft.js`
- 4 · `app/lib/reporting/conversion-labels.server.js`
- 5 · `app/lib/reporting/conversion-metrics.server.js`
- 6 · `app/lib/reporting/google-conversions-request.server.js`
- 7 · `app/lib/reporting/google-product-conversions.server.js`
- 8 · `app/lib/reporting/klaviyo-conversion-clicks.server.js`
- 9 · `app/lib/reporting/meta-klaviyo-conversions.server.js`
- 10 · `app/lib/reporting/meta-product-intent.server.js`
- 11 · `app/lib/reporting/product-funnel.server.js`
- 12 · `app/lib/reporting/report-catalog-evidence.server.js`
- 13 · `app/lib/reporting/shopify-conversions-delivery.server.js`
- 14 · `app/lib/reporting/shopify-conversions-draft-templates.js`
- 15 · `app/lib/reporting/shopify-conversions-draft.server.js`
- 16 · `app/lib/reporting/shopify-google-conversions-delivery.server.js`
- 17 · `app/lib/reporting/shopify-initial-report-dispatch.server.js`
- 18 · `app/lib/reporting/shopify-initial-report-publication.server.js`
- 19 · `app/lib/reporting/shopify-initial-report-schema.server.js`
- 20 · `app/lib/reporting/shopify-initial-report-snapshot-writer.server.js`
- 21 · `app/lib/reporting/shopify-intent-draft.server.js`
- 22 · `app/lib/reporting/shopify-product-funnel-delivery.server.js`
- 23 · `app/lib/reporting/shopify-report-correction.server.js`
- 24 · `app/lib/reporting/shopify-report-dataset-loader.server.js`
- 25 · `app/lib/reporting/shopify-report-event.server.js`
- 26 · `app/lib/reporting/shopify-report-publication-snapshot.server.js`
- 27 · `app/lib/reporting/shopify-report-row.server.js`
- 28 · `app/lib/reporting/shopify-report-snapshot-repository.server.js`
- 29 · `app/lib/reporting/shopify-report-templates.js`
- 30 · `app/lib/reporting/shopify-reread-report-delivery.server.js`
- sql · `supabase/migrations/20261218150000_eo07a_klaviyo_conversion_attribution.sql`
- auth · `supabase/migrations/20261216210000_eo07a_shopify_conversions_delivery_authority.sql`
- test · `tests/shopify-google-conversions-delivery.test.js`
