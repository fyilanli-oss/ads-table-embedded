# 16 · Üçüncü denetimin önceki kayıtlarla karşılaştırması

**232 önceki kaydın 30’unda bağlantı var.** 216 ilk denetim kaydının 24’ü, 16 ikinci denetim bulgusunun 6’sı bağlantılı. 33 çiftin 7’si aynı sorun, 9’u bağımlılık, 17’si ortak ölçüm. 202 boş dizi bağımsız kapsamı gösterir. İlk denetimin yedi Q09 koşulu tek bir 15-13 geliştirmesine girer. İkinci denetim kimlikleri arasında doğrudan aynı sorun yok. 13 yeni bulgunun dokuzu bağlantılı, dördü ayrı kalıyor.

Kaynaklar 11 dağılımının 216 kimliği, bunların 08 kararları ve 06 kapsamları, 09 dosyasındaki 199 ölçüm koşulu, ikinci incelemenin 12 belgeleri ve 13–14 karşılaştırma ile planı. Birim teknik neden ve etkidir. Bağımlılık, diğer katmanın gerektirdiği kanıt veya korunması gereken bir koşuldur. Ortak ölçüm aynı gözlemde nedenleri ayırır. İki işin aynı sağlayıcı, SQL dosyası veya sayısal eşiği paylaşması yeterli bulunmadı. 16-Eslesmeler.json her eski kimliği bir kez içerir. 17 belgesinde ters yönde aynı çiftler vardır.

## 13 ve 14 ile ortak kararlar ve farklar

- D03-04 ve 12-M02 önceki tek ortak Meta işidir. Katalog kapsamı ile 15-13 Klaviyo SQL taşmasını birleştirmedim. Meta 12-M01 satış anlamı ve doğrulanmış kimlik bekler. Yeni bir Meta geçiş izni yok.
- 14’ün yedi Q09 denetimini tek sözlükle ele alma kararı sürer. 15-13 iki okuyucuyu ve büyük JSON oluşmadan sınırlamayı ekler. 12-K01 yalnız açılış dalında Q09-11 ile ilişkilidir. Kaynak eksikliği ile rapor kapasitesi iki ayrı sonuçtur.
- 12-Bagimsiz.md metninde geçmişte tek sayfalık sorgu ayrıca gözlenmiş. Bu 15-07 için destekleyici nottur. Numaralı 12-G05 Google eşleme sorgusudur. Aynı N+1 örüntüsü farklı kayıtların aynı sorun olduğu anlamına gelmez. G05-11 ise Klaviyo kaynak yazma geri okumasıdır.
- 12-G02 eksik terimi toplama sırasında kaybeder. 15-11 tabloya ulaşan durumların uyumunu ele alır. 12-G01/G03/G04 sorgu veya projeksiyon düzeyindedir. DB kısıtı gelmeyen boyutu geri getiremez. 12-S01 ve K07-02/03 metin kanıtını inceler. Funnel hesap yetkisi bunları çözmez.
- 12-K02 ilk devir ve düzeltme ayrımıyla sürüm sınırına bağlanır. 12-K03 fiziksel parça tamlığını, 12-K04 kesirli olay zamanını, 12-K06 mobil tutar birimini ele alır. Bu üçüne SQL okuma, eski paket veya Email dönem sıralaması üzerinden yapay bağ kurulmadı. 12-K05 ve K07, mesaj taraması toplulaştırılırken korunacak ayrımlardır.
- K07-11/12/13 bir iletinin HTTP sonucunu, 15-10 okunabilir revizyonu inceler. Aynı tür kayıp değildir. 12-C01 tüketim makbuzu ve tekrarsız duruş ilkesi korunur. 15-01 çözülmeden 15-02 ile yetki genişletmek hesap ayrımındaki riski açar.
- 14’teki Google → Klaviyo → Meta → Shopify sırasını koruyorum. Ortak ölçüm tek kez tanımlanır. Temiz kurulum, eşzamanlı işlem, performans ve canlı durum açık. Yeni kaynak ya da test incelemesi yapılmadı.

## Üçüncü denetimin 13 kararı

### 15-01 · Funnel makbuzu ile satırların hesabı ayrı çözülüyor

Yüksek risk · DB ve uygulamayı yeniden tasarla. Google ile başla, Klaviyo tek aktif hesap dalını aynı tasarıma ekle. Makbuz ve güncel bağlantı, hesap, nesil, gün, kaynak kümesini aynı statement içinde doğrula. Uyumsuzlukta boş yayın da üretme.

- **12-C01 · Bağımlılık** — Funnel hesabını doğrulamak için consumerReceipt ve gün kanıtı korunmalı. Kaynak makbuzu tek başına yeterli değil.

### 15-02 · Funnel yayın sorgusuna hazır dar rol yok

