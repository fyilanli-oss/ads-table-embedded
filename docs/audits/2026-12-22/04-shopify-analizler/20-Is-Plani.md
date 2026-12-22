# 20 · Dataset → Shopify Analizler için bağımsız iş planı

Bu belge dördüncü denetçinin önerisidir. Nihai birleşik plan veya işlem izni içermez. 18 kayıtları sabit kaldı. 19’daki bütün ilişkiler 20-Is-Plani.json içinde ters yönde bulunur. dependsOn yalnız bu plandaki teknik önkoşulları gösterir. Dış sıra ve kararlar ayrıca aşağıda. done alanları gelecek kabul koşullarıdır.

## Sıralama ve kararlar

1. **Ortak hazırlık** önce makbuz, hesap ve tekrar koruması. 15-01 kapsamı kapanmadan 15-02 yetkisi açılmaz. 12-C01 kaynak ve tüketici ayrımını, 15-11 durumları, 15-12 okuyucu sürümlerini belirler. Güvenli dayanak olmadan doğru satırın kime ait olduğu kanıtlanamaz.
2. **Google** önce PMax ve Shopping için tekil kimlik ve Search dışlaması. 12-G02 ve G03 kapsamı güvenceye alır. Varyant ve çapraz satış ancak bundan sonra tutarlı toplanır. 18-04 para hesabı sonraki sağlayıcılarla paylaşılır.
3. **Klaviyo** önce 15-13 ile taşma, sonra ortam ve atıf. 12-K01/K02/K03 kapsamı, 15-04/05 geçmiş erişimi ve 15-03 tahmin sürümü kendi kabulünü gerektirir. 18-09/10 miktar, 18-17/18 maliyet ayrı ilerleyebilir.
4. **Meta** D03-04 ile 12-M02 yapılandırma kapsamı bir kez ele alınır. 12-M01 satış anlamı açıkken pozitif satış yayını bekler. Meta’nın yeni yolları için ayrıca ürün ve teslim yetkisi gerekir.
5. **Shopify** önce yönlü katkı, şema ve teslim durumları, ardından düzeltme, sorgu ve gerçek çağrı hazırlığı. 18-01 her uygun sağlayıcı için ayrı kabul edilir. Klaviyo’da ayrıca 18-10/17/18, Meta’da 18-15 tamamlanmadan ilgili kapsam açılmaz. Ölçüm tanımları baştan hazırlanabilir. Gerçek yolun kapasitesi çağrı bağlantısı hazır olunca değerlendirilir.

**Sabit kararlar** Conversion Purchase kaldırıldı. Eski okuyucu uyumluluğu korunur. Funnel Purchase oranlarda, Units Sold ek bilgi olarak kullanılır. Search Dataset’te korunur ve üç raporda dışarıda kalır. Prova USD. Satış, gider, miktar veya yuvarlama farkı ürünlere dağıtılmaz. Destekli maliyet ağırlıkları yalnız doğrulanmış asıl gider içindir.

**Açık karar ve onay ayrımı** Unknown gösterimi, ürün-sipariş ve kanal oranı etiketi, eski olay geçişi, düzeltme ve desteklenmeyen servis kapsamı ürün kararı gerektirebilir. Bu kararlar çalışma yetkisi vermez. Burada yalnız belgeler karşılaştırıldı. Kod, test, SQL, rol, OAuth, ham kayıt değişikliği, provider, canlı veri, yayın, PR ve merge işlemi yapılmadı. İlgili uygulama ve izole denemeler somut kapsam onayıyla, sağlayıcı ve mağaza izinleri ayrı doğrulanarak yürütülmeli. İlk hata veya belirsiz yazmada otomatik tekrar yok.

