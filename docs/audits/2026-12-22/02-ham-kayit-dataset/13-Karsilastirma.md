# Ham kaynak ve Dataset karşılaştırması · Aşama 2

**Doğrudan örtüşen tek çift D03-04 ile 12-M02.** Meta katalog taraması bütçede kesildiğinde ana performansın tamamlanması, yapılandırma taramasının sonunu açıklamıyor.

11-Denetci-Dagilim.json içindeki 216 benzersiz kimliği esas aldım. 08-Kararlar.json içinden yalnız bu kimliklerin 7 Değiştir, 10 Yeniden tasarla ve 199 Ölç kararını, 09-Olcum-Plani.json içinden 199 ölçüm koşulunu ve 06-Sinirlar-Tek-Tek.json kapsamlarını kullandım. Aşama 1’in 16 kaydı sabit kaldı. Yeni kaynak incelemesi veya uygulama doğrulaması yapılmadı.

| Sayım | Adet |
|---|---:|
| Önceki kimliklerden doğrudan aynı | 1 |
| Yalnız ilişkili önceki kimlik | 19 |
| Bağı olmayan önceki kimlik | 196 |
| Önceki kimlik toplamı | 216 |
| Aşama 1’de doğrudan karşılığı olan | 1 |
| Aşama 1’de yalnız ilişkili | 7 |
| Aşama 1’de karşılığı bulunmayan | 8 |
| Aşama 1 toplamı | 16 |

20 önceki kimlikle 8 bağımsız bulgu arasında 23 çift var. Çiftlerin 1 tanesi aynı sorun, 11 tanesi bağımlılık, 11 tanesi ortak ölçüm. D03-04 hem doğrudan hem bağımlı bağ taşıdığından kimlik sayımında yalnız doğrudan grupta. Boş bağlantı dizisi kaydın yanlış olduğunu söylemez. Eski kayıtların önemli bölümü OAuth, kuyruk, saklama, yayın ve süre sınırlarını değerlendiriyor.

Aynı sorun için aynı teknik neden ve aynı kayıp arandı. Bağımlılık bir önkoşulu veya sonraki aşamanın ihtiyaç duyduğu kanıtı gösterir. Ortak ölçüm iki sorunun aynı gözlemle ayırt edilebildiği durumdur. Aynı dosya, sayı, ürün ya da sağlayıcı eşleşme için yeterli sayılmadı. 13-Eslesmeler.json her eski kimliği dağılım sırasıyla içeriyor.

## Öncelik ve karar değişimi

1. Kapsam kaybında D03-04’ü sürdür. K01 için bütçeyi ölçerken eksik atfı ayrıca kalıcı kayda taşı. G02 ve G03 için eksik ölçüleri görünür kıl.
2. Paket kapasitesi tartışmasından önce K02’de ilk devir seçimini, K03’te fiziksel ve mantıksal tamlık ayrımını çöz. M01’de doğrulanmamış satışa izin verme.
3. D05’in tekrar azaltma önerisini koru. G05 için aynı projeksiyon içindeki tekrarların ve tekil eşleme sorgularının maliyetini ayrıca ölç. S01 için başlık ölçümünü ilk doğrulama noktasına taşı. C01’in ayrı makbuzlarını koru.

Önceki hiçbir sınırı bu karşılaştırma gerekçesiyle yükseltmiyorum. Ertelenecek kararlar Merchant ID’siz PMax kapsamı, Klaviyo kesirli olay zamanı, MMS ve mobil tutar birimi, varyasyon raporlama ihtiyacı, karma mesaj düzeyi ve Google satış başlığı kırılımıdır. Aşağıdaki notlar uygulama onayı değildir.

## Doğrudan aynı sorun

### 12-M02 · Reklam yapılandırma taramasının nerede durduğu saklanmıyor

D03-04 önerisi sürüyor. İlan taramasında uygun, incelenen ve doğrulanan adetleri ile kesilme nedenini ayır. Adetler ana raporun tamamlanmasından bağımsız tutulmalı.

- **D03-04 · Aynı sorun**  Aynı reklam döngüsü bütçede kesildiğinde ana performans tamamlandığı halde katalog taramasının kapsamı kayboluyor. İki öneri de tarama sonucunu ayrı kaydetmeyi istiyor.

## Yalnız ilişkili bulgular

### 12-K01 · Atıf eksikliği kalıcı kapsam bilgisinden düşüyor

Önce açılış eksiğini zarf kapanmadan kaydet. 11, 20 ve 21 farklı karar noktaları. Hak artırmak kalıcı kapsam kaydının yerini tutmaz. SQL taşmasını ayrıca göster.

