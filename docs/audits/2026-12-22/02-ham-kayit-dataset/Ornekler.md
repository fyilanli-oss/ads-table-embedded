# Ham kayıttan Dataset’e 16 örnek

> V1 görüşmelerinden açıklamalı örnekler. Sayılar ve olası sonuçlar temsilidir. Bu belge teknik kabul veya uygulama onayı vermez. Ayrıntılar için [denetim dizinine](../README.md) bakın.

## 1. Klaviyo — 7 madde

### K01 · Atıf eksikliği Dataset’e taşınmıyor 🔴

| Gün | Hareket |
|---|---|
| Pazartesi | Silver Necklace kampanya e-postası gönderildi. |
| Salı | Müşteri e-postayı açtı. |
| Perşembe | Silver Necklace satın aldı. |

Klaviyo satışın bir kampanyaya ait olduğunu bildiriyor. Ancak bizim kodumuz ilgili mesajın kampanyaya ait olduğunu doğrulayamıyor.

- Ham kayıt okuyucusu atıf bilgisinin eksik olduğunu biliyor.
- Dataset’e aktarılırken bu eksiklik bilgisi kayboluyor.

**Sorun:** Satışın neden ilgili gönderim gününe bağlanamadığını sonradan anlayamıyoruz.

### K02 · İlk yazım ve geçmiş gün düzeltmesi farklı çalışıyor 🟠

14 Aralık günü Klaviyo’dan aşağıdaki veriler geldi.

| Veri | Satır |
|---|---:|
| Satılan ürün kayıtları | 190 |
| Mesaj performans kayıtları | 11 |
| **Toplam** | **201** |

Bu verilerin tek ham pakete sığdığını düşünelim.

| İşlem | Mevcut davranış |
|---|---|
| 14 Aralık ilk Dataset yazımı | ❌ 200 sınırında duruyor |
| Mevcut bir günün aynı büyüklükteki düzeltmesi | ✅ Paketlere bölünebiliyor |

**Sorun:** Aynı büyüklükteki veriyi ilk kez yazarken ve düzeltirken farklı yöntemler kullanıyoruz.

### K03 · Çok paketli satışta ürün doğrulaması 🟠

Klaviyo satış verisi iki ham pakete bölündü.

| Paket | Ürün | Satış |
|---|---|---:|
| 1 | Silver Necklace | $100 |
| 2 | Silver Earring | $50 |
| **Toplam** | | **$150** |

İki paket de eksiksiz geldi. Birlikte değerlendirildiğinde bütün satış verisi elimizde.

Ancak kod, paketlerin ayrı ayrı `partial` işaretini taşıması nedeniyle bazı ürün doğrulama, Purchase sayımı ve açılış atfı işlemlerini atlayabiliyor.

**Sorun:** Verinin tamamı gelmiş olmasına rağmen bazı işlemler eksik veri varmış gibi davranabiliyor.

Bu davranışın günlük uygulama yolunda hangi koşullarda devreye girdiği ayrıca doğrulanmalı.

### K04 · Günün son saniyesindeki satış 🔴

| Satış zamanı | Mevcut zaman kontrolü |
|---|---|
| 23:59:58.000 | ✅ Kapsamda |
| 23:59:59.000 | ✅ Kapsamda |
| 23:59:59.500 | ❌ Kapsam dışında |
| 00:00:00.000 | ✅ Ertesi gün |

Müşteri Silver Necklace’ı gece 23:59:59.500'de satın aldı.

Mevcut zaman aralığı nedeniyle satış iki güne de girmeyebilir.

**Sorun:** Günün son saniyesinin kesirli bölümü açıkta kalıyor. Klaviyo’nun bu hassasiyette olay gönderdiği henüz doğrulanmadı.

### K05 · Campaign ve Flow mesaj varyasyonları 🟠

Kullanıcı aynı e-postanın iki farklı versiyonunu gönderiyor.

| Varyasyon | Gönderim | Click | Sales |
|---|---:|---:|---:|
| A | 500 | 40 | $100 |
| B | 500 | 60 | $300 |

Silver Necklace satışı B varyasyonundan geldi.

Kod satışın B varyasyonuna ait olduğunu çözebiliyor. Ancak ürün satış kaydına yalnızca ana mesajın kimliğini taşıyor.

**Sorun:** Ürün satışının hangi varyasyondan geldiğini Dataset'in satış satırından kesin olarak ayıramıyoruz.

Mevcut mesaj seviyesindeki toplamların yanlış olduğu henüz gösterilmiş değil.

### K06 · Mobil servislerin döviz problemi 🟠

| Alan | Değer |
|---|---|
| Klaviyo hesap dövizi | TRY |
| Silver Necklace Sales | 4.000 TRY |
| SMS harcaması | 10 USD |

Mevcut kod mobil harcamayı USD olarak değerlendiriyor. Hesap dövizi TRY olduğu için bu maliyeti doğrudan kullanmıyor.

