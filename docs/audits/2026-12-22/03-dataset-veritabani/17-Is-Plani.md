# 17 · Dataset ve veritabanı iş planı

**İlk güvenlik kararı 15-01.** Mevcut dar rolü koruyun. Aynı mağazada A makbuzu ile güncel B hesabının satırlarını birleştirme olasılığı kapanana dek 15-02 için yeni grant, rol erişimi, aktarım veya etkinleştirme yok. Genel okuyucuya geniş hak vermek çözüm değildir. Yalnız izole hesap bağı kanıtı, ayrı yetki kararı ve izinli olay sınırlarıyla sonraki adım değerlendirilir.

Bu belge bir uygulama onayı değildir. Plan sırası önerilen başlama düzenidir. Önkoşul alanı yalnız 15 serisindeki teknik bağımlılıkları gösterir. Her adımın kabulü gelecekte istenecek kanıttır. Mühürlü bulgular değişmedi. Uygulama, OAuth, ham kaynak, SQL, rol değişikliği, izole deneme, canlı işlem, gönderim, merge ve yayın yetkileri bu çalışmayla verilmedi.

## Aşama 3 · İşleri birleştirme ve sıra

Ortak hazırlık bir kez yapılır. 12-C01 tüketim, kaynak makbuzu ve belirsiz sonuçta duruş ölçütlerini bütün işler korur. 15-11 ile 15-12 durum ve okuyucu sözleşmelerini belirler. 15-06 ile 15-09 yalnız başlangıç ölçümlerini hazırlar. Bu işler 15-01 için bağımsız koruma tasarımını bekletmez.

1. **Google** hesabı bağla. 14’teki G02 → G03 sırasını ve G05 ölçümünü sürdür. Search kapsamını PMax ve Shopping kararıyla karıştırma.
2. **Klaviyo** aynı hesap bağını tek aktif hesapla doğrula. Geçmiş erişimi ve geçerli paket seçimini birlikte, fakat ayrı kabul koşullarıyla ele al. Email maliyeti ve Q09 taşmasını performans değişiminden önce kararlaştır. 12-K02/K03 paket ve mantıksal tamlık incelemesini sürdür.
3. **Meta** D03-04 ile 12-M02’yi bir kez uygula. M01 açılmadan pozitif satış kanıtı bekle. Ortak doğrulayıcı değişirse Meta ayrımını yeniden karşılaştır. Ayrı bir Meta SQL işi eklemedim.
4. **Shopify** düzeltme geçmişini ve ilk yayın uygunluğunu ayır. 12-S01 ve K07 sonuç kanıtlarını kendi işlerinde tut. 15-02 izinli teslim kararı en son gelir. Bağımsız bir sorunun ölçüm beklemesi diğer sağlayıcının hazırlığını durdurmaz.

## Aşama 4 · Karar, etki ve kabul ölçütleri

### 1. 15-11 · Destek ve gözlem durumlarının bazı birleşimleri açık

**Ortak hazırlık** · Önkoşul yok

Destek, gözlem ve değer matrisini sağlayıcı örnekleriyle yaz. Google’da ilk uygula. Eski satır envanteri ve geçişi ayrı tasarla. Ürün sahibi kesirli sayım ve bilinmeyen durumlarını netleştirmeli.

**Kabul** — Desteklenen mevcut gözlemde gerçek sıfır ve null ayrılmalı. Onaylı kesirli satış aynı kalmalı. Tanımsız durum çifti reddedilmeli.

**Önceki maddelere etkisi** — 12-G02 (Bağımlılık). Yön ve gerekçe 16 belgesinde, işlem notları 17-Is-Plani.json içinde.

### 2. 15-12 · Okuyucu kopyası ve metin yamaları zamanla ayrışıyor

**Ortak hazırlık** · Önkoşul yok

Sürüm ve ortak görünürlük matrisi çıkar. Tam DDL ve dar okuyucu arayüzü tasarla. Toplu refactor bağımsız değerlendirme beklesin. Funnel ile Conversions için farklı tarih ve kaynak kapsamını ürün sahibi teyit etmeli.