- **R07-06 · Ortak ölçüm**  Açılışlı işin zorunlu HTTP sayısı ve 11 hakta kalan pay, eksik atfın plan kaynaklı olup olmadığını ölçmek için birlikte gerekir.
- **R07-07 · Ortak ölçüm**  Toplam 21 hak içinden açılışa kalan kapasiteyi, süre yüzünden kullanılmayan hakları ve atfı eksik kalan olayları aynı işte ayır.
- **R08-11 · Ortak ölçüm**  requests ve reserved toplamı 20 olduğunda atlanan açılışlar, kalıcı kayda geçmeyen kısmi atfın nedenlerinden biridir. Tavan değişse de durumun taşınması gerekir.
- **Q09-11 · Bağımlılık**  Açılışla gelen satışın kaynakta çözülememesi ile doğrulanmış açılış sonuçlarının SQL üst sınırında boş dönmesi ayrı nedenler. Aynı rapor girdisinde ikisinin durumu ayrı taşınmalı.

### 12-K02 · İlk devirde 200 satır sınırı düzeltmeden farklı

İlk devirde paketleyiciye ulaşamayan günleri de say. Önce ilk gün ve düzeltme için seçim kuralını birleştir, sonra yarılama verimini ölç. Paket tavanı değişikliği beklesin.

- **R07-09 · Ortak ölçüm**  Toplam ham kayıt, included ve projeksiyon sayısını aynı günün hedef satır sayısıyla eşleştir. Ham 2.000 ile ilk yazım 200 sınırlarının hangi sırada devreye girdiği ayrılır.
- **G03-03 · Ortak ölçüm**  Yirmi paketlik hazırlayıcıya hiç ulaşamayan 201. satırı kapasite hesabından ayrı say. Paketlemeye girenlerde önce 200 satır mı bayt mı doluyor kaydet.
- **G03-04 · Ortak ölçüm**  İlk gün tek yazıya sığmayı satırın yanı sıra write ve context toplamı belirler. Bir MiB eşiğini ilk gün ve düzeltme için aynı birimle karşılaştır.
- **G03-08 · Bağımlılık**  İlk gün de çoklu hedefe yöneltilirse aynı yarılama algoritması uygulanacak. Parçalama verimi ancak erken ROW_LIMIT geçildikten sonra etkili olur.
- **G03-13 · Bağımlılık**  Klaviyo düzeltmesine açık günlük 20 paketli yazıcı ilk güne de açılacaksa aynı atomik kapanış ve makbuz sınırına uymalı. Tavanı yükseltmek ilk günün seçimini çözmez.

### 12-K03 · Çok parçalı satışın mantıksal tamlığı kimlik adımına ulaşmıyor

Hazırlama, fiziksel makbuz ve mantıksal gün için üç ayrı durum tut. Tüm ham parçaları doğrulanmış günlerde de Shopify bağı ve sipariş sayımını karşılaştır. Uygulama ile araç girişini ayır.

- **R07-15 · Ortak ölçüm**  Sayfa ve referans toplamının tek zarfı aşması çok parçalı yolu seçtirebilir. Aynı toplamı paket sayısı ve grubun doğrulanan ürün sayısıyla karşılaştır.
- **R07-17 · Ortak ölçüm**  Şifreleme sonrası bayt yüzünden bölünen günleri ayır. Aynı olayların tek ve çok zarfta aldığı mantıksal tamlık bu ayrımla karşılaştırılabilir.
- **G03-13 · Bağımlılık**  Çok parçalı ham günün tamamı kabul edilmeden eksik fiziksel makbuzlar tam sayılmamalı. Günlük hedef paketlerinin ortak kapanışı bu kararın son kapısı.
- **G05-04 · Bağımlılık**  Hazırlayıcının hangi çağıranda gerçekten birden çok zarf ürettiği, mantıksal tamlık sorununun hangi yolda devreye girdiğini belirler. 100 üstü tek başına erişim kanıtı değildir.
- **G05-10 · Bağımlılık**  Ürün yazıcısı fiziksel parçaları partial üretir. Bu gruptaki tüm parçaların makbuzu doğrulandıktan sonra satış ve kimlik işlemleri için mantıksal tamlık değerlendirilebilir.

### 12-G05 · Eşleme başına tekil okuma ve tekrar eden Asset Group taramaları

Önce doğrulanmış kaynak ve mod başına ortak projeksiyonu ayır. Ardından bir projeksiyon içindeki taramayı ve mapping başına sorguyu ölç. D05-05’in Search hedef yokluğu beklentisi ayrı kayıt yoluna aittir. Search Dataset kapsamı korunur.

- **D05-05 · Ortak ölçüm**  Rol ve kimlik çifti sayısına karşı tekil eşleme, sorgu adedi ve süreyi aynı gün ölç. Hedef sayısı ile tekil mapping sayısı farklı olabilir.
- **D05-09 · Bağımlılık**  Hedef başına tüm projeksiyonu yeniden kurmak içerideki Asset Group taramalarını da tekrarlar. Önce aynı kaynak ve modun tekrarını ayır, kalan tarama ile tekil eşleme sorgularını ayrıca ölç.

