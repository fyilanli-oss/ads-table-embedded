# Bağımsız proje takibi önerisi

Bu öneri 21’deki 85 kaydın takip adreslerini ve kabul koşullarını gösterir. Nihai birleşik plan oluşturulmadı. Hiçbir GitHub kaydı, belge, paket veya çalışma durumu değiştirilmedi. “Kabul ölçütü” alanı bir koşuldur. Gerçekleştiği iddiası taşımaz.

**Güncel ürün sahibi kararı** bağımsız Comparison raporunu durduruyor. Conversion’dan türetme sonraya kaldı. [#409](https://github.com/fyilanli-oss/ads-table-embedded/pull/409) içindeki ortak Compare V1 tüketicisinin aynı ihtiyaç olduğunu gösteren kanıt yok. [Ana tablo 218](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L218) ve [Execution Plan 140](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L140) eski ihtiyacın kaynaklarıdır. Buradan yeni iş veya otomatik PR çıkmaz. [#497](https://github.com/fyilanli-oss/ads-table-embedded/pull/497) ve [#498](https://github.com/fyilanli-oss/ads-table-embedded/pull/498) açık kalır. Bu güncel yönlendirme 21’in tarihsel değerlendirmesinden ayrı tutuldu.

## Öncelik ve sınırlar

1. [#507](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) öncelik kaydıdır. #517 ve #518 tarihsel teslimlerdir. Açık taslaklardan hangilerinin etkin olduğuna dair kanıt olmadan iki geliştirme sınırının aşıldığı söylenemez.
2. [EO-05 tek tablo kararı](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L132) uyarınca 08–10, 16–19 ve 21’deki eski EO-07-C referansları [EO-07-F](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/contracts/a6-eo-implementation-master-v1.json#L2470) ile uzlaştırılmalı. EO-05 gerçek kaynak kontrolü yerinde kalır. [#512](https://github.com/fyilanli-oss/ads-table-embedded/pull/512) taslak statüsündedir.
3. [Günlük akış](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L245) için zamanlayıcı, yazım ve gönderim bağlantısının güncel takibi #507’ye gider. [#379](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L154) dar sentetik geçmişi kanıtlar. [Geçmiş düzeltme](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L246) için ilk gönderimin görülmesi gerekir. [Haftalık takip](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L247) yalnız belge ve destek durumudur. Bu üç kaydın kapanışları birbirinden bağımsızdır.
4. İptal adaylarında yalnız eski takvim, kullanım talimatı veya kopya görev kapsam dışına alınabilir. İki yeniden açma önerisi karar takibine aittir. Beş tamamlanmış satırdan #179 ve 02 aynı uzlaştırmadır. Beş bağımsız teslim sayılmamalı.

## Kayıtların okunması

Başlıktaki kararlar 21’deki ilk sınıflamayı korur. Güncel ürün sahibi kararı #497, #498 ve EO07-A5 için geçerlidir. Takip kayıtlarının taşınması veya PR birleştirme yapılmadı. Ters bağlantıların tamamı [JSON dosyasında](23-Is-Plani.json) ve gerekçeler [karşılaştırmada](22-Karsilastirma.md) bulunuyor.

## Birleştir · 16

### [EO05-12](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L20) · Okuma ve kota

**Takip yeri** EO05-12 / yalnız başlatma için #507 · 507-D

12’den yalnız zamanlayıcı başlatma bağlantısını 507-D’ye devret. 12’de kota, sayfalama, süre, güvenli duruş ve eski okuma kanıtları kalsın.

**Kabul ölçütü** 507-D başlangıç sonucu ile 12’nin gerçek okuma kabulü ayrı kaynaklara bağlı.

**Teknik bağlar** R03-03, R03-06, R03-07, R03-14, R03-17, R03-18, R04-03, R04-06, R04-07, R05-06, R06-04, R07-04, R07-08, R07-09, R07-10, R08-01, R08-02, R08-03, R08-04, R08-05, R09-04, G01-16, G01-20, K02-10, K04-01, K04-03, K05-02, K05-04, K05-10, K05-12, K05-14, K05-20, K05-22, K05-24, K05-30, K05-36, K05-46

### [EO05-23](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L31) · Dataset, kur ve makbuz

**Takip yeri** EO05-23 / yalnız başlatma için #507 · 507-D

23’ten yalnız başlatma bağı 507-D’ye gitsin. 23’te sentetik yazım ve makbuz geçmişi, gerçek kur, geri okuma ve geç düzeltme kalsın.

**Kabul ölçütü** Bağlantı sonucu ile gerçek yazım ve düzeltme kanıtları ayrı izleniyor.

**Teknik bağlar** 12-C01, 18-08, 18-19

### [EO05-26](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L34) · Bütünleşik kabul

**Takip yeri** EO05-26 / yalnız başlatma için #507 · 507-D

26’dan yalnız ortak başlatma işini 507-D’ye bağla. Sentetik kuyruk ve Compare kanıtları ile gerçek uçtan uca eşlik 26’da kalsın.

**Kabul ölçütü** 26’nın kabulü kaynak, Dataset, API ve görünüm sonucuyla ayrı belgelenmiş.

**Teknik bağlar** 18-25

### [#526](https://github.com/fyilanli-oss/ads-table-embedded/pull/526) · EO-07-A · Google ve Klaviyo Conversions · F01 PostgreSQL provası ve Channel toplamları

**Takip yeri** #525 / Faz 5.3

#526 ortak prova sonucunu Faz 5.3’e bağla. #526’da dal, F01 ve hariç ortamlar, #523’te bağımsız Search farkı kalsın.

**Kabul ölçütü** İki dalın ortak kısmı bir defa sayılıyor. F01 sonucu ortak ortam kabulünden ayrı.

### [#525](https://github.com/fyilanli-oss/ads-table-embedded/pull/525) · EO-07-A · Conversions geliştirme ve kabul takibi · 5 faz

**Takip yeri** #507 / Conversions

#525’in faz durumlarını #507’ye özet olarak devret. Sıra, geçmiş ölçüm ve aşama kanıtı #525’te kalsın.

**Kabul ölçütü** Her fazın tek güncel sonucu ve kanıt bağlantısı var. Ana kabul ayrıca açık.

### [#493](https://github.com/fyilanli-oss/ads-table-embedded/pull/493) · EO-07-A · Shopify rapor kabulü ve ürün erişimi ön koşulu

**Takip yeri** EO-07-A / rapor görünümü ve geçmiş düzeltme

#493’ün ad, kategori ve önek maddelerini görünüm kaydına, geçmiş farkını EO07-A2’ye devret. Eski Development delilleri, yorumlar ve bağımsız erişim kararı #493’te kalsın.

**Kabul ölçütü** Dört maddenin ayrı kabul adresi var. Erişim kararı korunuyor.

### [507-D](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L245) · Bağımsız toplama ve teslim

**Takip yeri** #507 / zamanlayıcı bağlantısı

507-D’nin güncel ortak başlatma ve teslim durumunu #507’de birleştir. Ana tablo 245’te yerel kilit ve süre provaları, #517 ve #519’da teslim geçmişi kalsın.

**Kabul ölçütü** Bağımsız toplama, yazım sırası ve ayrı teslimin her biri tek sonuçla izleniyor.

**Teknik bağlar** K07-11, K07-12, K07-13, Q03-04, Q03-05, Q03-06, Q05-02, Q05-03, Q10-02, 15-06, 18-01, 18-20, 18-23, 18-28

### [507-Z](https://github.com/fyilanli-oss/ads-table-embedded/issues/507#issuecomment-7746781632) · Eksik ve sıfır görünümü

**Takip yeri** EO-07-A / ana tablo 252

507-Z görünüm kararını 252’ye bağla. #507’de erteleme gerekçesi ve #499 yorumuna bağlantı kalsın.

**Kabul ölçütü** Eksik ölçü, gerçek sıfır ve karma toplam için tek güncel kabul kaydı var.

**Teknik bağlar** 15-11, 18-02, 18-05, 18-22

### [EO05-A](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L110) · Zamanlama

**Takip yeri** #507 / 507-D

EO05-A’daki sağlayıcı başlatma bağlantısı 507-D’ye gitsin. Günlük çalışma geçmişi, canlı zamanlama ve kapanış rezervi EO-05-A’da kalsın.

**Kabul ölçütü** Kuyruk kontrolü, sağlayıcı başlangıcı ve kapanış rezervi birbirinden ayrılıyor.

**Teknik bağlar** R03-08, R03-10, R03-19, R03-21, R04-08, R04-10, R07-25, Q02-01

### [EO05-B](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L111) · Dataset ve kur

**Takip yeri** EO05-23

EO05-B’nin kur ve kaynak eşliği kabulünü 23’e devret. Veri modeli ve yazıcı teslimi EO-05-B’de kalsın.

**Kabul ölçütü** Tek gerçek yazım ve kur kanıtı iki yerden referanslanmış.

### [EO07-A4](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L77) · Rapor görünümü

**Takip yeri** EO-07-A / ana tablo 253

EO07-A4’ün önek, döviz ve ara toplam sorularını 253’te topla. Plan 77’de özet ve #493’te rapor adı ile kategori geçmişi kalsın.

**Kabul ölçütü** Her sorunun tek güncel sonucu ve önceki kanıta bağlantısı var.

**Teknik bağlar** 18-22

### [EO07-A6](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L82) · Gizlilik teslim kabulü

**Takip yeri** EO05-15 / EO-07-A teslim kapısı

EO07-A6’daki dolu talep teslim kabulünü 15’in teslim alt kaydına bağla. 82’de kapsam özeti, 15’te önceki geliştirme kapanışı ve EO-08’de geri yükleme ile son kabul kalsın.

**Kabul ölçütü** Teslim için tek kanıt kaydı ve ayrı geri yükleme koşulu var.

### [#508](https://github.com/fyilanli-oss/ads-table-embedded/pull/508) · Öncelik kuralı

**Takip yeri** #507 / bağlayıcı sıra

#508’in Google önceliği ve aşama kuralı #507’de izlensin. #508’de birleşmeden kapanış ve kararın ilk metni kalsın.

**Kabul ölçütü** Tek yürürlükte öncelik kaydı var. PR birleşmiş sayılmıyor.

### [#500](https://github.com/fyilanli-oss/ads-table-embedded/pull/500) · Klaviyo maliyet dağıtımı

**Takip yeri** EO05-25 / #507 Klaviyo

#500 maliyet dağıtımı takibini 25’e devret. #507’de kalan atıf kabulü, #500’de yerel dağıtım ve Unknown örneği, #506 ve #511’de sonraki teslimler kalsın.

**Kabul ölçütü** Kapsam farkı varsa açık belirtilmiş. #500 bağımsız birleşme sayılmıyor.

### [#484](https://github.com/fyilanli-oss/ads-table-embedded/pull/493#issuecomment-7746782034) · Comparison prova devri

**Takip yeri** #493 / 7746782034

#484 teslim sonucunu #493 yorumunda tarihsel referans olarak birleştir. #484’te eski sorgu, dönem ve yanıt kalsın. Yeni Comparison işi türetme.

**Kabul ölçütü** Alındı kanıtı korunmuş, görünürlük ve yeni geliştirme varsayılmamış.

### [#499](https://github.com/fyilanli-oss/ads-table-embedded/pull/499) · Gösterim provası devri

**Takip yeri** EO-07-A / ana tablo 252

#499 eksik değer kararını 252’ye bağla. #499’da tek sütun prova geçmişi, #507’de erteleme yorumu kalsın.

**Kabul ölçütü** Prova bağımsız ürün teslimi sayılmadan aynı görünüm kaydına bağlı.

## Yeniden aç · 2

### [EO07-A3](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L247) · Haftalık izleme

**Takip yeri** EO-07-A / ana tablo 247

Yalnız haftalık belge takip durumunu yeniden değerlendirmeye al. 1 Aralık sonrası kayıt yokluğu çalışma yapılmadığını göstermez.

**Kabul ölçütü** Son belgelenen tarih, destek sonucu veya doğrulanamayan aralık görünür. Otomasyon ve dış işlem başlatılmamış.

**Teknik bağlar** 18-21

### [#409](https://github.com/fyilanli-oss/ads-table-embedded/pull/409) · Ortak Compare okuması

**Takip yeri** EO-06-B/C / ana tablo 218

Yalnız ortak Compare V1 tüketici kararını yeniden değerlendir. #409 kapalı kalsın. Comparison durdurma kararı bu ihtiyacı kendiliğinden çözmez. 21’deki Yeniden aç önerisi yalnız karar takibini kapsar.

**Kabul ölçütü** Tüketici ya da gerekçeli ihtiyaç yok kararı belgelenmiş. Yeni görev veya PR açılmamış.

## İptal adayı · 3

### [EO05-L](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L146) · Eski kapasite takvimi

**Takip yeri** Execution Plan 146, 156

Yalnız eski EO-07 sonu kapasite takvimini aktif listeden çıkarma adayı say. 22 Kasım kararı geçerli.

**Kabul ölçütü** Eski tarihçe kalmış, kapasite ve çoklu hat uygulaması EO-08 sonrasından öne çekilmemiş.

### [EO07-A8](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L257) · Eski uygulama yüzeyleri

**Takip yeri** Ana tablo 257

Yalnız kapsamdan çıkarılmış yüzeylerin etkin görev kopyaları iptal adayı. Tarihsel tasarım ve geçerli yüzeyler korunur.

**Kabul ölçütü** Eski tasarım aktif teslim gibi görünmüyor. Mevcut giriş ve rapor erişimi korunmuş.

### [#510](https://github.com/fyilanli-oss/ads-table-embedded/pull/510) · Google hazırlık paketi

**Takip yeri** #507 / Google hazırlık geçmişi

Yalnız #510’daki eski uygulama sırasını güncel talimat olarak kullanmayı iptal adayı say. İzole hazırlığı koru.

**Kabul ölçütü** Kapanmış PR ve eski prova tarihsel. Yeni migration veya çalıştırma emri üretilmemiş.

## Tamamlanmış · 5

### [EO05-02](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L10) · Kayıtların uzlaştırılması

**Takip yeri** EO05-02 / #254

Eski #179 uzlaştırmasını tarihsel tamamlanmış kabul et.

**Kabul ölçütü** Yalnız kod uzlaştırmasının kaydı korunmuş, gerçek açıklar kendi adımlarında.

### [EO05-14](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L22) · Kalıcılık öncesi değerlendirme

**Takip yeri** EO05-14 → 15 ve 23

Sadece kalıcılık öncesi değerlendirmeyi tarihsel tamamlanmış say.

**Kabul ölçütü** Değerlendirme ve onay kaydı korunmuş. 15 ve 23 devraldığı koşulları ayrı gösteriyor.

### [EO06-E](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L140) · İzole kabul

**Takip yeri** Execution Plan 140

Yalnız izole 33 test ve iki PostgreSQL provasının geçmiş sonucunu koru.

**Kabul ölçütü** İzole sonuç gerçek mağaza veya ana paket kapanışı olarak sayılmıyor.

### [#179](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L10) · Eski kayıt uzlaştırması

**Takip yeri** EO05-02 / #254

#179 için yalnız dosya uzlaştırmasını tarihsel tamamlanmış say.

**Kabul ölçütü** 02 ile aynı sonuç bir kez sayılmış. Diğer gerçek ortam açıkları korunmuş.

### [#379](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L154) · Sentetik günlük teslim

**Takip yeri** Execution Plan 154 / EO05-26

#379 birleşmesi ve sentetik kuyruk teslimini tarihsel tamamlanmış say.

**Kabul ölçütü** Gerçek zamanlama, kapanış rezervi ve canlı mağaza kabulü açık kalıyor.

## Revize et · 17

### [EO05-08](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L16) · Google ürün kimliği

**Takip yeri** EO05-08 → EO-07-F

Google ürün eşliği. Eski EO-07-C atfını EO-07-F’ye yönlendirmeyi öner. Kaynak kabulü EO-05’te kalır.

**Kabul ölçütü** Gerçek rapor kodu, Merchant ve mağaza ürün bağı kanıtlı.

**Teknik bağlar** R05-27, D05-05, G01-05, G01-06

### [EO05-09](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L17) · Meta ürün kimliği

**Takip yeri** EO05-09 → EO-07-F

Meta ürün eşliği. Eski EO-07-C atfını EO-07-F’ye yönlendirmeyi öner. Kaynak kabulü EO-05’te kalır.

**Kabul ölçütü** Aynı mağazada Insights, katalog ve Shopify bağı kanıtlı.

**Teknik bağlar** 12-M02

### [EO05-10](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L18) · Klaviyo ürün kimliği

**Takip yeri** EO05-10 → EO-07-F

Klaviyo ürün eşliği. Eski EO-07-C atfını EO-07-F’ye yönlendirmeyi öner. Kaynak kabulü EO-05’te kalır.

**Kabul ölçütü** Gerçek olay, ürün ve varsa mesaj ve sipariş bağları gösterilmiş.

**Teknik bağlar** 12-K03

### [EO05-16](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L24) · Shopping/PMax satış rolü

**Takip yeri** EO05-16 → EO-07-F

Shopping ve PMax rol eşliği. Eski EO-07-C atfını EO-07-F’ye yönlendirmeyi öner. Kaynak kabulü EO-05’te kalır.

**Kabul ölçütü** Gerçek raporda reklam ürünü ile satılan ürünün rol ayrımı doğrulanmış.

**Teknik bağlar** 18-26

### [EO05-17](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L25) · Search satış rolü

**Takip yeri** EO05-17 → EO-07-F

Search rol eşliği. Eski EO-07-C atfını EO-07-F’ye yönlendirmeyi öner. Kaynak kabulü EO-05’te kalır.

**Kabul ölçütü** Desteklenen rolün kanıtı kayıtlı. Kanıtsız reklam ürünü açık kalıyor.

**Teknik bağlar** 18-26

### [EO05-18](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L26) · Meta satış ilişkisi

**Takip yeri** EO05-18 → EO-07-F

Meta ürün ilişkisinin kapsamı. Eski EO-07-C atfını EO-07-F’ye yönlendirmeyi öner. Kaynak kabulü EO-05’te kalır.

**Kabul ölçütü** Katalog ve Shopify bağı, satış rolü ve 100 üzeri kapsam ayrı belgelenmiş.

**Teknik bağlar** D03-04, 12-M01

### [EO05-19](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L27) · Klaviyo satış rolleri

**Takip yeri** EO05-19 → EO-07-F

Klaviyo kabul edilmiş roller. Eski EO-07-C atfını EO-07-F’ye yönlendirmeyi öner. Kaynak kabulü EO-05’te kalır.

**Kabul ölçütü** Campaign ve Flow rolleri ve eksik bağın davranışı doğrulanmış.

### [EO05-21](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L29) · PMax ürün ve Asset Group

**Takip yeri** EO05-21 → EO-07-F

PMax yerleşim kanıtı. Eski EO-07-C atfını EO-07-F’ye yönlendirmeyi öner. Kaynak kabulü EO-05’te kalır.

**Kabul ölçütü** Aynı dönem ve kampanyada eksiksiz tekil bağ ya da açık belirsizlik kayıtlı.

**Teknik bağlar** 18-06

### [EO05-25](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L33) · Klaviyo Spend

**Takip yeri** EO05-25 / #512

#506, #511 ve #522 ile V1 ertelemesinin geçerlilik alanını güncelleme önerisi sun.

**Kabul ölçütü** Formül, mobil kapsam ve Development kanıtı ayrı. Gerçek kabulün sonucu işaretli.

**Teknik bağlar** Q09-02, Q09-03, 12-K06, 15-03, 18-17, 18-18

### [#523](https://github.com/fyilanli-oss/ads-table-embedded/pull/523) · EO-07-A · Google ürün dili eşlemesi ve Search Contribution

**Takip yeri** #523 / #525

Ortak Google kapsamını #526’dan ayır, Search Contribution kararını #507’ye referansla.

**Kabul ölçütü** Dal farkı, özgün Search kararı ve ortak prova sonucu ayrı kayıtlı.

**Teknik bağlar** 18-12

### [#520](https://github.com/fyilanli-oss/ads-table-embedded/pull/520) · EO-07-A · Development Conversions başlatma komutunu bağla

**Takip yeri** #520 / #507

Komutun durumunu #519 yetki tesliminden ayır.

**Kabul ölçütü** Güncel sürüm ilişkisi, Development başlatma ve gerçek gönderim ayrı sonuçlar.

**Teknik bağlar** K09-05, K09-06, K09-07, 18-01

### [507-WIP](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) · Etkin geliştirme listesi

**Takip yeri** #507 / etkin PR’lar

#517 ve #518 tarihsel teslimlerini ayır. #520, #523, #526 için etkinlik ile taslak durumunu ayır.

**Kabul ölçütü** En fazla iki etkin geliştirme açıkça adlandırılmış. Bekleyenler ayrı.

### [507-K](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) · Klaviyo kabulü

**Takip yeri** #507 / Klaviyo

#505–506, #511, #518, #522 teslimlerini son açık atıf kaydıyla uzlaştır.

**Kabul ölçütü** Hangi formül ve atıf kabulünün beklediği açıkça belli.

**Teknik bağlar** Q09-11, 12-K01, 15-04, 15-05

### [507-I](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) · Intent teslimi

**Takip yeri** #507 / Intent

#521’i taslak üretiminin ana dala alınması olarak işaretleme önerisi sun.

**Kabul ölçütü** Üretim, günlük teslim ve rapor görünümü ayrı sonuçlar.

**Teknik bağlar** Q08-04, Q09-05, Q09-06, Q09-08, Q09-09, 12-G02, 12-G03, 15-13

### [EO06](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/contracts/a6-eo-implementation-master-v1.json#L2396) · Ana paket durumu

**Takip yeri** Ana sözleşme EO-06

Başlamadı ifadesini #390–408 geçmişiyle uzlaştırmayı öner.

**Kabul ölçütü** Başlangıç, kısmi teslimler ve kabul ayrı.

### [EO07](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/contracts/a6-eo-implementation-master-v1.json#L2454) · Ana paket durumu

**Takip yeri** Ana sözleşme EO-07

Başlamadı ifadesini #485–488 ve #517–522 geçmişiyle uzlaştırmayı öner.

**Kabul ölçütü** Ana dala alınan işler ve bekleyen görsel kabul ayrı.

### [EO07-A](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L100) · Gezinme ön koşulu

**Takip yeri** Execution Plan 100

81 ve ana tablo 242’deki eski ön koşulu 12 Aralık kararıyla uzlaştırmayı öner.

**Kabul ölçütü** Gezinme kararı, önek sorusu ve görsel kabul bağımsız izleniyor.

## Karar gerekli · 10

### [EO05-24](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L32) · Shopify satış temeli, toplamlar ve Overlap

**Takip yeri** EO05-24 / EO-06-A

Satış temeli kabulünü koru. Kesin Overlap hedefini ürün sahibinin kararına bırak.

**Kabul ölçütü** Sipariş toplamı kanıtı ve açık hedef veya erteleme kararı ayrı kayıtlı.

### [#498](https://github.com/fyilanli-oss/ads-table-embedded/pull/498) · EO-07-A · Shopify Development Conversions Purchase provası

**Takip yeri** #498

Ürün sahibi kararıyla açık kalsın. Tek seferlik gönderim kaydını #497’den ayır.

**Kabul ölçütü** Bekleme durumu ve varsa mevcut sonuç korunmuş. Tekrar veya kapanış önerilmemiş.

### [#497](https://github.com/fyilanli-oss/ads-table-embedded/pull/497) · EO-07-A · AdsTable Development Conversions Purchase sürüm taslağı

**Takip yeri** #497

Ürün sahibi kararıyla açık kalsın. Yayımlanmamış sürüm kaydını koru.

**Kabul ölçütü** Sürüm ile gönderim ayrı. Yayın, merge veya kapatma sonucu varsayılmamış.

### [#454](https://github.com/fyilanli-oss/ads-table-embedded/pull/454) · EO-06-A Meta kampanya hedefini Channel Dataset’e taşı

**Takip yeri** #454 / 507-M

Meta beklemesini koru, eski hedef alanı gereksinimini ayrı karar olarak tut.

**Kabul ölçütü** #454’ün özgün kapsamı ile varsa güncel teslim arasında belgeli karar var.

### [#378](https://github.com/fyilanli-oss/ads-table-embedded/pull/378) · Use set-based writes for staged Klaviyo report packages

**Takip yeri** #378

#379 ve #387 ile performans kapsamının eşliğini kanıtsız varsayma.

**Kabul ölçütü** Taslakta kalan özgün fark ya da tamamen karşılandığına ilişkin kanıt kayıtlı.

### [#368](https://github.com/fyilanli-oss/ads-table-embedded/pull/368) · Verify Klaviyo daily source evidence once per locked write

**Takip yeri** #368

#378 bağımlılığını ayrı kararda tut.

**Kabul ölçütü** Doğrulama kapsamının hangi teslimde yer aldığı veya neden beklediği belli.

### [EO06-A](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L221) · Formül kapsamı

**Takip yeri** EO-06-A / ana tablo 221

#389’un birleşmediğini koru. Genel erteleme ile sonradan teslim edilen formüllerin sınırını karar olarak tut.

**Kabul ölçütü** Her formül için güncel kapsam ve eski erteleme ilişkisi belli.

### [EO06-BC](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L218) · Compare V1 yolu

**Takip yeri** Ana tablo 218 / #409

Ortak V1 okumasının tüketicisini tek kararda izle. Durdurulan Comparison ile özdeşlik varsayma.

**Kabul ölçütü** Mevcut tüketici veya ihtiyaç kalmadığı kararı kaynakla kayıtlı. Yeni uygulama başlatılmamış.

### [EO06-D](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L219) · Güncellik

**Takip yeri** Ana tablo 219

Son doğrulanan günün API gereksinimini ayrı ürün kararı olarak tut.

**Kabul ölçütü** Gereksinim ve varsa dayandığı makbuz koşulu açıkça tanımlı.

### [EO08-D](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L268) · Hazır olma kararı

**Takip yeri** EO-08-D

Hazır olma kararını hazırlıktan ayrı tut.

**Kabul ölçütü** Ürün sahibi kararı ve kanıt durumu ayrı kaydedilmiş.

## Koru · 32

### [EO05-01](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L9) · İlk hata kuralı

**Takip yeri** EO05-01

İlk hata kuralının gerçek kabulünü açık tut.

**Kabul ölçütü** İkinci çağrı ve başarısız kaynaktan yayın olmadığı yetkili sonuçta gösterilmiş.

### [EO05-03](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L11) · Ortak kapsam kontrolü

**Takip yeri** EO05-03

Kapsam ve seçili hesap eşliğini gerçek kabulde izle.

**Kabul ölçütü** Kaynak, hesap, mağaza ve Dataset aynı kapsamla doğrulanmış.

**Teknik bağlar** 15-01, 18-29

### [EO05-04](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L12) · Google performans

**Takip yeri** EO05-04 / EO-05 canlı kabulü ve EO-08-B eşliği

Google performans eşliğini ayrı tut.

**Kabul ölçütü** Gerçek Search, Shopping ve PMax kırılımları ile toplamların kapsamı kayıtlı.

**Teknik bağlar** K04-02, 12-G01

### [EO05-05](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L13) · Klaviyo mesaj verisi

**Takip yeri** EO05-05 / EO-05 canlı kabulü ve EO-08-B eşliği

Mesaj kapsamı ve tamlığı için tek kabul sonucu iste.

**Kabul ölçütü** Campaign ve Flow ilişkileri, eksikler ve metrik tamlığı ayrı görülebiliyor.

**Teknik bağlar** K04-08, 12-K01, 12-K04, 12-K05, 12-K07, 18-16

### [EO05-06](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L14) · Ortak kayıt köprüsü

**Takip yeri** EO05-06

Ortak kayıt izini açık tut.

**Kabul ölçütü** Kimlik, gün ve para birimi kaynak ile Dataset arasında izlenebiliyor.

### [EO05-07](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L15) · İzin ve yetki

**Takip yeri** EO05-07 / EO-07-A

Korumalı ön koşulu yalnız envanterde tut.

**Kabul ölçütü** İlgili yetki ve kabul kararı kendi onaylı kaydına bağlı.

### [EO05-11](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L19) · Kaynak kuralları

**Takip yeri** EO05-11

08–10 için kural kapsamını tek noktada izle.

**Kabul ölçütü** Her ürün bağının hangi sürüm ve mağaza kapsamına dayandığı kayıtlı.

### [EO05-13](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L21) · Yazım öncesi kontroller

**Takip yeri** EO05-13

Sipariş ve tekrar kanıtını 24’teki Overlap kararından ayır.

**Kabul ölçütü** Gerçek sipariş ve kalemler, tekrar ve eksik kaynak sonuçları kayıtlı.

### [EO05-15](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L23) · Kalıcı ham kanıt

**Takip yeri** EO05-15 / EO-07-A / EO-08-C,D

Geliştirme teslimini gerçek kabulden ayır.

**Kabul ölçütü** Kaynak kabulü, dolu talep teslimi ve geri yükleme sonrası yükümlülükler ayrı kanıtlı.

### [EO05-20](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L28) · Satış rolü yazım kontrolü

**Takip yeri** EO05-20 / EO-06-E

Kaynak eşliğini izole kabulden ayır.

**Kabul ölçütü** Gerçek sağlayıcı ile satış rolü ve tutarlar karşılaştırılmış.

**Teknik bağlar** 18-27

### [EO05-22](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L30) · Tarihsel PMax Channel

**Takip yeri** EO05-22

Tarihsel Channel kapsamını 21. adımdan ayır.

**Kabul ölçütü** Geçmiş ürün boyutları ve tam gün geçerliliği ayrı belgelenmiş.

### [#512](https://github.com/fyilanli-oss/ads-table-embedded/pull/512) · EO-05 · 26 adımlık kabul tablosunu güncelle

**Takip yeri** #512 → EO-05 tablosu

02, 14, 15, 21, 25 ve hatalı yönlendirmeleri tek belgeye öner. Taslağı yürürlükte sayma.

**Kabul ölçütü** Tek tablo aşama, kayıt ve kabul yönünü gösteriyor. Geçmiş sürüm korunmuş.

### [#491](https://github.com/fyilanli-oss/ads-table-embedded/pull/491) · EO-07-A · Product Intent raporu ve Page Add bağlantısı

**Takip yeri** #491 / EO-07-A

Sorgu ve Page Add kabulünü veri üretiminden ayır.

**Kabul ölçütü** Kayıtlı sorgu ve giriş bağlantısı için ayrı ürün kabulü var.

### [#279](https://github.com/fyilanli-oss/ads-table-embedded/pull/279) · docs: OAuth ve Settings için ürün sahibinin sadeleştirme notları

**Takip yeri** #279

Korumalı taslağı envanterde tut.

**Kabul ölçütü** İçerik veya kapanış hakkında sonuç üretilmemiş.

### [#264](https://github.com/fyilanli-oss/ads-table-embedded/pull/264) · EO-05: onaylı temizlik — OAuth katalog seçim adımı kaldırıldı

**Takip yeri** #264

Korumalı taslağı envanterde tut.

**Kabul ölçütü** Ayrı kabul ve merge sınırları korunmuş.

### [#507](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) · Öncelik ve eşzamanlı geliştirme

**Takip yeri** #507

Önceliği, Google öncelikli sırayı ve F01 kuralını koru.

**Kabul ölçütü** Üç raporun aşama kanıtları ayrı ve açık noktalar görünür.

**Teknik bağlar** 18-25

### [507-G](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) · Google kabulü

**Takip yeri** #507 / Google

#509, #513–515 ile kalan Development koşullarını ayır.

**Kabul ölçütü** Ortak ortam, Search kapsamı ve rapor görünümü ayrı sonuçlu.

### [507-M](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) · Meta bekleme kararı

**Takip yeri** #507 / Meta

Google onayına kadar bekleme kararını koru.

**Kabul ölçütü** #494’ün sınırı ve kalan kimlik, atıf kabulü açıkça ayrılmış.

**Teknik bağlar** 12-M01, 18-15

### [507-I2](https://github.com/fyilanli-oss/ads-table-embedded/issues/507#issuecomment-7872635530) · Google Intent ölçüm kapsamı

**Takip yeri** #507 / 7872635530

Google ölçüm kaynağı yorumunu Intent kabulünde tut.

**Kabul ölçütü** İkincil ölçüm eksikliği ve çifte sayım riski ayrı karara bağlanmış.

### [507-C](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) · Contribution

**Takip yeri** #507 / Contribution

Search, Klaviyo atıfsız sipariş ve ortak teslim açıklarını ayrı tut.

**Kabul ölçütü** Her sağlayıcı kararı ile ortak görünüm kanıtı kendi satırında.

**Teknik bağlar** 18-12, 18-13, 18-14

### [EO05](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/contracts/a6-eo-implementation-master-v1.json#L2224) · Ana paket durumu

**Takip yeri** Ana sözleşme EO-05

Ana kabulü açık tut.

**Kabul ölçütü** 26 adımın gerçek kabulü ve varsa ertelemeler kayıtlı.

### [EO05-C](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L112) · Olgunluk ve kesinleşme

**Takip yeri** EO-05-C

Olgunluk ve kesinleşmeyi rapor görünümünden ayır.

**Kabul ölçütü** Düzeltme yaşı ve kesinleşme kararı kaynak kanıtına bağlı.

**Teknik bağlar** G10-03, G10-07, G10-24, Q12-03

### [EO05-D](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L113) · İlk yükleme ve uzlaştırma

**Takip yeri** EO-05-D

İlk yükleme ile yeniden işleme eşliğini açık tut.

**Kabul ölçütü** Gerçek uzlaştırma ve düzeltme sonucu ayrı kayıtlı.

**Teknik bağlar** K05-32, Q11-02, Q11-05, 12-K02

### [EO05-E](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L114) · Operasyonel izleme

**Takip yeri** EO-05-E

Gecikme ve alarm kabulünü izleme kaydında tut.

**Kabul ölçütü** İş durumu, gecikme ve hata bildirimi için sonuçlar belli.

**Teknik bağlar** K11-04, K11-05, K11-06

### [EO06-E2](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L84) · Gerçek kanıt toplama

**Takip yeri** EO-06-E

Gerçek kanıt toplama ile EO-07-F kabulünü ayır.

**Kabul ölçütü** Toplanan kanıtın kapsamı ve açık kalan gerçek kontroller ayrı.

### [EO07-A2](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L246) · Geçmiş düzeltme

**Takip yeri** EO-07-A / ana tablo 246

Geç farkın otomatik tesliminde özgün yayın görünürlüğü koşulunu koru.

**Kabul ölçütü** Özgün yayınla fark aynı mağaza, rapor ve güne bağlanmış. HTTP alındısı tek başına yeterli sayılmamış.

**Teknik bağlar** Q12-03, 15-10, 18-07, 18-21

### [EO07-A5](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L89) · Comparison

**Takip yeri** Ürün sahibi kararı / Comparison beklemede

Yeni bağımsız Comparison raporu durduruldu. Conversion’dan türetme sonraya kaldı. Plan 89–92’den etkin iş üretme.

**Kabul ölçütü** #471, #472, #476, #484 geçmişi korunmuş. Yeni rapor ve türetme mevcut sıraya alınmamış.

### [EO07-A7](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L68) · Klaviyo Development kanıtı

**Takip yeri** Execution Plan 68

Özel Development çekimi sonucunu #511 maliyet provasından ayrı tut.

**Kabul ölçütü** Geçerli plan ve yetkili sonuç veya açık bekleme görünür. Çalıştırma yapılmıyor.

**Teknik bağlar** R07-03, R07-06, R07-07, R08-11

### [EO07-F](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/contracts/a6-eo-implementation-master-v1.json#L2470) · Gerçek kabul

**Takip yeri** EO-07-F

Gerçek sağlayıcı, rapor ve görsel kabulü tek üst kayıtta izle.

**Kabul ölçütü** Masaüstü, mobil, erişilebilirlik ve ürün sahibi kabulü ayrı belgelenmiş.

**Teknik bağlar** O07-07, 12-S01, 18-03, 18-21

### [EO08-A](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L128) · Review hazırlığı

**Takip yeri** EO-08-A

EO-07-F sonrası koşullu hazırlık olarak koru.

**Kabul ölçütü** Hazırlık ve gönderim yetkisi ayrı kayıtlı.

### [EO08-B](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L263) · Eşlik

**Takip yeri** EO-08-B

Mevcut 03–06, 13, 23–24 ve 26 kanıtlarını aşama referansı olarak tut.

**Kabul ölçütü** Eşlik sonuçları ilgili adımlara bağlı. Mevcut sıraya çekilmemiş.

### [EO08-C](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L267) · Geri alma

**Takip yeri** EO-08-C

Geri alma ve geri yükleme kapsamını gelecek kapıda tut.

**Kabul ölçütü** 15’in geri yükleme koşulu ile hata provası ayrı belgelenmiş.
