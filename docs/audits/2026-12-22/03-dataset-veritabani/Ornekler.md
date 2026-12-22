# Veritabanı için 13 örnek

> V1 görüşmelerinden açıklamalı örnekler. Sayılar ve olası sonuçlar temsilidir. Bu belge teknik kabul veya uygulama onayı vermez. Ayrıntılar için [denetim dizinine](../README.md) bakın.

## 1. Yanlış veya eksik rapor oluşturabilecek maddeler

#### 15-01 — Reklam hesaplarının karışması 🔴

Bir Shopify mağazasına iki Google reklam hesabı bağlı.

- Sabah A hesabından verileri aldık.
- Kullanıcı raporlama hesabını B olarak değiştirdi.
- Shopify’a gönderim başladı.

Kod, A hesabının işlem belgesini doğrularken B hesabının verilerini okuyabilir.

**Sonuç:** Yanlış reklam hesabının Funnel raporunu oluşturabiliriz.

#### 15-02 — Funnel gönderim yetkisi 🔴

Google verilerini aldık, Dataset’e yazdık. Shopify gönderimine geldik.

Gönderimi yapacak veritabanı kullanıcısının gerekli iki işlemi birlikte yapacak yetkisi bulunmuyor.

**Sonuç:** Veriler hazır olmasına rağmen mevcut standart yetkilerle Funnel gönderimi hazırlanamaz.

Bu yüzden denetçi önce 15-01’i çözmemizi istiyor.

#### 15-03 — Klaviyo Email maliyetinin değişmesi 🔴

Kullanıcı aynı gün içerisinde Email maliyetini güncelliyor.

| Saat | Günlük maliyet |
|---|---:|
| 09.00 | $3 |
| 18.00 | $5 |

Veritabanında iki kayıt da mevcut. Kod hangisinin son geçerli kayıt olduğunu kesin olarak ayıramıyor.

**Sonuç:** Farklı ürün hesaplamalarında eski veya yeni maliyet kullanılabilir. Spend, CPC, Sales After Spend ve ROAS etkilenebilir.

#### 15-04 — Klaviyo geçmiş tıklamalarına erişim 🔴

- Pazartesi Campaign gönderildi.
- Çarşamba Silver Necklace tıklandı.
- Cuma satın alındı.

Geçmiş kayıtları okuyacak veritabanı rolü, ilgili yetkilendirme işleminden sonra oluşturulmuşsa gerekli yetkiyi alamıyor.

**Sonuç:** Geçmiş mesajla bağlantı kurmak için geliştirdiğimiz yapı bazı kurulumlarda çalışmayabilir.

#### 15-05 — Düzeltilen eski kayıtların geri gelmesi 🔴

Klaviyo’dan aynı günün verisini iki defa aldık.

| Kayıt | Silver Necklace tıklaması |
|---|---:|
| İlk veri | 10 |
| Düzeltilmiş veri | 8 |

Yeni kayıtta kaldırılan iki tıklamadan biri aranırken kod eski kayda kadar gidip onu yeniden bulabilir.

**Sonuç:** Geçerliliğini kaybetmiş bir tıklama yeniden satış atfında kullanılabilir.

#### 15-10 — Geçmiş gün düzeltmelerinin Shopify’a ulaşmaması 🟠

| İşlem | Dataset Sales |
|---|---:|
| İlk kayıt | $100 |
| Birinci düzeltme | $80 |
| İkinci düzeltme | $90 |

Dataset üçüncü sürümü oluşturabiliyor. Ancak mevcut Shopify okuma mekanizması yalnız ilk iki sürümü kabul ediyor. İlk gönderim mekanizması ise yalnız birinci sürümü kabul ediyor.

**Sonuç:** Dataset güncel olsa bile sonraki düzeltmeler aynı gönderim yolundan Shopify’a ulaşamıyor.

Bu doğrudan **EO-07-A geçmiş gün kayıtlarının güncellenmesi** konusuyla ilişkili.

#### 15-11 — Veritabanının hatalı durumları kabul edebilmesi 🔴

Google’dan bir metrik geldiğini düşünelim.

| Kontrol | Değer |
|---|---|
| Google bu metriği destekliyor mu? | Bilinmiyor |
| Veri geldi mi? | Evet |
| Gelen değer | Boş |

