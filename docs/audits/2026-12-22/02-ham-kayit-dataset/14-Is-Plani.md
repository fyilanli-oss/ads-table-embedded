# Ham kaynak ve Dataset için bağımsız iş planı

**Önce güvenilir geri okuma ve eksik verinin görünürlüğü, ardından paketleme ve performans.** Kapsam sorularını baştan açarım. Cevap beklerken doğrulanmış, bağımsız sorunların hazırlığı sürebilir. Bu belge plan önerisidir. Uygulama, test, yeni izin, canlı işlem veya yayın onayı içermez.

## Karar özeti

16 ana adımın 1’i koruma, 6’sı uygulama adayı, 3’ü ölçüm, 3’ü kapsam veya ürün kararı, 3’ü kanıt bekleyen iştir. Önce ortak korumayı kabul ederim. Ardından sağlayıcı çalışmalarını **Google → Klaviyo → Meta → Shopify** sırasında başlatırım. Yanlış tamlık ve para toplamını etkileyen işleri yeni kapsamdan önce ele alırım. Her sağlayıcının bütün ölçümlerini bitirmesi diğer işe başlama koşulu değildir.

| İlk denetim sorumlusu | Müdahale | Ölçüm | İkinci denetimle bağlantılı tekil kayıt |
|---|---:|---:|---:|
| Google | 4 | 36 | 2 |
| Klaviyo | 9 | 42 | 11 |
| Meta | 1 | 21 | 1 |
| Shopify | 3 | 33 | 2 |
| Ortak | 0 | 67 | 4 |
| Toplam | 17 | 199 | 20 |

08 kararları ve 09 ölçüm koşulları yalnız 11 dağılımındaki 216 kimlik için kullanıldı. 17 müdahale, 7 değişiklik ile 10 yeniden tasarım kararından oluşuyor. Bunların 3’ü ve 199 ölçümün 17’si burada bağlantılı. Diğer 14 müdahale ile 182 ölçüm kendi sırasında kalır. İlk denetimdeki iş adedine 16 eklemiyorum. 13’teki 23 çiftte 1 aynı sorun, 11 bağımlılık ve 11 ortak ölçüm var. Sekiz ikinci denetim bulgusu bağlantılı, sekizi bağımsız.

## İlk denetimle tek çalışma düzeni

- **Ortak hazırlık.** 67 ortak ölçümün tanımlarını bir kez kur. 09’daki yöntem, koruma ve değiştirme koşullarını sakla. Her gözlemde sağlayıcı, iş türü, ilk gün veya düzeltme, aile, süre, adet, bayt ve kesilme aşamasını gerektiği kadar ayır. Kimlik veya içerik toplama. Çalışmalar arasında farklı iş profillerini tek ortalamada birleştirme. Yetersiz örnek açık kalır. Ölçüm tek başına sınır artışına yetmez.
- **Google.** D01-03 ve O01-05’i hesap keşfi için aynı incelemede iki ayrı koşulla tut. OAuth için ayrı somut izin gerekir. R05-09 okunan kayıt ile saklama birimlerini uzlaştırsın. Bunlar G02/G03 hazırlığını bekletmez. D05-09 için tek değişmez projeksiyon çalışması yap. D05-05’teki hedef sayısı ile G05’teki eşleme sayısını ayrı kaydet. Search Dataset kapsamındadır. Belirli bir kimlik yolunda hedef yokluğu tüm Search verisini dışlamaz.
- **Klaviyo.** R07-05 süre açıklaması ve D04-10 bağımsız okuyucu bayt denetimi ayrı ilerlesin. Q09-02/03, Q09-05/06 ve Q09-08/09 için üç ailede dış dizi ve iç satır toplamını ayrı koru. Q09-11 yalnız açılışla gelen satışların dış dizisini kapsar. Yedi koşulu tek taşma sözlüğüyle ele al. K01 yalnız Q09-11 ile bağlantılı. SQL taşması ve eksik kaynak atfı farklı nedenler. K02 ve K03 için bir istisna tablosunda tek/çok kaynak × tek/çok hedef × ilk/düzeltme karşılaştırılsın.
- **Meta.** D03-04 ve M02 tek geliştirme, tek kabul. M01 için pozitif satışın anlamı ve kimlik kanıtı ayrı kalır.
- **Shopify.** K07-11/12/13’te 404, 413 ve 422 için tek sonuç değerlendirmesinde üç ayrı kanıt gerekir. Kesin ret gösterilemiyorsa belirsiz sonuç ve tekrarsız duruş korunur. S01 ile K07-02/03 metin ölçümü bundan bağımsız yürür.

