# 85 takip kaydı ve beş doğrudan eşleşme

> V1 görüşmelerinden açıklamalı örnekler. Sayılar ve olası sonuçlar temsilidir. Bu belge teknik kabul veya uygulama onayı vermez. Ayrıntılar için [denetim dizinine](../README.md) bakın.

## 1. İptal edilmesi önerilen 3 madde

| No | Konu | Denetçi ne diyor? |
|---:|---|---|
| 1 | Eski kapasite test takvimi | Kapasite testlerini daha ileri bir aşamaya ertelemiştik. Eski tarihte yapılmasını isteyen kaydı kaldırın. |
| 2 | Eski AdsTable raporlama ekranları | Raporları Shopify Analizler’e taşıdık. Artık kullanılmayacak uygulama içi raporlama ekranlarının geliştirme görevlerini kaldırın. |
| 3 | #510 Google Development paketi | Bu paketteki eski uygulama sırasını artık kullanmayın. Yapılmış teknik hazırlıkları geçmiş kayıt olarak saklayın. |

## 2. Yeniden değerlendirilmesi gereken 2 madde

| No | Konu | Denetçi ne diyor? |
|---:|---|---|
| 4 | Haftalık geçmiş veri kontrolü | Son kontrol kaydı 1 Aralık. Sonraki haftalarda kontrol yapıldı mı bilinmiyor. Takip durumunu netleştirin. |
| 5 | #409 Compare V1 | Bu PR kapatılmış ancak burada geliştirilecek ortak veri okuma mekanizmasına hâlâ ihtiyaç olup olmadığı açık. İhtiyaç kalmadıysa tamamen gündemden çıkarın. |

**5. madde için önemli ayrıntı:** Denetçi Comparison raporunu tekrar geliştirmemizi istemiyor. Eski veri okuma mekanizmasını kullanan başka bir yer olup olmadığının belirlenmesini istiyor.

## 3. Tamamlanmış kabul edilmesi önerilen 5 madde

| No | Konu | Denetçi ne diyor? |
|---:|---|---|
| 6 | Eski kayıtların uzlaştırılması | #254 ile yapılan uzlaştırma tamamlanmış. Tekrar geliştirme açmayın. |
| 7 | Kalıcı veri yazımı öncesi teknik değerlendirme | Değerlendirme yapılmış. Uygulama sırasında kalan yükümlülükleri ayrıca takip edin. |
| 8 | İzole PostgreSQL kabulü | 33 test ve iki PostgreSQL provasının geçmiş sonuçlarını kabul edin. Gerçek mağaza kabulünü ayrıca tutun. |
| 9 | #179 eski dosyaların uzlaştırılması | #254 ile sonuçlandırılmış. Yeniden görev oluşturmayın. |
| 10 | #379 sentetik günlük veri teslimi | Sentetik kuyruk ve günlük teslim geliştirmesi yapılmış. Gerçek veri kabulü ayrıca yapılacak. |

## 4. Bizim karar vermemiz gereken 10 madde

Burada denetçi teknik olarak kendi başına karar veremeyeceği konuları önümüze getiriyor.

