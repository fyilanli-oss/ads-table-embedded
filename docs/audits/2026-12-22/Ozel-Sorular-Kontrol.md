# Dört denetimin özel soru kontrolü

Bu belge koordinatörün yanıt kapsamı değerlendirmesidir. Yeni iş listesi oluşturmaz. “Yanıt” belgede doğrudan karşılık bulunduğunu, “Kısmi” kapsamın bir bölümünün, ölçümün ya da doğrulamanın eksik kaldığını gösterir. İkisi de geliştirme kabulü anlamına gelmez. 12:19 gibi kaynaklar bağımsız rapordaki satıra, 12-K01 gibi kimlikler bulguya gider.

## 1. Sınırlar ve kısıtlamalar

[06 kayıtları](01-sinirlar/06-Sinirlar-Tek-Tek.json) içinde 790 kaydın her birinde üç yanıt alanı da dolu. Kaldırınca ne bozulur (remove), koruyunca ne zaman sorun çıkar (keep), altında kod hatası var mı (underlying). Üçüncü soruda 80 kayıt için inceleme yetersiz. 327 gerekçe değerlendirmesi bununla aynı sınıflandırma değil. 199 ölçüm önerisi uygulama sonucu sayılmaz.

## 2. Ham kayıt → Dataset

7 yanıt, 10 kısmi. [Rapor](02-ham-kayit-dataset/12-Bagimsiz.md) · [Plan](02-ham-kayit-dataset/14-Is-Plani.md)

| Soru | Kapsam | Dayanak ve sınır |
| --- | --- | --- |
| 1. Sağlayıcıdan aldığımız ancak ham kayda yazmadığımız herhangi bir veri var mı? | Kısmi | 12:19–21 · Ham seçim örnekleri var, sağlayıcı yanıtının bütün alanları listelenmemiş. |
| 2. Ham kayda yazdığımız ancak Dataset’e aktarmadığımız gerekli bir veri var mı? | Yanıt | 12:21 · Açılış ve tekil tıklamalar ham seçkide var, temel ölçülerde yok. Gerekli olup olmadıkları rapora bağlı. |
| 3. Dataset’e sağlayıcının verdiğinden farklı bir değer yazdığımız durum var mı? | Yanıt | 12-G02, K04, K06 · Eksik ölçü, zaman ve döviz örnekleri var. |
| 4. Kodun başarılı sonuç döndürmesine rağmen veri kaybettiği bir durum var mı? | Yanıt | 12-K01, G03, M02 · Başarılı görünen kayıp noktaları belirtilmiş. |
| 5. Bir kez alınabilecek veriyi birden fazla kez alıyor muyuz? | Kısmi | 12:19–21 · Hesap tekrarının amacı belli, bütün mükerrer istekler sayılmamış. |
| 6. Bir kez doğrulanabilecek ürün kimliğini gereksiz yere tekrar doğruluyor muyuz? | Kısmi | 12-G05, S01 · Tekil okuma ile tekrar işleme ayrılıyor. Tüm yolların sorgu sayısı ölçülmedi. |
| 7. Bir kez hazırlanabilecek veriyi farklı aşamalarda tekrar tekrar işliyor muyuz? | Yanıt | 12-G05, 12:21 · Asset Group ve mesaj taramaları tekrarlanıyor. |
| 8. Bir işlemin yavaş veya karmaşık olmasının altında yanlış bir veri modeli bulunuyor mu? | Kısmi | 12-K02, K03 · Paket kapsamı sorunu açık, gerçek süre etkisi ölçülmemiş. |
| 9. Sağlayıcıların ortak kullanması gereken ancak ayrı ayrı geliştirdiğimiz kodlar var mı? | Yanıt | 12-S01 ve 14 · Ad kanıtının ortaklaştırılması öneriliyor. |
| 10. Sağlayıcıya özgü kalması gereken ancak ortaklaştırarak sorun yarattığımız kodlar var mı? | Kısmi | 12-K07 · İki birleştirme yolu ayrışıyor. Bütün ortaklaştırmalar için ayrım yok. |
| 11. Conversion, Funnel ve Contribution için aynı kaynak veriyi farklı kurallarla hazırlıyor muyuz? | Kısmi | 12:15–23 · Kaynak ayrımları var. Üç raporun tüm alanlarını karşılaştıran tablo yok. |
| 12. Bir raporda yapılan geliştirme diğer raporların kaynak verisini bozabilir mi? | Kısmi | 12-K01, G02, C01 · Paylaşılan kaynak riskleri var, tam etki haritası yok. |
| 13. Eski geliştirmelerden kalan, artık kullanılmayan veya aynı işi yapan alternatif kod yolları var mı? | Kısmi | 12-K07 · Alternatif yol örneği var. Kullanılmayan yolların tam envanteri yok. |
| 14. Veri eksik geldiğinde kod bunu fark ediyor mu, yoksa işlem başarılı görünebiliyor mu? | Yanıt | 12-G02, K01, M02 · Eksik veri bazı yollarda tam görünebilir. |
| 15. Yarım kalan işlem yeniden çalıştırıldığında mükerrer kayıt veya veri kaybı oluşabilir mi? | Kısmi | 12-C01 · Tekrar kontrolü tarif edilmiş. Kesinti ve eski sürümün kaldırılması denenmedi. |
| 16. Mağazanın veri hacmi büyüdüğünde ilk darboğaz hangi kodda oluşacak? | Kısmi | 12-G05, 12:21 · Adaylar belirtilmiş, ilk darboğaz yük ölçümü gerektiriyor. |
| 17. Mevcut kodu sadeleştirerek hem hata ihtimalini hem işlem maliyetini azaltabileceğimiz noktalar nereler? | Yanıt | 12-G05, S01 ve 14 · Eşleme, indeks ve tekrar taraması önerileri var. |