## Sıra, paralel işler ve kapılar

0–5 numaraları işin öncelik grubudur. 0 ortak koruma, 1 veri doğruluğu, 2 paketler, 3 ölçümler, 4 kararlar, 5 bekleyen riskler. 3 ve 4 hazırlığı hemen başlayabilir. Uygulama grubundaki her iş ayrı somut yetki ve gerekiyorsa sözleşme revizyonu bekler. Önkoşul dizileri yalnız ikinci denetimdeki zorunlu adımları gösterir. İlk denetim yönleri her adımın altında yer alır. Koruma önkoşulu, C01’in değişmezlerini kabul etmek demektir. Tüm uçtan uca kanıtın peşinen bitmesi gerekmez.

G02 ve G03 aynı projeksiyon dosyasını etkilediğinden tasarım paralel, değişiklik sırası G02 sonra G03. K01, M02 ve Shopify ölçüm hazırlığı ayrı yürüyebilir. K02 ile K03 farklı seçimleri düzeltir. Kaynak grubunu doğrulama → mantıksal projeksiyon → hedef paketleme → tek günlük kapanış sırası ortak kabulde birlikte sınanır. Acil durum için bağlantısız bir kaydı önkoşul yapmam. Yalnız aynı gün, kimlik veya kabul için gerçekten gerekli eksik kanıt ilgili adımı durdurur.

**Üçüncü ve dördüncü denetimler öncesi** kayıp gerekçelerini, sıfır ayrımını, sorumluları, ortak ölçüm tanımlarını, tekilleştirme ve makbuz ilkelerini kararlaştırabiliriz. Üçüncü denetimde fiziksel depolama, transaction, geri okuma, eski gün düzeltmesi ve paket kapasitesi birlikte doğrulanmalı. Dördüncüde ürün ve kanal düzeyi, toplama, eksik alanın gösterimi, Shopify yükü ve teslim sonucu karşılaştırılmalı. Bu görev dağılımı plan varsayımıdır. Bağımsız incelemeler gerçekleşmeden ortak değerlendirme yapılmaz. API desteği, sağlayıcı onayı, gerçek veri sıklığı, kesin performans kazancı ve görsel kabul ayrıca kanıt gerektirir.

## Test ve ortak denetim sırası

1. Önce her sağlayıcının tüm kampanya ve alt kırılım tablosunu, üç raporun Product ve Channel sütunlarını, doğal örnekte beklenen satır yokluğu ve gerçek sıfırları yaz. Gerekli yetki ve güncel resmî kaynak kontrolleri sonrası normal akışla başla.
2. Sorgu ve sayfa kapsamını ham zarf, makbuz ve geri okumayla karşılaştır. Kimlik, tutar, tarih ve olaya göre tekilleştirmeyi elle belirlenmiş beklentiyle doğrula. İlk farkta ilgili provayı durdur ve bildir. Çelişkili örnekleri yalnız ayrı açık taleple ele al.
3. Tek ve çok parçalı yazımda ilk gün ve geçmiş düzeltmeyi karşılaştır. Sahiplik, eksik parça, belirsiz cevap ve beklenen revizyon için izin verilen kontrolleri uygula. Üçüncü bağımsız denetimden sonra fiziksel kayıtla ortak kontrol yap.
4. Dördüncü bağımsız denetimden sonra Conversion, Funnel ve Contribution için aynı kaynağın iki kez sayılmadığını satır, ara toplam ve dip toplamında kontrol et. Gerekli ayrı izinlerle Shopify yükü, kabul cevabı ve ekranı doğrula. Gözlenmeyen katmanı açık bırak. Ardından dört denetimin tek ortak karar listesinde yalnız gerçek tekrarları birleştir.

