# D04 · Veritabanı mimarisi · D01’den devralınan konular

<a id="g-ret-01"></a>
## G-RET-01 · Saklama süresi sonrası normal temizlik · Açık

28 Aralık 2026 · [F06.10 bulgusu](D01-F-V1-SONUCLAR.md#f06-kapanis) · [D03 tüketim izi](D03-HAM-KAYIT.md#g-ret-01)

Google’da gözlenen altı grubun durumu değişmezse normal temizlikte consumed koşulu sağlanmıyor. Bu durum zaman içinde kayıt birikmesine yol açabilir. Süre dolumunda gerçek silme sonucu henüz ölçülmedi.

D03’ün Google, Meta ve Klaviyo kayıtlarıyla Shopify ürün doğrulama bağlarını kullan. İzole PostgreSQL’de süre sonrasında hangi kayıtların hangi nedenle tutulduğunu göster. evidence.retention_ready, evidence.cleanup_source_retention, evidence.purge_expired_source_pages ve ilişkili analytics.cleanup_dataset_retention koşullarını ayrı değerlendir. Süre, aktif bağımlılık, rapor saklama yükümlülüğü ve tüketim makbuzu engellerini ayır. Bağımlılık kalktıktan sonra kalan kayıtları ve normal temizliğin tekrarında sonucu doğrula. Aktif eşlemeler ve rapor geçmişi korunmalı. Zorunlu gizlilik silmesi ayrı süreçtir. Bu kayıt silme veya korumaları değiştirme izni vermez.

<a id="g-ret-02"></a>
## [G-RET-02 · Açık](https://github.com/fyilanli-oss/ads-table-embedded/pull/529#issuecomment-8161223734) · 28 Aralık 2026

Rapora bağlı olmayan metaverilerin 365 günlük süresini ve D03 ile birlikte raporların gerekli ham kayıtlarla üç yıl saklanmasını yeniden değerlendir. Otomatik temizliği ve D06 ile yedekten dönüşte silmelerin korunmasını doğrula. G-RET-01 ayrı kalır.

## D01 · G grubu devri · 28 Aralık 2026

[G01–G10 V1](D01-G-V1.md) · [Aşama dağılımı](D01-G-DEVIR.md) · [EO-07-F](EO-07-F-G.md) · 112 kimlik, 91 yerel kontrol, 21 tamamen devredilen. Sonuçlar açık. Bu denetim için D04 satırlarını kullan.

<a id="y01-9-shopify"></a>
## Y01.9 · Sonuçlanmayan Shopify rapor gönderimleri · Açık

30 Aralık 2026 · [Faz 1.5 kararı](README.md#y01) · EO-05 iLert · [D05 gönderim denetimi](D05-SHOPIFY-ANALIZLER.md)

Shopify yanıtı yolda kaybolabilir veya gelen makbuz veritabanına kaydedilemeyebilir. D04 denetçisi, operations.shopify_report_deliveries tablosunda ilk gönderim kaydından (claimed_at) itibaren iki saati aşan ve hâlâ dispatching ya da unconfirmed durumunda kalan satırları otomatik tespit etme ve teknik ekibe iLert üzerinden bildirme görevini takip eder. Durum geçişi süreyi sıfırlamaz. Kullanıcının veya ekibin paneli sürekli izlemesi gerekmez.

Product ve Channel için iki kayıp türünü ayrı doğrula. Tam iki saatte uyarı çıkmamalı. Eşik aşıldığında açık kayıt için bildirimin teknik ekibe ulaştığını göster. received ve refused kayıtları bu uyarıya girmemeli. Bildirim gönderimi başarılı saydırmamalı, kilidi kaldırmamalı veya ikinci satış üretmemeli. Otomatik tekrar ve 24 saat sonrası kurtarma geliştirmesi yapılmayacak. Sonraki müdahaleye teknik ekip olay bazında karar verir.

Bu devir iLert’in kurulduğunu veya bildirimin çalıştığını göstermez.

<a id="y01-1-kayit"></a>

## Y01.1 · İnternet kesintisinin ortak kaydı · Açık

30 Aralık 2026 · [Faz 1.5 kararı](README.md#y01-1-v2) · [D02 ve EO-05-E alarm sorumlulukları](D02-REFRESH.md#y01-1-alarm)

D04 denetçisi Supabase erişilebildiğinde aynı kesintinin tek olayda izlendiğini doğrular. Ortam, etkilenen bölge ve kapsam, ilk ve son gözlem, Apple ve AWS sonuçları, tekrar sayısı, bekleyen işler ve eksik günler izlenebilmeli. Şüphe, doğrulanmış kesinti, erişimin geri gelmesi ve telafinin tamamlanması ayırt edilmeli. Kimlik bilgilerini, IP adresini ve yanıt gövdesini olay kaydına taşıma. [72 saat kararını](README.md#y01-1-v3) her servis için ayrı doğrula. Kesintinin doğrulanma zamanı ilk hata zamanını, genel internet dönüşü servisin doğrulanmış dönüş zamanını değiştirmemeli.

Supabase de erişilemezse kaydı başarılı sayma. Bağımsız uyarı yolu bu yazıma bağlı olmamalı. Erişim döndüğünde eldeki kanıtla açık işleri ve bildirimleri karşılaştır. Aynı olayın yeniden bildirilmesini, mükerrer veri yazımını ve sonucu bilinmeyen gönderimin tekrarlanmasını ayrı ayrı kontrol et. Bu görev [iki saati aşan Shopify makbuzu](#y01-9-shopify) kuralını değiştirmez. Veritabanı değişikliği ve alarm teslim testi yapılmadı.

<a id="y01-1-ilerleme"></a>

## Y01.1.19 ve 27 · Eksik dönemler ve saklama sonrası ilerleme · Açık

30 Aralık 2026 · [V3 kararı](README.md#y01-1-v3) · [D02 sınır testi](D02-REFRESH.md#y01-1-telafi) · [G-RET-02](#g-ret-02)

31 Aralık 2026 · Tüm geçici teknik kesintilerde her etkilenen servis ve kapsam için ilk hata ile doğrulanmış dönüş zamanını ayır. Olayın türüne uygun dönüş kanıtını kullan. Kuyrukta bekleme ve eksiklerin tamamlanma süresini kesinti süresine ekleme. Kesintinin süresi telafi yöntemini belirler. Eksik dönemler, saklama süreleri ve açık makbuzlar kendi kurallarına göre izlenir.

Her mağaza, sağlayıcı ve hesap için ham kayıt, Dataset ve Shopify tesliminin kesintisiz doğrulanmış son dönemini ayrı incele. İşin bitiş saatiyle kapsadığı dönemi ayır. 27 Aralık’taki açık iş, 26 Aralık’ın tamamlanan aşamalarını veya 28 Aralık’ta hiç başlamamış işi gizlememeli. Doğrulanmış satışsız dönem ile eksik dönem ayırt edilebilmeli. 72 saat aşılırsa eksikler kontrollü müdahale için görünür kalmalı.

Mevcut makbuzlar bu ayrımı günlük ve ileride üç saatlik aralıklarda sağlayabilir mi? [D06’daki saklama önerisi](D06-VERI-YASAM-DONGUSU.md#y01-1-saklama) uygulanırsa eski Dataset satırları temizlendikten sonra önceki başarı, dönem boşlukları ve tekrar gönderim koruması nasıl korunacak? Tüm geçmişi taramadan mevcut kayıtlarla doğrulanabiliyor mu? Önce mevcut sorguların ve gerekirse indekslerin maliyetini ölç. Ortak ilerleme tablosunda izlenecek bilgiler kararlaştırıldı. Fiziksel saklama biçimi ve ayrı tablo gereksinimi Faz 4’te değerlendirilecek.

<a id="y01-1-b1"></a>

## Y01.1 · Bulgu 1 · Günlük ilerleme ve iş kilidi · Açık

`20261224120000_d01_daily_progress.sql` 28–47’de sorgu gün seçmeden önce hesapta açık iş arıyor. Bu yüzden 27’deki iş 26–29’un tümünü çalışıyor gösterdi. Kilidi koru. Dönemin doğrulanmış durumunu iş başlatma yetkisinden ayrı oku.

[Ortak kabul](README.md#y01-1-devir) için tek ortak ilerleme tablosunun geliştirmesi Faz 4’e aittir. D02 ve D03 ile paralel çalış. Alanlar ve fiziksel tasarım ayrıca değerlendirilecek. Kesintisiz doğrulanmış aralıkları birleştirirken boşluktan sonraki başarıyı koru. 27 kapanmadan Dataset ve teslimde kesintisiz ilerleme 26’da kalmalı, 28’in tamamlandığı ayrı görülebilmeli. 27 kapanınca yalnız özet ilerlemeli. Özet ile makbuz çelişirse otomatik işlem durmalı.

- [D02 · 2 ve 7](D02-REFRESH.md#y01-1-b2) için eksik dönemleri ayrı döndür. Aynı işi iki çalışanın almasını veritabanında önle.
- [D03 · 3](D03-HAM-KAYIT.md#y01-1-b3) için çok paketli yazım ve geri okuma kanıtını, [D05 · 4 ve 5](D05-SHOPIFY-ANALIZLER.md#y01-1-b4) için rapor ve seviye ayrımını koru.
- [D06 · 6](D06-VERI-YASAM-DONGUSU.md#y01-1-b6) için silme bağımlılıklarını ve izinli temizlikten sonra tekrar gönderimi engelleyecek asgari kaydı doğrula. [Ölçüm ve saklama incelemesi](#y01-1-ilerleme) açık.

[Ortak ilerleme tasarımı · 1 · Aşama ve dönem bazında ilerleme](README.md#y01-1-ortak-ilerleme) · Kısmi doğrulama aşağıdaki 4. adım kaydında. Kalan kabul koşulları açık.

[Faz 1.5 · Bildirim kararı](README.md#faz-1-5-notifications) · Mağazaya özel bildirim geçmişi ortak ilerlemeden ayrı tutulacak. Teknik olay ve etkilenen iş kapsamı üzerinden ilişki kurulacak. Bildirimlerin fiziksel tasarımı Faz 1.5 sonunda kesinleşecek. Y01.1.18 teknik ekip alarmı, Y01.1.17 ve Y01.1.33 mağaza bildirimleri olarak ayrı izlenecek. Kabulde aynı olaya ait mağaza bildirimlerinin farklı zamanlarda kapanabildiğini, sayaç ve geçmişin tutarlılığını ve tekrarlanan gözlemlerde başlangıç zamanının korunduğunu doğrula.

[Y01.1 · Dört adım](README.md#y01-1-dort-adim) · 1 · Başlangıcı kalıcı tut, her dönemi bağımsız oku. Gözlem, ilerleme yazımı ve çalışma yetkisini ayrı doğrula. Eski çalışanın yetkisinin sonlandırılması yarım iş emrini kapatmamalı.

[4. adımın bağımsız denetimi](README.md#y01-1-adim4-denetim) · 1 Ocak 2027 · Günlük durumların ayrı okunması ve 27 Aralık tamamlanınca kesintisiz ilerlemenin 26’dan 28’e geçmesi üç sağlayıcıda doğrulandı. İlerleme sorguları yazma yapmadı. Kaynak silindikten sonraki ilerleme ve makbuz koruması bu denetimin dışında kaldı.