**Kanıt sınırı** Yerel kaynak ve sözleşme incelemesi uygulama niyetini gösterir. Ayrı izinli izole SQL ve uygulama provasıyla hesap, toplam ve tekrar koşulları sınanır. Gerçek Development gönderimi, alındı, sorgu, ekran ve ürün sahibi kabulü ayrı kaydedilir. Her sağlayıcı için kaynak → Dataset → olay → alındı → Analizler zincirinde tüm sütunlar, Product ve Channel, ara ve dip toplamları, beklenen yokluklar, eksik ve sıfır ayrı tutulur. Hiçbir plan satırı gerçekleşmiş sayılmaz.

## İş kayıtları

### 1. 18-29 · Hesap ve mağaza ayrımı

0 · Ortak güvenlik · İç önkoşul yok

Conversion korumasını sabitle. 15-01 çözülmeden Funnel yetkisi açma. Ardından 15-02 için dar rol matrisi iste.

**Kabul** — A makbuzu ve seçili B için sıfır snapshot, güncel B yalnız B. Yanlış mağaza, nesil, sağlayıcı ve handle reddedilir. Yetkisiz rol okuyamaz.

- 12-C01 · Bağımlılık — Kaynak makbuzu, tüketim ve güncel sahiplik kanıtlarını ayrı doğrula.
- 15-01 · Bağımlılık — Conversion hesap kontrolünü Funnel’a genelleme. Önce beklenen hesap ve bağlantıyı tek okumada bağla.
- 15-02 · Bağımlılık — Conversion yetkisinin Funnel’a geçmediğini olumlu ve olumsuz rol matrisiyle göster.

### 2. 18-28 · Belirsiz cevapta kör tekrar yok

0 · Ortak güvenlik · İç önkoşul 18-29

Teslim anahtarını ve tekrar duruşunu koru. Makbuz ve HTTP durumlarını ayır.

**Kabul** — Kayıp cevap, kayıt kaybı ve 24 saat sonrasında otomatik ikinci yazım yok. Teyitli satır atlanır.

- K07-05 · Ortak ölçüm — Tekilleştirmede kullanılan publicationKey uzunluğunu iç ve iletilen anahtardan ayrı ölç.
- K07-07 · Ortak ölçüm — Satır boyutları değiştiğinde rowKey uzunluğu ve tekilliğini aynı denemede izle.
- 12-C01 · Bağımlılık — Önceki yazımın belirsizliği teslimi başlatamaz. HTTP ve DB alındılarını ayır.

### 3. 18-24 · Şema değişikliği dağınık

0 · Ortak sözleşme · İç önkoşul yok

Ölçü, alan, hassasiyet, metin ve sürüm tablosu çıkar. Eski okuyucu uyumluluğunu koru.

**Kabul** — 128/129 ve çok baytlı metinlerde birim açık. Eski snapshot okunur. Yeni ölçünün okuyucu, hesap, satır, doğrulama, bildirim, sorgu ve regresyon etkisi belli.

- K07-02 · Aynı sorun — Snapshot byte kontrolünün geçerli Unicode başlıkları elemesi aynı şema uyumsuzluğu.
- K07-03 · Aynı sorun — Olay metninde karakter ve bayt ayrımını aynı örnekle çöz. Kırpma yapma.
- 12-S01 · Ortak ölçüm — Başlık doğrulama ile olay metnini aynı çok baytlı örneklerde ölç.
- 15-12 · Bağımlılık — Ortak şema değişiminde dondurulan Funnel ve güncel Conversion okuyucularını ayrı sürümle.

### 4. 18-08 · Makbuz ve gerçek katkı satırları farklı ayrıntıda

0 · Ortak sözleşme · İç önkoşul 18-29

Tüm katkı satırlarını kaynak sürümü ve tüketim makbuzuyla özel olarak ilişkilendir.

**Kabul** — Geç satış dahil çift yönlü iz tam. Geçersiz, silinen ve başka hesaptaki kaynaklar kullanılmaz.