## 16 ana adım ve yönlü bağlantılar

**=** tek uygulama ve kabul. **→** soldaki sonuç veya korunacak kural sağdakine girdi sağlar. Tüm sol işin tamamlanması yalnız o girdiye ihtiyaç duyan kabulü etkiler. **↔** tek gözlemden iki ayrı karar çıkar, karşılıklı engel oluşturmaz. 12- öneki olmayan kayıt 11 dağılımına aittir. 12- ile başlayanlar bağımsız bulgulardır.

### 1. 12-C01 · Kaynak makbuzu ile gerçek tüketimi ayıran kontroller

**0 · Koruma** · Bağımsız başlangıç

Kaynak makbuzu, günlük tüketim makbuzu ve düzeltme revizyonunu ayrı kabul et. Yeniden kullanılabilecek hesap ile her işlemde zorunlu sahiplik ve kanıt kontrolünü ayır. Bütün işlerin yanlış başarı ve tekrar yazım denetimi buna dayanır. Fiziksel transaction kanıtı üçüncü ortak incelemeyi bekler.

**Kapanış ölçütü**  Eksik veya değişen sayfa, eski yetki ve cevabı kayıp yazım başarıya dönüşmüyor. Aynı işlem çoğalmıyor. Doğrulanan geçmiş düzeltme yalnız bir yeni revizyon üretiyor.

- **Bağımlılık** 12-C01 → D05-09 · Projeksiyonun paylaşılması hedefe özgü güncellik, onay, SQL ve makbuz doğrulamalarını ortadan kaldırmamalı. C01 bu yeniden kullanımın sınırını belirliyor.
- **Bağımlılık** 12-C01 → G05-11 · Tur büyüklüğü değişse bile kaynağın ilk ve son sayfa sırası ile bütünlük doğrulaması korunmalı. Kaynak turu Dataset tüketim makbuzu değildir.
- **Bağımlılık** 12-C01 → Q12-03 · Yedinci gün ve sonrası fark ölçümü aynı güne ait doğrulanmış önceki ve sonraki tüketim revizyonlarına bağlı. Sadece ham kayıt makbuzu değişimi ispatlamaz.

### 2. 12-G02 · Eksik eylem değeri tam görünen kısmi toplam üretebilir

**1 · Uygulama** · Önkoşul 12-C01

Google eylem toplamında eksik bileşeni kategori ve alan başına izle. Eksik terimi gerçek sıfırdan ve toplama başlangıcından ayır. Eksik bir terim tam görünen meblağ yaratabilir. Yalnız bu toplamın kuralı değişmeli.

**Kapanış ölçütü**  80 ve eksik tutar her iki sırada eksik, 80 ve 0 ise 80. Sayı ile tutar birbirini kapatmıyor. Kesir ve ham sayfa bağı korunuyor.

İlk 216 kayıtta doğrudan veya dolaylı eşleşme yok.

### 3. 12-G03 · Ürün niyeti tek performans satırına bağlanamazsa sessizce çıkıyor

**1 · Uygulama** · Önkoşul 12-C01

Niyeti eşleşmeyen, tekil veya çoklu olarak ayır. Bağlanmayan sayıyı, nedeni ve sayfa bağını kendi ürün düzeyinde sakla. Sessiz çıkarma, son rapordan teşhis edilemez. Kalıcı temsil üçüncü, rapora etkisi dördüncü incelemeye bağlı.

**Kapanış ölçütü**  Üç sepete ekleme 0, 1 ve 2 performans eşleşmesinde bir kez izlenebiliyor. Çoklu durumda alt satırlarda tahmin yok. Bağlanmayan verinin nasıl sunulacağı ayrıca kararlaştırılıyor.

İlk 216 kayıtta doğrudan veya dolaylı eşleşme yok.

