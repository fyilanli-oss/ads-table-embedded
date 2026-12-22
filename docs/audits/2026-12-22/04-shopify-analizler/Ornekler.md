# Shopify Analizler için 29 örnek

> V1 görüşmelerinden açıklamalı örnekler. Sayılar ve olası sonuçlar temsilidir. Bu belge teknik kabul veya uygulama onayı vermez. Ayrıntılar için [denetim dizinine](../README.md) bakın.

## 18-01 — Otomatik gönderim zinciri eksik

🟠 **Mimari risk**

Google günlük refresh işlemi tamamlandı. Dataset’e bütün veriler doğru yazıldı.

| Rapor | Mevcut durum |
|---|---|
| Conversion | HTTP gönderim kodu mevcut. Otomatik başlatma eksik. |
| Funnel | Gönderilecek veriler hazırlanıyor. Gerçek gönderimi çağıran bağlantı eksik. |
| Contribution | Yeni rapor taslağı mevcut. Gönderim bağlantısı eksik. |

**Sonuç:** Dataset’in tamamlanması, üç raporun Shopify’a ulaşacağı anlamına gelmiyor.

**Denetçinin önerisi** Her raporun gönderimini tamamlanmış Dataset işlemine bağlamak.

---

## 18-02 — Klaviyo 20.000 kayıt sınırı

🔴 **Kod hatası**

Bir Klaviyo Campaign’i yoğun ilgi gördü.

| Tıklama kayıt sayısı | Sorgudan dönen kayıt |
|---:|---:|
| 19.999 | 19.999 |
| 20.000 | 20.000 |
| 20.001 | 0 |

Satış verileri mevcut olmasına rağmen tıklama kayıtları tamamen kaybolabiliyor. Üstelik gönderim hazırlığı tamamlandı sayılabiliyor.

**Etkilenenler:** Conversion ve Funnel, Click, Spend, CPC, ROAS ve geçiş oranları.

**Denetçinin önerisi** Kayıtları sayfalar halinde okumak ve sınır aşımını boş veriden ayırmak.

Üçüncü denetçinin **15-13** maddesiyle bağlantılı.

---

## 18-03 — Aynı isimli farklı ürünlerin birleşmesi

🔴 **Kod hatası**

Aynı kampanya ve Channel altında iki farklı ürünümüz bulunuyor.

| Product ID | Product | Click |
|---:|---|---:|
| 1003 | Silver Earring | 30 |
| 1006 | Silver Earring | 50 |

Kod içeride bu ürünleri ayırıyor. Ancak Shopify’a gönderilen Conversion boyutlarında kimlikler bulunmuyor.

Shopify’da oluşabilecek görünüm:

| Product | Click |
|---|---:|
| Silver Earring | 80 |

**Sonuç:** Kullanıcı iki farklı ürünün performansını ayrı göremeyebilir.

Aynı problem Campaign ve Channel isimlerinde de oluşabilir.

**Denetçinin önerisi** Product ID, Campaign ID ve Channel ID’yi rapor boyutlarına taşımak.

---

## 18-04 — Sales After Spend hesaplama farkı

🔴 **Kod hatası**

Google’dan aşağıdaki değerler geldi.

| Metrik | Ham değer | Yuvarlanmış değer |
|---|---:|---:|
| Sales | $1,004 | $1,00 |
| Spend | $0,005 | $0,01 |
| Sales After Spend | $0,999 | $1,00 |

Kullanıcı rapora baktığında:

**$1,00 − $0,01 = $0,99**

Ancak Sales After Spend sütununda $1,00 görüyor.

Üç değer birbirinden bağımsız yuvarlandığı için oluşuyor.

**Denetçinin önerisi** Para hesaplamalarını aynı yuvarlama yöntemiyle tutarlı hale getirmek.

Burada bizim daha önce aldığımız **yuvarlama farklarını ürünlere dağıtmama** kararı korunacak.

---

## 18-05 — Eksik veriden hatalı oran hesaplanması

🟠 **Mimari risk**

| Product | Click | Spend | CPC |
|---|---:|---:|---:|
| Silver Necklace | 2 | $10 | $5 |
| Silver Earring | — | $20 | — |
| **Toplam** | **2** | **$30** | **$15** |