- 12-C01 · Bağımlılık — Her türetilmiş satırı kaynak ve tüketici makbuzuna ayrı bağla.
- 15-01 · Bağımlılık — Olay soyu için doğru hesapla okunan gerçek satırları kaydetmek gerekir.
- 15-05 · Bağımlılık — Satır soyunda superseded kayıt kaynak olarak geri gelmemeli.
- 15-09 · Bağımlılık — Yeni soy kayıtları silme bağımlılıklarına eklenirse kilitli kayıtların yeniden ziyaretini kanıtla.

### 5. 18-19 · Yalnız USD kabul ediliyor

0 · Ortak sözleşme · İç önkoşul yok

Provayı USD ile sınırla. Otomatik kur dönüşümü veya diğer para birimlerine açılım yapma.

**Kabul** — USD kabul, USD dışı ve karışık günde açık destek dışı sonuç. Yanlış sıfır yok.

- 12-K06 · Bağımlılık — USD prova dışındaki bilinmeyen maliyeti sıfıra çevirmeden koru.

### 6. 18-05 · Eksik kapsam ve tahmin etiketi kaybolur

0 · Ortak sözleşme · İç önkoşul 18-24

Her ölçü için gözlem, tahmin, kapsam ve taşma durumunu taşı. Toplam oranını yalnız uygun kapsamda üret.

**Kabul** — Sıfır, eksik, unknown, kısmi, eski, destek dışı ve tahmin ayrılır. Ağırlık eksikliğinde güvenilmez oran gösterilmez.

- 12-K01 · Bağımlılık — Eksik atıf kaydı günlük kapsamın tam sayılmasını engellemeli.
- 12-G02 · Bağımlılık — Kaynakta kısmi toplam present olmuşsa sonradan kapsam etiketiyle kurtarılamaz.
- 15-11 · Bağımlılık — Kapsam üretmeden önce destek, gözlem ve değer durumlarını doğrula.
- 15-13 · Bağımlılık — Açık taşma durumu uygulamada complete olarak yutulmamalı.

### 7. 18-26 · Doğrulanmış ana ürün ve Search sınırı

1 · Google · İç önkoşul 18-08

PMax ve Shopping ana ürün kanıtını, direkt ve çapraz satışı koru. Search Dataset’te kalır.

**Kabul** — Varyantlar doğrulanmış ana üründe bir kez. A gideri A’da, B satışı B’de. Birden çok yerleşim belirsiz. İki Search tipinden hedef rapora satır yok.

- 12-G04 · Ortak ölçüm — Başlık farkı ile gerçek ürün kimliğini aynı varyant örnekleminde karşılaştır.

### 8. 18-12 · Eski yolda Search için ayrı davranış var

1 · Google · İç önkoşul 18-26

Eski ve yeni Contribution yollarının rapor dışı Search kuralını birleştir.

**Kabul** — Ürünlü ve ürünsüz Search Dataset’te mevcut, üç rapor ve iki düzeyde yok. Aralık sınırını tüketmez.

Önceki denetimlerde doğrudan eşleşme yok.

### 9. 18-03 · Aynı adlı kayıtlar ayırt edilemiyor

1 · Google · İç önkoşul 18-24, 18-26

Conversion’da adlardan bağımsız kararlı grup kimlikleri tanımla. Klaviyo ve Meta ile tekrarla.

**Kabul** — Aynı isimde iki ürün, kampanya ve kanal ayrı kalır. 3+5=8. Ad değişiminde tek tarihsel kimlik izlenir.

- 12-S01 · Bağımlılık — Başlık kaybında aynı adı taşıyan ürünlerin kararlı kimlikleri korunmalı.

### 10. 18-06 · Çözülemeyen kanal tüm görünümü durdurabilir

1 · Google · İç önkoşul 18-05, 18-26

Belirsiz PMax kanalını kanıtlı kimlikten ayır. Geçersiz null yerine onaylı Unknown gösterimi veya açık bekleme kullan.

