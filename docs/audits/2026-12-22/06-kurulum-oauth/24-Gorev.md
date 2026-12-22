# 6. Denetçi — Shopify kurulumu, OAuth ve sağlayıcı bağlantıları

## 1. Denetimin temel amacı

> Kullanıcı Shopify App Store'dan AdsTable'ı kurduğu andan itibaren sağlayıcı bağlantılarını tamamlayıp ilk günlük verisinin Shopify Analizler'e ulaşmasına kadar geçen süreçte mevcut kod doğru, güvenli, eksiksiz ve sürdürülebilir çalışabilecek durumda mı?

Denetçi aşağıdaki kapsamı genişletebilecek. Bizim belirtmediğimiz eksik süreçleri de kendisi araştıracak.

## 2. Denetim kapsamı

| No | İnceleme alanı | Denetlenecek konu |
|---:|---|---|
| 1 | Shopify kurulumu | İlk yükleme, uygulama açılışı ve kurulum kayıtları |
| 2 | Mağaza kimliği | Shop ID, workspace, installation ve sahiplik ilişkileri |
| 3 | Shopify oturumu | Oturum doğrulama, süre sonu ve yeniden açılış |
| 4 | Kullanıcı yetkileri | Mağaza sahibi, personel ve yetki farklılıkları |
| 5 | Connect Products | Ürün okuma izni ve ürün doğrulama bağımlılığı |
| 6 | Connect Orders | Sipariş erişimi ve mevcut raporlardaki gerekliliği |
| 7 | Meta OAuth | Başlangıç, yetkilendirme, callback ve bağlantının tamamlanması |
| 8 | Google OAuth | Başlangıç, yetkilendirme, callback ve bağlantının tamamlanması |
| 9 | Klaviyo OAuth | Başlangıç, yetkilendirme, callback ve bağlantının tamamlanması |
| 10 | Hesap keşfi | Sağlayıcılardan erişilebilir hesapların alınması |
| 11 | Reporting Account | Kullanıcının hesap seçmesi ve seçimin saklanması |
| 12 | Hesap doğrulaması | Seçilen hesabın gerçekten erişilebilir olması |
| 13 | Token yönetimi | Saklama, şifreleme, yenileme, geçerlilik ve iptal |
| 14 | Veritabanı yazımı | Bağlantı bilgilerinin doğru ve eksiksiz kaydedilmesi |
| 15 | Veritabanı yetkileri | İlgili roller, fonksiyonlar ve erişim kapsamları |
| 16 | Connected statüsü | Arayüzdeki durum ile gerçek teknik durumun uyumu |
| 17 | Hesap değişikliği | Eski ve yeni hesabın kayıtlarının ayrılması |
| 18 | Disconnect | Bağlantının kesilmesi ve mevcut işlemlere etkisi |
| 19 | Reconnect | Yeniden bağlantı ve eski kayıtların davranışı |
| 20 | Yetki kaybı | Sağlayıcı tarafından erişimin kaldırılması |
| 21 | Uygulama kaldırılması | Bağlantıların durdurulması ve veri yaşam döngüsü |
| 22 | Yeniden kurulum | Önceki kurulumun yeni kuruluma etkisi |
| 23 | Gizlilik | Veri silme, müşteri talepleri ve saklama yükümlülükleri |
| 24 | Estimated Spend | Kullanıcıdan maliyet bilgisinin alınması |
| 25 | Estimated Spend kaydı | Tutar, döviz, hesap ve geçerlilik tarihinin saklanması |
| 26 | Estimated Spend güncellemesi | Maliyet değişikliğinin geçmiş ve gelecek günlere etkisi |
| 27 | Estimated Spend → Dataset | Maliyet bilgisinin Dataset’e doğru aktarılması |
| 28 | Mobil servis maliyetleri | Email maliyeti ile ücretli servislerin birbirinden ayrılması |
| 29 | Refresh bağlantısı | Bağlantısı tamamlanan hesabın günlük işlere dahil edilmesi |
| 30 | İlk veri çekimi | Yeni bağlantının ilk veri çekimine hazırlanması |
| 31 | Hata yönetimi | Yarım kalan bağlantılar ve güvenli devam davranışları |
| 32 | Mağaza izolasyonu | Farklı mağaza ve sağlayıcı hesaplarının birbirine karışmaması |
| 33 | Performans | Gereksiz sorgular, tekrar doğrulamalar ve maliyetler |
| 34 | Kod mimarisi | Tekrarlanan kodlar, eski yollar ve ortaklaştırılabilecek işlemler |
| 35 | Test yeterliliği | Mevcut testlerin gerçek kurulum ve bağlantı davranışını ne kadar kapsadığı |
| 36 | Önceki denetimlere etkisi | Tespit edilen bulguların diğer teknik denetimlere etkisi |

## 3. Sağlayıcı bazında inceleme