| No | Konu | Vermemiz gereken karar |
|---:|---|---|
| 11 | Overlap | Aynı Shopify siparişini birden fazla sağlayıcı sahiplenirse bunu tespit etmeyi ürün kapsamına alacak mıyız? |
| 12 | #498 Shopify Purchase provası | Eski Purchase gönderim provasını açık tutacak mıyız? Daha önce açık kalmasına karar vermiştik. |
| 13 | #497 Shopify Purchase sürümü | Eski Shopify sürüm taslağını açık tutacak mıyız? Daha önce açık kalmasına karar vermiştik. |
| 14 | #454 Meta kampanya hedefi | Meta kampanya hedefini Channel Dataset’e taşıma ihtiyacı devam ediyor mu? |
| 15 | #378 Klaviyo toplu veritabanı yazımı | Eski performans geliştirmesine hâlâ ihtiyaç var mı? Daha sonraki geliştirmelerin aynı işi kapsadığı doğrulanmamış. |
| 16 | #368 Klaviyo kaynak doğrulaması | Her yazımda tekrar doğrulama yerine bir kez doğrulama geliştirmesi uygulanacak mı? #378 ile ilişkili. |
| 17 | Ertelenen rapor formülleri | Daha önce ertelenen formüllerin bir kısmı sonradan geliştirildi. Hangilerinin gerçekten kaldığını kesinleştirin. |
| 18 | Ortak Compare V1 veri okuması | Bu eski mekanizmayı bugün kullanan veya kullanacak bir rapor var mı? |
| 19 | Son doğrulanan veri günü | Kullanıcıya verilerinin hangi güne kadar doğrulandığını gösterecek bir API alanına ihtiyaç var mı? |
| 20 | Yayına hazır olma kararı | Teknik hazırlığın bitmesi ile ürünün yayına hazır olduğuna karar verilmesini ayrı tutun. |

Burada 12 ve 13 için zaten kararımız mevcut. 20 ise bugünün geliştirme konusu değil.

## 5. Başka kayıtlara devredilmesi önerilen 16 madde

Denetçinin burada söylediği, aynı işi farklı yerlerden takip etmeyi bırakmamız.

| No | Mevcut konu | Ne yapılacak? |
|---:|---|---|
| 21 | Sağlayıcı okuma ve kota | Zamanlayıcının sağlayıcı işini başlatması ortak refresh işine taşınacak. Kota ve sayfalama burada kalacak. |
| 22 | Dataset, döviz ve makbuz | Başlatma bağlantısı ortak refresh işine taşınacak. Dataset yazımı, döviz ve makbuz kontrolleri burada kalacak. |
| 23 | Uçtan uca kabul | Sağlayıcı işinin başlatılması ortak refresh işine taşınacak. Uçtan uca doğrulama burada kalacak. |
| 24 | #526 Google ve Klaviyo Conversion provası | Ortak PostgreSQL ve F01 prova sonucu #525 Faz 5.3’e bağlanacak. |
| 25 | #525 Conversion geliştirmeleri | Beş fazın güncel durumu tek ana takip kaydında gösterilecek. Ayrıntılı test geçmişi #525’te kalacak. |
| 26 | #493 Shopify rapor hazırlığı | Rapor adı, kategori ve önek sorunları rapor görünümüne, geçmiş veri güncellemesi kendi geliştirme maddesine taşınacak. |
| 27 | Bağımsız sağlayıcı refresh hatları | Google, Klaviyo ve Meta’nın başlatılması ile Shopify tesliminin güncel durumu tek noktadan takip edilecek. |
| 28 | Gerçek sıfır ve eksik veri ayrımı | Raporlarda `0` ve `—` gösterimi tek bir geliştirme maddesinden takip edilecek. |
| 29 | Günlük zamanlama | Sağlayıcıları çalıştıran bağlantı ortak refresh işine taşınacak. Günlük çalışma saatleri ve süre yönetimi ayrı kalacak. |
| 30 | Dataset ve döviz doğrulaması | Kaynak dövizinin Dataset’e doğru aktarılması mevcut döviz kabulünde takip edilecek. |
| 31 | Rapor görünümü | Boyut önekleri, döviz gösterimi ve ara toplam davranışları aynı rapor görünümü kaydında tutulacak. |
| 32 | Gizlilik talebinin teslimi | Veri içeren müşteri gizlilik talebinin güvenli şekilde teslim edilmesi mevcut gizlilik geliştirmesine bağlanacak. |
| 33 | #508 Google öncelik kuralı | Google tamamlanmadan Meta’ya geçmeme ve geliştirme aşamalarını takip etme kuralı ana çalışma kaydında tutulacak. |
| 34 | #500 Klaviyo maliyet dağıtımı | Email ve mobil maliyet dağıtımının geliştirme takibi Klaviyo Spend maddesine taşınacak. |
| 35 | #484 Comparison provası | Eski prova sonucu tarihsel kayıt olarak korunacak. Buradan yeni Comparison geliştirmesi açılmayacak. |
| 36 | #499 Shopify eksik değer provası | Eski prova sonuçları gerçek sıfır ve eksik veri ayrımı maddesine bağlanacak. |