**Kabul** — Boş ve yükseltilen kurulumda iki okuyucunun son tanımı, ACL ve ortak silme filtreleri karşılaştırılmalı. Raporlara özgü tarih kuralları ayrı korunmalı.

**Önceki maddelere etkisi** — Numaralı bir önceki işi kapatmaz. Ayrı değerlendir.

### 3. 15-06 · Tek kontrol satırı mağazaları sıraya sokuyor

**Ortak ölçüm** · Önkoşul yok

Kilit, FIFO, bağlantı ve paket ölçümünü bir kez tanımla. Mevcut kilidi koru. Yeni kapsam ancak yalıtılmış yarış ve silme kanıtından sonra değerlendirilsin. Kilit değişimi için ayrı mimari ve sahip onayı gerekir.

**Kabul** — Aynı gün iki işten yalnız doğru fence ilerlemeli. Farklı mağaza kilit beklemesi, p95, timeouts ve deadlock kaydı karşılaştırılmalı.

**Önceki maddelere etkisi** — R03-02 (Ortak ölçüm), R03-13 (Ortak ölçüm), R04-02 (Ortak ölçüm), G03-12 (Ortak ölçüm), G03-13 (Ortak ölçüm), Q03-04 (Ortak ölçüm), Q05-02 (Ortak ölçüm), Q05-03 (Ortak ölçüm), 12-C01 (Bağımlılık). Yön ve gerekçe 16 belgesinde, işlem notları 17-Is-Plani.json içinde.

### 4. 15-09 · Temizlik imleci kilitli veya bekletilen kayıtları geçebilir

**Ortak saklama** · Önkoşul yok

Tarama turu, kilitle atlanan ve bağımlılığı bekleyen kayıtların takibini tasarla. Sadece ölçümle başla. Bakım imleci ve silme yetkisi ayrı onaylanmalı.

**Kabul** — Kilit bırakıldıktan ve bağımlılık sona erdikten sonraki turda eski kayıt bulunmalı. Önceki makbuz aynı işlemde değişmemeli.

**Önceki maddelere etkisi** — G08-04 (Ortak ölçüm), G08-11 (Ortak ölçüm). Yön ve gerekçe 16 belgesinde, işlem notları 17-Is-Plani.json içinde.

### 5. 15-01 · Funnel makbuzu ile satırların hesabı ayrı çözülüyor

**Google → Klaviyo · ortak hesap koruması** · Önkoşul yok

Google ile başla, Klaviyo tek aktif hesap dalını aynı tasarıma ekle. Makbuz ve güncel bağlantı, hesap, nesil, gün, kaynak kümesini aynı statement içinde doğrula. Uyumsuzlukta boş yayın da üretme. Hesap geçişinde eski makbuzun kapalı kalması için ürün ve yetki kararı gerekir.

**Kabul** — A ve B aynı tarihte farklı ürünlere sahipken seçim değişikliğinden sonra A ile hiçbir snapshot üretilmemeli. Güncel B yalnız B’yi okumalı.

**Önceki maddelere etkisi** — 12-C01 (Bağımlılık). Yön ve gerekçe 16 belgesinde, işlem notları 17-Is-Plani.json içinde.

### 6. 15-04 · Klaviyo geçmiş erişimi kurulum sırasına bağlı

**Klaviyo · kurulum** · Önkoşul yok

Geçmiş yeteneğinin açık ve kapalı kurulum matrisini oluştur. Rol önce veya sonra kurulduğunda aynı izin profili bekle. Kendiliğinden grant verme. Geçmiş erişimi isteniyorsa isimli rol ve imza için ayrıca onay alınmalı.

**Kabul** — Önce rol ve önce migration kurulumlarını karşılaştır. Aynı özellik kümesinde click_history_enabled eşit olmalı.

**Önceki maddelere etkisi** — Numaralı bir önceki işi kapatmaz. Ayrı değerlendir.

### 7. 15-05 · Geçmiş gönderi araması düzeltilmiş eski partiyi dışlamıyor

**Klaviyo · geçmiş** · Önkoşul yok