Silver Earring’in Click değeri alınamadı. Ancak Spend değeri toplamda bulunuyor.

Shopify toplam CPC’yi $30 ÷ 2 üzerinden hesaplayabilir.

**Sonuç:** $15 matematiksel olarak hesaplanabiliyor fakat gerçek CPC’yi temsil etmiyor.

Ayrıca tahmini maliyet ile doğrulanmış maliyet arasındaki bilgi de gönderim sırasında kaybolabiliyor.

**Denetçinin önerisi** Her metriğin veri bütünlüğünü korumak ve eksik kapsamdan oran üretilmesini engellemek.

---

## 18-06 — Bir ürünün tüm Funnel gönderimini durdurması

🔴 **Kod hatası**

Google PMax kampanyasında aşağıdaki ürünler bulunuyor.

| Product | Channel | Units Sold |
|---|---|---:|
| Silver Necklace | Necklace | 5 |
| Silver Bracelet | Bracelet | 3 |
| Silver Earring | Belirlenemedi | 2 |

Google hesaplama kodu Channel belirlenemeyen ürün için boş Channel ID oluşturabiliyor.

Shopify gönderim doğrulaması ise Channel ID’nin dolu olmasını zorunlu tutuyor.

**Sonuç:** Silver Earring nedeniyle Silver Necklace ve Silver Bracelet dahil bütün Funnel gönderimi durabilir.

**Denetçinin önerisi** Channel belirlenemeyen kayıtların açık ve tutarlı bir davranışa bağlanması.

---

## 18-07 — Geçmiş gün düzeltmelerinin yeni raporlara bağlanmaması

🟠 **Mimari risk**

| İşlem | Dataset Sales |
|---|---:|
| Pazartesi ilk gönderim | $100 |
| Perşembe geç gelen satış | $10 |
| Pazartesi güncellenmiş toplam | $110 |

Daha önce geliştirdiğimiz geçmiş gün düzeltme mekanizması mevcut.

Ancak bu mekanizma eski Shopify prova olaylarını kullanıyor. Yeni rapor olaylarına bağlantısı doğrulanmamış.

**Sonuç:** Dataset $110 gösterirken Shopify $100 olarak kalabilir.

**Denetçinin önerisi** Geçmiş gün düzeltmelerini güncel olay tanımlarına bağlamak.

EO-07-A geçmiş gün düzeltmeleri ve **15-10** ile bağlantılı.

---

## 18-08 — Rapordaki verinin kaynağına geri dönememek

🟠 **Mimari risk**

- Pazartesi Klaviyo Campaign gönderildi.
- Çarşamba Silver Necklace tıklandı.
- Cuma satış gerçekleşti.
- Satış sağlayıcının atıf kuralı gereği pazartesiye yazıldı.

Pazartesi raporu hazırlanırken farklı günlerde alınan kayıtlar birlikte kullanılıyor.

Ancak mevcut gönderim kaydı tek bir kaynak paketinin kimliğini saklıyor.

**Sonuç:** Kullanıcı ileride bu satışın nereden geldiğini sorduğunda bütün kaynak kayıtlarına mevcut gönderim belgesinden geri dönemeyebiliriz.

**Denetçinin önerisi** Her rapor satırını oluşturan kaynak kayıtlarını AdsTable içerisinde izlenebilir hale getirmek.

---

## 18-09 — Funnel Purchase toplamının sipariş sayısını aşması

🔵 **Ürün kararı**

Bir müşteri tek siparişte aşağıdaki ürünleri aldı.

| Product | Purchase | Units Sold |
|---|---:|---:|
| Silver Necklace | 1 | 2 |
| Silver Earring | 1 | 1 |
| **Toplam** | **2** | **3** |

Gerçek sipariş sayısı **1**.

Ürün bazında satın alma sayısı **2**.

Satılan ürün adedi **3**.

**Sonuç:** Product seviyesinde anlamlı olan Purchase, Channel seviyesinde benzersiz sipariş sayısını temsil etmiyor.

**Denetçinin önerisi** Purchase metriğinin ürün bazındaki anlamını açıkça tanımlamak.

Bu bizim daha önce uzun uzun tartıştığımız konu. Conversion’dan Purchase kaldırma kararımızı değiştirmiyor.