Burada örneğin **21, 22, 23 ve 29 numaralı kayıtların içerisinde aynı zamanlayıcı bağlantısı ayrı ayrı takip ediliyor.** Denetçi bu nedenle tek noktaya taşınmasını istiyor.

## 6. Güncellenmesi gereken 17 madde

| No | Konu | Ne değişecek? |
|---:|---|---|
| 37 | Google ürün kimliği | Merchant ürün kodu ile Shopify ana Product ID eşleşmesinin gerçek kabul adresi düzeltilecek. |
| 38 | Meta ürün kimliği | Meta Insights, katalog ve Shopify Product ID ilişkisinin gerçek kabul adresi düzeltilecek. |
| 39 | Klaviyo ürün kimliği | Ordered Product olayı ile Shopify Product ID eşleşmesinin gerçek kabul adresi düzeltilecek. |
| 40 | Google Shopping ve PMax satış rolleri | Reklamı yapılan ürün ile satılan ürün ilişkisinin gerçek kabulü doğru aşamaya taşınacak. |
| 41 | Google Search satış rolleri | Search’ün Dataset’te korunması ile raporlardan çıkarılması kararına göre eski kabul gereksinimi güncellenecek. |
| 42 | Meta ürün satış ilişkisi | Katalog bağlantısı, ürün satış rolü ve 100 üzeri ürün kapsamının gerçek kabul adresi düzeltilecek. |
| 43 | Klaviyo satış rolleri | Campaign ve Flow satış ilişkilerinin gerçek kabul adresi düzeltilecek. |
| 44 | PMax ürün ve Asset Group eşleşmesi | Aynı kampanya ve dönemde ürünün hangi Asset Group’a ait olduğunun gerçek kabul adresi düzeltilecek. |
| 45 | Klaviyo Spend | Eski kayıtta maliyet dağıtımı ertelenmiş görünüyor. #506, #511 ve #522 ile yapılan geliştirmeler kayda yansıtılacak. |
| 46 | #523 Google ürün eşlemesi | #526 ile ortak geliştirmeler ayrılacak. Search Contribution için eski gereksinimin geçerliliği kontrol edilecek. |
| 47 | #520 Development başlatma komutu | #519 ile verilen veritabanı yetkileriyle başlatma komutunun gerçekten çalışması ayrı sonuçlar olarak gösterilecek. |
| 48 | Aktif geliştirmeler | Birleştirilmiş #517 ve #518 aktif iş listesinden çıkarılacak. #520, #523 ve #526’nın hangilerinin gerçekten aktif olduğu belirtilecek. |
| 49 | Klaviyo atıf kabulü | Sonradan yapılan beş geliştirme dikkate alınarak maliyet ve atıf konusunda gerçekten ne kaldığı güncellenecek. |
| 50 | Intent/Funnel geliştirmesi | #521 ile ana dala alınan rapor hazırlama kodu tamamlanmış olarak gösterilecek. Günlük gönderim ve hesaplama kabulü açık kalacak. |
| 51 | Rapor formüllerinin genel durumu | Başlanmadı görünen durum, #390–408 arasındaki teslimlere göre düzeltilecek. |
| 52 | Shopify raporlama geliştirmelerinin genel durumu | Başlanmadı görünen durum, #485–488 ve #517–522 arasındaki teslimlere göre düzeltilecek. |
| 53 | Menü ve rapor önekleri | Daha önce birbirine bağlanmış menü geliştirmesiyle sütun önekleri ayrılacak. Önekler rapor kabulünde değerlendirilecek. |

**37–44 arasındaki sekiz madde yeni kod geliştirmesi talebi içermiyor.** Gerçek kabulleri EO-07-F’ye taşımış olmamıza rağmen eski yönlendirmelerin hâlâ durduğunu söylüyor.

