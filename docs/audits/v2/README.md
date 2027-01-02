# AdsTable — Teknik Denetim V2

[Faz 1.5 · Y01 · Geçici teknik hatalar · V1](#y01) · [Y01.1 · Tespit · V2](#y01-1-v2) · [Geçici teknik kesintiler · Ortak 72 saat kuralı](#y01-1-v3) · [Alarm görevleri](D02-REFRESH.md#y01-1-alarm) · [Yedi bulgunun faz dağılımı](#y01-1-devir) · [Ortak ilerleme tasarımı](#y01-1-ortak-ilerleme) · [Notifications](#faz-1-5-notifications) · [Dört adım](#y01-1-dort-adim) · [Üçüncü adımın denetim sonucu](#y01-1-adim3-denetim) · [Ortak duruş doğrulaması](#y01-ortak-durus) · [Dördüncü adımın denetim sonucu](#y01-1-adim4-denetim)

[30 Aralık · 13 eski PR’ın devir kaydı ve açık teknik işler](PR-DEVIR.md)

[G01–G10 V1](D01-G-V1.md) · [Aşama dağılımı](D01-G-DEVIR.md) · [EO-07-F](EO-07-F-G.md) · 112 kimlik, 91 yerel kontrol, 21 tamamen devredilen. Sonuçlar açık.

28 Aralık 2026 · [A01.7 ilk kurulum uyarısı ve G08–G09 güncel kararı](D01-G08-G09-V2.md). Henüz sınanmadı.

[G03 · Sağlayıcı tarafında erişimin kaldırılması](D01-G03-V1.md) · [EO-07-F · Meta kimlik eşleşmesi](EO-07-F-G03-META.md) · Açık, çalıştırılmadı.

**Güncel B1, B2, B3 ve F senaryoları** · [G04–G05 kararı](D01-G04-G05.md) · 28 Aralık 2026. Aşağıdaki eski sürüm sonuçları tarihsel kayıttır.

22 Aralık 2026 · Denetim öncesi sürüm kaydı · D01–D08 henüz başlamadı.

[Ortak çalışma talimatı](ORTAK-TALIMAT.md) sekiz denetçinin tamamı için geçerlidir. [Sürüm kaydı](SURUM.json) bağımsız incelemelerde aynı kaynakların kullanılmasını sağlar. Bu hazırlık hiçbir bulguyu kapatmaz.

## Tüm denetçilerin kullanacağı sürüm

1. Ürün için esas alınacak GitHub `main` sürümü `39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6`. Yerel `main` geride olduğu için kullanılmaz.
2. Ayrı incelenecek geliştirme sürümü `codex/eo07a-product-funnel` dalının `8c20cbab7b20f9c4295b2bce9202b38de6983b15` kaydı ve üzerine aşağıdaki altı dosyanın sabitlenmiş içerikleridir. GitHub’daki 538 dalın geçmişinde bulunmayan 22 yerel commit bu dalın geçmişinde yer alıyor. Bu sürümün tamamı yalnızca yerelde mevcut.
3. Her denetçi kendi alanında ilgili açık taslakları da aşağıdaki sabit SHA’lardan karşılaştırır. Bulguda davranışın hangi sürümde görüldüğünü belirtir. Dallar birleştirilmedi. Bir değişikliğin başka dalda bulunması ile ana uygulamada çalışması ayrı değerlendirilir.

Denetçi başlamadan önce commit ve ağaç kimliklerini, yerel eklerin SHA-256 değerlerini doğrular. Yerel kopyaya erişemiyorsa bildirir. Hareketli dal ucunu veya eksik bir kopyayı onun yerine kullanmaz. Ortak sürüm değişirse etkilenen denetimlerin yeniden değerlendirilmesi için önce kapsam kararı alınır.

## Yerel geliştirme kopyası

Kaynak arşivi ve altı dosyanın birebir kopyası çalışma klasörlerinin dışında, yerel `V2-inventory/frozen-8c20cbab7b20f9c4295b2bce9202b38de6983b15/` dizininde tutulur. `source.zip` açıldıktan sonra `overlay/` içeriği aynı göreli yollarla uygulanır. Özgün çalışma klasörü değiştirilmez. GitHub kaydı bu dosyaların kimliğini doğrular, dosya içeriklerini taşımaz.

- Değişmiş · `app/lib/reporting/google-product-conversions.server.js`
- Değişmiş · `contracts/a6-tech-01-f01-migration-lineage-v1.json`
- Değişmiş · `contracts/oauth/oauth-flow-constitution-v1.json`
- Değişmiş · `contracts/raw-source/raw-source-constitution-v1.json`
- Yeni · `supabase/migrations/20261222200000_eo07a_google_conversion_advertised_id.sql`
- Yeni · `tests/google-conversion-cross-sale.test.js`

## Açık 15 taslak

| PR | Başlık | Sabit commit |
|---|---|---|
| [#526](https://github.com/fyilanli-oss/ads-table-embedded/pull/526) | EO-07-A · Google ve Klaviyo Conversions · F01 PostgreSQL provası ve Channel toplamları | `02ccdc475a56` |
| [#525](https://github.com/fyilanli-oss/ads-table-embedded/pull/525) | EO-07-A · Conversions geliştirme ve kabul takibi · 5 faz | `622a4ded936d` |
| [#524](https://github.com/fyilanli-oss/ads-table-embedded/pull/524) | EO-07-A · Bağımsız çift denetimi çalışma kurallarına ekle | `91e27722bc06` |
| [#523](https://github.com/fyilanli-oss/ads-table-embedded/pull/523) | EO-07-A · Google ürün dili eşlemesi ve Search Contribution | `3e2db114c454` |
| [#520](https://github.com/fyilanli-oss/ads-table-embedded/pull/520) | EO-07-A · Development Conversions başlatma komutunu bağla | `67bc56d12576` |
| [#512](https://github.com/fyilanli-oss/ads-table-embedded/pull/512) | EO-05 · 26 adımlık kabul tablosunu güncelle | `4897e1ad1993` |
| [#498](https://github.com/fyilanli-oss/ads-table-embedded/pull/498) | EO-07-A · Shopify Development Conversions Purchase provası | `42284c01e4d3` |
| [#497](https://github.com/fyilanli-oss/ads-table-embedded/pull/497) | EO-07-A · AdsTable Development Conversions Purchase sürüm taslağı | `92e8f42f2aef` |
| [#493](https://github.com/fyilanli-oss/ads-table-embedded/pull/493) | EO-07-A · Shopify rapor kabulü ve ürün erişimi ön koşulu | `a413612590d2` |
| [#491](https://github.com/fyilanli-oss/ads-table-embedded/pull/491) | EO-07-A · Product Intent raporu ve Page Add bağlantısı | `306c48c575d9` |
| [#454](https://github.com/fyilanli-oss/ads-table-embedded/pull/454) | EO-06-A Meta kampanya hedefini Channel Dataset’e taşı | `1c6dc36013c1` |
| [#378](https://github.com/fyilanli-oss/ads-table-embedded/pull/378) | Use set-based writes for staged Klaviyo report packages | `e591f130a19d` |
| [#368](https://github.com/fyilanli-oss/ads-table-embedded/pull/368) | Verify Klaviyo daily source evidence once per locked write | `a7d6f14b5291` |
| [#279](https://github.com/fyilanli-oss/ads-table-embedded/pull/279) | docs: OAuth ve Settings için ürün sahibinin sadeleştirme notları | `5709630c07ad` |
| [#264](https://github.com/fyilanli-oss/ads-table-embedded/pull/264) | EO-05: onaylı temizlik — OAuth katalog seçim adımı kaldırıldı | `a103b25ec885` |

## Taramanın kapsamı

- 95 çalışma klasörü tarandı. 89'u temizdi. Dört eski taslakta izlenen dosyalar silinmiş görünüyor. Bir klasörde yalnızca takip dışı sohbet ekleri vardı. Altıncı klasör yukarıdaki geliştirme kopyasıdır. Eski klasörlerde değişiklik yapılmadı. Kişisel eklerin adları ve içerikleri kayda alınmadı.
- Stash sayısı sıfırdı. Yerel #493 dalı uzak sürümden iki commit gerideydi. İncelemede uzak sürüm esas alınır.
- Sürüm kaydında `mainInventory` ve `candidateInventory` migration dosyalarını, GitHub iş akışlarını ve temel proje yapılandırmalarını Git nesne kimlikleriyle gösterir. Canlı veritabanında uygulanmış migration durumunu göstermez.
- `items` her dalın ortak atasıyla farkını kaydeder. `inMain` ve `inCandidate` aynı yoldaki birebir eşleşmeleri sayar. `other` iki sürümde de birebir karşılığı olmayan yolları listeler. Dosya farkı tek başına işlev eksikliği kanıtlamaz.
- Envanter bu taslak açılmadan önce alındı. Eski denetim raporları bağımsız inceleme tamamlanana kadar denetçilere verilmez. Güncel satış senaryosu bu çalışmada denetlenmez.

## 24 Aralık 2026 · D01 A grubu ve D02 devri

[Shopify A grubunun ara durumu](D01-A-DURUM.md) · [D02 süre ve güvenli durdurma incelemesi](D02-REFRESH.md)

## D01 · B3 Klaviyo

[FX ve Shopify raporlama dövizi sonrası açık tekrarlar · B04.17, B04.22, B04.23](D01-B3-FX.md)

## 25 Aralık 2026 · D01 → D02

[Google C07.42 koşullu yerel sonuç](D01-C-V2.md#c0742) · [Dört sağlayıcı için otomatik kota yönetimi ve tekrar koşulları](D02-REFRESH.md#kota). Devir açık. D02 başlamadı.

<a id="c0742-koruma"></a>

## Birleştirme önkoşulu · OAuth ve ham kayıt revizyonları

**Açık · 25 Aralık 2026 · [D01 C07.42](D01-C-V2.md#c0742).** C07.42 kodunu içeren ilk birleştirmeden önce çözülmeli. Bu kayıt #529’da izlenir. D02 kota çalışmasına devredilmedi. C07.43 ve C07.44 incelemeleri sürebilir.

| Koruma kaydı | main · 39fc8e39 | Yerel entegrasyon · da5a351a | C07.42 ile yerel çalışma |
|---|---:|---:|---:|
| OAuth | 129 | 130 | 131 |
| Ham kayıt | 91 | 92 | 93 |

Sayılar revizyon adedidir. İki geçiş ayrı ayrı doğrulandı. Entegrasyon tabanına göre 71 test geçti. Ancak doğrudan main ile karşılaştırıldığında iki koruma testi de tek yeni revizyon beklediği için başarısız oldu. Ayrı geçişler birleşik teslimi doğrulamıyor.

**Kapanış için gerekli kanıt**

- [ ] Her iki sözleşmede de önceki revizyonlar ve onay geçmişi korunur. Değişen korumalı dosyalar ve içerik özetleri doğrulanır. Kontroller gevşetilmez veya atlanmaz.
- [ ] Her teslimin gerçek hedef dalı ve aday commit’i üzerinden OAuth ve ham kayıt denetimleri birlikte geçer. Yerel entegrasyon tabanını elle seçerek alınan sonuç tek başına yeterli değildir.
- [ ] İlgili PR bağlantısı, hedef ve aday SHA’ları, iki kontrolün sonuçları ve zorunlu CI kanıtı bu kayda eklenir. O zamana kadar C07.42 kodu birleştirilmez.

## 25 Aralık 2026 · D01 C grubu · Faz 1 koşullu kapanış

[Onaylı C V2](D01-C-V2.md) · [60 C sonucu](D01-C-V2-SONUCLAR/C.md) · [94 bağlantılı B kontrolü](D01-C-V2-SONUCLAR/B.md) · [Önceki denetimle karşılaştırma](D01-C-V2-SONUCLAR/KARSILASTIRMA.md)

Fırat’ın onayıyla C grubu Faz 1 kapsamında koşullu kapatıldı. Denetçi 71dc1b1d yerel uygulama sürümünü 6b835a2b senaryolarıyla sınadı. İzole PostgreSQL ve sentetik sağlayıcı yanıtları kullanıldı. Kanıt sütunlarındaki dosya adları yerel denetim arşivine aittir. Bu karar canlı kabul veya birleştirme onayı vermez.

| Kapsam | Yerel geçti | Koşullu | Açık | Toplam |
|---|---:|---:|---:|---:|
| Meta C | 6 | 0 | 0 | 6 |
| Google C | 45 | 1 | 0 | 46 |
| Klaviyo C | 8 | 0 | 0 | 8 |
| C toplamı | 59 | 1 | 0 | 60 |
| B referansları, ayrı sayım | 89 | 0 | 5 | 94 |

- C07.42’de Merchant yeniden doğrulandı. Otomatik kota eşlemesi ve müdahalesiz ilk günlük iş [D02 madde 3](D02-REFRESH.md#kota) kapsamında açık. [Birleştirme önkoşulu](#c0742-koruma) sürüyor.
- C08.1’de her iki ret türünde de kurulum boyunca reddedilen hesap bir kez sorgulandı. Yeni OAuth ile tekrar keşfedildi.
- C11.3 ve C11.7’de Campaign 12 USD ve Flow 6 USD tutarları mesajla eşleşti ve her rapor seviyesinde bir kez sayıldı. V1’deki MMS doğrulaması geçmişe dönük değiştirilmedi. RCS kanal değeri ve WhatsApp harcama kapsamı D03’e devredildi.
- B2 B07.5 gerçek Polaris seçimi, B3 B04.12 sabit gece yarısı ve [B3 B04.17, B04.22, B04.23 farklı döviz kontrolleri](D01-B3-FX.md) açık kaldı.

## D01 · D grubu · Klaviyo Estimated Spend

25 Aralık 2026 · [D01–D12, 82 kalıcı senaryo ve üç müdahale adayı](D01-D-V1.md) · V1 onaylandı. Bu sürümün ardından [V2 takvim düzenlemesi](D01-D-V2.md) ve [V3 Push düzeltmesi](D01-D-V3.md) uygulandı.

### D grubu · Faz 1 koşullu kapanış · 25 Aralık 2026

[82 senaryonun sonuçları](D01-D-V3-SONUCLAR/D01-D.md) · [Önceki koşumla karşılaştırma](D01-D-V3-SONUCLAR/KARSILASTIRMA.md)

Ürün 2821363c, senaryo 031110b1. V3 bağımsız tekrarında 82 senaryonun tamamı yerelde geçti. Tüm kabul koşullarını karşılayan 81, başarısız 0, ekran kontrolü açık 1. D05.4, D05.5, D07.1, D07.4 ve D10.9 doğrulandı. İzole PostgreSQL 17.11, sentetik kaynaklar. Canlı gönderim yapılmadı.

- D12.8 için iki ayrı 30 günlük kurulumda Product ve Channel toplamları maliyet girilmediğinde boş, 0 USD girildiğinde 0 kaldı. Shopify Analizler ekranında iki durumun gösterimi ayrıca doğrulanacak.
- D09.7 yanlış döviz etiketi üretmedi. Gerçek kur dönüşümü [ayrı FX kabulünde](D01-B3-FX.md) açık. D12.8 sayımına dahil edilmez.

Raporlardaki ham kanıt yolları yerel D01-D-V3-031110b1.zip arşivine aittir. Arşiv SHA-256 değeri 5B3513160253D1E9853B4E1CB67077DC90388B4E688D6EFC062B032339CC81E3.

## D01 · E grubu · Bağlantı ve veritabanı bütünlüğü

25 Aralık 2026 · [E01–E10, 116 kalıcı senaryo](D01-E-V1.md) · V1 kapsamı ve bağımsız yerel tekrar onaylandı. Ürün sürümü 2821363c. Sonuçlar ayrıca kaydedilir.

### 25 Aralık 2026 · E01.5 kapalı · Yerel kabul

[Bağımsız tekrar ve kanıtlar](D01-E01-5/README.md) · Ürün dalı 8af81c5f. Kullanıcı uygulamada yokken doğru mağazanın Shopify ürün erişimi kullanıldı. Meta 15/15, Google Ads 20/20, Klaviyo 31/31 ve ek Shopify/SQL kontrolleri 24/24 geçti. Klaviyo ikinci koşumda geçti. [İlk sorgunun zaman aşımı D02’de açık](D02-REFRESH.md#klaviyo-e015). Meta satış kimliği ve canlı kabul bu sonuca dahil değil.

**Üretim öncesi kapsam dışında [E03.7](D01-E-V1.md#L72)** · İlk bağımsız E denetiminde sürüm yükseltmesi sonrası Google Ads hesabı korunurken Merchant seçimi eksik kaldı ve Settings seçim sunmadı. Eski sürümden geçen canlı müşteri olmadığı için geliştirme yapılmıyor. İlk bulgu ve kalıcı senaryo korunuyor.

### 25 Aralık 2026 · [E grubu güncel senaryolar · V2](D01-E-V2.md)

**E04.9 kapalı.** Fırat mevcut Klaviyo davranışını onayladı. Aynı sayfada maliyet ekranından devam edilir. Settings yeniden açıldığında hesap yeniden seçilir. V1 sonucu değişmedi. Uygulama kodu değişmedi.

### E08.4 · Faz 1 seçimi doğrulandı · Faz 2 hazırlığı açık

[E08.4](D01-E-V2.md#L161) · İlk bağımsız E denetiminde (2821363c) kaydedilen Google Merchant 970000001, currentMerchant ile geri okundu. Aynı seçimde prepareMerchant null döndü. Kanıtlar E08.json ve proof/bound.json (quota, settings). İlk bulgu korunur. Fırat’ın onayıyla günlük iş hazırlığı [C07.42 ile aynı D02 çalışmasına](D02-REFRESH.md#e084) devredildi. Tam kabul için D02 sonucu bu kayda dönecek.

**İlk denetimin [E10.10](D01-E-V2.md#L201) bulgusu** · Klaviyo maliyeti kaydedildiği halde kayıt yanıtı ve durum okuması alınamadığında ekran kesin hata gösterip yeniden denemeyi önerdi.

Yerel düzeltme 30791f17, ilk kurulum testinin USD beklentisi e4027147. İlgili 63 test geçti. E grubunun bağımsız tekrarı ayrı tutulur.

<a id="e0613"></a>

### 25 Aralık 2026 · E06.13 · Faz 1 kararı ve iki açık devir

[E06.13 ve E03.6](D01-E-V2.md#L135) için ilk denetimde çağrılmayan üç işlevin Fırat tarafından onaylanan ayrımı aşağıdadır. 116 kimlik ve V2 beklentileri korunur. Devirler test başarısı sayılmaz.

| İşlev | Karar | Dayanak ve kapanış koşulu |
|---|---|---|
| operations.apply_refresh_entitlement_snapshot | Yerel işlev kontrolü kapalı | [8af81c5f E01.5 SQL kayıtları](D01-E01-5/entitlement.json). Meta, Google Ads ve Klaviyo için adstable_refresh_coordinator rolüyle birer çağrı, ardından güncellik kontrolü ve tamamlanan iş. PostgreSQL gerçek, dış yanıtlar sentetik. |
| integrations.commit_google_refresh_renewal | [Faz 2 · D02](D02-REFRESH.md#e0613-google) açık | Günlük iş sırasında gerçekten yenileme gerektiren bir erişim belirteci ile doğrula. |
| app.select_reporting_currency | [EO-07-A · Raporlama dövizi](D01-B3-FX.md#e0613-doviz) açık | Kullanıcı seçimini yetkili uygulama rolüyle kaydet ve geri oku. |

### 25 Aralık 2026 · E grubu kapandı

[116 senaryo, sonuçları ve dört istisnanın takibi](D01-E-V2-SONUCLAR.md). Son bağımsız turda 112 başarılı, 2 başarısız, 2 tamamlanamadı. E10.10 dört platformda geçti. E03.7, E08.4, E03.6 ve E06.13 başarı sayılmadı.

### 27 Aralık 2026 · F grubu

[Onaylı 178 kimlik](D01-F-V1.md) · F02.29 dahil. Faz 1’de 170 kimlik incelenir. [Faz 2’ye](D02-REFRESH.md#f-grubu) bütünüyle devredilen 8 kimlik ve F09’un 15 çalışma kontrolü açık. Bu sayılar test sonucu değildir.

### 27 Aralık 2026 · F grubu ilk denetim ve düzeltme geçmişi

[178 sonuç, 29 açık kayıt ve ilk kök neden incelemesi](D01-F-V1-SONUCLAR.md). Faz 1 açık. 141 başarılı, 23 başarısız, 6 çalıştırılamadı. D02 kontrol sayısı 23. Ürün değişikliği yapılmadı.

### 28 Aralık 2026 · D01 ürün kararları · #529

[Hesap ve Merchant geçmişi, Klaviyo Change value ve eksik dünkü iş](D01-F-V1-SONUCLAR.md#f05-kararlar). B3, C12, D ve E için eski düzeltme beklentileri yeni geliştirmeden önce gözden geçirilecek. F05 açık.

[28 Aralık 2026 · Klaviyo maliyeti · B3, C12, D, E ve F05.15 için güncel kabul eki](D01-KLAVIYO-MALIYET-V1.md)

### 28 Aralık 2026 · A–F geçmiş rapor etkilerinin devri · #529

[Otomatik başlatma ve eksik gün · D02](D02-REFRESH.md#d01-baslatma) ve [Shopify gönderimi, geçmiş ve mükerrerlik · D05](D05-SHOPIFY-ANALIZLER.md) açık. D01 sonuçları ve sayıları korunur. [Klaviyo maliyet kararları](D01-KLAVIYO-MALIYET-V1.md) yürürlüktedir.

### 28 Aralık 2026 · [F05 kapandı, F06 başladı](D01-F-V1-SONUCLAR.md#f05-kapanis)

F05 Faz 1 kabulü 20/20. [F05.17 eşzamanlı işlerin tamamlanması](D02-REFRESH.md#f05-17-kilit) D02’de açık.

### 28 Aralık 2026 · [F06.10 kapandı, F07 başladı](D01-F-V1-SONUCLAR.md#f06-kapanis)

F06 Faz 1 kabulü 11/11. F06.12 D02’de. G-RET-01 açık · [D03 ham kayıt](D03-HAM-KAYIT.md#g-ret-01) · [D04 veritabanı](D04-VERITABANI.md#g-ret-01).

### 28 Aralık 2026 · [F07 kapandı, F08 başladı](D01-F-V1-SONUCLAR.md#f07-kapanis)

F07 Faz 1 kabulü 26/26. F08 sağlayıcı bağımsızlığı kapsamında 11 senaryo Faz 1’de, 7 senaryo D02’de.

### 28 Aralık 2026 · [F08 Faz 1 kapandı, F09 başladı](D01-F-V1-SONUCLAR.md#f08-kapanis)

F08 Faz 1 kabulü 11/11. Yedi senaryo D02’de açık. F09’daki 15 senaryonun her birinde kurulum uygunluğu ve otomatik çalışma ayrı değerlendirilir.

### 28 Aralık 2026 · [F09 Faz 1 kapandı, F10 başladı](D01-F-V1-SONUCLAR.md#f09-kapanis)

F09 Faz 1 kabulü 15/15. Otomatik çalışma D02’de açık. F10 kapsamında 12 senaryo bulunuyor.

<a id="g-ret-02"></a>
## [G-RET-02 · Açık](https://github.com/fyilanli-oss/ads-table-embedded/pull/529#issuecomment-8161223734) · 28 Aralık 2026

[D03](D03-HAM-KAYIT.md#g-ret-02), [D04](D04-VERITABANI.md#g-ret-02) ve [D06](D06-VERI-YASAM-DONGUSU.md#g-ret-02) aktif bağlantı sürelerini yeniden değerlendirecek. G03, G04 ve G08 silme koşulları Faz 1 kapsamında kalır.

<a id="y01"></a>

## Faz 1.5 · Y01 · Geçici teknik hatalar · V1

30 Aralık 2026 · [#529 kapsamı](https://github.com/fyilanli-oss/ads-table-embedded/pull/529#issuecomment-8216697212) · [Ortak talimat §15.1](ORTAK-TALIMAT.md#151-kalıcı-regresyon-testleri-ve-sürüm-yönetimi)

Fırat dokuz davranışı ve ilk üçünün bu biçimde revizyonunu onayladı. İlk kalıcı sürüm. A–G kayıtları ve eski test kimlikleri korunur. Y01.1–3 için de aşamalar, etki matrisi ve kod denetimi zorunludur. Bu belge beklenen davranışı tanımlar. Sonuç kaydı veya ürün kodunu değiştirme yetkisi vermez.

Denetlenen kod fyilanli-oss/ads-table-embedded, #530, `codex/d01-eo07a-integration`, `b0d2a4e15edfc0fda19b47ad6f8b7f5288237d02`. 205 migration dosyası, son dosya 20261230130000_d01_integration_owner_rls.sql. Bu sayı uygulanmış migration sayısı değildir. Başlangıçta temiz ve uzak dal ile aynı. Belge dalı #529, `codex/technical-audit-v2`, başlangıç `6d6c16006343710b7d044aa432db3f6d75eeb112`. İki dalı karıştırma.

### Uygulama ve sayım

Dokuz olay, her biri dört ayrı sağlayıcı gözlemi. Her hücre açık başlar. Aynı test farklı koşulları kanıtlayabilir. Kimliği veya 17 kriteri yeni senaryo olarak tekrar sayma. Önce bağımsız salt okunur incelemeyi sabitle. Sonra mevcut testleri ve eski sonuçları karşılaştır. Yalnız yetkili izole koşumda önce normal akış, ardından belirtilen tek kesinti ve toparlanma. Gerçek ağ veya sistem ayarını bozma. Her tekrarda temiz başlangıç kullan. Başarısızlığı geçirecek biçimde veri veya beklenti değiştirme.

Zey&Rose örneğinde bir Shopify kurulumu, Products erişimi ve geçerli Meta, Google Ads ve Klaviyo bağlantıları ile başla. Dün için uygun iş, daha önce tamamlanmış bir gün ve bağımsız mağaza kontrolü kullan. Her işlemden önce ve sonra bağlantı ve kurulum sürümü, iş, istek adedi, kota, ham kayıt makbuzu, Dataset geri okuması, gönderim kaydı, Settings ve etkilenmeyen mağaza/sağlayıcıları karşılaştır. Geçici hata tek başına yeniden OAuth, yetki silme, geçmişi silme veya sıfır veri üretmez. Eksik güne ait eski doğru raporu bozma. Kaçırılan tüm uygun dönemleri belirle ve [ortak 72 saat kuralına](#y01-1-v3) göre telafi et. Bu kural teknik kesintiye aittir, kullanıcının Disconnect kararına uygulanmaz.

### Etki matrisi

D = durur. B = yalnız bağımlı işlem bekler. A = devam eder. Y01.2–5, 7 ve 8 satırlarında aşağıdaki matrisi her olay için ayrı uygula. Tüm servis yerine olaydaki en dar doğrulanmış kapsamı kullan. Bir sağlayıcının kesintisi diğerinin tamamlanmış gününü yeniden açmaz.

| Kesilen yol | Meta | Google | Klaviyo | Shopify |
|---|---|---|---|---|
| Meta | D | A | A | A |
| Google | A | D | A | A |
| Klaviyo | A | A | D | A |
| Shopify | B | B | B | D |
| Y01.1 genel çıkış | D | D | D | D |
| Y01.2 ortak DNS veya Y01.7 ortak güven sorunu | Etkilendiyse D | Etkilendiyse D | Etkilendiyse D | Etkilendiyse D |

Y01.6'da yalnız geçersiz eski yanıtın etkisini engelle, dört güncel yol da devam eder. Y01.9'da Meta, Google veya Klaviyo Disconnect için yalnız hedef durur. Shopify raporunda yalnız ilgili gönderim ve bağımlı adımlar bekler. Shopify Products kontrolüyle rapor yazımını ayır.

### Gerçek olay, müdahale ve beklenen sonuç

| Kimlik ve örnek | Başladığında | Devam ederken | Sona erdiğinde |
|---|---|---|---|
| Y01.1 · Sunucu ve DB çalışıyor, bütün dış ağ kapandı | Tek hedef arızasından ayır. Yeni dış istekleri durdur, kuyruğu koru, devam eden işleri güvenli duruma al. Belirsiz yazımı Y01.9'a ayır. | Merkezi erişim kontrolü yap. Mağaza başına sorgu fırtınası oluşturma. Teknik bildirimi kaydet, erişilebildiğinde gecikmeyi göster. | Erişim kararlı olunca servisleri ayrı doğrula. Mağazaları kademeli çalıştır, her mağazanın uyarısını kendi eksikleri bitince kaldır. |
| Y01.2 · Tek API adresi çözümlenemiyor | Adresi, bağımlılıkları ve ortak DNS kapsamını ayır. Ulaşmadığı kesin isteği kaydet. | Adres başına ortak kontrol yap. Diğer adresler çalışsın. Tek mağaza adresi diğer mağazaları kilitlemesin. | Adres çözümü ve güvenli bağlantı doğrulanınca yalnız etkilenen işleri aç. |
| Y01.3 · Adres çözüldü, bağlantı reddedildi | HTTP yetki reddinden ayır. İsteğin gönderilmediği doğrulanırsa o şekilde kaydet. | Hedefe sürekli istek yapma. Artan bekleme aralıkları kullan. Uzarsa teknik ekibe bildir ve ağ kaynağını araştır. | Güvenli bağlantı sonrasında yalnız gönderilememiş işlere devam et. |
| Y01.4 · Tek yanıtın gövdesi aktarılırken koptu | Eksik gövdeyi kabul etme. Süren grubu durdur. Gönderilmiş isteğin tüketimini koru. | Parçayı formüllere veya rapora sokma. Önceki tam grupları koru. | İsteği baştan al, eski parçaya ekleme. Tam yanıt, makbuz ve tek yazımı doğrula. |
| Y01.5 · Yanıt beklerken süre doldu veya yanıt sonrası iç işlem süresi aşıldı | İki nedeni ayrı kaydet. İptal sinyalini ilet, eski işlemin ilerlemesini önle. Tek gecikme tüm servisi kapatmasın. | Çakışan iş açma. Süreleri artırma. İş, kilit ve kaynak durumunu gözle. | Geçerli tamamlanmış kayıtları koru. Eksikleri güvenle çalıştır. Geç yanıtı Y01.6 ile denetle. |
| Y01.6 · Süresi dolmuş önceki istek yeni işlemden sonra döndü | Eski işlemin yazma yetkisi kalmasın. Kimliği ve sürümü karşılaştır. | Eski başarı veya hata yeni veriyi, kilidi, OAuth'u ve ayarları değiştirmesin. Tekrarda yeni işlem üretme. | Güncel iş tamamlandıysa dokunma, sürüyorsa bekle, eksikse yeniden planla. Hesap, Merchant, Disconnect ve kurulum değişimlerinde eski sonuç geçersiz. Geç yazma makbuzu Y01.9'a gider. |
| Y01.7 · Sertifika süresi, adres veya güven zinciri doğrulanamadı | Güvensiz bağlantıyı kes, token veya veri gönderme. HTTP'ye düşme ve doğrulamayı kapatma. Teknik bildirim aç. | Kimlik bilgisi göndermeden güveni kontrol et. Ortak saat ve güven deposu arızasını ayır. | Adres, süre ve zincir doğrulandıktan sonra etkilenen işleri kademeli aç. |
| Y01.8 · İki tam sayfa geldi, üçüncü alınamadı | Sayfa sırası ve sorgu kimliğini kaydet. Grubu tamamlanmış sayma. Önceki tam grupları ve kota tüketimini koru. | Eksik gruptan rapor veya ürün eşlemesi üretme. Yeni denemeyle karıştırma. | Yalnız kesilen veri grubunu ilk sayfadan al. Eski devam bilgisinden başlama. Son sayfa, varsa toplam adet, tek makbuz ve tek teslimi doğrula. |
| Y01.9 · Dış işlemin yanıtı veya yerel makbuzu kayboldu | Başarı ya da ret varsayma. İşlem kimliğini ve içeriği koru. Disconnect beklerken çekimi durdur. | Sağlayıcılarda yalnız güncel bağlantıda kullanıcı Retry yolunu kontrol et. Shopify raporunu otomatik yeniden gönderme. İki saati aşan sonuçsuz gönderimi [D04 üzerinden iLert’e bildir](D04-VERITABANI.md#y01-9-shopify). | İptal veya aynı yetkinin geçersizliği doğrulanınca yalnız o bağlantıyı tamamla. Shopify makbuzu doğrulanırsa tek kez işle. Aksi durumda müdahaleyi teknik ekip olay bazında belirler. |

### Ortak kabul ölçütleri

Tüm geçici teknik kesintilerde [ortak 72 saat kuralını](#y01-1-v3) uygula. Her olay kendi tespit, durdurma ve güvenli dönüş koşullarını korur. Y01.1 için [V2 tespit kararları](#y01-1-v2), diğer Y01 olayları için V1’deki olaya özgü ölçütler geçerlidir.

Gecikme sürerse etkilenen hizmet ve gecikme görünür, ilgisiz kullanıcıdan işlem istenmez. Güncel iş tamamlanmışsa salt geç cevap uyarı üretmez. Disconnect bekleme durumu ve Retry ayrıdır. Hassas istek veya yanıt içeriğini günlüğe dökme. Gönderilmediği kesin istek ile dış sonucu belirsiz işlemi ayır. Kullanılmış olabilecek kotayı geri verme. Gün, mağaza ve sağlayıcı başına telafi mükerrerlik üretmemeli.

Her hücrede şu 17 noktayı ayrı kaydet. Uygulanmayanlara gerekçe yaz.

1. Gerçek hayattaki oluşum koşulu
2. Güncel resmî belgeye göre sağlayıcı cevabı
3. Mevcut kodun cevabı yakalaması
4. Hata sınıflandırması
5. Bağlantının veritabanındaki durumu
6. Devam eden refresh
7. Sonraki refresh’in uygunluğu
8. Ham kayıtlar
9. Dataset
10. Shopify gönderimleri ve geçmiş raporlar
11. Settings görünümü
12. Kullanıcı müdahalesi
13. Normale dönüş
14. Diğer sağlayıcı ve mağazalara etki
15. Veri saklama ve silme yükümlülükleri
16. Yarım kalan işlemden toparlanma
17. Aynı hata veya bildirimin tekrarı

Faz 1.5 hata tanıma, veri ve yetki güvenliği, kullanıcı durumu ve yeniden başlama koşullarını kapsar. Faz 2 merkezi kontroller, zamanlama, kapasite, kota, iş emri ve kilitlerin güvenli kapanışı ile telafiyi yürütür. D03 ham kayıt, D04 Dataset ve veritabanı, D05 Shopify gönderim kabulü, D06 saklama ve silme kanıtlarını ayrı göster. Devir başarı sayılmaz.

### Dört platformda bağımsız sınama

Her hücrede tek bir hedefi kes, diğer üçünün ilerleyişini ayrıca gözle. Genel kesinti tek koşumda dört ayrı sonuç verir. Her hücre için yukarıdaki üç aşamayı ve aşağıdaki ölçümü birlikte uygula.

| Kimlik | Meta | Google Ads | Klaviyo | Shopify |
|---|---|---|---|---|
| Y01.1 | Insights durur | GAQL durur | Campaign ve Flow durur | Ürün okuma ve olay gönderimi durur |
| Y01.2 | Graph adresini ayır | Ads, Merchant ve OAuth adreslerini ayır | Hesap ve raporların paylaştığı hedefi bul | Tek mağaza adresi ile ortak olay adresini ayır |
| Y01.3 | Graph bağlantı reddini 403'ten ayır | Ads ve Merchant reddini ayrı izle | API reddini kapsam kaybından ayır | Admin reddi diğer mağazaları kilitlemesin |
| Y01.4 | Insights gövdesini yarıda kes | Ürün sorgusunun gövdesini kes | Olay okumasını kes | Eksik ürün yanıtı ürün yok anlamına gelmesin |
| Y01.5 | Insights beklemesi ve yerel süre | GAQL beklemesi ve yerel süre | Yanıt beklemesi ile yerel iş süresi | Admin beklemesi ve yerel süre |
| Y01.6 | Eski hesap yanıtı | Önceki hesap ve Merchant yanıtı | Önceki bağlantı yanıtı | Eski kurulumun ürün yanıtı |
| Y01.7 | Graph güven doğrulaması | Ads ve Merchant güven doğrulaması | API sertifika doğrulaması | Mağaza ve olay adresi ayrı |
| Y01.8 | Insights devam sayfası | Aynı GAQL sorgusunun devamı | Olay akışı ve çok sayfalı tıklamalar | Ürün kataloğunun devamı |
| Y01.9 | İzin kaldırma yanıtı kayıp | İptal yanıtı kayıp | Kurulum iptali yanıtı kayıp | Olay kabul yanıtı veya yerel makbuz kayıp |

[Ortak kapsam §6](ORTAK-TALIMAT.md) her koşum için geçerlidir. Meta'nın mevcut kampanya ve katalog yolları, Google PMax, Shopping, Search alt kırılımları ve Klaviyo Campaign/Flow ile Email, SMS, MMS, WhatsApp, Push ayrı gösterilir. Ürün kapsamı dışındaki yolların dışarıda kaldığını doğrula. Shopify Products ile Orders'ı karıştırma. Conversions, Funnel ve Contribution Product/Channel için ilgili tüm alanların satır, ara toplam ve dip toplamını normal kontrolle karşılaştır. Doğrudan ve çapraz satış, gün, para birimi, maliyet, gerçek sıfır, eksik ve bilinmeyen ayrımlarını koru. Canlı ekran, otomatik tetik ve denenmemiş adımlar ayrı açık kalır.

### Yeniden kullanım ve denetim soruları

Test yolları #530'daki tests/ dizinine göredir. Önceki sonuçları yeni sürüme geçer not olarak taşıma. Yalnız aynı işlem ve koşulun ölçümü doğrudan kullanılır.

| Kimlik | Kaynak ve karar | Kodda aranacak fark ve uygulamalı kontrol |
|---|---|---|
| Y01.1 | Genişlet · F02.24–25, F02.28, F08 ve E10.11 | Dört erişim aynı anda kaybolurken merkezî durdurma, iş/rezervasyon ve bildirim ne oldu? Birden çok eksik günü iki mağazada ayrı takip et. Bağımsız tek hata genel kesinti sayılmasın. |
| Y01.2 | Yeni · A06.12 ve F02.3 yalnız komşu kontroller | ENOTFOUND ve EAI_AGAIN nerede sınıflanıyor? Çözümlenemeyen adrese HTTP çıkışı, kota ve bekleyen işleri ölç. Adres çözüldüğünde güvenli bağlantıdan önce veri gitmesin. |
| Y01.3 | Yeni · G03.1 ve F02.8, F02.15, F02.21 hizmet hatası karşılaştırması | ECONNREFUSED ile HTTP yanıtını ve belirsiz teslimi ayır. Aynı hedefte bekleme, bağımsız servis, gönderilmeyen isteğin kota kaydı ve yeniden açılış nasıl işliyor? |
| Y01.4 | Genişlet · F02.28, shopify-product-identity-verification.test.js | ECONNRESET veya kesilen gövde sonrası sayfa sayısı, tamlık bayrağı, ham makbuz, Dataset ve gönderimi oku. Yeniden denemede parçalar birleşti mi? |
| Y01.5 | Genişlet · A06.12, G01.7, meta-identity-collection.test.js, google-identity-collection.test.js, klaviyo-raw-datasets-permission.test.js | Dış isteğin iptali ile yerel süre dolumunu ayrı kanıtla. Bekleme mi bitti, alt istek de iptal edildi mi? Son iş durumu, bağlantı havuzu ve yazma yetkisini göster. |
| Y01.6 | Genişlet · F02.29, G02.8, G03.10, G07, eo-05a-refresh-work-chunk.test.js | Eski başarı ve eski hatada sürüm, iş, kilit, kurulum, seçim ve makbuzu karşılaştır. Eski cevap tekrar geldiğinde de değişmemeli. G03.10 önceki bildirime özgüdür. |
| Y01.7 | Yeni · DB TLS testleri dış API güvenini kanıtlamaz | Süresi geçmiş, yanlış alan adlı ve güvenilmeyen sertifikayı ayrı kontrol et. Gizli bilgi olmadan güven sınaması, protokol, yönlendirme, günlük ve kota etkisini göster. Gerçek güven deposu değiştirilmez. |
| Y01.8 | Genişlet · eo-06a-klaviyo-email-click-aggregate.test.js, eo-07a-klaviyo-click-send-day.test.js | Kesinti öncesi iki sayfa, başarısız üçüncü istek ve sonraki ilk sayfayı iz kaydında göster. Geçerli bitiş işareti, varsa kayıt toplamı ve mükerrersiz sonuç aranır. Tekrarlayan imleç veya sınıra ulaşılması başarı değildir. |
| Y01.9 | Koru · G04.18–19, fixtures/d01-g0418-disconnect.mjs, shopify-report-event.test.js, shopify-initial-report-dispatch.test.js. | Product ve Channel için yanıt kaybı ile yerel makbuz yazma hatasını ayrı sına. İkinci gönderim yapılmamalı. 202 tek başına ekranda görünürlük kanıtı değildir. Uyarı teslimi D04’te ayrıca doğrulanır. |

[Kalıcı F](D01-F-V2.md) · [G](D01-G-V1.md) · [A](D01-A-V2.md) · [E](D01-E-V2.md). B gruplarının B10 bağlantı sürekliliği, C07 seçili Merchant ve D04/D06 maliyet sahipliği ve geçmişi kontrol verisidir. F02.25'in iş kapatma ve yürütme sorumluluğu [D02 §2](D02-REFRESH.md#2-sonucu-bilinmeyen-işin-güvenli-kapatılması) kapsamındadır. Y01.9 Shopify için otomatik tekrar ve 24 saat sonrası kurtarma geliştirmesi kapsam dışıdır. Mükerrer gönderim korumasını [D05](D05-SHOPIFY-ANALIZLER.md) ile doğrula. Faz 1.5’te Shopify kararı kapandı. [D04 bildirim görevi](D04-VERITABANI.md#y01-9-shopify) açıktır.

### Kanıt ve teslim

Her kimlik ve sağlayıcı için kod sürümü, tarih, kurulum, giriş, işlem, beklenen, gözlenen, dosya/fonksiyon/satır, test komutu, ortam, kanıt, tekrar yolu, sonuç, engel, kök neden, kullanıcı etkisi, önerilen müdahale, sorumlu faz ve bağımsız tekrar sonucunu kaydet. Normal akış, kontrollü kesinti ve dönüş ayrı yazılır. Önceki kanıt, salt okuma, simülasyon, izole PostgreSQL ve canlı kabul ayrılır. Gerçek değer yoksa üretme. Doğrulanmış hata başka bir engel nedeniyle gizlenmez. [§15.1](ORTAK-TALIMAT.md#151-kalıcı-regresyon-testleri-ve-sürüm-yönetimi) sonuç ölçütleri geçerlidir.

#### Kaynaklar · 30 Aralık 2026

[Node.js ağ hataları](https://nodejs.org/api/errors.html) · [TLS](https://nodejs.org/api/tls.html) · [RFC 9525](https://www.rfc-editor.org/rfc/rfc9525.html) · [Meta sayfalama](https://developers.facebook.com/docs/graph-api/results/) · [Google sayfalama](https://developers.google.com/google-ads/api/docs/reporting/paging) · [Klaviyo sayfalama](https://developers.klaviyo.com/en/docs/guide_to_integrating_an_analytics_and_reporting_platform) · [Shopify sayfalama](https://shopify.dev/docs/api/usage/pagination-graphql) · [Shopify App Events](https://shopify.dev/docs/api/app-events/2026-10) · [Meta izinleri](https://developers.facebook.com/docs/graph-api/reference/user/permissions/) · [Google iptal](https://developers.google.com/identity/protocols/oauth2/web-server) · [Klaviyo iptal](https://developers.klaviyo.com/en/docs/set_up_oauth).

<a id="y01-1-v2"></a>

## Y01.1 · İnternet kesintisi · V2

30 Aralık 2026 · Fırat onayı · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · [V1](#y01) korunur. V1’de tek hedef arızası ile genel kesintiyi ayırma şartı vardı. V2, yanlışlıkla bütün işleri durdurmamak için Y01.1.01, Y01.1.02 ve Y01.1.05’in tespit yöntemini ve alarm sorumlularını belirler. Bu üç soru aynı olayın alt kontrolleridir. Diğer soruların kapsamı ve önceki sonuçları korunur.

**Gerçek hayatta** Zey&Rose’un günlük verisi alınırken Vercel’de çalışan görev Meta’ya ulaşamıyor. Diğer mağazaların işi sırada. Üç sağlayıcının da aynı Shopify doğrulamasında takılması tek hedefe ait bir bulgudur.

### Kesinti başladığında

| Soru | Beklenen davranış ve denetim kanıtı |
|---|---|
| Y01.1.01 · Dış bağlantı kaybını nasıl fark ediyoruz? | Normal çalışmada ek istek yok. Ağ hatası alındığında hatayı gören Vercel görevinden aşağıdaki iki HTTPS isteği eşzamanlı çıkar. İlk hata, hedef, bölge, saat ve iki kontrolün sonuçlarını ayrı göster. HTTP hata yanıtı tek başına internet kesintisi sayılmaz. |
| Y01.1.02 · Tek hedef ile genel kesintiyi nasıl ayırıyoruz? | Aşağıdaki dört sonucu ayrı sına. İkisi de başarısızsa önce şüphe kaydet. Ortak kontrolü tekrarla ve etkilenen çalışma kapsamını doğrula. Tek başarısız çift, tek görev veya tek bölge gözlemiyle tüm sistemi durdurma. |
| Y01.1.05 · Yeni işler ne zaman ve nerede bekliyor? | Genel kesinti doğrulanınca etkilenen kapsamda yeni refresh iş emri açılmadan ve yeni Shopify gönderimi başlatılmadan beklet. Kuyruk ve bağlantılar korunsun. Bekleme sırasında yeni iş, gönderim kaydı ve sağlayıcı isteği sayılarını kontrol et. Devam eden ve sonucu bilinmeyen işlemleri ayrı izle. |

| Apple | AWS | Karar |
|---|---|---|
| Beklenen yanıt | Beklenen yanıt | Dış erişim var. İlk hedefe giden yolu incele. |
| Beklenen yanıt | Doğrulanamadı | Genel durdurma yok. AWS kontrolündeki sonucu ayrıca kaydet. |
| Doğrulanamadı | Beklenen yanıt | Genel durdurma yok. Apple kontrolündeki sonucu ayrıca kaydet. |
| Doğrulanamadı | Doğrulanamadı | Kesinti şüphesi. İki yanıtın neden doğrulanamadığını ayır. Yönlendirme, beklenmeyen içerik veya HTTP hata yanıtı tek başına çıkış kaybını kanıtlamaz. |

Apple için `https://captive.apple.com/hotspot-detect.html` adresinde HTTP 200 ve sayfa gövdesinde `Success`, AWS için `https://checkip.amazonaws.com/` adresinde HTTP 200 ve geçerli bir IP adresi aranır. Yönlendirmeyi izleme. Mağaza verisi, erişim anahtarı veya çerez gönderme. IP değerini ve yanıt gövdesini saklama. Sağlayıcı çağrısını bu kontrol için tekrarlama.

### Kesinti sürerken

Yalnız etkilenen kapsamda Meta Insights, Google Ads, Klaviyo Campaign ve Flow, Shopify ürün okumaları ve rapor gönderimleri bekler. Bağımsız çalışan yollar devam eder. Kontrolleri mağaza başına çoğaltma. Sağlayıcı kotası kullanmadan ortak bağlantıyı aralıklarla yokla. Gecikme yaşayan mağazaya etkilenen hizmeti göster. Teknik ekibin uyarısını [D02](D02-REFRESH.md#y01-1-alarm), olayın kalıcı kaydını [D04](D04-VERITABANI.md#y01-1-kayit) izler.

### Erişim geri geldiğinde

V2’nin aşağıdaki otomatik telafi beklentisini [V3’teki 72 saat kararı](#y01-1-v3) sınırlar.

Erişim kararlı hâle gelince her servisi ayrıca doğrula. Hazır olanları kademeli aç. Kullanıcı müdahalesi olmadan teknik kesintide eksik kalan **bütün günleri** mağaza ve sağlayıcı bazında tamamla. Tamamlanmış günleri yeniden yazma. Sonucu bilinmeyen Shopify gönderimini Y01.9’a ayır, otomatik tekrarlama. İki mağazanın telafi sonuçlarını ayrı göster. Her mağazanın uyarısı kendi eksikleri giderildiğinde kalkar.

**Kanıt sınırı** · 30 Aralık 2026’da AdsTable’ın varsayılan bölgesi `iad1` içindeki geçici Vercel Sandbox’ta tek eşzamanlı deneme yapıldı. Apple 200 ve beklenen içerik 122 ms, AWS 200 ve geçerli IP 29 ms, toplam 123 ms. Bu değerler süre sınırı değildir. Gerçek refresh yolu, kesinti, bekletme, telafi ve alarm teslimi bu denemede sınanmadı. Uygulama ve bağımsız kabul açık.

[Apple ağ doğrulaması](https://support.apple.com/en-us/101555) · [AWS çıkış adresi](https://docs.aws.amazon.com/drs/latest/userguide/network-bandwidth-test.html) · [Vercel Sandbox](https://vercel.com/docs/sandbox) · 30 Aralık 2026

<a id="y01-1-v3"></a>

## Faz 1.5 · Geçici teknik kesintilerde ortak 72 saatlik otomatik telafi sınırı · V3

30 Aralık 2026 · Fırat onayı · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · Y01.1.19, Y01.1.27 ve Y01.1.28. V2’de otomatik telafi için üst sınır yoktu. Uzun kesintilerde kontrolsüz iş birikmesini önlemek için aşağıdaki karar geçerlidir. Soru kimlikleri ve önceki denetim sonuçları korunur.

**31 Aralık 2026 · Fırat onayı.** İnternet kesintisi için belirlenen sınır DNS hatası, bağlantı reddi ve zaman aşımı dahil tüm geçici teknik kesintilerde ortaktır. Her servis için yalnız etkilenen kapsamı değerlendir. Bir hata işin aksamasına yol açmadıysa telafi başlatma. Tek başına sürenin uygun olması eski işi tekrarlama yetkisi vermez. Önce olayın güvenli dönüş koşulları ve hangi işlemlerin eksik olduğu doğrulanmalıdır.

**DNS örneği.** Yalnız Meta adresi çözümlenemiyorsa Google Ads, Klaviyo ve Shopify’ın bağımsız işleri sürer. Meta için adres çözümü ve güvenli bağlantı doğrulandığında aşağıdaki eşik uygulanır. Genel internetin çalışması Meta kesintisini sonlandırmaz.

Doğrulanmış yetki kaybı ve kullanıcının Disconnect kararı bu standardın dışındadır. Sonucu belirsiz yazım veya teslim otomatik tekrarlanmaz. [Y01.9’daki iki saatlik Shopify makbuz alarmı](D04-VERITABANI.md#y01-9-shopify) kendi süresinde çalışır. İlk kesinti bildirimi de 72 saati beklemez.

| Kesinti süresi | Kesinti sürerken ve erişim geri geldiğinde beklenen davranış |
|---|---|
| 72 saat veya daha kısa | Eksik dönemleri izle. Erişim doğrulanınca teknik kesinti nedeniyle eksik kalan uygun dönemlerin tamamını kapasite ve kota sınırları içinde kademeli olarak otomatik tamamla. Tam 72 saat bu kapsamdadır. |
| 72 saati aşan | Eşik aşılınca teknik ekip için kritik alarm aç. Eksikleri koru ve telafiyi kontrollü müdahaleye bırak. Bağlantı dönünce birikmiş işleri kendiliğinden başlatma. Eski eksikleri silme veya tamamlandı sayma. |

**İki ayrı zaman ölçülür.** Meta, Google Ads, Klaviyo ve Shopify için 72 saati ayrı ayrı ölç. Başlangıç, sonradan doğrulanan kesintide ilgili servisi etkileyen ilk hatanın zamanıdır. Bitiş, o servise erişimin geri geldiğinin doğrulandığı andır. Genel internet kontrolü tek başına servis dönüşünü kanıtlamaz. Kuyrukta bekleme ve telafi süresi bu ölçüme girmez. Eksik veri aralığını ise her mağaza, sağlayıcı ve hesap için son kesintisiz doğrulanmış veri kapsamı ile işlemeye uygun son dönem belirler. Son sorgunun çalıştığı saati veri sınırı olarak kullanma. Aradaki boşluğu daha yeni bir başarıyla kapatma. Üç takvim günü sayma veya son 72 saati körlemesine yeniden çekme.

**Ortak kesinti örneği.** Dört serviste ilk hata pazartesi 10.00’da görüldü, kesinti 10.02’de doğrulandı. Meta, Google Ads ve Klaviyo erişimi 71 saat 59 dakikada doğrulanırsa üçünün uygun eksikleri otomatik tamamlanabilir. Shopify erişimi 72 saat 1 dakikada doğrulanırsa Shopify için kritik alarm ve kontrollü müdahale gerekir. Shopify’a bağımlı adımlar bekler. Bu bekleme diğer üç servisin süresini uzatmaz.

**Örnek** · Saat 18.00’de çalışan iş veriyi 15.00’e kadar doğruladı. Kesinti 19.15’te başladı. Kesinti süresi 19.15’ten ölçülür. Eksik veri araması 15.00’ten başlar. Aynı ilke günlük ve ileride desteklenirse üç saatlik dönemler için geçerlidir. Kullanıcının Disconnect kararı bu kapsama girmez.

[D02 · Sınır testi ve alarm](D02-REFRESH.md#y01-1-telafi) · [D04 · Kesintisiz ilerleme](D04-VERITABANI.md#y01-1-ilerleme) · [D06 · Saklama incelemesi](D06-VERI-YASAM-DONGUSU.md#y01-1-saklama). Uygulama ve bağımsız doğrulama açık.

<a id="y01-1-devir"></a>

## Y01.1.19 ve Y01.1.27 · Yedi bulgunun faz dağılımı

30 Aralık 2026 · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · Fırat faz dağılımını onayladı. **Yedi bulgu da açık.** Faz 1.5 kesinti ve dönüş kurallarını belirler. D02, D03 ve D04 paralel çalışır. Her bulgunun tek sorumlu fazı vardır. İlgili fazlar aynı numara üzerinden doğrulama yapar.

| No | Bulgu | Sorumlu faz | Bağlantılı kontrol |
|---:|---|---|---|
| 1 | Açık iş diğer günlerin durumunu gizliyor. | [Faz 4 · Veritabanı](D04-VERITABANI.md#y01-1-b1) | D02 iş kilidi |
| 2 | Mevcut yeniden bağlantı işi birden fazla eksik günü yönetemiyor. | [Faz 2 · Refresh](D02-REFRESH.md#y01-1-b2) | D04 dönem bilgisi |
| 3 | Yeniden başlatma yolu çok paketli ham kaydı Dataset’e aktaramıyor. | [Faz 3 · Ham kayıt ve Dataset](D03-HAM-KAYIT.md#y01-1-b3) | D04 geri okuma |
| 4 | Günlük teslim kontrolü yalnız Conversions’ı izliyor. | [Faz 5 · Shopify Analizler](D05-SHOPIFY-ANALIZLER.md#y01-1-b4) | D04 rapor ve seviye ayrımı |
| 5 | Yalnız Channel eksikken Product da hazırlanıyor. | [Faz 5 · Shopify Analizler](D05-SHOPIFY-ANALIZLER.md#y01-1-b5) | Y01.9 makbuz kontrolü |
| 6 | Ham kayıt silinince Shopify makbuzları da silinebiliyor. | [Faz 6 · Veri yaşam döngüsü](D06-VERI-YASAM-DONGUSU.md#y01-1-b6) | D04 silme bağımlılıkları |
| 7 | Yeni işlem kimliği tamamlanmış dönemi tekrar okutabiliyor. | [Faz 2 · Refresh](D02-REFRESH.md#y01-1-b7) | D04 eşzamanlı işlem koruması |

### Ortak kabul · 27 Aralık tamamlanırken 28 Aralık’a dokunulmayacak

Meta, Google Ads ve Klaviyo için ayrı ayrı izle. Shopify teslimlerini sağlayıcı, rapor ve seviye bazında doğrula. [72 saat kuralı](#y01-1-v3) geçerlidir.

| Dönem | Başlangıç durumu | Telafide beklenen |
|---|---|---|
| 26 Aralık | Tüm aşamalar doğrulandı. | Tamamlanan dönem korunur. |
| 27 Aralık | Ham kayıt tam. Dataset ve Shopify teslimi eksik. | Saklanan paketleri kullan. Yalnız 27’nin Dataset yazımını, geri okumasını, iş kapanışını ve eksik teslimlerini tamamla. |
| 28 Aralık | Tüm aşamalar doğrulandı. | Yeni iş emri, sağlayıcı çağrısı, Dataset yazımı, yayın hazırlığı, gönderim girişimi ve makbuz değişikliği ayrı ayrı sıfır olmalı. |

27 kapanınca kesintisiz ilerleme özeti 28’e kadar birleşebilir. [Conversions için 1 Ocak 2027’de bağımsız olarak doğrulandı.](#y01-1-adim4-denetim) 28’in kayıtları ve makbuzları aynen kalmalı. Önceki ve sonraki içerikleri karşılaştır, işlem izlerinden sıfır girişimi ayrıca göster. Her faz kendi adımını doğrulasın. Sonunda aynı örneği uçtan uca bağımsız denetimde tekrarla. Gerçek geçmiş veri düzeltmeleri ile kullanıcının Disconnect işlemi ayrı akışlardır.

**Kanıt sınırı.** Yerel eec30895 sürümündeki önceki provada 27 açıkken 28 hiç başlayamadı. Bu prova Y01.1.19 ve 27’de eksik günlerin saptanamadığını gösterdi. Yukarıdaki tamamlanmış 28 örneği henüz çalıştırılmadı. Uygulama, performans ölçümü ve bağımsız kabul açık.

<a id="y01-1-ortak-ilerleme"></a>

## Y01.1.19 ve Y01.1.27 · Ortak ilerleme tablosu · Tasarım V1

31 Aralık 2026 · [Yedi açık bulgu ve ortak kabul](#y01-1-devir) · [Kesinti süresi](#y01-1-v3) · [Y01.6, Y01.8 ve Y01.9](#y01). Bu kayıt beklenen davranışı tanımlar. Uygulama, SQL, performans ölçümü ve işlevsel doğrulama açık.

**Karar.** Hesap performansı eksiksiz kaydedildikten sonra ürün sorgusunun 18. sayfasında bağlantı koparsa, hesap performansını tekrar sorgulama. Yarım ürün grubunun ilk sayfasından başla. Henüz başlanmamış gerekli grupları sırayla al. Tüm gruplar doğrulanınca o sağlayıcının ilgili hesabı ve dönemi için Dataset yazımını tek sonuçla doğrula. Başka gün veya sağlayıcıyı bekletme. Yazmanın sonucu bilinmiyorsa bu örnekteki tekrar kuralını uygulama.

### İlerlemeyi hangi düzeyde tutacağız?

| Aşama | Ayrı izlenen birim | Tamamlanma koşulu |
|---|---|---|
| Ham kayıt | Sağlayıcının veri grubu | Grubun gerekli tüm sayfaları ve saklama paketleri aynı denemeye ait. Sayfa sırası, kapsam, son sayfa, varsa toplam adet, kalıcı makbuzlar ve içerik geri okuması doğrulandı. Tek sayfa veya paket kendi başına yeterli kanıt değildir. Plan tek sayfa ya da paketle bitiyorsa aynı tamlık ve geri okuma kontrolleriyle kabul edilir. |
| Dataset | Sağlayıcı, hesap, dönem ve veri sürümü başına tek sonuç | Beklenen ham gruplar tam. İlgili PD, CPD ürün performansı ve CPD ürün satış satırları aynı günlük makbuzla eşleşti. Tüketim, fiziksel geri okuma ve ilerleme doğrulandı. İş kapanışı ayrı kontrol edilir. |
| Shopify teslimi | Kaynak sağlayıcı × rapor × seviye | Conversions, Funnel ve Contribution için Product ve Channel ayrı izlenir. Beklenen satırların tamamı doğrulanmış teslim kayıtlarıyla eşleşir. Aynı yayın, rapor, seviye ve beklenen satır kimliklerini karşılaştır. Yalnız toplam sayı yeterli olmaz. Tamamlanmış görünümü yeniden hazırlama. Kısmi teslimde yalnız gönderilmediği kesin olan satırları ele al. Kabul ve Shopify Analizler ekranında görünürlük ayrı sonuçlardır. |

| Kaynak | Ham kayıt sırası ve kesintide korunacak bilgi |
|---|---|
| Meta | Hesap performansı → ürün performansı. Ürün kırılımı kesilirse doğrulanmış hesap verisini koru. |
| Google Ads | Seçili Merchant bağını performans okumalarından önce kontrol et. Kayıt sırası hesap performansı → ürün performansı → Merchant kimliği. Merchant ürün okumasından sonra bağı tekrar doğrula. Dönüşte gerekli bağlantı kontrollerini performansı yeniden çekmeden yap. Merchant gözlemini performans paketine katma. Gerekli Merchant doğrulaması tamamlanmadan Dataset’e geçme. |
| Klaviyo | Yapılandırma → hesap performansı → ürün performansı. Campaign, Flow ve plandaki tıklama ve ürün etkileşimi özetleri hesap performansına, Ordered Product satışları ürün performansına aittir. Hesap grubu tamamlanmadıysa yalnız doğrulanmış yapılandırma korunur. Zorunlu hesap doğrulaması sürer. Ürün grubuna dönerken doğrulanmış yapılandırmayı ve gerekli gönderim bağlarını kullan. Gün kapanınca plan değişmişse veya bu bağlar geri kurulamıyorsa otomatik birleştirme yapma. |
| Shopify | Products yetkisi ve ürün doğrulaması gerektiğinde ilgili adıma önkoşuldur. Bunlar reklam performansı veya rapor teslimi sayılmaz. Ürün doğrulaması kesilince tamamlanmış reklam gruplarını tekrar çekme. |

Yalnız geçerli sorgu planının gerektirdiği gruplar ve raporlar değerlendirilir. Doğrulanmış sıfır veya boş sonuç geçerlidir. Eksik metrik, desteklenmeyen yol, erişim engeli ve henüz başlamamış dönem birbirinden ayrılır. Desteklenmeyen kapsam başarı sayılmaz ve otomatik tekrar kuyruğuna alınmaz. Kapsam dışı kalma gerekçesi saklanır.

### Ortak tablonun mantıksal alanları

| Alan | Kural |
|---|---|
| Sahiplik | Çalışma alanı, Shopify mağazası, kurulum ve nesli, sağlayıcı, hesap, bağlantı kimliği ve sürümü, seçim dönemi, uygulanıyorsa Merchant seçimi. Mevcut değişmez ilişkilere başvur. |
| İş birimi | Aşama, yalnız ham kayıtta veri grubu, yalnız teslimde rapor ve seviye. Bir aşamanın onayı diğerini ilerletmez. |
| Kapsanan dönem | Dönem türü, kaynak zaman dilimi, başlangıç dahil ve bitiş hariç zaman damgaları. Yerel takvim sınırlarını kullan. İşlem saati ayrı tutulur. Günlük sonuçtan üç saatlik doğrulamalar türetilmez. |
| Sürüm ve doğrulama | Kaynak planı, veri sürümü, durum, gerekçe, son doğrulama zamanı ve ilgili doğrulama kayıtlarına bağlantı. Eski düzeltme ile yeni teslim karışmaz. |
| Açık işin bağı | İlgili iş emri, işlem, çalışma yetkisi ve grup denemesi mevcut kayıtlardan izlenir. Birleşmiş aralıkta tek bir günün makbuzunu tüm döneme mal etme. |

Tablo ilerlemeyi özetler. Reklam metrikleri, ham içerik, Shopify gönderim içeriği veya erişim bilgisi kopyalanmaz. İş emri, kota, kilit ve satır makbuzları kendi kayıtlarında kalır. İlerleme bilgisi tek başına çalışma yetkisi vermez.

### Kesinti, bekleme ve dönüş

1. **Kesinti anında** etkilenen yolda yeni çağrıları durdur. Kalıcı olarak doğrulanmış grupları, harcanmış kotayı ve açık işin kimliğini koru. Yarım okumayı ve sonucu belirsiz yazmayı ayır. Bağımsız yollar çalışmayı sürdürür.
2. **Kesinti sürerken** uygun dönemleri mevcut takvimden ve hesap geçmişinden belirle. Eksikleri doğrulanmış aralıkları çıkararak bul. Kayıt yokluğu tek başına yeni çalışma yetkisi vermez. Çalışan iş veya bekleyen makbuz varsa önce onun durumunu belirle. Hesap kilidi başka günlerin durumunu gizlemez.
3. **Erişim dönünce** [her servisin kendi kesinti süresini](#y01-1-v3) esas al. 72 saat dahil eksikleri kapasite ve kota içinde kademeli planla. İlgili serviste 72 saat aşılır aşılmaz erişimin dönmesini beklemeden aynı olay için kritik iLert alarmı aç. Dönüşte de kontrollü müdahale gerekir. Eksikleri silme veya son 72 saate kırpma. Disconnect ve gerçek geçmiş veri düzeltmeleri ayrı kurallara tabidir.

| Durum | Dönüşte yapılacak işlem |
|---|---|
| Tamamlandı | Makbuz ve önceki doğrulama geçerliyse ilgili grubu tekrar çekme. Sonraki gerekli aşamaya geç. |
| Eksik | Yalnız yarıda kalan grubun ilk sayfasından başla. Önceki denemenin sayfalarını, kısmi paketlerini veya devam adresini yeni denemeye ekleme. Hiç başlamamış gerekli grubu normal sırada çalıştır. |
| Kesin makbuz var, geri okuma yarım | Yeni sağlayıcı sorgusu veya yazım yapma. Yalnız aynı makbuzun izinli geri okumasını tamamla. Doğrulama bitmeden sonraki aşamaya geçme. |
| Sonuç belirsiz | Gönderilmiş yazının yanıtı veya makbuzu kayıpsa otomatik tekrar, yeni kimlikle gönderim veya otomatik makbuz sorgusu yapma. Yalnız onaylı uzlaştırma yolunu kullan. Shopify’da iki saati aşan belirsiz teslim için [Y01.9](D04-VERITABANI.md#y01-9-shopify) geçerli. |
| Engelli | İzin, hesap, dönem, kota veya sahiplik engeli çözülmeden ilerleme. Eski bağlantıyı yeni hesap ya da Merchant seçimine taşıma. |

### Güvenli devam koşulları

- Devamdan önce mağaza, kurulum, hesap, seçim, Merchant, zaman dilimi, kapsam, plan, sürüm ve güncel yetkiyi doğrula. Zorunlu erişim kontrolü önceki performans sorgusunu tekrarlamak anlamına gelmez. Önceki grubun geçerliliği doğrulanamıyorsa otomatik birleştirme yapma.
- [D02](D02-REFRESH.md#y01-1-b7) ve [D04](D04-VERITABANI.md#y01-1-b1) aynı kapsam, dönem, aşama, iş birimi ve veri sürümünde yalnız bir çalışanın işlem yapmasını veritabanında güvenceye alır. Çalıştırma kimliğinin değişmesi yeni hak vermez. Eski çalışanın geç gelen cevabı ilerlemeyi değiştiremez.
- [D03](D03-HAM-KAYIT.md#y01-1-b3) aynı mantıksal iş içindeki farklı grupları ayırır. Mevcut Dataset okuyucusu bütün gruplarda aynı `operationId`, `jobId`, `fence` ve `window` bağını arar. Bu eşitliği kaldırma, eski makbuzu yeniden etiketleme. Yalnız eksik grubun yeni denemesini özgün iş bağı altında ve geçerli çalışma yetkisiyle kabul et. Bu bağı güvenle sürdüremiyorsan otomatik birleştirme durur.
- **2 ve 7 · Çalışma yetkisi.** Bugün `fence` hem kaynak bağında hem canlı yetki kontrolünde kullanılıyor. Süre bitimi çalışanın durduğunu kanıtlamaz. Eski yetkiyi uzatma. Öneri, özgün kaynak bağını koruyarak devam işlemi için ayrı, güncel bir çalışma sürümü vermektir. Önceki işlemin güvenli biçimde durduğunu doğrula ve belirsiz sonuçları çöz. Yetki, süre, kota ve sınırları yeniden denetle. Yeni sürümü tek işlemde ver. Her dış çağrıdan önce ve ham yazım, iş durdurma, Dataset, teslim ve kapanış işlemlerinde sürümü sunucuda denetle. Eski bir yol bu denetimi atlayabiliyorsa devam etme.
- **1 ve 3 · Grup denemesi.** Grubun yarım kalmış denemelerini silmeden tüketim dışında tut. Grup başına tek geçerli `attemptId` ve ona ait sıfırdan başlayan eksiksiz, sıralı paket kümesini seç. Birden fazla geçerli aday veya çelişki varsa dur. Eski çalışanın geç yanıtını gruba ekleme. Klaviyo günlük aktarımı bugün yalnız `ordinal=0` iletiyor. Birden çok paketin tamamı doğrulanmadan grubu tamamlanmış sayma.
- Bilinen başarıdan sonra yalnız özet güncellenemediyse mevcut doğrulanmış kayıttan devam et. Özet ve makbuz çelişiyorsa otomatik işlem durur. Dataset makbuzu doğrulanmış ama iş açık kalmışsa yalnız kapanışı tamamla. Sonra [D05](D05-SHOPIFY-ANALIZLER.md#y01-1-b4) yalnız eksik ve güvenli teslimleri seçer.
- Aynı kapsam ve sürümde bitişik tamamlanmış aralıkları birleştir. Açık istisnaları ve boşluktan sonraki başarıyı ayrı koru. 27 kapanınca yalnız özet 28’e ilerler. [D06](D06-VERI-YASAM-DONGUSU.md#y01-1-b6) izinli temizlikten önce tekrar gönderimi önleyecek asgari bilgiyi doğrular. Tamamlanmış dönem ve sürüm, açık boşluklar ve tekrar gönderimi önleyen kanıtlar izinli temizlikten sonra da doğrulanabilmeli. Kanıt kaybı yeni çalışma hakkı vermez. Zorunlu silme önceliklidir.

### Doğrulama sınırı

Önceki yerel provada Meta ve Google hesap performansı, Klaviyo yalnız yapılandırma kaydı korundu. Klaviyo’da hesap performansı tamamlandıktan sonra ürün sorgusunda kesinti ayrıca sınanmalı. Bu örnekler yerel eec30895 sürümünde otomatik devam başarısı göstermedi.

Uygulama kabulünde her sağlayıcının normal akışıyla karşılaştır. Tam hesap ve yarım ürün örneğini, tüm ham gruplar tamken Dataset’in beklediği [27–28 Aralık örneğinden](#y01-1-devir) ayrı doğrula. İşlem izlerinde korunan grubun performans sorgusu ve yeniden yazım sayısı sıfır olmalı. Zorunlu yetki kontrollerini ayrı say. Yarım grupta ilk sayfadan tek tam deneme, eksiksiz Dataset geri okuması ve mükerrersiz teslim aranır. 28 için hiçbir iş girişimi olmamalı.

Aynı işte eski yarım paketler ve yeni tam deneme, kesin makbuz sonrası kesilen geri okuma, kayıp makbuz ve eski çalışanın geç yanıtı için sonuçları ayrı göster. Bunlar [mevcut yedi bulgunun](#y01-1-devir) kabul koşullarıdır.

**Bağımsız tasarım incelemesi · 31 Aralık 2026.** Denetçi yedi bulgunun faz dağılımını uygun buldu. Kodlama öncesinde eski çalışanın yetkisinin kesilmesi (2, 7), tek geçerli grup denemesinin seçilmesi (1, 3) ve kesin makbuzdan sonra yarım kalan geri okumanın ayrılması (3) için kurallar yukarıya işlendi. Yerel eec30895 kodunda bu güvenli devam yolu henüz yok. Yedi bulgu da açık.

<a id="faz-1-5-notifications"></a>

## Faz 1.5 · Notifications · Ortak bildirim standardı

31 Aralık 2026 · Ortak mimari onaylandı. **Mağaza bildirimleri (Y01.1.17 ve Y01.1.33) ile teknik ekip alarmı (Y01.1.18) açık ve Faz 1.5 sonundaki ortak değerlendirmeye devredildi.** Uygulama, yerel doğrulama ve görsel kabul açık.

### Faz 1.5 boyunca

Her olayın gerçek hayattaki örneğini, etkilenen hizmeti ve mağazayı belirt. İlk dört soruda tespiti ve olayın üç aşamasını değerlendir. Beklenen davranış, gözlenen sonuç, kanıt ve sınanamayan kısım ayrı yazılır. Son iki soru için yalnızca kullanıcıyı veya teknik ekibi ilgilendirebilecek durumları kanıtıyla kaydet. Her olayda bildirim tasarımını yeniden açma.

1. Olaya hangi servis, hangi kanıtla tanı koyuyor?
2. Olay başladığında hangi işlemler duruyor, hangileri devam ediyor?
3. Olay sürerken sistem ne yapıyor?
4. Normal çalışmaya dönüş hangi kanıtla doğrulanıyor?
5. Teknik ekibin bilmesi gerekebilecek hangi durum gözlendi?
6. Kullanıcıyı etkileyebilecek hangi durum gözlendi?

### Faz 1.5 sonunda tek değerlendirme

Tüm olayların notlarını birlikte incele. Hangi durumların ortaklaştırılacağını, hangi servisin iLert alarmı veya Notifications bildirimi oluşturacağını, mesajları, kullanıcı işlemlerini, açılış ve kapanış koşullarını ve nihai veritabanı tasarımını birlikte kesinleştir. Y01.1.17, Y01.1.18 ve Y01.1.33 bu değerlendirmede kendi numaralarıyla ele alınır. Aşağıdaki ekran ve metin örnekleri bu değerlendirme için korunur. Mevcut güvenli durdurma, 72 saat sınırı ve iki saatlik makbuz uyarısı kararları geçerlidir.

**Korunacak mimari** · Teknik olay kaydı sorunu tanımlar. [Ortak ilerleme](#y01-1-ortak-ilerleme) eksik işlemleri ve doğrulama sonuçlarını tutar. Bildirim geçmişi ayrı tutulur. Teknik olay kimliğiyle mağaza, kurulum ve etkilenen iş kapsamı ilişkilendirilir. Bir olaydan etkilenen mağazalar farklı zamanlarda normale dönebilir. Reklam verisi ve makbuzlar bildirimlere kopyalanmaz. Açık sayı ve geçmiş aynı mağazanın bildirimlerinden okunur. Menü her açıldığında tüm ilerleme kayıtları taranmaz. İlerleme ile bildirim güncellemesi arasında kesinti olursa kayıtların uyumu yeniden kontrol edilebilmelidir.

### Mağazanın gördüğü bilgiler

Sağ üstteki ortak menüde **Notifications** yer alır. Örneğin **Notifications (2)** o mağazada devam eden iki olayı gösterir. Bildirimi okumak sayıyı değiştirmez. Devam edenler üstte, bitenler geçmişte görünür. Aynı olayın tekrarı mevcut bildirimi günceller. Her mağaza yalnız kendi bildirimlerini ve sayısını görür.

| Alan | Gösterim kuralı |
|---|---|
| Başlık | Sorunu kullanıcı dilinde adlandır. Örneğin “Internet connectivity issue”. |
| Açıklama | Hangi hizmetin nasıl etkilendiğini ve son durumu belirt. |
| Kullanıcı işlemi | Gereken adımı açıkça yaz. İşlem gerekmiyorsa “No action required.” göster. |
| Statü | Devam ediyor (In progress) veya Bitti (Resolved). |
| Başlangıç | Mağazanın etkilenmeye başladığı tarih ve saat. |
| Bitiş | Mağaza için çözüm doğrulandığında tarih ve saat. Devam ederken boş kalır. |

[Teknik ekip alarmı](D02-REFRESH.md#y01-1-alarm) ile mağaza bildirimi ayrı değerlendirilir. İki saati aşan [Shopify makbuzu](D04-VERITABANI.md#y01-9-shopify) teknik ekibe bildirilir. Bu eşik tek başına mağaza bildirimi başlatmaz. Teknik ayrıntılar ve başka mağazaların bilgileri kullanıcıya gösterilmez.

### Y01.1 · İnternet kesintisi

| Soru | Gerçek durum | Beklenen sonuç |
|---|---|---|
| Y01.1.17 | Doğrulanmış kesinti mağazanın güncellemesini geciktirdi. Kullanıcı Settings’i açabiliyor. | Settings’ten de görülen ortak menü sayacı bir artar. Bildirim etkilenen hizmeti ve gecikmeyi açıklar. Kullanıcıdan yeniden bağlantı istenmez. Tekrarlayan denemeler sayacı artırmaz. |
| Y01.1.33 | Erişim geri geldi. Aynı kesintiden etkilenen iki mağazadan yalnız birinin eksikleri tamamlandı. | İlk mağazanın bildirimi Bitti olur, bitiş zamanı kaydedilir ve açık sayı bir azalır. İkincisinde aynı bildirim Devam ediyor kalır. Açıklama, bağlantının geri geldiğini ve güncellemelerin sürdüğünü belirtir. Bu mağazanın da yalnız kendi eksikleri doğrulanınca bildirimi kapanır. |

**Örnek metinler** · Kesinti sırasında “Data updates are temporarily delayed due to a connectivity issue.” Erişim döndüğünde telafi sürüyorsa “Connectivity has been restored. Delayed updates are still in progress.” Eksikler tamamlandığında “All delayed data updates have been completed.”

İlk başarılı bağlantı, alarmın görülmesi veya en son dönemin tamamlanması aradaki eksikleri kapatmaz. [Ortak olay kaydı](D04-VERITABANI.md#y01-1-kayit) ile [ilgili mağazanın doğrulanmış ilerlemesi](#y01-1-ortak-ilerleme) birlikte değerlendirilir. Sonucu bilinmeyen gönderime başarı yazılmaz. [72 saat kuralı](#y01-1-v3) geçerlidir. Kontrollü müdahale beklenirken otomatik telafi sözü verilmez.

### Mevcut altyapı · Salt okunur değerlendirme

Yerel entegrasyon sürümünde (`eec30895`) ortak menü `app/components/adstable-navigation.tsx` içinde. Reports ve Help gibi mevcut ana sayfada ayrı bir görünüm öneriliyor. Sayının dar ekranda da anlaşılır kalması görsel kabulde sınanacak. [Shopify Page](https://shopify.dev/docs/api/app-home/latest/web-components/layout-and-structure/page) ve [Button group](https://shopify.dev/docs/api/app-home/latest/web-components/actions/button-group) belgeleri 31 Aralık 2026’da kontrol edildi.

`operations.refresh_work_progress` iş ilerlemesini, `operations.shopify_report_deliveries` gönderimleri izler. `app/lib/refresh/observability.server.js` aynı teknik alarmın tekrarlarını birleştirebilir. Mevcut incelemede mağaza başına kalıcı olay geçmişi, açık sayı ve doğrulanmış kapanışı birlikte sağlayan bir okuma yolu bulunmadı. Ayrı bildirim kaydı için önerilen tablo adı `operations.notifications`. Fiziksel tasarım Faz 1.5 sonunda kesinleşecek.

<a id="y01-1-dort-adim"></a>
## Y01.1 · Kesinti anından normal çalışmaya dönüş · 31 Aralık 2026

**Faz 1.5 tasarım kararı · 06, 11, 24 ve 25.** Bu bölüm [ortak ilerleme tablosunun](#y01-1-ortak-ilerleme) nasıl besleneceğini ve işin hangi koşullarda devam edebileceğini tanımlar. [Yedi bulgu ve sorumlu fazları](#y01-1-devir) korunur. Doğrulanan kapsam [3. adım](#y01-1-adim3-denetim) ve [4. adım](#y01-1-adim4-denetim) sonuçlarında belirtilmiştir.

### 1. Başlamadan önce hangi aşamaya girildiğini kaydet · 06

Kesintide uygulamanın son bir kayıt yazamayacağını varsay. `operations.refresh_work_progress` içinde özgün `fence` başına mevcut tek satırı, dört ilerleme aşamasını ve alarmın kullandığı `observed_at` zamanını koru. Önerilen alanlar `current_step`, `step_started_at` ve `step_attempt_id`. Geçerli çalışan, ilgili adımın ilk isteğinden veya yazımından önce adım kaydının kalıcı olduğunu doğrular. Kayıt doğrulanamazsa işleme girmez. Her sayfa için yeni başlangıç yazılmaz. Mevcut `request_intent` Shopify Partner başlangıcını karşılar. Başlangıç kaydı isteğin gönderildiğini veya başarılı olduğunu kanıtlamaz. Önceki denemenin sonucu açıklığa kavuşmadan izini yenisiyle ezme.

| Akış | Uygulanabildiğinde kaydedilecek başlangıçlar |
|---|---|
| Meta | Shopify Products izni, token işlemi, hesap performansı, ürün performansı, Shopify ürün doğrulaması, Dataset yazımı |
| Google Ads | Shopify Products izni, Merchant bağlantı ön kontrolü, hesap performansı, ürün performansı, Merchant ürün kimlikleri ve son kontrol, Shopify ürün doğrulaması, Dataset yazımı |
| Klaviyo | Shopify Products izni, yapılandırma, hesap performansı, ürün performansı, Shopify ürün doğrulaması, Dataset yazımı |
| Shopify gönderimi | Refresh sonrasındaki ayrı gönderimde mevcut satır rezervasyonunu istekten önce doğrula. Aynı işlem için ikinci bir başlangıç kaydı üretme. |

Üç tam işte gözlenen 12 ilerleme yazımına bu örnekte en çok 6 + 7 + 6 ilave başlangıç öngörülüyor. **31 yalnızca bu örneğin ilerleme yazımı tahminidir.** Toplam SQL sayısı ve süre etkisi ölçülmedi. İzleme için ek dış çağrı yapma. D02 ve D04 ortak `refresh_control` kilidinin yükünü ayrıca ölçer.

### 2. Kesildiği yeri kanıttan belirle · 06 ve 24

**Bu adımda yalnız eksik işlemi belirle.** Telafi için 3. adımda güvenli duruş, 4. adımda güncel yetki ve süre koşulları doğrulanmalıdır. `operations.inspect_daily_progress` salt okunur kalır. Her dönemi bağımsız gösterir. Açık iş veya gönderim başka bir dönemin başarısını gizleyemez. `classifyDailyProgress` gözlemi işlem iznine dönüştürmez. Ortak ilerleme özeti yalnız ayrı, yetkisi doğrulanan yazımla güncellenir. Özgün kanıtlar korunur.

- Meta, Google Ads ve Klaviyo için başlangıcı `source_batches`, grubun sıralı paketleri ve geçerli makbuzuyla karşılaştır. Google Merchant bağını ve Klaviyo yapılandırması ile gün bağını koru. Yarım kaldığı doğrulanan okuma grubunu ilk sayfadan tekrar alınacak grup olarak işaretle.
- Dataset yazımı, doğrulanmış makbuz, geri okuma ve iş kapanışını ayrı izle. Yazım doğrulandıysa sıradaki eksik işlem geri okumadır. Geri okuma da tamamsa yalnız açık işin kapanışı kalır.
- Shopify’da beklenen rapor planını ve rapor görüntüsünü gerçek teslim satırlarıyla karşılaştır. Conversions, Funnel ve Contribution için Product ve Channel’ı ayrı izle. Onaylı satırı tekrar hazırlama veya gönderme.
- Başlangıç işareti eksikse doğrulanmış sonuç geçerlidir. Eksik kanıt tek başına yeniden işlem hakkı vermez. Sonucu belirsiz yazımı veya teslimi otomatik tekrarlama. Çelişki varsa etkilenen işi durdur ve mevcut makbuz doğrulama yolunu kullan.

### 3. Eski işlemin güvenle durduğunu doğrula · 06, 11, 24 ve 25

Sürenin dolması çalışanın durduğunu kanıtlamaz. `review_refresh_interrupted_work` ile `uncertain` işaretlenen işin rezervasyonunu koru. Yeniden inceleme, daha önce beklemeye alınmış işi de ele almalı. Durum okununca kilit kendiliğinden kalkmaz.

1. Özgün kaynak bağını koru. Eski çalışma yetkisi tüm yollarda geçersiz kılınmadan ikinci çalışana izin verme. Her yeni dış çağrı için sunucuda yetkiyi doğrula. Kontrol ile gönderim arasındaki olası yarışı da kapsa. Etkili SQL yazımlarında sürümü aynı işlem içinde denetle. Geç kalan eski çalışan ilerlemeyi değiştiremez.
2. Daha önce yola çıkan istekleri ayır. Her kota denemesinin kimliğini gönderim öncesinde iş, çalışma sürümü ve adım ile kalıcı olarak ilişkilendir. Yanıtsız salt okuma isteğinin kotasını kullanılmış say. Eski çalışanın etkisi kesildiyse ve bu okumanın kalıcı bir yazıma yol açmadığı doğrulandıysa kota kaydı tek başına işi kilitlemez. 4. adımda yalnız yarım gruba ilk sayfadan dönülebilir. Sonucu belirsiz yazım veya teslimin rezervasyonunu serbest bırakma. Yalnız kullanılmadığı kanıtlanan ayrılmış kapasiteyi çöz. Harcanan kota, diğer engeller ve gerçek izin kaybı korunur.
3. Shopify gönderimi kapanmış refresh’ten bağımsızdır. Gönderim çalışanının kendi yetkisini doğrula. Sahipsiz `refresh_publications` kaydını çözerken sonucu belirsiz satırların rezervasyonunu silme. Geç gelen makbuz sadece eşleşen eski teslim için kanıttır. Yeni sürümü ilerletemez. İki saati aşan açık makbuz [Y01.9 kapsamında](D04-VERITABANI.md#y01-9-shopify) iLert’e bildirilir. Alarm tekrar gönderim izni vermez.
4. Eski çalışanın yetkisini sonlandır ve yalnız ona ait güvenle çözülebilen beklemeleri eşleşme denetimiyle tek işlemde kaldır. Yarım iş emri aynı `jobId` ve özgün makbuzlarıyla açık kalır. Yeni çalışan 4. adımda kendi yetkisiyle devam eder. İş emrini ancak Dataset yazımı ve geri okuması doğrulandıktan sonra kapat. Tamamlanmış işi yeniden açma. Başka işin kilidine dokunma. Sonucu belirsiz yazım veya teslim varsa aynı kapsamda ikinci işlemi engelle.

<a id="y01-1-adim3-denetim"></a>

#### 1 Ocak 2027 · Üçüncü adımın bağımsız yeniden denetimi

**Önceki üç hata kapandı.** İlk denetim `9386c8b5`, yeniden denetim yerel `codex/d01-eo07a-integration` dalında `02198a1fb1e2213de7f4c8ed560a4ad84d3c0e07`. [Satışlı Meta teslimi D03’te açık](D03-HAM-KAYIT.md#y01-1-meta-satis). Bu karar yalnız aşağıdaki üç kusuru kapsar. [Yedi faz devrinin](#y01-1-devir) durumunu değiştirmez.

| Kapanan bulgu | Neden ve kullanıcıya etkisi | Düzeltme ve bağımsız kontrol |
|---|---|---|
| 1 · Ham yazım onayı kaybolunca bekleme erken kalkıyordu | Paket kaydedilmiş olsa da yanıt gelmediğinde iş yeniden yazıma açılabiliyordu. | `89aa646f` · Yazımdan önce paket kimliği kaydediliyor. Makbuz ve içerik doğrulanana kadar bekleme korunuyor. Meta, Google Ads ve Klaviyo’da `account_performance` yazımının COMMIT yanıtı kesildi. Üç kontrolde de iş `running/uncertain` kaldı. İkinci yazım ve ek HTTP isteği olmadı. |
| 2 · İlk kota kaydından önce kesilen iş takılı kalıyordu | İstek başlangıcında takip bilgisi eksikti. Hiç istek çıkmasa bile sonraki çalışma engelleniyordu. | `a9eb514a` · Takip bilgisi `request_intent` ile birlikte kaydediliyor. Üç sağlayıcıda ilk Shopify Partner kotasından önce kesinti oluşturuldu. İlk kontrol bekletti, ikincisi `paused/resolved` durumuna geçirdi, üçüncüsü sonucu değiştirmedi. Eski çalışan istek gönderemedi. Başlangıç kanıtı eksik eski kayıtlar korundu. |
| 3 · Teslim sonrası kilit hesap değişikliğini engelliyordu | İş tamamlandığı için son kilit kaldırma çağrısı kaybolduğunda yayın tekrar incelenmiyordu. | `02198a1f` · Süre dolunca iki doğrulanmış görünümün beklenen satırları makbuzlarla eşleştiriliyor. Conversions için Google Ads 2 Product + 2 Channel, Klaviyo 10 Product + 10 Channel tesliminde yalnız ilgili kilit kalktı. Hesap değişikliği engeli çözüldü. Tamamlanmış iş, bitiş zamanı ve makbuzlar değişmedi. |

Süresi devam eden tam teslimlerde, ilk istek yoldayken ve yalnız bir makbuz varken kilit korundu. Google Ads’te ilk Product isteğinin yanıtı da kaybolunca bir `unconfirmed`, sıfır `received` görüldü. Süre sonrasında iki kontrolde de kilit kaldı ve ikinci istek çıkmadı.

**Kanıt.** İzole PostgreSQL 17.11, 212 migration, sentetik HTTP. Node testleri 70 + 26 + 33 = 129/129. On ana deneyde beklenen davranış gözlendi. Bunlardan `M-sale` satışın teslim edilmeden nerede durduğunu gösterdi. İlk Meta normal çalışmasında SQL zaman aşımı oldu. Aynı girdiler ve süre sınırlarıyla yeni izole veritabanındaki tekrar tamamlandı. Canlı sağlayıcı, Shopify Analizler ekranı, eşzamanlı iki yayın ve otomatik yeniden başlatma sınanmadı.

**Tekrar yolu.** Yerel bağımsız denetim dizini `Y01-audit-0219-1798817080783` içinde `Rapor.md`, `independent-current.log` ve `independent-unknown.log` bulunur. Ürün dalında `tests/fixtures/y01-interrupted-dispatch.js` ve `operations.review_refresh_interrupted_work` ile üç kesinti noktasında aynı işin durumunu, kotayı, makbuzları ve kilidi süre öncesi ve sonrası karşılaştır. Beklenen satırları tamamlamak için prova verisini değiştirme.

<a id="y01-ortak-durus"></a>

#### 2 Ocak 2027 · Ortak duruş doğrulaması · İki bulgu kapandı

Fırat, aynı bağımsız denetçinin tekrar doğrulaması üzerine Meta, Google Ads ve Klaviyo için aşağıdaki iki bulguyu kapattı. İlk inceleme `0a4892a7`, düzeltme ve tekrar denetimi yerel `codex/d01-eo07a-integration` dalında `b729bd03d74233f6005a2391a699edcb14dc92c3` sürümünde yapıldı.

| Bulgu | Neden ve etkisi | Düzeltme ve bağımsız kanıt |
|---|---|---|
| 1 · Teyitsiz iş durmuş görünüyordu | Okuyucu kapanırken hata verirse duruş makbuzu alınamıyordu. Products kapanırken çıkan ikinci hata da ilk sonucu değiştiriyordu. Uygulama açık kalabilen bir işi `stopped` gösterebiliyordu. | Duruş doğrulanana kadar sonuç `unconfirmed` kalır. Products kapanış hatası `cleanupReason` alanında ayrı bildirilir. Her sağlayıcıda üç durum, izole PostgreSQL ve ikinci bağlantıdan okumayla 9/9 geçti. |
| 2 · Serbest bırakılmış kapasite yeniden belirsiz görünüyordu | İstek sınırında bekleme onaylandıktan sonra Products kapanış hatası, kapasiteyi eski iş durumundan yeniden hesaplatıyordu. | Uygulama doğrulanmış `request_limit` sonucunu korur. SQL kaydı `paused / waiting`, hesap engeli `held=false`, uygulama `reservationMayExist=false`. Her sağlayıcıda bir durum, 3/3 geçti. Önceden yazılmış tek ham kayıt korundu. |

**Destek için okuma kuralı.** Aşağıdaki ilk üç durumda işin güvenle yeniden başlayabileceği sonucunu çıkarma. Aynı işlem için ikinci istek gönderme. Özgün işin duruş kaydını, çalışma yetkisini ve makbuzlarını birlikte kontrol et.

| Olay | Ayrı oturumda okunan iş ve duruş | Uygulamanın bildirdiği sonuç |
|---|---|---|
| 429 sonrasında duruş kaydedildi, onay kayboldu ve Products kapanışı hata verdi | `paused / paused` | `unconfirmed / closure_unconfirmed` |
| 503 sonrasında Products kapanışı hata verdi | `running / uncertain` | `unconfirmed / provider_http_error` |
| 429 sonrasında okuyucu duruş yazılmadan kapanış hatası verdi | `running`, duruş kaydı yok | `unconfirmed / execution_unconfirmed` |
| İstek sınırında bekleme doğrulandı, Products kapanışı hata verdi | `paused / waiting` | `stopped / request_limit`. Yeniden kabul için mevcut koşullar geçerlidir. |

**Kabul kanıtı.** İlk dokuz vakada ilk teşhis SQL'de korundu. On iki vakada hata sonrasında ek sağlayıcı isteği, ham yazım, Dataset yazımı veya Shopify teslimi görülmedi. Ek günlük kontroller 80/103'ten 103/103'e, istek sınırı kontrolleri 6/9'dan 9/9'a çıktı. Kapanış hatası olmayan 76 vakanın sonucu değişmedi. Önceki 51 PostgreSQL kontrolü birebir eşleşti. Ayrıca 33/33 SQL durum ve kilit, 20/20 rol erişimi ve 356/356 hedefli depo testi geçti. Aynı vakaların farklı ortamlardaki tekrarları tek toplamda sayılmadı.

**Tekrar yolu ve sınır.** `Y01-evidence-1798889815549/DENETIM-3-TEKRAR.md`, `extra-pg.json` ve `extra-limits-pg.json` bağımsız yerel kanıtlardır. Ürün dalında `tests/y01-daily-request-observations.test.js` ve `tests/fixtures/y01-claim-stop-postgres.mjs` kullanılır. PostgreSQL 17.11, 216 migration, gerçek duruş işlemleri ve ayrı oturumdan okuma kullanıldı. Sağlayıcı yanıtları ve kapanış hataları yerelde üretildi. Bu kabul, otomatik yeniden başlatmayı, tam Merchant yetki zincirini, canlı sağlayıcıları, Shopify teslimini veya rapor ekranını kapsamaz. [Fazlara devredilen işler](#y01-1-devir) kendi kapsamlarında kalır.

### 4. Güncel akışı sürdürürken eksikleri tamamla · 24 ve 25

Bağlantının istikrarlı biçimde döndüğünü ve ilgili servisin çalıştığını ayrı ayrı doğrula. Sağlıklı, bağımsız akışlar kesintiyi beklemez. [72 saat kuralına](#y01-1-v3) göre her servis için 72 saat dâhil otomatik telafi uygulanır. Süreyi aşan servis kontrollü müdahaleye gider. Ona bağımlı adımlar beklerken diğer servislerin otomatik telafi hakkı korunur. Eksikleri geçerli çalışma takvimi, kesintisiz tamamlanmış son aralık ve sonrasındaki doğrulanmış sonuçlardan çıkar. Bugün günlük çalışan düzen ileride üç saatlik dönemlere geçtiğinde de aynı kural uygulanır.

- Güncel veriyi tüm birikim bitene kadar bekletme. Geçmiş eksikleri de sürekli erteleme. Aynı hesapta çakışan iş başlatma. Sağlayıcı kotalarını ve diğer mağazaların kapasitesini koru. Faz 2 önceliklendirmeyi ve kapasite kullanımını ölçerek belirler. Sabit bir yedek oranı veya eşzamanlı çalışma sayısı kararlaştırılmadı.
- Her eksik birim için kapsamı, erişimi, hesabı, Merchant’ı, dönem ve plan sürümünü doğrula. En güncel kanıtla iş hakkını tek çalışana atomik olarak ver. Çağrıdan önce tekrar kontrol et. Özgün kaynak bağını yeni çalışma yetkisiyle karıştırma. Bağ değişmişse eski işi yeni seçimle otomatik birleştirme.
- **Ortak kabul örneği.** 26 ve 28 Aralık tamamlanmış, 27 Aralık’ın ham grupları doğrulanmışsa yalnız 27’nin eksik Dataset, kapanış ve gerekli teslimlerini tamamla. 26 ve 28 için yeni deneme dahi açma. 27 kapanınca kesintisiz ilerleme 28’e ulaşır. Bu bir kabul senaryosudur. 28’in başlamadığı eski prova bu koşulu kanıtlamaz.
- **31 ve 34** için kesintisiz çalışma ile telafi sonrası sonucu karşılaştır ve bir sonraki zamanlanmış işin normal ilerlediğini doğrula. Bunlar açık kabul koşullarıdır. 17 ve 33 için mağaza bildirimleri ile 18 için teknik ekip alarmı [ortak değerlendirmede](#faz-1-5-notifications) Faz 1.5 sonunda birlikte ele alınır.

<a id="y01-1-adim4-denetim"></a>

#### 1 Ocak 2027 · Dördüncü adımın bağımsız denetimi

**[27–28 Aralık ortak kabulü](#y01-1-devir) Conversions için kapandı.** Meta, Google Ads ve Klaviyo’da beşer kontrol geçti. İki günde toplam 60 yerel Shopify isteği 60 kalıcı makbuzla eşleşti. Denetlenen yerel ürün sürümü `codex/d01-eo07a-integration` dalında `d89e8fbb9520c60d3501ef5a0d61b0574fede935`.

**Kullanıcıya etkisi ve çözüm.** Eski iş durduğunda tam ham paketler eski işin yetkisine bağlı kalıyordu. Bu nedenle eksik gün tamamlanamıyor, aradaki boşluk son günün durumundan anlaşılamıyordu. Günler ayrı okunuyor (`a985fa7b`). Yeni iş, özgün paketlerin sahipliğini ve sırasını doğrulayıp yalnız eksik Dataset yazımını devralıyor (`e645af69`). Satış sayısı ve tutarı açıkça sıfır olan Meta günü için doğrulanmış ana ürünlerle dolu Product ve Channel teslimi de bağlandı (`d89e8fbb`).

| Kontrol | Üç sağlayıcıda gözlenen sonuç |
|---|---|
| 1 · Hangi gün ve adım eksik? | 26 Aralık 2026 son tamamlanmış gün kabul edildi. 27 Aralık’ta tüm ham gruplar hazırken `dataset_write` başlamadan iş kesildi. Önce aktif göründü. Süre dolup iki inceleme tamamlanınca 27 için eksik adım Dataset yazımıydı. 28 normal tamamlandı, kesintisiz ilerleme 26’da kaldı. İlerleme sorguları sıfır yazma yaptı. |
| 2 · Tamamlanan ham veri tekrar alınır mı? | 27’ye dönüşte reklam raporu isteği ve yeni ham paket yazımı sıfırdı. Shopify Partner ve Products izin kontrolleri tekrar yapıldı. Meta akışında iki ürün doğrulandı. Google akışında kayıtlı ürün bağları okundu. Klaviyo akışında ürün listesi ve iki ürün sorgulandı. |
| 3 · Hangi iş yazabilir ve 28 korunur mu? | Eski iş duraklatılmış ve yetkisiz kaldı. Yetki sıra numarası 1 olan işin yerine 3 ile yalnız 27 tamamlandı. 28’in sıra numarası 2, kaynakları, Dataset satırları, rapor kopyaları, makbuzları ve günlük durumu değişmedi. Kesintisiz ilerleme 28’e ulaştı. |
| 4 · İki seviyenin teslimi doğru mu? | `adstable_shopify_conversions_runner` rolüyle dolu Product ve Channel satırları oluşturuldu. Mağaza, tarih, olay, alan değerleri, gövde özeti, tekil gönderim anahtarı ve 202 makbuzu eşleşti. |
| 5 · Aynı devam isteği yinelenirse ne olur? | Yeni işlem kimliğiyle aynı devam talebi üçünde de `admission_not_accepted` sonucunu verdi. Sıfır yeni iş, HTTP isteği, teslim çağrısı, gönderim ve makbuz. |

| Sağlayıcı ve kapsam | Product, iki gün | Channel, iki gün | Eşleşen makbuz | Günlük toplam, her seviye ayrı |
|---|---:|---:|---:|---|
| Meta · doğrulanmış satışsız gün | 6 | 6 | 12/12 | 6 tıklama, 12 USD harcama, 2 USD CPC. Varyant 202 ana ürün 102’ye bağlandı. Satış, adet ve harcama sonrası satış gönderilmedi. |
| Google Ads · Merchant 99, PMax ve Shopping | 4 | 4 | 8/8 | 25 tıklama, 50 USD harcama, 2 USD CPC, 5 adet, 250 USD satış, harcama sonrası 200 USD, ROAS 5. |
| Klaviyo · Campaign ve Flow, e-posta, SMS ve WhatsApp | 20 | 20 | 40/40 | 15 tıklama, 45 USD harcama, 3 USD CPC, 9 adet, 205 USD satış, harcama sonrası 160 USD, ROAS 4,555556. |
| **Toplam** | **30** | **30** | **60/60** | Product ve Channel aynı performansı iki düzeyde gösterir. |

**İlk karşılaştırmadaki farklar.** 27’nin ham içeriği korundu. Meta’da dört sayfanın yalnız saklama tarihi uzadı. İki pakette saklama ve devir bilgileri güncellendi. Google’da 28 işlenirken ortak kimlik kanıtlarının saklama süresi uzadı. 27’ye dönüldüğünde bu ortak kanıtlar değişmedi. Klaviyo’da 27’nin okumasına gelen iki ek kayıt 28 tarihli boş SMS ve WhatsApp tıklama kapsamlarıydı. 28’in tıklamaları ve satışları 27’ye taşınmadı.

**Tekrar yolu ve sınırlar.** Yerel bağımsız denetim dizini `Y01-independent4-1798828059543` içinde `Rapor.md`, sağlayıcı başına `M`, `G`, `K` ön ekli satır, toplam, ilerleme ve tekrar kanıtları bulunur. İzole PostgreSQL 17.11, 214 migration dosyası, sentetik HTTP yanıtları kullanıldı. Yerel ortamda pg_cron ve iki zamanlama çağrısı çalıştırılmadı. 28 tamamlandıktan sonraki durumdan ayrı bir kopyada 27’nin devamı başlatıldı. Ek tanı koşuları 60 teslime dahil edilmedi.

Bu sonuç [satışlı Meta](D03-HAM-KAYIT.md#y01-1-meta-satis), dolu Search, katalogsuz PMax, [Funnel ve Contribution, tek seviye eksikliği](D05-SHOPIFY-ANALIZLER.md#y01-1-b4), kayıp Shopify makbuzu, eşzamanlı başvuru, otomatik zamanlama veya canlı Shopify Analizler kabulünü kapsamaz. [İlgili fazlara devredilen yedi bulgunun](#y01-1-devir) diğer kabul koşulları açık kalır.

### Mevcut fazlara devir

| Sorumlu | Dört adım içindeki uygulama sorumluluğu |
|---|---|
| [D02 · 2](D02-REFRESH.md#y01-1-b2) ve [7](D02-REFRESH.md#y01-1-b7) | Başlangıç, eski çalışanın durdurulması, kota, tek çalışan, güncel ve geçmiş işlerin sıralanması |
| [D03 · 3](D03-HAM-KAYIT.md#y01-1-b3) | Geçerli paket gruplarından devam, yalnız eksik okumanın yenilenmesi |
| [D04 · 1](D04-VERITABANI.md#y01-1-b1) | Dönemlerin bağımsız okunması, kalıcı ilerleme, doğrulanmış yazım ve kilitlerin güvenle çözülmesi |
| [D05 · 4](D05-SHOPIFY-ANALIZLER.md#y01-1-b4) ve [5](D05-SHOPIFY-ANALIZLER.md#y01-1-b5) | Gönderim yetkisi, makbuz eşlemesi ve yalnız eksik rapor, seviye ve satırın teslimi |
| [D06 · 6](D06-VERI-YASAM-DONGUSU.md#y01-1-b6) | Mevcut saklama ve zorunlu silme kararları çerçevesinde tekrar gönderim korumasının doğrulanması |