**Kabul** — Belirsiz 2 adet başka asset group’a gitmez. Günün kalan kapsamının durumu görünür.

- 12-G03 · Bağımlılık — Düşen niyet grubu ve var olan fakat kanalı belirsiz satırı ayrı uzlaştır.

### 11. 18-11 · Lead Units ile tüm satılan adetler farklı

1 · Google · İç önkoşul 18-06

Funnel Purchase oranların girdisi, Units Sold ek bilgidir. Google doğrudan lead miktarını ayrı taşı.

**Kabul** — Direkt ve çapraz satış, farklı varyant ve eksik lead örneğinde Purchase ve Units Sold karışmaz. Adet oran payı olmaz.

- 12-G01 · Bağımlılık — Merchant kanıtı olmayan PMax için ürün adedi kapsamı üretilemez. Yokluğu açık tut.
- 12-G03 · Bağımlılık — Eşleşmeyen niyetin düşmesi adet birleştirme tabanını eksiltir.

### 12. 18-04 · Net tutar ve para toplamları ayrışabilir

1 · Google · İç önkoşul 18-05, 18-19

Para hesaplarını kaynak hassasiyetinde tut. Gösterilen neti aynı kapsamda gösterilen satış ve giderden üret. Yuvarlama farkını ayrı kaydet, ürünlere dağıtma.

**Kabul** — 1.004 ve 0.005 için 100−1=99 cent. Negatif net, iki satır ve dip toplamında fark ya sıfır ya ayrı, açık ve izlenebilir. Hiçbir ürüne bakiye aktarılmaz.

Önceki denetimlerde doğrudan eşleşme yok.

### 13. 18-02 · Taşma gerçek boş sonuç gibi taşınıyor

2 · Klaviyo · İç önkoşul 18-05, 18-24

15-13 ve Q09 ailesini bir kez ele al. Dış dizi ve iç satır taşmasını iki okuyucuda ayrı döndür.

**Kabul** — 19.999/20.000/20.001 sınırlarında gerçek boş ile taşma ayrılır. complete yalnız tam kapsamda. Ana 54000 ve intent işareti korunur.

- Q08-02 · Ortak ölçüm — Ana fact 54000 duruşunu yardımcı satır kaybına karşı aynı eşik çevresinde kontrol et.
- Q08-04 · Ortak ölçüm — Channel intent taşma işaretini yardımcı kümelerin boş dizi sonucuyla karşılaştır.
- Q09-02 · Aynı sorun — tıklama dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-03 · Aynı sorun — tıklama iç satır toplamı 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-05 · Aynı sorun — ürün niyeti dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-06 · Aynı sorun — ürün niyeti iç satır toplamı 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-08 · Aynı sorun — niyet tıklamaları dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-09 · Aynı sorun — niyet tıklamaları iç satır toplamı 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- Q09-11 · Aynı sorun — açılış satışları dış dizisi 20.000 sınırını aşınca [] ile gerçek boş küme ayırt edilemiyor.
- 15-12 · Bağımlılık — Taşma çözümü dondurulmuş kopyada da uygulanmalı.
- 15-13 · Aynı sorun — Aynı dört Klaviyo ailesinde aynı boş dizi kaybı. Tek SQL çözümü ve iki tüketici kabulü.

### 14. 18-16 · MMS ve Push kapsamı kanıtlanmıyor

2 · Klaviyo · İç önkoşul 18-03, 18-08

Campaign ve Flow için Email, SMS, MMS, WhatsApp, Push ve diğer ortam kanıtını ayır. Mesaj ve varyasyon tekilliğini kontrol et.

**Kabul** — Her hizmette doğru mesaj ya da açık destek dışı sonuç. MMS’in SMS kabulü yalnız gerçek eşleme kanıtıyla. Tek ağırlık bir kez kullanılır.