## 7. Korunması önerilen 32 madde

Burada dikkat edilmesi gereken nokta şu. Denetçinin koru dediği maddelerin hepsi tamamlanmış değil. Bazıları geliştirilmiş, bazıları gerçek kabul gerektiriyor, bazıları ise mevcut kararlarımız.

| No | Konu | Neden korunacak? |
|---:|---|---|
| 54 | İlk sağlayıcı hatasında durma | Yetki, kota veya sağlayıcı hatasında başarısız verinin yayımlanmasını engelleyen kontrol korunacak. |
| 55 | Mağaza ve hesap doğrulaması | Bir sağlayıcı hesabının verisinin başka mağaza veya hesapla karışmaması doğrulanacak. |
| 56 | Google performans doğrulaması | Google kaynak raporlarıyla Dataset performans değerleri karşılaştırılacak. |
| 57 | Klaviyo mesaj doğrulaması | Campaign, Flow, mesaj ve ürün olaylarının doğru ilişkilendirildiği gerçek veride doğrulanacak. |
| 58 | Ham kayıt ile Dataset bağlantısı | Ürün kimliği, tarih ve döviz bilgisinin iki aşama arasında korunması doğrulanacak. |
| 59 | Kullanıcı izinleri | Mevcut mağaza ve sağlayıcı izinlerinin doğrulanması korunacak. Denetçi teknik içeriğine müdahale etmedi. |
| 60 | Ürün eşleme kuralları | Ürün eşlemesinin hangi mağaza, hesap ve kural sürümüne göre yapıldığı izlenebilecek. |
| 61 | Sipariş yazım öncesi kontrolleri | Shopify siparişi, sipariş kalemleri, tekrar eden ve eksik kayıtların kontrolü korunacak. |
| 62 | Kalıcı ham kayıtların saklanması | Mevcut geliştirme korunacak. Gerçek kaynak kabulü ve gizlilik yükümlülükleri ayrıca doğrulanacak. |
| 63 | Satış rollerinin Dataset’e yazılması | Sağlayıcının verdiği satış ilişkilerinin ve tutarlarının doğru kaydedilmesi doğrulanacak. |
| 64 | Geçmiş tarihli PMax Channel eşleşmesi | Bugünkü ürün eşlemesinin geçmiş tarih için otomatik olarak doğru kabul edilmesi engellenecek. |
| 65 | #512 önceki geliştirme takibi | Hazırlanmış güncelleme taslağı korunacak. Ana kayda alınmamış değişiklikler tamamlanmış sayılmayacak. |
| 66 | #491 Product Intent ve Page Add | Raporun artı simgesiyle açılması ile verinin doğru hazırlanması ayrı ayrı doğrulanacak. |
| 67 | #279 Settings sadeleştirmesi | Korunan taslak mevcut haliyle saklanacak. Denetçi içeriği hakkında karar vermedi. |
| 68 | #264 OAuth katalog seçimi temizliği | Korunan kayıt mevcut haliyle saklanacak. Teknik inceleme yapılmadı. |
| 69 | Geliştirme önceliği | Google önceliği, en fazla iki aktif geliştirme PR’ı ve F01 çalışırken ana dalın değiştirilmemesi korunacak. |
| 70 | Google Conversion kabulü | Yapılmış geliştirmelerle Development ortamındaki gerçek gönderim ve görünüm doğrulaması ayrı tutulacak. |
| 71 | Meta bekleme kararı | Google önceliği ve Meta ürün satış kimliği problemi çözülene kadar mevcut bekleme kararı korunacak. |
| 72 | Google dönüşüm ölçüm kaynağı | Primary, Secondary ve birden fazla ölçüm kaynağından mükerrer veri alma riski Funnel kabulünde yeniden değerlendirilecek. |
| 73 | Contribution kabulü | Google yerleşim belirsizliği, Klaviyo atıfsız siparişler ve ortak gönderim ayrı ayrı doğrulanacak. |
| 74 | Ham kayıt geliştirmelerinin genel kabulü | Sentetik teslimler tamamlanmış olsa da gerçek kabuller korunacak. |
| 75 | Verinin kesinleşmesi | Sağlayıcı verisinin kaç gün sonra kesinleştiği ve düzeltme gerektirdiği takip edilecek. |
| 76 | İlk veri yüklemesi | İlk yükleme, yeniden okuma ve geçmiş kayıtların düzeltilmesi tutarlı çalışmalı. |
| 77 | Operasyonel izleme | Refresh gecikmesi, hata ve alarm mekanizmalarının doğrulanması gerekiyor. |
| 78 | Gerçek sağlayıcı verilerinin toplanması | Zey&Rose üzerinden gerçek verilerin hazırlanması ile nihai kabul ayrı tutulacak. |
| 79 | Geçmiş gün düzeltmeleri | İlk satışın Shopify’da göründüğü ve sonraki farkın doğru güne işlendiği doğrulanacak. |
| 80 | Comparison kararı | Bağımsız Comparison raporu durdurulmuş olarak kalacak. Conversion’dan rapor türetme sonraya bırakılacak. |
| 81 | Klaviyo Development veri çekimi | Gerçek Klaviyo veri çekiminin sonucu ile maliyet dağıtımı provasının sonucu ayrı değerlendirilecek. |
| 82 | Gerçek sağlayıcı ve Shopify kabulü | Sağlayıcı verileri, Shopify raporları, masaüstü, mobil ve kullanıcı kabulü korunacak. |
| 83 | Shopify Review hazırlığı | Gerçek kabuller tamamlandıktan sonra yapılacak. Bugünkü çalışma kapsamına alınmayacak. |
| 84 | Review öncesi veri doğrulaması | Önceki geliştirmelerde elde edilen doğrulama sonuçları Review öncesinde kullanılacak. |
| 85 | Geri alma ve geri yükleme | Hatalı yayın veya veri geri yükleme durumlarında çalışacak mekanizmalar ileriki aşamada doğrulanacak. |