### 4. 12-M02 · Reklam yapılandırma taramasının nerede durduğu saklanmıyor

**1 · Uygulama** · Önkoşul 12-C01

D03-04 ile tek değişiklik yap. Ana performanstan ayrı olarak incelenebilir, incelenen ve kanıtlı reklam sayılarını ve tarama bitiş nedenini taşı. Aynı kontrolü iki kere yazmak çelişen tamlık tanımları doğurur. Tek ortak kabul kaydı yeterli.

**Kapanış ölçütü**  Bütçe kesintisi, incelenmiş ama kanıtsız reklam ve doğrulanmış katalogsuz reklam ayırt ediliyor. Zorunlu tarama eksikse katalog tamamlanmıyor.

- **Aynı sorun** D03-04 = 12-M02 · Aynı reklam döngüsü bütçede kesildiğinde ana performans tamamlandığı halde katalog taramasının kapsamı kayboluyor. İki öneri de tarama sonucunu ayrı kaydetmeyi istiyor.

### 5. 12-K01 · Atıf eksikliği kalıcı kapsam bilgisinden düşüyor

**1 · Uygulama** · Önkoşul 12-C01

Klaviyo niyet ve açılış eksikliğini her ilgili zarf kapanmadan kaydet. Satışta sonradan öğrenilen eksikliği satış kaynağında koru. Etkilenen ölçüyü ve gerekçeyi geçir. Dönüş nesnesindeki işaret kaybolduktan sonra yeniden kurulamayabilir. Kalıcı şema ve alan bazlı sunum ortak inceleme ister.

**Kapanış ölçütü**  İstek bütçesi, kanıt yokluğu, sorgulanmamış durum ve kanıtlı sıfır geri okumada ayrılıyor. Eski günlere tam etiketi verilmiyor. SQL taşması ayrı neden olarak kalıyor.

- **Ortak ölçüm** R07-06 ↔ 12-K01 · Açılışlı işin zorunlu HTTP sayısı ve 11 hakta kalan pay, eksik atfın plan kaynaklı olup olmadığını ölçmek için birlikte gerekir.
- **Ortak ölçüm** R07-07 ↔ 12-K01 · Toplam 21 hak içinden açılışa kalan kapasiteyi, süre yüzünden kullanılmayan hakları ve atfı eksik kalan olayları aynı işte ayır.
- **Ortak ölçüm** R08-11 ↔ 12-K01 · requests ve reserved toplamı 20 olduğunda atlanan açılışlar, kalıcı kayda geçmeyen kısmi atfın nedenlerinden biridir. Tavan değişse de durumun taşınması gerekir.
- **Bağımlılık** 12-K01 → Q09-11 · Açılışla gelen satışın kaynakta çözülememesi ile doğrulanmış açılış sonuçlarının SQL üst sınırında boş dönmesi ayrı nedenler. Aynı rapor girdisinde ikisinin durumu ayrı taşınmalı.

### 6. 12-K02 · İlk devirde 200 satır sınırı düzeltmeden farklı

**2 · Uygulama** · Önkoşul 12-C01

İlk devir ve düzeltmede hedef paket seçimini ham zarf sayısından ayır. Satır ve bayt sınırını birlikte değerlendir. Yeni kapasite açmadan tek günlük kapanış tasarla. Yalnız paket sınırı ölçülürse paketleyiciye hiç ulaşamayan işler görünmez. K03 ile tasarım paralel, birleşik kabul sonradır.

**Kapanış ölçütü**  199, 200, 201 satır ile bayt yüzünden bölünen günlerde ilk devir ve düzeltme aynı anahtarları koruyor. Tüm parçalar kabul edilmeden tek günlük makbuz çıkmıyor.

