# A6 EO — Tek Hat Yürütme Kuralı ve Bütünleşik İş Paketleri Ana Tablosu

> **Kaynak ve çeviri — 19 Ekim 2026:** Onarılmış özgün gövde `docs/evidence/A6_DOCS_01_MASTER_RESTORED_SOURCE_2026-10-19.txt` içinde, önceki `3f767043b5a529fffb80859824316d197fec782fc31e6896202046810f4d89f9` SHA-256 değeriyle korunur. Sağlam kaynak `6e95ba9c7134d56e6cf11eba03be149c502e9672` commit'i, `e601d036afe990cfcd71242674d9c5fe390d2d06` blob'udur. `9b17ca992355d46fb05281430addf938c95f07d9` kaynağında başlayan bozuk içerik PR #75 ile `main`e taşınmıştı; tahminle yeniden kurulmadı. Bu belge sağlam kaydın Türkçe anlatımıdır; onarım kanıtını değiştirmez.
>
> **Güncel yetki:** Aşağıdaki durum tabloları, kaynakta “güncel aktif iş”, `Unknown Channel` ve kabul-bekliyor ifadeleri tarihsel kayıttır; bugünkü durum veya kural değildir. Güncel durum `docs/EXECUTION_PLAN.md`, bağlayıcı sözleşme `contracts/a6-eo-implementation-master-v1.json`, nihai senaryolar `docs/EO_04_ANALYSIS_DESIGN_BOOK.md` içindedir. EO-01–04 ve A6-TECH-01 kabulleri korunur; aktif kapı A6-DOCS-01'dir, EO-05 başlamaz. Bu dil teslimi yeni kod veya canlı işlem yetkisi vermez.

**Tarih:** 4 Ekim 2026
**Durum:** EO ana yürütme başlangıç kaydı — tarihsel
**Otorite:** Execution Plan ve EO yürütülebilir sözleşmesi
**Amaç:** Dallanıp budaklanan paralel paket ağını engellemek ve bütün yeni uygulama işlerini tek EO hattında yürütmek.

## Analist sonucu

Bundan sonra AdsTable geliştirmesinde tek aktif ürün hattı **A6-EO** olacaktır.

E, R ve A6-RM paketleri yeniden çalıştırılacak paralel iş listesi değildir. Bunlar tarihsel karar, gereksinim, risk ve kanıt referans havuzudur. Yeni uygulama maddeleri eski paketlerin kopyası olarak değil, temiz gömülü ürünün kendi mimarisine ve müşteri yolculuğuna göre EO paketlerinde tanımlanır.

Bu ana tablo kabul edilmeden EO-01 kurulumuna başlanmaması ilk kuruluş kapısıydı; EO-01 sonradan kabul edilmiştir.

## Değiştirilemez yürütme kuralları

1. Aynı anda yalnız bir EO ana paketi `In progress` olabilir.
2. Ana paket sırası `EO-01 → EO-10`dur; sonraki paket öncekinin kabulü olmadan başlayamaz.
3. E, R veya A6-RM altında yeni uygulama paketi açılmaz.
4. Eski paketler yalnız ilgili EO satırının `references` alanında kullanılır.
5. Bir EO paketi eski bir yükümlülüğü ancak birebir kabul kanıtı ve açık kapanış kaydıyla kapatabilir; “kapsama aldık” Done değildir.
6. Production'ı korumak için zorunlu acil koruma gerekirse EO dışı geliştirme sayılmaz; ayrı, minimum, geri alınabilir ve açık insan kararıyla yapılır.
7. Ana paket altındaki sabit alt paket kimlikleri en fazla tek seviyedir: `EO-04-A`, `EO-04-B` gibi. Varsayılan olarak `EO-04-B-1-C` türü ikinci/üçüncü seviye paket açılmaz.
8. Alt paket içindeki teknik adımlar kontrol listesi/test olarak tutulur; yeni paket kodu verilmez.
9. Yeni bulgu önce mevcut aktif EO ana paket risk kaydına yazılır. Doğası başka ana pakete aitse o ana paketin `pending_findings` alanına aktarılır; yeni paralel harf dizisi açılmaz.
10. Her ana paket başlamadan önce analist özeti verilir: iş çıktısı, iş değeri, kapsam, kapsam dışı, bağımlılık, canlı etki, kabul ve geri alma.
11. Her ana paket bittiğinde dört sonuç birlikte yazılır:
    - üretilen gerçek çıktı;
    - geçen kabul/kanıt;
    - referans paketlerden kapanan/açık kalan yükümlülükler;
    - sıradaki tek ana paket.
12. Kod yazılması, PR merge'i veya deployment tek başına Done değildir.
13. Merge her zaman açık kullanıcı onayı ister.
14. Production, sağlayıcı, veri taşıma, otorite geçişi ve yıkıcı devreden çıkarma kendi birebir insan onay kapılarını korur.

## Durum sözlüğü

- **Ready:** Önceki paket ve teslim kuralları tamam; başlanabilir.
- **Not started:** Sırası gelmedi.
- **In progress:** Tek aktif ana paket.
- **Verification:** Uygulama hazır; kanıt/insan kabulü bekleniyor.
- **Done:** Sözleşme, CI, canlı/mağaza kanıtı ve gerekli insan kabulü tamam.
- **Blocked:** Belgelenmiş dış bağımlılık olmadan ilerlenemiyor.
- **Post-review:** Review tesliminden sonra yürütülür; erken başlatılmaz.

## Ana iş paketleri tablosu

| Ana paket | Doğal amacı | Faz | Başlangıç bağımlılığı | Sabit alt paket sayısı | Durum |
|---|---|---|---|---:|---|
| EO-01 | Temiz çalışma zamanı/repository/CI sınırı | Review için kritik | EO-F7 + bu ana tablo | 3 | Done |
| EO-02 | Çalışma alanı/kurulum/abonelik/gizlilik temeli | Review için kritik | EO-01 | 4 | In progress |
| EO-03 | OAuth/bağlantı/token otoritesi | Review için kritik | EO-02 | 4 | Not started |
| EO-04 | Üç sağlayıcı adaptörü | Review için kritik | EO-03 | 5 | Not started |
| EO-05 | Zamanlayıcı/Dataset/kesinleşme | Review için kritik | EO-04 | 5 | Not started |
| EO-06 | Formül/sorgu/BFF API | Review için kritik | EO-05 | 5 | Not started |
| EO-07 | Üç yüzeyli Shopify UI | Review için kritik | EO-06 | 6 | Not started |
| EO-08 | Taşıma/eşlik/kontrollü pilot/geri alma | Review için kritik | EO-07 | 4 | Not started |
| EO-09 | Geçiş/kararlılık/eski tüketici sıfır | Review sonrası/geçiş | EO-08 + ayrı geçiş GO | 3 | Not started |
| EO-10 | Arşiv/saklama/devreden çıkarma | Eski tüketici sıfırlandıktan sonra | EO-09 + yıkıcı işlem onayı | 4 | Not started |

Toplam: **10 ana paket, 43 sabit alt paket**. Bu sayı hedef plan başlangıcıdır; teknik kontrol listeleri paket sayısını artırmaz.

## EO-01 — Temiz çalışma zamanı kabuğu, CI ve bağımlılık sınırı

