# AdsTable — Teknik Denetim V2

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