- **Ortak ölçüm** R07-09 ↔ 12-K02 · Toplam ham kayıt, included ve projeksiyon sayısını aynı günün hedef satır sayısıyla eşleştir. Ham 2.000 ile ilk yazım 200 sınırlarının hangi sırada devreye girdiği ayrılır.
- **Ortak ölçüm** G03-03 ↔ 12-K02 · Yirmi paketlik hazırlayıcıya hiç ulaşamayan 201. satırı kapasite hesabından ayrı say. Paketlemeye girenlerde önce 200 satır mı bayt mı doluyor kaydet.
- **Ortak ölçüm** G03-04 ↔ 12-K02 · İlk gün tek yazıya sığmayı satırın yanı sıra write ve context toplamı belirler. Bir MiB eşiğini ilk gün ve düzeltme için aynı birimle karşılaştır.
- **Bağımlılık** 12-K02 → G03-08 · İlk gün de çoklu hedefe yöneltilirse aynı yarılama algoritması uygulanacak. Parçalama verimi ancak erken ROW_LIMIT geçildikten sonra etkili olur.
- **Bağımlılık** G03-13 → 12-K02 · Klaviyo düzeltmesine açık günlük 20 paketli yazıcı ilk güne de açılacaksa aynı atomik kapanış ve makbuz sınırına uymalı. Tavanı yükseltmek ilk günün seçimini çözmez.

### 7. 12-K03 · Çok parçalı satışın mantıksal tamlığı kimlik adımına ulaşmıyor

**2 · Uygulama** · Önkoşul 12-C01

Çok parçalı satışa gerçekten giren yolları ayır. Her parçanın fiziksel durumunu koru. Tüm grup doğrulanınca sipariş sayımı, açılış ve Shopify bağını kontrollü olarak değerlendir. K02 hedefi, K03 kaynağı ele alır. Birlikte sınanmalı. Giriş etkinliği kanıtlanmadan yeni yol açılmamalı.

**Kapanış ölçütü**  Aynı gün tek ve iki ham parçada aynı sipariş sayısı, ürün ve açılış kanıtını veriyor. Eksik parçada tüketim yok. Yalnız araç yolunda gözlenirse uygulama için tamam denmiyor.

- **Ortak ölçüm** R07-15 ↔ 12-K03 · Sayfa ve referans toplamının tek zarfı aşması çok parçalı yolu seçtirebilir. Aynı toplamı paket sayısı ve grubun doğrulanan ürün sayısıyla karşılaştır.
- **Ortak ölçüm** R07-17 ↔ 12-K03 · Şifreleme sonrası bayt yüzünden bölünen günleri ayır. Aynı olayların tek ve çok zarfta aldığı mantıksal tamlık bu ayrımla karşılaştırılabilir.
- **Bağımlılık** G03-13 → 12-K03 · Çok parçalı ham günün tamamı kabul edilmeden eksik fiziksel makbuzlar tam sayılmamalı. Günlük hedef paketlerinin ortak kapanışı bu kararın son kapısı.
- **Bağımlılık** G05-04 → 12-K03 · Hazırlayıcının hangi çağıranda gerçekten birden çok zarf ürettiği, mantıksal tamlık sorununun hangi yolda devreye girdiğini belirler. 100 üstü tek başına erişim kanıtı değildir.
- **Bağımlılık** G05-10 → 12-K03 · Ürün yazıcısı fiziksel parçaları partial üretir. Bu gruptaki tüm parçaların makbuzu doğrulandıktan sonra satış ve kimlik işlemleri için mantıksal tamlık değerlendirilebilir.

### 8. 12-G05 · Eşleme başına tekil okuma ve tekrar eden Asset Group taramaları

**3 · Ölçüm** · Önkoşul 12-C01

D05 öncesi toplamı, D05-09 sonrasında bir projeksiyon içindeki taramayı ve ayrı eşleme sorgularını ölç. Zaman ve bellek maliyetlerini ayır. İki ayrı tekrarın faydasını iki kez saymamak gerekir. Başlangıç ölçümü erken yapılabilir.

**Kapanış ölçütü**  Rol, hedef, tekil mapping, sorgu adedi, süre ve byte dağılımları aynı kapsamda karşılaştırılmış. Kanıt aynı kalıyorsa ve darboğaz sürüyorsa ayrıca toplu okuma kararı alınmış.