Düzeltilmiş ve geçersiz kanıtları ele. Pending ham paket ile raporun son geçerli sürümünü ayrı politika altında değerlendir. Pending kullanımının hangi durumda geçerli olduğu karara bağlanmalı.

**Kabul** — İlk gönderim ve doğrulanmış yeniden okumada son sürümü izle. Önceki sürümden kaldırılmış kimlik yeniden eşleşmemeli.

**Önceki maddelere etkisi** — 12-C01 (Bağımlılık). Yön ve gerekçe 16 belgesinde, işlem notları 17-Is-Plani.json içinde.

### 8. 15-03 · Aynı gün Klaviyo e-posta maliyeti tekil sıralanmıyor

**Klaviyo · maliyet** · Önkoşul yok

Dönem sırasını ve düzeltme sürümünü tek seçiciye bağla. Teslimli ve yalnız tıklamalı Email yollarını birlikte karşılaştır. Son dönem mi yayın anı mı esas alınacak belirlenmeli. SMS, MMS ve WhatsApp maliyeti bu işe dahil edilmemeli.

**Kabul** — Aynı gün farklı tahminlerde hem PD hem click-only sorgusu aynı son dönemi döndürmeli. Önceki gün ve gerçek sıfır korunmalı.

**Önceki maddelere etkisi** — Numaralı bir önceki işi kapatmaz. Ayrı değerlendir.

### 9. 15-13 · Klaviyo sınır aşımı boş kümeyle aynı gösteriliyor

**Klaviyo · kapsam** · Önkoşul yok

Yedi Q09 koşulunu tek işte çöz. Her ailede aşım türü, kullanılabilirlik ve kaynak eksikliği ayrı kalsın. Kopya okuyucuyu ayrıca değerlendir. Eksik küme için rapor gösterimi ve yayın duruşu kararı dördüncü incelemeye taşınmalı.

**Kabul** — 20.000 ve 20.001 satır ile gerçekten boş sonuçları ayrı karşılaştır. Büyük sonuçta kapsam işareti korunmalı ve tam yayın yapılmamalı.

**Önceki maddelere etkisi** — Q08-02 (Ortak ölçüm), Q08-04 (Ortak ölçüm), Q09-02 (Aynı sorun), Q09-03 (Aynı sorun), Q09-05 (Aynı sorun), Q09-06 (Aynı sorun), Q09-08 (Aynı sorun), Q09-09 (Aynı sorun), Q09-11 (Aynı sorun), 12-K01 (Bağımlılık). Yön ve gerekçe 16 belgesinde, işlem notları 17-Is-Plani.json içinde.

### 10. 15-07 · Geçmiş araması her sayfada ayrı RPC yapıyor

**Klaviyo · geçmiş maliyeti** · Önkoşul 15-04, 15-05

Yalnız geçerli geçmişte tur ve bayt ölç. Küçük eşleşmede gereksiz okuma ile büyük geçmişte RPC maliyetini karşılaştır. Ölçüm desteklerse sınırlı çoklu sayfa için izin istenmeli.

**Kabul** — İlk, son ve bulunmayan mesajlarda çağrı adedi, byte, zaman, aynı atıf ve limitte kısmi duruşu karşılaştır.

**Önceki maddelere etkisi** — R04-01 (Ortak ölçüm), R04-03 (Ortak ölçüm), R07-25 (Ortak ölçüm). Yön ve gerekçe 16 belgesinde, işlem notları 17-Is-Plani.json içinde.

### 11. 15-08 · Tıklama başına mesaj araması ve satır başına kanıt sorguları

**Klaviyo → Meta · ortak SQL ölçümü** · Önkoşul 15-11, 15-13

Tıklama mesaj aramasını ve ortak validator okumalarını ayrı ölç. Meta adımında yalnız ortak doğrulayıcı etkisini kontrol et. Ortak kodu ikinci kez değiştirme. Yeni indeks veya toplu doğrulama ancak aynı kapsam ve plan kazancı gösterilirse önerilmeli.

