# D01 E01.5 · Bağımsız yerel tekrar · 25 Aralık 2026

**Hedef** 8af81c5fc3fe8b4dc73cc8d4e647a00fd4ed6e85, önceki dfcd149c0d41fb612bf0b38c65dcb59d237e69f0. Günlük pencere 1 Kasım 2026 UTC. Sabit sentetik veriler, kaynaklar, kabul ölçütleri ve replay.ps1’in süre ayarları korundu. Eski sonuçlar yeni kanıt sayılmadı. 175 migration uygulandı. Yeni 20261225210000_d01_meta_bound_refresh_checks.sql, kabul anında denetlenen zaman dilimini bağlı Meta işi içinde tekrar kullanıyor.

## Meta · reklam ürünü

createMetaDailyRefreshExecution 27.812 ms içinde tamamlandı. Önceki süreli koşumda 91.089 ms’lik SQL aralığında ürün sorguları yapılamamıştı. 27 kota bağlamı sorgusu toplam 70.075 ms sürmüştü. Bu koşumda 33 sorgu toplam 1.087 ms. Bunlar farklı yerel koşumlar, tek başına genel performans garantisi vermez.

- Shopify çevrimdışı oturum okuması 8 kez. test.myshopify.com için read_products kontrolü, 101 ve 202 için ürün/varyant sorguları ve 3 kota geri bildirimi. Tümü request_intent aşamasında. 101 doğrudan ürün. Varyant 202’nin ana ürünü 102.
- PostgreSQL’de 2 zarf, 4 şifreli sayfa. Makbuz ve içerik doğrulandı. Dataset commit 15.733 ms, inspect 161 ms, finish 125 ms. 4 kaynak sayfası ve 5 sonuç satırı. Kimlik bağı product_context.shopify_intent_product üzerinde. Ortak kural ve eşleme tablosuna yazım beklenmiyor.
- Reklam 13’te 101 için 3 tıklama ve 6 USD, 102/202 için 2 tıklama ve 4 USD. Reklam 14’te 101 için 1 tıklama ve 2 USD. İki reklam satırı 5/10 ve 1/2. Toplamlar 6 tıklama ve 12 USD. Satışsız normal örnekte 0 satış satırı. Satış kimliği değerlendirilmedi.

## Google Ads · seçili Merchant 99

createGoogleDailyRefreshExecution 56.252 ms. 133 kota bağlamı sorgusu toplam 3.550 ms. Geçen sürümdeki gibi 0 kural ve 0 eşleme ile başladı. googleIdentity, productIdentity, sourceRules, planFor, readDecision veya özel Admin sağlanmadı.

- Shopify çevrimdışı oturum okuması 8 kez, izin ve 123/456 ile 124/457 ürün-varyant sorguları, 3 geri bildirim. Tümü request_intent aşamasında.
- 8 zarf, 29 şifreli sayfa, 2 kaynak kuralı, 2 aday ve bunların yerini alan 2 verified eşleme, 6 kayıtlı rapor bağlantısı. Dataset ilk iki paketten 20 sayfaya bağlı. Diğer 6 zarf pending. Üst seviye ham kayıt bayrağı mappingVerified=false. Eşleme kanıtı SQL verified satırları ve üç roldeki mapping ID’leri.
- Gerçek stage 136 ms, publish 4.300 ms, inspect 158 ms, finish 154 ms. 2 PD, 2 performans ve 2 satış satırı. PMax 21, ürün 123/456, kanal 521 için 10 tıklama, 20 USD, 2 birim, 100 USD. Shopping 22, ürün 124/457, kanal 422 için 15 tıklama, 30 USD, 3 birim, 150 USD. Toplam 25 tıklama, 50 USD, 5 birim ve 250 USD. PMax performans satırında genel channel_id null. Ayrı tıklama ve harcama provenance bağları 521. Satış ve PD de 521. Tarihsel kesintisiz ağaç kanıtı olarak kabul edilmedi. Adetten Purchase çıkarılmadı.

## Klaviyo · Campaign ve Flow

İlk yeni koşum 7.053 ms içinde operations.read_refresh_preflight_snapshot üzerinde SQLSTATE 57014 ile durdu. 5 saniyelik SQL sınırı aşıldı. Sağlayıcı çağrısı, Shopify oturumu, ham kayıt ve Dataset yazımı başlamadı. Kanıt klaviyo-preflight-timeout.json. Yeni boş klonda aynı girdiler ve aynı limitlerle bağımsız koşum tamamlandı. Önceki sürümdeki ilk hata bundan farklıydı, Dataset commit aşamasında 5 saniye sınırı aşılmıştı.

createKlaviyoDailyRefreshExecution 95.553 ms. 107 kota bağlamı sorgusu toplam 3.975 ms. İş bütçesi app/lib/refresh/klaviyo-raw-server.server.js satır 59 gereği min(başlangıç + 150.000 ms, plan.expiresAt). Test planının başlangıç geçerliliği 600.000 ms. 90 saniye Meta ve Google sınırı. run.mjs satır 66–73 ve klaviyo.json started/elapsedMs üzerinden ölçüm 21:11:59.899Z ile 21:13:35.452Z arasında. Günlük yürütücünün kurulumu öncesinden run.close() sonrasına kadar geçen gerçek duvar süresi. Klon, hazırlık ve ayrı son SQL gözlemi hariç. Dış HTTP sentetik olsa da pacer değiştirilmedi. klaviyo-raw-collection.server.js satır 18 her Campaign ve Flow ailesinde 31.000 ms aralık uygular. Üçer turun hemen öncesindeki son SQL başlangıçları Campaign için 21:12:08.233, 21:12:39.617, 21:13:11.011 ve Flow için 21:12:09.290, 21:12:40.439, 21:13:11.931 UTC olarak kaydedildi.