---

## 18-10 — Klaviyo Funnel’da satış adedinin kaybolması

🔴 **Kod hatası**

Klaviyo e-posta açılışına atfedilen bir siparişte iki farklı ürün satıldı.

| Product | Click | Purchase | Units Sold |
|---|---:|---:|---:|
| Silver Necklace | 5 | 1 | 1 |
| Silver Earring | — | — | 2 |

Silver Earring’in satılan adedi biliniyor. Ancak ürüne ait diğer Funnel hareketleri bulunmuyor.

Kod mevcut Funnel hareketlerini dolaşarak Units Sold ekliyor. Yalnızca satış adedi bulunan ürün için yeni satır oluşturmuyor.

**Sonuç:** İki adet Silver Earring Funnel raporuna hiç girmeyebilir.

**Denetçinin önerisi** Satış adedi doğrulanmış ürünleri de raporun oluşturulacağı ürün listesine dahil etmek.

---

## 18-11 — Funnel ve Conversion Units Sold farklılığı

🔵 **Ürün kararı**

Silver Necklace reklamına tıklayan müşteri aşağıdaki ürünleri satın aldı.

| Satılan ürün | Adet |
|---|---:|
| Silver Necklace | 2 |
| Silver Earring | 1 |

Conversion raporunda toplam üç adet satış bulunabilir.

Funnel ise reklamı yapılan Silver Necklace’ın doğrudan satılan iki adedini gösterir.

**Sonuç:** Conversion ve Funnel Units Sold dip toplamları farklı olabilir.

**Denetçinin önerisi** Funnel’daki Units Sold değerinin doğrudan reklam ürünü satışını temsil ettiğini kesinleştirmek.

Bu davranış bizim son ürün kararımızla uyumlu olabilir.

---

## 18-12 — Google Search’ün eski kod üzerinden rapora girebilmesi

🟠 **Mimari risk**

Google Search kampanyasının Dataset’te $30 satışı bulunuyor.

| Kod yolu | Davranış |
|---|---|
| Güncel rapor taslağı | Search rapora alınmıyor |
| Eski rapor yolu | Belirli koşullarda Channel satışına eklenebiliyor |

**Sonuç:** Kullanılan kod yoluna göre rapor kapsamı değişebilir.

**Denetçinin önerisi** Search’ün rapordan çıkarılması kararını bütün rapor yollarından önce tek noktada uygulamak.

Search verisinin Dataset’te tutulması korunacak.

---

## 18-13 — Contribution yeni şablonunun eski gönderimle uyuşmaması

🟠 **Mimari risk**

Yeni Contribution raporunu hazırladık.

| Seviye | Boyut | Metrik | Toplam alan |
|---|---:|---:|---:|
| Product | 10 | 2 | 12 |
| Channel | 13 | 2 | 15 |

Ancak eski Shopify gönderim mekanizması SKU ve parasal alanlar içeren eski yapıyı bekliyor.

Yeni taslakta hangi Shopify olayına gönderileceği bilgisi de bulunmuyor.

**Sonuç:** Yeni rapor doğru hazırlansa bile mevcut gönderim mekanizmasıyla doğrudan Shopify’a ulaştırılamıyor.

**Denetçinin önerisi** Yeni şablonu güncel olay tanımları ve gönderim mekanizmasıyla birlikte ele almak.

Channel’da 15 alanın tamamı kullanılmış durumda.

---

## 18-14 — Contribution Product ve Channel dengesinin bozulması

⚪ **Doğrulama gerekli**

Silver Necklace reklamından iki adet Silver Earring satıldı.

| Product | Contribution To |
|---|---:|
| Silver Necklace | 2 |

İlişkili Channel bilgileri çözülemediğinde Product seviyesinde katkı oluşturulabilirken Channel seviyesinde aynı katkı oluşmayabiliyor.

| Seviye | Contribution To |
|---|---:|
| Product | 2 |
| Channel | — |

**Sonuç:** İki seviyenin katkı dip toplamları birbirinden ayrılabilir.

**Denetçinin önerisi** Eşleştirilemeyen katkının kaybolmasını engellemek ve Unknown Channel davranışını kesinleştirmek.