| Sales | Spend | CPC | ROAS |
|---:|---:|---:|---:|
| 4.000 TRY | — | — | — |

**Sorun:** Mobil harcama ham kayıtta bulunmasına rağmen maliyet hesaplamalarına katılamıyor.

Bu daha önce konuştuğumuz raporlama dövizi konusu. Ayrıca sağlayıcının mobil harcama dövizi resmî olarak kesinleştirilmeli.

### K07 · Mesaj toplamı ile varyasyonlarının birlikte gelmesi 🔵

Klaviyo aşağıdaki üç kaydı birlikte gönderirse düşünelim.

| Kayıt | Gönderim |
|---|---:|
| Campaign toplamı | 1.000 |
| A varyasyonu | 400 |
| B varyasyonu | 600 |

Gerçek gönderim 1.000.

Üç satır doğrudan toplanırsa 2.000 olur.

Kodun bir bölümü bu şekilde karışık gelen kayıtları reddediyor. Dataset hazırlayan diğer bölüm ise farklı kayıtlar olarak saklayabiliyor.

**Sorun:** Aynı veriyi değerlendiren iki ayrı kod yolu farklı kurallar uyguluyor.

Klaviyo'nun bu üç satırı birlikte gönderdiği ve raporun gerçekten 2.000 gösterdiği doğrulanmadı.

---

## 2. Google — 5 madde

### G01 · Merchant bağlantısı olmayan PMax 🟠

| Campaign | Channel | Click | Spend |
|---|---|---:|---:|
| PMax Jewelry | Necklaces | 100 | $50 |
| PMax Jewelry | Earrings | 200 | $80 |

Bu PMax kampanyasına Merchant bağlanmadığını düşünelim.

Mevcut sorgumuz Merchant kimliği bulunmasını şart koşuyor. Dolayısıyla bu iki Asset Group'un performans kayıtları ilgili sorgudan gelmiyor.

**Sorun:** Product bilgisi olmamasını kabul etsek bile Channel performansına da bu yoldan ulaşamıyoruz.

**Benim değerlendirmem:** Katalogsuz kampanyaları raporlardan çıkarma kararımız nedeniyle bu maddeyi doğrudan geliştirme eksikliği olarak kabul etmemeliyiz.

### G02 · Eksik dönüşüm değerinin tam toplam gibi görünmesi 🔴

Aynı kampanyanın iki farklı Purchase dönüşüm aksiyonu olduğunu düşünelim.

| Dönüşüm aksiyonu | Purchase | Sales |
|---|---:|---:|
| Purchase A | 2 | $100 |
| Purchase B | 1 | Veri gelmedi |
| **Toplam** | **3** | **?** |

Mevcut toplama kodu eksik tutarı atlayarak kalan $100 değerini mevcut ve tamamlanmış bir değer gibi işaretleyebiliyor.

Oysa üçüncü satışın tutarını bilmiyoruz.

**Sorun:** Kısmi toplamın tam toplam gibi değerlendirilmesi.

Bu risk Channel dönüşüm girdilerinde bulunuyor. Nihai Shopify raporuna etkisi henüz ölçülmedi.

### G03 · Funnel verisinin sessizce kaybolması 🔴

Aynı Silver Necklace ürününün aynı kampanya ve Asset Group altında iki farklı ürün etiketiyle performans kaydı geldiğini düşünelim.

| Product | Etiket | Click |
|---|---|---:|
| Silver Necklace | Summer | 60 |
| Silver Necklace | Bestseller | 40 |

Funnel sorgusu ise aşağıdaki sonucu verdi.

| Product | Add to Cart |
|---|---:|
| Silver Necklace | 10 |

Kod bu 10 sepete eklemeyi hangi performans satırına bağlayacağını belirleyemiyor.

| Product | Click | Add to Cart |
|---|---:|---:|
| Silver Necklace | 60 | — |
| Silver Necklace | 40 | — |
| **Toplam** | **100** | **Eksik** |

**Sorun:** Elimizde 10 sepete ekleme bilgisi bulunmasına rağmen eşleştirme yapılamadığı için hesaplamadan çıkarılıyor. Gerekçesi de kaydedilmiyor.

İki satıra da 10 yazamayız. Ancak ana ürün seviyesinde bu 10 adedi koruyabilmenin yolunu değerlendirmeliyiz.

### G04 · Ürün adı değiştiğinde satışların tekilleştirilmesi 🟡

Mağaza sahibi gün içerisinde ürününün adını değiştiriyor.

| Product ID | Product | Units Sold | Sales |
|---|---|---:|---:|
| 1001 | Silver Necklace | 1 | $100 |
| 1001 | Premium Silver Necklace | 1 | $100 |

Google bu iki satışı ayrı kayıtlar halinde gönderirse ve diğer bütün kırılımlar aynıysa mevcut tekilleştirme yöntemi iki kaydı aynı kabul edebilir.