### 12-M01 · Kataloglu satışın doğrulama yolu günlük yazıcıda bağlı değil

Günlük satış kanıtı bağlanana kadar güvenli bekleme sürmeli. Katalog kapsamını düzeltmek pozitif ürün satışının anlamını veya eşlemesini ispatlamaz.

- **D03-04 · Bağımlılık**  Katalogsuz reklam istisnası doğrulanmış yapılandırma gerektiriyor. Eksik taramada bu kanıt üretilemez. Ayrı kapsam işareti satış eşlemesini tek başına sağlamaz.

### 12-S01 · Doğrulanan Shopify ürün adı her sağlayıcıda aynı biçimde korunmuyor

Önceki bayt ve karakter ölçümünü doğrulama aşamasına kadar genişlet. Başlığın hangi noktada düştüğünü içerik toplamadan ayır. Alanı kırpma ve kimliği başlıktan üretme.

- **K07-02 · Ortak ölçüm**  Başlık daha ilk ürün doğrulamasında 128 UTF-8 baytı geçince elenebilir. Snapshot ölçümünde kaynaktan düşen başlıkları da ayrı say, metin kaydetme.
- **K07-03 · Ortak ölçüm**  Aynı başlık için karakter ve UTF-8 bayt kararını ürün doğrulaması ile olay hazırlama arasında karşılaştır. Gönderime gelenleri saymak erken elenenleri göstermez.

### 12-C01 · Kaynak makbuzu ile gerçek tüketimi ayıran kontroller

Makbuz ve revizyon karşılaştırmasını koru. Tekrar kullanılabilir hesaplamaları, zorunlu güncellik denetiminden ayrı ölç. Yedinci gün kuralı için yeni süre önermiyorum.

- **D05-09 · Bağımlılık**  Projeksiyonun paylaşılması hedefe özgü güncellik, onay, SQL ve makbuz doğrulamalarını ortadan kaldırmamalı. C01 bu yeniden kullanımın sınırını belirliyor.
- **G05-11 · Bağımlılık**  Tur büyüklüğü değişse bile kaynağın ilk ve son sayfa sırası ile bütünlük doğrulaması korunmalı. Kaynak turu Dataset tüketim makbuzu değildir.
- **Q12-03 · Bağımlılık**  Yedinci gün ve sonrası fark ölçümü aynı güne ait doğrulanmış önceki ve sonraki tüketim revizyonlarına bağlı. Sadece ham kayıt makbuzu değişimi ispatlamaz.

## 216 içinde karşılığı olmayan bulgular

### 12-K04 · Gün sonu saniyesinin kesirleri olay penceresinde dışarıda

Gün sonu kesirli saniye riski, geçmiş günün tekrar okunma takvimiyle çözülmez. Olay hassasiyetini ve pencere desteğini doğrulamadan değişiklik yapma.

### 12-K05 · Mesaj varyasyonu ve ortam satış satırında korunmuyor

Mesaj düzeyindeki toplam korunmalı. Varyasyonun satış kanıtına eklenmesi için rapor ihtiyacı netleşmeli. Metin sınırları bu atıf ayrımını açıklamıyor.

### 12-K06 · Mobil maliyet hesap para birimine bağlı olarak dışarıda kalıyor

Mobil harcamanın para birimi ve MMS ayrımı açık. İstek sayısı veya maliyet diye geçen işlem süresi kayıtları parasal ölçünün karşılığı değil.

### 12-G01 · Merchant kimliği olmayan PMax için Channel ölçümleri sorgu dışında

Merchant ID’siz PMax’in Channel kapsamı ürün kararı bekliyor. Merchant bağ kapasitesi ve istek sayısı bu sorgu filtresinin gerekçesini kanıtlamaz.

### 12-G02 · Eksik eylem değeri tam görünen kısmi toplam üretebilir

Kategori toplamında eksik bileşeni öncelikle görünür tut. Veri tipi veya kapasite sınırları eksik terimin toplama etkisini değerlendirmiyor.

### 12-G03 · Ürün niyeti tek performans satırına bağlanamazsa sessizce çıkıyor

Performansa tekil bağlanamayan ürün niyetini ayrıca say. Kanal niyeti rapor dizi sınırı, projeksiyonda çıkarılan sayının nedeni değil.

### 12-G04 · Satış başlığı farkı tekilleştirme sırasında görünmüyor

Satış başlığının ayrı kırılım oluşturduğuna ilişkin kanıt bekle. Shopify başlık boyu ile Google satış satırının tekilliği ayrı meseleler.

### 12-K07 · Aynı mesajın toplamı ve varyasyonları iki yolda farklı kabul ediliyor

Mesaj toplamı ile varyasyon düzeyinin birlikte gelebilmesi doğrulanmalı. Aile sayfa sınırı ölçümleri bu toplama kuralını belirlemiyor.