Bu bizim ortak senaryodaki karşılıklı katkı kontrolümüz açısından kritik.

---

## 18-15 — Meta reklam harcamasının tamamının ürünlere ulaşmaması

🟠 **Mimari risk**

Meta kataloglu kampanyasında:

| Kayıt | Spend |
|---|---:|
| Reklam toplamı | $100 |
| Silver Necklace | $50 |
| Silver Bracelet | $30 |
| Eşleştirilemeyen | $20 |

Mevcut yerel ürün hesaplamasında doğrulanmış ürünlere ait $80 bulunuyor.

Kalan $20 ayrı bir harcama kaydı olarak taşınmıyor.

**Sonuç:** Ürün raporunun Spend toplamı gerçek reklam harcamasından düşük kalabilir.

**Denetçinin önerisi** Eşleştirilemeyen harcamayı ayrı takip etmek ve doğrulanmamış ürünlere dağıtmamak.

Meta API’deki mevcut problemimizden bağımsız bir konu.

---

## 18-16 — Klaviyo MMS ve Push davranışı

⚪ **Doğrulama gerekli**

| Servis | Mevcut maliyet dağıtım yolunda durum |
|---|---|
| Email | Mevcut |
| SMS | Mevcut |
| WhatsApp | Mevcut |
| MMS | Testte SMS olarak ele alınmış |
| Push | Ayrı maliyet davranışı doğrulanmamış |

Ayrıca maliyet dağıtımındaki bazı anahtarlarda Campaign ve Flow ayrımı bulunmuyor.

**Örnek:** Aynı mesaj kimliğinin Campaign ve Flow içerisinde kullanılabilmesi durumunda tıklama ağırlıkları karışabilir. Bunun Klaviyo’da gerçekleşebildiği doğrulanmadı.

**Denetçinin önerisi** Servis eşlemelerini ve mesaj kimliklerinin tekilliğini kesinleştirmek.

---

## 18-17 — Klaviyo aylık Email maliyetinin günlük dağıtım farkı

🔵 **Ürün kararı**

Kullanıcı aylık Email maliyetini $10 olarak girdi.

| Hesaplama | Tutar |
|---|---:|
| Aylık tahmin | $10,00 |
| Günlük maliyet | $0,333333 |
| Yuvarlanmış günlük maliyet | $0,33 |
| 30 günlük toplam | $9,90 |
| Fark | $0,10 |

**Sonuç:** Kullanıcının girdiği aylık tahmin ile 30 günlük rapor toplamı farklı olabilir.

**Denetçinin önerisi** Aylık toplamın birebir korunup korunmayacağına karar vermek.

Bu bir ürün kararı. Henüz herhangi bir dağıtım değişikliği yapılmadı.

---

## 18-18 — Klaviyo mobil maliyetlerin erken yuvarlanması

🟠 **Mimari risk**

| Mesaj | Gerçek maliyet | Yuvarlanmış maliyet |
|---|---:|---:|
| Mesaj 1 | $0,004 | $0,00 |
| Mesaj 2 | $0,004 | $0,00 |
| **Toplam** | **$0,008** | **$0,00** |

Önce toplamı alsaydık yuvarlanmış sonuç $0,01 olacaktı.

Mesaj bazında erken yuvarlama nedeniyle maliyet kaybolabiliyor.

**Sonuç:** Yüksek mesaj hacminde fark büyüyebilir.

**Denetçinin önerisi** Kaynak maliyet hassasiyetini son hesaplamaya kadar korumak.

---

## 18-19 — Döviz kontrolünün parasal olmayan raporu engellemesi

🟠 **Mimari risk**

Google reklam hesabı EUR ile çalışıyor.

Funnel raporunda:

| Click | Add to Cart | Checkout | Purchase |
|---:|---:|---:|---:|
| 100 | 20 | 10 | 5 |

Bu raporda parasal bir alan bulunmuyor.

Ancak mevcut gönderim kontrolü USD beklediği için Funnel raporu da engellenebilir.

**Sonuç:** Dövizle hiçbir ilişkisi olmayan metrikler gönderilemeyebilir.

**Denetçinin önerisi** Parasal raporlarla yalnızca adet ve oran taşıyan raporların döviz bağımlılığını ayırmak.

---