- Shopify çevrimdışı oturum okuması 10 kez. İzin, katalog, 101 ve 102/202 sorguları request_intent aşamasında. 4 kota geri bildirimi. Önceden yüklenmiş Admin veya loadClickIdentity yok.
- Gerçek PostgreSQL’de 3 zarf, 23 sayfa, 11 PD satırı (6 mesaj, 3 tıklama paketi ve 2 intent paketi), 9 satış satırında doğru shopify_sale_product. Ortak eşleme tablosuna yazım beklenmiyor. commit 4.433 ms, inspect 137 ms, finish 166 ms. 23 kaynak sayfası makbuzla eşleşti.
- Campaign 101 için e-posta, SMS, WhatsApp tıklamaları 1/3/3, satışlar 75/20/20 USD, birimler 3/1/1. Flow 102/202 için aynı sırayla 1/3/3, 50/20/20 USD, 2/1/1. Altı mesajda birer satın alma. Toplam 14 tıklama, 6 satın alma, 9 birim ve 205 USD. Önceki günün bir tıklaması toplama katılmadı. Her mobil mesajda satılan ürüne iki, diğer ürüne bir tıklama. Mobil harcamalar her grupta SMS 12 ve WhatsApp 9 USD. E-posta spend_value null, sıfır sayılmadı. Aylık tahmin rapora dağıtılmadı. Campaign e-posta satışında channel_id null, klaviyo_open_sale ve klaviyo_open_purchase alanları campaign-msg değerini taşır.

## Kanıt ve sınırlar

Önceki checks.json karşılaştırması Meta 5/15 → 15/15, Google 20/20 → 20/20 ve Klaviyo 31/31 → 31/31. Yeni shopify-checks.json ek 24/24 kontrol. Her üçünde de farklı sıfır başlangıçlı klon, aynı test.myshopify.com, gerçek Shopify SDK, şifreli oturum, read_products, gerçek kota, ham kayıt, kaynak açma ve içerik kontrolü, Dataset commit ve inspect, matched makbuz ve finish true gözlendi. Her sağlayıcı için *-summary.json süreleri ve Shopify çağrılarını, meta.json, google_ads.json ve klaviyo.json olayları ve ayrı SQL gözlemiyle geri alınan fiziksel satırları içerir. Kaynak HTTP örnekleri fixture.mjs ile sabit commit’in test dosyalarından alınır. Tam sağlayıcı gövdeleri ve kimlik bilgileri saklanmadı.

İzole PostgreSQL 17.11, 127.0.0.1:59235, 175 migration ve dört kaynak rolü hazırlığı. pg_cron uzantısı ve iki schedule satırı gömülü pakette yok. Yerel kurulum ve bağımsız son gözlem postgres ile, ürün SQL’i kendi rolleriyle çalıştı. pg.Pool yalnız yerel bağlantı ve sorgu süre gözlemi için yönlendirildi. SQL sonucu taklit edilmedi. İş sahibi, izin ve bağlantı durumu, seçili Merchant 99, email maliyet dönemi ve kota yapılandırması sentetik. Dış HTTP ve Shopify teslim alıcısı ikame. delivered yerel alıcı sonucudur. Başarılı koşumların hepsinde kaynak ve coordinator sorgu sınırları 5.000 ms, Dataset 30.000 ms. Önceki Google tekil koşumu 5.000 ms Dataset kullanmıştı. Bu tekrarda önceki ortak replay.ps1’in 30.000 ms ayarı uygulandı. Gerçek iş sınırları Meta ve Google 90 saniye, Klaviyo 150 saniye.

Bu kabul yalnız söz konusu normal çevrimdışı ürün kimliği akışını ve Conversions kaynak/Dataset alanlarını kapsar. Diğer kampanya türleri ve alt tipler, katalogsuz ve Search, diğer raporlar, Shopify gönderim yükü, gönderim sonucu ve Analizler ekranı, ekran düzeyinde tüm boyutlar, CPC, Sales After Spend ve ROAS ile satır ve toplam karşılaştırmaları açık. Yazılı toplamlar yerel aritmetik. Canlı sağlayıcı, ortak DB, F01, zamanlayıcı, dağıtım, push ve merge yok.

Yerel HEAD 8af81c5f, GitHub Connector main ve origin/main 39fc8e39. Varsayılan OAuth ve ham kayıt guard'ları önceki REVISION_APPEND_REQUIRED hatası yerine geçti. OAuth 688 korunan dosya ve 151 değişiklik, ham kayıt 1.072 ve 235. Yerel kontrol CI veya merge kabulü değildir. Kanıtlar oauth-guard.txt ve raw-guard.txt.

[66 karşılaştırma](checks.json) · [24 Shopify ve SQL kontrolü](shopify-checks.json) · [İlk Klaviyo koşumu ve D02 devri](../D02-REFRESH.md#klaviyo-e015)

Bu kayıt yerel raporun sonuç bölümüdür. Tekrar araçları ve ayrıntılı günlükler yerel denetim paketindedir.
