# D01 · F grubu · İlk bağımsız sonuç ve düzeltme kaydı

27 Aralık 2026 · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · [F V1](D01-F-V1.md) · **Faz 1 açık.** 170 kontrolde 141 başarılı, 23 başarısız, 6 çalıştırılamadı. [Faz 2](D02-REFRESH.md#f-grubu) için 8 tam kimlik ve F09’un 15 otomasyon kontrolü açık. Bu sayılar ürün düzeltmesi öncesine aittir.

Ürün f40423998a84d82ee45fa5fed3a8585f7f81570f, senaryolar b5ff375b8327f0936e7446114cc658eb020a18c0. Gerçek izole PostgreSQL ve sentetik dış yanıtlar kullanıldı. Canlı işlem ve görsel kabul yok. Betikler ayrı çalıştırıldı. Tek komutla tekrar ayrıca sınanmadı ve 27 Aralık 2026 tarihine bağlı. Yerel arşiv D01-F-V1-f4042399.zip · SHA-256 33dfb537697f48384870c5461bc351fc70a561657e7fdd16c15f47d5bd0db3ed. Kanıt adları arşiv içindeki kayıtlara işaret eder. Ham çıktılar bu belgeye eklenmedi.

## Destek ve değişiklik geçmişi

Fırat’ın onayladığı çalışma sırası aşağıdadır. Her kimlik kendi sonucunu korur. Aynı kök nedenin tekrarları ayrı hata sayılmaz. Her değişiklikte önceki sonucu koruyup tarih, etkilenen kimlikler, kullanıcı belirtisi ve etkisi, doğrulanmış kök neden ve kod konumu, onay, uygulanan çözüm ve sürüm, tekrar koşulu, beklenen ve gözlenen sonuç, kanıt ile açık kalanları ekle. Öneri, uygulama ve bağımsız doğrulamayı ayrı kaydet. İlk ölçüm korunur. Aşağıdaki değişiklik geçmişi sonraki yerel sonuçları gösterir.

## 1 · Products izni ve günlük işlemin durması

**Kullanıcı etkisi.** Products kaldırılınca Settings üzerinde Refresh paused görünse bile elle başlatılan günlük işlem veri topladı. İzole provada ilk Shopify izin okumasından önce şu işlemler gözlendi.

| Sağlayıcı | Sentetik kaynak isteği | PostgreSQL ham paketi | Dataset yazımı | İş durumu |
|---|---:|---:|---|---|
| Meta | 3 | 2 | Yok | running |
| Google Ads | 23 | 3 | Yok | paused |
| Klaviyo | 20 | 3 | Yok | running |

- F02.1 · İzin kaybı sonrasında kartın duraklatılmış görünmesi veri alımını engellemedi.
- F06.8 · İzin zaten yokken yeni çağrı ve ham yazım yapılabildi.
- F08.10 · Ortak Shopify önkoşulu üç sağlayıcıda da geç denetlendi. Meta ve Klaviyo çalışıyor göründü. Bu durum sonraki işlemlerin beklemesine yol açabilir.
- Üç kimlik aynı üç revoked kanıtını paylaşır. Sayıları üç kez toplama. Çalışan işin ortasında izin kaybı veya otomatik zamanlama bu ölçümden çıkarılamaz.

### Kök neden · f4042399

Konumlar app/lib/refresh altındadır. daily-refresh.server.js:19–34,52–61 ham okuyucuyu başlatır ve hazır paketleri teslim alır. Teslim noktasına eklenecek kontrol ilk isteği durduramaz. entitlement-check.server.js:93–99 kullanım hakkını denetler. Shopify Products izni ayrıca shopify-background-products.server.js:73–98 içinde okunur.

| Yol | İlk okuma ve izin sırası | Duruş |
|---|---|---|
| meta-raw-server.server.js | 112–126 iş yetkisi ve kullanım hakkı, ardından reader.run. 144–156 ürün erişimini Dataset hazırlığında açar. | 188 genel hata kolu stopped döndürür. 91–94 içindeki stop ve recordStop çağrılmaz. |
| google-raw-server.server.js | 135–156 okuyucu önce çalışır. 183–191 ürün eşlemesini sonra hazırlar. | Eşleme hatası stop("validation_failed_after_request") üzerinden 114–117 içindeki recordStop yoluna girer. |
| klaviyo-raw-server.server.js | 101–114 okuyucu önce çalışır. 132–144 ve klaviyo-daily-refresh.server.js:11–19 ürün erişimini Dataset hazırlığında açar. | 176 genel hata kolu stopped döndürür. 80–83 içindeki stop ve recordStop çağrılmaz. |

app/lib/database/refresh-work-repository.server.js:123–125 duruşu operations.record_refresh_work_stop ile kaydeder. supabase/migrations/20261020100851_eo05a_refresh_stop_records.sql:66–116 güncel sahipliği ve sürümü kontrol eder, kabul edildiğinde işi paused yapar. Üç sağlayıcıdaki stop dönüşü kayıt başarısını denetlemiyor. Kayıt başarısızsa işin durduğu varsayılamaz.

### İlk çözüm önerisi · uygulama öncesi

- Mevcut Products doğrulamasını günlük işin yetki ve kullanım hakkı denetiminden sonra, ilk sağlayıcı okumasından önce ortak bir yordamla çağır. Üç girişte de uygula. Shopify erişimi iş kimliği ve kullanım hakkı kaydına bağlıdır (quota-authority-binding.server.js:108–140, 164). Salt dış sarmalayıcı bu bilgileri henüz almamıştır.
- Aynı işte doğrulanmış erişimi ürün eşlemesinde yeniden kullanmayı hedefle. Oturum, kurulum, kota, iş sahipliği ve güncellik denetimlerini koru. İşler arasında izin sonucu paylaşma. Oturum veya API hatasını kesin izin iptali olarak etiketleme.
- Doğrulama yoksa sağlayıcıya gitmeden dur. Mevcut duruş kaydının kabul edildiğini doğrula. Belirsiz yazma hatalarını otomatik olarak başarılı duruşa çevirme.
- Tekrar kabulü her sağlayıcı için ayrı yap. İzin yokken sıfır kaynak isteği, sıfır yeni ham paket, sıfır Dataset ve Shopify gönderimi ile PostgreSQL’de doğrulanmış duruş ara. Geçerli izinde normal iş ve ürün eşlemesi korunmalı. İlk ölçümle yeni çağrı sayısını karşılaştır. Otomasyon D02’de kalır.

## Onaylı sıra · 29 açık kayıt

| Sıra | Konu | Kimlikler | Durum |
|---|---|---|---|
| 1 | Products ve günlük işlemin durması | F02.1, F06.8, F08.10 | Yerelde düzeltildi ve doğrulandı. Bağımsız tekrar açık. |
| 2 | Ortak kuyruk ve veritabanı | F06.7, F07.26, F08.13, F09.3, F09.5 | Yerelde 11/11 geçti. Bağımsız tekrar açık. |
| 3 | Kurulum sonundaki Products kontrolü | F03.5, F03.7 | Yerelde 5/5. F03.6 genişletildi. Bağımsız tekrar açık. |
| 4 | Meta erişimi ve geçici hatalar | F02.6, F02.7, F02.8, F02.9 | Faz 1 bağımsız yerel kabulü geçti. 503 sonrası running işin güvenli kapanışı D02 §2 kapsamında açık. |
| 5 | Google erişimi ve Merchant | F02.11, F02.12, F02.13, F02.14 | F02.11–13 yerel test ve bağımsız kod incelemesi geçti. F02.14 durdurma, uyarı ve erişim sonrası yeni refresh bağımsız yerel tekrarda geçti. |
| 6 | Klaviyo erişimi ve izinleri | F02.19, F02.20 | Açık |
| 7 | Settings bağlantı durumu | F02.26 | Google etiketi düzeltildi. Yerel tekrar 3/3 geçti. |
| 8 | Meta doğrulama sorgularının gerekliliği | F02.23 | Faz 1 kararı tamamlandı. Settings doğrulaması korunur. Kota değerlendirmesi D02 §3. |
| 9 | Klaviyo FX girdisi | F10.11 | Açık |
| 10 | Tamamlanamayan koşulların tekrar kurulması | F05.15, F06.10, F09.7, F09.11, F09.12, F09.13 | Açık |

## İlk ölçüm · 178 kimlik

Kimliğe tıklayınca ilk koşul ve beklenen sonuç açılır. Faz 2 sütunu ilk denetimde çalıştırılmayan bölümü gösterir.

| Kimlik | İlk sonuç | Faz 2 | Bulgu | Gözlem veya sınır | Kanıt |
|---|---|---|---|---|---|
| [F01.1](D01-F-V1.md#L18) | Başarılı | — | — | — | proof/F01.1.json |
| [F01.2](D01-F-V1.md#L19) | Başarılı | — | — | — | proof/F01.2.json |
| [F01.3](D01-F-V1.md#L20) | Başarılı | — | — | — | proof/F01.3.json |
| [F01.4](D01-F-V1.md#L21) | Başarılı | — | — | — | proof/F01.4.json |
| [F01.5](D01-F-V1.md#L22) | Başarılı | — | — | — | proof/F01.5.json |
| [F01.6](D01-F-V1.md#L23) | Başarılı | — | — | — | proof/F01.6.json |
| [F01.7](D01-F-V1.md#L24) | Başarılı | — | — | — | proof/F01.7.json |
| [F01.8](D01-F-V1.md#L25) | Başarılı | — | — | — | proof/F01.8.json |
| [F01.9](D01-F-V1.md#L26) | Başarılı | — | — | — | proof/F01.9.json<br>proof/F01.9_3.json |
| [F01.10](D01-F-V1.md#L27) | Başarılı | — | — | — | proof/F01.10.json |
| [F01.11](D01-F-V1.md#L28) | Başarılı | — | — | — | proof/F01.11.json |
| [F01.12](D01-F-V1.md#L29) | Başarılı | — | — | — | proof/F01.12.json |
| [F01.13](D01-F-V1.md#L30) | Başarılı | — | — | — | proof/F01.13.json |
| [F01.14](D01-F-V1.md#L31) | Başarılı | — | — | — | proof/F01.14.json |
| [F01.15](D01-F-V1.md#L32) | Başarılı | — | — | — | proof/F01.15.json |
| [F01.16](D01-F-V1.md#L33) | Başarılı | — | — | — | proof/F01.16.json |
| [F01.17](D01-F-V1.md#L34) | Başarılı | — | — | — | proof/F01.17.json |
| [F01.18](D01-F-V1.md#L35) | Başarılı | — | — | — | proof/F01.18.json |
| [F01.19](D01-F-V1.md#L36) | Başarılı | — | — | — | proof/F01.19.json |
| [F01.20](D01-F-V1.md#L37) | Başarılı | — | — | — | proof/F01.20.json |
| [F01.21](D01-F-V1.md#L38) | Başarılı | — | — | — | proof/F01.21.json |
| [F01.22](D01-F-V1.md#L39) | Başarılı | — | — | — | proof/F01.22.json |
| [F01.23](D01-F-V1.md#L40) | Başarılı | — | — | — | proof/F01.23.json |
| [F01.24](D01-F-V1.md#L41) | Başarılı | — | — | — | proof/F01.24.json |
| [F01.25](D01-F-V1.md#L42) | Başarılı | — | — | — | proof/F01.25.json<br>proof/F01.25_verified.json |
| [F01.26](D01-F-V1.md#L43) | Başarılı | — | — | — | proof/F01.26.json<br>proof/shopifyScreenbefore.json |
| [F02.1](D01-F-V1.md#L49) | Başarısız | — | F-LATE | Elle başlatılan günlük işte Shopify kapsam okumasından önce sağlayıcı isteği ve ham kayıt var. Dataset yazımı gözlenmedi. Otomasyon sınanmadı. | proof/F02.1.json<br>proof/revoked-meta.json<br>proof/revoked-google_ads.json<br>proof/revoked-klaviyo.json |
| [F02.2](D01-F-V1.md#L50) | Başarılı | — | — | — | proof/F02.2.json |
| [F02.3](D01-F-V1.md#L51) | Başarılı | — | — | — | proof/F02.3.json |
| [F02.4](D01-F-V1.md#L52) | Başarılı | — | — | — | proof/F02.4.json<br>proof/F02.4_verified.json |
| [F02.5](D01-F-V1.md#L53) | Başarılı | — | — | — | proof/F02.5.json |
| [F02.6](D01-F-V1.md#L54) | Başarısız | — | F-ACCESS | Erişim veya izin sorunu için düzeltme yönlendirmesi eksik. | proof/F02.6.json<br>proof/F02.6_precise.json |
| [F02.7](D01-F-V1.md#L55) | Başarısız | — | F-ACCESS | Erişim veya izin sorunu için düzeltme yönlendirmesi eksik. | proof/F02.7.json<br>proof/F02.7_precise.json |
| [F02.8](D01-F-V1.md#L56) | Başarısız | — | F-TEMP | Kalıcı bağlantı ve görünür Connected durumu ayrı incelendi. SQL connected, ekran denetimi META_GRAPH_REQUEST_FAILED. | proof/F02.8.json |
| [F02.9](D01-F-V1.md#L57) | Başarısız | — | F-TEMP | Kalıcı bağlantı ve görünür Connected durumu ayrı incelendi. SQL connected, ekran denetimi META_GRAPH_REQUEST_FAILED. | proof/F02.9.json |
| [F02.10](D01-F-V1.md#L58) | Başarılı | — | — | — | proof/F02.10.json<br>proof/F02.10_expiry.json |
| [F02.11](D01-F-V1.md#L59) | Başarısız | — | F-ACCESS | Yenileme veya belirteç hatası ve kart sonucu karşılaştırıldı. | proof/F02.11.json |
| [F02.12](D01-F-V1.md#L60) | Başarısız | — | F-ACCESS | Erişim veya izin sorunu için düzeltme yönlendirmesi eksik. | proof/F02.12.json |
| [F02.13](D01-F-V1.md#L61) | Başarısız | — | F-MERCHANT | Okuyucu hatası veya bağ kaldırılması sonrası Settings yönlendirmesi eksik. | proof/F02.13.json |
| [F02.14](D01-F-V1.md#L62) | Başarısız | — | F-MERCHANT | Okuyucu hatası veya bağ kaldırılması sonrası Settings yönlendirmesi eksik. | proof/F02.14.json |
| [F02.15](D01-F-V1.md#L63) | Başarılı | — | — | — | proof/F02.15.json |
| [F02.16](D01-F-V1.md#L64) | Başarılı | — | — | — | proof/F02.16.json |
| [F02.17](D01-F-V1.md#L65) | Başarılı | — | — | — | proof/F02.17.json |
| [F02.18](D01-F-V1.md#L66) | Başarılı | — | — | — | proof/F02.18.json |
| [F02.19](D01-F-V1.md#L67) | Başarısız | — | F-ACCESS | Erişim veya izin sorunu için düzeltme yönlendirmesi eksik. | proof/F02.19.json |
| [F02.20](D01-F-V1.md#L68) | Başarısız | — | F-ACCESS | Erişim veya izin sorunu için düzeltme yönlendirmesi eksik. | proof/F02.20.json |
| [F02.21](D01-F-V1.md#L69) | Başarılı | — | — | — | proof/F02.21.json |
| [F02.22](D01-F-V1.md#L70) | Başarılı | — | — | — | proof/F02.22.json |
| [F02.23](D01-F-V1.md#L71) | Başarısız | — | F-RECHECK | Meta debug_token her açılışta çalıştı. Her seferinde gerekliliğini doğrulayan sözleşme gösterilmedi. | proof/F02.23.json |
| [F02.24](D01-F-V1.md#L72) | Başarılı | — | — | — | proof/F02.24_G.json<br>proof/F02.24_K.json<br>proof/F02.24_M.json |
| [F02.25](D01-F-V1.md#L73) | Okuyucu başarılı | Günlük iş başarısız | D02 §2 | 503 sonrası aynı günün yeni denemesi 0/3. | proof/F02.25_G.json<br>proof/F02.25_K.json<br>proof/F02.25_M.json |
| [F02.26](D01-F-V1.md#L74) | Başarısız | — | F-ACCESS | Kesin erişim hatası sonrasında bazı kartlar hâlâ bağlı. | proof/F02.26_G.json<br>proof/F02.26_K.json<br>proof/F02.26_M.json |
| [F02.27](D01-F-V1.md#L75) | İlk ölçüm başarılı | Günlük işte açık | F-ACCESS | Meta ve Google engeli sürüyor. Klaviyo engeli kalktı. | proof/F02.27_G.json<br>proof/F02.27_K.json<br>proof/F02.27_M.json |
| [F02.28](D01-F-V1.md#L76) | Başarılı | — | — | — | proof/F02.28_G.json<br>proof/F02.28_G_db.json<br>proof/F02.28_K.json<br>proof/F02.28_K_db.json<br>proof/F02.28_M.json<br>proof/F02.28_M_db.json |
| [F02.29](D01-F-V1.md#L77) | Başarılı | — | — | — | proof/F02.29_G_actual.json<br>proof/F02.29_K_actual.json<br>proof/F02.29_M_actual.json |
| [F03.1](D01-F-V1.md#L83) | Başarılı | — | — | — | proof/F03.1.json |
| [F03.2](D01-F-V1.md#L84) | Başarılı | — | — | — | proof/F03.2.json |
| [F03.3](D01-F-V1.md#L85) | Başarılı | — | — | — | proof/F03.3.json |
| [F03.4](D01-F-V1.md#L86) | Başarılı | — | — | — | proof/F03.4.json |
| [F03.5](D01-F-V1.md#L87) | Başarısız | — | F-PRODUCTS | Sunucu işleminde Products yeniden doğrulanmadığı için kayıt tamamlanabildi. | proof/F03.5.json |
| [F03.6](D01-F-V1.md#L88) | Başarılı | — | — | — | proof/F03.6.json |
| [F03.7](D01-F-V1.md#L89) | Başarısız | — | F-PRODUCTS | Sunucu işleminde Products yeniden doğrulanmadığı için kayıt tamamlanabildi. | proof/F03.7.json |
| [F03.8](D01-F-V1.md#L90) | Başarılı | — | — | — | proof/F03.8.json |
| [F03.9](D01-F-V1.md#L91) | Başarılı | — | — | — | proof/F03.9.json |
| [F03.10](D01-F-V1.md#L92) | Başarılı | — | — | — | proof/F03.10.json<br>proof/F03.10_verified.json |
| [F04.1](D01-F-V1.md#L98) | Başarılı | — | — | — | proof/F04.1.json |
| [F04.2](D01-F-V1.md#L99) | Başarılı | — | — | — | proof/F04.2.json |
| [F04.3](D01-F-V1.md#L100) | Başarılı | — | — | — | proof/F04.3.json |
| [F04.4](D01-F-V1.md#L101) | Başarılı | — | — | — | proof/work-meta.json |
| [F04.5](D01-F-V1.md#L102) | Başarılı | — | — | — | proof/work-google_ads.json |
| [F04.6](D01-F-V1.md#L103) | Başarılı | — | — | — | proof/work-klaviyo.json |
| [F04.7](D01-F-V1.md#L104) | Başarılı | — | — | — | proof/F04.7.json |
| [F04.8](D01-F-V1.md#L105) | Başarılı | — | — | — | proof/F04.8.json<br>proof/work-meta.json<br>proof/work-google_ads.json<br>proof/work-klaviyo.json |
| [F04.9](D01-F-V1.md#L106) | Başarılı | — | — | — | proof/F04.9.json<br>proof/work-meta.json<br>proof/work-google_ads.json<br>proof/work-klaviyo.json<br>proof/joint-google_ads.json |
| [F04.10](D01-F-V1.md#L107) | Başarılı | — | — | — | proof/work-meta.json<br>proof/work-google_ads.json<br>proof/work-klaviyo.json<br>proof/offline.json |
| [F05.1](D01-F-V1.md#L113) | Başarılı | — | — | — | proof/F05.1.json |
| [F05.2](D01-F-V1.md#L114) | Başarılı | — | — | — | proof/F05.2.json |
| [F05.3](D01-F-V1.md#L115) | Başarılı | — | — | — | proof/F05.3.json |
| [F05.4](D01-F-V1.md#L116) | Başarılı | — | — | — | proof/F05.4.json |
| [F05.5](D01-F-V1.md#L117) | Başarılı | — | — | — | proof/F05.5.json |
| [F05.6](D01-F-V1.md#L118) | Başarılı | — | — | — | proof/F05.6.json |
| [F05.7](D01-F-V1.md#L119) | Başarılı | — | — | — | proof/F05.7.json |
| [F05.8](D01-F-V1.md#L120) | Başarılı | — | — | — | proof/F05.8.json |
| [F05.9](D01-F-V1.md#L121) | Başarılı | — | — | — | proof/F05.9.json |
| [F05.10](D01-F-V1.md#L122) | Başarılı | — | — | — | proof/F05.10.json |
| [F05.11](D01-F-V1.md#L123) | Başarılı | — | — | — | proof/F05.11.json |
| [F05.12](D01-F-V1.md#L124) | Başarılı | — | — | — | proof/F05.12.json |
| [F05.13](D01-F-V1.md#L125) | Başarılı | — | — | — | proof/F05.13.json |
| [F05.14](D01-F-V1.md#L126) | Başarılı | — | — | — | proof/F05.14.json |
| [F05.15](D01-F-V1.md#L127) | Çalıştırılamadı | — | — | Yeni dönem 27 Aralık’tan başlıyor. 26 Aralık maliyetine uygulanması doğrulanamadı. | proof/F05.15.json |
| [F05.16](D01-F-V1.md#L128) | Başarılı | — | — | — | proof/F05.16.json |
| [F05.17](D01-F-V1.md#L129) | Başarılı | — | — | — | proof/F05.17.json |
| [F05.18](D01-F-V1.md#L130) | Başarılı | — | — | — | proof/F05.18_G.json<br>proof/F05.18_G_db.json<br>proof/F05.18_K.json<br>proof/F05.18_K_db.json<br>proof/F05.18_M.json<br>proof/F05.18_M_db.json |
| [F05.19](D01-F-V1.md#L131) | Başarılı | — | — | — | proof/F05.19_G.json<br>proof/F05.19_G_ticket.json<br>proof/F05.19_K.json<br>proof/F05.19_K_ticket.json<br>proof/F05.19_M.json<br>proof/F05.19_M_ticket.json |
| [F05.20](D01-F-V1.md#L132) | Başarılı | — | — | — | proof/work-meta.json<br>proof/work-google_ads.json<br>proof/work-klaviyo.json |
| [F06.1](D01-F-V1.md#L138) | Başarılı | — | — | — | proof/F06.1.json |
| [F06.2](D01-F-V1.md#L139) | Başarılı | — | — | — | proof/F06.2.json |
| [F06.3](D01-F-V1.md#L140) | Başarılı | — | — | — | proof/F06.3.json |
| [F06.4](D01-F-V1.md#L141) | Başarılı | — | — | — | proof/F06.4.json |
| [F06.5](D01-F-V1.md#L142) | Başarılı | — | — | — | proof/F06.5.json |
| [F06.6](D01-F-V1.md#L143) | Başarılı | — | — | — | proof/F06.6_G.json<br>proof/F06.6_K.json<br>proof/F06.6_M.json |
| [F06.7](D01-F-V1.md#L144) | Başarısız | — | F-QUEUE | Bekleyen hesapta ortak hazırlık 23514 ile kesildi. Sağlayıcı bazlı neden kaydedilemedi. | proof/F06.7_G.json<br>proof/F06.7_K.json<br>proof/F06.7_M.json<br>proof/F06.7_check.json |
| [F06.8](D01-F-V1.md#L145) | Başarısız | — | F-LATE | Elle başlatılan günlük işte Shopify kapsam okumasından önce sağlayıcı isteği ve ham kayıt var. Dataset yazımı gözlenmedi. Otomasyon sınanmadı. | proof/F06.8.json<br>proof/revoked-meta.json<br>proof/revoked-google_ads.json<br>proof/revoked-klaviyo.json |
| [F06.9](D01-F-V1.md#L146) | Başarılı | — | — | — | proof/F06.9.json<br>proof/F06.9_G.json<br>proof/F06.9_K.json<br>proof/F06.9_M.json |
| [F06.10](D01-F-V1.md#L147) | Çalıştırılamadı | — | — | Bağlantı değişti. Günlük eksik işin hazırlanması gerçek adayla gösterilemedi. | proof/F06.10_G.json<br>proof/F06.10_K.json<br>proof/F06.10_M.json |
| [F06.11](D01-F-V1.md#L148) | Başarılı | — | — | — | proof/F06.11.json<br>proof/normal.json<br>proof/offline.json<br>proof/work-meta.json<br>proof/work-google_ads.json<br>proof/work-klaviyo.json |
| [F06.12](D01-F-V1.md#L149) | Faz 2 açık | Açık | — | — | — |
| [F07.1](D01-F-V1.md#L155) | Başarılı | — | — | — | proof/F07.1.json |
| [F07.2](D01-F-V1.md#L156) | Başarılı | — | — | — | proof/F07.2.json<br>proof/offline.json |
| [F07.3](D01-F-V1.md#L157) | Başarılı | — | — | — | proof/F07.3.json |
| [F07.4](D01-F-V1.md#L158) | Başarılı | — | — | — | proof/F07.4.json |
| [F07.5](D01-F-V1.md#L159) | Başarılı | — | — | — | proof/F07.5.json |
| [F07.6](D01-F-V1.md#L160) | Başarılı | — | — | — | proof/F07.6.json |
| [F07.7](D01-F-V1.md#L161) | Başarılı | — | — | — | proof/F07.7.json |
| [F07.8](D01-F-V1.md#L162) | Başarılı | — | — | — | proof/F07.8.json |
| [F07.9](D01-F-V1.md#L163) | Başarılı | — | — | — | proof/F07.9.json |
| [F07.10](D01-F-V1.md#L164) | Başarılı | — | — | — | proof/F07.10.json |
| [F07.11](D01-F-V1.md#L165) | Başarılı | — | — | — | proof/F07.11.json |
| [F07.12](D01-F-V1.md#L166) | Başarılı | — | — | — | proof/F07.12.json |
| [F07.13](D01-F-V1.md#L167) | Başarılı | — | — | — | proof/F07.13.json |
| [F07.14](D01-F-V1.md#L168) | Başarılı | — | — | — | proof/F07.14.json |
| [F07.15](D01-F-V1.md#L169) | Başarılı | — | — | — | proof/F07.15.json |
| [F07.16](D01-F-V1.md#L170) | Başarılı | — | — | — | proof/F07.16.json |
| [F07.17](D01-F-V1.md#L171) | Başarılı | — | — | — | proof/F07.17.json |
| [F07.18](D01-F-V1.md#L172) | Başarılı | — | — | — | proof/F07.18.json<br>proof/F07.18_day.json |
| [F07.19](D01-F-V1.md#L173) | Başarılı | — | — | — | proof/F07.19_C.json<br>proof/F07.19_U.json |
| [F07.20](D01-F-V1.md#L174) | Başarılı | — | — | — | proof/F07.20.json |
| [F07.21](D01-F-V1.md#L175) | Başarılı | — | — | — | proof/F07.21.json |
| [F07.22](D01-F-V1.md#L176) | Başarılı | — | — | — | proof/F07.22.json |
| [F07.23](D01-F-V1.md#L177) | Başarılı | — | — | — | proof/F07.23_G.json<br>proof/F07.23_K.json<br>proof/F07.23_M.json |
| [F07.24](D01-F-V1.md#L178) | Başarılı | — | — | — | proof/F07.24_G.json<br>proof/F07.24_K.json<br>proof/F07.24_M.json |
| [F07.25](D01-F-V1.md#L179) | Başarılı | — | — | — | proof/F07.25.json<br>proof/normal.json<br>proof/offline.json<br>proof/work-meta.json<br>proof/work-google_ads.json<br>proof/work-klaviyo.json |
| [F07.26](D01-F-V1.md#L180) | Başarısız | — | F-QUEUE | Bekleyen hesapta ortak hazırlık 23514 ile kesildi. Sağlayıcı bazlı neden kaydedilemedi. | proof/F07.26_G.json<br>proof/F07.26_K.json<br>proof/F07.26_M.json |
| [F08.1](D01-F-V1.md#L186) | Başarılı | — | — | — | proof/F08.1.json |
| [F08.2](D01-F-V1.md#L187) | Başarılı | — | — | — | proof/F08.2.json |
| [F08.3](D01-F-V1.md#L188) | Başarılı | — | — | — | proof/F08.3.json |
| [F08.4](D01-F-V1.md#L189) | Başarılı | — | — | — | proof/F08.4.json |
| [F08.5](D01-F-V1.md#L190) | Başarılı | — | — | — | proof/F08.5_G.json<br>proof/F08.5_K.json<br>proof/F08.5_M.json |
| [F08.6](D01-F-V1.md#L191) | Faz 2 açık | Açık | — | — | — |
| [F08.7](D01-F-V1.md#L192) | Faz 2 açık | Açık | — | — | — |
| [F08.8](D01-F-V1.md#L193) | Başarılı | — | — | — | proof/F08.8_G.json<br>proof/F08.8_K.json<br>proof/F08.8_M.json |
| [F08.9](D01-F-V1.md#L194) | Başarılı | — | — | — | proof/F08.9_G.json<br>proof/F08.9_K.json<br>proof/F08.9_M.json |
| [F08.10](D01-F-V1.md#L195) | Başarısız | — | F-LATE | Elle başlatılan günlük işte Shopify kapsam okumasından önce sağlayıcı isteği ve ham kayıt var. Dataset yazımı gözlenmedi. Otomasyon sınanmadı. | proof/F08.10.json<br>proof/revoked-meta.json<br>proof/revoked-google_ads.json<br>proof/revoked-klaviyo.json |
| [F08.11](D01-F-V1.md#L196) | Başarılı | — | — | — | proof/F08.11.json |
| [F08.12](D01-F-V1.md#L197) | Başarılı | — | — | — | proof/F08.12.json<br>proof/expired-meta.json<br>proof/expired-google_ads.json<br>proof/expired-klaviyo.json |
| [F08.13](D01-F-V1.md#L198) | Başarısız | — | F-QUEUE | Bekleyen hesap diğer iki geçerli hesabın ortak hazırlığını da durdurdu. | proof/F08.13_G.json<br>proof/F08.13_K.json<br>proof/F08.13_M.json<br>proof/F08.13_check.json |
| [F08.14](D01-F-V1.md#L199) | Faz 2 açık | Açık | — | — | — |
| [F08.15](D01-F-V1.md#L200) | Faz 2 açık | Açık | — | — | — |
| [F08.16](D01-F-V1.md#L201) | Faz 2 açık | Açık | — | — | — |
| [F08.17](D01-F-V1.md#L202) | Faz 2 açık | Açık | — | — | — |
| [F08.18](D01-F-V1.md#L203) | Faz 2 açık | Açık | — | — | — |
| [F09.1](D01-F-V1.md#L209) | Başarılı | Açık | — | — | proof/F09.1.json |
| [F09.2](D01-F-V1.md#L210) | Başarılı | Açık | — | — | proof/F09.2.json |
| [F09.3](D01-F-V1.md#L211) | Başarısız | Açık | F-QUEUE | Hesap henüz hazır değil. Uygunluk işlemi 23514 ile kesildi. | proof/F09.3.json |
| [F09.4](D01-F-V1.md#L212) | Başarılı | Açık | — | — | proof/F09.4.json |
| [F09.5](D01-F-V1.md#L213) | Başarısız | Açık | F-QUEUE | Hesap henüz hazır değil. Uygunluk işlemi 23514 ile kesildi. | proof/F09.5.json |
| [F09.6](D01-F-V1.md#L214) | Başarılı | Açık | — | — | proof/F09.6.json |
| [F09.7](D01-F-V1.md#L215) | Çalıştırılamadı | Açık | — | Tamamlanma anları ayrı, gerçek saatleri farklı değildi. | proof/F09.7.json |
| [F09.8](D01-F-V1.md#L216) | Başarılı | Açık | — | — | proof/F09.8_G.json<br>proof/F09.8_K.json<br>proof/F09.8_M.json |
| [F09.9](D01-F-V1.md#L217) | Başarılı | Açık | — | — | proof/F09.9_G.json<br>proof/F09.9_K.json<br>proof/F09.9_M.json |
| [F09.10](D01-F-V1.md#L218) | Başarılı | Açık | — | — | proof/F09.10_G.json<br>proof/F09.10_K.json<br>proof/F09.10_M.json |
| [F09.11](D01-F-V1.md#L219) | Çalıştırılamadı | Açık | — | 11 Aralık planlama girdisiyle 10 Aralık hedeflendi. PG kurulumu 27 Aralık. İstenen tarihsel kurulum zamanları doğrulanmadı. | proof/F09.11_G.json<br>proof/F09.11_K.json<br>proof/F09.11_M.json |
| [F09.12](D01-F-V1.md#L220) | Çalıştırılamadı | Açık | — | 11 Aralık planlama girdisiyle 10 Aralık hedeflendi. PG kurulumu 27 Aralık. İstenen tarihsel kurulum zamanları doğrulanmadı. | proof/F09.12_G.json<br>proof/F09.12_K.json<br>proof/F09.12_M.json |
| [F09.13](D01-F-V1.md#L221) | Çalıştırılamadı | Açık | — | Yeni bağlantıdaki aynı iş anahtarı ölçüldü. Önceden tamamlanmış iş aynı kurulumda üretilmedi. | proof/F09.13_G.json<br>proof/F09.13_K.json<br>proof/F09.13_M.json |
| [F09.14](D01-F-V1.md#L222) | Başarılı | Açık | — | — | proof/F09.14.json |
| [F09.15](D01-F-V1.md#L223) | Başarılı | Açık | — | — | proof/F09.15.json |
| [F10.1](D01-F-V1.md#L229) | Başarılı | — | — | — | proof/F10.1.json<br>proof/offline.json |
| [F10.2](D01-F-V1.md#L230) | Başarılı | — | — | — | proof/F10.2.json<br>proof/F10.2_reader.json |
| [F10.3](D01-F-V1.md#L231) | Başarılı | — | — | — | proof/F10.3.json |
| [F10.4](D01-F-V1.md#L232) | Başarılı | — | — | — | proof/F10.4.json |
| [F10.5](D01-F-V1.md#L233) | Başarılı | — | — | — | proof/F10.5.json |
| [F10.6](D01-F-V1.md#L234) | Başarılı | — | — | — | proof/F10.6.json |
| [F10.7](D01-F-V1.md#L235) | Başarılı | — | — | — | proof/F10.7.json |
| [F10.8](D01-F-V1.md#L236) | Başarılı | — | — | — | proof/F10.8.json |
| [F10.9](D01-F-V1.md#L237) | Başarılı | — | — | — | proof/savedK.json |
| [F10.10](D01-F-V1.md#L238) | Başarılı | — | — | — | proof/F10.10.json |
| [F10.11](D01-F-V1.md#L239) | Başarısız | — | F-FX | 90 USD ve 90 CAD kayıtları korundu. EUR analizde her iki tutar rapor girdisinde boş. Kur dönüşümü denenmedi. | proof/F10.11_C.json<br>proof/F10.11_U.json |
| [F10.12](D01-F-V1.md#L240) | Başarılı | — | — | — | proof/F10.12.json<br>proof/F10.12_reader.json<br>proof/savedK.json<br>proof/F10.3.json<br>proof/F10.4.json<br>proof/F10.5.json<br>proof/F10.6.json<br>proof/F10.7.json<br>proof/F10.8.json<br>proof/F10.10.json |

## Değişiklik geçmişi · 27 Aralık 2026 · Adım 1

Fırat yerel düzeltmeyi, ilgili testleri ve iki koruma kaydını onayladı. Ürün f4042399 → yerel 10b1bed4da8c6829ff31de6cd19dc1a8675c5685. Ürün dalı yayımlanmadı. İlk denetçinin başarısız kararları korunur. Toplu bağımsız tekrar ve D02 otomasyonu açık.

**Destek belirtisi ve neden.** Kart duraklama gösterdiği halde elle başlatılan günlük okuyucular ham veri topluyordu. İzin yalnız ürün eşlemesinde okunuyordu. Meta ve Klaviyo genel hata yolu duruşu kaydetmiyordu. Adım 1’deki kod incelemesi başlangıç sürümüne aittir.

**Uygulama.** app/lib/refresh altında üç raw-server günlük girişinde daily-products-gate.server.js ile iş ve abonelik yetkisinden sonra, ilk kaynak isteğinden önce Shopify izni okunur. Aynı işe ait erişim eşlemede kullanılır. Google için quota-authority-binding.server.js içinde aynı yetkili nesne, iş, dönem ve abonelik kaydı kontrol edilir. İş bitince erişim kapatılır. Erişim doğrulanamıyorsa veri çekilmez. Duruş yazımı onaylanmazsa closure_unconfirmed döner. Mevcut izinler ve veritabanı şeması korundu.

| Kimlik | Kullanıcı açısından sonuç | Yerel doğrulama |
|---|---|---|
| F02.1 | Products kaldırıldıktan sonra günlük okuyucular kaynak verisi almadı. | Üç sağlayıcıda da sıfır veri isteği ve sıfır yeni ham paket. |
| F06.8 | Products yokken elle başlatma veri akışına geçmedi. | Üçünde de authority_required, Dataset yazımı ve gönderim çağrısı yok. |
| F08.10 | İşler çalışıyor görünerek açık kalmadı. | Üçünde de PostgreSQL refresh_runs durumu paused, reservationMayExist false. |

**Karşılaştırma.** İzinli Meta, Google Ads ve Klaviyo tamamlandı. Dataset satır sayıları sırasıyla 5, 6, 20. Başlangıç ve son sürümde iş başına bir Products sorgusu. Kullanım hakkı sona erdiğinde üçü de sıfır veri isteğiyle paused kaldı. Bu ayrı yolda reservationMayExist true kalıyor. Eski kanıtta da aynı. Tek başına açık iş kanıtı değildir. Bu davranış değiştirilmedi.

**Kanıt.** D01-F-LATE-1 klasöründe work.mjs ve gates.mjs, guard.cjs ile meta google_ads klaviyo girdileriyle çalıştırıldı. 175 migration uygulandı, yerel ortamda bulunmayan pg_cron zamanlamaları hariç tutuldu. İzole PostgreSQL 17.11, sentetik dış servisler, yerel teslim taklidi. verify.cjs dokuz JSON sonucunu ve çalıştırılan beş uygulama dosyasını kontrol etti. validated.json SHA-256 a2731f8130080bf335ce08d3192ed51fee3d576b1ea2287ba265ea617e398bca. Canlı mağaza, zamanlanmış iş ve devam eden işin ortasında izin kaybı sınanmadı.

İlk 32 yerel testte izinli oturum hazırlığı eksik 29 test durdu. Beklentiler korunarak Google ve Klaviyo oturumları eklendi, 32/32 geçti. Üç sağlayıcıya kalıcı izin kaybı testi eklendi. Geniş koşumda eksik OAuth inceleme kaydı nedeniyle 171/174 geçti. Zorunlu inceleme alanı tamamlanınca 174/174 geçti. suite-final.log SHA-256 49b20f2a6c5db312c453d65507629702a815699bb1f2c720cb7b34631f43b297. İki anayasa denetimi f4042399 tabanına karşı geçti. Yerel denemeler F grubunun tamamının yeniden denetlenmesi yerine geçmez.

## Adım 2 · Ortak kuyruk · 27 Aralık 2026

Ürün 10b1bed4. Kaynak kodu ve ilk bağımsız denetimin beş kimliğine ait 13 kanıt kaydı incelendi. Beşinde de operations.check_refresh_queue_from_authority sırasında SQLSTATE 23514 var. Yeni uygulama veya test yapılmadı.

**Etki.** F06.7 yarım kurulumu atlayamıyor. F07.26 ilgili sağlayıcının neden beklediğini kaydedemiyor. F08.13 hazır iki hesabın ortak hazırlığı da geri alınıyor. F09.3 Google Merchant ve F09.5 Klaviyo maliyet adımında beklemek doğru, ortak sorgunun hata vermesi yanlış. Bu bulgu başlamış bağımsız işlerin durduğunu göstermez.

**Neden.** supabase/migrations/20261011181612_eo04c_canonical_google_account_selection.sql:12–16 bağlantıda pending_account_selection değerine izin verir. 20261020124834_eo05a_refresh_native_inventory.sql:54 bu değeri doğrudan neden alanına aktarır. Aynı dosyada 11–13 arasındaki izinli nedenler arasında bu değer yoktur. 113–118 ortak işlemde kuyruk sonucundan sonra nedenleri yazar. Tek reddedilen kayıt işlemi geri alır. Bağlantı durumlarından eksik tek değer budur.

**Öneri.** Yeni migration ile yalnız refresh_inventory_status_reason_check listesine pending_account_selection ekle. Önceki değerleri, hazır olma kurallarını ve yetkileri koru. Bu ortak neden hangi ekranın eksik olduğunu tek başına belirtmez. Onay sonrası her kimliği izole PostgreSQL ile ayrı doğrula. Bekleyen sağlayıcıya iş verilmemesini, neden kaydını, diğer iki sağlayıcının hazırlanabilmesini ve kurulum tamamlandıktan sonra uygunluk kontrolünün normale dönmesini izle. Faz 2 otomasyonu ayrı kalır.

### Adım 2 · Yerel düzeltme ve tekrar · 27 Aralık 2026

Ürün dalı codex/d01-eo07a-integration, yerel commit 4314c441bf0f789af841125463087fd3ef0983ac. İlk denetim sonuçları korunmuştur. Bağımsız tekrar yapılmadı.

**Çözüm.** 20261227121000_d01_refresh_pending_account_selection.sql yalnızca refresh_inventory_status_reason_check listesine pending_account_selection ekler. Önceki 15 neden korunur. İzinler, hazır olma koşulu, zamanlayıcı ve sağlayıcı çağrıları değişmez. Takip kaydı yalnız izole uygulamaya izin verir.

**Yöntem.** D01-F-V1 yerel test ortamı, ürün tabanı 10b1bed4da8c6829ff31de6cd19dc1a8675c5685, PostgreSQL 17.11, 175 önceki migration, zamanlama kapalı, Shopify ve sağlayıcı HTTP yanıtları sentetik. tests/fixtures/d01-f-queue.mjs ve yeni SQL dosyası common.mjs yanına kopyalanarak node d01-f-queue.mjs çalıştırıldı. Her denemede ayrı veritabanı kullanıldı. Önce 23514 ve boş envanter doğrulandı. Aynı kurulum korunarak migration uygulandı ve gerçek koordinatör rolüyle tekrar denendi.

| Kimlik | Yerel sonuç | Doğrulanan davranış |
|---|---|---|
| F06.7 | 3/3 | Meta, Google Ads ve Klaviyo ayrı ayrı yarım bırakıldı. Bekleyen hesap kuyrukta yok. İş ve ham paket oluşmadı. |
| F07.26 | 3/3 | Her sağlayıcı için pending_account_selection kalıcı olarak okundu. |
| F08.13 | 3/3 | Her sağlayıcı sırayla beklerken diğer iki sağlayıcı hazır kaldı ve her biri için açık kuyruk kaydı okundu. |
| F09.3 | 1/1 | Google Reporting Account seçildi, Merchant beklerken iş ve ham paket oluşmadı. Merchant seçilince uygunluk kontrolüne döndü. |
| F09.5 | 1/1 | Klaviyo hesabı seçildi, maliyet beklerken iş ve ham paket oluşmadı. Maliyet kaydedilince uygunluk kontrolüne döndü. |

11/11 denemede kurulum tamamlandıktan sonra her bağlı sağlayıcı için ready_for_entitlement_check ve tek açık hesap kaydı doğrulandı. Bu değer veri çekiminin başladığını göstermez. Faz 2 otomasyonu, ortak DB, canlı servisler ve F grubunun tamamı çalıştırılmadı.

**Destek.** Bekleme nedeni ortak. Eksik adımı Settings üzerinden kontrol edin. Meta hesap seçimi, Google hesap ve Merchant seçimi, Klaviyo hesap ve maliyet adımlarına bakın. Kurulum tamamlandığı halde 23514 sürüyorsa hatadaki kısıt adını ve ilgili ortamda migration uygulanma durumunu kontrol edin.

**Ek kontroller.** Yerel işlem klasörü D01-F-QUEUE-1 içinde proof dizininde 11 kayıt, queue.log ve suite.log. 37/37 Node testi geçti, atlanan yok. OAuth ve ham kayıt korumaları, migration takip kontrolü ve git diff --cached --check geçti. İzole PostgreSQL kapatıldı.

## Adım 3 · Kurulum sonundaki Products kontrolü · 27 Aralık 2026

Yerel ürün commit’i 028bbd18aad5aa7be94e38d1e548d5bc4c25c190. İlk denetim sonuçları korunmuştur. Bağımsız tekrar ve canlı kabul yapılmadı.

**Neden ve etki.** Settings açıldıktan sonra Shopify Products kaldırılırsa başlangıçtaki izin bilgisi eskir. Hesap seçimi, Reporting Account ve Klaviyo ilk maliyet gönderimi bu izni tekrar okumadan ilerleyebiliyordu. F03.6 yalnız açık Merchant seçimini kapsıyordu. Google tek hesap ve otomatik Merchant yolunda bu adım ekranda görünmeyebilir.

**Çözüm.** _admin.settings.tsx içinde mevcut providerProductAccess sorgusu hesap ve Reporting Account seçimi için her iki işlem yolunda ve complete_klaviyo öncesinde çalışır. İzin yoksa veya doğrulanamazsa kurulum kaydı durur. Merchant kontrolü, bağlantıyı kesme, mevcut maliyeti güncelleme ve yetki kapsamları değişmedi. Shopify currentAppInstallation kaynağı 27 Aralık 2026 tarihinde kontrol edildi. https://shopify.dev/docs/api/admin-graphql/latest/queries/currentAppInstallation

**Yerel tekrar.** D01-F-V1 ortamında PostgreSQL 17.11, 176 migration, zamanlama kapalı, dış HTTP sentetik. İlk araç önceki 175 dosyayı beklediği için kurulumda durdu. Ayrı klasörde sayı 176 olarak doğrulandı. Güncel Settings dosyasıyla tests/fixtures/d01-f-products-setup.mjs common.mjs yanında çalıştırıldı. D01-F-PRODUCTS-3b dizininde f3.log, proof, base.log, route.log, suite.log ve types.log tutuldu.

| Kimlik | Sonuç |
|---|---|
| F03.5 | Meta tek ve üç hesap. Hesap seçimi ve çoklu hesapta Reporting Account gönderiminde izinsiz kayıt engellendi. İzin geri gelince devam etti. |
| F03.6 | Google tek hesap otomatik Merchant ve üç hesap açık Merchant. Hesap, Reporting Account ve Merchant adımlarında izin kaldırıldığında kayıt engellendi. İzin geri gelince devam etti. |
| F03.7 | Klaviyo ilk maliyeti izin yokken kaydedilmedi. İzin geri gelince tamamlandı. |

5/5 kurulumda engellenen adım öncesi ve sonrası sağlayıcı durumu aynı kaldı. Üç sağlayıcıda Products yokken Disconnect başarılı. İzin okuma hatası ayrıca Settings işlem testinde simüle edildi. 10 işlem yolu için hem eksik izin hem okuma hatasında sağlayıcı çalışma nesnesi oluşturulmadı. Destek için önce Shopify Products durumunu doğrulayın, sonra yarım kalan adımı yeniden gönderin.

**Test kaydı.** Eski Klaviyo tutar doğrulama testinde Products izni tanımlı değildi. İzinli kurulum tanımlanarak geçersiz tutar ve sıfır tutar beklentileri korundu. Settings ve maliyet testleri 81/82. Anayasa testleri 19/19. İki koruma kontrolü, React Router typegen, tsc --noEmit ve git diff --cached --check geçti. İzole veritabanı kapatıldı.

**Ayrı açık bulgu.** tests/permission-settings.test.js içindeki “actual Settings action authenticates before reading form or constructing provider runtimes” testi hem 4314c441 hem bu sürümde başarısız. Kimlik doğrulama Response dışında bir hata verdiğinde Settings hata yakalayıcısı Klaviyo maliyet durum sorgusunu ayırt etmek için formu okuyor. Test formun okunmamasını istiyor. Bu sonuç yetkisiz kayıt yapıldığını göstermiyor. Bu adımda kimlik doğrulama ve hata yönetimi değiştirilmedi.

### Adım 3 ek bulgu · Form okuma ve E10.10 · 27 Aralık 2026

Yerel ürün commit’i 2725f3ce583e8eb8822f1e7f291909c2a4c24e19. Bir önceki bölümdeki form okuma hatası yerelde giderildi. Bağımsız tekrar ve Shopify Admin görsel kabulü yapılmadı.

**Neden ve etki.** 30791f171 ile gelen hata yakalayıcısı oturum sorgusu kesildiğinde Klaviyo Check status isteğini ayırmak için Settings formunu okumayı başlatıyordu. Bu davranış dört bağlantının ortak yolunu etkiliyordu. Önceki test yetkisiz veri yazımını göstermedi.

**Düzeltme.** Shopify kimliği doğrulanmadan hata alınırsa Settings formu ayrıştırılmaz. Shopify Response yanıtları korunur. Check status düğmesi POST hedefinde ?check_klaviyo_spend=1 taşır. Bu işaret yalnızca hesap verisi içermeyen doğrulanamadı yanıtını seçebilir. Yetki sağlamaz. Doğrulama sonrasında başlamış form okuması varsa aynı sonuç kullanılır. Eski, işaretsiz sekmede oturum sorgusu baştan kesilirse genel hataya gidilir. Destek için Settings yeniden açılıp güncel maliyet doğrulanmalı, kaydı kontrol etmeden tutar tekrar gönderilmemelidir.

**Yerel kontrol.** Shopify Products, Meta, Google Ads ve Klaviyo girişlerinde doğrulama başarısızken form okuma ve sağlayıcı oluşturma sayıları sıfır. Sahte işaretli güncelleme veri vermedi. Shopify 401 aynen iletildi. Önceki başarısız test dahil 98/98 uygulama testi ve 19/19 anayasa testi geçti. OAuth ve ham kayıt korumaları, React Router typegen, tsc --noEmit ve git diff --cached --check geçti.

**E10.10 tekrarı.** D01-E-V2 status.mjs yerel kopyası, güncel Settings dosyası, Check status isteğinde düğmenin gönderdiği sorgu parametresi ve 176 migration ile çalıştı. PostgreSQL 17.11 izole, dış HTTP sentetik. Her iki durumda da 90 USD yerine 120 USD kaydedildi. Yazma yanıtı gelmeyince eski tutar gizlendi. statuslost ilk kontrolde 120 USD gösterdi. statusblind bağlantı kesikken iki tutarı da gizleyip Check status seçeneğini korudu, bağlantı dönünce 120 USD gösterdi. Her iki durumda da kontrol öncesi ve sonrası K.periods birebir aynı, yalnız 90 ve 120 kayıtları var. Yerel D01-F-E1010-1 dizininde proof/statuslost.json, proof/statusblind.json, route.log, suite.log ve types.log bulunur. İzole sunucu kapatıldı. Ortak veritabanı ve canlı sağlayıcı işlemi yok.

## Adım 4 · Meta F02.8 ve F02.9 · 27 Aralık 2026

Yerel ürün commit’i 8924f8a3495f8b148b202e3ed4acf84ba90ec707. F02.6 ve F02.7 açık. İlk denetim sonuçları korunmuştur.

**Kök neden ve etki.** Settings yüklenirken mevcut Meta bağlantısının debug_token sorgusu geçici servis veya kota hatası verince META_GRAPH_REQUEST_FAILED ortak hata görünümüne düşüyordu. Veritabanında bağlantı korunmasına rağmen kullanıcı Resume setup görüyordu.

**Çözüm.** Yalnız Settings yükleyicisi settingsDisplayOnly seçeneğini etkinleştirir. Mevcut bağlantı ve kayıtlı token kontrolleri sonrasında geçici servis veya kota hatası mevcut sınıflandırıcı ile tanınırsa kayıtlı hesap gösterilir. İzin, oturum ve token hataları için bu yol kullanılmaz. Bekleyen kurulum ve genel inspect işlemi aynı hatalarda durmaya devam eder. OAuth izinleri, kota, veri çekimi ve yeniden deneme davranışı değiştirilmedi.

**Yerel tekrar.** D01-F-V1 access.mjs yalnız F02.8 ve F02.9 için güncel iki ürün dosyasıyla çalıştırıldı. İzole PostgreSQL 17.11, 176 migration, zamanlama kapalı, dış HTTP sentetik. Her iki durumda da bir Insights çağrısı META_REPORTING_REQUEST_FAILED ile durdu. İki ayrı Settings yüklemesinin her birinde bir debug_token çağrısı yapıldı. Her iki yüklemede de Connected, üç reklam hesabı ve önceki Reporting Account korundu. Öncesi ve sonrası Meta, Google ve Klaviyo bağlantı kayıtları birebir eşleşti.

| Kimlik | Sentetik yanıt | Yerel sonuç |
|---|---|---|
| F02.8 | HTTP 503, Meta 2 | Geçti |
| F02.9 | HTTP 429, Meta 4 | Geçti |

**Destek.** Connected bağlantının kayıtlı olduğunu gösterir. İlgili günün verisinin başarıyla çekildiğini göstermez. Geçici kesinti veya kota için kullanıcıya yeni kurulum yaptırmayın. Günün veri durumunu ayrıca kontrol edin.

378 uygulama ve 19 anayasa testi geçti. İki koruma kontrolü, typegen, tsc --noEmit ve git diff --cached --check geçti. Yerel D01-F-META-4 klasöründe proof/F02.8.json, proof/F02.9.json, tests.log, suite.log ve types.log bulunur. İzole sunucu kapatıldı. Bağımsız tekrar, gerçek Shopify Admin ekran kabulü, canlı hizmet ve ortak veritabanı işlemi yapılmadı.

27 Aralık 2026 kaynakları [Meta hata kodları](https://developers.facebook.com/docs/graph-api/guides/error-handling/) ve [kota kuralları](https://developers.facebook.com/docs/graph-api/overview/rate-limiting/).

### Adım 4 · Meta F02.7 · 27 Aralık 2026

Yerel ürün commit’i 211342307463cd2a5b05c5cb6d65e89567576e0c. Bu değişiklik mevcut Meta bağlantısının Settings kontrolüne aittir. F02.6 hesap erişimi, ortak veritabanı ve günlük refresh kuralları değişmedi.

**Kök neden ve etki.** Geçerli debug_token yanıtında zorunlu izin eksikse doğrulayıcı OAUTH_IDENTITY_SCOPE_NOT_GRANTED üretiyordu. Eksik iznin adı ve yeniden yetkilendirme eylemi kartta gösterilmiyordu. Kullanıcı yalnız Resume setup görüyordu.

**Çözüm.** AdsTable zorunlu izin listesinden doğrulanmış eksikler gösterilir. Reauthorization required ve Missing Meta permissions metni ile Reconnect Meta düğmesi mevcut Shopify bileşenlerini kullanır. Düğme mevcut açıklamayı açar. Kullanıcı onayından ve pencerenin kapanmasından sonra mevcut Products kontrolü ve Meta OAuth akışı çalışır. İzin listesi değişmez. İlk bağlantıda rerequest eklenmez. Yalnız yeniden izin talebinde auth_type=rerequest gönderilir. Kaydedilmiş bağlantı tek başına otomatik silinmez.

**İzole PostgreSQL 17.11, 176 migration, sentetik HTTP.** D01-F-V1 kopyasında tests/fixtures/d01-f-meta-reauthorization.mjs common.mjs yanına alınarak çalıştırıldı. Her denemede ayrı mağaza kurulumu, Shopify Products, Meta, Google Ads ve Klaviyo bağlantıları kullanıldı. Insights reddedildi. Sonraki Settings sorgusunda Meta güncel izinleri bildirdi. Kullanıcı onayı simüle edildi. OAuth dönüşünde yeni yetki kaydı ve aynı Reporting Account doğrulandı.

| Kaldırılan izin | Settings | Yeniden izin verildikten sonra |
|---|---|---|
| ads_read | İzin adı ve Reconnect Meta | Connected |
| catalog_management | İzin adı ve Reconnect Meta | Connected |
| business_management | İzin adı ve Reconnect Meta | Connected |

**İlk denetimin ayrı sonucu.** access.mjs F02.7 genel 403 yanıtını hem Insights hem debug_token için gönderiyor. İzin listesi alınamıyor. META_GRAPH_REQUEST_FAILED ve Resume setup devam ediyor. Bu deneme eksik iznin gösterildiği başarılı bir test olarak sayılmadı. 403 tek başına reklam hesabının kaybedildiğini veya belirli bir iznin kaldırıldığını kanıtlamaz. Destekte izin listesi doğrulanmadan belirli bir izin veya hesap değişikliği önerilmemeli. İlk senaryonun değerlendirmesi bağımsız tekrarda ayrı tutulmalı.

F02.8 ve F02.9 tekrar geçti. 416 uygulama ve 19 koruma testi, iki anayasa kontrolü, typegen, tsc --noEmit ve git diff --cached --check geçti. Yerel D01-F-META-7 klasöründe proof/F02.7*.json, proof/F02.8.json, proof/F02.9.json, f7.log, access.log, tests.log, suite.log ve types.log bulunur. İzole sunucu kapatıldı. Bağımsız tekrar ve canlı Shopify masaüstü/mobil kabulü yapılmadı.

27 Aralık 2026 kontrolü · [Meta izin listesi](https://developers.facebook.com/docs/graph-api/reference/debug_token/) · [Meta yeniden izin isteme](https://developers.facebook.com/docs/facebook-login/guides/advanced/manual-flow/) · [Shopify düğme](https://shopify.dev/docs/api/app-home/latest/web-components/actions/button)

### F02.6 ve F02.7 · Meta refresh durdurma kaydı · 27 Aralık 2026

**Kapsam ve durum.** İlk adım yerelde doğrulandı. İki senaryo açık. Ürün dalı codex/d01-eo07a-integration, yerel commit ded245a0ba21db47e87e102116f31017e990d1da. Bu belge ürün değişikliğini yayımlamaz.

**Kök neden ve kullanıcı etkisi.** meta-raw-server.server.js, record_refresh_work_stop yanıtını denetlemiyor, kayıt hatalarını sessizce geçiyordu. Kaynak hatası kapanışın doğrulanamadığı bilgisini de örtebiliyordu. İş hâlâ yer tutarken durmuş sanılabilirdi.

**Çözüm.** Kaydın kabul edildiği ve işin paused veya blocked olduğu doğrulanırsa yer tutulmadığı bildirilir. uncertain kaydında sonuç unconfirmed kalır ve rezervasyon korunur. Ret, eksik yanıt, revizyon okuma hatası ve kayıp yanıtta closure_unconfirmed döner. Otomatik tekrar yapılmaz. Kaynak sonuçları datasets içinde korunur. Genel 403 belirli bir iznin veya hesap erişiminin kaybı olarak yorumlanmaz.

**Yerel doğrulama.** Meta ve SQL yanıtları kontrollü test verisidir. Gerçek uygulama işleyicisinde ilk koşuda 9 yeni test başarısız, 32 mevcut test başarılıydı. Düzeltmeden sonra 41/41 geçti. 403, 429, state_changed, claim_not_current, account_held, kayıp yanıt, revizyon okunamaması, boş yanıt ve uncertain ayrı ayrı denendi. Her birinde tek Insights çağrısı, kaynak ve Dataset yazımı yok. Komut: node --test tests/d01-meta-stop-receipt.test.js tests/meta-raw-datasets-permission.test.js tests/d01-f-daily-products.test.js. İlk koruma kontrolünde zorunlu görsel kabul şartı eksikti. Eklenince ham kayıt sözleşmesinin OAuth özeti de güncellendi. İki koruma kontrolü, 19/19 sözleşme testi ve git diff --cached --check geçti. Yerel kayıtlar D01-F-META-STOP-1/suite.log ve guards.log.

**Destek ve devam.** closure_unconfirmed halinde işin kapandığını varsaymayın. Aktif bağlantı ve hesapla eşleşen durdurma kaydını PostgreSQL üzerinden okuma, Settings ve bağımsız tekrar henüz doğrulanmadı. Google ve Klaviyo raw-server stop fonksiyonlarında da yanıt kontrolü bulunmuyor. Bu gözlem bu iki sağlayıcıda sınanmadı ve kodları değiştirilmedi. Canlı işlem, ortak veritabanı, CI, merge ve yayın yok.

### F02.6 ve F02.7 · Meta erişim durdurma kaydını okuma · 27 Aralık 2026

**İkinci adım yerelde geçti.** Ürün dalı codex/d01-eo07a-integration, yerel commit edc5e17daaca66db71317eb7981093030b2dd685. Settings henüz bu işlevi çağırmıyor. İki senaryo açık.

**Kök neden ve etki.** İş emrinin durma gerekçesini etkin hesap seçimine bağlayan dar bir okuma yolu yoktu. Yalnız hesap numarasına bakmak eski bağlantının uyarısını yeni seçime taşıyabilirdi.

**Çözüm.** 20261227133000_d01_meta_permission_stop.sql, integrations.has_meta_permission_stop ile yalnız doğru veya yanlış döndürür. Etkin mağaza, kurulum, bağlantı sürümü, Reporting Account ve seçim kaydı, iş emri ve çalıştırma numarası eşleşmelidir. Yalnız çözümlenmemiş paused / provider_permission_denied sayılır. Çalışma rolüne tablo erişimi açılmadı. 403 belirli bir iznin eksik olduğunu tek başına göstermez. SQL hatası durumunda erişimin sağlıklı olduğu varsayılmamalı.

**Kanıt.** İzole PostgreSQL 17.11, 176 önceki migration üzerine yeni migration. D01-F-V1 ortamında tests/fixtures/d01-f-meta-permission-stop.mjs çalıştı. Shopify kurulumu, Meta, Google ve Klaviyo bağlantıları sentetik HTTP ile hazırlandı. İş emri ve bağlama satırları testte oluşturuldu. Gerçek record_refresh_work_stop ve adstable_runtime rolündeki SQL okuması sınandı. İlk durumda ve kota hatasında false, erişim reddinde true. Sekiz kimlik parametresi ayrı ayrı değiştirildiğinde, kayıt çözümlendiğinde, çalıştırma veya bağlantı sürümü değiştiğinde false. Uygulamanın hesap seçimiyle A → B → A dönüşünde önceki uyarı görünmedi. Beş rolün yalnız adstable_runtime olanında çalıştırma yetkisi gözlendi. İzole sunucu kapatıldı. D01-F-META-STOP-2/proof/stop.log ve guards.log. Migration takip kaydı, iki anayasa kontrolü, 32/32 koruma ve migration testi, git diff --cached --check geçti.

**Sınır.** Eski durdurma kaydını silme veya yeni refresh başlatma denenmedi. Sıradaki bağlantı Settings. Canlı işlem, ortak veritabanı, CI, merge ve yayın yok. [PostgreSQL 17 işlev yetkileri](https://www.postgresql.org/docs/17/sql-createfunction.html) 27 Aralık 2026 tarihinde kontrol edildi.

### F02.6 ve F02.7 · Meta Settings bağlantısı · 27 Aralık 2026

**Üçüncü adım yerelde geçti.** Ürün dalı codex/d01-eo07a-integration, yerel commit 9ecbb8b1dfc6346998f6b14d1726ebb60b23d99c. Bu belge ürün değişikliğini yayımlamaz.

**Kök neden ve etki.** Settings, Meta izin incelemesi başarılı olsa bile günlük refresh sırasında durdurulan Reporting Account bilgisini okumuyordu. İzin incelemesinin kendisi genel 403 verdiğinde yalnız kuruluma devam seçeneği görünüyordu.

**Çözüm ve destek yönlendirmesi.** Etkin bağlantı, sürüm ve hesapla eşleşen seçimi ve durdurma kaydını aynı SQL anında oku. Erişim reddiyle durduysa Refresh paused göster ve Reporting Account ile Meta izinlerini kontrol ettir. İzin sorgusu da 403 dönerse erişim kontrolünün reddedildiğini bildir. Belirli bir izni veya hesabı kayıp ilan etme. Eksik izin doğrulanmışsa adı ve Reconnect Meta eylemi korunur. SQL kontrolü sonuçsuzsa Refresh status unavailable göster ve Settings’i yeniden yüklemeyi öner. Yeni kapsam veya otomatik yetkilendirme yok.

**Doğrulama.** İzole PostgreSQL 17.11, 177 migration, gerçek Settings loader ve sunucuda oluşturulan ekran metni, sentetik HTTP. D01-F-V1 ortamında tests/fixtures/d01-f-meta-stop-settings.mjs ile ilk durum, durdurma kaydı, genel 403, hesap değiştirme, aynı hesaba dönüş ve okuma yetkisinin izole testte kaldırılması geçti. tests/fixtures/d01-f-meta-reauthorization.mjs ile ads_read, catalog_management, business_management ayrı ayrı eksiltilip geri verildi. İlk TypeScript kontrolünde database türü unknown olduğu için hata alındı. Sorgu arayüzü ve sonuç biçimi kontrolü eklendi. Son kodla iki prova, 457/457 uygulama testi, 19/19 koruma testi, iki anayasa kontrolü, react-router typegen, tsc --noEmit ve git diff --cached --check geçti. D01-F-META-STOP-3/proof/ui.log, proof/reauth.log, suite.log, guards.log ve types.log. İzole sunucu kapatıldı. [Shopify durum rozeti](https://shopify.dev/docs/apps/build/app-home/migrate-from-polaris-react/badge) 27 Aralık 2026 tarihinde kontrol edildi.

**Kalan doğrulama.** Test iş emri ile bağlamasını hazırlayıp record_refresh_work_stop çağırdı. Günlük Meta işinin kendi oluşturduğu durdurma kaydından Settings’e kadar kesintisiz tekrar ve bağımsız kabul yapılmadı. F02.6 ve F02.7 bu nedenle kapatılmadı. Canlı ekran, ortak DB, CI, merge ve yayın yok.

### F02.6 ve F02.7 · Günlük Meta işinden Settings’e bağımsız tekrar · 27 Aralık 2026

**F02.6 kısmi, F02.7 başarısız.** Ürün kodu 9ecbb8b1dfc6346998f6b14d1726ebb60b23d99c. Yeni ürün kodu veya SQL değişikliği yapılmadı. 177 migration, izole PostgreSQL 17.11, sentetik HTTP. İş emri ve durdurma kaydını günlük Meta çalıştırıcısı oluşturdu. Settings verisi aynı veritabanından okundu, sunucuda oluşturulan metin incelendi. Canlı mağaza, gerçek sağlayıcı erişimi ve tarayıcı kabulü yok.

| Koşul | Günlük iş ve durdurma | Settings | Karar |
|---|---|---|---|
| F02.6 · Insights 403, izin listesi tam | paused, provider_permission_denied | Refresh paused, Reporting Account ve izinleri kontrol et | Erişim reddi geçti. Reklam hesabı listeden çıkarılmadı. Gerçek hesap kaybı ve seçim düzeltmesi sınanmadı. |
| F02.7 · Insights 403 ardından Settings kontrolünde ads_read eksik | paused, provider_permission_denied | İzin adı ve Reconnect Meta | Bu sıra geçti |
| Genel 403 · Insights ve ardından Settings izin kontrolü reddedildi | paused, provider_permission_denied | Erişim kontrolü uyarısı, Resume setup, belirli izin iddiası yok | Geçti |
| F02.7 · İlk izin kontrolünde ads_read eksik | running, uncertain, request_outcome_unknown | ads_read ve Reconnect Meta | Başarısız |
| F02.7 · İlk izin kontrolünde catalog_management eksik | running, uncertain, request_outcome_unknown | catalog_management ve Reconnect Meta | Başarısız |
| F02.7 · İlk izin kontrolünde business_management eksik | running, uncertain, request_outcome_unknown | business_management ve Reconnect Meta | Başarısız |

**Bağımsızlık ve sınır.** Denetçi ilk dört koşulu ayrı kopyayla tekrar çalıştırdı ve aynı sonuçları gördü. Son iki izin ayrıca ana çalışmada sınandı. İlk izin kontrolü başarısız olduğunda Insights çağrısı sıfır, diğerlerinde bir. Hiçbirinde ham kayıt, Dataset yazımı veya teslim olmadı. Başarısız tekrarda ilk durdurma beklentisinde test durdu, Settings metni o kontrolden önce alındı. Ayrı üç izin tekrarında metin ve Reconnect Meta varlığı hata kontrolünden önce kaydedildi. Bu ekran gözlemleri iş emri hatasını kapatmaz.

**Neden ve destek.** oauth-permission-profile.server.js:84 doğrulanmış eksik izni OAUTH_IDENTITY_SCOPE_NOT_GRANTED ile bildiriyor. meta-raw-datasets.server.js:100–106 bu kodu ayırmayıp capture_unconfirmed üretiyor. meta-raw-server.server.js:152 bu sonucu request_outcome_unknown yapıyor. PostgreSQL belirsiz sonuçta rezervasyonu koruyor. Veri çekilmediği halde iş sürüyor görünebilir. Bu durumda kullanıcıya işin güvenle kapandığını söylemeyin. Öneri yalnız doğrulanmış eksik izni provider_permission_denied olarak sınıflandırmak. Bozuk yanıt, zaman aşımı ve gerçek belirsizlikte mevcut korumayı sürdürmek. Uygulanmadı.

**Tekrar kaydı.** D01-F-META-STOP-4 altında build-flow.mjs, stop-daily.mjs, daily-scope.mjs, independent.mjs. D01-F-V1 work ve flow düzenekleri aynı Shopify kimlik özeti ve sentetik Meta yetkisiyle birleştirildi. İlk hazırlıkta dosya adı nedeniyle iki kez havuz kapanışı, mağaza özeti ve sentetik token uyuşmazlığı düzeltildi. Bu hazırlıklar kabul sayılmadı. node --require ./guard.cjs stop-daily.mjs ile account, missing, both, revoked ayrı çalıştırıldı. daily-scope.mjs üç izin adıyla ayrı çalıştırıldı. proof/daily-stop-*.json, proof/daily-scope-*.json, proof/independent-*.json ve izin bazlı loglar yereldedir. İzole sunucu kapatıldı.

### F02.7 ve F02.6 · Düzeltme ve bağımsız tekrar · 27 Aralık 2026

**Sonuç.** F02.7 ve F02.6 için tanımlı davranışlar yerelde doğrulandı. Bağımsız tekrar 4/4. Hesap listesinde eski kayıt görünmeye devam ediyor. Yerel ürün commit’i 4e35cb633fe3eb8fcac49a91eae79a897fcef964. Ortak DB, canlı sağlayıcı, yayın, CI ve merge yok.

**F02.7 · Neden, kullanıcı etkisi ve çözüm.** Günlük Meta işinde izin kontrolü eksik kapsamı kesin olarak bildirdiğinde genel hata sınıflandırması işi running bırakıyordu. Settings eksik izni gösterse bile rezervasyon korunuyordu. meta-raw-datasets.server.js artık yalnız OAuthPermissionProfileError türü, OAUTH_IDENTITY_SCOPE_NOT_GRANTED kodu ve dolu missingScopes listesi birlikte varsa provider_permission_denied üretir. Eksik/bozuk yanıt, zaman aşımı ve dış isteğin sonucu doğrulanamadığında önceki koruma sürer. tests/d01-meta-stop-receipt.test.js içindeki üç yeni test önce başarısız oldu, düzeltme sonrası dosyada 12/12 geçti.

| İlk kontrolde kaldırılan izin | Insights | İş ve durdurma | Settings | Bağımsız tekrar |
|---|---:|---|---|---|
| ads_read | 0 | paused, paused | ads_read ve Reconnect Meta | Geçti |
| catalog_management | 0 | paused, paused | catalog_management ve Reconnect Meta | Geçti |
| business_management | 0 | paused, paused | business_management ve Reconnect Meta | Geçti |

**F02.6 · Hesap değişikliği.** Başlangıçta tek mağazaya bağlı iki sentetik hesap vardı. Seçili act_123 Meta yanıt listesinden çıkarıldı. İlk Insights isteği 403 döndürdü. İş emri ve durdurma kaydı paused oldu. Settings Reporting Account ve izinlerin kontrol edilmesini istedi. change_reporting sırasında Meta listesinde yalnız act_99000555 döndü. Bu hesap doğrulandı, tek etkin seçim olarak kaydedildi ve Settings'te eski durdurma uyarısı kalktı. Eski iş paused kaldı. Bağımsız tekrar geçti. Bu davranış mevcut hesap değiştirme akışıyla sağlandı.

**Destek notu ve açık gözlem.** Settings, Meta'da kaybolan act_123 hesabını kayıtlı hesaplar arasında göstermeyi sürdürüyor. Bu liste güncel erişim garantisi vermiyor. Erişim hatası tek başına otomatik hesap silme nedeni sayılmadı. Seçili hesabı değiştirmek ile eski hesabı kaldırmak farklı işlemler. Otomatik temizleme yapılmadı. Yeni hesapta sonraki refresh, gerçek tarayıcı ve canlı yeniden yetkilendirme bu doğrulamaya dahil değildi.

**Tekrar ve kanıt.** İzole PostgreSQL 17.11, 177 migration ve sentetik HTTP. Günlük iş kendi durdurma kaydını oluşturdu. Settings sunucuda oluşturuldu. D01-F-META-STOP-5 dizininde node --require ./guard.cjs daily-scope.mjs ile her izin ayrı, account-loss.mjs ile iki hesaptan tek erişilebilir hesaba geçiş, stop-daily.mjs ile account, missing, both çalıştı. Son üçünde bir Insights 403 sonrası doğru uyarılar korundu. Yedi koşuda ham veri, Dataset yazımı ve teslim yok. proof/daily-scope-*.json, proof/daily-stop-*.json, proof/independent-scope-*.json, proof/independent-stop-lost-account.json, suite.log ve guards.log yerel kanıtlar. Uygulama testleri 460/460, koruma testleri 19/19, OAuth ve ham kayıt kontrolleri ile git diff --cached --check geçti. Sınanan okuyucu ve commit içeriği karşılaştırıldı. İzole sunucu kapatıldı.

### F02.6 · Hesap değişikliğinin ardından Settings ve sonraki günlük iş · 27 Aralık 2026

**İnceleme, ürün değişikliği yok.** Yerel 4e35cb633fe3eb8fcac49a91eae79a897fcef964. İzole PostgreSQL 17.11, 177 migration, sentetik HTTP. D01-F-META-STOP-6. Önceki doğrulamanın kapsamı durdurma ve seçimdir. Yeni hesabın veri çektiği sonucuna varılamaz.

**Kayıtlı hesaplar.** meta-oauth-runtime.server.js:388–411 seçim sırasında Meta listesinden hedef hesabı doğruluyor. 20261009130713_eo03c_connection_account_authority.sql:466–498 seçimi değiştiriyor, kaybolan hesabı devre dışı bırakmıyor. İki kayıt active kaldı. Settings bu yerel listeyi gösteriyor. Eski act_123 yeniden seçilmek istendiğinde Meta yalnız act_99000555 döndürdü. İşlem kind=unknown ile sonuçlandı, veritabanında act_99000555 tek etkin Reporting Account olarak korundu. Kullanıcının doğrulanamayan hesabı ayırt edememesi açık. Eski kayıt silinmedi. Kanıt proof/reselect.log.

**Yeni hesaba geçiş.** Kuyruğun yeni hesabı gördüğü, eski durdurma kaydının yeni hesaba aktarılmadığı doğrulandı. Seçimden hemen sonra not_due nedeniyle aday oluşmadı, zorlanan günlük çalıştırma authority_required verdi. Bu tek başına erişim kaybı kanıtı değildir. Sonraki günün davranışını ayırmak için ayrı izole takvim provalarında seçim başlangıcı ve eski bağın sonu 25 Aralık 10:00 UTC olarak kuruldu, 26 Aralık işi çağrıldı. Gerçek takvim beklenmedi, cron çalıştırılmadı.

- İlk hesabın çalışma bütçesiyle yeni hesap pending oldu ancak admission_waiting nedeniyle iş açılmadı. Kanıt proof/next.log ve proof/cal.log.
- İki hesaba da baştan iş bütçesi ayrıldığında yeni iş açıldı. Meta kota kaydı hâlâ act_123 için tanımlıydı. Shopify Partner kontrolü sonrası operations.load_refresh_quota_context eşleşmedi. Yeni iş configuration_missing ile durdu. Meta çağrısı, veri yazımı ve teslim yok. Eski hesabın kotası kullanılmadı. Kanıt proof/budget.log ve proof/budget-lost-account.json.

**Bağımlılık.** [D02 · C07.42](D02-REFRESH.md#kota) kapsamında hesap değişiminden sonra yeni hesabın iş bütçesi, kota kaydı ve rotaları elle müdahale olmadan hazırlanmalı. Yeni hesapla ilk uygun günlük işin tamamlanması ayrıca doğrulanmalı. Bu, kota miktarının az olduğu anlamına gelmiyor. Canlı mağaza, gerçek ekran ve ortak DB kullanılmadı. İzole sunucu kapatıldı.

### F02.6 · Meta Reporting Account listesinde Access lost · 27 Aralık 2026

**Yerel ürün değişikliği.** 6f29aac6b5785bfca89ff05d0830f82b4c7ab505. Önceki bağımsız tekrardan sonraki ek düzenlemedir. Bu sürüm için bağımsız denetim ve canlı görsel kabul yapılmadı.

**Neden ve etki.** Settings kayıtlı hesap listesini gösteriyordu. Meta erişimi kaybedilen hesap seçilebilir görünüyordu ve kaydetme reddi genel bir belirsizlik mesajına dönüşüyordu.

**Çözüm.** Kullanıcı Meta Reporting Account seçicisini açınca mevcut izin ve sayfalı hesap keşfi akışı çalışır. Normal Settings yüklemesinde yeni envanter sorgusu yoktur. Bağlantı ve seçim tekrar kontrol edilir. Başarıyla okunan listede olmayan kayıtlar Access lost metniyle görünür, seçim kontrolüne alınmaz. Seçilebilir hesap yoksa kaydetme kapalıdır. Liste doğrulanamazsa hesap kaybı iddia edilmez ve seçim açılmaz. Kaydetmede yeniden doğrulama korunur. Bu sırada erişim kaybedilmişse kullanıcıya mevcut seçimin değişmediği bildirilir. Erişim geri gelince liste yeniden açıldığında etiket kalkar. Kayıtlar silinmez, hesap otomatik değiştirilmez.

**Destek.** Kullanıcı Reporting Account üzerinden erişebildiği bir hesabı seçebilir veya erişimi Meta'da düzelterek listeyi yeniden açabilir. Bağlantı kaydetme başarılı olsa bile yeni hesabın ilk günlük işi için [D02 kota bağımlılığı](D02-REFRESH.md#kota) açıktır.

**Doğrulama.** İzole PostgreSQL 17.11, 177 migration ve sentetik HTTP. tests/fixtures/d01-f-meta-reporting-access.mjs ile üç hesap, bir erişim kaybı, seçim değişikliği, eski hesaba kaydetme reddi, tüm hesaplara erişim kaybı, geri dönüş ve genel 403 sınandı. D01-F-META-STOP-7/lost-list.mjs ile günlük refresh'in 403 sonrası durması, önce ve sonra liste kontrolü, kalan hesaba geçiş ve erişimin geri gelmesi geçti. Modal işaretlemesi ve kullanıcı işlemleri ayrı bileşen testleriyle doğrulandı. 469/469 uygulama, 19/19 koruma testi, iki anayasa kontrolü, typegen, tsc --noEmit ve git diff --cached --check geçti. Yerel proof/reporting.log, proof/daily.log, suite.log, guards.log, types.log. İzole sunucu kapatıldı. Yeni izin, ortak DB, canlı çağrı, CI, merge veya yayın yok.

27 Aralık 2026 kontrolü · [Meta hesap erişimi](https://developers.facebook.com/docs/business-management-apis/business-asset-management/guides/ad-accounts/) · [Shopify seçenek listesi](https://shopify.dev/docs/apps/build/app-home/migrate-from-polaris-react/option-list)

### F02.6 · Son hesap seçimi değişikliğinin bağımsız tekrarı · 27 Aralık 2026

**Faz 1 yerel teknik kabulü geçti.** Denetçi 6f29aac6b5785bfca89ff05d0830f82b4c7ab505 arşivinde önceki sonuçlar paylaşılmadan çalıştı. Değişen 11 dosyanın içeriği kontrol edildi. İzole PostgreSQL 17.11, 177 migration, sentetik HTTP. Ürün kodu değişmedi.

- Seçili act_123 için tek Insights 403 sonrası iş ve durdurma kaydı paused, neden provider_permission_denied. Ham kayıt ve teslim yok. Bağlantı ve iki kayıtlı hesap korundu. Otomatik seçim olmadı.
- Erişimi kaybedilen hesap Access lost metniyle görünür, seçilemez. Seçilebilir hesap yoksa Save selection kapalı. Kullanıcı eylemini temsil eden act_99000555 seçimi kaydedildi. Eski kayıt korunarak uyarı kalktı. Erişim geri gelince kayıp etiketi kalktı.
- Genel 403 ile hesap kontrolü tamamlanamadığında hesaplar kayıp olarak işaretlenmedi ve seçim ekranı açılmadı.
- Ayrı zamanlama provasında aynı PostgreSQL oturumunda liste açılırken act_99000555 erişilebilirdi. Kaydetmeden önce sentetik Meta listesinden kaldırıldı. Sunucu kaydı metaAccessError=lost ile reddetti. Mevcut act_99000444 değişmedi. Liste yeniden açıldığında yalnız act_99000555 kayıp işaretlendi. React hook testinde ret yanıtı başarı olarak uygulanmadı ve uyarı gösterildi.

**Kanıt.** Üç PostgreSQL provası ve 46/46 Node testi geçti. D01-F-META-STOP-8 yerel kayıtları f026-fixture.log, f026-list.log, f026-node.log, f026-mid-save.mjs, f026-mid-save.log, proof/F026_MetaMidSave.json, proof/F02_MetaReportingAccess.json ve proof/daily-stop-lost-account.json. PostgreSQL kapatıldı. Bileşenler statik çıktı ve benzetilmiş React/fetcher ortamında sınandı. Canlı Meta ve Shopify görsel kabulü yapılmadı. Seçim sonrası yeni hesabın ilk günlük işinin tamamlanması [D02 · C07.42](D02-REFRESH.md#kota) kapsamında açık.

### F02.8 ve F02.9 · Bağımsız doğrulama · 27 Aralık 2026

**Faz 1 kabulü.** Her iki kimliğin ölçütü Connected durumunun korunmasıdır. İkisi de geçti. Bu sonuç günlük işin başarıyla bitmesi veya otomatik toparlanma anlamına gelmez. Önceki Settings bulgusu güncel ürün sürümünde tekrarlanmadı. 4. adımın F02.6–9 bağlantı kontrolleri bağımsız yerel tekrardan geçti.

Bağımsız denetçi ürün commit’i 6f29aac6b5785bfca89ff05d0830f82b4c7ab505 arşivinde izole PostgreSQL 17.11, 177 migration ve sentetik HTTP ile çalıştı. Her durum için kayıtlı hesaplar ve Reporting Account değişmedi. İki Settings yüklemesinde de Connected korundu. Günlük iş ayrı sınandı. Durum başına bir Insights çağrısı, sıfır tekrar, ham kayıt, eşleme, Dataset yazımı ve teslim.

| Kimlik | Sentetik Meta yanıtı | Günlük iş gözlemi | Faz 1 |
|---|---|---|---|
| F02.8 | 503, kod 2 | provider_http_error → unconfirmed. Durdurma request_outcome_unknown / uncertain. İş running, rezervasyon korundu. | Connected geçti |
| F02.9 | 429, kod 4 | provider_throttled → stopped. Durdurma ve iş paused. Rezervasyon korunmadı. | Connected geçti |

**Açık bulgu ve destek.** Meta 503 yanıtı alınmasına rağmen meta-raw-server.server.js yalnız provider_permission_denied ve provider_throttled nedenlerini ayrı tutuyor, kalanları request_outcome_unknown olarak kaydediyor. 503 sonrası sonraki iş ve güvenli kapanış doğrulanmadı. [D02 §2](D02-REFRESH.md) altında Google ve Klaviyo ile birlikte incelenecek. 429 sonrasında otomatik devam da bu testin kapsamında yok. Kullanıcıdan yeniden bağlantı istemeyin. Connected günlük verinin geldiğini göstermez.

**Kanıt.** D01-F-META-META89-AUDIT yerel dizini. node --require ./guard.cjs access.mjs '^F02[.](8|9)$' ve daily89.mjs. proof/F02.8.json, proof/F02.9.json, proof/daily-stop-F02.8.json, proof/daily-stop-F02.9.json, proof/independent89.json. İzole sunucu kapatıldı. Ürün değişikliği, canlı Meta, gerçek Shopify görsel kabulü, ortak DB, CI, merge veya yayın yok.

## F02.11 · Google yenileme yetkisinin reddi · 27 Aralık 2026

**Kök neden ve etki.** İlk denetimde Google rapor okuyucusu token reddini döndürdü ancak bağlantı durumunu güncellemedi. Günlük iş ise HTTP 400 yanıtını genel hata olarak ele alıyordu. Kullanıcı veri gelmediği halde Connected görüyordu.

**Çözüm.** Yerel ürün commit’i ffeffad454457b11a2e0d08d0bce6d447dedd8bd. Yalnız token uç noktasının refresh_token isteğine HTTP 400 invalid_grant yanıtı yeniden yetkilendirme gerektirir. Mevcut bağlantı ve sürüm kontrolüyle durum kaydedilir. Settings üzerinde Reconnect Google Ads sunulur. Hesap seçimini değiştirmeyin. Bu yanıt tek başına kullanıcının yetkiyi bizzat kaldırdığını kanıtlamaz.

**Yerel doğrulama.** PostgreSQL 17.11, 177 migration, pg_cron zamanlaması hariç, sentetik HTTP. İlk günlük provada erişim süresine 100 saniye kalmıştı. Yenileme çağrısı çıkmadı, üç sentetik ham paket yazıldı ve test başarısız oldu. İzole yeni kurulumda süresi dolmuş anahtar ve token kota rotası kullanıldı. Rapor okuyucusu ve günlük iş ayrı ayrı tek yenileme reddinden sonra Settings üzerinde yeniden bağlantı istedi. Meta ve Klaviyo kartları bağlı kaldı. Günlük iş paused, durdurma kaydı blocked / reauthorization_required. Reklam hesapları ve Reporting Account değişmedi. Ham kayıt, eşleme, Dataset veya gönderim yok.

**Geçici hata.** Yenileme HTTP 503 döndüğünde Connected korundu. Veri yazılmadı. İş running, kayıt uncertain kaldı. Güvenli kapanış ve sonraki iş [D02 §2](D02-REFRESH.md) kapsamında açık. Başarılı token yenileme [D02 §4](D02-REFRESH.md) kapsamındadır.

**Kanıt.** D01-F-GOOGLE-F0211-1798382018192, proof/F02_11_reporting.json, proof/daily-stop-invalid.json, proof/daily-stop-temp.json. D01 F yerel test ortamında tests/fixtures/d01-f-google-reconnect-reporting.mjs ve d01-f-google-reconnect-daily.mjs invalid / temp. 177 regresyon ve koruma testi geçti. TypeScript ve iki koruma kaydının değişen yolları doğrulandı. Bağımsız denetçi kodu ve kanıtı inceledi, testi yeniden çalıştırmadı. Gerçek Shopify görsel kabulü, yeniden OAuth tamamlama, canlı işlem, ürün dalı gönderimi, CI ve merge yok.

## F02.12 · Google Ads Reporting Account erişimi · 27 Aralık 2026

**Kök neden ve etki.** Rapor okuyucusu hatayı çağırana döndürüyordu. Günlük iş HTTP 401 ve 403 için genel durma kaydı bırakıyordu. Settings bu kaydı hesaba bağlayamıyor, kullanıcı veri çekiminin neden durduğunu göremiyordu.

**Çözüm.** Yerel ürün commit’i 79c375d5786294843ae6feb5a044848d686945d9. Google Ads Search isteğinde 403 PERMISSION_DENIED ayrıntısızsa veya yalnız USER_PERMISSION_DENIED bildiriyorsa mevcut Reporting Account için erişim kontrolü istenir. Bu yanıt iznin kim tarafından kaldırıldığını kanıtlamaz. Kullanıcı Google Ads erişimini kontrol edebilir veya Reporting Account üzerinden erişebildiği bir hesabı seçebilir. Otomatik hesap değişimi veya OAuth iptali yok. Uyarı mağaza, kurulum, bağlantı, yetki kaydı, hesap ve etkin seçimle sınırlıdır. Aynı hesapta Merchant değişikliği uyarıyı düşürmez. Başka hesaba geçişte eski uyarı taşınmaz.

**Yerel gözlem.** İlk Ads sorgusuna izin verilmediğinde bir istekten sonra iş ve durma kaydı paused oldu. Ham kayıt, Dataset, Shopify teslimi yok. Üç hesaplı rapor okumasında Google Türkiye erişimi düzeldiğinde uyarı kalktı. Yeniden reddedildiğinde uyarı geri geldi. Kullanıcı Google Europe seçtiğinde sonraki rapor sorguları yalnız o hesaba gitti. Yeni hesapta tam günlük iş bu son kontrolün kapsamı dışında. Meta ve Klaviyo bağlantıları korundu.

**Merchant ayrımı.** Merchant ürün isteğine verilen 403, Reporting Account uyarısı üretmedi. Öncesinde iki Ads ham paketi, 20 sayfa yazıldı. İş paused, sonuç unconfirmed. Dataset ve teslim yok. Merchant erişim mesajı F02.14’te ayrıca değerlendirilecek. F02.11 kalıcı ve geçici hata kontrolleri tekrar geçti.

**Kanıt.** D01-F-GOOGLE-F0212-1798382899381. İzole PostgreSQL 17.11, 178 migration, pg_cron zamanlaması hariç. Dış yanıtlar sentetik. D01 F ortamında tests/fixtures/d01-f-google-access-reporting.mjs ve d01-f-google-access-daily.mjs ads / merchant. proof/F02_12_reporting.json, proof/daily-stop-ads.json, proof/daily-stop-merchant.json. Bağımsız denetçi kodu ve kanıtları inceledi, ayrı test koşusu yapmadı. 178 test, TypeScript ve iki koruma kaydı kontrolü geçti. Ekrandaki yerel durum birleştirmesi için ek regresyon testi uygulandı. Gerçek Shopify arayüzü, ortak DB, ürün dalı gönderimi, CI, merge ve yayın yok.

### F02.13 — Seçilen Merchant bağlantısının kaldırılması · 27 Aralık 2026

**Neden ve etki.** Google Ads bağlantı listesinin tamamında seçili Merchant 99 bulunmadığında uyarı kaydedilse de iş running kalıyordu. Kullanıcı seçimini düzeltse bile önceki iş yeni çalışmayı engelleyebilirdi.

**Yerel düzeltme.** d4b8fda01ae63c4529cd2f77b24a93365aeb6b58. Kesinleşmiş merchant_target_not_linked sonucu mevcut authority_check_failed_after_request yoluyla işi duraklatıyor. İşin bırakıldığı ancak paused makbuzuyla bildiriliyor. Belirsiz sonuçlar ve SQL değişmedi.

**Doğrulama.** İzole PostgreSQL 17.11, 178 migration, pg_cron zamanlaması hariç. Google yanıtları sentetik. Her iki çalışmada tek bağlantı sorgusundan sonra iş paused oldu. Ham kayıt, eşleme, Dataset ve Shopify gönderimi başlamadı. OAuth ve Reporting Account 123 korundu. Settings sunucu çıktısında uyarı tekrar görüldü.

- Yalnız 97 bağlıyken otomatik geçiş olmadı. Kullanıcı 97’yi seçince uyarı kalktı.
- Liste boşken seçim merchant_missing döndürdü. Eski seçim korundu. 97 bağlanıp elle seçilince uyarı kalktı.

**İlk denemeler.** baseline.log eski running davranışını gösterdi. İlk Settings provasında sentetik hesap ağacı 9900011111, iş hesabı 123 olduğu için seçim reddedildi. Aynı hesapla tekrar geçti. Boş liste ilk denemesinde Google çağrısından önce commit_refresh_preflight sırasında PostgreSQL zaman aşımı oluştu. Süre değiştirilmeden tek başına tekrar geçti. Süre incelemesi Faz 2 kapsamında.

**Kanıt ve sınır.** D01-F-GOOGLE-F0213-1798383655575 içinde replace2.log, empty.log, empty2.log ve proof/daily-stop-{replacement,empty}.json. 178 yerel test geçti. Bağımsız denetçi kodu ve alternatif Merchant bulunan prova kanıtını inceledi, testleri ayrıca çalıştırmadı. 97 ile sonraki refresh ve canlı ekran sınanmadı. Ortak DB, CI ve yayın işlemi yapılmadı.

### F02.14 — Merchant ürün okuma erişimi · 27 Aralık 2026

**Etki ve kök neden.** Ürün listeleme 403 aldığında günlük iş duruyor ancak eski SQL ve Settings yalnız bağlantı ve kota uyarılarını tanıyordu. Kullanıcı hangi erişimi düzelteceğini göremiyordu.

**Yerel değişiklik.** ed45d4b93864dab76f46a520058990b9b078fdc8. Ürün isteğine özel 403 uyarısı, doğrulanmış duraklama sonrası mevcut seçimde saklanıyor. SQL izinleri değişmedi. F02.12 ve F02.14 migration takip kayıtları yerel hazırlık olarak eklendi. Takip ve iki koruma denetimi geçti.

**Deneme kayıtları.** İlk birim testinde taklit duraklama makbuzunda state yoktu. İzole PostgreSQL paused döndürünce taklit bu sonuca uyarlandı. İlk izole başlatmada eksik samples klasörü tamamlandı. 192 yerel test geçti. İzole PostgreSQL 17.11, 179 migration, pg_cron zamanlaması hariç. D01-F-GOOGLE-F0214-1798384967076 altında merchant-final.log, ads-final.log, proof/daily-stop-merchant.json ve proof/daily-stop-ads.json. Sağlayıcı yanıtları sentetik. Merchant 99 ürün isteği bir kez reddedildi. İki Ads ham paketi ve 20 sayfa korundu. Eşleme, Dataset ve teslim yok. Settings sunucu çıktısında tekrar açılışta uyarı görüldü. Reporting Account 123, bağlantı ve Merchant korundu. Ads reddi ayrı uyarı verdi.

**Açık kalan yeniden başlatma.** Birim testinde yeni bir işe izin verilince başarılı ürün okuması uyarıyı temizliyor. Aynı hesapta izole tekrar başarısız oldu (recovery.log, authority_required). Duraklatılmış hesap ön kontrolde eleniyor. resolveStop uygulamadan çağrılmıyor. İş durdurma nedeni Reporting Account ile ortak olduğu için yalnız neden üzerinden kaldırılmamalı. Yeniden başlatma kodu değişmedi. Bu deneme 192 teste dahil değil. Canlı işlem, ortak veritabanı ve yayın yok.

### F02.14 — Check status ile erişimi doğrulama ve sonraki iş · 27 Aralık 2026

**Neden ve kullanıcı etkisi.** Merchant ürün isteğindeki 403 hem iş emrini hem Google bağlantısının kota kaydını durduruyordu. Kullanıcı Google tarafında yetkiyi geri verse bile yeni iş ürün okuyamıyordu. Önceki açık yeniden başlatma denemesi aşağıdaki yerel sürümle tekrarlandı.

**Yerel ürün değişikliği.** fa921af80f9f8b41001bc6966605e3ee62775856. 20261227190000 migration’ı Merchant seçimini iş, fence, durma sürümü ve ilgili kota işleminin durma zamanı ile eşler. Koordinatör iş duraklamasını ve uyarıyı birlikte kaydeder. Settings’te Check status mevcut bağlantı ve hesap doğrulamasını, bir adet pageSize=1 ürün isteğini ve bağlantının tekrar okunmasını kullanır. Erişim onaylanınca yalnız aynı duraklama ve ilgili işlem engeli kaldırılır. Reporting Account engeli, başka bağlantı hatası veya eski seçim bu yolla açılmaz. Eski, eşleme bilgisi taşımayan duraklamalar otomatik açılmaz. Düğme yeni bir iş başlatmaz.

**Deneme geçmişi.** D01-F-GOOGLE-F0214R-1798385666332 altında rec1.log eski iş numarasının tekrar kabul edilmediğini, rec2.log yeni işte kota engelini gösterdi. Kota düzeltmesi sonrası D01-F-GOOGLE-F0214R-1798385666332B altında rec3.log ürün okumasının döndüğünü, Shopify ürün yanıtı olmayan provada validation_failed_after_request oluştuğunu gösterdi. Bu denemenin ürün sorgusu kontrolü geçtiği halde Dataset yazımı başarısızdı. Sentetik Shopify ürün ve varyant yanıtı eklendi. rec4.log ve daha sıkı kontrollerle final1.log başarılı. İlk sonuçlar değiştirilmedi.

**İzole sonuç.** PostgreSQL 17.11, 180 migration, pg_cron zamanlaması hariç. Reporting Account 123, Merchant 99. İzin yokken Check status sonrasında uyarı ve duraklama korundu. İzin döndüğünde aynı seçimde uyarı kalktı, ilgili durma kaydı çözüldü. İki kontrolün her birinde tek ürün listeleme çağrısı yapıldı. Google kota harcama kayıtları aynı kaldı. Aynı gün için ayrıca başlatılan yeni iş completed oldu. Dört eşleme, iki performans ve iki satış kaydı doğrulandı. ads1.log ayrı Reporting Account reddinde Merchant kontrolüyle engelin kaldırılamadığını gösterdi. Kanıtlar proof/daily-stop-recovery.json ve proof/daily-stop-ads.json.

**Sınırlar.** 218 yerel test, migration kaydı, OAuth ve ham kayıt korumaları geçti. npm komutu bulunamadı, eşdeğer yerel React Router typegen ve TypeScript --noEmit doğrudan Node ile geçti. Settings sunucu çıktısı ve form işlemi sınandı. Google ve Shopify yanıtları sentetik, teslim işlevi simülasyondu. Canlı ekran, bağımsız tekrar, zamanlayıcı, ortak DB, CI, merge ve yayın kapsam dışı.

### F02.14 — Bağımsız doğrulama · 27 Aralık 2026

**Sonuç.** fa921af80f9f8b41001bc6966605e3ee62775856 üzerinde ayrı PostgreSQL 17.11 veritabanlarında 180 migration ile (pg_cron zamanlaması hariç) recovery ve ads denemeleri geçti. Denetçi sonuçları elde ettikten sonra yukarıdaki kayıtla karşılaştırdı. Engelleyici bulgu yok.

- Merchant 99 ürün isteği 403 alınca iş paused, dönüş unconfirmed oldu. İki ham paket ve 20 sayfa korundu. Eşleme, Dataset yazımı ve teslim yapılmadı. Settings yeniden okunduğunda uyarı vardı.
- Ret devam ederken Check status engeli korudu. İzin geri gelince ilgili duraklama ve kota engeli kalktı. Her kontrolde tek ürün listeleme çağrısı yapıldı. Mevcut Google kota harcama kayıtları değişmedi. Ayrı başlatılan yeni iş completed oldu. Dört eşleme, ikişer performans, satış ve PD kaydı görüldü.
- Ads 123 erişimi reddedildiğinde Merchant kontrolü PERMISSION_OPERATION_UNCONFIRMED döndürdü. Reporting Account uyarısı ve iş duraklaması korundu.

**Düşük önem.** Ürün isteği ayrımını Google okuyucusu ile koordinatör yapıyor. SQL işlem anahtarı, durma zamanı, bağlantı, seçim ve iş sürümünü denetliyor. İsteğin ürün listeleme yoluna ait olduğunu ayrıca doğrulamıyor. Eski seçim, eşzamanlı ikinci engel ve değişen sürüm korumaları yalnız koddan incelendi.

**Kapsam.** Settings sunucu çıktısı ve form işlemi çalıştırıldı. Tarayıcı tıklaması, canlı Google ve Shopify, gerçek teslim, tam rapor matrisi, CI ve zamanlayıcı sınanmadı. İzole sunucu kapandı. Yerel kanıtlar audit0214private/proof/daily-stop-recovery.json ve daily-stop-ads.json.

### F02.15 — Google Ads geçici hata ve sonraki iş · 27 Aralık 2026

**Sonuç.** F02.15 Connected koşulu geçti. Aynı gün için ayrıca başlatılan yeni iş başarısız oldu. [D02 §2](D02-REFRESH.md) açık. Ürün kodu değişmedi.

**Ortam ve karşılaştırma.** fa921af80f9f8b41001bc6966605e3ee62775856, izole PostgreSQL 17.11, 180 migration, pg_cron zamanlaması hariç. Dış ağ kapalı. Sentetik Shopify ve Google yanıtları, yerel teslim taklidi. 26 Aralık verisi, Reporting Account 123, Merchant 99. Hatasız koşu ayrı veritabanında tamamlandı. Dört eşleme, iki performans, iki satış ve iki PD kaydı görüldü. İlk denemede test aracı Settings başlangıcı yerine sayaç nesnesini okudu. Başlangıç kartına referans düzeltildi ve iki koşu temiz veritabanlarında tekrarlandı.

**Gözlem.** İlk Google Ads search çağrısında tek 503 UNAVAILABLE alındı. Uygulama stopped / provider_http_error döndürdü. Veritabanında durma kaydı request_outcome_unknown / uncertain, iş running ve hesap beklemede kaldı. İlgili kota işlemi rejected olarak durdu, bağlantının tamamı durmadı. Hata kaldırıldıktan sonra aynı hesap ve gün için yeni işlem kimliğiyle denendi. İkinci çalışma authority_required ile dış çağrıdan önce durdu. İki adımda da Connected, hesap ve Merchant seçimi korundu. Ham paket, eşleme, Dataset ve teslim yoktu.

**Neden ve etki.** google-raw-datasets.server.js HTTP hatasını tanıyor. google-raw-server.server.js:227 bu sonucu yanıtsız istekle aynı sınıfa gönderiyor. Ön kontrol, bekletilen hesabı çalışmaya almıyor. authority_required yeni bir izin kaybını kanıtlamıyor. Kullanıcı bağlantıyı açık görürken veri yenilenmeyebilir. Yerel kanıtlar D01-F-GOOGLE-F0215-1798387033529 altında F0215.mjs, normal-final.log, temp-final.log, proof/F02.15-normal.json ve proof/F02.15-temp.json. Canlı servis, tarayıcı ve zamanlayıcı sınanmadı.

### F02.16 — Google Ads kota aşımı · 27 Aralık 2026

**Sonuç.** Connected korundu, F02.16 geçti. Ek kontrol başarısız oldu. Kota penceresi sonrasında aynı hesap ve gün için yeni iş başlayamadı. [D02 §3](D02-REFRESH.md) açık. Ürün kodu değişmedi.

**Ortam.** fa921af80f9f8b41001bc6966605e3ee62775856, izole PostgreSQL 17.11, 180 migration, pg_cron zamanlaması hariç. Dış ağ kapalı, sentetik HTTP ve yerel teslim taklidi. 26 Aralık PMax ve Shopping, Reporting Account 123, Merchant 99. Hatasız koşu ayrı veritabanında tamamlandı. Dört eşleme, sekiz paket, 29 sayfa, ikişer performans, satış ve PD kaydı.

**Gözlem.** İlk Google Ads search çağrısında tek 429 RESOURCE_EXHAUSTED alındı. İş provider_throttled ile durdu. PostgreSQL paused / settled, hesap beklemede, kota işlemi rejected, domain_stop false. Settings bağlantısı, hesap ve Merchant korundu. Ham kayıt, eşleme, Dataset ve teslim oluşmadı. google-raw-server.server.js:120 durma sonucunu kullanmıyor. reservationMayExist true, rezervasyonun sürdüğünü kanıtlamıyor.

**Tekrar.** Yerel 60 saniye + 5 saniye gönderim payı dolduğunda etkin ve sonuçlanmamış kota kaydı sıfırdı. İlk tekrarda 60 saniyelik kuyruk kontrolü de eskidiğinden configuration_missing döndü. Temiz veritabanında aynı hata tekrarlandı. Sentetik hata kaldırıldı. Süreler ve engeller değiştirilmeden checkQueueFromAuthority çalıştırıldı. configured false değerinden true değerine döndü, aday sayısı sıfır kaldı. Yeni işlem authority_required ile durdu, dış çağrı sayısı sıfır. Aynı bağlantı korundu.

**Neden ve etki.** 20261020100851 provider_throttled için paused ve investigate belirliyor. 20261020131343 ön kontrolde bekletilen hesabı eliyor. Kota penceresinin dolması duraklamayı kaldırmadı. Kullanıcı Connected görürken veri yenilenmeyebilir. Yeni OAuth izni gerektiği gösterilmedi. D02 kapsamında güvenli yeniden başlatma değerlendirilecek. Canlı kota, tarayıcı ve zamanlayıcı sınanmadı. Yerel kanıtlar D01-F-GOOGLE-F0216-1798387421724 ve sonuna B eklenen tekrar klasöründe F0216.mjs, normal.log, quota.log ve proof/F02.16-*.json.

### F02.17 — Klaviyo erişim belirtecinin yenilenmesi · 27 Aralık 2026

**Sonuç.** Geçti. Erişim belirtecinin süresi dolduğunda bağlantı Connected kaldı ve günlük kaynak okuması tamamlandı. Kullanıcının yeniden bağlanması gerekmedi. Ürün kodu değişmedi.

**Ortam ve yöntem.** fa921af80f9f8b41001bc6966605e3ee62775856, izole PostgreSQL 17.11, 180 migration, pg_cron zamanlaması hariç. Dış ağ kapalı. [Klaviyo OAuth belgesi](https://developers.klaviyo.com/en/docs/set_up_oauth) 27 Aralık 2026 tarihinde kontrol edildi. Sentetik ilk yanıtta expires_in 80 saniye. Veritabanından okunan son geçerlilik anından 1214 ms sonra 26 Aralık kaynak okuması başlatıldı.

**Gözlem.** Tek yenileme isteğiyle yeni erişim ve yenileme belirteçleri saklandı. Metrikler, Campaign, Flow ve sipariş olayları yeni belirteçle okundu. Ürün satışlarının çözümlenmesi dahil beş adım completed. Aynı günün ikinci okuması dört çağrıda kayıtlı yeni erişim belirtecini kullandı. Yeniden yenileme yapılmadı. İki okumada da aynı bağlantı, AbC123 hesabı, izinler ve tek şifreli kimlik kaydı doğrulandı.

**Kontrol ayrıntısı.** İlk araçta cost false tüm nesnenin karşılaştırma sonucudur. Maliyet okuyucusu bağlantı sürümü ve credentialId alanlarını da döndürüyor. Sürüm 2’den 3’e çıktı, kimlik kaydı değişti. Üç ayrı PostgreSQL görüntüsündeki hesap ve maliyet satırlarının birebir karşılaştırması geçti. 90 USD, kayıt kimliği, tarih ve revizyon korundu. Yerel kanıtlar D01-F-KLAVIYO-F0217-1798387936114 altında F0217.mjs, audit.log ve proof/F02.17.json. Canlı servis, tarayıcı, zamanlayıcı, Dataset yazımı ve Shopify teslimi bu kontrolün dışında.

### F02.18 — Klaviyo yenileme yetkisinin kalıcı iptali · 27 Aralık 2026

**Sonuç.** Geçti. Günlük kaynak okuması durdu. Settings tekrar açıldığında da yeniden bağlantı istedi. Kullanıcı Reconnect Klaviyo ile yeniden yetki vermeli. Ürün kodunda değişiklik gerekmedi.

**Ortam ve neden.** fa921af80f9f8b41001bc6966605e3ee62775856, izole PostgreSQL 17.11, 180 migration, pg_cron zamanlaması hariç. Dış ağ kapalı. [Klaviyo OAuth belgesi](https://developers.klaviyo.com/en/docs/set_up_oauth) 27 Aralık 2026 tarihinde kontrol edildi. Başlangıç durumu connected. Sentetik belirtecin 80 saniyelik süresi dolduktan 1215 ms sonra günlük okuma başlatıldı. Tek yenileme isteğine simüle edilmiş HTTP 400 invalid_grant yanıtı verildi. Canlı yetki iptal edilmedi.

**Gözlem ve etki.** İlk işlem KLAVIYO_REAUTHORIZATION_REQUIRED ile durdu. Veritabanında reauthorization_required kaydedildi. Sonraki kaynak okuması CONNECTED_KLAVIYO_CONNECTION_REQUIRED ile dış çağrı yapmadan durdu. Her iki adımda Settings iki kez okundu ve dört okumada da reauthorization döndü. Bu durumun Reconnect Klaviyo eylemine bağlandığı _admin.settings.tsx içinde kontrol edildi. Maliyet dönemleri değişmedi.

**Sınır.** Yerel kaynak okuması ve Settings sunucu çıktısı kontrol edildi. Tarayıcıda görsel kabul, yeniden bağlanma, zamanlayıcı, Dataset yazımı ve Shopify teslimi sınanmadı. Yerel kanıtlar D01-F-KLAVIYO-F0218-1798388440737 altında F0218.mjs, audit.log ve proof/F02.18.json.

### F02.19 — Klaviyo hesap erişimi reddedildi · 27 Aralık 2026

**Sonuç.** F-ACCESS açık. Günlük kaynak okuması durdu, Settings erişim sorununu bildirmedi. Kullanıcı Connected görürken güncel veri alamayabilir. Ürün kodu değişmedi.

**Ortam ve yöntem.** fa921af80f9f8b41001bc6966605e3ee62775856, izole PostgreSQL 17.11, 180 migration, pg_cron hariç. Dış ağ kapalı. Shopify, Meta, Google ve Klaviyo bağlantıları yerelde hazırlandı. İlk Klaviyo okumasında beş adım tamamlandı. Önceki F02.19 ile aynı sentetik GET /api/metrics yanıtı kullanıldı (403 permission_denied, detail access). [Klaviyo hata belgesi](https://developers.klaviyo.com/en/docs/rate_limits_and_error_handling) 27 Aralık 2026 kontrolü. 403 tek başına hesap kaybı ile eksik işlem iznini ayırt ettirmez.

**Gözlem.** İlk ret ve sonraki doğrudan okuma birer metrik çağrısıyla failed / KLAVIYO_PERMISSION_DENIED döndü. Campaign, Flow ve olay çağrıları yapılmadı. Her ikisinde de bağlantı veritabanında connected kaldı. Settings ve tekrar açılışında Klaviyo kartı değişmedi, uyarı yoktu. 90 USD maliyet dönemi korundu. Meta ve Google kartları connected kaldı.

**Neden ve öneri.** klaviyo-reporting-authority.server.js:287–296 yalnız 401 için yeniden yetkilendirme durumunu kaydediyor. 403 hata kodu döndürüyor. _admin.settings.tsx:421–443 kayıtlı bağlantı durumunu gösteriyor. Erişim uyarısını ilgili bağlantıya bağlamak ve doğrulama sonrası kaldırmak değerlendirilmeli. F02.20 ile ayrımı kontrol edilmeli. Zamanlanmış yol klaviyo-raw-server.server.js:83,129 üzerinden ayrıca recordStop çağırabiliyor. Sonraki doğrudan okuma zamanlayıcının yeniden denediğini göstermez. İş emri, Dataset, Shopify teslimi, canlı servis ve tarayıcı bu provada sınanmadı. Yerel kanıtlar D01-F-KLAVIYO-F0219-1798388665621 altında F0219.mjs, audit.log ve proof/F02.19.json.

### F02.20 — Klaviyo zorunlu izin kaybı · 27 Aralık 2026

**Sonuç.** F-ACCESS açık. Güncel izin listesiyle yenileme kontrolü geçti. Yalnız 403 dönen kaynak okumasında F02.19 ile aynı uyarı eksikliği tekrarlandı. Ürün kodunda değişiklik yapılmadı.

**Ortam.** fa921af80f9f8b41001bc6966605e3ee62775856, izole PostgreSQL 17.11, 180 migration, pg_cron hariç. Ayrı veritabanlarında Shopify, Meta, Google ve Klaviyo yerelde bağlandı. Dış ağ kapalı. Her iki koşuda da önce aynı günün beş Klaviyo kaynak adımı tamamlandı. Maliyet dönemleri korundu.

**Yenileme.** İlk belirtecin süresinin dolmasından 1221 ms sonra sentetik yenileme yanıtında metrics:read eksikti. klaviyo-oauth-runtime.server.js zorunlu izinleri denetledi. KLAVIYO_REAUTHORIZATION_REQUIRED döndü. Veritabanında durum reauthorization_required oldu, önceki beş izin kaydı yeni yetki olarak kullanılmadı. Settings tekrar açıldığında da Reconnect Klaviyo gösterdi. Sonraki kaynak denemesinde dış çağrı yoktu.

**Yalnız 403.** V1 provasındaki gibi sağlayıcı taklidinin izin listesinden accounts:read çıkarıldı. Yeni liste uygulamaya gönderilmedi. İlk metrik isteğine 403 permission_denied verildi. Bu kurgu hangi iznin reddi tetiklediğini kanıtlamaz. İlk ve sonraki doğrudan okuma birer çağrıyla failed / KLAVIYO_PERMISSION_DENIED, publishable false döndü. Veritabanı ve yeniden açılan Settings connected kaldı. Kullanıcı kesintiyi göremiyor.

**Neden ve öneri.** klaviyo-reporting-authority.server.js:287–296, 403 için kalıcı yönlendirme oluşturmuyor. [Klaviyo hata belgesine](https://developers.klaviyo.com/en/docs/rate_limits_and_error_handling) göre 403 tek başına ret nedenini ayırt ettirmez (27 Aralık 2026). F02.19 ile ortak erişim uyarısı ve yeniden yetkilendirme yolu değerlendirilmeli. Yenilemedeki mevcut koruma sürmeli. Zamanlanmış iş, tarayıcı, canlı servis, Dataset ve teslim sınanmadı. Yerel kanıtlar D01-F-KLAVIYO-F0220-1798388665621 altında F0220.mjs, audit.log ve proof/F02.20-{refresh,403}.json.

### F02.19 ve F02.20 — Yerel düzeltme ve tekrar · 27 Aralık 2026

**Durum.** F-ACCESS için Klaviyo yerel kontrolleri geçti. İlk denetim sonuçları tarihsel olarak korundu. Bağımsız tekrar yapılmadı. Ürün kodu yerel 2051620409cb884d8fce5ae8215e44166612f207 kaydında.

**Neden ve etki.** Kaynak okuyucusu 403 reddini kalıcı duruma taşımıyordu. Günlük iş ayrıca duraklatılıyor ancak Settings Connected gösterebiliyordu. Kullanıcı veri kesintisini göremiyordu. 403 hangi iznin eksik olduğunu kanıtlamaz.

**Çözüm.** Kaynak okuyucusunda isteği yapan kimlik, günlük işte kurulum, hesap, seçim, bağlantı sürümü ve kimlik denetlenerek mevcut reauthorization_required durumu kullanıldı. Günlük işin provider_permission_denied sınıfı 401 ve 403 içerir. Settings mevcut Reconnect Klaviyo eylemini gösterir. Yeni izin veya SQL eklenmedi.

**Doğrulama.** İzole PostgreSQL 17.11, 180 migration, dış ağ kapalı, sentetik HTTP. Her provada önce normal akış tamamlandı. F02.19 erişim reddi, F02.20 izin reddi ve yenilemede eksik metrics:read ayrı çalıştırıldı. Üçünde de Settings tekrar açıldığında Reconnect Klaviyo görüldü. İkinci doğrudan okuma dış çağrı yapmadı. Maliyet dönemleri korundu, Meta ve Google kartları connected kaldı. Ayrı günlük iş normalde completed (3 paket, 23 sayfa, 9 satış ve 11 PD kaydı). İlk metrikte 403 alan iş paused, bağlantı reauthorization_required, paket ve Dataset satırı sıfır.

**Regresyon.** İlk turda 124/125 geçti. Sentetik SQL yeni durum yazımını tanımadı ve hata yolunda önceki paket makbuzu sonuçtan düştü. Teste geçiş doğrulaması eklendi, hata sonucunda paket bilgileri korundu. Son tur 125/125, atlanan yok. Geç aşama 403 makbuz testi ve iki koruma denetimi geçti. Yerel kanıtlar D01-F-KLAVIYO-FIX-1798389188528 altında F0219.mjs, F0220.mjs, dailyK.mjs, proof ve tests.log. Canlı servis, gerçek cron tetiklemesi, Shopify teslimi, tarayıcı kabulü ve yeniden bağlantı sonrası duraklamanın çözülmesi bu tekrarda sınanmadı.

### F02.19–20 — Aynı Klaviyo hesabına yeniden bağlantı · 27 Aralık 2026

**Sonuç.** Yeniden bağlantı geçti, günlük işin geri dönüşü başarısız. 2051620409cb884d8fce5ae8215e44166612f207 üzerinde ek kontrol. Önceki uyarı ve duruş doğrulaması geçerlidir. Geri dönüş açık. Ürün kodu değişmedi.

**Gözlem.** İzole PostgreSQL 17.11, 180 migration, sentetik HTTP. İlk günlük çalışmada metrik isteğine 403 verildi. İş provider_permission_denied ile paused, bağlantı sürüm 2 reauthorization_required oldu. Settings üzerinden OAuth dönüşü, aynı hesap seçimi ve maliyet adımı tamamlandı. account-123 yeniden connected oldu, sürüm 4, kartta 90 USD. Sentetik ret kaldırıldı. Eski durma kaydı değiştirilmeden kuyruk yetkili kaynaktan yenilendi. configured true, aday sayısı 0. Aynı gün ve hesap için güncel kimlik ve yeni işlem ID ile başlatılan iş ön kontrolde authority_required döndü. Dış çağrı 0, yeni iş kaydı yok, kuyruk held, eski iş paused, ham paket ve Dataset satırı 0.

**Neden ve etki.** 20261020100851_eo05a_refresh_stop_records.sql satır 60–64 aynı mağaza, kurulum, sağlayıcı ve hesap için paused kaydını engel sayıyor. Bağlantının sürüm değiştirmesi bu kaydı çözmedi. klaviyo-raw-server.server.js satır 94 aday bulamayınca duruyor. Kullanıcı Connected görüyor ancak veri yenilenmiyor.

**Öneri.** Yeniden yetkilendirme sonrası yalnız doğrulanan eski erişim duraklamasını çözme yolunu ve kota etkisini incele. Başka engelleri kaldırma. Aynı gün yeni işin Dataset yazımı ve kapanışı tamamlanana kadar açık tut. Gerçek cron, canlı servis ve tarayıcı sınanmadı. Yerel kanıtlar D01-F-KLAVIYO-RECONNECT-1798389745674 altında reconnect.mjs, r.log, proof/normal-klaviyo.json (dosya adı araç varsayılanı, ikinci iş sonucu next ve end alanlarında).

### F02.19–20 — Klaviyo erişim duraklaması ve kota düzeltmesi · 27 Aralık 2026

**Sonuç.** Yerel 83c5a2090a69c910554d9d21ddf84e463a028754. İki erişim engeli çözüldü. Aynı günün verisinin hemen yeniden çekilmesi açık. Sonraki iş Dataset yazımına ve kapanışa ulaşmadı.

**Neden ve etki.** 403 sonrasında hem iş duraklaması hem bağlantı düzeyindeki kota engeli kalıyordu. Kullanıcı aynı hesabı doğrulasa da kuyruk held durumundaydı. Yerel migration 20261227203000, reddedilen isteğin kesinleşmiş kota kaydını iş, sürüm, hesap ve bağlantı ile ilişkilendiriyor. Aynı hesabın başarılı seçiminde eşleşen duraklama ve kota engeli kaldırılıyor. Kanıtı bulunmayan önceki duraklamalar otomatik açılmıyor. Bağımsız engelleri koruma koşulları kodda var, ikinci eşzamanlı engel ayrıca sınanmadı.

**Doğrulama.** İzole PostgreSQL 17.11, 181 migration, pg_cron hariç. Dış ağ kapalı. 125/125 test geçti. 403, Settings yeniden bağlantısı, aynı hesap için yeni günlük iş. Duraklama resolved, held false, bağlantı kota engeli kalktı. Dört kota kaydı ve toplam 13 birim korundu. İlk provada kurulum UTC, yeniden bağlantı İstanbul idi. İlk UTC ölçüm sorgusu offset_ms değerini kolon sandı, kuyruk formülüyle düzeltilerek temiz veritabanında iki adım da UTC olarak tekrarlandı.

**Kalan engel.** 26 Aralık işi için 27 Aralık 16:54:58 UTC yeniden bağlantı anı yeni başlangıç oldu. 16:55:01 kontrolünde ilk uygun saat 17:06:19 UTC, not_due, aday 0. authority_required ile dış çağrıdan önce durdu. Bu saatten sonraki çalıştırma sınanmadı. 20261020120802 kuyruk saati ve Klaviyo kaynak günü uygunluğu ayrı kontroller. Önceki güne erişim kuralı değiştirilmedi. Canlı servis, CI, ortak DB, yayın yok. Yerel D01-F-KLAVIYO-R1-1798389745674 altında resume.mjs, utc2.mjs, tests.log, proof/utc-normal-klaviyo.json.

### F02.19–20 — Bağımsız yerel tekrar · 27 Aralık 2026

**Karar.** Erişim reddi, zorunlu izin kaybı, uyarı ve aynı hesapta erişim engelinin kaldırılması yerel bağımsız tekrardan geçti. F-ACCESS içindeki F02.19 ve F02.20 için son durum budur. Önceki başarısız koşular tarihsel kayıttır. F09 açık.

**Kanıt.** Ürün 83c5a209, izole PostgreSQL 17.11, 181 migration, pg_cron hariç, sentetik HTTP. Denetçi sonuçları karşılaştırmadan önce ayrı kaydetti. Normal günlük iş 3 paket, 23 sayfa, 9 satış ve 11 PD kaydıyla tamamlandı. Doğrudan okuma beş aileyi tamamladı. İki metrik reddi 403 verdi. Yenilemede metrics:read eksikken yalnız token isteği yapıldı. Üçünde de Settings yeniden açıldığında Reconnect Klaviyo görüldü, sonraki doğrudan okumada dış istek yoktu. Maliyet dönemleri korundu, Google ve Meta bağlı kaldı. 403 tek başına ret nedenlerini ayırt ettirmez.

**Günlük iş.** 403 sonrasında veri yazılmadı. Aynı UTC hesabı yeniden doğrulanınca engel resolved, hesap held false, bağlantı kotası serbest. Dört kota kaydının tüm alanları ve 13 birim korundu. Eski iş paused kaldı. Bağımsız diğer engellerin korunması yalnız koddan incelendi. Yeni günlük iş, zamanlama, Conversions hücreleri, Shopify teslimi, tarayıcı ve canlı sağlayıcı bu denetimin dışında. Yerel kanıt F021920-independent-83c5a209/independent.json ve proof/utc-denied-klaviyo.json.

### F02.21 ve F02.25 — Klaviyo geçici API hatası · 27 Aralık 2026

**F02.21 geçti.** Metrik isteğinde HTTP 503 alınınca Settings iki okumada da Connected gösterdi. Aynı hesap, bağlantı sürümü ve 90 USD maliyet korundu. Yeni OAuth gerekmedi.

**F02.25 Klaviyo günlük işinde başarısız.** Hata kaldırıldığında doğrudan okuyucu beş veri grubunu tekrar aldı. Önceki okuyucu sonucu günlük işin toparlandığını göstermiyor. Normal günlük kontrol tamamlandı. Ayrı veritabanında aynı günün günlük işine 503 verildiğinde hiçbir paket yazılmadı. Hata kaldırıldıktan sonra aynı hesap ve gün için yeni denemede aday sayısı 0, sonuç authority_required, dış istek sayısı 0 oldu. Kullanıcı Connected görse de veri güncellenmedi.

**Neden.** app/lib/refresh/klaviyo-raw-datasets.server.js:90 yanıtı provider_http_error olarak tanıyor. klaviyo-raw-server.server.js:132 iş durdurulurken bunu request_outcome_unknown olarak iletiyor. PostgreSQL kaydında iş running, durma durumu uncertain ve kuyruk held kaldı. İlgili kota işlemi rejected, domain_stop false. Kota işleminin tek başına engel oluşturduğu gösterilmedi.

**İşlem.** Ürün kodu değişmedi. [D02 madde 2](D02-REFRESH.md) kapsamında yanıt alınan 503 ile sonucu bilinmeyen isteği ayırıp sonraki günlük işi tekrar doğrulayın. F02.25 günlük kabulü açık.

**Ortam.** 83c5a2090a69c910554d9d21ddf84e463a028754, 26 Aralık veri günü, izole PostgreSQL 17.11, sentetik HTTP yanıtları ve yerel gönderim. Günlük iş elle tetiklendi. Zamanlayıcı ve canlı servisler çalıştırılmadı.


### F02.22 — Klaviyo kota aşımı · 27 Aralık 2026

**Geçti.** Normal okumada beş veri grubu tamamlandı. Sentetik GET /api/metrics yanıtı HTTP 429 ve Retry-After 60 saniye olduğunda doğrudan okuyucu veri yayımlamadan durdu. Settings iki okumada Connected kaldı ve önceki ekran metni değişmedi.

**Günlük iş.** Aynı bağlantı sürümü, seçili account-123 ve 90 USD korundu. İş provider_throttled gerekçesiyle paused, çağrı settled, kuyruk held oldu. Bu çalışmada metrik isteği yalnız bir kez yapıldı. Paket yazılmadı. 503 denemesinden farklı olarak iş running kalmadı. Kullanıcıdan bağlantıyı yenilemesi istenmedi. Kod değişikliği gerekmedi.

**Sınır.** 83c5a2090a69c910554d9d21ddf84e463a028754, izole PostgreSQL 17.11, 181 migration, yerel HTTP yanıtları. İlk günlük prova eksik örnek dosyası nedeniyle başlamadı. Mevcut örnekler kopyalanıp yeniden çalıştırıldı. Zamanlayıcı, 60 saniyenin tamamı ve kota açılınca otomatik devam bu testte sınanmadı. [Klaviyo kota belgesi](https://developers.klaviyo.com/en/docs/rate_limits_and_error_handling).


### F02.23 — Settings art arda beş kez açıldı · 27 Aralık 2026

**Sonuç açık.** Tek mağaza, Products ve Orders izinleri, üç bağlı sağlayıcı ve aynı kullanıcıyla kurulum tamamlandıktan sonra her açılış için sayaç farkı alındı. Beşinde de üç kart Connected kaldı. Google Ads ve Klaviyo sıfır istek yaptı. Meta her seferinde bir debug_token çağrısı yaptı. Shopify tarafında 10 mağaza kimliği, 5 abonelik ve 5 izin okuması gözlendi.

**Neden ve etki.** _admin.settings.tsx:349 ve meta-oauth-runtime.server.js:179 bağlı hesapta görüntüleme için de geçerlilik ve izin kontrolü yapıyor. EO-04b token kabulünde bu kontrolü istiyor. Her sayfa açılışında tekrarlanması gerektiği doğrulanmadı. _admin.tsx ile Settings’in shopify-route-authority.server.js üzerinden çağırdığı okuyucu aynı açılışta ayrı ayrı mağaza kimliğini okuyor. Ortak kurulum kaydı bu iki GraphQL okumasını tekilleştirmiyor. Bu istekler ekran yükünü artırıyor. Canlı gecikme ve kota etkisi ölçülmedi.

**Karar bekleyen işlem.** Aynı açılıştaki Shopify kimlik okumasının aynı doğrulanmış oturum ve istek kapsamında paylaşılmasını ve Meta için görüntüleme ile işlem öncesi doğrulamayı ayrı değerlendirin. Mevcut izin kaybı ve oturum güvenliği kontrolleri değişmedi. Ürün koduna müdahale edilmedi.

**Tekrar koşulu.** 83c5a2090a69c910554d9d21ddf84e463a028754, izole PostgreSQL 17.11, sentetik API yanıtları. Her turda üst sayfa ve Settings sunucu yükleyicileri aynı istek bağlamında paralel çalıştı. Sonuç sunucuda oluşturulan görünümü kapsar. Canlı tarayıcı ve kullanıcı etkileşimi sınanmadı.


### F02.23 — Shopify mükerrer kimlik okuması · 27 Aralık 2026

**Yerel düzeltme b32f2acc1ca3bf5269ff835eed282c5329e35041.** Üst sayfa ve Settings oturum doğrulamasını ayrı yürütür. Aynı istek bağlamı, mağaza, kullanıcı ve oturum için kimlik sorgusu paylaşılır. Kullanıcı bilgisi veya bağlam yoksa paylaşım yapılmaz. Sonraki istekte yeniden okunur.

**Doğrulama.** İzole PostgreSQL ve sentetik HTTP ile beş açılışta kimlik okuması 10’dan 5’e, ölçülen Shopify çağrıları 20’den 15’e indi. Abonelik ve izin okumaları beşer kez sürdü. Tüm kartlar Connected kaldı. Google Ads ve Klaviyo sıfır, Meta beş debug_token isteği yaptı. 14 yerel test ve iki koruma kontrolü geçti. Ürün dalı yerel. Meta değerlendirmesi açık, F02.23 bütünü kapanmadı.

### F02.23 — Meta doğrulamasını koruma kararı · 27 Aralık 2026

**Faz 1 kararı.** Fırat, bağlı Meta identity_v1 hesabında Settings açılırken yapılan debug_token sorgusunun korunmasını onayladı. Beş açılışta beş çağrı beklenir. Bu bir AdsTable ürün kararıdır. Shopify kimlik okumasındaki tekrar yerelde giderildi. İlk ölçüm tarihsel olarak korundu.

**Gerekçe.** F02.5 için yerel son geçerlilik tarihinden önce geçersizleşen token fark edilmelidir. F02.7 için kullanıcı kaldırılan iznin adını ve yeniden bağlantı talebini görmelidir. Settings’in okuduğu refresh durdurma bilgisi yalnızca duraklama durumunu bildirir. Eksik iznin adını vermez. Meta kodu değişmedi. Önceki yerel ölçüm ve kod incelemesi esas alındı. Bu kararda yeni bağımsız test yapılmadı. Faz 2 maliyet incelemesi D02 §3’te.

### F02.24 — İlk testin kapsamı · 27 Aralık 2026

İlk rapordaki başarılı sonuç doğrudan kaynak okumaları içindir. D01-F-V1-f4042399/access.mjs ve proof/F02.24_M.json, F02.24_G.json, F02.24_K.json incelendi. Her seferinde bir sağlayıcı reddedildi, diğer iki okuyucu veri alabildi. Aynı mağazanın ortak günlük kuyruğunda diğer iki işin Dataset yazımı, geri okuması ve kapanışı bu üç kayıtta sınanmadı. Günlük iş düzeyinde sonuç açık. Yeni bir kod hatası saptanmadı.


### F02.24 — Aynı mağazanın günlük işlerinde erişim kaybı · 27 Aralık 2026

**Yerel sonuç geçti.** Ürün sürümü b32f2acc1ca3bf5269ff835eed282c5329e35041. Veri günü 26 Aralık 2026. İzole PostgreSQL 17.11, 181 migration, her koşul için temiz veritabanı. Her koşulda tek Shopify kurulumuna üç sağlayıcı bağlandı. Products izni açık kaldı. Koordinatörün ortak kuyruğunda önce üç aday görüldü. Erişimi reddedilen sağlayıcı ilk çalıştı. Sonraki her işten önce kuyruk ve adaylar tekrar okundu. Durdurma kaydı elle kaldırılmadı.

| İlk ret | Meta | Google Ads | Klaviyo | Hesap engeli |
|---|---|---|---|---|
| Yok | completed | completed | completed | Yok |
| Meta Insights 403 | paused | completed | completed | Yalnız Meta |
| Google Ads search 403 USER_PERMISSION_DENIED | completed | paused | completed | Yalnız Google Ads |
| Klaviyo metrics 403 | completed | completed | paused | Yalnız Klaviyo |

**Etki.** Üç ret de provider_permission_denied üretti. Reddedilen hesap için ham paket ve Dataset satırı oluşmadı. Diğer iki hesap her seferinde bağlı kaldı ve günlük verileri güncellendi. Klaviyo reddinde hesap ineligible, Meta ve Google reddinde ilgili hesap held göründü. Her üçünde de yalnız reddedilen hesabın engel kontrolü true döndü. Ürün kodunda düzeltme gerekmedi.

**Geri okuma.** Normal çalışmadaki üç iş ve retlerden sonraki altı iş için Dataset sonucu ile SQL geri okuması consumed, kapanış işlevi true, iş emri completed döndü. Her koşulun sonunda da normal çalışmayla karşılaştırıldı. Sağlıklı sağlayıcıların günlük kayıt sayıları Meta 2, Google Ads 2, Klaviyo 11 idi. Ürün performansı ve ürün satışı tablolarında sırasıyla Meta 3/0, Google Ads 2/2, Klaviyo 0/9 satır vardı. Ürün ve kanal kimlikleri, gün, tıklama, gösterim, harcama, satış adedi, tutarı ve rolü mevcut satırlarda referansla eşleşti. Bu sayılar test verisinin satır sayılarıdır.

**Kapsam.** Günlük çalıştırıcılar sırayla elle başlatıldı. Shopify ve sağlayıcı HTTP yanıtları sentetikti, teslim yerel olarak taklit edildi. Cron, eşzamanlı çalıştırma ve canlı rapor sınanmadı. Yerel prova D01-F-F0224-1798394614745 altında run24.mjs, setup24.mjs, verify24.cjs, products24.cjs ve proof klasöründeki 12 çalışma kaydıyla yapıldı.

### F02.25 — 503 sonrasında aynı günün yeni günlük işi · 27 Aralık 2026

**Günlük iş başarısız, 0/3.** İlk ölçümdeki başarı yalnız kaynak okuyucusuna aittir. F02.24 normal kontrolü aynı yerel sürümde üç işin tamamlandığını gösterdi. Burada her sağlayıcı için temiz bir veritabanında aynı mağazaya üç bağlantı kuruldu. Önce üçü de kuyruktaydı. Bir sağlayıcıya tek HTTP 503 verildi. Hata kaldırıldı, aynı hesap ve gün için yeni işlem kimliğiyle kuyruk ve günlük iş tekrar çalıştırıldı. Manuel kilit kaldırma ve yeniden yetkilendirme yapılmadı.

| 503 verilen istek | İlk iş sonucu | İkinci deneme | Dış istek | Dataset satırı |
|---|---|---|---:|---:|
| Meta Insights | unconfirmed | authority_required | 0 | 0 |
| Google Ads search | stopped | authority_required | 0 | 0 |
| Klaviyo metrics | stopped | authority_required | 0 | 0 |

**Neden ve etki.** Üçünde de provider_http_error sonrasında request_outcome_unknown / uncertain kaydı oluştu. Veritabanında ilk iş running kaldı. İlgili hesap held olduğundan yeni aday listesinde yalnız diğer iki sağlayıcı vardı. Bağlantı connected kaldığı halde günlük veri gelmedi. Bu sonuç yeni OAuth gerektiğini göstermiyor.

**Takip.** Kod değişmedi. Aynı sorun [D02 §2](D02-REFRESH.md) altında açık. Kabul için hizmet düzeldikten sonra kullanıcı müdahalesi olmadan yeni işin Dataset yazımı, geri okuması ve kapanışı tamamlanmalı. Gerçekten yanıtsız kalan işlemlerin güvenli duruşu korunmalı.

**Sınır.** b32f2acc1ca3bf5269ff835eed282c5329e35041, izole PostgreSQL 17.11, 26 Aralık 2026 veri günü, sentetik HTTP. Günlük çalıştırıcı elle çağrıldı. Cron, uzun bekleme ve sonraki takvim günü sınanmadı. Yerel D01-F-F0225-1798395360112/run25.mjs ve proof altında altı kayıt.

### F02.26 — Erişim reddinden sonra Settings’in yeniden açılması · 27 Aralık 2026

**Uyarı gösterimi 3/3 geçti. Google durum etiketi değerlendirmeye açık.** İlk denetimde kartların bağlı görünmesi sorunu vardı. Günlük işin oluşturduğu durma kaydını ve kullanıcıya sunulan düzeltme yolunu aynı veritabanından kontrol ettik. Her koşulda ilk açılışta Products izni hazır ve üç sağlayıcı bağlıydı. HTTP 403 sonrasında provider_permission_denied oluştu, yalnız ilgili iş paused oldu ve Dataset satırı yazılmadı. İki yeni Settings açılışında da metin ve uyarı aynı kaldı. Diğer iki sağlayıcı Connected kaldı.

| Reddedilen işlem | Görünen etiket | Kullanıcıya gösterilen yol |
|---|---|---|
| Meta Insights | Refresh paused | Meta Reporting Account ve izinlerini kontrol et. |
| Google Ads search USER_PERMISSION_DENIED | Connected ve erişim uyarısı | Google Ads erişimini kontrol et veya Reporting Account üzerinden başka hesap seç. |
| Klaviyo metrics | Reauthorization required | Reconnect Klaviyo ile yeniden yetkilendir. |

**Google.** _admin.settings.tsx içinde bağlı hesap için genel durum etiketi her zaman gösteriliyor. googleAccessDenied ayrıca uyarı ekliyor. OAuth bağlantısı korunurken günlük iş durmuş olsa da Connected etiketi kullanıcıya yenilemenin sürdüğünü düşündürebilir. Etiket değişmedi, ürün kararı bekleniyor. Bu provada tek reklam hesabı kayıtlıydı, başka hesaba geçiş yapılmadı.

**Ortam ve sınır.** b32f2acc1ca3bf5269ff835eed282c5329e35041, izole PostgreSQL 17.11, 181 migration, 26 Aralık veri günü. Sentetik HTTP, elle başlatılan günlük çalıştırıcı ve Settings sunucu çıktısı. İlk kurulumda Settings test aracında sentetik Meta anahtarı tanımlı olmadığı için erişim reddinden önce duruldu. Aynı test anahtarı tanıtıldı ve üçü de temiz veritabanlarında tekrar başlatıldı. Ürün kodu değişmedi. Canlı tarayıcı, tıklama ve erişimin geri kazanılması sınanmadı. Yerel D01-F-F0226-1798395576469/run26.mjs ve proof kayıtları.

### F02.26 — Google Ads durum etiketi düzeltmesi · 27 Aralık 2026

**Yerel doğrulama 3/3.** Ürün commit’i 38b3c4fa27a5e7ffc21f0d64389a4bd0d78dc520. Bağlantı açık kaldığında genel Connected etiketi, seçili reklam hesabı erişimi reddedilse bile gösteriliyordu. Kullanıcı günlük işin sürdüğünü düşünebilirdi. Google Ads kartı artık googleAccessDenied halinde Refresh paused gösteriyor ve kayıtlı hesap sayısını saved olarak niteliyor. Erişim uyarısı, Reporting Account seçeneği ve Products eksikliği yönlendirmesi korundu. Bağlantı ve kota davranışı değişmedi.

**Test.** Yeni F02.26 testi önce mevcut hatayı gösterdi. Düzeltme sonrası 92/92 yerel test ve iki anayasa kontrolü geçti. Aynı mağazada üç bağlı sağlayıcıyla başlayan üç ayrı izole PostgreSQL denemesinde günlük işin 403 yanıtı sonrasında iki Settings açılışında Meta ve Google Ads için Refresh paused, Klaviyo için Reauthorization required görüldü. Her seferinde diğer iki kart Connected kaldı. Erişim uyarısının kalktığı görünüm bileşen testinde kontrol edildi. Gerçek yeniden bağlantı F02.27 kapsamındadır.

**Prova notu.** İlk Google denemesinde operations.read_refresh_preflight_snapshot SQL 57014 zaman aşımı nedeniyle dış isteğe ulaşamadı. Bu deneme başarı sayılmadı. Süreler değiştirilmeden ayrı tekrarda geçti. Zaman aşımının nedeni belirlenmedi. Yerel D01-F-F0226R-1798395970720 altında preflight-timeout.log, preflight-timeout.json ve proof kayıtları. Sentetik HTTP ve sunucuda oluşturulan Settings çıktısı kullanıldı. Canlı görsel kabul, CI, merge ve yayın yapılmadı.

### F02.27 — Aynı hesabın erişimi geri geldiğinde · 27 Aralık 2026

**Açık.** İlk ölçümdeki başarılı sonuç günlük işin durdurma kaydını kapsamıyordu. 38b3c4fa27a5e7ffc21f0d64389a4bd0d78dc520 üzerinde izole PostgreSQL 17.11, 181 migration ve sentetik HTTP ile her denemede tek mağazaya üç sağlayıcı bağlandı. 26 Aralık günlük işinde 403 üretildi. Settings iki kez açıldı, doğrulama yapıldı ve iki kez daha okundu. İşin durma kaydı, hesabın kuyruk engeli ve kota engeli ayrı kontrol edildi.

| Sağlayıcı | Aynı hesapta gerçekleştirilen işlem | Settings | Günlük iş engeli |
|---|---|---|---|
| Meta | Hesap erişilebilir listede yeniden görüldü. Ayrı tekrarda aynı hesap tekrar kaydedildi. | Refresh paused | paused ve held kaldı. |
| Google Ads | Başarılı performans ve dönüşüm sorgusu. Ayrı tekrarda aynı hesap tekrar kaydedildi. | Connected | paused ve held kaldı. |
| Klaviyo | Yeniden yetkilendirme ve aynı hesabın seçimi | Connected | resolved, held false. Kota engeli kalktı. Hesap not_due. |

**Kullanıcı etkisi ve neden.** Meta hesap listesini okuyup seçimi kabul etti. Bu, Insights erişiminin döndüğünü tek başına kanıtlamaz. Settings hâlâ mevcut duraklamayı okuyor. Google reporting authority başarılı sorguda set_google_reporting_access ile uyarıyı temizliyor. Bu işlem günlük işin erişim duraklamasını kaldırmıyor. Tekrar seçim de yeni Google isteği üretmedi. Her iki sağlayıcıda ilgili kota engeli sürdü. Google kartı veri çekimi başlayabilecek izlenimi veriyor.

**Takip.** Google ve Meta için aynı hesap ve işlemde erişimi doğrulayan akış ve yalnız ilgili engeli kaldırma birlikte değerlendirilecek. Sadece hesap seçimini başarı saymayın. Klaviyo için engel kalktı ancak yeni günlük iş çalıştırılmadı. Ürün kodu değişmedi. Canlı işlem yapılmadı. Yerel D01-F-F0227-1798396270893 altında run27.mjs, resave27.mjs, proof ve selection kayıtları.

### F02.27 — Aynı Reporting Account erişiminin geri gelmesi · 27 Aralık 2026

**Neden ve etki.** Google rapor okuması kart uyarısını silebiliyor ancak günlük iş ve kota engeli sürüyordu. Meta'da hesap listesine dönen hesap için Insights yetkisi ayrıca doğrulanmıyordu. Kullanıcı bağlantıyı görse bile yeni veri alamıyordu.

**Yerel düzeltme 3172888e.** Google Ads yetki reddi ve Meta Insights 403 için iş emri, hesap seçimi, bağlantı sürümü ve kesin kota işlemi birlikte kaydedilir. Rapor erişimi aynı seçimde doğrulanınca yalnız o duraklama ve ilgili işlem engeli birlikte kaldırılır. Meta hesap listesi, Google hesap ve kampanya bilgileri yeterli sayılmaz. Eski, eşleşme bilgisi bulunmayan engeller otomatik açılmaz.

**İzole PostgreSQL 17.11, 182 migration, 26 Aralık iş günü.** İki sağlayıcı ayrı denendi. HTTP sentetik, Shopify teslimi taklit edildi. Gerçek Settings durum okuması iki açılışta Refresh paused gösterdi. Meta liste okumasında da duraklama sürdü. Meta iki Insights okumasından, Google Ads rapor sorgusundan sonra yeniden açılan kart Connected gösterdi. İki durumda da duraklama resolved, hesap held false, engelli işlem sayısı sıfır oldu. Meta 4, Google 3 kota kaydında tutar, kimlik, süre ve kesinleşme durumu korundu. Eski çalışma paused olarak tarihçede kaldı. Aynı gün için ayrıca başlatılan yeni iş iki sağlayıcıda da completed, Dataset consumed oldu.

**Ara sonuçlar ve sınır.** İlk denemede yeni SQL çağrısı koordinatör listesinde eksikti. İkinci Google istemcisi çözülmüş kaydı yeniden açmaya çalıştı. İkisi düzeltildi. Eşzamanlı bir provada PostgreSQL zaman aşımı oldu. Son Google çalışması tek başına geçti. Süreler değiştirilmedi. İki kalıcı F02.27 testi ve iki koruma kontrolü geçti. Canlı sağlayıcı, cron, gerçek Shopify gönderimi, tarayıcı etkileşimi, eşzamanlı başka engel ve Klaviyo yeni günlük işi sınanmadı. Bağımsız kabul bekliyor. Yerel kayıt D01-F-F0227R-1798397071975/verify.mjs, vm.log, finalgoogle.log ve proof.

### F02.27 — Bağımsız tekrar ve Google erken açma düzeltmesi · 27 Aralık 2026

3172888e üzerinde bağımsız tekrarda Meta ve Google aynı günün yeni işini tamamladı. Meta ilk iki denemede sağlayıcı çağrısından önce PostgreSQL 57014 aldı, üçüncü denemede süre ayarı değişmeden geçti. Klaviyo aynı hesaba yeniden bağlandı ve dört kayıtta 13 birim korundu. Kuyruk not_due olduğu için yeni iş çalıştırılmadı.

**Neden ve etki.** Google ek hesap bilgisi okuyucusunda sorgu ailesi belirtilmediğinden dışlama kontrolü hatalı olarak başarılı sayılıyordu. Rapor erişimi doğrulanmadan duraklamayı kaldırma çağrısı yapıldı. Settings'in mevcut yolunda bu hata gözlenmedi.

**Çözüm ve doğrulama.** bdeb2553 yalnız tanımlı günlük rapor sorgusunun başarılı dönüşünü kabul eder. Search, Shopping ve PMax için ek bilgi okumasını içeren üç kalıcı test önce customer sonrasında erken açmayı yakaladı. Değişiklikten sonra üçünde de ilk performans yanıtından sonra yalnız bir açma çağrısı gözlendi. Beş odaklı test ve iki anayasa kontrolü geçti. Denetçinin metadata.mjs girdisi yerelde tekrar çalıştırıldı. Ayrı Google normal akışında izole PostgreSQL 17.11, 182 migration, pg_cron hariç, sentetik HTTP ve temsili teslimle 3 engelli satır sıfıra indi, 3 kota kaydı korundu, Settings yeniden Connected, yeni iş completed ve Dataset consumed. Yerel kayıt D01-F-F0227Google-1798398332580/replay.log ve google.log. Yeni sürümü bağımsız denetçi tekrar çalıştırmadı. Canlı işlem, CI ve yayın yok.

### F02.27 — Bağımsız yerel kabul tamamlandı · 27 Aralık 2026

**Karar.** F02.27 yerel denetimde kapatıldı. bdeb2553 sürümünde önceki Google erken açılma bulgusu giderildi. Bağımsız denetçi önceki metadata.mjs girdisini ve Search, Shopping, perakende PMax akışlarını ayrı çalıştırdı. Hesap ve dönüşüm ayarları okunurken duraklama sürdü. İlk günlük rapor yanıtından sonra her akışta yalnız bir kez resume_reporting_access çağrıldı. Dört odaklı Google testi geçti.

**İzole tekrar.** PostgreSQL 17.11, 182 migration, pg_cron hariç, sağlayıcı yanıtları sentetik. Google Ads 123 için 403 sonrası Settings yeniden açıldığında uyarı korundu. Başarılı rapor sonrası iki okumada Connected, engelli kota satırı 3 → 0, üç harcama kaydı aynı. Eski iş paused olarak saklandı. 26 Aralık için ayrı başlatılan yeni iş completed, Dataset consumed, DatasetWritePerformed=true. Dört eşleme, sekiz ham paket, 29 sayfa, ikişer performans, satış ve PD kaydı.

**Kapsam.** 3172888e ile bdeb2553 arasındaki uygulama değişikliği yalnız Google raporlama yetkisi modülünde. Meta ve Klaviyo için önceki bağımsız sonuçlar geçerli, bu son tekrarda yeniden çalıştırılmadılar. Canlı sağlayıcı, tarayıcı, gerçek teslim, tam rapor matrisi ve CI kapsam dışı. İzole sunucu kapatıldı. Yerel kanıt dizini audit0227googlefinal altında metadata.log, search.log, shopping.log, retail_pmax.log, google_ads.log ve proof/restored-google_ads.json.

### F02.28 — Bağımsız yerel kabul · bdeb2553 · 27 Aralık 2026

**Risk ve sonuç.** Erişim reddi satışsız gün olarak kaydedilirse kullanıcı geçmiş satışını kaybedebilir veya sıfır görebilir. İlk ölçümde eksik kalan günlük iş şimdi 403 ile çalıştırıldı. Üç sağlayıcıda da erişim reddinden sonra Dataset'e yeni satır yazılmadı ve teslim çağrısı yapılmadı. İncelenen geçmiş kayıtların tüm alanları ve özetleri aynı kaldı. Ürün düzeltmesi gerekmedi.

- Google Ads ve Meta için 25 Aralık'ta uygulamanın depolama katmanıyla sağlayıcı başına birer PD, ürün performansı ve ürün satışı kaydı hazırlandı. Her birinde 10 USD harcama, 500 gösterim, 25 tıklama, 35 USD satış. Google 1 adet. Meta satış adedi desteklenmediğinden boş, 1 Purchase ayrı. 26 Aralık günlük işleri durakladı. Altı kayıt korundu. 26 Aralık üç tabloda da satır yok. Önceki günün sağlayıcıdan çekimi sınanmadı. Kanıt audit0228gmfull/proof ve iki verify.log.
- Klaviyo ilk denemede 25 Aralık SMS Campaign ve Flow PD kayıtları korunurken 26 Aralık /api/metrics 403 sonrasında üç tabloda yeni gün kaydı oluşmadı. Ek denemede 26 Aralık normal günlük işinin yazdığı 11 PD ve 9 ürün satış satırı aynı gün ikinci işte 403 alınca korundu. 9 adet, 205 USD aynı kaldı. Ürün performansı tablosuna Klaviyo yazımı desteklenmiyor. Kanıt F0228-K-independent-bdeb2553/proof ve F0228-K-real-history-bdeb2553/proof.
- İlk Google denemesi ve Klaviyo normal kontrolü sağlayıcıdan önce SQL 57014 ile durdu. Bunlar erişim reddi kanıtı sayılmadı. Süreler değiştirilmeden ayrı tekrarlar geçti. Google ve Meta'daki ActiveSubscription okumasını teslim sayan ilk test beklentisi düzeltildi. Süreler Faz 2 konusudur.

### F02.29 — Bağımsız yerel kabul · bdeb2553 · 27 Aralık 2026

**Risk ve sonuç.** Eski bağlantının gecikmiş hatası kullanıcıyı tekrar bağlantı kurmaya zorlayabilir. Meta, Google Ads ve Klaviyo istekleri bekletildi. Bağlantı kesilip aynı hesaba yeniden bağlanıldı. Bağlantı ID'si korundu, kimlik bilgileri ve sürüm değişti. Sonra eski istek 403 döndürdü. Yeni izinler, seçimler, Merchant bağı, Klaviyo maliyeti ve Settings değişmedi, erişim uyarısı oluşmadı. Farklı hesaba geçiş kapsam dışı. Ürün düzeltmesi gerekmedi. Kanıt D01-F-F0229-59729/audit-summary.json ve proof.

İki kabul de izole PostgreSQL 17.11, 182 migration, pg_cron hariç, sentetik HTTP ile yapıldı. Canlı sağlayıcı, gerçek Shopify gönderimi ve görsel kabul yok. Bu iki sonuç F02'nin tamamının aynı sürümde tekrarlandığı anlamına gelmez. F02.25 geçici 503 sonrası otomatik devam üç sağlayıcıda da D02-REFRESH §2 kapsamında açık.

### F02 — 29 maddenin bağımsız yerel tekrarı · 27 Aralık 2026

**Sürüm ve yöntem.** Ürün bdeb2553c4f5ca90a8b5ec46c95de20f71ed1982. [F02.1–29 koşulları](D01-F-V1.md#L49). Üç denetçi görevleri paylaştı. PostgreSQL 17.11 ortamları sırayla çalıştı. 182 migration, pg_cron ve iki zamanlama hariç. Dış servis HTTP yanıtları sentetikti. Settings sunucu çıktısı kullanıldı. Canlı sağlayıcı, ortak DB, gerçek Shopify gönderimi, tarayıcı, rapor ekranı ve CI kapsam dışı. Ürün kodu değişmedi.

**Kanıt dizinleri.** A = D01-F-FINAL-59729, B = auditF02finalB/cases, C = F02final-K17-22-28-29-bdeb2553. A için final-measurements.json ve proof klasörü. B için alt dizinler aşağıda. İlk sonuçlar ve düzeltme geçmişi yukarıda korunur.

| Madde | Faz 1 | Bu sürümde gözlenen davranış | Kanıt |
|---|---|---|---|
| F02.1 | Geçti | Products kaldırıldığında üç okuyucu durdu. Üç sağlayıcıya sıfır veri isteği, Dataset yazımı yok. | A F02.1, revoked-* |
| F02.2 | Geçti | Yalnız Orders kapandı. Products ve bağlantılar korundu. | A F02.2 |
| F02.3 | Geçti | Geçici Shopify hatasında kalıcı bağlantılar değişmedi. Settings o istekte yüklenmedi. | A F02.3 |
| F02.4 | Geçti | Products geri verilince üç bağlantı doğrulandı. Bekletilen hesap yok. Kuyruk not_due olduğundan yeni veri çekimi görülmedi. | A F02.4 |
| F02.5 | Geçti | 401 ve Meta kod 190 sonrası yeniden yetkilendirme istendi. Kartta Not connected ve Connect Meta göründü. | A F02.5 |
| F02.6 | Geçti | 403 işi duraklattı. Settings hesap düzeltmesi istedi, erişimi kaybedilen hesap seçilemedi. | A daily-stop-access, F02_MetaReportingAccess |
| F02.7 | Geçti | ads_read, business_management, catalog_management ayrı ayrı eksik izin adıyla bildirildi. Reconnect Meta ve yeniden bağlantı doğrulandı. | A F02.7_*, scope-unit.log |
| F02.8 | Geçti | Meta 503 sonrası bağlantı korundu. İş running kaldı, sonraki iş F02.25'te başarısız. | A daily-stop-F02.8 |
| F02.9 | Geçti | Meta 429 sonrası bağlantı korundu, iş durakladı. | A daily-stop-F02.9 |
| F02.10 | Geçti | Süresi dolmuş Google anahtarı bir kez yenilendi, yeni anahtar kullanıldı. Hesap 123 ve Merchant 99 korundu. Sürüm 1 → 2. commit_google_refresh_renewal gerçek adstable_runtime rolüyle bir satır döndürdü. İş tamamlandı ve Dataset yazıldı. | B 10, 10role/renewal-role.ndjson |
| F02.11 | Geçti | Google invalid_grant sonrası yeniden bağlantı istedi. | B 11 |
| F02.12 | Geçti | Google Ads hesap uyarısı verildi. Merchant kontrolü Ads engelini kaldırmadı. | B 12 |
| F02.13 | Geçti | Merchant bağlantısı kaybolunca uyarı ve yeni seçim doğrulandı. Boş liste de sınandı. | B 13, 13empty |
| F02.14 | Geçti | Merchant ürün okuma reddinde durdu. Ret sürerken açılmadı. Erişim gelince yeni iş tamamlandı. | B 14 |
| F02.15 | Geçti | Google 503 sonrası bağlantı korundu. Sonraki iş F02.25'te başarısız. | B 15 |
| F02.16 | Geçti | Google 429 sonrası bağlantı korundu. Ek testte kota süresi dolduğunda bile hesap beklemede kaldı, yeni iş başlayamadı. | B 16 |
| F02.17 | Geçti | Klaviyo süresi dolan anahtarı yeniledi. İkinci okuma başarılı. Sürüm 2 → 3 değişirken 90 USD dönem satırı aynen korundu. | C F02.17 |
| F02.18 | Geçti | invalid_grant sonrası yeniden bağlantı istendi. Sonraki okumada istek yok. | C F02.18 |
| F02.19 | Geçti | Klaviyo metrics 403 sonrası yeniden bağlantı istendi. Yeni dış istek yok. | C F02.19 |
| F02.20 | Geçti | Eksik metrics:read ve kaynak 403 ayrı sınandı. İkisinde de yeniden yetkilendirme istendi. | C F02.20-refresh, F02.20-403 |
| F02.21 | Geçti | 503 sonrası bağlantı korundu. Yeni iş F02.25'te başarısız. | C daily21 |
| F02.22 | Geçti | 429 sonrası bağlantı korundu. Duraklama kaydı kesinleşti. | C daily22 |
| F02.23 | Geçti | Beş açılışın her birinde Shopify kimlik okuması bir, onaylı Meta debug_token bir, Google ve Klaviyo sıfır. | A F02.23 |
| F02.24 | Geçti | Aynı mağazada sırayla bir sağlayıcı reddedildi. Diğer ikisi üç durumda da Dataset yazdı. Altı iş tamamlandı. | B 24G, 24M, 24K |
| F02.25 | Başarısız | Üç sağlayıcıda 503 kaldırıldıktan sonra aynı hesap ve gün için yeni iş dış isteğe çıkamadan authority_required ile durdu. Dataset ve teslim yok. | B 25G, 25M, 25K |
| F02.26 | Geçti | İki Settings okumasında Google ve Meta Refresh paused, Klaviyo Reauthorization required gösterdi. | B 26-27G, 26-27M, 26-27K |
| F02.27 | Geçti | Doğrulama sonrası iki okumada üç kart Connected. Google ve Meta yeni işleri tamamladı. Klaviyo engeli kalktı, kuyruk not_due. | B 26-27G, 26-27M, 26-27K |
| F02.28 | Geçti | 25 Aralık geçmişi korundu. Google ve Meta için birer PD, ürün performansı ve ürün satışı, Klaviyo için iki PD ve iki ürün satışı. 26 Aralık 403 sonrası yeni satır veya teslim yok. Ek Klaviyo tekrarında aynı gün 11 PD ve 9 satış satırı değişmedi. | C independent-summary.json, proof |
| F02.29 | Geçti | Eski 403 yanıtları aynı hesaplara yeniden bağlanıldıktan sonra geldi. Yeni yetkiler, seçimler ve Settings üç sağlayıcıda korundu. | C audit-summary.json |

**Toplam.** 29 ayrı kimlik sınandı. Faz 1 ölçütlerine göre 28 geçti, F02.25 başarısız. Kartın Connected kalması otomatik devam anlamına gelmiyor. Geçici hatada önceki iş running, durma sonucu request_outcome_unknown / uncertain ve hesap beklemede kaldı. Yeni iş kullanıcı müdahalesi olmaksızın veri alamadı. [D02 §2](D02-REFRESH.md) altında takip ediliyor. Google kota engeli ayrı olarak §3 kapsamında. Meta ve Klaviyo otomatik kota dönüşü bu deneyde ölçülmedi. Klaviyo yeniden bağlantı zamanlaması F09 kapsamında. F02.10 rol ölçümü D02 §4 için kullanılabilir. Faz 2 maddeleri kapatılmadı.

**Prova notları.** İlk günlük Products denemesi eksik örnek dosya yüzünden uygulamaya ulaşmadı. Dosya özel test klasöründe tamamlanıp tekrar edildi. F02.17'de tüm bağlantı nesnesinin karşılaştırması sürüm değişimini de içeriyordu. Maliyet dönemine ait satır ayrıca karşılaştırıldı. F02.15–16 ek iş beklentileri başarısız, kart koşulu geçti. F02.25 sonucunda test aracının çıkış kodu yerine iş ve veritabanı sonuçları esas alındı.

### F02 · Faz 1 kapanış kararı · 27 Aralık 2026

Fırat’ın onayıyla F02’nin Faz 1 çalışması kapatıldı. bdeb2553 sürümünde 29 kontrolün 28’i geçti. **F02.25 başarısız ve açık.** [Faz 2, D02 §2](D02-REFRESH.md#2-sonucu-bilinmeyen-işin-güvenli-kapatılması) kapsamında Meta, Google Ads ve Klaviyo için 503 kalkınca hesap yeniden bağlanmadan ve kilit elle kaldırılmadan yeni işin tek Dataset yazımı, doğrulanmış geri okuma ve iş kapanışıyla tamamlanması gerekiyor. Kota ve zamanlama kontrollerinin yukarıdaki durumları korunur. Sıradaki grup [F03 · Products bağımlılığı](D01-F-V1.md#L81).

### F03 · Products bağımlılığı — bağımsız yerel tekrar · 27 Aralık 2026

**Sonuç 10/10.** Ürün bdeb2553c4f5ca90a8b5ec46c95de20f71ed1982. [Onaylı koşullar](D01-F-V1.md#L83). Önceki F03.5 ve F03.7 bulgularının düzeltmeleri ile genişletilmiş F03.6 bu sürümde bağımsız doğrulandı. İlk ölçümler ve Adım 3 değişiklik geçmişi korunur. Bu tekrarda ürün değişikliği yapılmadı.

| Madde | Beklenen ve gözlenen | Yerel kanıt |
|---|---|---|
| F03.1 | Products yokken Meta başlatılamadı. Yönlendirme ve sağlayıcı isteği yok. | F03.1.json |
| F03.2 | Products yokken Google Ads başlatılamadı. Yönlendirme ve sağlayıcı isteği yok. | F03.2.json |
| F03.3 | Products yokken Klaviyo başlatılamadı. Yönlendirme ve sağlayıcı isteği yok. | F03.3.json |
| F03.4 | Sunucuya doğrudan gönderilen üç bağlantı isteği de products_required ile engellendi. | F03.4.json |
| F03.5 | Meta tek hesap, üç hesap ve Reporting Account seçiminde izin kaldırılınca kayıt ilerlemedi. İzin geri gelince tamamlandı. | F03.5.json, F03.5_single.json |
| F03.6 | Google tek hesap otomatik Merchant ve çoklu hesapta hesap, Reporting Account ve açık Merchant seçimleri sırasında izinsiz kayıt engellendi. İzin geri gelince tamamlandı. | F03.6.json, F03.6_single.json |
| F03.7 | Klaviyo ilk maliyet kaydı izinsiz tamamlanmadı. İzin geri gelince 90 USD kaydedildi. | F03.7.json |
| F03.8 | Products açık, Orders kapalıyken üç sağlayıcı bağlandı. | F03.8.json |
| F03.9 | Products kaldırıldığında üç bağlı kartta Connected · Refresh paused görüldü. | F03.9.json |
| F03.10 | İzin geri verildiğinde mevcut bağlar korundu, üç kart Connected oldu ve üç sağlayıcıda doğrulama okuması yapıldı. | F03.10.json, F03.10_verified.json |

**Kanıt ve sınırlar.** D01-F-F03-59729/measured.json ve proof klasöründe 13 çıktı. F03.5–7 kapsamındaki sekiz engellenmiş adımda karşılaştırılan kalıcı alanlarda fark yok. İzole PostgreSQL 17.11, 182 migration, pg_cron hariç. Dış HTTP yanıtları sentetik. Settings sunucu çıktısı incelendi. Tarayıcı görsel kabulü, otomatik zamanlama, Dataset yazımı, gerçek Shopify gönderimi ve CI bu sonuçtan çıkarılamaz. Özel veritabanı kapatıldı.

### F03 · Faz 1 kapanış kararı · 27 Aralık 2026

Fırat’ın onayıyla F03 Faz 1 kapsamında kapatıldı. bdeb2553 üzerindeki bağımsız tekrarda 10/10 koşul sağlandı. Önceki F03.5 ve F03.7 bulguları kapandı. Ayrıntılı yerel rapor D01-F-F03-59729/F03.md. Sıradaki grup [F04 · Ürün doğrulama hazırlığı](D01-F-V1.md#L98). F04’ün ilk ölçümü f4042399 sürümüne aittir.

### F04 · Ürün doğrulama hazırlığı — bağımsız yerel tekrar · 27 Aralık 2026

**Sonuç.** [F04.1–10](D01-F-V1.md#L98) kapsamında 10/10 senaryo, 18/18 kontrol geçti. Ürün bdeb2553c4f5ca90a8b5ec46c95de20f71ed1982. Ürün kodu değişmedi. D01-F-F04-59729 klasöründe F04.md, measured4.json, final-checks.json ve aşağıdaki proof kayıtları korunur.

| Madde | Beklenen ve ölçülen | Kanıt |
|---|---|---|
| F04.1 | Meta Connected oldu. Otomatik ürün eşlemesi oluşmadı. | F04.1.json |
| F04.2 | Merchant dahil Google Ads Connected oldu. Otomatik ürün eşlemesi oluşmadı. | F04.2.json |
| F04.3 | Klaviyo hesap ve maliyet kaydı tamamlandı. Otomatik ürün eşlemesi oluşmadı. | F04.3.json |
| F04.4 | Meta ilk günlük işinde 101 doğrudan, 202 varyantı ana ürün 102 olarak doğrulandı. Kimlik üç performans kaydında saklandı. | work-meta.json |
| F04.5 | Google Merchant 99 ürünleri Shopify üzerinden doğrulandı. İki ürün için doğrulanmış eşlemeler performans ve satış satırlarına bağlandı. | work-google_ads.json |
| F04.6 | Klaviyo katalog ve iki ürün sorgusu yaptı. 101 ve 102 kimlikleri dokuz satışa yazıldı. | ordinary-klaviyo.json |
| F04.7 | Ürün bulunamadığında üç bağlantı da korundu. Doğrulanmış ürün yoktu. Dataset satırı bulunması ürün doğrulama sayılmadı. | missing-* |
| F04.8 | 25–26 Aralık aynı bağlantıda yeni ana ürün Meta 101, Google 123, Klaviyo 101 doğrulandı. Google mevcut 124 eşlemesini tekrar sorgulamadı. Klaviyo 18 satış olayının kimliği Dataset ile eşleşti. | new-previous-*, new-following-*, twoday-previous-klaviyo.json, twoday-following-klaviyo.json |
| F04.9 | Aynı mağaza ve veritabanında üç sağlayıcı aynı ana ürün 101’e ulaştı. İşler sırayla, her iş öncesi uygulamanın kuyruk kontrolüyle çalıştı. | together-* |
| F04.10 | Üç sağlayıcı da kullanıcı oturumu olmadan mağazanın çevrimdışı yetkisini kullandı. Alan adı, mağaza kimliği ve read_products denetlendi. | F04.4–6 kayıtları, work.mjs |

**İlk denemeler.** Klaviyo 19 sayfadan sonra okuma süresini aştı. Ortak provada ön kontrol ve Meta zaman aşımı, Klaviyo iş kabulü sorunu görüldü. Süreler değiştirilmeden ayrı tekrarlarda tamamlandı. İlk Klaviyo iki günlük örneği aynı satış olay kimliklerini tekrar kullanınca DATASET_RECONCILIATION_KEY_CONFLICT verdi. Önceki çıktılar saklandı. Yeni iki günlük girdide 86 ayrı olay ve 12 sipariş baştan kontrol edildi. Gün başına 43 olayın 37’si okundu, altı Viewed Product sözleşme gereği hariç tutuldu.

**Kapsam.** İzole PostgreSQL 17.11, 182 migration, pg_cron hariç. Dış HTTP sentetik. F04.1–3 uygulama kurulum yolundan geçti. F04.4–10 için bağlantı, oturum, yetki ve kota girdileri önceden hazırlandı, ürün eşlemesi ve Dataset boş başladı. Canlı sağlayıcı, gerçek Shopify gönderimi, rapor ekranı, zamanlayıcı, eşzamanlı çalışma ve performans garantisi doğrulanmadı. Özel veritabanı kapatıldı.

### F04 · Faz 1 kapanış kararı · 27 Aralık 2026

Fırat’ın onayıyla F04 Faz 1 kapsamında kapatıldı. bdeb2553 sürümünde 10 senaryonun 18 kontrolü bağımsız yerel tekrarda geçti. İlk zaman aşımları, test verisindeki olay kimliği çakışması ve doğrulama sınırları yukarıdaki kayıtta korundu. Bu karar Faz 2 performans ve zamanlama kabulünü kapsamaz.

### F05 · Reporting Account ve günlük veri kaynağı · Başlangıç

[20 senaryonun](D01-F-V1.md#L113) f4042399 sürümündeki ilk ölçümünde 19 başarılı, F05.15 çalıştırılamadı. Yeni Klaviyo hesabının maliyet dönemi 27 Aralık’ta başladı, sorgulanan gün 26 Aralık’tı. Yeni maliyetin geçerli olduğu bir gün ve önceki dönemin korunması ayrı kontrol edilecek. Güncel sürüm için henüz tekrar sonucu yok.

### F05 bağımsız yerel tekrar · 27 Aralık 2026

bdeb2553c4f5ca90a8b5ec46c95de20f71ed1982, izole PostgreSQL 17.11, 182 migration, pg_cron ve bağlı iki zamanlama hariç. HTTP sentetik. Canlı sağlayıcı, ortak DB, gerçek zamanlayıcı, UI görsel kabulü ve CI kapsam dışı. Ölçümler (measured5.json) ve hesaplama (measure5.cjs). Günlük yürütücüler yerel planla çağrıldı. Doğrudan okuma satırları kendi başına günlük iş kanıtı sağlamaz.

| Madde | Karar | Gözlem ve kanıt |
|---|---|---|
| F05.1 (proof/F05.1.json) | Geçti | Tek hesapta Insights yalnız act_123. |
| F05.2 (proof/F05.2.json) | Geçti | İki hesapta Insights yalnız act_123. |
| F05.3 (proof/F05.3.json) | Geçti | Üç hesapta Insights yalnız act_123. |
| F05.4 (proof/F05.4.json) | Günlük geçiş başarısız | Doğrudan act_99000555. İlk iş (proof/switch-4.json) ve iki bütçe, altı etkin rota (../D01-F-F05B-59729/proof/prepared-4.json) ile Settings yeni hesapta. Kota bağlamı act_123 kaldı. Günlük iş ön kontrolde authority_required, sıfır HTTP. |
| F05.5 (proof/F05.5.json) | Geçti | Seçim yokken CONNECTED_META_CONNECTION_REQUIRED, veri çağrısı yok. |
| F05.6 (proof/F05.6.json) | Geçti | Tek hesapta 123 ve Merchant 970000001. |
| F05.7 (proof/F05.7.json) | Geçti | İki hesapta 123 ve Merchant 970000001. |
| F05.8 (proof/F05.8.json) | Geçti | Üç hesapta 123 ve Merchant 970000001. |
| F05.9 (proof/F05.9.json) | Günlük geçiş başarısız | Doğrudan 9900022222 ve doğrulanmış 970000001. İlk iş (proof/switch-9.json) ve iki bütçe, sekiz etkin rota (../D01-F-F05B-59729/proof/prepared-9.json) ile Settings 9900022222 ve 97, bağlam 123 ve 99. prepare_google_merchant_refresh sonrası authority_required, sıfır HTTP. |
| F05.10 (proof/F05.10.json) | Hazır kotayla geçti | Doğrudan 123 ve 970000002. Hazır rotalı günlük iş (proof/prepared-10.json) 123 korunarak 99’dan 97’ye geçti, iki /products/v1/accounts/97/products, 8 parti ve 6 satır. Hazır rota yokken (proof/switch-10.json) sıfır HTTP. |
| F05.11 (proof/F05.11.json) | Geçti | Merchant tamamlanmadan CONNECTED_GOOGLE_CONNECTION_REQUIRED, veri çağrısı yok. |
| F05.12 (proof/F05.12.json) | Geçti | Yönetici başlığı 9800000001, sorgu 123. |
| F05.13 (proof/F05.13.json) | Geçti | AbC123 kullanıldı. |
| F05.14 (proof/F05.14.json) | Geçti | Campaign ve Flow aynı AbC123 yetkisini kullandı. |
| F05.15 (proof/F05.15.json) | Günlük geçiş başarısız | Doğrudan QwF456. USD/USD (proof/F05.15_USD.json) 27 Aralık 2026 geçerli dönemlerinde AbC123 90 USD → 3, QwF456 120 USD → 4, Product ve Channel. İki dönem saklandı. EUR/USD (proof/F05.15_period.json) boş, kur ayrı. Yeni plan (proof/F05.19_K_effective.json) sürüm 6, authority_required, sıfır HTTP. |
| F05.16 (proof/F05.16.json) | Geçti | Çıkış sonrası doğrudan kayıtlı üç hesap. Ayrı çevrimdışı günlük koşumlarda F05.20’deki seçimler, Shopify read_products ve tamamlanmış işler. |
| F05.17 (proof/F05.17_overlap.json) | Hesap ayrımı geçti | Aynı mağazada doğrudan ortak HTTP aralığı 111,66 ms. Günlük 1 (proof/overlap.json) ve günlük 2 (proof/overlap-two.json) ortak iş aralığı 23,965 ve 28,451 saniye. Üç sağlayıcı kendi hesabını kullandı. Google iki koşumda da tamamlanamadı. |
| F05.18 | Geçti | Meta (proof/F05.18_M_db.json), Google (proof/F05.18_G_db.json), Klaviyo (proof/F05.18_K_db.json) için birer sentetik geçmiş PD kaydının kimliği, özeti, parti bağı ve eski hesabı değişmedi. |
| F05.19 | Geçti | Meta (proof/F05.19_M_entry.json), Google (proof/F05.19_G_entry.json), Klaviyo (proof/F05.19_K_entry.json) eski bilet authority_changed, günlük giriş authority_required, sıfır çağrı. Klaviyo eski planı için değişmeden kaydedilen bilet (proof/F05.19_K_ticket.json). |
| F05.20 | Ayrı koşumlarda geçti | Meta (proof/daily-meta.json) act_123 Insights 2 parti 5 satır. Google (proof/solo-google_ads.json) 123 Ads search 8 parti 6 satır. Klaviyo (proof/daily-klaviyo.json) account-123 accounts, Campaign, Flow 3 parti 20 satır. Tüm iş emirleri completed. |

#### Sınırlar ve yeniden kontrol

- F05.4 ve .9 için ikinci koşumda normal seçimden sonra hiçbir kota müdahalesi yapılmadı. operations.refresh_quota_contexts anahtarı workspace_id, install_generation ve provider içeriyor. İki etkin bağlam aynı anda kurulamıyor. İki hedefe ait bütçeler ve rotalar önceden hazırlandı. Harici kota yenileme süreci sınanmadı.
- F05.15 maliyet hesabı sentetik rapor satırlarının analytics.read_conversions_facts ve projectOtherConversionFacts yolunda ölçüldü. Dönem tarihleri SQL ile değiştirilmedi. provider_accounts eski hesabı pasif işaretledi ancak load_provider_identity_authority iki hesabı taşıdı. klaviyo-raw-server.server.js tek hesap bekliyor. Yeni günlük iş ön kontrolü geçmedi.
- F05.17 proof/concurrent- ve proof/parallel- önekli üçer JSON içinde Meta ile Klaviyo iki defa tamamlandı. Klaviyo her seferinde account-123, 3 parti, 20 satır. Google 123 hedefine gitti ancak PG günlüğünde (private-pg.log) commit_google_dataset_source sırasında refresh_control kilidi beklerken 57014 oluştu. Sırasıyla 1 ve 0 parti, sıfır Dataset satırı. Üç işin başarıyla bitmesi kanıtlanmadı. Günlük ortak iş zamanı tekil HTTP çakışması anlamına gelmez.
- F05.19 Klaviyo entry dosyasında planned nesnesi sonraki yeni hesap denemesinde bellekte değişti. İlk girişin eski hesabı oldK ve ticket dosyasında AbC123 olarak görülebilir. entry.mjs içinde staleDaily çağrısı yeni hedef atamasından önce yapıldı.
- F05.20 seçili provider_account_id, iş account_id, HTTP hedefi veya Klaviyo hesap yanıtı, ham authority.accountId, Dataset platform_account_id eşleşti. Her source_batch_id kendi ham partisine bağlandı. Google ilk ayrı denemede ön kontrolde kaldı, solo-google_ads ayrı tamamlanan örnek.
- Her iki klasörde postgres.json ve private-pg.log bulunur. Yeni boş özel klasörde start.cjs --hold ve samples.cjs ardından doğrudan okumalar sources.mjs, stale.mjs, past.mjs, entry.mjs, switch.mjs, timed.mjs, period.mjs, usd.mjs, effective.mjs. Günlükler concurrent.mjs, parallel.mjs, chain.mjs, solo.mjs ve merch97.mjs 10. İkinci klasörde generate.cjs ve dual.mjs 4 9. İki özel PG çalışması da kapatıldı.

F05 açık. 17 madde kendi kabul ölçütünü karşıladı. F05.4, F05.9 ve F05.15 için hesap değişikliğinden sonra günlük veri alınamadı. Bu denetimde düzeltme uygulanmadı. F05.10 için hazır kota şartı ve F05.17 için eşzamanlı tamamlanma sorunu ayrıca korunuyor. Kanıt adları yerel D01-F-F05-59729 klasörüne göredir.

### F05.15 · 28 Aralık 2026 · Kimlik düzeltmesi geçti, günlük iş açık

- Eski hesabın active=false kaydı güncel yetki listesine giriyor ve tek hesap bekleyen Klaviyo işi istek öncesi duruyordu. 419dd899 yalnız etkin hesapları ve etkin reklam hesabı seçimini okuyor. Geçmiş satırlar silinmedi. İki koruma kontrolü geçti.
- İki izole PostgreSQL 17.11 ortamı, 183 migration, sentetik HTTP. pg_cron yok. Doğrudan Meta ve Google 1/2/3 hesap ve Google yönetici erişiminde seçilen hesap korundu. F05.4 ve F05.9 günlük geçişleri açık.
- Klaviyo AbC123 pasif, yalnız QwF456 güncel. Eski geçmiş korundu. USD rapor provasında 90 ve 120 USD aylık maliyet Product ve Channel için sırasıyla 3 ve 4 USD. Kur dönüşümü denenmedi.
- Products kaldırılıp yeniden verildi. İlk test dün için hesap kimliği bekledi ve başarısız oldu. Üç bağlantı da bugün kuruldu. Tarihler değiştirilmeden yapılan tekrarda dünkü günün uygunluk başlangıcından önce olduğu ve ineligible sonucu doğrulandı. Uygun bir günde yeniden başlama doğrulanmadı.
- Bağımsız tekrar D01-F-F0515R-59739/results.json. Bütçesiz tabanda configuration_missing. İki bütçe ve 18 rota önceden hazırken kimlik geçti, QwF456 sürüm 6 kuyrukta not_due, aday yok, authority_required, günlük HTTP ve Dataset yazımı yok. Kota bağlamı AbC123 sürüm 2 kaldı. İş o aşamaya ulaşmadığından kota engeli henüz kanıtlanmadı.
- F0515-active-59729 altında before.log ve unit.log. bdeb2553 ve düzeltme ile aynı 806 testte aynı 795 başarı ve 11 hata. Google 5 ve Meta 6 integrated prewrite testi. Ayrı değerlendirme gerekiyor. İzole sunucular kapatıldı. Ortak DB, canlı, CI ve yayın yok.

### F05.15 ile ilişkili kontrol · 28 Aralık 2026 · Klaviyo Update spend

Aynı hesapta yeni maliyet dönemi açılması günlük işi durdurdu. Bu bulgu farklı hesapla yeniden bağlantıdan ayrı izlendi. Ürün sürümü 419dd899, izole PostgreSQL 17.11, 183 migration, pg_cron ve bağlı iki zamanlama hariç. Ayrı iki temiz veritabanında 1 Aralık’tan beri bağlı account-123 (UTC, USD), 27 Aralık günlük verisi, aynı başlangıç bütçe ve kota ayarları. Yerel günlük yürütücü ve gerçek SQL, sentetik Shopify ve Klaviyo yanıtları.

| Ölçüm | 90 USD korundu | 28 Aralık’ta 120 USD kaydedildi |
|---|---|---|
| Bağlantı / kota kaydındaki bağlantı sürümü | 1 / 1 | 2 / 1 |
| Kuyruk adayı | account-123 v1 | account-123 v2 |
| Klaviyo isteği | 20 | 0 |
| Ham parti / Dataset | 3 / 11 PD + 9 satış | 0 / 0 |
| İş emri | completed | paused, configuration_missing |

createKlaviyoSpendRepository.append ile integrations.append_klaviyo_spend_period çalıştı. Her iki maliyet dönemi korundu. Yeni kayıt bağlantı sürümünü artırdı, kota kaydı eski sürümde kaldı. İş yetki ve abonelik adımlarını geçti. operations.load_refresh_quota_context sürüm eşleşmesi gerektirdiği için Klaviyo isteğinden önce durdu. Kullanıcı yalnız maliyeti güncellerse önceki güne ait veri çekimi de aksayabiliyor. Düzeltme uygulanmadı. Settings ekranı, Change value, gerçek zamanlayıcı, canlı sağlayıcı ve Shopify teslimi sınanmadı. Yerel kanıtlar F0515-cost-59729/proof altında control.json, control-daily.json, changed.json, changed-daily.json.

### F05.15 ile ilişkili kontrol · 28 Aralık 2026 · Klaviyo Change value

419dd899 sürümü, izole PostgreSQL 17.11, önceki kontrolle aynı 183 migration ve yerel sağlayıcı yanıtları. 1 Aralık başlangıçlı tek USD döneminde createKlaviyoSpendRepository.correct ve integrations.correct_klaviyo_spend_period ile 90 USD yerine 120 USD kaydedildi. Dönem kimliği ve başlangıcı korundu, düzeltme sürümü 1’den 2’ye çıktı. Bağlantı ve kota kaydındaki bağlantı sürümleri 1 olarak kaldı.

27 Aralık için önceki 90 USD kontrolünde ve Change value sonrasında 20 Klaviyo isteği, üç consumed parti, 11 PD ve 9 satış satırı, completed iş emri doğrulandı. Bu işlemde Update spend hatası tekrarlanmadı. 120 USD’nin geçmiş rapor satırlarına yansıması, Settings ekranı, gerçek zamanlayıcı ve canlı teslim sınanmadı. Kanıtlar F0515-correct-59729/proof/correct.json, correct-daily.json ve önceki F0515-cost-59729/proof/control.json, control-daily.json. Ürün kodu değişmedi.

### F05 · Kota bağlantısı · 28 Aralık 2026 · cf0f6908

Hesap veya maliyet kaydı değişirken günlük işin kullandığı kota kaydı eski hesapta ya da sürümde kalıyordu. Yeni SQL, doğrulanmış kayıt işleminin içinde aynı kurulum ve bağlantıdaki mevcut etkin kota kaydını günceller. Yeni kota, limit, yetki ve otomatik tekrar oluşturmaz. Önceki iş ve duraklamaları değiştirmez. Google için seçilen hesaba, kimlik bilgisine ve Merchant’a bağlı önceden onaylanmış rota gerekir. Eksik kota hazırlığı Faz 2 konusudur.

| Madde | Yerel ölçüm | Günlük sonuç |
|---|---|---|
| F05.4 Meta | act_123 yerine act_99000555 seçildi. Yeni Insights rotası çözüldü. Eski hesap ön kontrolde kaynak olamadı. | not_due, aday yok. Tamamlanma açık. |
| F05.9 Google | 123 ve Merchant 99 yerine 9900022222 ve Merchant 97 seçildi. Reklam ve Merchant rotaları doğrulandı. Merchant sürümü bir arttı. Eski hesap ön kontrolde kaynak olamadı. | not_due, aday yok. Tamamlanma açık. |
| F05.15 Klaviyo | AbC123 v2 yerine QwF456 v6 seçildi. Yeni hesap rotası doğrulandı. Eski iş istek yapamadı. | not_due, aday yok. Tamamlanma açık. |
| F05.15 Update spend | Aynı account-123 hesabında 90 ve 120 USD dönemleri korundu. Bağlantı ve kota sürümleri 1’den 2’ye birlikte geçti. | 27 Aralık için 20 istek, 3 consumed parti, 11 PD ve 9 satış satırı, completed. |

Yeni hesaplar için hazırlanan işlerin ön kontrolü authority_required döndü. Üçünde de kuyrukta yeni hesap not_due olduğundan aday oluşmadı. Kuyruk saati, seçimin tarihi ve eski işler değiştirilmedi. Bu durum eski kota kaydının önceki üç duruşun tek sebebi olduğunu göstermez. Uygun zamanda yeni hesapların iş emri, sağlayıcı isteği, ham kayıt ve Dataset kimliği doğrulanmalı. F05.10 ve F05.17 önceki sınırları devam ediyor.

İzole PostgreSQL 17.11, 184 migration, pg_cron ve iki zamanlama hariç. Önceden hazırlanmış kota rotaları ve yerel sağlayıcı yanıtları kullanıldı. Dört işlemde de önceki kesinleşmiş kota tüketimi aynı kaldı. Runtime ortak yardımcıyı doğrudan çağıramıyor. Dört hazırlık kaydı eklendi (20261227203000, 20261227220000, 20261228124500, 20261228131500). Migration takibi, OAuth ve ham kayıt korumaları, 18 hedefli test geçti. Geniş test paketindeki önceden kaydedilmiş 11 hata bu kapsamda ele alınmadı. CI, canlı işlemler ve görsel kabul yok.

Yerel prova klasörü F05-binding-59729. dual-binding.mjs 4 9, prepared-binding.mjs ve compare-binding.mjs changed ile proof/prepared-4.json, prepared-9.json, F05.15_K_prepared.json, changed.json, changed-daily.json üretildi. PostgreSQL kapatıldı.

<a id="f05-kararlar"></a>

### 28 Aralık 2026 · F05 hesap, geçmiş ve maliyet kararları

**#529 · Fırat onayladı.** Karar kaydıdır. Uygulama ve bağımsız doğrulama açık. Önceki sürümlerin sonuçları kendi koşullarında saklanır. Bu kayıt test sayısını ve durumlarını değiştirmez.

**1. Hesap ve Merchant değişimi.** Reporting Account hangi hesaptan veri alınacağını belirler. Eski kampanyalar Shopify raporlarında görünmeye devam eder. Seçim değişince geçmiş kayıtlar silinmez, yeni hesaba veya Merchant’a aktarılmaz, yalnız güncel hesabı göstermek için gizlenmez. A ve B hesaplarının aynı gün için farklı kampanyaları birlikte yer alabilir. Kullanıcı raporu özelleştirmeden önce Campaign ID ile ayrım, ilgili Shopify raporlama denetiminde kontrol edilecek.

- [F05.4, F05.9, F05.10, F05.15, F05.18–19](D01-F-V1.md) · Meta, Google Ads ve Klaviyo. Yalnız Merchant değişmesi aynı satışların tekrar gönderilmesine gerekçe oluşturmaz.
- Önceki kontroller [C02.1, C07.24, C07.34–39](D01-C-V2.md), [D04.6](D01-D-V3.md) ve [E09.6–7](D01-E-V2.md) kapsamındadır. Yerel kaynak ve geçmiş kontrolleri Shopify ekran kabulünü karşılamaz.

**2. Klaviyo Email maliyeti.** Kullanıcının geçmiş dönemleri yeniden hesaplatmasını önlemek için Change value kaldırılacak. İlk kayıt ve Update spend, Klaviyo hesabının yerel kayıt gününden itibaren geçerli olacak. Aynı gün birden fazla güncellemede son tutar esas alınacak. Geçmiş dönemler ve önceki düzeltme kayıtları korunacak. İlk kayıttan önceki güne bugünün tutarı uygulanmayacak (D07.5). Sağlayıcı kaynaklı geçmiş satış ve performans düzeltmeleri korunacak.

- Sonraki senaryo revizyonunda eski düzeltme beklentilerini gözden geçir. [B3 B04.18–20, B06.6, B08.13, B10.7](D01-B3-Klaviyo-V1.md), [C12](D01-C-V2.md), [D03.6, D04.7, D06.2–6, D08.7, D12.5](D01-D-V3.md), [E05.11, E06.7](D01-E-V2.md) ve F05.15 ek Change value kontrolü etkilenir. Hesap ayrımı, yetki, maliyet geçmişi ve izlenebilirlik korunur. Eski test kimlikleri başka davranışlara verilmez.

**3. İlk seçim ve geri dönüş.** Meta, Google Ads ve Klaviyo için seçilen hesabın saat diliminde yalnız dün kontrol edilecek. İlk kez seçilen hesap da üç hafta sonra geri dönülen hesap da aynı kurala tabi. Dün eksikse zamanlayıcıyı beklemeden ilgili iş başlatılacak. Yetki, Products ve kota kontrolleri korunacak. Aradaki günler doldurulmayacak. Normal zamanlayıcı düzeni değişmeyecek.

- Tamamlanan aşama tekrarlanmaz. Veri alınmış fakat Shopify teslimi eksikse kaynak yeniden çekilmez. Teslim sonucu belirsizse tekrar göndermeden önce önceki gönderim doğrulanır. Aynı gün geri dönüş veya zamanlayıcı, tamamlanmış işi ikinci kez çalıştırmaz.
- A hesabının dününü gönderdikten sonra B hesabına geçilirse B’nin dünü ayrıca kontrol edilir. A’ya geri dönüldüğünde A’nın tamamlanmış dünü yeniden gönderilmez. Mağaza, sağlayıcı ve gün tek başına yeterli değildir.
- [A09.23, A09.25–28](D01-A09-V1.md), üç sağlayıcının B10.8 kaydı, [F06.9–10 ve F09](D01-F-V1.md) ile [D02 günlük çalışma kontrolü](D02-REFRESH.md) aynı kuralı esas alır. F05’te hesap seçimi tek başına günlük işin veya Shopify tesliminin tamamlandığını göstermez.

### 28 Aralık 2026 · F05.4, F05.9, F05.15 · Hazır hesaplar arası geçiş

Yerel ürün sürümü `c3bc07b3`. Migration `20261228152000`. Önceki denetim kayıtları tarihsel sonuçlardır.

- **Kök neden ve etki** — Hesap seçimi kota bağını güncelliyordu. Dünkü veri için iş oluşturmuyor, seçimin başlangıç zamanı dünü dışarıda bırakıyor, eski seçimde biten iş yeni seçimde aynı hesap adına tanınmıyordu. Kullanıcı yeni hesapta zamanlayıcıyı beklese bile dünü alamayabiliyordu.
- **Çözüm** — Hazır kota bağında hesap değişince aynı işlemde seçili hesabın yerel dünü ve kalıcı iş kaydedilir. PostgreSQL işlem tamamlandıktan sonra işçiyi uyandırır. OAuth dönemi ve geçmiş maliyetler değiştirilmez. Envanter, işe kabul ve üç sağlayıcının kaynak kontrolleri aynı tarih sınırını kullanır. Eski seçimin aynı mağaza, kurulum nesli, sağlayıcı, hesap ve gün için kapanmış işini ve tüketilmiş Dataset makbuzunu birlikte doğrular. `previously_stored` Shopify teslim onayı sayılmaz.
- **Yerel doğrulama** — PostgreSQL 17.11, 185 önceki migration ve bu migration, pg_cron yok. `tests/fixtures/d01-reporting-switch.mjs` ile Settings seçimi, önceden dinleyen koordinatör, bildirim, kaynak, Dataset, iş kapanışı ve aynı gün geri dönüş çalıştı. HTTP ve Shopify teslim yanıtı sentetik. 28 Aralık UTC geçişinde sadece 27 Aralık için bir iş tamamlandı. Dünü eksik eski hesapta tek bekleyen kayıt oluştu. Tamamlanmış hesaba dönünce ikinci iş alınmadı.
  - F05.4 Meta — 2 ham paket, 4 sayfa, 2 PD satırı. Satışsız prova.
  - F05.9 Google Ads — 8 ham paket, 29 sayfa, 2 PD satırı, 2 ürün satış satırı. A için Merchant 99, B için 97.
  - F05.15 Klaviyo — Bağlantı kesme ve farklı hesaba bağlanma üzerinden 3 ham paket, 23 sayfa, 11 PD satırı, 9 ürün satış satırı.
- **Prova notları** — İlk sentetik yanıtlarda eski hesap bilgileri, ilk Klaviyo hazırlığında eksik iptal tokenı, Google dönüşünde 99 yerine 97 kota yolu vardı. Hazırlıklar düzeltildi. Kuyruk SQL takma adı çakışması giderildi. Örtüşen iki yerel koşuda Google 57014 ve Klaviyo request_outcome_unknown görüldü. Ayrı koşular mevcut sürelerle geçti. Eşzamanlı yük doğrulanmadı. 4 mevcut Products işçi testi ve OAuth, ham kayıt, migration kayıt kontrolleri geçti.
- **Kapsam** — Seçim için etkin kota bağlamı, Google için doğru Merchant yolu, çalışan özel işçi ve hesap/gün için onaylı sunucu planı gerekir. Otomatik kota hazırlığı ve süreç aktivasyonu yapılmadı. Kota yolu yokken Settings seçimi başarılı görünebilir ama yeni hesaba iş açılmaz. İlk kurulum, üç hafta bekleyip dönüş, ayrı bir zamanlayıcı yarışı, geçmiş eksik teslimin telafisi ve canlı Shopify ekranı bu provayla doğrulanmadı. Ortak DB, canlı sağlayıcı, CI, merge ve yayın yok.

### 28 Aralık 2026 · F05 hesap değişimi bağımsız tekrar denetimi

Denetçi c3bc07b3 sürümünü yeni PostgreSQL 17.11 ortamında 186 migration ile çalıştırdı. Yerel pg_cron yoktu. Üç ayrı Settings provası 0 çıkış koduyla bitti. HTTP yanıtları ve Shopify teslimi simüle edildi.

- F05.4 Meta — 2 paket, 4 sayfa, 2 PD satırı.
- F05.9 Google Ads — 8 paket, 29 sayfa, 2 PD satırı. A ve B farklı Merchant hesaplarına bağlıydı.
- F05.15 Klaviyo — 3 paket, 23 sayfa, 11 PD satırı.

Üçünde 28 Aralık UTC tarihinde B hesabının yalnız 27 Aralık verisi Dataset'e yazıldı ve tek iş kapandı. A'ya dönünce yalnız 27 Aralık kuyruğa girdi. A'nın bekleyen işi çalıştırılmadı. B'ye tekrar dönünce previously_stored görüldü ve ikinci iş alınmadı. UTC dışındaki New York, Tokyo ve Kiritimati kontrolleri yalnız tarih fonksiyonunu kapsadı.

**Otomatik çalıştırma açık.** Denetçi uygulamada veya araçlarda işçiyi başlatan çağrı bulamadı. Mevcut provada dinleyiciyi test başlatıyor ve geçerli planı sağlıyor. Bu süreç çalışmadan hesap seçimi tek başına anında veri çekimini garanti etmiyor. Üç haftalık dönüş ve canlı teslim bu sonuçla kapanmaz.

### 28 Aralık 2026 · A–F devir kaydı

[Hesap ve geçmiş kararlarının](#f05-kararlar) otomatik başlatma bölümü [D02’ye](D02-REFRESH.md#d01-baslatma), Shopify gönderimi ve rapor ekranı bölümü [D05’e](D05-SHOPIFY-ANALIZLER.md) devredildi. Her kaynak kimliği için karşılık gelen sonuç ilgili denetimde kaydedilecek. Bu devir uygulama veya test sonucu değildir.

<a id="f05-kapanis"></a>
### 28 Aralık 2026 · F05 kapandı · F06 başladı

Fırat’ın onayıyla F05’in Faz 1 kapsamındaki 20 kabul koşulu karşılandı. 27 Aralık’taki 17 sonuca, c3bc07b3 üzerinde bağımsız tekrar edilen F05.4, F05.9 ve F05.15 eklendi. Önceki açık kayıtlar o tarihteki durumu gösterir. 20 maddenin tamamı son sürümde yeniden çalıştırılmadı.

F05.17’de üç sağlayıcı kendi hesabını kullandı. [Eşzamanlı işlerin tamamlanması](D02-REFRESH.md#f05-17-kilit) D02’de açık. F05.10 hazır kota ile geçti. [Kota hazırlığı ve otomatik başlatma](D02-REFRESH.md#d01-baslatma) D02’de, [Shopify geçmişi ve mükerrer teslim](D05-SHOPIFY-ANALIZLER.md) D05’te izlenir.

### F06 · Günlük iş oluşturma · Başlangıç

[12 senaryo](D01-F-V1.md#L134). Önceki kanıtlara göre F06.1–6, F06.9 ve F06.11 geçti. F06.7 ve F06.8 yerelde düzeltildi, bağımsız tekrar açık. F06.10’da yeniden bağlantı sonrası eksik dünkü işin gerçek adayla hazırlanması doğrulanacak. F06.12 bütünüyle D02’ye ait. Bu geçişte test çalıştırılmadı.

### 28 Aralık 2026 · F06.1–11 bağımsız tekrarı · F06 açık

Ürün c3bc07b3. 10 kabul koşulu karşılandı, F06.10 başarısız. 17.11 izole PostgreSQL, 186 migration, pg_cron hariç. HTTP yanıtları sentetik. Canlı servis, rapor ekranı ve CI kapsam dışı. İlk bağlantı ve 1 Aralık’tan beri bağlı hazır hesaplar ayrı kurulumlardır.

| Madde | Gözlem | Yerel kanıt |
|---|---|---|
| F06.1 | Shopify ürün ve varyant kontrolü candidate_verified_in_shop döndü. | F06.1.json |
| F06.2 | Hazır Meta act_123 için 1 aday. | eligible-2_M.json |
| F06.3 | Hazır Google Ads 123 için 1 aday. Merchant seçimi ve kota hedefi 99. | eligible-3_G.json |
| F06.4 | Hazır Klaviyo account-123 için 1 aday. | eligible-4_K.json |
| F06.5 | Bir mağazada üç ayrı hesap için 3 aday. | eligible-5_MGK.json |
| F06.6 | Tek bağlı sağlayıcıyla ayrı ayrı yalnız doğru aday. | eligible-6_M.json, eligible-6_G.json, eligible-6_K.json |
| F06.7 | Üç sağlayıcıda hesap seçimi beklerken 0 aday. Önceki hatanın yerel düzeltmesi doğrulandı. | F06.7_*.json |
| F06.8 | Products erişimi kaldırılınca her sağlayıcı authority_required ile durdu. İş paused, sağlayıcı veri isteği ve yeni ham kayıt sayısı 0. | revoked-*.json |
| F06.9 | 27 Aralık için ilk iş kabul edildi, tekrar reddedildi. Üç sağlayıcıda hesap başına 1 iş kaldı. | duplicate-*.json |
| F06.10 | Aynı hesaba yeniden bağlanınca 27 Aralık eksikti. Meta v8, Google Ads v10, Klaviyo v6 için source, not_due, 0 aday, 0 devam kaydı ve 0 iş. | verify-10_M.json, verify-10_G.json, verify-10_K.json |
| F06.11 | İlk bağlantıda uygulama 0 kota bağlamı, işlem ve rota oluşturdu. Ayrı hazırlıkta prova aracı Shopify dahil sağlayıcı başına 3 bağlam ve Meta 9, Google 8, Klaviyo 15 rota ekledi. | F06.11.json, verify-11.json, eligible-*.json |

F06.2–6 yeni bağlantıların ilk kontrolünde not_due görüldü. Aynı yeni hesabın bekleyerek uygun hale gelmesi sınanmadı. F06.12 çalıştırılmadı ve D02’de açık.

**F06.10 etkisi ve kod izi.** Aynı hesaba yeniden bağlanan kullanıcı için eksik dünün işi hazırlanmadı. 20261228131500 içindeki sync_refresh_account aynı hesapta erken dönüyor. 20261228152000 tetikleyicisi etkin kota bağında hesap kimliği değişimine bağlı. Yeniden bağlantı seçim değişiminden ayrı incelenmeli. Hazır kota bağlamı ve eksik kota bağlamı arasındaki farkı düzeltmeden önce ayır. Henüz ürün değişikliği yapılmadı. Otomatik başlatma F06.12’de ayrı kalır.

Yerel prova dizini F06-independent-c3bc07b3/proof. Çalıştırılan araçlar plan.mjs, independent.mjs, products.mjs, repeat.mjs, duplicate.mjs, eligible.mjs. Eski şablonun base/change alanları yerine çalışan çalışma ağacı ve uygulanan migration listesi f06-runtime.json ile doğrulandı.

### 28 Aralık 2026 · F06.10 yerel düzeltme · 52e11ff8 · Bağımsız tekrar açık

**Kök neden ve etki.** F05 iş hazırlığı, etkin kota kaydında hesap kimliği değişimine bağlıydı. Aynı hesaba dönüşte önceki günün verisi eksik olsa da yeniden bağlantı zamanı dünü dışarıda bırakıyor, iş oluşmuyordu. İlk provada kota bağlamı da yoktu.

**Değişiklik.** 20261228160000 geçişi, tamamlanan bağlantı işlemi sonunda son kopuşta kullanılan hesabı güncel seçimle karşılaştırır. Google Merchant bağını ve Klaviyo kurulum maliyet kaydını kontrol eder. F05 ile ortak tarih ve makbuz kontrolü yalnız hesap saat diliminde dünü hazırlar. Kota üretmez, izin veya harcama geçmişi değiştirmez. Otomatik çalıştırma D02 / F06.12’de kalır.

| Sağlayıcı | Dün eksik, kota bağlamı yok | Dün tamamlanmış, aynı hesap yeniden bağlandı |
|---|---|---|
| Meta | act_123 için 27 Aralık tek pending kayıt ve 1 aday | act_99000555 için previously_stored, yeni iş yok |
| Google Ads | 123 için 27 Aralık tek pending kayıt ve 1 aday | 9900022222 için previously_stored, yeni iş yok |
| Klaviyo | AbC123 için 27 Aralık tek pending kayıt ve 1 aday | QwF456 için previously_stored, yeni iş yok |

**Kanıt.** İzole PostgreSQL 17.11, 186 migration üzerine her kopyada yeni migration, pg_cron yok. tests/fixtures/d01-same-account-reconnect.mjs, yerel F0610-local-59875 içinde missing.log, m.log, g.log, k.log. Eksik gün bileti kuyruk kontrolünden önce doğrulandı. Aday okuması için prova bütçesi ve kuyruk sınırları kullanıldı. Tam gün için önce hazır hesapla gerçek Dataset yazımı ve iş kapanışı yapıldı. Sonra aynı gün bağlantı kesilip aynı hesaba dönüldü. Sağlayıcı HTTP ve Shopify teslimi sentetik. 19 regresyon testi, migration takibi, OAuth ve ham kayıt korumaları geçti. Üç haftalık kesinti, otomatik çalıştırma, canlı Shopify teslimi, ortak DB ve CI bu çalışmanın dışında.

### 28 Aralık 2026 · F06.10 bağımsız tekrar · 52e11ff8

Önceki hatanın nedeni, etkisi ve düzeltmesi yukarıdaki iki kayıtta. Aynı denetçi izole PostgreSQL’de 187 migration ile 6/6 yerel kontrolü doğruladı. Aynı hesaba dönüşte 27 Aralık eksikse hesap saat diliminde yalnız dün için 1 bekleyen kayıt ve 1 aday oluştu. Meta bağlantısı 3→8, Google Ads 4→10, Klaviyo 2→6. Ayrı tamamlanmış gün provalarında üçünde de finished/previously_stored, claim=null görüldü. Tek işin kimliği, günü, fence ve kaynak kayıtları korundu.

Google’da 8 kaynak grubunun 6’sı dönüş öncesinde ve sonrasında pending kaldı. Bunların tüketimi doğrulanmadı. Meta ve Google paralel hazırlıkta PostgreSQL 57014 aldı, süreler değişmeden yeni veritabanlarında seri tekrar geçti. Uzun kesinti sınanmadı. HTTP ve Shopify teslimi sentetik. Otomatik başlatma F06.12 ile D02’de. Kanıt dizini F0610-independent-52e11ff8/proof ve postgres.json. F06.10 kabulü iş hazırlığı ve mükerrer iş kontrolüyle sınırlıdır.

<a id="f06-kapanis"></a>
### 28 Aralık 2026 · F06.10 kapandı · F07 başladı

Fırat’ın onayıyla F06.10 kapandı. Yukarıdaki ilk hata, yerel düzeltme ve bağımsız tekrar birlikte geçerlidir. F06.1–11 için Faz 1 kabulü 11/11. [F06.12 otomatik başlatma](D02-REFRESH.md#L104) D02’de açık.

**Ayrı bulgu G-RET-01.** 52e11ff8 üzerinde izole PostgreSQL 17.11, 187 migration, sentetik HTTP. 27 Aralık işi tamamlandı. Yeniden bağlantı öncesi ve sonrası sekiz grubun durumu aynı kaldı. 1 hesap performansı ve 2 ürün performansı consumed. 3 Merchant bağlantısı ve ürünleri, 4 ürün adayı doğrulaması, 5 ve 7 kaynak kuralı incelemeleri, 6 ve 8 kabul edilen ürün eşlemeleri complete ve pending. Tüm gruplarda bağımlılık var. Üçüncü grubun saklama tarihi 28 Mart 2027, diğer beş bekleyen grubunki 28 Aralık 2029. Tarihler bu provaya özgü. Süre sonu fiilen çalıştırılmadı. Bekleyen durumun satış kaybı veya mükerrer iş yarattığı görülmedi. Yerel kanıt F0610-retention-52e11ff8/proof/retention.json ve completed-google_ads.json. [D03 tüketim incelemesi](D03-HAM-KAYIT.md#g-ret-01) ve [D04 saklama incelemesi](D04-VERITABANI.md#g-ret-01) açık.

**F07 giriş durumu.** [26 senaryo](D01-F-V1.md#L151). İlk bağımsız denetimde F07.1–25 geçti. F07.26 için ortak hazırlık 23514 ile kesildi. 4314c441 sonrası yerel tekrar 3/3 geçti (satır 286). Güncel sürümde bağımsız F07 tekrarı yapılmadı.

### 28 Aralık 2026 · F07 bağımsız tekrar · 52e11ff8

[26 ayrı sonuç ve kanıt dizini](D01-F07-52e11ff8.json) · Yerel Faz 1 sonucu 26/26. İlk denetim kaydı korunur. Aynı denetçi izole PostgreSQL 17.11, 187 migration ve sentetik HTTP ile çalıştı. Yerel F07-independent-52e11ff8 dizinindeki 33 ana varyant ve 6 ek kanıt dosyası okunabildi. Senaryo kimliği, işlem ve beklenti 26/26 eşleşti. pg_cron, canlı sağlayıcılar, gerçek ekran, tüm rapor hesapları ve FX kapsam dışı.

F07.26 ilk koşumda 23514 nedeniyle hesap seçimi bekleme nedeni yazılamıyordu. 4314c441 düzeltmesi sonrası bağımsız tekrarda Meta, Google Ads ve Klaviyo için pending_account_selection kalıcı olarak okundu. İş ve kaynak isteği oluşmadı. F07.18 geçmiş maliyeti olan ayrı hesapta sınandı. F07.25 kota kayıtlarının kaynağını doğrular. Otomatik hazırlık D02 kapsamında kalır.

<a id="f07-kapanis"></a>
### 28 Aralık 2026 · F07 kapandı · F08 başladı

F07 Faz 1 kabulü [26/26](D01-F07-52e11ff8.json). Ürün 52e11ff8. F07.25 kota kayıtlarının kaynağını doğruladı. Otomatik kota hazırlığı D02’de kalır.

[F08 sağlayıcı bağımsızlığı](D01-F-V1.md#L182) ilk denetiminde Faz 1 kapsamındaki 11 senaryonun 9’u geçti. F08.10 için Products izni kaldırıldığında üç sağlayıcıda da kaynak isteği ve yeni ham kayıt olmadan işin durakladığı yerelde görüldü. F08.13 için bir hesap seçimi beklerken diğer iki sağlayıcının kuyruk hazırlığının korunduğu üç ayrı yerel denemede doğrulandı. Bu iki düzeltmenin F08 kapsamında bağımsız tekrarı açık. Güncel sürüm için henüz F08 sonucu verilmedi.

[Faz 2’ye devredilen yedi senaryo](D02-REFRESH.md#L105) F08.6, F08.7 ve F08.14–18. Faz 1 başarı sayısına dahil edilmez.

### 28 Aralık 2026 · F08 Faz 1 bağımsız tekrar · 52e11ff8

[11 ayrı sonuç ve kanıt yolları](D01-F08-52e11ff8.json). 11/11 kabul koşulu sağlandı. Aynı denetçi izole PostgreSQL 17.11, 187 migration ve sentetik HTTP ile 19 ana varyantı çalıştırdı. 18 günlük iş tamamlandı. Yerel F08-independent-52e11ff8 dizininde 76 farklı JSON kanıtı okundu. Kalıcı listedeki 11 kimlik, işlem ve beklenti eşleşti. Shopify teslimi sentetik. Canlı işlem, otomatik zamanlama ve D02’ye ayrılmış yedi senaryo kapsam dışı.

F08.10 ilk denetimde Products kontrolü geç yapıldığı için veri alınıyordu. Tekrarda üç iş veri isteği olmadan authority_required ile durakladı. F08.13 ilk denetimde eksik hesap diğerlerinin de hazırlığını durduruyordu. Üç ayrı tekrarda eksik hesap kaydedildi, kalan iki hesap aday oldu. Bu maddede günlük iş başlatılmadı. F08.5 ve F08.9 üçer varyantta okuyuculara kadar, ayrıca Klaviyo yetki reddi ve Google yarım kurulumunda diğer iki sağlayıcının günlük iş kapanışına kadar sınandı.

F08.10 üç sağlayıcıda ve F08.12 Meta’da ilk ortak ön kontrolde 57014 zaman aşımı gözlendi. Bu dört deneme izin ve abonelik kontrolü için başarı sayılmadı. Yeni izole veritabanlarında aynı ayarlarla tekrarlandı. Beklenen izin ve abonelik duraklamaları doğrulandı. Zaman aşımının nedeni giderilmiş sayılmıyor.

<a id="f08-kapanis"></a>
### 28 Aralık 2026 · F08 Faz 1 kapandı · F09 başladı

Fırat’ın onayıyla F08 Faz 1 [11/11 bağımsız sonuç](D01-F08-52e11ff8.json) üzerinden kapandı. F08.10 ve F08.12 ilk denemelerindeki dört 57014 zaman aşımı performans açısından çözülmüş sayılmadı. [D02’deki yedi senaryo](D02-REFRESH.md#L105) açık.

[F09’un 15 senaryosunun](D01-F-V1.md#L205) her biri iki fazlı. Faz 1 kurulum ve iş uygunluğunu, [D02](D02-REFRESH.md#L106) otomatik başlamayı ve çalışmayı sınar. İlk bağımsız Faz 1 incelemesinde 9 başarılı, 2 başarısız, 4 çalıştırılamadı. Güncel sürüm için henüz F09 tekrarı yok.

- F09.3 ve F09.5 ilk denetimde 23514 ile durdu. Google Merchant ve Klaviyo maliyeti bekleme adımları düzeltmeden sonra yerelde geçti. Bağımsız tekrar gerekli.
- F09.7 üç ayrı kurulum saati, F09.11 kurulumun önceki günü, F09.12 on günlük kesinti sonrasındaki tek günlük hedef ve F09.13 tamamlanmış işin aynı hesapta korunması ayrı doğrulanacak. F06.10’un aynı gün yeniden bağlantı kanıtı F09.13 için ilgili, F09.12 için yetersiz.

### 28 Aralık 2026 · F09 bağımsız Faz 1 tekrarı · 52e11ff8 · Açık

[15 ayrı sonuç](D01-F09-52e11ff8/F09-summary.json) · [Yöntem ve sınırlar](D01-F09-52e11ff8/F09-method.txt). Kalıcı 15 kimlik, işlem ve beklenti eşleşti. F09-independent-52e11ff8 altında 39 farklı JSON kanıtı okundu. Ürün değişikliği yapılmadı. İzole PostgreSQL ve sentetik HTTP. Faz 2 otomasyonu çalıştırılmadı.

Denetçi kararı 5 başarılı (1, 3, 5, 12, 13), 10 başarısız (2, 4, 6–11, 14, 15). İlk denetimden farklı olarak dünün ilk işe uygunluğu ilgili her maddede zorunlu tutuldu. Bu sonuç on bağımsız hata veya gerileme göstermiyor. Üç sağlayıcıda da yeni kurulumda dün hesaplanıyor ancak plan unavailable_eligibility_boundary ve kuyruk not_due. Bu iki kontrolü ayrı incele. [D02’deki önceki bulgu](D02-REFRESH.md#L110) ile ilişkili. F09.8–10’da günlük anahtar korundu. Başlamış bir işin devamı veya zamanlanmış iş ile çakışma kanıtlanmadı.

F09.3 ve 5’te 23514 tekrarlanmadı. F09.7’de farklı yerel saatler ve ayrı planlama girdileri kullanıldı, kurulumlar arasında gerçek saatler geçmedi. F09.12’de geçmiş başlangıç verisiyle 18–28 Aralık dönüşü yalnız 27 Aralık için aday verdi. F09.13’te yeni iş açılmadı. F09.14’te önceden uygun hesaplarda tamamlanmış güne ait bekleyen kayıt yeni kaynak isteğine yönelmedi. İlk gün kurulan hesaplarda eksik dün için aday oluşmadı.

### 28 Aralık 2026 · F09 Faz 1 bağımsız tekrar · a979e70d

[15 ayrı sonuç](D01-F09-a979e70d/F09-summary.json) · [Yöntem ve sınırlar](D01-F09-a979e70d/F09-method.txt). Kalıcı 15 kimlik, işlem ve beklenti eşleşti. 15/15 başarılı. F09-independent-a979e70d altında 42 JSON kanıtı açıldı. PostgreSQL 17.11, 188 migration, sentetik HTTP. İlk denetim saklandı.

**Neden ve etki.** İlk bağlantıda veri okuma sınırı seçim anıydı. Dün hesaplanıyordu ancak işe uygun bulunmuyordu. Yerel SQL, ilk doğrulanmış kurulumda yeniden bağlantıyla aynı takvim kuralını kullanıyor. OAuth tarihini ve maliyet tarihini değiştirmiyor. İlk kurulum otomatik bildirim, kota veya başlatma eklemiyor. Google Merchant ve Klaviyo maliyeti tamamlanmadan aday oluşmadı.

**Kontrol.** Sekiz yerel kurulum kontrolü, 19 regresyon testi, OAuth, ham kayıt ve migration takibi geçti. Bağımsız denetimde 54 ölçümde yerel gün başlangıcı, kaynak, kuyruk ve aday tarihi eşleşti. Eski prova bağlantı saatini plan girdisi yapıyordu. Gerçek yetkili adayın eligibleFromMs alanı esas alındı. F09.8–10 adayın korunduğunu gösterir. Gerçek zamanlı çakışma, otomatik ilk çalışma ve kota üretimi D02’de açık.

**Ek kayıt.** F09.14 Klaviyo tamamlanmış gün hazırlığında ilk okuma zaman aşımı, aynı koşullarla yeni veritabanında başarılı tekrar. Zaman aşımının nedeni giderilmiş sayılmıyor. Google 6 pending paket G-RET-01 kapsamında. Ortak DB, canlı servis, CI, merge ve yayın yok.

<a id="f09-kapanis"></a>
### 28 Aralık 2026 · F09 Faz 1 kapandı · F10 başladı

Fırat’ın onayıyla F09 Faz 1 [15/15 bağımsız sonuç](D01-F09-a979e70d/F09-summary.json) üzerinden kapandı. Ürün a979e70d. [F09.1–15 otomatik çalışma](D02-REFRESH.md#L106) Faz 2’de açık. F09.14 Klaviyo hazırlığındaki ilk zaman aşımı ve başarılı tekrar yukarıda korunuyor.

[F10 kullanıcı işlemlerinin gerekliliği](D01-F-V1.md#L225) kapsamında 12 senaryonun tamamı Faz 1’de. İlk denetimde 11 başarılı, F10.11 başarısız. 90 USD ve 90 CAD kayıtları korunmuş, EUR analiz hesabında rapor girdisinde tutar görülmemiş. FX girdisine tutar ve fatura dövizinin aktarımı ayrıca izlenecek. [Gerçek kur dönüşümü ve Shopify raporlama dövizi](D01-B3-FX.md) ayrı kabulde kalıyor. Güncel sürüm için F10 tekrarı henüz yapılmadı.

### 28 Aralık 2026 · F10 Faz 1 bağımsız tekrar · a979e70d · Açık

[12 sonuç](D01-F10-a979e70d/F10-summary.json) · [Yöntem ve sınırlar](D01-F10-a979e70d/F10-method.txt) · [Kullanıcı işlemleri](D01-F10-a979e70d/F10-actions.txt). Kalıcı listedeki 12 kimlik, işlem ve beklenti eşleşti. 25 ayrı kanıt dosyası F10-independent-a979e70d altında okundu. İzole PostgreSQL ve sentetik HTTP. 11 başarılı, F10.11 başarısız.

F10.11 · EUR analiz hesabında 90 USD ve 90 CAD ayrı ayrı doğru kaydedildi. Geçerli maliyet dönemi olan ayrı USD hesap örneklerinde aynı dövizde 90 USD günlük 1+2 USD olarak dağıtıldı. CAD için iki kanal boş kaldı. Doğal günlük yolda FX çözücüsü yoktu. Ek denemelerde gerçek FX işlevine giren iki e-posta satırında hem USD hem CAD örneklerinde maliyet ve fatura dövizi eksikti. Girişten sonra execution_unconfirmed. Kök neden ve çözüm henüz belirlenmedi. [Gerçek kur dönüşümü](D01-B3-FX.md) ayrı kabul.

F10.2 · Orders okuma işlevi izni kullanıyor. Otomatik çağrı ve nihai rapor tüketimi sınanmadı. F10.12 · Gereksiz zorunlu kurulum işlemi görülmedi. Tek seçenekli üç yeniden kayıt ve üç teknik kanıt düğmesi normal kurulum için gerekmiyor. Ürün değişikliği yapılmadı.

<a id="f1011-devir"></a>
### F10.11 · Faz 1 değerlendirmesi ve devir

Fırat ile mutabakat doğrultusunda fatura tutarı ve dövizinin Settings kaydı doğrulandı. [F10.11 ilk kapsamıyla başarısız ve açık](D01-F10-a979e70d/F10-summary.json). Eksik kısımlar [D03 Dataset girdisi](D03-HAM-KAYIT.md#f1011-fx), [D02 günlük refresh bağlantısı](D02-REFRESH.md#f1011-fx) ve [FX ve raporlama dövizi kabulü](D01-B3-FX.md#f1011-fx) altında takip edilecek. F02.25 de D02’de açık. Bu devir bir düzeltme veya yeni test sonucu değildir.