- 12-K05 · Bağımlılık — Mesajın ortam ve varyasyon kimliği servis sınıflamasını belirler.
- 12-K07 · Bağımlılık — Üst mesaj ve varyasyonun birlikte sayılmasını servis ağırlıklarından önce dışla.
- 15-04 · Bağımlılık — Eski mesaja bağlanan servis yolunun geçmiş erişimi kurulum sırasından bağımsız kanıtlanmalı.

### 15. 18-09 · Purchase ürün başına sipariş sayısıdır

2 · Klaviyo · İç önkoşul 18-02, 18-16

Purchase hesabını oranlar için ürün-sipariş düzeyinde tanımla. Benzersiz kanal siparişi iddiası ekleme.

**Kabul** — A×2 B×1 içeren tek siparişte ürün Purchase toplamı 2, ek adet 3. Kanal oranının kapsamı açık. Açılma ve doğrudan atıf mükerrer değil.

- 12-K03 · Bağımlılık — Mantıksal tamlık yoksa sipariş tekilliği doğrulanamaz.
- 15-11 · Bağımlılık — Gerçek sıfır, eksik sayaç ve kesirli değer anlamını oran hesabından önce bağla.

### 16. 18-10 · Yalnız adet kanıtı olan satır eklenmez

2 · Klaviyo · İç önkoşul 18-09

Yalnız adet kanıtı olan tam ve atıflı satırları anahtar birleşimine al. Eksik aksiyon uydurma.

**Kabul** — Tıklamasız iki adet görünür, Purchase bilinmiyorsa boş kalır. Eylem günü ve gönderim günü korunur.

- 12-K01 · Bağımlılık — Atfı olmayan satır ile atfı sağlam yalnız adedi olan satırı ayır.
- 12-K03 · Bağımlılık — Eksik paket nedeniyle düşen satışları miktar birleştirmesiyle geri üretme.

### 17. 18-17 · Günlük tahmin ile aylık tutar farkı

2 · Klaviyo · İç önkoşul 18-02, 18-04, 18-16

15-03 ile geçerli tahmini tekilleştir. Email tıklama günü ağırlığını açıkla. Günlük yuvarlama farkını ayrı izle.

**Kabul** — 10 USD için 30×0.33 ile 10 arasındaki fark görünür. Tahmin değişimi, sıfır ağırlık ve boş gün ayrı. Ürünlere ek fark yok.

- 15-03 · Bağımlılık — Günlük tahmini dağıtmadan önce aynı gün geçerli tek sürümü belirle.

### 18. 18-18 · Mobil maliyet erken yuvarlanır

2 · Klaviyo · İç önkoşul 18-02, 18-04, 18-16

Mobil USD harcamasını gönderim günüyle eşleştir. Kaynak hassasiyetini son gösterime dek tut.

**Kabul** — İki 0.004 tutarının dönem farkı izlenir. SMS ve WhatsApp gecikmiş tıklamaları tekil. Tahmin ve gerçek maliyet karışmaz.

- 12-K06 · Bağımlılık — Mobil tutarın para kanıtı kesinleşmeden kuruş mutabakatı geçmez.

### 19. 18-15 · Yerel katalog kırılımı reklam farkını taşımaz

3 · Meta · İç önkoşul 18-05, 18-08, 18-19

D03-04 ve 12-M02 kapsamını kullan. 12-M01 satış kanıtını bekle. Reklam bakiyesini ürünlere dağıtma.

**Kabul** — 100 reklam ve 80 ürün için 20 ayrı bakiye. Katalogsuz, belirsiz ve kataloglu kapsam ayrılır. Kanıtsız pozitif satış yayımlanmaz.

- D03-04 · Bağımlılık — Katalog taraması eksikse reklam farkı sınıflandırılamaz. 12-M02 ile bir kez tamlık kaydet.
- 12-M01 · Bağımlılık — Pozitif katalog satışının kanıtı çözülmeden reklamla satış mutabakatı kapanmaz.
- 12-M02 · Bağımlılık — Eksik yapılandırma taraması ile gerçek katalogsuz reklamı ayır.