Son soru — 12-C01 ve 14 numaralı planda koruma ve sadeleştirme yönü var. Baştan yazılacak her parçanın envanteri yok.

## 3. Dataset ve veritabanı

15 yanıt, 17 kısmi. [Rapor](03-dataset-veritabani/15-Bagimsiz.md) · [Plan](03-dataset-veritabani/17-Is-Plani.md)

| Soru | Kapsam | Dayanak ve sınır |
| --- | --- | --- |
| 1. Bugün bu veritabanını sıfırdan tasarlasaydın mevcut tabloların hangilerini oluşturmazdın? | Kısmi | 15:62 · Korunacak tablolar var, sıfırdan tasarımda dışlanacakların tam listesi yok. |
| 2. Birleştirilmesi veya ayrılması gereken tablolar var mı? | Yanıt | 15:62 · Makbuz başlığı ve paket üyeliği için ölçüme bağlı ayrım önerilmiş. |
| 3. PD ve CPD ayrımı gerçekten doğru bir mimari mi? | Yanıt | 15:62 · Performans ve satış kapsamı farklı, ayrım korunuyor. |
| 4. Aynı bilgiyi birden fazla yerde saklayarak ileride tutarsızlık yaratıyor muyuz? | Yanıt | 15:62, 15-12 · Makbuz tekrarı ve okuyucu ayrışması açıklanmış. |
| 5. Sağlayıcılar için ortak veritabanı kullanma kararımız teknik olarak sağlıklı mı? | Yanıt | 15:62, 15-06 · Ortak yapı korunuyor, ortak kilit ayrı değerlendiriliyor. |
| 6. Veritabanı geçersiz bir kaydı uygulama kodundan bağımsız olarak engelleyebiliyor mu? | Yanıt | 15-11 · Geçersiz birleşim örneği var. |
| 7. Aynı mağaza, ürün, kampanya ve güne ait bir veri yanlışlıkla iki defa yazılabilir mi? | Kısmi | 15:26 · Bileşik anahtarlar gösterilmiş, tüm iş anlamı tekrarları sınanmadı. |
| 8. Bir ürünün farklı kampanyalardaki hareketleri birbirine karışabilir mi? | Kısmi | 15:20–26 · Eşleme anahtarları var, tüm kampanyalar için ayrım doğrulanmadı. |
| 9. Bir sağlayıcının verisi diğer sağlayıcının kaydını değiştirebilir veya engelleyebilir mi? | Kısmi | 15-06 · Bekleme riski var, hesaplar arası yazma fiilen denenmedi. |
| 10. Geçmiş gün düzeltmesinde eski veriyle yeni veri aynı anda rapora girebilir mi? | Yanıt | 15-05 · Eski sürümün tekrar seçilebildiği koşul tanımlı. |
| 11. Gerçek sıfır, eksik veri ve bilinmeyen veri veritabanında gerçekten birbirinden ayrılıyor mu? | Yanıt | 15-11 ve 15-13 · Durum korumasındaki boşluklar tanımlı. |
| 12. Tek bir sorguyla alınabilecek veriyi kaç farklı sorguyla alıyoruz? | Kısmi | 15-07, 15-08 · Çağrı örüntüsü var. Gerçek sorgu sayısı ölçülmedi. |
| 13. Her ürün için ayrı SQL sorgusu çalıştırdığımız noktalar nereler? | Kısmi | 15-08 · Satır başına tekrarlar gösterilmiş. Ürün başına tam liste yok. |
| 14. Veritabanına yazdığımız bir veriyi gereksiz yere tekrar tekrar okuyor muyuz? | Yanıt | 15-07, 15-08 · Tekrarlı okuma adayları var. |
| 15. Mevcut paketleme yöntemine veritabanının gerçekten ihtiyacı var mı? | Kısmi | 15:40–46 · İşlem sınırı incelenmiş, gerekli paket boyutu kanıtlanmadı. |
| 16. Sağlayıcıların bağımsız çalışmasını engelleyen ortak kilitler var mı? | Yanıt | 15-06 · Ortak kilit yeri bulundu. |
| 17. En yüksek işlem maliyetine sahip olması muhtemel SQL fonksiyonları hangileri ve neden? | Yanıt | 15:44 · Ölçülecek sorgular ve nedenleri belirtilmiş. |
| 18. 10, 100, 1.000 ve 10.000 mağazada ilk darboğaz nerede ortaya çıkar? | Kısmi | 15:48–56 · Ölçek bazında olası darboğazlar var, kapasite ölçülmedi. |
| 19. Mağaza sayısından bağımsız olarak tek bir büyük mağaza sistemi kilitleyebilir mi? | Yanıt | 15-06 · Başka mağazayı bekletme yolu var. Sistemin tamamen durduğu doğrulanmadı. |
| 20. Günlük refresh'ten saatlik refresh'e geçilmesi halinde hangi veritabanı yapıları problem yaratır? | Yanıt | 15:56 · Pencere tekrarı, günlük anahtar ve saat geçişleri incelenmiş. |
| 21. Veri hacmi arttıkça sorgu süresi doğrusal mı artar, yoksa daha hızlı mı büyür? | Kısmi | 15:44–56 · Artış eğrisi ölçüm yapılmadan belirlenemiyor. |
| 22. Supabase faturamızı gereksiz yere artırabilecek kod ve veritabanı tercihleri nelerdir? | Yanıt | 15:58 · Maliyet sürücüleri belirtilmiş. |
| 23. Bugün boş bir PostgreSQL veritabanına bütün migration'ları sırasıyla uygulasak eksiksiz çalışan bir yapı elde edebilir miyiz? | Kısmi | 15:34, 15-04 · Roller ve kurulum önkoşulları var, temiz kurulum denenmedi. |
| 24. Bir migration ile oluşturduğumuz işlevi başka bir migration ile istemeden bozmuş olabilir miyiz? | Yanıt | 15-12 · SQL kopyası ve metin değişikliği riski açık. |
| 25. Uygulama kodunun çağırdığı ancak migration'larda bulunmayan fonksiyon var mı? | Kısmi | 15:32–38 · 155 tipli çağrıda eksik imza gösterilmedi. Dinamik kapsam kısmi. |
| 26. Oluşturulmuş ancak hiçbir yerden çağrılmayan fonksiyonlar, tablolar veya kolonlar var mı? | Kısmi | 15:34–38 · Eski fonksiyon izleri var. Tam kullanılmayan nesne listesi yok. |
| 27. Uygulama kodu, veritabanı şeması ve yetki tanımları aynı sürüm mantığıyla çalışıyor mu? | Yanıt | 15-02, 04, 10 · Yetki ve sürüm farkları belirtilmiş. |
| 28. Refresh'in ortasında veritabanı bağlantısı kesilirse ne olur? | Kısmi | 15:40, 279–286 · Geri alma davranışı var. Kesinti deneyi yok. |
| 29. Yazım tamamlanıp makbuz alınamazsa ne olur? | Kısmi | 15:40, 279–286 · Kesinleşme sonrası yanıt kaybı için doğrulama tasarımı var. |
| 30. Aynı anda iki işlem aynı mağazanın aynı gününü güncellerse ne olur? | Kısmi | 15-06 ve 15:279–286 · Eşzamanlı çalışma denenmedi. |
| 31. Bozuk bir kayıt tüm mağazanın veya diğer mağazaların işlemlerini durdurabilir mi? | Kısmi | 15:40 ve 15-06 · İşlem sınırları var. Hata yayılımı bütün yollarda gösterilmedi. |
| 32. Hatalı bir veri yazıldığında hangi kaynaktan geldiğini ve hangi raporları etkilediğini geriye doğru bulabilir miyiz? | Kısmi | 15:28 · İzleme yolu tarif edilmiş. Her etkilenen rapor için uçtan uca doğrulama yok. |