- **Ortak ölçüm** D05-05 ↔ 12-G05 · Rol ve kimlik çifti sayısına karşı tekil eşleme, sorgu adedi ve süreyi aynı gün ölç. Hedef sayısı ile tekil mapping sayısı farklı olabilir.
- **Bağımlılık** D05-09 → 12-G05 · Hedef başına tüm projeksiyonu yeniden kurmak içerideki Asset Group taramalarını da tekrarlar. Önce aynı kaynak ve modun tekrarını ayır, kalan tarama ile tekil eşleme sorgularını ayrıca ölç.

### 9. 12-G04 · Satış başlığı farkı tekilleştirme sırasında görünmüyor

**3 · Ölçüm** · Bağımsız başlangıç

Satılan ürün adı dışında aynı görünen satırların gerçek kırılımını incele. Aynı satır tekrarını, ayrı satış ve farklı reklam teklifinden ayır. Adı tekil kimlik yapmak geçmişi bölebilir. Hacim ve satır yapısı bilinmeden toplama kuralı değişmemeli.

**Kapanış ölçütü**  Başlık farkının bağımsız satış üretip üretmediği dayanakla açıklanıyor. Birleştirme veya bekletme kararı belgeli. Temsil edici örnek yoksa açık kalıyor.

İlk 216 kayıtta doğrudan veya dolaylı eşleşme yok.

### 10. 12-S01 · Doğrulanan Shopify ürün adı her sağlayıcıda aynı biçimde korunmuyor

**3 · Ölçüm** · Bağımsız başlangıç

Ana ürün ve varyant bağını başlıktan bağımsız değerlendir. İlk doğrulama, Dataset, snapshot ve olay hazırlamada yalnız uzunluk ve elenme nedenlerini say. Yalnız aktarılabilen metinleri ölçmek seçilim hatası yaratır. Teslim birimi kesinleşmeden sınır veya alan değişmemeli.

**Kapanış ölçütü**  128 ve 129 UTF-8 bayt, çok baytlı metin, boş ve değişmiş ad, uyuşmayan ebeveyn için kimlik ve etiket kararları ayrı. İlk kayıp aşaması biliniyor ve ortak etiket ihtiyacı kayda alınmış.

- **Ortak ölçüm** K07-02 ↔ 12-S01 · Başlık daha ilk ürün doğrulamasında 128 UTF-8 baytı geçince elenebilir. Snapshot ölçümünde kaynaktan düşen başlıkları da ayrı say, metin kaydetme.
- **Ortak ölçüm** K07-03 ↔ 12-S01 · Aynı başlık için karakter ve UTF-8 bayt kararını ürün doğrulaması ile olay hazırlama arasında karşılaştır. Gönderime gelenleri saymak erken elenenleri göstermez.

### 11. 12-G01 · Merchant kimliği olmayan PMax için Channel ölçümleri sorgu dışında

**4 · Kapsam kararı** · Bağımsız başlangıç

Merchant kimliği olmayan PMax için Channel ölçümlerinin istenip istenmediğini ürün sahibine sun. Search kapsamını ve ürün yokluğu ile sıfır ayrımını koru. Bu bir kapsam sorusu. Merchant bağlantısı bulunmaması tek başına katalogsuzluk kanıtı sağlamaz.

**Kapanış ölçütü**  Kapsam ve beklenen satır yokluğu yazılı. Dahilse sorgu desteği ve hacim kanıtı ayrı uygulama önkoşulu olarak belirlenmiş.

İlk 216 kayıtta doğrudan veya dolaylı eşleşme yok.

### 12. 12-K05 · Mesaj varyasyonu ve ortam satış satırında korunmuyor

**4 · Ürün kararı** · Bağımsız başlangıç

Mesaj, ortam ve varyasyon düzeyinde hangi satış kanıtının gerekli olduğuna karar ver. Olay kimliği ile tıklama toplamının hangi düzeyde korunacağını belirle. Alt kırılım ihtiyacı olmadan depolama kapsamı genişletilmemeli. Rapor düzeyini dördüncü inceleme doğrulamalı.