### 20. 18-27 · Karşı bacak ayrı ölçüdür

4 · Shopify · İç önkoşul 18-12

Contribution From ve To ölçülerini ayrı koru. Gerçek sipariş toplamına ikisini birden ekleme.

**Kabul** — A→B 2 ve B→A 3 için From 5, To 5, gerçek miktar 5.

Önceki denetimlerde doğrudan eşleşme yok.

### 21. 18-14 · Karşı bacak her zaman iki seviyede oluşmuyor

4 · Shopify · İç önkoşul 18-27

Hedefi çözülemeyen karşı bacağın Channel farkını ayrı mutabakat kaydında tut.

**Kabul** — Product To = Channel To + gerekçeli dışlama. Direkt, tek hedef ve birden fazla hedef ayrı incelenir.

Önceki denetimlerde doğrudan eşleşme yok.

### 22. 18-13 · Yeni kimlikli taslak ile eski gönderim ayrışıyor

4 · Shopify · İç önkoşul 18-14, 18-24

Kimlikli Contribution taslağını eski SKU ve satış şemasından ayrı sürümle. Onaylı olay ve sorgu eşlemesi hazırla.

**Kabul** — Product 12 ve Channel 15 alan. 16. alan gönderilmez. İki düzeyde boyut, tür, para ve ölçü eşleşir.

Önceki denetimlerde doğrudan eşleşme yok.

### 23. 18-20 · Kısmi teslim toplu belirsizliğe döner

4 · Shopify · İç önkoşul 18-28

Kısmi teslimi görünüm, sıra ve neden bazında kaydet. 404, 413 ve 422 kesinliğini bağımsız kanıtla.

**Kabul** — İkinci görünümde kesintide ilk görünüm alındıları korunur. Ret ile belirsizlik ayrılır ve otomatik tekrar yapılmaz.

- K07-11 · Bağımlılık — 404 sonucunun kesinlik sınıfını koruyarak toplu duruşa aktar.
- K07-12 · Bağımlılık — 413 sonucunun kesinlik sınıfını koruyarak toplu duruşa aktar.
- K07-13 · Bağımlılık — 422 sonucunun kesinlik sınıfını koruyarak toplu duruşa aktar.
- Q10-02 · Ortak ölçüm — Yanıt kesintisinin hangi sırada kısmi teslim ürettiğini kaydet.

### 24. 18-07 · Geç düzeltme güncel olaylara bağlı değil

4 · Shopify · İç önkoşul 18-08, 18-20, 18-24

15-10 ile aynı sürüm tablosunu kullan. Güncel handle için teyitli önceki görünümden fark tasarla. Belirsiz düzeltmeyi beklet.

**Kabul** — 100→110, sonraki değişim, ad değişimi ve silmede tek nihai değer veya açık bekleme. Eski probe kullanılmaz.

- Q12-03 · Ortak ölçüm — Yedinci gün ve sonrasındaki farkları revizyon ve rapor bazında ölç.
- 15-05 · Bağımlılık — Düzeltme girdisinden geçersiz eski paketleri dışla.
- 15-10 · Bağımlılık — Okunabilir revizyon aralığını ve olay farkı uygulamasını ayrı doğrula.

### 25. 18-22 · ShopifyQL toplam davranışı açık

4 · Shopify · İç önkoşul 18-03, 18-04, 18-05, 18-11, 18-13

Sorguları aynı tarih aralığında tüm boyutlar, filtreler ve sıralama için hazırla. Conversion Purchase ekleme. Funnel oranlarını toplam sayaçlardan hesapla.

**Kabul** — CPC 10/4=2.5. ROAS satış/gider. Dört Funnel oranı boyut kaldırıldığında yeniden hesaplanır. Sıfır payda boş, Units Sold ek bilgi. Ekran kanıtı 18-21’de.

