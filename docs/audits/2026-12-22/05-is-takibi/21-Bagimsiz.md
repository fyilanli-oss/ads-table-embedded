# Bağımsız iş planı incelemesi

[main 39fc8e39](https://github.com/fyilanli-oss/ads-table-embedded/commit/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6) için GitHub Connector ve uzak Git aynı sürümü verdi. 85 izleme satırı birbirine bağlı kayıtları da kapsıyor. Bunlar 85 bağımsız geliştirme işi anlamına gelmiyor.

## Öncelik

1. [#507](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) ana blokaj olarak kalmalı. Önce aktif iki geliştirme PR’ını belirtin. #520, #523 ve #526’nın açık olması üçünün de etkin olduğunu kanıtlamıyor.
2. #512 taslağındaki güncellemeyi tek kabul tablosuyla uzlaştırın. 08–10, 16–19 ve 21’deki eski EO-07-C hedefi ana sözleşmede artık yok. Gerçek kabul EO-07-F’de. 25’teki erteleme kısmi teslimleri yansıtmıyor.
3. Ana sözleşmede EO-06 ve EO-07 başlangıç durumlarını düzeltin. Görsel kabul ve gerçek sağlayıcı kabulü için ayrı kanıt gerekiyor. 12 Aralık gezinme kararı eski ön koşulun yerine geçti.
4. #409 kapanmış olsa da planda ortak okuma hâlâ ilk sırada. Güncel tüketici kararını tekrar ele alın. Geçmiş düzeltme takibinde son kayıt 1 Aralık. İzleyen haftaların kanıtı açık.

## Kapsam ve sınırlar

GitHub açık kayıt araması, #507 ve #493 içindeki ilgili yorumlar, birleşmeden kapanmış PR başlıkları ile seçili devir metinleri, main geçmişi, Execution Plan, paket tablosu, 26 satır ve ana makine sözleşmesinin ilgili bölümleri incelendi. Kullanıcının hariç tuttuğu içerik, önceki teknik denetimler, korumalı akışlar, kod eşliği, çalışma ortamları, CI ve görsel sonuçlar değerlendirme dışında. Korumalı PR’lar yalnız envanter düzeyinde. Tüm kapalı PR gövdeleri, yorumlar, geçmiş issue’lar, yan sözleşmeler ve dal farkları tam taranmadı. Açık GitHub metinleri okuma anındaki durumu gösterir. Sadece ana dal belge bağlantıları sürüme sabittir.

“Birleştir” takip kayıtlarını ortaklaştırmayı, “Yeniden aç” karar veya kanıt takibini ifade eder. “Tamamlanmış” yalnız belirtilen dar kayıt içindir. GitHub’da değişiklik yapılmadı. EO-08 sonrası işler güncel kapsama alınmadı.

## Kayıtlar

### Koru

- [EO05-01](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L9) **İlk hata kuralı** — Gerçek yetki, kota veya sağlayıcı hatasında ikinci çağrı ve başarısız kaynaktan yayın oluşmadığını doğrula.
- [EO05-03](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L11) **Ortak kapsam kontrolü** — Gerçek kaynak metaverisini ve seçili hesap kapsamını Dataset’e kadar doğrula.
- [EO05-04](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L12) **Google performans** — Gerçek hesabın yaprak seviyesi, dönüşüm kapsamı ve toplamlarını kaynak raporla karşılaştır.
- [EO05-05](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L13) **Klaviyo mesaj verisi** — Shopify metrikleri bulunan gerçek hesapta mesaj, Campaign/Flow ve ürün olayının ilişkisini ve metrik tamlığını doğrula.
- [EO05-06](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L14) **Ortak kayıt köprüsü** — Kaynak ile Dataset arasında kimlik, gün ve para birimi izini gerçek kayıtta göster.
- [EO05-07](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L15) **İzin ve yetki** — İlgili mağaza ve uygulama izinlerinin geri okumasını, gerekli kaynak erişimini ve mevcut ayar akışını doğrula.
- [EO05-11](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L19) **Kaynak kuralları** — 08–10’daki bağlarda gerçek kural sürümünü ve mağaza/hesap yetkisini doğrula.
- [EO05-13](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L21) **Yazım öncesi kontroller** — Gerçek Order/LineItem, tekrar, eksik kaynak ve doğrulanabilir sağlayıcı iddiası sonuçlarını kaydet. Kesin Overlap 24’te izlenir.
- [EO05-15](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L23) **Kalıcı ham kanıt** — Geliştirme kapsamı kapalı. Kaynağa özgü gerçek kabul, yedekten geri yükleme sonrası silmeler ve veri içeren müşteri talebinde güvenli teslim makbuzu ayrı açık.
- [EO05-20](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L28) **Satış rolü yazım kontrolü** — Gerçek sağlayıcı kaydında satış rolü ve kaynak eşliği.
- [EO05-22](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L30) **Tarihsel PMax Channel** — Tarihsel ürün boyutları, tam gün geçerliliği ve native kesin Channel kabulü açık. Gözlem tarihi süreklilik kanıtı sayılmaz.
- [#512](https://github.com/fyilanli-oss/ads-table-embedded/pull/512) **EO-05 · 26 adımlık kabul tablosunu güncelle** — 26 adım güncellemesi taslakta. 02, 14, 15, 21 ve 25 ile EO-07-F yönlendirmeleri ana belgede uzlaştırılmalı.
- [#491](https://github.com/fyilanli-oss/ads-table-embedded/pull/491) **EO-07-A · Product Intent raporu ve Page Add bağlantısı** — #477 ve #521 veri kapsamı içeriyor. Rapor sorgusu ve Page Add bağlantısı için ayrı kabul gerekiyor.
- [#279](https://github.com/fyilanli-oss/ads-table-embedded/pull/279) **docs: OAuth ve Settings için ürün sahibinin sadeleştirme notları** — Korumalı kayıt. Yalnız açık taslak envanteri, içerik ve teknik karar kapsam dışı.
- [#264](https://github.com/fyilanli-oss/ads-table-embedded/pull/264) **EO-05: onaylı temizlik — OAuth katalog seçim adımı kaldırıldı** — Korumalı kayıt. Yalnız açık taslak envanteri, kabul ve merge çıkarımı yapılmadı.
- [#507](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) **Öncelik ve eşzamanlı geliştirme** — Üç raporun uçtan uca kabulü blokaj. Google Conversions kabulü Meta’dan önce. İki geliştirme PR sınırı ve F01 sırasında main sabitleme kuralı korunmalı.
- [507-G](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) **Google kabulü** — #509 ve #513–515 teslimleri kayıtlı. Ortak ortama uygulanma, Search kapsamı ve Development rapor kabulü ayrı açık.
- [507-M](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) **Meta bekleme kararı** — #494 dar teslim. Ürün kimliği ve atıf kabulü için Google önceliği korunmalı.
- [507-I2](https://github.com/fyilanli-oss/ads-table-embedded/issues/507#issuecomment-7872635530) **Google Intent ölçüm kapsamı** — İkincil ölçümde eksik ve birden fazla kaynakta mükerrer sayım riskleri kapanışta izleniyor.
- [507-C](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) **Contribution** — Google yerleşim belirsizliği, Klaviyo atıfsız sipariş ayrımı ve ortak teslim 18 Aralık durumunda açık.
- [EO05](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/contracts/a6-eo-implementation-master-v1.json#L2224) **Ana paket durumu** — Çalışma sürüyor. #379 sentetik teslimi gerçek kabul yükümlülüklerini kapatmıyor.
- [EO05-C](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L112) **Olgunluk ve kesinleşme** — Geç düzeltme için 23 ve rapor güncelliği için EO-06-D ile kabul bağı korunmalı.
- [EO05-D](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L113) **İlk yükleme ve uzlaştırma** — Canlı tekrar ve düzeltme kanıtını sentetik kapanıştan ayrı tut.
- [EO05-E](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L114) **Operasyonel izleme** — Gecikme, hata ve alarm kanıtı için nihai paket kabulü doğrulanmadı.
- [EO06-E2](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L84) **Gerçek kanıt toplama** — Toplama EO-06-E’de. Nihai gerçek sağlayıcı ve cihaz kabulü EO-07-F’de.
- [EO07-A2](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L246) **Geçmiş düzeltme** — İlk gönderimin görünürlük kanıtı açık. Development sonucu otomatik düzeltme kabulü sağlamıyor.
- [EO07-A5](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L89) **Comparison** — #471 ve #484 prova, #472 ve #476 dar teslim. Satır 89–92 kapsamı ve tek sayım kabulü açık.
- [EO07-A7](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L68) **Klaviyo Development kanıtı** — Özel çekim kanıtı ile #511 maliyet provasını aynı kabul sayma.
- [EO07-F](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/contracts/a6-eo-implementation-master-v1.json#L2470) **Gerçek kabul** — Gerçek sağlayıcı, Shopify raporu, masaüstü, mobil, erişilebilirlik ve ürün sahibi kabulü toplu olarak doğrulanmadı.
- [EO08-A](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L128) **Review hazırlığı** — EO-07-F sonrası koşullu hazırlık. Gönderim ayrı karar.
- [EO08-B](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L263) **Eşlik** — 03–06, 13, 23–24 ve 26’nın kanıtlarını ilgili aşamada tekrar kullan.
- [EO08-C](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L267) **Geri alma** — 15’in geri yükleme kanıtı ve hata provası sonraki aşamanın koşulu.

### Birleştir

- [EO05-12](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L20) **Okuma ve kota** — Gerçek çağrıda kota, sayfa tamlığı, zaman sınırı ve güvenli durma kanıtı. Ortak başlatma bağlantısını #507 altında izle, gerçek kabul burada kalsın.
- [EO05-23](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L31) **Dataset, kur ve makbuz** — Gerçek mağazada kalıcı yazım, kaynak/kur izi, geri okuma, geç düzeltme ve Shopify sipariş düzeltme kapsamı açık. Ortak başlatma bağlantısını #507 altında izle, gerçek kabul burada kalsın.
- [EO05-26](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L34) **Bütünleşik kabul** — Canlı mağaza ve sağlayıcı ile kaynak → Dataset → API → UI eşliği açık. Ortak başlatma bağlantısını #507 altında izle, gerçek kabul burada kalsın.
- [#526](https://github.com/fyilanli-oss/ads-table-embedded/pull/526) **EO-07-A · Google ve Klaviyo Conversions · F01 PostgreSQL provası ve Channel toplamları** — #525 faz 5.3 için iki dalı birleştiren prova. #523 ile ortak değişiklikleri tek teslimde say. Ortak DB ve ekran kabulü açık.
- [#525](https://github.com/fyilanli-oss/ads-table-embedded/pull/525) **EO-07-A · Conversions geliştirme ve kabul takibi · 5 faz** — Beş fazı #507 altında alt kayıt olarak tut. Faz sonuçlarını ana kabul durumundan ayır.
- [#493](https://github.com/fyilanli-oss/ads-table-embedded/pull/493) **EO-07-A · Shopify rapor kabulü ve ürün erişimi ön koşulu** — Rapor adı, kategori, önek ve geçmiş düzeltme kabulünü mevcut EO-07-A satırlarına bağla. Erişim kararı ayrı onay kapsamında kalsın.
- [507-D](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L245) **Bağımsız toplama ve teslim** — #517 ve #519 kısmi teslimlerini #507 üzerinde göster. Zamanlayıcı, sağlayıcı bağımsızlığı ve uçtan uca yük kabulü tek yerde izlenmeli.
- [507-Z](https://github.com/fyilanli-oss/ads-table-embedded/issues/507#issuecomment-7746781632) **Eksik ve sıfır görünümü** — #499 kapalı prova. EO-07-A görünüm kararı ertelenmiş. Ana tablo 252 ve #465 ile tek kabul kaydı tut.
- [EO05-A](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L110) **Zamanlama** — Başlatma #507, canlı zamanlama ve kapanış rezervi EO-05 kabulünde izlenmeli.
- [EO05-B](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L111) **Dataset ve kur** — 23 ile kaynak geçmişi ve dönüşüm eşliği ortak. Gerçek kabul sonucuna bağla.
- [EO07-A4](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L77) **Rapor görünümü** — Önek, döviz ve ara toplam sorularını #493 ile ilişkilendir.
- [EO07-A6](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L82) **Gizlilik teslim kabulü** — 15’te kalan teslim koşulunu aynı kanıta bağla. Teknik inceleme yapılmadı.
- [#508](https://github.com/fyilanli-oss/ads-table-embedded/pull/508) **Öncelik kuralı** — Bağımsız PR birleşmedi. Kural #507 içinde yaşıyor.
- [#500](https://github.com/fyilanli-oss/ads-table-embedded/pull/500) **Klaviyo maliyet dağıtımı** — #506 ve #511 ile kapsam örtüşüyor. Ayrı geliştirme açmadan önce farkın kanıtı gerekli.
- [#484](https://github.com/fyilanli-oss/ads-table-embedded/pull/493#issuecomment-7746782034) **Comparison prova devri** — Gönderim sonucu #493 yorumunda korunmuş. Rapor görünümünü bağımsız doğrula.
- [#499](https://github.com/fyilanli-oss/ads-table-embedded/pull/499) **Gösterim provası devri** — #507 yorumundaki erteleme ve EO-07-A 252 ile tek kayıt.

### Tamamlanmış

- [EO05-02](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L10) **Kayıtların uzlaştırılması** — #254 ile uzlaştırma kayıtlı. İlgili açıklar diğer satırlarda kalır.
- [EO05-14](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L22) **Kalıcılık öncesi değerlendirme** — Değerlendirme tamam. Kalan yükümlülükler 15 ve 23’te.
- [EO06-E](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L140) **İzole kabul** — Yalnız kayıtlı 33 test ve iki PostgreSQL provası. Gerçek mağaza ve tüm paket kapanışı kapsam dışı.
- [#179](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L10) **Eski kayıt uzlaştırması** — #254 ile uzlaştırma belgelendi. Yeniden görev açma.
- [#379](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L154) **Sentetik günlük teslim** — Birleşme ve dar sentetik kabul kayıtlı. Gerçek kabul 26’da açık.

### Yeniden aç

- [EO07-A3](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L247) **Haftalık izleme** — Son kayıt 1 Aralık. Sonraki haftaların sonucu belgede yok. Takip kaydını yeniden aç, kontrol yapılmadığı varsayılmasın.
- [#409](https://github.com/fyilanli-oss/ads-table-embedded/pull/409) **Ortak Compare okuması** — PR kapalı, uygulama kabulü plan satırı 140’ta açık. Önce tüketici kararını yeniden aç. Eski PR için otomatik yeniden açma önerisi yok.

### Revize et

- [EO05-08](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L16) **Google ürün kimliği** — Gerçek rapor ürün kodu, Merchant kaydı ve aynı mağazanın Shopify Product ID’sini bağla. Eski EO-07-C atfını EO-07-F ile düzelt.
- [EO05-09](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L17) **Meta ürün kimliği** — Aynı gerçek mağazada Insights ürün kimliği, katalog kimliği ve Shopify Product ID bağını doğrula. Eski EO-07-C atfını EO-07-F ile düzelt.
- [EO05-10](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L18) **Klaviyo ürün kimliği** — Gerçek Ordered Product olayının Shopify Product ID bağını, varsa Message ve Order bağlantısını doğrula. Eski EO-07-C atfını EO-07-F ile düzelt.
- [EO05-16](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L24) **Shopping/PMax satış rolü** — Gerçek dolu raporda reklamı yapılan ve satılan ürün bağlarıyla doğrudan ve çapraz satış rolleri. Eski EO-07-C atfını EO-07-F ile düzelt.
- [EO05-17](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L25) **Search satış rolü** — Gerçek Search satırında satılan ürünü ve desteklenen rolü doğrula. Reklam ürünü kanıtı eksikse alan açık kalır. Eski EO-07-C atfını EO-07-F ile düzelt.
- [EO05-18](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L26) **Meta satış ilişkisi** — Gerçek ürün kırılımı, katalog/Shopify bağı ve satış rolü. 100 üstü ürün kapsamı ayrıca açık.  Eski EO-07-C atfını EO-07-F ile düzelt.
- [EO05-19](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L27) **Klaviyo satış rolleri** — Gerçek rapor ve olay geldiğinde kabul edilen rolleri ve eksik bağ davranışını doğrula. Eski EO-07-C atfını EO-07-F ile düzelt.
- [EO05-21](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L29) **PMax ürün ve Asset Group** — Aynı kampanya ve dönem için gerçek, tam ve tekil ürün → Asset Group kanıtı. Eksik/çelişkili bağda Channel belirsiz kalır. Eski EO-07-C atfını EO-07-F ile düzelt.
- [EO05-25](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L33) **Klaviyo Spend** — Erteleme ifadesi #506, #511 ve #522 ile eskidi. Dağıtım teslimlerini ve Development kanıtını gerçek kabulle ayrı izle.
- [#523](https://github.com/fyilanli-oss/ads-table-embedded/pull/523) **EO-07-A · Google ürün dili eşlemesi ve Search Contribution** — #526 ile ortak Google kapsamı ve bağımsız Search Contribution kısmını ayır. Kapsam eşliği gösterilmeden dalı kapatma.
- [#520](https://github.com/fyilanli-oss/ads-table-embedded/pull/520) **EO-07-A · Development Conversions başlatma komutunu bağla** — #519 ana dalda. #507 güncel main ile eşitleme ve Development sonucunu hâlâ açık gösteriyor.
- [507-WIP](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) **Etkin geliştirme listesi** — 16 Aralık kuralında isimleri verilen #517 ve #518 birleşti. #520, #523 ve #526 açık taslak. Hangilerinin aktif olduğunu ve bekleyenleri belirt. Sayı tek başına ihlal kanıtı değil.
- [507-K](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) **Klaviyo kabulü** — #505–506, #511, #518 ve #522 ile önceki çalışma ilerledi. 18 Aralık kaydındaki formül ve atıf duruşunu yeni sonuçla uzlaştır.
- [507-I](https://github.com/fyilanli-oss/ads-table-embedded/issues/507) **Intent teslimi** — #521 taslak ifadesi eskidi. Google ve Klaviyo taslak üretimi main’de. Günlük gönderim ve hesapların kabulü açık.
- [EO06](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/contracts/a6-eo-implementation-master-v1.json#L2396) **Ana paket durumu** — Not started alanı #390–408 ile çelişiyor. Teslim ve ana kabul durumunu ayır.
- [EO07](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/contracts/a6-eo-implementation-master-v1.json#L2454) **Ana paket durumu** — Not started durumu #485–488 ve #517–522 teslimleriyle uyuşmuyor. Kabul açık.
- [EO07-A](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L100) **Gezinme ön koşulu** — 81. satır ve ana tablo 242 eski önek ön koşulunu taşıyor. 12 Aralık kararı öneki rapor kabulüne ayırdı. Görsel kabul açık.

### İptal adayı

- [EO05-L](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/EXECUTION_PLAN.md#L146) **Eski kapasite takvimi** — 156. satırdaki önceki takvimden güncel iş üretme. 22 Kasım kararı EO-08 sonrasına bırakıyor.
- [EO07-A8](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L257) **Eski uygulama yüzeyleri** — Kapsamdan çıkarılan yüzeyleri aktif iş olarak izlemeyi bırak. Tarihsel karar korunur.
- [#510](https://github.com/fyilanli-oss/ads-table-embedded/pull/510) **Google hazırlık paketi** — #507 eski paketi tarihsel kanıt sayıyor. Eski sıra güncel uygulama talimatı olarak kullanılmamalı.

### Karar gerekli

- [EO05-24](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md#L32) **Shopify satış temeli, toplamlar ve Overlap** — Kesin Overlap için hedef paket kararı yok. Satış temeli için gerçek sipariş ve toplam eşliği. Kesin Overlap için aynı doğrulanmış Shopify Order ID’ye bağlanan okunabilir sağlayıcı iddiaları. 30 Ekim’deki sıra kararı korunur.
- [#498](https://github.com/fyilanli-oss/ads-table-embedded/pull/498) **EO-07-A · Shopify Development Conversions Purchase provası** — Tek seferlik prova için gerçekleşme kanıtı ve sürüm ilişkisi doğrulanmadan tekrar ya da kapanış kararı verme.
- [#497](https://github.com/fyilanli-oss/ads-table-embedded/pull/497) **EO-07-A · AdsTable Development Conversions Purchase sürüm taslağı** — Yayımlanmamış sürüm hazırlığı ile #498 gönderimi ayrı. Geçici iş akışının kalıcı teslim gereksinimini netleştir.
- [#454](https://github.com/fyilanli-oss/ads-table-embedded/pull/454) **EO-06-A Meta kampanya hedefini Channel Dataset’e taşı** — Meta öncelik beklemesinde. Güncel kapsamda bağımsız hedef alanına ihtiyaç ve teslim durumu teyit edilmeli.
- [#378](https://github.com/fyilanli-oss/ads-table-embedded/pull/378) **Use set-based writes for staged Klaviyo report packages** — Eski performans taslağı. #379 ve #387 ile teslim eşliği doğrulanmadı.
- [#368](https://github.com/fyilanli-oss/ads-table-embedded/pull/368) **Verify Klaviyo daily source evidence once per locked write** — Eski doğrulama taslağı. #378 ile bağımlılık ve ana dala taşınan kapsam doğrulanmadı.
- [EO06-A](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L221) **Formül kapsamı** — #389 birleşmeden kapandı. V1 ertelemesi ile sonradan teslim edilen belirli formüllerin sınırını güncelle.
- [EO06-BC](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L218) **Compare V1 yolu** — #409 birleşmedi. Ayrı görsel yüzeyler kapsamdan çıktığı için ortak V1 okumasının hangi tüketiciye gerektiği karara bağlı.
- [EO06-D](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L219) **Güncellik** — Son doğrulanan günün API’de gerekip gerekmediği kararı açık.
- [EO08-D](https://github.com/fyilanli-oss/ads-table-embedded/blob/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md#L268) **Hazır olma kararı** — A hazırlığı ile D hazır olma kararı arasındaki yetki ve kanıt farkını koru.