| | Units Sold | Sales |
|---|---:|---:|
| Gerçek toplam | 2 | $200 |
| Oluşabilecek sonuç | 1 | $100 |

**Sorun:** Satış kaydının tekilliğini belirleyen alanlar yetersiz kalabilir.

Google'ın böyle bir kayıt ürettiği henüz doğrulanmadı. Bu nedenle denetçi ölçüm öneriyor.

### G05 · Ürün doğrulamasında gereksiz işlemler 🟡

500 farklı ürün eşlemesi bulunan bir mağaza düşünelim.

| İşlem | Sorgu sayısı |
|---|---:|
| Ürün bağlantılarını toplu okuma | 2 |
| Eşlemelerin kanıtlarını ayrı ayrı okuma | 500 |
| **Olası toplam** | **502** |

Bunlar 500 ayrı Shopify API çağrısı anlamına gelmiyor. Veritabanındaki eşleme kanıtlarının okunmasıyla ilgili.

Ayrıca PMax ürün listesi farklı ölçümler için tekrar taranıyor.

**Sorun:** Veri hacmi büyüdükçe işlem süresi gereksiz yere uzayabilir.

Birinci denetçinin Google ürün kimlikleriyle ilgili bulgusuyla bağlantılı.

---

## 3. Meta — 2 madde

### M01 · Satılan ürün doğrulaması günlük akışa bağlı değil 🟠

Meta aşağıdaki sonucu verdi.

| Reklam ürünü | Purchase | Sales |
|---|---:|---:|
| Silver Necklace | 1 | $100 |

Fakat gerçekten Silver Necklace mı, Silver Earring mi satıldı bilmiyoruz.

Mevcut kod, satılan ürünü doğrulayan ayrı bir kanıt istiyor. Günlük veri aktarım yolunda bu kanıt sağlanmıyor.

**Sonuç:** Çözümlenemeyen pozitif satış nedeniyle aynı günün diğer kayıtlarının Dataset aktarımı da bekleyebiliyor.

Bu, daha önceden bildiğimiz Meta ürün istatistikleri problemiyle bağlantılı. Yanlış ürüne satış yazılmasını engelleyen kontrolü kaldırmamalıyız.

### M02 · Meta katalog taramasının yarıda kalması 🔴

10 reklam bulunan bir kampanya düşünelim.

| Reklamlar | Katalog kontrolü |
|---|---|
| 1–8 | Tamamlandı |
| 9–10 | İstek bütçesi kalmadığı için kontrol edilemedi |

Ana reklam performansı eksiksiz alınmış olabilir.

Ancak son iki reklamın katalog yapılandırması sorgulanmamış olmasına rağmen bu taramanın neden tamamlanmadığı kalıcı olarak kaydedilmiyor.

**Sorun:** Sorgulanıp katalog bilgisi bulunamayan reklam ile hiç sorgulanmamış reklam birbirinden ayırt edilemiyor.

Bu madde birinci denetçinin D03-04 maddesiyle birebir aynı.

---

## 4. Shopify — 1 madde

### S01 · Doğrulanan ürün adının korunması 🔵

Shopify'dan aşağıdaki bilgi doğrulandı.

| Alan | Değer |
|---|---|
| Variant ID | 100101 |
| Product ID | 1001 |
| Product | Silver Necklace |

| Sağlayıcı | Doğrulanan ürün adının korunması |
|---|---|
| Google | Koşullu |
| Klaviyo | Koşullu |
| Meta Funnel | Ürün adı ilgili doğrulama kaydında yok |

Ayrıca ürün adı 128 UTF-8 baytı geçtiğinde elenebiliyor.

**Sorun:** Aynı Shopify ürününü doğrulamamıza rağmen sağlayıcılar arasında aynı ürün bilgisini standart şekilde saklamıyoruz.

Bu durumun raporda ürün adının mutlaka kaybolmasına neden olduğu doğrulanmadı.

---

## 5. Ortak altyapı — 1 madde

### C01 · Tekrarlanan güvenlik ve bütünlük kontrolleri 🟢

Google’dan 500 kayıt aldığımızı düşünelim.

| Aşama | Kontrol |
|---|---|
| Ham kayıt yazımı | 500 kayıt doğru yazıldı mı? |
| Ham kayıt geri okuması | 500 kayıt eksiksiz okunabiliyor mu? |
| Dataset aktarımı | Doğru mağaza, hesap ve güne mi aktarılıyor? |
| Dataset kapanışı | Beklenen veri gerçekten işlendi mi? |

İlk bakışta aynı veriyi birkaç kez kontrol ettiğimiz için gereksiz işlem gibi görünebilir.

Ancak bunların her biri farklı bir hata ihtimalini engelliyor.

**Denetçinin kararı:** Bu kontroller korunmalı. Aynı işlem içerisindeki gereksiz tekrarlar ayrıca ölçülebilir.