Önceki denetimlerde doğrudan eşleşme yok.

### 26. 18-01 · Tek otomatik zincir yok

4 · Shopify · İç önkoşul 18-29, 18-20, 18-07, 18-22

Yetkili işi kapalı makbuza bağlama tasarımını her uygun sağlayıcı ve rapor için ayrı yap. 15-02 olmadan Funnel açma.

**Kabul** — İzole çağrı izinde beklenen satır ve handle sayısı doğru. Uygun olmayan sağlayıcıda sıfır istek. Gerçek gönderim ayrıca onaylı.

- 15-02 · Bağımlılık — Funnel işinden önce 15-01 kanıtı ve ayrı dar rol kabulü gerekir.

### 27. 18-23 · Seri ağ ve veri tabanı yükü

4 · Shopify · İç önkoşul 18-01

1000 mağaza için okuma, sayfalama, bellek, kilit, kuyruk ve tek olay maliyetini ayrı ölçmeyi planla.

**Kabul** — Aynı hacimde p50/95/99, adalet, gecikme, hata ve kesilme kaydı mevcut. Ortak ölçüm eşikleri değerlendirilmeden kapasite iddiası yok.

- K07-01 · Ortak ölçüm — 1000 satırlık şifreli sayfanın bellek ve süresini aynı yükte kaydet.
- K09-05 · Ortak ölçüm — Development havuz bekleme p99 ölçümünü seri teslim süresinden ayır.
- K09-06 · Ortak ölçüm — Development bağlantı kurulma ve başlama hatalarını aynı kapasite örnekleminde ayır.
- K09-07 · Ortak ölçüm — Development sorgu zaman aşımında kilit, yürütme ve ağ payını ayır.
- Q08-02 · Ortak ölçüm — 20.001. uygun satıra ulaşan günlerde SQL süresini hacimle ilişkilendir.
- Q10-02 · Ortak ölçüm — 15 saniyelik gönderim sınırı ve kalan süre kesintilerini p99 yanında ayır.
- 12-G05 · Ortak ölçüm — Eşleme maliyetlerini teslim maliyetinden ayrı aynı gün hacminde ölç.
- 15-06 · Ortak ölçüm — Mağazalar arası ortak kilit beklemesini teslim süresinden ayır.
- 15-07 · Ortak ölçüm — Geçmiş RPC sayısı ve ağ hacmini seyrek gönderim gününde ölç.
- 15-08 · Ortak ölçüm — Tıklama sayısı başına alt sorgu ve gerçek tarama maliyetini ayır.

### 28. 18-21 · 202 görünürlük teyidi sağlamaz

5 · Ekran · İç önkoşul 18-01

İzinli Development tesliminde HTTP alındısı ile Analizler görünürlüğünü ayrı uzlaştır.

**Kabul** — İki düzeyde yayımlanmış şema, gerçek sorgu, görünür değer ve ekran kontrolü. 730 gün sonrası boyut sınırı açık.

Önceki denetimlerde doğrudan eşleşme yok.

### 29. 18-25 · Yerel test uçtan uca kabul sağlamaz

5 · Kabul · İç önkoşul 18-21, 18-23, 18-10, 18-17, 18-18, 18-15

Aşama kanıtlarını aynı kaynak satırı üzerinden birleştir. Desteklenmeyen veya görülmeyen hücreleri açık bırak.

**Kabul** — Her sağlayıcı, tür, seviye ve sütunda beklenen ile görülen veya gerekçeli yokluk, ara ve dip toplam, ayrı owner görsel kabulü.

- 12-K02 · Bağımlılık — İlk gün 201 satırda duran yolu teslim kanıtında tamamlandı sayma.
- 12-K04 · Ortak ölçüm — Gece yarısı sınırını kaynak, Dataset ve rapor zamanlarıyla ayrı gözle.