## 18-20 — Kısmi Shopify gönderiminin yönetilememesi

🟠 **Mimari risk**

Shopify’a önce Product, ardından Channel gönderiyoruz.

| Gönderim | Durum |
|---|---|
| Product 10 satır | Kabul edildi |
| Channel 1. satır | Kabul edildi |
| Channel 2. satır | Kabul edildi |
| Channel 3. satır | Reddedildi |
| Channel kalan satırlar | Gönderilmedi |

Mevcut üst düzey hata yönetimi farklı hata nedenlerini aynı doğrulanamayan gönderim durumuna çevirebiliyor.

**Sonuç:** Product ve Channel raporları farklı kapsamda kalabilir.

**Denetçinin önerisi** Her gönderimin hangi aşamada, hangi nedenle durduğunu ayrı takip etmek ve güvenli devam mekanizması oluşturmak.

---

## 18-21 — Shopify’ın kabul ettiği verinin raporda görünmemesi

🟣 **Shopify kısıtı**

AdsTable Shopify’a bir olay gönderdi.

Shopify HTTP `202` ve başarılı yanıt verdi.

Bu yanıt verinin teslim alındığını gösteriyor. Analizler ekranında işlendiğini garanti etmiyor.

**Örnek:** Silver Necklace için 10 adet satış gönderdik. API kabul etti ancak Analizler sorgusunda henüz satır görünmüyor.

**Denetçinin önerisi** Gönderim kabulü ile rapor görünürlüğünü ayrı doğrulamak.

---

## 18-22 — Shopify ara toplam ve dip toplam hesaplamaları

⚪ **Doğrulama gerekli**

| Product | Click | Spend | CPC |
|---|---:|---:|---:|
| Silver Necklace | 1 | $1 | $1 |
| Silver Earring | 3 | $9 | $3 |
| **Toplam** | **4** | **$10** | **$2,50** |

Doğru CPC hesaplaması:

**$10 ÷ 4 = $2,50**

İki CPC değerinin ortalaması alınırsa $2 çıkar.

Denetçi mevcut ShopifyQL yapısında bütün oranların ara toplam ve dip toplam davranışının yeniden doğrulanması gerektiğini söylüyor.

Ayrıca güncel Funnel ve Contribution sorgularının uygulama içerisindeki bağlantıları da doğrulanamadı.

**Denetçinin önerisi** Gerçek Shopify Analizler ekranında oranları, boyut kaldırmayı, tarih aralığını ve toplamları kontrol etmek.

---

## 18-23 — Shopify gönderim performansı

🟡 **Ölçüm gerekli**

Tek bir rapor için aşağıdaki hacmi düşünelim.

| İşlem | Adet |
|---|---:|
| Mağaza | 1.000 |
| Mağaza başına satır | 100 |
| Rapor seviyesi | 2 |
| Shopify HTTP isteği | 200.000 |
| Gönderim için veritabanı kayıt çağrıları | 400.000 |

Her yeni olay için gönderim öncesi kayıt, HTTP isteği ve gönderim sonrası kayıt işlemleri bulunuyor.

**Sonuç:** Günlük refresh hızlı çalışsa bile Shopify gönderimi ayrı bir darboğaz oluşturabilir.

Bu bir kapasite hesabıdır. Gerçek performans ölçülmedi.

**Denetçinin önerisi** Gönderim sürelerini, kuyrukları, veritabanı yükünü ve mağazaların birbirini bekleme durumunu ölçmek.

---

## 18-24 — Aynı alanın farklı yerlerde farklı kurallarla kontrol edilmesi

🟠 **Mimari risk**

70 Türkçe karakterden oluşan bir kampanya adı düşünelim.

| Kontrol | Sonuç |
|---|---:|
| Karakter uzunluğu | 70 |
| UTF-8 boyutu, her harf iki baytsa | 140 bayt |

Eski gönderim kodu bayt üzerinden, yeni kod karakter üzerinden kontrol yapabiliyor.

Aynı kampanya adı bir raporda kabul edilirken diğerinde reddedilebilir.

Ayrıca Conversion ve Funnel alanlarının tanımlandığı yapılar birbirinden farklı.