Doğrulanan kurulum farkı · DB erişimini yeniden tasarla. Yalnız 15-01 kapsamı kanıtlandıktan sonra dar okuyucu ve izinli handle listesi için yetki tasarımını değerlendir. Genel okuyucuya doğrudan EXECUTE veya tablo SELECT verme. İlk yayınla sınırla.

Önceki numaralı kayıtlarda aynı neden, doğrudan önkoşul veya birlikte ölçülecek olay yok.

### 15-03 · Aynı gün Klaviyo e-posta maliyeti tekil sıralanmıyor

Doğrulanan SQL belirsizliği · DB düzelt. Dönem sırasını ve düzeltme sürümünü tek seçiciye bağla. Teslimli ve yalnız tıklamalı Email yollarını birlikte karşılaştır.

Önceki numaralı kayıtlarda aynı neden, doğrudan önkoşul veya birlikte ölçülecek olay yok.

### 15-04 · Klaviyo geçmiş erişimi kurulum sırasına bağlı

Doğrulanan kurulum farkı · DB düzelt. Geçmiş yeteneğinin açık ve kapalı kurulum matrisini oluştur. Rol önce veya sonra kurulduğunda aynı izin profili bekle. Kendiliğinden grant verme.

Önceki numaralı kayıtlarda aynı neden, doğrudan önkoşul veya birlikte ölçülecek olay yok.

### 15-05 · Geçmiş gönderi araması düzeltilmiş eski partiyi dışlamıyor

Yüksek risk · DB ve uygulamayı düzelt. Düzeltilmiş ve geçersiz kanıtları ele. Pending ham paket ile raporun son geçerli sürümünü ayrı politika altında değerlendir.

- **12-C01 · Bağımlılık** — Ham tamlık ve tüketilmiş gün ayrı durumlar. Tarihsel aramada pending kabulünü bu ayrıma göre tanımla.

### 15-06 · Tek kontrol satırı mağazaları sıraya sokuyor

Ölçülecek darboğaz · DB yeniden tasarla. Kilit, FIFO, bağlantı ve paket ölçümünü bir kez tanımla. Mevcut kilidi koru. Yeni kapsam ancak yalıtılmış yarış ve silme kanıtından sonra değerlendirilsin.

- **R03-02 · Ortak ölçüm** — Google koordinatör aşama güncellemesinde görülen bekleme ile yayın kilidini aynı gözlemde karşılaştır. Engelleyen satırı doğrulamadan neden atama.
- **R03-13 · Ortak ölçüm** — Meta koordinatör aşama güncellemesinde görülen bekleme ile yayın kilidini aynı gözlemde karşılaştır. Engelleyen satırı doğrulamadan neden atama.
- **R04-02 · Ortak ölçüm** — Klaviyo koordinatör aşama güncellemesinde görülen bekleme ile yayın kilidini aynı gözlemde karşılaştır. Engelleyen satırı doğrulamadan neden atama.
- **G03-12 · Ortak ölçüm** — Günlük paket doluluğu ile son makbuz süresini eşleştirirken yayın kilidini bekleme ve tutma sürelerini ayır.
- **G03-13 · Ortak ölçüm** — Günlük paket doluluğu ile son makbuz süresini eşleştirirken yayın kilidini bekleme ve tutma sürelerini ayır.
- **Q03-04 · Ortak ölçüm** — Kuyruk kontrolünde aynı anda yayın varsa 30 saniyelik bütçede gerçek blocker ve kilit beklemesini ayrıca kaydet.
- **Q05-02 · Ortak ölçüm** — Yazıcı giriş ve çıkışını DB kilit süresiyle eşleştir. Kuyruk büyümesi tek başına singleton etkisini göstermez.
- **Q05-03 · Ortak ölçüm** — Kısa işte kaçan deadline için önceki işin SQL kilit beklemesini FIFO süresinden ayır.
- **12-C01 · Bağımlılık** — Kilit kapsamı değişirse eski fence, kayıp yanıt ve tek tüketim kuralları aynı kalmalı.

### 15-07 · Geçmiş araması her sayfada ayrı RPC yapıyor

Doğrulanmış sorgu örüntüsü · uygulama ve DB sadeleştir. Yalnız geçerli geçmişte tur ve bayt ölç. Küçük eşleşmede gereksiz okuma ile büyük geçmişte RPC maliyetini karşılaştır.

- **R04-01 · Ortak ölçüm** — Kaynak DB süresini geçmiş sayfa RPC adedi ve baytla eşleştir. Bağlantı açma süresini ayrı izle.
- **R04-03 · Ortak ölçüm** — İç işin 150 saniye ve expiresAt bütçesinde geçmiş aramasının payını ayrıca kaydet.
- **R07-25 · Ortak ölçüm** — Günlük 90 saniye içinde geçmiş sayfa sorgusuna ayrılan süreyi HTTP beklemesinden ayır.

### 15-08 · Tıklama başına mesaj araması ve satır başına kanıt sorguları