| İnceleme | Shopify | Meta | Google | Klaviyo |
|---|:---:|:---:|:---:|:---:|
| Yetkilendirme | ✓ | ✓ | ✓ | ✓ |
| Hesap ve mağaza kimliği | ✓ | ✓ | ✓ | ✓ |
| İzin doğrulama | ✓ | ✓ | ✓ | ✓ |
| Token yaşam döngüsü | ✓ | ✓ | ✓ | ✓ |
| Veritabanı kayıtları | ✓ | ✓ | ✓ | ✓ |
| Bağlantı durumu | ✓ | ✓ | ✓ | ✓ |
| Hesap değişikliği | İlgili kapsam | ✓ | ✓ | ✓ |
| Disconnect / Reconnect | ✓ | ✓ | ✓ | ✓ |
| Ürün doğrulama bağımlılığı | ✓ | ✓ | ✓ | ✓ |
| Hesap dövizi | ✓ | ✓ | ✓ | ✓ |
| Estimated Spend | — | — | — | ✓ |
| Refresh bağımlılıkları | ✓ | ✓ | ✓ | ✓ |
| Dataset bağlantısı | ✓ | ✓ | ✓ | ✓ |
| Veri izolasyonu | ✓ | ✓ | ✓ | ✓ |

## 4. Altıncı denetçiye özel sorular

### A. Kurulum ve bağlantı bütünlüğü

1. Kullanıcı AdsTable’ı ilk kez kurduğunda hangi işlemler hangi sırayla gerçekleşiyor?
2. Kurulumun başarılı görünmesine rağmen veritabanında eksik kayıt kalabilir mi?
3. Kullanıcı sağlayıcı bağlantısını yarıda bırakırsa sistem hangi durumda kalıyor?
4. Kullanıcı aynı sağlayıcıya iki kez bağlanırsa mükerrer kayıt oluşabilir mi?
5. Aynı Shopify mağazasına farklı personeller bağlandığında hesap seçimleri birbirini etkileyebilir mi?
6. Connect Products izni bulunmadan sağlayıcı Connected durumuna geçebilir mi?
7. Connect Orders izninin güncel ürün yapımızda hangi işlemler için gerçekten gerekli olduğu koddan anlaşılabiliyor mu?
8. Connected görünen ancak veri çekemeyen hesap oluşabilir mi?

### B. Hesap ve yetkilendirme yönetimi

9. Her sağlayıcıdan gerçekten ihtiyaç duyduğumuz izinleri mi talep ediyoruz?
10. Gereksiz veya kullanılmayan izinler bulunuyor mu?
11. Reporting Account seçimi bütün veri akışlarında aynı şekilde kullanılıyor mu?
12. Kullanıcı Reporting Account değiştirdiğinde önceki hesabın verileri yeni hesapla karışabilir mi?
13. Hesap değişikliği sırasında devam eden refresh işlemi nasıl davranıyor?
14. Kullanıcı sağlayıcı tarafında erişimini kaldırırsa AdsTable bunu hangi aşamada fark ediyor?
15. Token yenileme başarısız olduğunda bağlantı durumu ve kullanıcı bilgilendirmesi doğru çalışıyor mu?
16. Bir sağlayıcıdaki bağlantı hatası diğer sağlayıcıların çalışmasını engelleyebilir mi?

### C. Veritabanı ve veri bütünlüğü

17. OAuth sırasında alınan ancak veritabanına yazılmayan gerekli bilgiler var mı?
18. Veritabanına yazılan ancak hiçbir işlemde kullanılmayan bilgiler var mı?
19. Aynı bağlantı bilgisi birden fazla tabloda gereksiz yere saklanıyor mu?
20. Bağlantı kaydı ile reklam hesabı kaydı birbirinden kopabilir mi?
21. Bağlantı başarılı olurken veritabanı yazımı başarısız olursa sistem nasıl toparlanıyor?
22. Eski bağlantıya ait kayıtlar yeni bağlantı tarafından yanlışlıkla kullanılabilir mi?
23. Veritabanı yapısı, OAuth işlemlerinin gerektirdiği bütün fonksiyonları ve yetkileri içeriyor mu?
24. Yeni bir veritabanı kurulumunda OAuth süreci mevcut migration’larla eksiksiz hazırlanabiliyor mu?

### D. Klaviyo Estimated Spend ve maliyet yönetimi