Son sorular — 15:62–66 ve 17 mevcut şemayla geçişi öneriyor. Uygulama ve veritabanı sorumlulukları bulgu bazında ayrılmış, fiili maliyet payları ölçülmemiş.

## 4. Dataset → Shopify Analizler

12 yanıt, 13 kısmi. [Rapor](04-shopify-analizler/18-Bagimsiz.md) · [Plan](04-shopify-analizler/20-Is-Plani.md)

| Soru | Kapsam | Dayanak ve sınır |
| --- | --- | --- |
| 1. Dataset’te doğru bulunan bir değer Shopify’a ulaşana kadar hangi kod noktalarında kaybolabilir, değişebilir veya çoğalabilir? | Yanıt | 18-02, 03, 05, 10 · Kayıp ve değişim noktaları belirtilmiş. |
| 2. Aynı isimli farklı ürün, kampanya ve Channel kayıtları herhangi bir aşamada birleşebilir mi? | Yanıt | 18-03 · Kimlikler sorgu gruplarında taşınmıyor. |
| 3. Dataset’te bulunan bütün alanların raporlarda karşılığı var mı? Kullanılmadan bırakılan alanlar hangileri? | Kısmi | 18:37–42 · Sütun sözlüğü var. Kullanılmayan tüm Dataset alanlarının envanteri yok. |
| 4. Eksik veri herhangi bir aşamada gerçek sıfıra dönüşüyor mu? | Kısmi | 18-02, 05 · Boş küme ve eksik kapsam var. Ekrandaki sıfır doğrulanmadı. |
| 5. Aynı metrik üç raporda farklı kodlarla mı hesaplanıyor? | Yanıt | 18-04, 11, 24 · Farklı hesap ve şema yolları belirlenmiş. |
| 6. Product ve Channel dip toplamlarının birbirini tutmasını engelleyen bir kodlama mevcut mu? | Yanıt | 18-06, 09, 14, 15 · Dengeyi etkileyen koşullar var. |
| 7. CPC ve ROAS gibi oranlar ara toplam ve dip toplamlarda yeniden hesaplanıyor mu? | Kısmi | 18-22 · Ara toplamların ekrandaki sonucu doğrulanmadı. |
| 8. Bir ürünün hem doğrudan hem çapraz satılması mevcut hesaplamaları bozabilir mi? | Yanıt | 18-11, 26 · Doğrudan satış ile çapraz satışın farkı açıklanmış. |
| 9. Funnel’da Purchase ve Units Sold birbirinden doğru ayrılıyor mu? | Yanıt | 18-09, 10 · Sayaçların anlamı ve adet kaybı ayrılıyor. |
| 10. Contribution’daki karşılıklı katkılar satış adetlerini mükerrer hale getirebilir mi? | Yanıt | 18-27 · İki yön ayrı tutulur. |
| 11. Shopify’a gönderilen her satırın hangi Dataset kaydından üretildiğini geriye doğru takip edebiliyor muyuz? | Kısmi | 18-08 · Tek makbuzla tam geriye izleme garanti edilmiyor. |
| 12. Aynı günün verisi ikinci kez gönderildiğinde satışlar ikiye katlanabilir mi? | Kısmi | 18-20, 28 · Koruma var, yeni yayın kimliğiyle tüm tekrarlar doğrulanmadı. |
| 13. Shopify veriyi kabul ettiği halde gönderim yanıtı AdsTable’a ulaşmazsa ne olur? | Yanıt | 18-28 · Belirsiz yanıtta seri duruyor. |
| 14. Gönderimin bir kısmı başarılı, bir kısmı başarısız olursa kod nasıl davranır? | Yanıt | 18-20 · Kısmi sonuç ayrıntısı üst seviyede kaybolabiliyor. |
| 15. Geçmiş gün düzeltmesi mevcut mimariyle gerçekten yapılabilir mi? | Kısmi | 18-07 · Mevcut eski yol yeni olaylarda kanıtlanmadı. |
| 16. Güncel rapor şablonları hazırlanmasına rağmen eski şablonları kullanan gönderim yolları var mı? | Yanıt | 18-13 · Taslak ve gönderim uyuşmuyor. |
| 17. Shopify’a doğru gönderilen bir değer, Shopify’ın kendi toplama davranışı nedeniyle yanlış gösterilebilir mi? | Kısmi | 18-21, 22 · Toplam riski var, gerçek ekran doğrulanmadı. |
| 18. Shopify’ın 15 alan sınırı nedeniyle kritik bir bilgi kaybediliyor mu? | Yanıt | 18-13 · Channel 15 alan. Yeni alan için yer yok. Tek başına kayıp kanıtı değil. |
| 19. Kullanıcı bir boyutu rapordan kaldırdığında ürünler yanlış birleşebilir mi? | Kısmi | 18-03, 22 · Birleşme riski var, boyut kaldırma denenmedi. |
| 20. Mevcut rapor üretme kodu, Shopify Analizler’de beklenen raporu eksiksiz oluşturabilecek durumda mı? | Kısmi | 18-01, 13, 22 · Bağlantı eksikleri var, gerçek görünüm doğrulanmadı. |
| 21. Aynı hesaplama farklı dosyalarda kaç defa uygulanmış? | Kısmi | 18-24 ve 18:48 · Örnek var, hesap başına kopya sayısı çıkarılmamış. |
| 22. Hangi kodlar ortaklaştırılmalı, hangileri sağlayıcıya veya rapora özgü kalmalı? | Kısmi | 18-24, 26–29 · Ortak kurallar ve korunacak ayrımlar var. Tüm sağlayıcılar için liste yok. |
| 23. Hangi kontroller gerçek bir güvenlik gereksinimi, hangileri mevcut kodlama problemlerini telafi ediyor? | Kısmi | 18:48, 18-28, 29 · Güvenlik kontrolleri var, gereksiz kontrollerin tam listesi yok. |
| 24. Yeni bir metrik eklediğimizde kaç farklı noktaya müdahale etmek gerekiyor? | Yanıt | 18:48 · En az yedi temas noktası. |
| 25. Mevcut yapı 1.000 mağazanın günlük gönderimini kaldırabilecek mimariye sahip mi? Bunu değerlendirmek için hangi ölçümler eksik? | Kısmi | 18-23 · Örnek yük hesabı var, 1.000 mağaza kapasitesi ölçülmedi. |

Son soru — Doğru Dataset tek başına yeterli görülmedi. 18-01, 02, 03, 06, 10, 13 ve 20 aktarım risklerini açıklıyor.