**Kapanış ölçütü**  A ve B varyasyonlu tek mesajda B satışının izlenebilirliği, belirsiz ortam ve tek tıklama toplamı için beklenen davranış yazılı. İstenen ve dışarıda kalan alanlar açık.

İlk 216 kayıtta doğrudan veya dolaylı eşleşme yok.

### 13. 12-K06 · Mobil maliyet hesap para birimine bağlı olarak dışarıda kalıyor

**4 · Ürün kararı** · Bağımsız başlangıç

SMS, MMS ve WhatsApp için ayrı ortam kanıtı, tutar birimi, kur günü ve maliyet kapsamını kararlaştır. E-posta tahminini ayrı tut. Kur ve ayrı MMS bilgisinin sağlayıcı desteği kanıtlanmadı. Kaynak miktarını tahminle doldurmak maliyeti değiştirir.

**Kapanış ölçütü**  Her ortamda destek, belirsizlik ve birim kararı kayıtlı. EUR ve USD hesapları için sıfır, eksik, geçerli ve kursuz tutarların beklenen sonucu tanımlı. Doğrulanmayan dönüşüm kapalı.

İlk 216 kayıtta doğrudan veya dolaylı eşleşme yok.

### 14. 12-K04 · Gün sonu saniyesinin kesirleri olay penceresinde dışarıda

**5 · Bekleme** · Bağımsız başlangıç

Olay zaman hassasiyeti ve desteklenen filtre sınırı kanıtını bekle. Kanıt gelirse sonraki yerel gece yarısını hariç tutan pencereyi olay okuyucularında birlikte değerlendir. Geçmiş günü tekrar okumak iki pencerenin de dışındaki zamanı düzeltmez. Değer raporunu olayla otomatik birleştirme.

**Kapanış ölçütü**  Resmî dayanak ve gerekli olay örnekleriyle gerçek risk kararı verilmiş. Değişiklik gerekirse 23 ve 25 saatlik günlerde son kesir ve yeni gün ilk anı birer kez sayılıyor.

İlk 216 kayıtta doğrudan veya dolaylı eşleşme yok.

### 15. 12-K07 · Aynı mesajın toplamı ve varyasyonları iki yolda farklı kabul ediliyor

**5 · Bekleme** · Önkoşul 12-K05

Mesaj toplamının varyasyonlarla aynı aile ve ölçüde birlikte gelebilme kanıtını bekle. Destekleniyorsa ortak kontrolün uygulanacağı düzeyi seç. K05 hangi düzeyin geçerli olduğunu belirler. Eski birleştiriciyi koşulsuz kullanmak meşru ayrı aileleri reddedebilir.

**Kapanış ölçütü**  Toplam 100 ile A 40 ve B 60’ın 200 sayılmadığı kanıtlanmış veya bu biçimin desteklenmediği belgelenmiş. Kanıt yoksa bekleme sürüyor.

İlk 216 kayıtta doğrudan veya dolaylı eşleşme yok.

### 16. 12-M01 · Kataloglu satışın doğrulama yolu günlük yazıcıda bağlı değil

**5 · Bekleme** · Önkoşul 12-C01, 12-M02

Kataloglu satışın ürün ve satış anlamı doğrulanana dek mevcut beklemeyi koru. Katalogsuz istisnasını, pozitif satış eşlemesini ve tüm günün devrini ayrı değerlendir. M02 tarama kapsamını açıklar. Satış anlamı, kimlik kanıtı ve hangi raporların etkileneceği ayrıca çözülmeli.

**Kapanış ölçütü**  Yetkili ürün bağı, adet ve değer anlamı ile grup tutarlılığı ayrı kanıtlı. Eksik grupta yanlış tüketim yok. Katalogsuz istisnası yalnız kanıtla uygulanıyor. Kanıt eksikse açılmıyor.

- **Bağımlılık** D03-04 → 12-M01 · Katalogsuz reklam istisnası doğrulanmış yapılandırma gerektiriyor. Eksik taramada bu kanıt üretilemez. Ayrı kapsam işareti satış eşlemesini tek başına sağlamaz.