25. Kullanıcının girdiği Estimated Spend hangi aşamada, hangi tabloya ve hangi hesap kimliğiyle yazılıyor?
26. Girilen tutarın yalnızca Email plan maliyeti olduğunu kullanıcıya doğru anlatıyor muyuz?
27. Kullanıcının girdiği maliyetin dövizi nasıl belirleniyor?
28. Estimated Spend’in Dataset’e ulaşması için arada hangi işlemler gerçekleşiyor?
29. Veritabanına doğru yazılan bir tutar Dataset’e yanlış veya eksik ulaşabilir mi?
30. Estimated Spend aynı gün içerisinde iki kez değiştirilirse hangi tutar kullanılıyor?
31. Kullanıcı ay ortasında maliyetini değiştirirse önceki günler etkileniyor mu?
32. Reporting Account değiştirildiğinde eski hesabın maliyeti yeni hesaba taşınabilir mi?
33. Disconnect ve Reconnect sonrasında Estimated Spend nasıl davranıyor?
34. Email maliyetiyle SMS, MMS, WhatsApp ve diğer ücretli servis maliyetleri mükerrer hesaplanabilir mi?
35. Estimated Spend girilmeden Klaviyo bağlantısı tamamlanabilir mi?
36. Kullanıcının girdiği maliyeti Shopify raporunda ürünlere dağıtılmış son değerine kadar geriye doğru izleyebiliyor muyuz?

### E. Refresh ve raporlama bağlantısı

37. Bağlantısı tamamlanan sağlayıcı hangi koşullarda günlük refresh’e dahil ediliyor?
38. Bunun için manuel işlem gerektiren bir nokta var mı?
39. Yeni bağlantının ilk veri çekim tarihi nasıl belirleniyor?
40. Refresh çalışırken kullanıcı bağlantıyı keserse ne oluyor?
41. Refresh çalışırken kullanıcı Estimated Spend değiştirirse hangi maliyet kullanılıyor?
42. Bağlantı sırasında belirlenen hesap dövizi ve saat dilimi bütün raporlara doğru ulaşıyor mu?
43. İlk veri çekiminden Shopify gönderimine kadar bağlantı bilgilerinin doğruluğu korunuyor mu?
44. OAuth sürecindeki bir eksiklik Conversion, Funnel ve Contribution raporlarını farklı şekillerde etkileyebilir mi?

### F. Kod kalitesi ve sürdürülebilirlik

45. Üç sağlayıcı için gereksiz yere ayrı geliştirilmiş ortak işlemler var mı?
46. Sağlayıcıya özgü kalması gereken ancak ortaklaştırılmış işlemler var mı?
47. Token, hesap ve bağlantı doğrulamaları gereksiz yere tekrar ediliyor mu?
48. OAuth sırasında hangi limit, kota ve zaman aşımı kontrolleri bulunuyor?
49. Bu kontrollerin hangileri sağlayıcının zorunluluğu, hangileri bizim tercihimiz?
50. Eski geliştirmelerden kalmış ve artık kullanılmayan kod yolları var mı?
51. Mevcut OAuth anayasası ile gerçek kod arasında uyuşmazlık bulunuyor mu?
52. Mevcut OAuth kuralları teknik borcun giderilmesini zorlaştırıyor mu? Hangi kurallar korunmalı, hangileri yeniden değerlendirilmeli?
53. Mevcut testler gerçek kullanıcı bağlantı sürecinin hangi bölümlerini kapsamıyor?
54. Bugün bu yapıyı devralsaydın hangi kodları korur, hangilerini sadeleştirir, hangilerini yeniden tasarlardın?

# 7. Denetçinin zorunlu teslim formatı

Önceki teknik denetçilerdeki format korunacak.

| Alan | Zorunlu içerik |
|---|---|
| Bulgu numarası | Benzersiz kayıt |
| Sağlayıcı | Shopify, Meta, Google, Klaviyo veya ortak |
| İşlem aşaması | Kurulum, bağlantı, maliyet, refresh, Dataset veya raporlama |
| Dosya | Tam dosya yolu |
| Kod konumu | Fonksiyon ve satır numarası |
| Mevcut davranış | Kodun bugün ne yaptığı |
| Teknik neden | Problemin oluştuğu nokta |
| Örnek | Gerçek kullanıcı açısından yaşanabilecek durum |
| Etkilenen alanlar | Veritabanı, sağlayıcı ve rapor etkileri |
| Kod önerisi | Hangi kodun nasıl değiştirilmesi gerektiği |
| Yan etkiler | Değişikliğin etkileyebileceği diğer süreçler |
| Müdahale edilmezse | Oluşabilecek sonuç |
| Kabul kriteri | Nasıl doğrulanacağı |
| Öncelik | Uygulama sırası |
| Bağımlılıklar | Önce tamamlanması gereken işler |
| Önceki denetim ilişkisi | Etkilenen denetçi ve bulgu kimlikleri |

# 10. En önemli son soru

> **Bugün Shopify App Store'dan AdsTable'ı ilk kez kuran bir mağazanın, hiçbir AdsTable teknik personelinin müdahalesine ihtiyaç duymadan, sağlayıcılarını bağlayıp doğru maliyetlerle doğru ürünlerin doğru raporlarına ulaşabilmesi için mevcut kodda eksik olan her şey nedir?**

---