- **EO-01-A — Repository ve fiziksel sınır:** Ayrı ve boş temiz GitHub repository sınırı kurulacak; eski repository fork edilmeyecek veya topluca kopyalanmayacak.
- **EO-01-B — Resmî teknoloji yığını, paket tanımı ve CI:** Güncel resmî Shopify teknoloji yığını seçilecek, temiz bağımlılık tanımı kilitlenecek ve yasak import/yol/tablo/ortam CI kapıları kurulacak.
- **EO-01-C — Üç yollu, veri iddiası taşımayan Preview kabuğu:** Yeni Vercel Preview projesinde `/`, `/ad-analysis` ve `/settings` yol kabukları veri iddiası ve canlı ortam bağlantısı olmadan oluşturulacak.

Çıktı: temiz repository ve Preview kabuğu.
Referans: A6-RM-01, E3 mimari dersleri, Shopify gömülü arayüz anayasası.

## EO-02 — Çalışma alanı, kurulum, abonelik/deneme ve gizlilik temeli

- **EO-02-A — Özel şemalar, roller ve migration zinciri:** Yeni Standard Supabase projesinde özel şema, en az yetkili roller ve temiz migration zinciri kurulacak.
- **EO-02-B — Çalışma alanı, kurulum ve nesil otoritesi:** Shopify kurulum/oturum/ilk yükleme akışı çalışma alanı ve kurulum nesli otoritesine bağlanacak.
- **EO-02-C — On dört günlük deneme, abonelik ve kullanım hakkı:** On dört günlük deneme ve abonelik Shopify abonelik otoritesiyle, doğrulanmış kurulu Shopify mağazasına bire bir bağlı yönetilecek.
- **EO-02-D — Gizlilik, kaldırma, silme ve temiz yeniden kurulum:** Gizlilik uyum webhook'u, Delete my data, uygulama kaldırma ve yeni nesil temiz kurulum yaşam döngüsü kurulacak.

Çıktı: temiz veri temeli ve tam mağaza yaşam döngüsü.
Referans: A6-RM-03/04/05, E10-T4/T7, R2.

## EO-03 — Kanonik OAuth, bağlantı ve token kasası

- **EO-03-A — OAuth işlem sınırı:** OAuth state, PKCE, nonce, TTL, dönüş ve çalışma alanı bağları tek kullanımlık güvenli tek işlem sınırına alınacak.
- **EO-03-B — Şifreli token kaydı ve başlangıç koruması:** Sağlayıcı token'ları yalnız sunucuda şifreli, sürümlü ve eksik yapılandırmada güvenle duracak biçimde saklanacak.
- **EO-03-C — Bağlantı ve raporlama hesabı otoritesi:** Doğrulanmış sağlayıcı hesapları ve seçili Reporting Account, değiştirilemez kurulu Shopify mağazası otoritesinin altında kanonik olarak yönetilecek.
- **EO-03-D — Yeniden bağlanma, bağlantı kesme ve yenileme yaşam döngüsü:** Yeniden bağlanma, bağlantı kesme, token yenileme ve yeniden yetkilendirme veri veya yetki uydurmadan güvenle tekrarlanabilir çalışacak.

Çıktı: tek sağlayıcı otoritesi ve güvenli token yaşam döngüsü.
Referans: A6-RM-01, R0/R5/R6, E7.

## EO-04 — Meta, Google Ads ve Klaviyo adaptörleri

- **EO-04-A — Ortak adaptör sözleşmesi:** Üç sağlayıcı için ortak istek, ham kanıt, destek durumu, mağaza adayı keşfi/filtreleme, kota ve hata yanıtı sözleşmesi kurulacak.
- **EO-04-B — Meta adaptörü — OAuth kabulü / raporlama sözleşmesi incelemesi:** Meta OAuth, 1–3 gerçek reklamveren hesabı ve tek Reporting Account akışı kabul edildi. Tam Windows akışı ve iOS temiz-oturum OAuth başlangıcı PASS'tir; role sahip olmayan Windows hesabı Android ile aynı beklenen Meta review-öncesi kısıtını üretmiştir. Android tekrarı opsiyonel regresyon kontrolüdür. Channel = Ad ve ürün ekonomisi kuralları ortak EO-04-E analist özetinde ürün sahibi kabulünü bekler; raporlama çalışma zamanı başlamamıştır. PR #68 merge commit'i: `23911ffd565f385c02693ed7a1f3a07f017c30f5`.
- **EO-04-C — Google Ads adaptörü — OAuth kabulü / raporlama sözleşmesi incelemesi:** Çalışan Connect, hesap seçimi, tek Reporting Account, Resume setup ve önce yetki iptal eden Disconnect akışı kabul edilmiştir. Standard Shopping Channel = Ad Group, PMax Retail Channel = Asset Group ve Search Channel = Ad Group kararları ortak EO-04-E analist özetinde ürün sahibi kabulünü bekler; raporlama çalışma zamanı başlamamıştır. PR #67 merge commit'i: `a518be0`.
- **EO-04-D — Klaviyo adaptörü — OAuth/harcama kabulü / raporlama sözleşmesi incelemesi:** OAuth, tek Connected Account, ilk Estimated 30-Day Email Spend, aynı gün Update spend, Change value, yeniden bağlanma ve önce yetki iptal eden Disconnect ürün akışı kabul edilmiştir. `2026-10-15` Campaign Variation GA ve Event attribution sınırı 16 Ekim'de yeniden doğrulandı. Raporlama çalışma zamanı ve tahmini harcama dağıtımı başlamamıştır. PR #70 merge commit'i: `1ac9c8d`.
- **EO-04-E — Üç sağlayıcının birlikte kabulü — sözleşme incelemesi:** Meta, Google Ads ve Klaviyo ortak Channel, Sales Role, Zero Value, Unknown Channel, ürün kimliği ve sağlayıcı maliyeti sınırı `docs/EO_04E_THREE_PROVIDER_CHANNEL_PRODUCT_ECONOMICS_START_BRIEF.md` ile ürün sahibi kabulüne hazırdır. Runtime ve canlı sağlayıcı kabulü başlamamıştır.

Çıktı: ham kanıt ve standartlaştırılmış, gerçeği koruyan sağlayıcı verileri.
Referans: R6/R7/R7-B5 ve en alt analiz seviyesi keşif girdileri.

## EO-05 — Zamanlayıcı, Dataset V2, kur dönüşümü, olgunluk ve uzlaştırma

- **EO-05-A — Saatlik zamanlayıcı, iş bölümü, süreli sahiplik ve ilerleme kaydı:** AdsTable yönetimli saatlik zamanlayıcı; belirlenimci iş bölümü, tek çalıştırma sahipliği, ilerleme kaydı ve kurulu mağaza kapsam uyumsuzluğu kontrolüyle kurulacak.
- **EO-05-B — Dataset V2, kur dönüşümü ve kaynak geçmişi:** Kanonik gerçekler, kurulu Shopify mağazası kapsamı, Klaviyo dağıtılmış harcaması, kaynak para birimi, kur dönüşümü ve kaynak geçmişi çalışma alanı sınırında saklanacak.
- **EO-05-C — Olgunluk, attribution süreleri ve kesinleşme:** Sağlayıcıların geçmiş günleri sonradan değiştirebildiği attribution pencereleri için kayan düzeltme ve doğru güncellik/kesinleşme kuralları kurulacak.
- **EO-05-D — İlk yükleme, güvenli tekrar yazma ve uzlaştırma:** Dün+bugün ilk yüklemesi, güvenli yeniden işleme, tekrarlanabilir ekle/güncelle ve sağlayıcı–Dataset uyuşmazlık uzlaştırması uygulanacak.
- **EO-05-E — Operasyonel gözlemlenebilirlik:** İş durumu, gecikme, hata ve alarm kanıtları secret veya PII sızdırmadan gözlemlenebilir olacak.

