# 17 müdahale önerisi

> V1 görüşmelerinden açıklamalı örnekler. Sayılar ve olası sonuçlar temsilidir. Bu belge teknik kabul veya uygulama onayı vermez. Ayrıntılar için [denetim dizinine](../README.md) bakın.

### Denetçinin müdahale önerdiği 17 madde

| No | Kayıt | Konu | Tespit edilen sorun | Denetçinin önerisi |
|---:|---|---|---|---|
| 1 | D01-03 | Google hesap keşfi | Devam sayfası varsa hesap listesi eksik kalabilir. | Eksik listeyle hesap seçimine izin verme. |
| 2 | O01-05 | Google hesap keşfi | Başarısız hesap okumalarına rağmen liste tamamlanmış kabul edilebilir. | Hata yönetimini açıkça belirle, eksik sonucu tam kabul etme. |
| 3 | R05-09 | Google ham kayıt | Okuma sınırı 2.000, saklama sınırı 1.000. Belge ve kod farklı. | Okuma, saklama ve paketleme kurallarını yeniden düzenle. |
| 4 | R07-05 | Klaviyo çalışma süresi | Plan 120 saniyeye izin verirken günlük akış 90 saniye uyguluyor. | Planlanan ve fiilen uygulanan süreleri açıkça ayır. |
| 5 | D03-04 | Meta katalog taraması | Katalog taraması yarıda kaldığında ana veri tamamlanmış görünebilir. | Katalog ve ana raporun tamamlanma durumlarını ayrı tut. |
| 6 | D04-10 | Klaviyo tıklama okuyucusu | Yanıtın büyüklüğü, tamamı belleğe alındıktan sonra kontrol ediliyor. | Veri okunurken boyutunu kontrol et. |
| 7 | D05-09 | Google ürün kimlikleri | Aynı kaynak, farklı ürün rolleri için tekrar tekrar işleniyor. | Kaynağı bir kez işle, sonuçları doğrulama kurallarını koruyarak paylaş. |
| 8 | K07-11 | Shopify gönderimi | HTTP 404 kesin ret kabul ediliyor. | Kesin ret doğrulanamıyorsa sonucu belirsiz olarak kaydet. |
| 9 | K07-12 | Shopify gönderimi | HTTP 413 kesin ret kabul ediliyor. | Kesin ret doğrulanamıyorsa sonucu belirsiz olarak kaydet. |
| 10 | K07-13 | Shopify gönderimi | HTTP 422 kesin ret kabul ediliyor. | Kesin ret doğrulanamıyorsa sonucu belirsiz olarak kaydet. |
| 11 | Q09-02 | Klaviyo tıklamalar | 20.000 dış kayıt aşıldığında boş sonuç dönebiliyor. | Kapasite aşımını gerçek boş veriden ayır. |
| 12 | Q09-03 | Klaviyo tıklamalar | Paketlerin içindeki toplam satır sayısı 20.000'i aştığında boş sonuç dönebiliyor. | İç satır kapasitesi aşımını ayrıca bildir. |
| 13 | Q09-05 | Klaviyo Product Funnel | 20.000 dış kayıt aşıldığında boş sonuç dönebiliyor. | Kapasite aşımını gerçek boş veriden ayır. |
| 14 | Q09-06 | Klaviyo Product Funnel | Paketlerin içindeki toplam satır sayısı 20.000'i aştığında boş sonuç dönebiliyor. | İç satır kapasitesi aşımını ayrıca bildir. |
| 15 | Q09-08 | Klaviyo Funnel tıklamaları | 20.000 dış kayıt aşıldığında boş sonuç dönebiliyor. | Kapasite aşımını gerçek boş veriden ayır. |
| 16 | Q09-09 | Klaviyo Funnel tıklamaları | Paketlerin içindeki toplam satır sayısı 20.000'i aştığında boş sonuç dönebiliyor. | İç satır kapasitesi aşımını ayrıca bildir. |
| 17 | Q09-11 | Klaviyo e-posta açılışına atfedilen satışlar | 20.000 kayıt aşıldığında boş sonuç dönebiliyor. | Kapasite aşımını gerçek satış yokluğundan ayır. |