Ölçülecek darboğaz · DB sadeleştir. Tıklama mesaj aramasını ve ortak validator okumalarını ayrı ölç. Meta adımında yalnız ortak doğrulayıcı etkisini kontrol et. Ortak kodu ikinci kez değiştirme.

- **K09-07 · Ortak ölçüm** — Development Conversions okumasında sorgu süresinin mesaj aramasına düşen kısmını plan ve çağrı süresiyle ilişkilendir.
- **12-K05 · Bağımlılık** — Toplu mesaj aramasında varyasyon ve medium ayrımı korunmalı. Satışta bulunmayan varyasyon, mesajdan tekil kabul edilmemeli.
- **12-K07 · Bağımlılık** — Tekrarlı PD okumalarını azaltırken mesaj toplamı ve varyasyonları aynı gözlem gibi toplamamak için mevcut ayrım korunmalı.

### 15-09 · Temizlik imleci kilitli veya bekletilen kayıtları geçebilir

İşletim riski · uygulama ve DB iyileştir. Tarama turu, kilitle atlanan ve bağımlılığı bekleyen kayıtların takibini tasarla. Sadece ölçümle başla.

- **G08-04 · Ortak ölçüm** — Aynı temizlik işleminde 10 dakikalık ufuk, kilit ve ikinci turda kalan uygun kayıtlar ölçülmeli.
- **G08-11 · Ortak ölçüm** — 200 adayda held ile kilit yüzünden taramaya girmeyeni ayrı say. İkinci turu da ölç.

### 15-10 · Sürüm kapsamları eşit değil

Doğrulanan kapsam farkı · uygulama ve DB sözleşmesini ayır. Google, Klaviyo ve uygulanabilen Meta düzeltme makbuzlarını ilk yayın, düzeltme ve desteklenmeyen sürüm olarak sınıflandır. İlk gönderim kapısını koru.

- **Q12-03 · Ortak ölçüm** — Yedinci gün ve sonrası düzeltmelerde Dataset revision ve Shopify okuma uygunluğunu aynı önceki makbuzla karşılaştır.
- **12-K02 · Bağımlılık** — İlk gün ve düzeltme eşdeğerliğinde günlük makbuz revision değeri sonraki okuyucunun kabul alanını belirler.
- **12-C01 · Bağımlılık** — Düzeltme önceki kesin tüketim makbuzuna bağlanmalı. Belirsiz yazma yeni revizyon sayılmaz.

### 15-11 · Destek ve gözlem durumlarının bazı birleşimleri açık

Doğrulanan DB kısıt boşluğu · DB ve uygulamayı güçlendir. Destek, gözlem ve değer matrisini sağlayıcı örnekleriyle yaz. Google’da ilk uygula. Eski satır envanteri ve geçişi ayrı tasarla.

- **12-G02 · Bağımlılık** — SQL durum denetimi öncesinde eksik terim present olarak toplanmışsa tablo bunu ayıramaz. Projeksiyonun durum kararı gerekir.

### 15-12 · Okuyucu kopyası ve metin yamaları zamanla ayrışıyor

Teknik borç · DB sadeleştir. Sürüm ve ortak görünürlük matrisi çıkar. Tam DDL ve dar okuyucu arayüzü tasarla. Toplu refactor bağımsız değerlendirme beklesin.

Önceki numaralı kayıtlarda aynı neden, doğrudan önkoşul veya birlikte ölçülecek olay yok.

### 15-13 · Klaviyo sınır aşımı boş kümeyle aynı gösteriliyor

Doğrulanan durum kaybı · DB ve uygulamayı düzelt. Yedi Q09 koşulunu tek işte çöz. Her ailede aşım türü, kullanılabilirlik ve kaynak eksikliği ayrı kalsın. Kopya okuyucuyu ayrıca değerlendir.

- **Q08-02 · Ortak ölçüm** — Ana fact 54000 ile kesildiyse o okumada Klaviyo taşma durumu gözlenmemiştir. İki nedeni aynı çağrıda ayır.
- **Q08-04 · Ortak ölçüm** — Kanal niyeti taşma işareti ile Klaviyo aile durumunu aynı sorguda ayrı sayaçlarla gözle.
- **Q09-02 · Aynı sorun** — tıklama dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- **Q09-03 · Aynı sorun** — tıklama iç satır toplamı 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- **Q09-05 · Aynı sorun** — ürün niyeti dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- **Q09-06 · Aynı sorun** — ürün niyeti iç satır toplamı 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- **Q09-08 · Aynı sorun** — niyet tıklamaları dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- **Q09-09 · Aynı sorun** — niyet tıklamaları iç satır toplamı 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- **Q09-11 · Aynı sorun** — açılış satışları dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- **12-K01 · Bağımlılık** — Açılış satışında Q09-11 taşmasını kaynak atfı eksikliğinden ayırmak için iki aşamanın kapsamı korunmalı.