**Denetçinin önerisi** Alan türlerini, uzunluklarını, hassasiyetlerini ve doğrulama kurallarını ortak bir tanımdan yönetmek.

---

## 18-25 — Yerel testlerin gerçek Shopify sonucunu doğrulamaması

⚪ **Doğrulama gerekli**

Yerel testte dört rapor satırı hazırladık.

| Aşama | Sonuç |
|---|---|
| Dataset okundu | ✅ |
| Rapor satırları hazırlandı | ✅ |
| Simülasyon gönderimi kabul etti | ✅ |
| Gerçek Shopify kabul etti | Doğrulanmadı |
| Shopify Analizler gösterdi | Doğrulanmadı |

**Sonuç:** Yerel testin başarılı olması kullanıcıya doğru rapor sunduğumuzu tek başına göstermiyor.

**Denetçinin önerisi** Aynı satış ve ürün kaydını Dataset’ten gerçek Shopify ekranına kadar aşama aşama takip etmek.

---

## 18-26 — Google ana ürün eşlemesi ve Search ayrımı

🟢 **Mevcut davranışı koru**

Silver Necklace reklamına $5 harcadık.

Müşteri reklama tıkladı ancak Silver Earring satın aldı.

| Product | Spend | Sales |
|---|---:|---:|
| Silver Necklace | $5 | — |
| Silver Earring | — | $20 |

Reklam maliyeti Silver Necklace üzerinde kalıyor. Satış Silver Earring’e yazılıyor.

Ayrıca güncel rapor yolunda Search verileri Dataset’te korunarak rapor kapsamından çıkarılıyor.

**Denetçinin önerisi** Bu davranışları refactoring sırasında korumak.

---

## 18-27 — Contribution From ve To değerlerinin ayrı tutulması

🟢 **Mevcut davranışı koru**

İki karşılıklı çapraz satış gerçekleşti.

| Reklam ürünü | Satılan ürün | Adet |
|---|---|---:|
| Silver Necklace | Silver Earring | 2 |
| Silver Earring | Silver Necklace | 3 |

Contribution raporunda:

| Product | Units Sold (From) | Units Sold (To) |
|---|---:|---:|
| Silver Necklace | 3 | 2 |
| Silver Earring | 2 | 3 |
| **Toplam** | **5** | **5** |

Gerçek satış adedi **5**.

İki sütunu toplamak 10 sonucunu verir ve yanlış olur.

**Denetçinin önerisi** Mevcut yön ayrımını ve mükerrer kayıt kontrollerini korumak.

---

## 18-28 — Belirsiz Shopify yanıtında tekrar gönderim yapılmaması

🟢 **Mevcut davranışı koru**

| Gönderim | Durum |
|---|---|
| 1. satır | Kabul edildi |
| 2. satır | Kabul edildi |
| 3. satır | Yanıt alınamadı |
| 4. satır | Gönderilmedi |

Üçüncü satır Shopify tarafından kabul edilmiş fakat yanıt AdsTable’a ulaşmamış olabilir.

Kod bu durumda otomatik olarak tekrar gönderim yapmıyor.

**Sonuç:** Aynı satışın ikinci kez yazılması riski azaltılıyor.

**Denetçinin önerisi** Mevcut tekrar gönderim korumasını muhafaza etmek.

18-20’deki kısmi gönderim yönetimi geliştirilirken bu davranış bozulmamalı.

---

## 18-29 — Mağaza ve reklam hesabı ayrımı

🟢 **Mevcut davranışı koru**

Bir mağazada iki Google reklam hesabı bulunuyor.

- A hesabının günlük verisi hazırlandı.
- Kullanıcı B hesabına geçti.
- A hesabının gönderim belgesi kullanılarak işlem yapılmak istendi.

Mevcut Conversion yetkilendirme kontrolleri bu işlem için hesap ve bağlantı doğrulaması yapıyor.

**Sonuç:** A hesabının işlem belgesi tek başına B hesabına gönderim yetkisi vermiyor.

**Denetçinin önerisi** Mevcut Conversion hesap ve mağaza izolasyonunu korumak.

Burada üçüncü denetçinin **15-01** maddesiyle çelişki yok. Conversion’daki koruma mevcut. Funnel’daki ikinci veri okumasında aynı korumanın eksik olması ayrı bir problem.
