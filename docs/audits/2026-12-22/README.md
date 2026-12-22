# AdsTable — Teknik Denetim V1 (Arşiv)

22 Aralık 2026 · [PR #528](https://github.com/fyilanli-oss/ads-table-embedded/pull/528)

**Tarihsel kayıt.** V1, inceleme tarihinde bilinenleri ve o günkü önerileri saklar. Kapsam eksikleri nedeniyle bu arşivden nihai geliştirme kararı, çalışma sırası veya ürün kabulü çıkarılmamalı. Altıncı denetçi üç kısmi tekrar ve iki ek inceleme önerdi. Bu tekrarlar yürütülmedi. Birleşik iş planı hazırlanmadı.

| Denetim | Açıklamalı okuma | Teknik kayıt |
| --- | --- | --- |
| Ön inceleme | [Genel değerlendirme](00-on-inceleme/AdsTable-Teknik-Denetim-2026-12-22.md) · [HTML](00-on-inceleme/AdsTable-Teknik-Denetim-2026-12-22.html) | [İlk dört görüş](00-on-inceleme/) |
| 1 · Sınırlar | [17 öneri](01-sinirlar/Ornekler.md) | [216 kayıt](01-sinirlar/11-216-Kayit.csv) |
| 2 · Ham kayıt | [16 örnek](02-ham-kayit-dataset/Ornekler.md) | [Rapor](02-ham-kayit-dataset/12-Bagimsiz.md) |
| 3 · Veritabanı | [13 örnek](03-dataset-veritabani/Ornekler.md) | [Rapor](03-dataset-veritabani/15-Bagimsiz.md) |
| 4 · Shopify Analizler | [29 örnek](04-shopify-analizler/Ornekler.md) | [Rapor](04-shopify-analizler/18-Bagimsiz.md) |
| 5 · İş takibi | [85 kayıt ve beş eşleşme](05-is-takibi/Ornekler.md) | [Rapor](05-is-takibi/21-Bagimsiz.md) |
| 6 · Kurulum ve OAuth | [7 örnek](06-kurulum-oauth/Ornekler.md) · [64 soru, aranabilir HTML](06-kurulum-oauth/OAuth-64-Soru.html) | [Rapor](06-kurulum-oauth/24-Bagimsiz.md) |

[İlk dört incelemenin soru kontrolü](Ozel-Sorular-Kontrol.md) · [Tüm dosyalar ve SHA-256 değerleri](ENVANTER.md)

HTML belgelerini etkileşimli kullanmak için indirin. Ön incelemenin kod bağlantıları arşiv dalındaki dosyalara yönelir. İncelenen yerel sürümle satır farkları olabilir. Teknik kayıtlardaki satır numaraları inceleme tarihine aittir.

**İncelenen sürüm** `codex/eo07a-product-funnel` dalında `8c20cbab7b20f9c4295b2bce9202b38de6983b15` ve o tarihteki yerel değişiklikler. Bu belgelerin eklendiği `main` tabanı `39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6`. Bulguların kaynak satırları incelenen çalışma kopyasına aittir. Yerel kod değişiklikleri bu pakete dahil edilmedi. Uygulama öncesi ilgili bulgu hedef sürümde tekrar kontrol edilmeli.

## 1. Sınırlar ve kısıtlamalar

Denetçi 54 gruptaki 790 kayıttan değer seçimi açıklama gerektiren 327 kaydı yeniden değerlendirdi. 111 kontrol için koruma, 199 kayıt için ölçüm, 7 kayıt için değişiklik ve 10 kayıt için yeniden tasarım önerdi. Kaldırma önerisi yok. [327 kararın tamamı](01-sinirlar/08-327-Karar.csv) koruma kararlarını da içerir.

| Sorumlu alan | Müdahale | Ölçüm | Toplam |
| --- | ---: | ---: | ---: |
| Google | 4 | 36 | 40 |
| Klaviyo | 9 | 42 | 51 |
| Meta | 1 | 21 | 22 |
| Shopify | 3 | 33 | 36 |
| Ortak altyapı | 0 | 67 | 67 |
| **Toplam** | **17** | **199** | **216** |

Her kayıt bir kez sayılır. Ortak ölçümlerin hangi sağlayıcılarla ele alınabileceği dağılım dosyasındaki `applies` alanında yer alır. İlk Google paketindeki 27 ölçüm, Google'a özgü 36 ölçüme dahildir. Ölçüm planındaki 64 grup ortak hazırlık fırsatlarını gösterir. Gerçek çalıştırma sayısı henüz belirlenmedi.

### Kayıtların izlenmesi

11 numaralı dağılım güncel kapsamı, 10 numaralı değerlendirme önceki sıralama önerisini gösterir. Dosyalar arasında kayıt kimliğini kullanın. Ölçüm grubu kodu farklı bir alanı belirtir. HTML dosyalarını filtrelemek için indirip yerel tarayıcıda açabilirsiniz.

| Aşama | Okuma ve inceleme | Kaynak kayıtlar |
| --- | --- | --- |
| 05 · İlk tarama | [Envanter](01-sinirlar/05-Sinir-Envanteri.md) · [Teknik öneriler](01-sinirlar/05-Teknik-Duzeltmeler.md) | [HTML](01-sinirlar/05-Sinir-Denetimi.html) |
| 06 · Tekil sınırlar | [HTML](01-sinirlar/06-Sinir-Denetimi.html) | [790 kayıt](01-sinirlar/06-Sinirlar-Tek-Tek.json) |
| 07 · Teknik yanıtlar | [Yanıtlar](01-sinirlar/07-Yanitlar.json) | [Satır geçmişi](01-sinirlar/07-kaynak.json) |
| 08 · Denetçi kararları | [CSV](01-sinirlar/08-327-Karar.csv) · [HTML](01-sinirlar/08-327-Karar.html) | [JSON](01-sinirlar/08-Kararlar.json) |
| 09 · Ölçüm yöntemleri | [CSV](01-sinirlar/09-199-Olcum-Plani.csv) · [HTML](01-sinirlar/09-199-Olcum-Plani.html) | [JSON](01-sinirlar/09-Olcum-Plani.json) |
| 10 · Bağımlılıklar | [Değerlendirme](01-sinirlar/10-Degerlendirme.md) | [İlişkiler](01-sinirlar/10-Iliski.csv) |
| 11 · Sağlayıcı dağılımı | [CSV](01-sinirlar/11-216-Kayit.csv) · [HTML](01-sinirlar/11-216-Kayit.html) | [Denetçi dağılımı](01-sinirlar/11-Denetci-Dagilim.json) |

## 2. Ham kayıt → Dataset

İkinci denetçi önce bağımsız raporunu tamamladı. Ardından ilk incelemenin 216 kaydını karşılaştırdı ve iş sırasını önerdi. İlk rapordaki eşleşme alanları bu nedenle boş. Bağlantılar 13 ve 14 numaralı belgelerde yer alıyor.

| Adım | İnceleme | Kayıtlar |
| --- | --- | --- |
| 12 · Bağımsız inceleme | [16 bulgu ve kod önerileri](02-ham-kayit-dataset/12-Bagimsiz.md) | [Bulgu dizini](02-ham-kayit-dataset/12-Bulgular.json) |
| 13 · İlk denetimle karşılaştırma | [Karşılaştırma](02-ham-kayit-dataset/13-Karsilastirma.md) · [Birleşik okuma görünümü](02-ham-kayit-dataset/13-Denetim.html) | [216 kayıt](02-ham-kayit-dataset/13-216-Kontrol.csv) · [Eşleşmeler](02-ham-kayit-dataset/13-Eslesmeler.json) |
| 14 · İkinci denetçinin önerisi | [İş sırası ve kabul koşulları](02-ham-kayit-dataset/14-Is-Plani.md) | [Adımlar ve bağımlılıklar](02-ham-kayit-dataset/14-Is-Plani.json) |

**Kapsam.** 16 değerlendirme için 1 koruma, 6 uygulama adayı, 3 ölçüm, 3 ürün veya kapsam kararı ve 3 ek doğrulama önerildi. Bu sınıflandırma iş planına aittir. İlk teknik rapordaki karar etiketleri korunmuştur.

**Eşleşmeler.** İlk denetimden 20 kayıt, ikinci denetimden 8 bulguyla ilişkili. 23 bağlantının 11’i bağımlılık, 11’i ortak ölçüm. Aynı sorunu işaret eden tek çift Meta katalog taramasıyla ilgili `D03-04` ve `12-M02`. İlk listenin 216 kaydı değişmedi.

İnceleme statik olarak yürütüldü. Örnekler gözlenmiş mağaza sonuçları değildir. İş sırası dört inceleme sonunda yeniden değerlendirilecek.

## 3. Dataset ve veritabanı

Üçüncü denetçi 156 migration dosyasını ve 155 tipli uygulama çağrısını inceledi. Bağımsız raporunu tamamladıktan sonra önceki iki denetimin 232 kaydını karşılaştırdı. PostgreSQL üzerinde test veya performans ölçümü yapılmadı.

| Adım | İnceleme | Kayıtlar |
| --- | --- | --- |
| 15 · Bağımsız inceleme | [13 bulgu ve öneriler](03-dataset-veritabani/15-Bagimsiz.md) · [Dosya ve çağrı dizini](03-dataset-veritabani/15-Dizin.md) | [Bulgu dizini](03-dataset-veritabani/15-Bulgular.json) |
| 16 · Önceki iki denetim | [Karşılaştırma](03-dataset-veritabani/16-Karsilastirma.md) | [232 kaydın eşleşmeleri](03-dataset-veritabani/16-Eslesmeler.json) |
| 17 · Üçüncü denetçinin önerisi | [İş sırası ve kabul koşulları](03-dataset-veritabani/17-Is-Plani.md) | [Bağımlılıklar ve işlem notları](03-dataset-veritabani/17-Is-Plani.json) |

İlk denetimden 24, ikinci denetimden 6 kayıtla toplam 33 bağlantı kuruldu. 7 bağlantı aynı sorunu, 9 bağlantı bağımlılığı, 17 bağlantı ortak ölçümü gösteriyor. İlk denetimdeki yedi Q09 kaydı 15-13 kapsamında birlikte ele alınacak.

### Önerilen uygulama sırası

15 ile başlayan kimlikler bulgu numarasıdır. İlk güvenlik önceliği 15-01, ortak hazırlıkla paralel yürüyebilir. Aynı mağazada makbuz ve rapor satırlarının aynı hesaba ait olduğu doğrulanmadan 15-02 için yetki genişletilmemeli.

| Sıra | Bulgu | İş | Teknik önkoşul |
| ---: | --- | --- | --- |
| 1 | 15-11 | Veri durumlarının hangi birleşimlerine izin verildiğini belirle | — |
| 2 | 15-12 | Kopyalanmış SQL okuyucularının ortak kurallarını karşılaştır | — |
| 3 | 15-06 | Mağazalar arası kilit beklemesini ölç | — |
| 4 | 15-09 | Temizlikte atlanan kayıtların tekrar taranmasını incele | — |
| 5 | 15-01 | Funnel makbuzuyla satırların hesap ve bağlantı kimliklerini eşleştir | — |
| 6 | 15-04 | Klaviyo geçmiş erişimini farklı kurulum sıralarında doğrula | — |
| 7 | 15-05 | Geçmiş aramasında yerini yeni sürüme bırakan paketleri ayır | — |
| 8 | 15-03 | Aynı gün değişen Email maliyetinin geçerli kaydını seç | — |
| 9 | 15-13 | Klaviyo sorgularında sınır aşımıyla boş sonucu ayır | — |
| 10 | 15-07 | Geçmiş aramalarında sayfa başına sorgu maliyetini azalt | 15-04, 15-05 |
| 11 | 15-08 | Tıklama ve kaynak başına yinelenen sorguları ölç | 15-11, 15-13 |
| 12 | 15-10 | İlk gönderim ve geçmiş gün düzeltmelerinin sürüm kurallarını ayır | — |
| 13 | 15-02 | Funnel gönderim yetkisini ayrı onayla ele al | 15-01 |

Önkoşullar yalnız bu denetimin teknik bağımlılıklarını gösterir. Düzeltme ve yetki değişiklikleri ayrıca değerlendirilecek.

## 4. Dataset → Shopify Analizler

Dördüncü denetçi bağımsız raporunu sabitledikten sonra önceki 245 kaydı karşılaştırdı. Yerel dosya yolları incelenen çalışma kopyasının köküne göre kısaltıldı. Statik inceleme gerçek Shopify teslimini veya ekranda kabulü doğrulamaz.

| Adım | İnceleme | Kayıtlar |
| --- | --- | --- |
| 18 · Bağımsız inceleme | [29 değerlendirme](04-shopify-analizler/18-Bagimsiz.md) · [Dizin](04-shopify-analizler/18-Dizin.md) | [Bulgular](04-shopify-analizler/18-Bulgular.json) |
| 19 · Önceki üç denetim | [Karşılaştırma](04-shopify-analizler/19-Karsilastirma.md) | [245 kaydın eşleşmeleri](04-shopify-analizler/19-Eslesmeler.json) |
| 20 · Dördüncü denetçinin önerisi | [İş sırası ve kabul koşulları](04-shopify-analizler/20-Is-Plani.md) | [Bağımlılıklar ve işlem notları](04-shopify-analizler/20-Is-Plani.json) |

29 değerlendirmenin 5’i kod hatası, 11’i mimari risk, 3’ü ürün kararı, 4’ü ek doğrulama, 1’i ölçüm, 1’i platform kısıtı ve 4’ü korunacak davranış. Önceki 52 kayıtla 67 bağlantı kuruldu. Bunların 10’u aynı sorun, 38’i bağımlılık, 19’u ortak ölçüm.

18-29’daki hesap kontrolü Conversion için korunacak. Funnel için 15-01 çözülmeden 15-02 yetkisi açılmamalı. 18-02 ile 15-13 aynı sınır aşımını iki katmanda izliyor. Bu öneriler uygulama onayı içermez.

## 5. GitHub iş takibi

[Bağımsız inceleme](05-is-takibi/21-Bagimsiz.md) · [85 takip kaydı](05-is-takibi/21-Kayitlar.json) · [Karşılaştırma](05-is-takibi/22-Karsilastirma.md) · [Eşleşmeler](05-is-takibi/22-Eslesmeler.json) · [Devir önerileri](05-is-takibi/23-Is-Plani.md) · [İşlem kayıtları](05-is-takibi/23-Is-Plani.json)

İnceleme ana dalı ve seçili GitHub kayıtlarını kapsadı. Ortak test senaryosu kapsam dışıydı. Kapatılan PR metinleri seçilerek okundu. 274 teknik kimlikten 133’ü 33 takip kaydıyla ilişkilendirildi. 143 bağlantıdan 5’i aynı iş, 45’i bağımlılık, 93’ü ortak doğrulama. Devir ve iptal önerileri uygulanmadı.

## 6. Kurulum, OAuth ve sağlayıcı bağlantıları

| Aşama | Belgeler |
| --- | --- |
| 24 · Bağımsız inceleme | [Görev](06-kurulum-oauth/24-Gorev.md) · [Rapor](06-kurulum-oauth/24-Bagimsiz.md) · [7 bulgu](06-kurulum-oauth/24-Bulgular.json) · [1–54](06-kurulum-oauth/24-Yanitlar.json) |
| 25 · Önceki incelemelere etkisi | [Görev](06-kurulum-oauth/25-Gorev.md) · [Karşılaştırma](06-kurulum-oauth/25-Karsilastirma.md) · [Eşleşmeler](06-kurulum-oauth/25-Eslesmeler.json) · [55–64](06-kurulum-oauth/25-Yanitlar.json) |
| 26 · Bağımsız öneri | [İş sırası ve kısmi yanıtların koşulları](06-kurulum-oauth/26-Is-Plani.md) |

Karşılaştırmada ilk denetimin 790 kaydı dahil 933 farklı kimlik değerlendirildi. 63 kimlikle 68 bağlantı kuruldu. 64 sorunun 27’si tam, 37’si kısmi yanıtlandı. Yanıt durumu uygulamanın çalıştığını göstermez. Birinci, üçüncü ve dördüncü incelemeler için kısmi tekrar, ikinci ve beşinci için ek inceleme önerildi. Pilot, canlı ortam ve ekran kabulü yapılmadı.