Çıktı: AdsTable yönetimli, saatlik ve düzeltilebilir kanonik veri katmanı.
Referans: A6-RM-06/07, E9-T8, R3/R4/R7.

### 26 adımlık çalışma ve açık kabul maddeleri

EO-05 başında başlayan çalışma tek kayıt olarak EO-05 altında izlenir. [26 adımın teslim, açık kanıt ve kapanış tablosu](plans/EO_05_06_REVISED_PLAN_2026_10_27.md#eo-05-26-adımlık-çalışma-ve-açık-kabul-maddeleri) · [Makine kaydı](../contracts/a6-eo-implementation-master-v1.json#eo05_ordered_remediation_acceptance_2026_11_25)

[Sentetik prova ve mevcut kod kanıtı](plans/EO_05_06_REVISED_PLAN_2026_10_27.md#sentetik-prova-ve-mevcut-kod-kanıtı) ilgili adımı, kullanılan kodu, doğrulanan sonucu ve gerçek kanıt açığını birlikte gösterir.

## EO-06 — Formül, sorgu ve aynı-origin BFF/API

**26 adımlık çalışmadan kabul referansları.** EO-06-A kapsam kararında 24–25, EO-06-E teknik kabulünde 20 ve 26 gözden geçirilir. EO-07-F sağlayıcı ürün verisi kabulünde 08–10, 16–19 ve 21’deki açık kanıtlar da izlenir. [Açık kabul tablosu](plans/EO_05_06_REVISED_PLAN_2026_10_27.md#eo-05-26-adımlık-çalışma-ve-açık-kabul-maddeleri)

22 Kasım 2026'da [EO-06-A formül motoru başlangıç notu](EO_06A_FORMULA_ENGINE_START_BRIEF.md) hazırlandı. Paket uygulamasının açılışı ayrı izlenir.

- **EO-06-A — Formül motoru:** Önce toplulaştırılan KPI, Klaviyo maliyet dağıtımı, CPC/ROAS/CPS/revenue/revenue margin ve para birimi güvenli hesaplamalar uygulanacak.
- **EO-06-B — Sorgu, filtre ve karşılaştırma anlamları:** Tarih, varlık, veri seviyesi, filtre ve dönem karşılaştırma kuralları tek sorgu sözleşmesinde kurulacak.
- **EO-06-C — BFF yolları ve DTO yanıt yapısı:** Çalışma alanını oturumdan türeten aynı-origin BFF yolları ve üç yüzey için kararlı DTO yanıt yapıları hazırlanacak.
- **EO-06-D — Destek, null ve güncellik anlamları:** Unknown, unsupported, stale, partial ve gerçek zero durumları API boyunca birbirinden ayrı tutulacak.
- **EO-06-E — Sözleşme ve güvenlik kabulü:** Müşteri kapsamı bozma, formül, sorgu ve API sözleşme/güvenlik testleriyle bu katmanın kabulü kanıtlanacak.
- **EO-07-F — Shopify raporlarının gerçek sağlayıcı veri kabulü:** Meta, Google Ads ve Klaviyo için kanıtlanabilir en alt ürün/etkileşim seviyesi, reklamı yapılan ve satılan Shopify ürün kimlikleri, satış adedi ve tutarı kaynağa karşı doğrulanır. Etkileşim alan ürünün satın alındığı ve alınmadığı iki Cross-sell senaryosu kapsanır. Mevcut kanıtlar kullanılır ve açık kalan kontroller tamamlanır. [Rapor veri kabulü](EO_06_V1_REPORT_READ_CONTRACT.md#sağlayıcı-ürün-ve-cross-sell-verisinin-doğrulanması)

Çıktı: eksik/bilinmeyeni sıfır yapmayan API.
Referans: A6-RM-08/09, E11 ve Dataset V2 sözleşmeleri.

### EO-06-B dönem karşılaştırması

**25 Kasım 2026 · Uygulama taslağı.** V37’deki Compare seçimi, mevcut Dataset’teki iki tarih aralığını aynı ürün, kanal, kampanya ve platform filtreleriyle okur. Uygulama mağazanın Shopify saat dilimindeki takvim günlerini kullanır. Her iki uç tarih dahildir. [Ana sözleşme](../contracts/a6-eo-implementation-master-v1.json)

| Seçim | Tarih kuralı |
|---|---|
| No comparison | Yalnızca ana aralık okunur. |
| Previous period | Karşılaştırma ana aralığın başlangıcından bir gün önce biter. Başlangıç, ana aralıkla aynı gün sayısını verecek şekilde hesaplanır. |
| Previous year | Karşılaştırma geçen yılın aynı ay ve gününde başlar. Başlangıç 29 Şubat ise ve önceki yıl artık yıl değilse 28 Şubat kullanılır. Bitiş, ana aralıkla aynı gün sayısını verecek şekilde hesaplanır. |
| Custom range | Kullanıcının seçtiği iki tarih geçerli ve sıralı olmalı. Gün sayısı ana aralıkla eşleşmiyorsa seçim kabul edilmez. |

Summary/Table için 90 gün, Daily için 31 gün sınırı her aralığa ayrı uygulanır. İki dönem kronolojik sırada gün sırasına göre eşlenir. Alınamayan gün kendi tarihini korur ve eksik veri olarak kalır. Kaynakta doğrulanmış sıfır değer sıfır olarak kalır. `Sales` ve `Purchase` aynı dönemleri kullanır.

#### Kabul örnekleri

| Ana aralık | Seçim | Beklenen sonuç |
|---|---|---|
| 1–7 Ekim 2026 | Previous period | 24–30 Eylül 2026. İki dönem de 7 gün. |
| 1–7 Ekim 2026 | Previous year | 1–7 Ekim 2025. İki dönem de 7 gün. |
| 28 Şubat–1 Mart 2024 | Previous year | 28 Şubat–2 Mart 2023. İki dönem de 3 gün. |
| 29 Şubat 2024 | Previous year | 28 Şubat 2023. İki dönem de 1 gün. |
| 1–7 Ekim 2026 | Custom range, 10–16 Eylül 2026 | Kabul edilir. İki dönem de 7 gün. |
| 1–7 Ekim 2026 | Custom range, 10–15 Eylül 2026 | Seçim reddedilir. Karşılaştırma aralığı 6 gün. |
| 7–9 Mart 2026, America/New_York | Previous period | 4–6 Mart 2026. Yaz saati geçişine rağmen iki dönem de 3 takvim günü. |
| 1–7 Ekim 2026 | Previous period, 26 Eylül verisi eksik | 26 Eylül ciro ve satış adedi sıfıra çevrilmeden ilgili eksik veri durumuyla gösterilir. |

EO-06-B’nin bu adımının çıktısı, sorgunun kullanacağı günler ve eşleme kurallarıdır. Grafik bağlantısı EO-07’de yapılır.

### EO-06-C Compare API ve PostgreSQL provası

**25 Kasım 2026.** Mevcut Compare API işleyicisi, depodaki mağaza kurulum SQL fonksiyonları ve kanonik Compare migration’ı aynı izole PostgreSQL 17.5 provasında çalıştı. Shopify oturumu ve Admin mağaza yanıtı sentetik olarak verildi. Prova iki mağazayı aynı ürün, hesap, kampanya ve kanal filtreleriyle çağırdı.

- Birinci mağazada 1–7 Ekim ve 24–30 Eylül karşılaştırıldı. 2 Ekim’deki iki ürün satışı ve 36,75 TRY korundu. 3 Ekim’deki kısmi tutar boş kaldı. 25 Eylül’deki kayıtlı sıfırlar döndü. Diğer günlere sıfır satırı eklenmedi.
- İkinci mağazada aynı filtreler yalnız o mağazanın 99 TRY’lik satırını döndürdü. İstekten mağaza kapsamı gönderme denemesi 400 döndü.
- Refresh Dataset rolünün mevcut olduğu ve olmadığı iki prova ile 12 mevcut takvim/API testi geçti.

Bu kanıt API işleyicisinden izole veritabanına kadar olan zinciri kapsar. Gerçek Shopify Admin oturumu, canlı mağaza verisi ve yayın kabulü açık kalır. [Prova kodu](../tools/eo06b-report-sales-compare-probe.mjs) · [Makine kaydı](../contracts/a6-eo-implementation-master-v1.json#eo06c_compare_api_sql_rehearsal_2026_11_25)

### EO-06-D veri durumları ve refresh kanıtı

**25 Kasım 2026.** Compare V1, Dataset’teki metrik desteğini, gözlem durumunu ve kaynak kapsamını mevcut alanlarında taşır. Takvim günü ve veri durumları aşağıdaki anlamları korur.

| Durum | Compare V1 karşılığı |
|---|---|
| Gerçek sıfır | Desteklenen ve gözlenen metrikte kaynakta kaydedilmiş `"0"` değerini koru. |
| Eksik metrik | Desteklenen metrikte gözlem `missing` ve değer `null`. |
| Bilinmeyen | Destek veya gözlem `unknown` ise değer için tahmin yapma. Durumu ilgili alanda koru. |
| Desteklenmeyen | Metrikte `unsupported` bilgisini ve `null` değeri koru. |
| Kısmi | `sourceCompleteness: partial` olan satırda gelen değerler ile eksik alanlar birlikte korunur. |
| Gün veya dönem için satır yok | Boşluğu koru. Yalnız boş sonuçtan bir günün hiç okunmadığı, başarısız olduğu ya da sıfır satış yaptığı söylenemez. |
| Güncellik | Compare V1 yanıtında ayrı güncellik alanı henüz yok. Rapor tarihi, tablo yazım tarihi ve kaynak olgunluğu üzerinden gecikme durumu türetilmez. |

**Güncellik için kullanılabilecek mevcut kanıt.** Sağlayıcı hesabı ve gün için yayımlanan rapor makbuzu; gün, iş, revizyon, satır sayısı ve checkpoint’i birbirine bağlar. Fiziksel rapor ve makbuz geri okunup doğrulandıktan sonra iş `completed` olarak kapanır ve `operations.refresh_runs.finished_at` yazılır. Gelecekteki okuma, aynı mağaza/kurulum nesli, sağlayıcı hesabı ve günün **hâlâ geçerli yayın makbuzuyla eşleşen kapanışı** esas alabilir. Kuyruk taraması, ham kayıt makbuzu veya tek başına kapanış zamanı yeterli kanıt değildir. Son yenileme başarısızsa son geçerli rapor kalır. `stale` kararı için beklenen gün ve canlı çalışma takvimi ayrıca netleşmelidir. [Makbuz ve kapanış sözleşmesi](EO_05A_REFRESH_CONTRACT.md#9-rapor-makbuzunu-geri-okuyup-doğrulama) · [Kapanış SQL’i](../supabase/migrations/20261111131821_eo05_refresh_fenced_dataset_commit.sql)

**V1 tekrar okuma kararı.** Kapanan gün ertesi sabah okunup doğrulama sonrası rapora açılır. Aynı gün, ilk başarılı okumadan **7 gün sonra** mevcut refresh kapsamıyla **bir kez** tam okunur. Başarısız tekrar okumada son doğrulanmış yayın korunur. Yeni yayın, doğrulamaları tamamlandığında görünür. Sağlayıcıya göre rapor tarihi ve EO-05-C’deki `unknown`, `provisional` ve `final` anlamları korunur. [Refresh sözleşmesi](EO_05A_REFRESH_CONTRACT.md#v1-geçmiş-günü-tekrar-okuma) · [Kesinleşme kaydı](EO_05C_MATURITY_FINALITY.md)

- [ ] **EO-06-D · V1 geçmiş gün düzeltmesi.** Özel kuyruk ile Google, Meta ve Klaviyo yayın kodu `main`de. Aynı günün tekrar planlanması, eksik pakette eski raporun korunması ve ikinci yayının doğrulanması izole provalarda sınandı. Yeni yayının Compare API'de görünmesi EO-06-E bütünleşik provasında, canlı çalışma ise mağaza kabulünde izlenir. [Google #400](https://github.com/fyilanli-oss/ads-table-embedded/pull/400) · [Kuyruk #401](https://github.com/fyilanli-oss/ads-table-embedded/pull/401) · [Meta #402](https://github.com/fyilanli-oss/ads-table-embedded/pull/402) · [Klaviyo #403](https://github.com/fyilanli-oss/ads-table-embedded/pull/403) · [Klaviyo boş yayın #404](https://github.com/fyilanli-oss/ads-table-embedded/pull/404)
  - Meta için günlük ilk yayın ve aynı günün ikinci yayını, en fazla 200 satırlık beş paketi tek işlemde doğrular. Tam yayın bir makbuzla kapanır. Eksik paket önceki yayını korur. Gerçek Meta ürün satışı kanıtı ve canlı etkinleştirme ayrı açık kalemlerdir.
  - Klaviyo aynı günün ikinci yayınında mevcut paketli yazıcıyı kullanır. Tek tek kısmi saklanan ham parçalar ancak bütün günün paketi doğrulanınca düzeltmeye kaynak olur. Eksik rapor paketi önceki yayını korur. Canlı etkinleştirme ayrı bir açık kalemdir.
  - Klaviyo ikinci okumada Campaign, Flow ve Ordered Product için eksiksiz boş yanıt doğrulanırsa gün sıfır satır ve tek makbuzla yayımlanır. Eksik kaynak, eksik rapor paketi veya boş olmayan kaynak için boş yayın denemesi önceki raporu korur.
  - **Google Ads paketli yayın hazırlığı.** Önceki doğrulanmış makbuz ve sürüme bağlı düzeltme, normal 200 satırlık paket sınırlarıyla tek işlemde çalışır. İlk yayın ve düzeltme aynı mevcut yetki ve kaynak doğrulamalarına tabidir. İzole provada 1.000 satır, eksik beşinci paketle eski yayının korunması ve doğrulanmış ikinci yayın sınanır. Kuyruk, canlı uygulama ve canlı kabul ayrı adımlardır.
  - **Özel kuyruk hazırlığı.** İlk doğrulanmış makbuzla kapanan gün için sağlayıcının saat diliminde yedi takvim günü sonrası kaydedilir. İlk okuma işi önceliklidir. Bir hesap aynı gün için en çok bir tarihsel iş emri alır ve takvim günü başına en çok bir eski rapor günü seçilir. İş emri özgün rapor günü ve ilk yayın sürümüne bağlıdır. Canlı cron ve sağlayıcı kabulü ayrı aşamalardadır.

[EO-06-D makine kaydı](../contracts/a6-eo-implementation-master-v1.json#eo06d_compare_data_states_2026_11_25). Bu kayıt mevcut davranışın ve açık kararların depo incelemesidir. Yeni API alanı veya canlı uygulama için teknik kapsam ayrı belirlenir.

### EO-06-E izole rapor ve API kabulü

**26 Kasım 2026.** `main` sürümü `f17e5c19cbbe05ff92eef205e6e8dde51f7f7121` üzerinde 33 mevcut test geçti. Takvim ve Compare API 12 test, satış rolü 21 test. Aynı Compare provası izole PostgreSQL 17.5 üzerinde refresh Dataset rolü mevcutken ve yokken geçti.

- **Mağaza ayrımı ve rapor çıktısı.** Aynı ürün, hesap, kampanya ve tarih filtreleri iki mağazada ayrı veri döndürdü. İstekten başka mağazanın kapsamı gönderilince API 400 döndürdü. Eksik tutar `null`, doğrulanmış sıfır `"0"` ve satırı olmayan gün boş kaldı. [Takvim testleri](../tests/eo-06b-compare-calendar.test.js) · [API testleri](../tests/eo-06c-compare-api.test.js) · [PostgreSQL provası](../tools/eo06b-report-sales-compare-probe.mjs)
- **Satış sayımı · 20. adım.** Farklı satış rolleri ek satış üretmedi. Farklı sayfalarda tekrarlanan aynı kaynak satışı bir kez alındı ve iki kaynak referansı korundu. Ürün adedi, Shopify sipariş adedi ve sağlayıcı satışı ayrı kaldı. [Satış rolü testleri](../tests/sales-role-prewrite.test.js)
- **İkinci yayının Compare API'ye yansıması · 26. adım.** [Klaviyo provası](../tools/eo05-klaviyo-daily-timing-probe.mjs) ilk yayında 1.000 ürün satış satırını okur ve beşinci paket eksikken yanıtın aynen korunduğunu doğrular. Tam düzeltmede beş satırın adedi ve tutarı değişir, kalan 995 satır aynı kalır. İlk yayından başlayan ayrı boş okuma senaryosunda doğrulanmış ikinci yayından sonra API boş liste döndürür. [Google provası](../tools/eo05-google-daily-packages-probe.mjs) 1.000 Dataset satırından 499 satış satırı okur. Eksik paket yanıtı korur, kapanan ikinci yayında 499 satış tutarı `12.5` yerine `17.5` olur. Bu iki prova sentetik Shopify oturumu ve gerçek Compare sorgusu kullanır. Meta'nın mevcut performans provası ürün satış yanıtına kanıt sağlamaz.

**Gerçek mağaza kabulü dışında açık işler**

| İş | Kalan kontrol |
|---|---|
| **İlk sırada · EO-06-B/C · V1 rapor kapsamı** | [V1 okuma sözleşmesi](EO_06_V1_REPORT_READ_CONTRACT.md) kaynak eşlemesini ve kabul örneklerini kaydeder. Sırada ortak okumanın mevcut Compare API'ye bağlanması ve örneklerle doğrulanması var. Meta satış kanıtı, eksiksiz yerleşim kanıtı ve V37 Indirect etiketinin rol karşılığı açık. Görsel uygulama EO-07'de izlenir. |
| **EO-06-D · Güncellik** | Compare yanıtında ayrı güncellik alanı henüz yok. V1'de “son doğrulanan gün” bilgisinin API'de gerekip gerekmediğini belirle. Gösterilecekse geçerli rapor makbuzu ve tamamlanan iş emrine bağla. Gecikme eşiği için beklenen gün ve çalışma takvimi gerekir. |

KPI, metrik formülleri ve maliyet dağıtımı V1 kapsam kararına göre ertelendi. Kesin Overlap 24. adımda ayrı açık kalır. [Revize plan](plans/EO_05_06_REVISED_PLAN_2026_10_27.md#eo-05-26-adımlık-çalışma-ve-açık-kabul-maddeleri) · [Makine kaydı](../contracts/a6-eo-implementation-master-v1.json#eo06e_isolated_compare_and_sales_role_acceptance_2026_11_26)

### EO-06-B/C V1 rapor okuma kapsamı

**26 Kasım 2026.** `AdsTable_Campaign_V37.html` ve ürün sahibinin sonraki kararları, `main` sürümü `0598808c89ceff7fd538371301afd95c0dc03a43` üzerindeki Compare API ve SQL ile karşılaştırıldı. V1 yüzeyleri bu incelemede Dashboard ve EcoSystem olarak ele alındı. Compare, EcoSystem içinde bir tarih karşılaştırmasıdır. V37'de Dashboard üzerinde de görünen Compare kontrolü ürün sahibinin sonraki kararıyla kapsam dışında kalır. [API işleyicisi](../app/lib/reporting/compare-request.server.js) · [Compare sorgusu](../supabase/migrations/20261125093522_eo06b_report_sales_compare.sql)

| V1 ihtiyacı | Bugünkü API | Kalan iş |
|---|---|---|
| EcoSystem satış tutarı, ürün adedi ve satış rolü | Tarih, platform, hesap, kampanya ve kanal kimliği; doğrulanmış reklamı yapılan ve satılan Shopify Product ID'leri; `salesValue`, `salesQuantity`, para birimi, rol ve kaynak durumu döner. | `Purchase` satılan ürün adedi olarak kullanılır. Alanlar eksikse kayıtlı sıfır ile aynı gösterilmez. Sağlayıcı toplamı tekil Shopify siparişi olarak etiketlenmez. |
| EcoSystem tablo ve Dashboard grafik verisi | Her iki dönem için günlük satış satırları döner. API'nin `daily`, `summary` ve `table` seçenekleri tarih sınırını değiştirir, aynı satır biçimini kullanır. | Product, Channel, Campaign ve Platform grupları için ortak okuma çıktısını belirle. Seçili aralık, gün, hafta, ay ve çeyrek toplamları, trend, pay ve dağılım aynı satış satırları üzerinden hesaplanır. Para değerleri yalnız aynı ya da doğrulanmış biçimde aynı para birimine çevrilmiş girdilerle toplanır. |
| Ürün ve hiyerarşi etiketleri ile seçimler | Shopify Product ID ve kampanya adı mevcut. Ürün adı, SKU, kanal adı ve kampanya formatı yanıt alanı olarak gelmiyor. `campaignType` kök varlık tipini taşır. API bir ürün ve bir platform filtresi alır. | V37'deki ürün ve platform çoklu seçimi ile ürün ve kanal adlarının mevcut güvenilir veri kaynağını sözleşmede belirle. Varyant kırılımı açmadan SKU'nun güvenilir ürün karşılığı bulunmuyorsa boş kalacağını belirt. |
| EcoSystem ürün Sankey'i | Aynı satış satırında doğrulanmış iki Product ID varsa kanıtlı reklamı yapılan ürün → satılan ürün çifti okunabilir. | Contribution From/To aynı bağlantının iki bakışıdır. A → B ve B → A ancak iki yön de gözlenmişse Mutual olur. Ürün çifti eksikse ürün bağı kurulmaz. |
| EcoSystem kanal ve kampanya Sankey'i | Satış satırı yalnız o satışın kampanyasını ve kanalını taşır. Satılan ürünün reklam yerleşimleri ve yerleşim kapsamının eksiksizliği bu yanıtta yok. | Same Channel, Other Channels in Campaign, Other Channels in Other Campaigns ve Non Advertised Products için güvenilir yerleşim kaynağı ve kapsam kontrolü gerekir. Eksik yerleşim bilgisi Non Advertised Products sayılmaz. |

Takvim okumasında önceki dönem, önceki yıl ve özel tarih aralığı var. Önceki EO-07 kararında özel aralıkların örtüşmemesi istenir. Mevcut API, 1–7 Ekim ile 4–10 Ekim gibi örtüşen iki eşit aralığı kabul ediyor. V1 sözleşmesinde önceki kuralı açıkça koru ve sonraki uygulamada bu örneği sınama girdisi olarak kullan. KPI ile harcama dağıtımı ertelenmiş kapsamda, kesin sipariş Overlap'i 24. adımda ve son doğrulanan gün bilgisi EO-06-D'de izlenir. [Takvim uygulaması](../app/lib/reporting/compare-calendar.server.js) · [Önceki tarih kararı](A6_EO_07_THREE_SURFACE_UI_PRODUCT_FREEZE.md#44-karşılaştırma) · [V1 okuma makine kaydı](../contracts/a6-eo-implementation-master-v1.json#eo06bc_v1_report_coverage_review_2026_11_26)

## EO-07 — Shopify uygulama girişi, Settings ve görsel kabul

**26 adımlık çalışmadan kabul referansları.** EO-07-A’da 07 ve 15’in ayar/teslim kapsamı gözden geçirilir. [Açık kabul tablosu](plans/EO_05_06_REVISED_PLAN_2026_10_27.md#eo-05-26-adımlık-çalışma-ve-açık-kabul-maddeleri)

- **EO-07-A — Settings yüzeyi:** Eski çalışan Settings kullanıcı akışı referans alınarak Reporting Currency, sağlayıcı bağlantıları/hesap seçimleri, salt okunur kurulu Shopify mağazası bağlamı, Klaviyo Email Monthly Plan Cost, Shopify aboneliği ve iki aşamalı Delete my data Shopify'a özgü Settings içinde kurulacak; mağaza seçicisi ve grafik olmayacak, eski UI kodu aynen taşınmayacak.
- **EO-07-A — AdsTable sekmeleri:** EO-07-A’daki önek sorunu çözüldükten sonra **Uygulamalar → AdsTable** açılışında sağ üstte **Home Page | Reports | Settings** olacak. Home Page boş kalacak. Reports mevcut Product ve Channel rapor bağlantılarını gösterecek. Settings mevcut ekranı ve ayar akışlarını koruyacak. [Execution Plan](EXECUTION_PLAN.md#eo-07-a--adstable-sekmeleri-2-aralık-2026)
- **EO-07-F — Gerçek sağlayıcı, masaüstü, mobil ve erişilebilirlik kabulü:** EO-06-E’nin gerçek sağlayıcı kanıtları ile ürün eşlemeleri, adet, tutar ve Cross-sell doğrulanır. AdsTable sekmeleri, rapor bağlantıları ve ayar akışları gerçek masaüstü ve mobil Shopify Admin’de ürün sahibi kabulünden geçirilir.

- [ ] **EO-07-A · Shopify ürün erişimi rapor hazırlığının ön koşulu.** 13 Aralık 2026 ürün kararı. Yeni kurulum sırası **Connect products → sağlayıcı bağlantıları**. Mağaza sahibi veya yetkili kullanıcı, mevcut `read_products` iznini AdsTable’a mağaza başına bir kez verir. Meta, Google Ads ve Klaviyo için ortak olan bu izinle Shopify ürün kimliği, varyantın bağlı olduğu ana ürün ve SKU okunur. Ürün erişimi doğrulanana kadar raporlar hazır sayılmaz. Ürün izni eksikse veya sonradan kaldırılırsa geçerli sağlayıcı bağlantıları **Connected** kalır. Rapor hazırlığı **Connect products to enable reports** durumunu gösterir. Kabulde tek sağlayıcılı ve üç sağlayıcılı yeni kurulum ile mevcut bağlantı varken ürün izninin kaldırılması kontrol edilir. Bu kayıt ürün kararını izler. Settings, OAuth sırası ve refresh davranışının uygulanması ayrı geliştirme kapsamıdır. [Shopify ürün erişimi](https://shopify.dev/docs/api/admin-graphql/latest/objects/ProductVariant)
- [ ] **EO-07-A · Geride kalan işler ve paket güncellemeleri.** Rapor turunu etkileyen kararları, sonraki paketlere ait açık işleri ve geride kalan plan kayıtlarını takip et. [İş envanteri](#eo-07-a--geride-kalan-işler-ve-paket-güncellemeleri)
- [ ] **EO-07-A · Zey&Rose Google GAQL doğrulaması.** Eşinin Google Ads reklam hesabında mevcut GAQL sorgularını doğrula. [Kabul adımı](#eo-07-a--zeyrose-google-gaql-doğrulaması)
- [ ] **EO-07-A · Bağımsız refresh ve Shopify gönderim hattı.** Üç sağlayıcı bağımsız toplar, Shopify varyant eşlemesi mağaza kapsamında paylaşılır, Dataset yazımı kontrollü sıraya alınır ve Shopify gönderimi ayrı iş olarak yürütülür. Yerel kilit ve süre provaları tamamlandı. Uygulama kapsamı, uçtan uca refresh ve Supabase yük kabulü açık. [Plan ve prova](EXECUTION_PLAN.md#bağımsız-refresh-ve-shopify-gönderim-hattı)
- [ ] **EO-07-A · Yedinci gün farkının Shopify raporlarına otomatik gönderimi.** Sağlayıcı tekrar okuması ve doğrulanmış ikinci Dataset yayını korunur. Açık kabul koşulu, ilk yayının aynı mağaza, rapor ve özgün gün için Shopify raporunda göründüğünün ikinci düzey korunan müşteri verisi izni istemeden güvenilir biçimde doğrulanmasıdır. Kanıt yoksa fark bekler. Development’taki ₺100 → ₺80 prova sonucu kayıtlıdır. [Rapor sözleşmesi](EO_06_V1_REPORT_READ_CONTRACT.md#v1-kararı--shopify-yedinci-gün-düzeltmesi) · [Makine kaydı](../contracts/a6-eo-implementation-master-v1.json#eo06e_shopify_day_seven_visibility_gate_2026_12_01)
- [ ] **EO-07-A · Shopify App Events geçmiş düzeltme takibi.** Haftalık olarak Shopify yanıtı ile resmî belge ve değişiklik kayıtlarında izin genişletmeden olayın Analizler’de göründüğünü doğrulayan makbuzu veya geçmiş olay için güncelleme/silme/yeniden eşitleme desteğini kontrol et. Son kontrol 1 Aralık 2026. Desteklenen yöntem doğrulanırsa geliştirme öncesi izinlerin kimden isteneceğini bildir ve yedinci gün kabul provasını yeniden değerlendir. [Forum başlığı](https://community.shopify.dev/t/roadmap-question-edit-delete-or-purge-capabilities-for-app-events-in-shopify-analytics/40236) · [App Events API](https://shopify.dev/docs/api/app-events/latest) · [Shopify geliştirici değişiklik kayıtları](https://shopify.dev/changelog) · [Makine kaydı](../contracts/a6-eo-implementation-master-v1.json#eo06e_shopify_day_seven_visibility_gate_2026_12_01)

**İki temel raporun Development hazırlığı ve provası**

- [ ] **Intent ve Contribution · 14 Aralık incelemesindeki açıklar.** Önce Intent’te eksik ürün satırları ve Channel altındaki ürün sayaçları, sonra Contribution’da kaybolan Channel katkısı, katalogsuz Product satırları, ürün adı/SKU, Meta adet ayrımı ve USD raporlaması ele alınır. Ardından mevcut Shopify Development kabulü yürütülür. [Tek kabul listesi](EO_06_V1_REPORT_READ_CONTRACT.md#14-aralık-2026--intent-ve-contribution-açıkları)
- [x] **Development prova sonuçları.** Karma Channel Conversions toplamı, iki dönemli Sales düşüş sırası ve Product/Channel Intent alanları sentetik verilerle görüntülendi. [Kabul sonuçları](EO_06_V1_REPORT_READ_CONTRACT.md#10-ve-11-aralık-2026-shopify-development-prova-sonuçları)
- [ ] **Eksik toplama ölçüleri.** Shopify’da boş alanların `0` görünmesi ve karma toplamların yorumlanması açık. [#465](https://github.com/fyilanli-oss/ads-table-embedded/pull/465)
- [ ] **Shopify rapor soruları.** Olay etiketi öneki, döviz seçicisinin özel metriklerdeki davranışı ve ara toplamlarda yüzde gösterimi Shopify ile netleştirilir.
- [ ] **Comparison · Product ve Channel.** Kullanıcı dönem farkını taşıyan Product veya Channel’ı görür ve Channel’ı açınca ürünlere iner. Tüm raporların analizi tamamlanınca birlikte Shopify Development’ta sınanır. [Kabul senaryosu](EXECUTION_PLAN.md#comparison-kabulü--product-ve-channel)
- [ ] **Sentetik veri yenileme.** Fırat’ın yeni seti geldiğinde Development’taki mevcut AdsTable sentetik verisi temizlenir. Temizlik doğrulandıktan sonra yeni set iki temel rapora yüklenir. Raporlar linkten açılır. Satırlar, dip toplamları, Sales sırası ve `Unknown` + yalnız `Sales` satırı kontrol edilir. [Development kabulü](EO_06_V1_REPORT_READ_CONTRACT.md#development-kabulü)

**Çıktı** AdsTable uygulama girişi, mevcut Settings ve Shopify Analizler’deki raporlara erişim. Funnel App Home, ayrı Ad Analysis ekranı ve Attribution Differences aktif kapsamdan çıkarıldı. Önceki üç yüzeyli tasarım tarihsel referans olarak korunur. [Güncel kapsam kararı](EXECUTION_PLAN.md#eo-07-a--adstable-sekmeleri-2-aralık-2026)

Tarihsel tasarım kayıtları `docs/A6_EO_07_THREE_SURFACE_UI_PRODUCT_FREEZE.md` ve `contracts/shopify/a6-eo-07-three-surface-ui-product-freeze-v1.json` dosyalarındadır.

## EO-08 — Taşıma provası, eşlik, kontrollü pilot ve geri alma

**26 adımlık çalışmadan kabul referansları.** EO-08-B’de 03–06, 13, 23–24 ve 26’nın kaynak eşliği, EO-08-C’de 15’in geri yükleme kanıtı, EO-08-D’de 15 ve 26’nın gerçek teslim/pilot kanıtı gözden geçirilir. 24’teki kesin Overlap araştırmasının hedef paketi açık kalır. [Açık kabul tablosu](plans/EO_05_06_REVISED_PLAN_2026_10_27.md#eo-05-26-adımlık-çalışma-ve-açık-kabul-maddeleri)

- **EO-08-A — Shopify review öncesi son paket:** EO-07-F’nin gerçek kabulünden sonra taşıma provası ve review kanıtları bu pakette tamamlanır. Yalnız izin listesindeki veri ve kapalı token'lar geçici/Preview sınırında gerçek Production'a dokunmadan taşıma provasından geçirilecek.
- **EO-08-B — Sağlayıcı, Dataset, API ve arayüz eşliği:** Sağlayıcı ham gerçeği, Dataset V2, API ve UI sonuçları sahte sıfır üretmeden uçtan uca karşılaştırılacak.
- **EO-08-C — Kasıtlı hata ve geri alma provası:** Kimlik doğrulama, sağlayıcı, veritabanı, iş ve UI arızalarında güvenli durma ve geri alma davranışı kanıtlanacak.
- **EO-08-D — Review kanıtı ve hazır olma kararı:** Shopify yaşam döngüsü ve ürün kanıtları toplanacak; review'a hazır olma kararı ayrıca açık insan onayıyla verilecek.

Çıktı: Shopify review'a sunulabilir olduğumuzu kanıtlayan paket.
Referans: A6-RM-10, R8/R9, E13.

## EO-09 — Otorite geçişi, kararlılık ve eski tüketici kalmadığının kanıtı

- **EO-09-A — Canlı otorite geçiş planı ve sabitleme:** Alan adı, Shopify uygulama yapılandırması, veri ilerleme sınırı, sabitleme ve geri alma penceresi birebir otorite geçişi planında dondurulacak.
- **EO-09-B — Kontrollü pilot otorite geçişi:** Production otoritesi ayrı GO sonrasında küçük ve kontrollü pilot geçişle yeni yapıya alınacak.
- **EO-09-C — Kararlılık ve eski tüketici kalmadığı gözlemi:** Yeni otoritenin stabil olduğu ve eski çalışma zamanını kullanan hiçbir tüketici kalmadığı gözlemle kanıtlanacak.

Çıktı: ayrı GO ile kontrollü canlı otorite geçişi.
Referans: A6-RM-10/11, R9, E13.

## EO-10 — Eski yapının arşivi, saklama süresi ve kontrollü devreden çıkarma

- **EO-10-A — Arşiv ve saklama envanteri:** Kod, veri ve kanıtlar için geri alınabilir arşiv ile hukuki/gizlilik saklama envanteri hazırlanacak.
- **EO-10-B — Eski yol, deployment ve ortamın devreden çıkarılması:** Yalnız eski tüketici kalmadığına ilişkin kanıt bulunan eski yollar, dağıtımlar ve ortamlar kontrollü biçimde devreden çıkarılacak.
- **EO-10-C — Eski veritabanının devreden çıkarılması:** Eski tablo, fonksiyon ve kimlik bilgileri geri yükleme noktası ve birebir envanter sonrasında ayrı yıkıcı işlem onayıyla emekli edilecek.
- **EO-10-D — Nihai geri yükleme ve kapanış kanıtı:** Geri yükleme sınırı kanıtlanacak ve bütün taşınmış yükümlülükler açık kapanış kanıtı ile nihai olarak kapatılacak.

Çıktı: geri alınabilir arşiv ve kanıtlı eski yapı devreden çıkarması.
Referans: A6-RM-11, E14, R10.

## Referans yükümlülüklerinin kullanımı

Eski paketler için üç durum vardır:

- **Referans alındı (Referenced):** EO tasarımının girdisidir; henüz kapanmamıştır.
- **EO kanıtıyla karşılandı (Satisfied by EO evidence):** Birebir EO kabulü eski yükümlülüğü karşılamıştır.
- **Uygulama yolu değişti, geçmişi korundu (Superseded for implementation, retained historically):** Eski uygulama yolu kullanılmaz; karar/kanıt geçmişi korunur.

“EO başladı, eski paketler otomatik kapandı” ifadesi yasaktır.

## Yeni bulgu yönlendirme kuralı

| Yeni bulgu doğası | Gideceği EO ana paket |
|---|---|
| Repository, bağımlılık, derleme, Shopify teknoloji yığını | EO-01 |
| Çalışma alanı, kurulum, abonelik, gizlilik, silme | EO-02 |
| OAuth, token, hesap sahipliği | EO-03 |
| Sağlayıcı isteği/standartlaştırma/hiyerarşi | EO-04 |
| Zamanlayıcı, Dataset, kur dönüşümü, kesinleşme | EO-05 |
| Formül, sorgu, API anlamları | EO-06 |
| Kullanıcı deneyimi, bileşen, mobil, üç yüzey davranışı | EO-07 |
| Migration, eşlik, kontrollü pilot, geri alma | EO-08 |
| Otorite geçişi ve eski tüketici kalmadığının kanıtı | EO-09 |
| Arşiv/devreden çıkarma | EO-10 |

Bulgu ilgili ana paketin sırası gelene kadar bekleyen iş satırı olarak kalır; yeni paralel paket ailesi oluşturmaz.

## Review sınırı

EO-01–EO-08 review için kritik hattır. EO-08-D sonunda ayrıca açık insan review'a hazır olma kararı gerekir.

EO-09 ve EO-10 review sonrasında yürütülür. Bununla birlikte review sonrasında yapılmaları, erken eski yapı silme yetkisi vermez; eski tüketici kalmadığının kanıtı ve yıkıcı işlem onayı korunur.

## Kaynak kaydındaki aktif iş — tarihsel

Tek aktif ana paket **EO-03**'tür.

- **EO-03-A — Accepted:** OAuth işlem sınırı repository ve canlı veritabanı kanıtlarıyla kabul edildi.
- **EO-03-B — Accepted:** Yalnız şifreli token kasası, Production Sensitive anahtar halkası, canlı Supabase fonksiyon sınırı, Production başlangıç koruması ve sentetik saklama/okuma/silme kabulü PASS; gerçek sağlayıcı tokenı veya OAuth kullanılmadı.
- **EO-03-C — Accepted:** Sağlayıcı doğrulamalı bağlı hesaplar ve tek Meta/Google Reporting Account, değiştirilemez kurulu Shopify mağazası altında kanonik ve yalnız fonksiyon çalıştırma otoritesi olarak kuruldu. İki canlı migration, geri alınan sentetik çalışma zamanı kabulü, sıfır kalıcı sentetik satır, sıfır Security Advisor bulgusu ve sıfır EO-03-C kaynaklı eksik-FK-index bulgusu PASS oldu. Sağlayıcı OAuth/API çağrısı yapılmadı. Teknik kanıt `docs/evidence/EO_03C_LIVE_ACCEPTANCE_2026-10-09.json` içindedir; ürün sahibi 9 Ekim 2026'da açık kapanış kabulünü verdi.
- **EO-03-D — Ready:** EO-03-C kabul edildi; yeniden bağlanma, bağlantı kesme ve yenileme yaşam döngüsü uygulama ve kabul kapısına sıradaki tek aktif alt paket olarak hazırdır.
- EO-04 ve sonraki ana paketler paralel başlatılmaz.

## 9 Ekim 2026 — Kurulu Shopify mağazası otoritesi

EO-02-B/EO-02-C düzeltmesiyle çalışma alanı, abonelik, organik ticaret verisi ve Dataset V2 kapsamı uygulamanın kurulu olduğu doğrulanmış Shopify mağazasına kilitlendi. Reporting Account seçimi buna tabidir; kurulu mağazayı değiştiremez. Belirsiz veya başka mağazaya ait sağlayıcı varlıkları Dataset V2 yazamaz ve SnapshotJob alamaz. İkinci Shopify mağazası ayrı kurulum, çalışma alanı ve abonelik gerektirir. Bağlayıcı sözleşme: `contracts/eo-02bc-installed-shop-authority-correction-v1.json`.

#### EO-07-A · Geride kalan işler ve paket güncellemeleri

Bu envanter gerçek sağlayıcı ve mağaza verisi bekleyen kabulleri içermez. Rapora ilişkin kararlar ve açık geliştirmeler kendi paketlerinde takip edilir. EO-07-A, paketler arası kontrolü ve plan kayıtlarının güncellenmesini izler.

##### Rapor turunu etkileyen işler

| Paket | Geride kalan iş |
| --- | --- |
| EO-06-D · Rapor güncelliği | Raporda son doğrulanan günü gösterecek miyiz? Karar açık. Gösterirsek tamamlanan iş emri ve Dataset makbuzuna bağlanacak. Bunu yarın raporları görürken kararlaştırabiliriz. |
| EO-06-B/C · Comparison | Eski özel tarih aralığı kuralı örtüşmeyi yasaklıyor, mevcut Compare API örtüşen aralıkları kabul ediyor. Shopify Comparison için bu kuralı netleştirmek gerekiyor. |
| EO-07-A · Contribution | Katalogsuz Unknown + yalnız Sales kuralı Dataset tarafında kayıtlı. Yayımlanmış Shopify olay tanımının adet, katkı tutarı ve rol alanları boşken bu satırı kabul ettiği Development’ta doğrulanacak. Yarın tüm raporları açarken bunu da görelim. |

Bu üç iş mevcut rapor turuna sığıyor. Rapor görünümü, yedinci gün düzeltmesi, Comparison ve Development kabulü, sekmeler ve Settings zaten EO-07-A listesinde. [Shopify rapor sözleşmesi](EO_06_V1_REPORT_READ_CONTRACT.md)

##### Teknik işler ve sonraki paketler

| Yer | Açık kalan |
| --- | --- |
| EO-05 → EO-07-A · Refresh | Bağımsız toplama, sıralı Dataset yazımı ve ayrı Shopify gönderimi #483’te kayıtlı. Canlı çalışma takvimi, kaçırılan günün ele alınması ve kuyruk alarmının kurulum işi de eski EO-05 kaydında açık. Eski planda çoklu hat ve kapasite EO-08 sonrasına bırakılmış. Yeni sağlayıcı hatlarıyla çok mağazalı kapasite takviminin sınırını netleştirmek gerekiyor. |
| 26 adım · 15, 24 ve 25 | 15: Güvenli müşteri verisi teslimi EO-07-A’da, yedekten dönüşte silmelerin korunması EO-08-C’de. 24: Kesin sipariş Overlap ertelenmiş, hedef paketi açık. 25: Eski satır Klaviyo Spend’i ertelenmiş gösteriyor. Conversions formülü ve sentetik kabul #457’de tamamlandı. Burada açık olan eski plan kaydının güncellenmesi. |
| EO-08 ve review | Sınırlı taşıma provası, teknik eşlik, kasıtlı hata ve geri alma, yedekten dönüş ve review hazırlığı planlı. Review güvence programı EO-08 sonrasına bağlı. |
| EO-09 ve EO-10 | Canlı otorite geçişi, kararlılık, arşiv ve eski sistemin devreden çıkarılması sonraki fazlarda planlı. |
| Bağımsız işler | Yerel güvenli temizlik, dış kullanıcı veya mağaza taşıma öncesi izole Shopify ortamı kontrolü ve ertelenmiş React Router/Vercel uyumluluk borcu kayıtlı. |

EO-01–EO-04’te yeniden açılması gereken bir geliştirme işi bulmadım. Bağlayıcı listede numaralandırma EO-01’den başlıyor. Bir de plan kaydı geriden geliyor. Ana sözleşmenin durum alanları hâlâ EO-05’i aktif, EO-06 ve EO-07’yi başlamamış gösteriyor. Bu alanlar, birleştirilmiş teslimler ve güncel kabul kayıtlarıyla eşitlenmeli.

#### EO-07-A · Zey&Rose Google GAQL doğrulaması

- [ ] Zey&Rose için eşinin Google Ads reklam hesabında, daha önce açık bırakılan GAQL sorgularını hesap sahibiyle doğrulayıp çalıştır. Hangi sorgunun hangi seviyede veri döndürdüğünü ve hangi alanların boş kaldığını kaydet. Sorgu hatası ile başarılı fakat boş yanıtı ayrı kaydet. Sonuçları rapor geliştirmesi için not et, gerçek sağlayıcı kabulünü EO-07-F’de izle.