---

## Denetçinin mevcut işlerimizle dört teknik denetimde birebir aynı olduğunu söylediği 5 konu

Bunları da ayrı ayrı veriyorum.

| No | Teknik bulgu | Bizde zaten bulunan iş |
|---:|---|---|
| 1 | 18-01 — Otomatik gönderim zinciri eksik | Ortak refresh ve Shopify gönderim bağlantısı |
| 2 | 18-07 — Geçmiş gün düzeltmeleri yeni olaylara bağlı değil | Geçmiş gün kayıtlarının güncellenmesi |
| 3 | 18-17 — Klaviyo aylık ve günlük maliyet farkı | Klaviyo Spend dağıtım formülü |
| 4 | 18-25 — Yerel test gerçek Shopify kabulünü sağlamıyor | Uçtan uca gerçek veri ve rapor kabulü |
| 5 | 18-29 — Mağaza ve hesap izolasyonu | Seçili hesap ve mağaza doğrulaması |

## Beşinci denetçiye yöneltilen sorular

- Execution Plan mevcut kodun gerçek durumunu ne kadar doğru yansıtıyor?
- Aynı geliştirme kaç farklı yerde kayıtlı?
- Tamamlandığını düşündüğümüz ancak eksik kalan işler hangileri?
- Dört teknik denetçinin bulgularından hangileri geçmişte zaten tespit edilmiş?
- Hangi eski geliştirme kararları bugünkü teknik problemlerin oluşmasına neden olmuş?
- Hangi maddeler yanlış iş paketinin altında bulunuyor?
- Mevcut iş planını koruyarak sadeleştirebilir miyiz?
- Bütün geliştirmeleri tek bir kaynaktan yönetmek için nasıl bir yapı kurulmalı?


Bu soruların yanıt kapsamı V1’de ayrı ayrı doğrulanmadı. İncelemenin sınırları [bağımsız raporda](21-Bagimsiz.md) kayıtlı.
