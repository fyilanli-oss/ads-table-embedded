# 5. Önceki beş denetimin tekrar değerlendirilmesi

Bence bu denetimin en önemli bölümü burası.

Altıncı denetçi bağımsız incelemesini tamamladıktan sonra önceki beş denetimin tamamına erişecek.

Her denetim için ayrı karar verecek.

| Denetçi | Tekrar değerlendireceği kapsam |
|---|---|
| **1. Sınırlar ve kısıtlamalar** | OAuth, hesap keşfi, token yenileme, bağlantı ve ilk veri çekimindeki sınırlar ilk denetimde incelenmiş mi? |
| **2. Ham kayıt → Dataset** | OAuth ile alınan hesap bilgileri, kimlikler, maliyetler ve bağlantı sürümlerinin ham kayıt ve Dataset’e aktarılması eksiksiz incelenmiş mi? |
| **3. Dataset ve veritabanı** | Kurulum, bağlantı, yetkilendirme, maliyet tabloları, ilişkileri, migration ve veritabanı yetkileri incelenmiş mi? |
| **4. Dataset → Shopify Analizler** | OAuth kaynaklı hesap, döviz, saat dilimi, ürün erişimi ve maliyet bilgilerinin raporlara etkisi incelenmiş mi? |
| **5. GitHub iş yönetimi** | OAuth koruması nedeniyle yalnızca envantere alınmış veya inceleme dışında kalmış geliştirmeler ve kararlar neler? |

### Her denetim için verebileceği kararlar

| Karar | Anlamı |
|---|---|
| 🟢 Geçerliliğini koruyor | Önceki denetimin tekrarlanmasına gerek yok. |
| 🟡 Ek inceleme gerekli | Mevcut rapor korunacak, eksik kapsam ayrıca denetlenecek. |
| 🟠 Kısmi tekrar gerekli | Etkilenen bulgular ve kod yolları yeniden incelenecek. |
| 🔴 Tam tekrar gerekli | Önceki denetimin temel varsayımları geçersiz olduğu için yeniden yapılacak. |

**Denetçi yalnızca karar vermekle yetinemeyecek.** Hangi dosyanın, hangi fonksiyonun, hangi bulgunun ve hangi özel sorunun yeniden incelenmesi gerektiğini tek tek belirtecek.

# 6. Önceki denetimlere ilişkin özel sorular

55. Önceki beş denetçinin OAuth kapsamı dışında bırakması hangi teknik boşlukları oluşturmuş?
56. Önceki denetimlerde doğru olduğu varsayılan ancak OAuth incelemesi sonucunda yanlış olduğu görülen kabuller var mı?
57. Daha önce koru kararı verilen kodlardan yeniden değerlendirilmesi gerekenler hangileri?
58. Daha önce hata olarak tanımlanan bir sorunun asıl kaynağı OAuth veya kurulum süreci olabilir mi?
59. İlk beş denetimde hiç kimsenin incelemediği ortak bir kod alanı var mı?
60. Önceki denetimlerin özel sorularından hangileri bu yeni inceleme sonucunda cevaplanabiliyor?
61. Yeni bulgular önceki denetçilerin önerdiği geliştirme sırasını değiştiriyor mu?
62. Önceki denetimlerden hangileri tamamen veya kısmen tekrarlanmalı?
63. Altı denetimin tamamından sonra hâlâ teknik kapsam dışında kalan bir alan bulunuyor mu?
64. Başka bir bağımsız uzmanlık denetimine ihtiyaç var mı? Varsa neden?