**Kabul** — Aynı mesajın çok tıklaması ve farklı mesaj dağılımında satır, toplam, buffers, loops ve geçici disk karşılaştır.

**Önceki maddelere etkisi** — K09-07 (Ortak ölçüm), 12-K05 (Bağımlılık), 12-K07 (Bağımlılık). Yön ve gerekçe 16 belgesinde, işlem notları 17-Is-Plani.json içinde.

### 12. 15-10 · Sürüm kapsamları eşit değil

**Shopify · sürüm** · Önkoşul yok

Google, Klaviyo ve uygulanabilen Meta düzeltme makbuzlarını ilk yayın, düzeltme ve desteklenmeyen sürüm olarak sınıflandır. İlk gönderim kapısını koru. Üçüncü ve sonraki sürümün teslim politikası ile mükerrerlik kararı ürün sahibine ait.

**Kabul** — İlk sürüm ve ardışık düzeltmelerde snapshot geçmişini, son Dataset toplamını ve beklenen yayın yokluğunu ayrı karşılaştır.

**Önceki maddelere etkisi** — Q12-03 (Ortak ölçüm), 12-K02 (Bağımlılık), 12-C01 (Bağımlılık). Yön ve gerekçe 16 belgesinde, işlem notları 17-Is-Plani.json içinde.

### 13. 15-02 · Funnel yayın sorgusuna hazır dar rol yok

**Shopify · Funnel teslim yetkisi** · Önkoşul 15-01

Yalnız 15-01 kapsamı kanıtlandıktan sonra dar okuyucu ve izinli handle listesi için yetki tasarımını değerlendir. Genel okuyucuya doğrudan EXECUTE veya tablo SELECT verme. İlk yayınla sınırla. Rol, fonksiyon, ortam ve teslim için ayrı onay gerekir. 15-01 kapanmazsa yetki değişimi yok.

**Kabul** — Rol başına USAGE ve EXECUTE matrisi ile hem okuma hem snapshot çağrılarını kontrol et. İzin dışı handle reddedilmeli.

**Önceki maddelere etkisi** — Numaralı bir önceki işi kapatmaz. Ayrı değerlendir.

## Aşama 5 · Kanıt sınırları

**Dördüncü denetimden önce** rollerin beklenen erişim matrisi, iki okuyucuda ortak kaynak görünürlüğü, kapsam nedenleri, Q09 yedi kabul koşulu, maliyet sırası, sürüm politikası seçenekleri ve ölçüm sözlüğü kararlaştırılabilir. Eski kayıtları, revizyonları ve makbuzları değiştirmeden fark listesi planlanır. 08 ve 09 ölçüm eşikleri aynen kalır.

**Ayrı onayla izole PostgreSQL** için boş ve yükseltilen kurulum, rol önce ve sonra, owner ve yürütücü erişimleri, etkin fonksiyon tanımları ve RETURN türleri birlikte incelenir. İki oturumda aynı gün ve farklı mağaza, silme ve eski fence, commit öncesi kesinti ile commit sonrası yanıt kaybı ayrılır. Önceki sürüm geri okunmalı, yeni kesin makbuz tek olmalı. Kilit bekleme, ağ, kuyruk, buffer, geçici disk ve toplam süre ayrı tutulur. Kanıt yetersizse indeks, kilit kapsamı ve paket büyüklüğü değişmez. Çelişkili örnekler için ayrıca açık talep gerekir.

**Dördüncü denetçi** Product ve Channel ayrımını, önceki gün gönderilen mesajları, tarih ve ürün atfını, tahmin ile mobil harcamayı, sıfır ve eksik alanların gösterimini, alt ve dip toplamları, düzeltme yükü ve tekrar riskini incelesin. Sağlayıcı alt kırılımları ve tüm sütunlar için onaylı tam kapsam matrisi gerekir. İlgisiz kombinasyonların beklenen yokluğu kayıtlı olmalı. Ham kanıt, Dataset, Shopify yükü, gönderim ve gerçek Analizler görünümü ayrı kalır. Hiçbir adım bu belgeyle geçmiş sayılmaz.