Veritabanı böyle bir kaydı kabul edebiliyor.

**Sonuç:** Birbiriyle uyuşmayan bilgiler Dataset’e yazılabilir. Mevcut uygulamanın böyle bir kayıt ürettiği henüz gösterilmedi.

#### 15-13 — Klaviyo 20.000 kayıt sınırı 🔴

Bir Klaviyo Campaign’i yoğun ilgi gördü.

| Tıklama kayıt sayısı | Mevcut SQL davranışı |
|---|---|
| 19.999 | Kayıtlar okunuyor |
| 20.000 | Kayıtlar okunuyor |
| 20.001 | İlgili veri kümesi boş dönüyor |

Bu davranış dört farklı Klaviyo veri kümesinde bulunuyor.

**Sonuç:** Veri mevcut olmasına rağmen ilgili sorgu boş dönebiliyor. Shopify raporunda bunun nasıl görüntüleneceği henüz doğrulanmadı.

Birinci denetçinin yedi ayrı kaydı burada birleşiyor.

## 2. Performans ve ölçeklenebilirlik problemleri

#### 15-06 — Bir mağazanın diğer mağazayı bekletmesi 🟡

- A mağazasının 50.000 kayıtlık işlemi devam ediyor.
- B mağazasının yalnızca 20 kaydı var.
- İki mağaza aynı veritabanı kontrol satırına erişmek istiyor.

B mağazası, A mağazasının işlemini tamamlamasını bekleyebilir.

**Sonuç:** Bağımsız refresh hatları kursak bile ortak veritabanında yeniden sıraya girebiliriz.

Bence ölçeklenebilirlik açısından en kritik bulgulardan biri bu.

#### 15-07 — Klaviyo geçmiş kayıtlarının sayfa sayfa aranması 🟠

Çarşamba gerçekleşen tıklamanın hangi gün gönderilen mesaja ait olduğunu arıyoruz.

Mesaj geçmiş kayıtların sekizinci sayfasında bulunuyor.

Kod her sayfa için ayrı bir veritabanı çağrısı yapıyor, kontrolleri gerçekleştiriyor ve şifreli kayıtları çözüyor.

**Sonuç:** Geçmiş kayıt derinleştikçe işlem süresi ve veri transferi artıyor.

#### 15-08 — Aynı bilginin tekrar tekrar sorgulanması 🟡

Klaviyo bir Campaign gönderdi. Aynı mesaj 1.000 defa tıklandı.

Mesaj bilgisi aynı olmasına rağmen SQL, her tıklama için mesajı yeniden arayabilecek şekilde hazırlanmış.

Benzer tekrarlar ham kayıt doğrulamasında da bulunuyor.

**Sonuç:** Gereksiz veritabanı yükü oluşabilir. Gerçekte kaç fiziksel sorgu ve tarama yapıldığı ölçülmeli.

## 3. Bakım ve kod sürdürülebilirliği

#### 15-09 — Silinmesi gereken kayıtların atlanması 🟠

Saklama süresi dolan kayıtları temizliyoruz.

| Kayıt | Durum |
|---|---|
| 101 | Silindi |
| 102 | Başka işlem kullandığı için atlandı |
| 103 | Silindi |
| 104 | Silindi |

Bir sonraki temizlik 105 numaralı kayıttan başlarsa 102 yeniden incelenmeyebilir.

**Sonuç:** Silinmesi gereken kayıt veritabanında kalabilir. Depolama ve gizlilik açısından önemli.

#### 15-12 — Aynı kodun farklı kopyalarının bulunması 🟠

Conversion için Dataset’ten veri okuyan SQL kodumuz var. Funnel için bunun bir kopyasını oluşturmuşuz.

Sonrasında Conversion tarafında ortak bir ürün eşleme hatasını düzelttiğimizi düşünelim.

Funnel kopyası bu düzeltmeyi otomatik olarak almıyor.

**Sonuç:** Aynı ürün Conversion’da doğru, Funnel’da yanlış değerlendirilebilir.

Bence bu madde özellikle önemli. Son haftalarda sürekli yaşadığımız **bir raporu düzeltirken diğer raporda aynı eksikliğin yeniden ortaya çıkması** problemini açıklayabilecek teknik nedenlerden biri.
