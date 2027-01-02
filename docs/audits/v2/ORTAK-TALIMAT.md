# AdsTable — Teknik Denetim V2
## Ortak çalışma talimatı

---

## 1. Denetimin amacı

AdsTable'ın Shopify App Store üzerinden kurulmasından kullanıcının Shopify Analizler'de doğru raporları görüntülemesine kadar bütün yazılım mimarisinin bağımsız olarak değerlendirilmesi.

Denetimin sonunda aşağıdaki soruların cevapları elde edilmelidir.

- Yazılım bugün gerçekte ne durumda?
- Hangi kodlar doğru çalışıyor?
- Hangi geliştirmeler eksik?
- Hangi kodlar yanlış sonuç üretebilir?
- Hangi kodlar gereksiz karmaşıklık oluşturuyor?
- Hangi kodlar performans ve ölçeklenebilirlik problemi yaratabilir?
- Hangi kodlar korunmalı, sadeleştirilmeli veya yeniden yazılmalı?
- Üretime geçebilmek için hangi teknik müdahaleler gerekli?
- Bu müdahaleler hangi sırayla gerçekleştirilmeli?

## 2. Denetçiler ve görev sıralaması

| No | Denetçi | Uzmanlık alanı |
|---:|---|---|
| D01 | Kurulum ve OAuth | Shopify kurulumu, sağlayıcı bağlantıları, hesaplar ve maliyet tanımları |
| D02 | Sınırlar ve kısıtlamalar | Limitler, kotalar, süreler, paketler ve durdurma koşulları. [D01 otomatik başlatma koşulları](D02-REFRESH.md#d01-baslatma) |
| D03 | Ham kayıt ve Dataset | Sağlayıcı sorgularından Dataset yazımına kadar veri akışı. [Klaviyo C11](D01-C-V2.md#c11--email-ve-mobil-servisler-için-izinler) kapsamında RCS kanal değeri ve WhatsApp harcaması dahil. |
| D04 | Veritabanı mimarisi | PostgreSQL, veri modeli, migration, bütünlük ve performans |
| D05 | Shopify Analizler | Dataset okumasından Shopify rapor ekranına kadar bütün süreç. [D01 geçmiş ve teslim kabul koşulları](D05-SHOPIFY-ANALIZLER.md) |
| D06 | Yetkiler ve veri yaşam döngüsü | Veri izolasyonu, erişim yetkileri, gizlilik, saklama ve silme |
| D07 | Rapor matematiği | Formüller, atıf, maliyet dağıtımı, ürün ilişkileri ve mutabakat |
| D08 | Proje ve iş yönetimi | GitHub, geliştirme geçmişi, açık işler, mükerrerlik ve tamamlanma durumları |

### Çalışma sırası · 30 Aralık 2026

1. Önce Faz 1 (D01 · Kurulum ve OAuth) tamamlanır. Ardından Faz 1.5 (Bağlantı Yaşam Döngüsü ve Kesinti Yönetimi) tek başına yürütülür. İkisi de tamamlanmadan Faz 2, 3 ve 4 başlatılmaz.
2. Faz 2 (D02), Faz 3 (D03) ve Faz 4 (D04) için üç bağımsız denetçi aynı sabit kod sürümünü paralel ve salt okunur inceler. Her biri ayrı oturumda çalışır. Üç rapor da sabitlenene kadar bulgular paylaşılmaz.
3. Codex, üç bağımsız raporu koruyarak ortak bulguları ve bağımlılıkları belirler. Onaylanan geliştirmeleri bağımlılık sırasıyla tek elden uygular. Denetçiler kod değiştirmez.
4. Faz 2, 3 ve 4 tamamlandıktan sonra Faz 5 başlar. Diğer fazlarda sıralı çalışma kuralı geçerlidir.

## 3. Bağımsızlık ilkesi

Her denetçi:

- Yeni ve bağımsız bir oturumda çalışacak.
- Önceki konuşmalarımızı görmeyecek.
- V1 denetim raporlarını başlangıçta görmeyecek.
- V2 kapsamında diğer denetçilerin bulgularını başlangıçta görmeyecek.
- Codex'in geliştirme sırasında yaptığı yorumlardan ve varsayımlardan etkilenmeyecek.
- Kendi uzmanlık alanındaki mevcut ürün kararlarını ve bağlayıcı kuralları okuyacak.
- Kendisine verilen kapsamın eksik olduğunu düşünüyorsa kapsamı gerekçesiyle genişletebilecek.

Bir denetçinin diğer denetçilerin görüşlerine erişimi ancak bağımsız raporu sabitlendikten sonra açılacak.

## 4. Ortak kod sürümü

Bütün denetçiler aynı kod sürümünü inceleyecek.

Denetim başlamadan önce aşağıdakiler kayıt altına alınacak.

- Repository
- Branch
- Commit SHA
- Yerel değişiklikler
- Henüz GitHub'a gönderilmemiş dosyalar
- Açık geliştirme dalları
- Migration sürümleri
- İlgili yapılandırmalar
- İnceleme tarihi

Ana dal ile henüz birleştirilmemiş geliştirmeler birbirinden ayrılacak.

Bir geliştirme başka bir dalda mevcutsa doğrudan **kod eksikliği** olarak sınıflandırılmayacak. Önce geliştirme ve entegrasyon durumu belirlenecek.

Denetim süresince incelenen kod sürümü sabit kalacak.

## 5. Kapsam dışı bırakma yasağı

Denetçi kendi uzmanlık alanına doğrudan veya dolaylı etki eden hiçbir kod bölümünü gerekçesiz atlayamaz.

Özellikle aşağıdaki gerekçeler kapsam dışı bırakma sebebi olamaz.

- Başka bir denetçinin inceleyecek olması.
- Kodun daha önce test edilmiş olması.
- CI'ın geçmiş olması.
- PR'ın birleştirilmiş olması.
- İlgili geliştirme maddesinin kapatılmış olması.
- Kodun eski bir geliştirmeye ait olması.
- Bir konunun başka bir rapora ait olması.
- İncelemenin zaman alması.

Korunan bir alan için gerekli inceleme yetkisi bulunmuyorsa denetçi bunu **incelemenin başında** bildirecek. Sessizce kapsam dışında bırakmayacak.

İlgili izin sağlanmadan o bölüm tamamlanmış kabul edilmeyecek.

## 6. Sağlayıcı ve rapor kapsamı

### 6.1. Sağlayıcılar

| Sağlayıcı | İncelenecek kapsam |
|---|---|
| Shopify | Kurulum, mağaza, ürün, varyant, sipariş, izinler ve Analizler |
| Meta | Mevcut bütün kampanya türleri ve katalog davranışları |
| Google Ads | PMax, Shopping, Search ve mevcut alt kırılımları |
| Klaviyo | Campaign, Flow, Email, SMS, MMS, WhatsApp, Push ve diğer mevcut kod yolları |

Her sağlayıcının bütün mevcut kod yolları incelenecek. Ürün kapsamı dışında bırakılmış kampanyaların gerçekten dışarıda kaldığı da kontrol edilecek.

### 6.2. Raporlar

| Rapor | Product | Channel |
|---|:---:|:---:|
| Conversion | ✓ | ✓ |
| Funnel | ✓ | ✓ |
| Contribution | ✓ | ✓ |

- Bütün mevcut boyutlar ve metrikler.
- Doğrudan satışlar ve çapraz satışlar.
- Product ve Channel ilişkileri.
- Ara toplamlar ve dip toplamlar.
- Tarih ve atıf ilişkileri.
- Maliyet ve döviz davranışları.
- Gerçek sıfır, eksik veri ve bilinmeyen veri ayrımı.

Her denetçi bu kapsamın kendi uzmanlık alanına etkisini değerlendirecek.

### 6.3. Açık istisnalar

- Ortak test senaryosunun içerik tasarımı.
- 42 raporun hazırlanması.
- Yeni bağımsız Comparison raporu.
- Trends ve Heatmap geliştirmeleri.
- Yeni ürün özellikleri.

Bu konulardan yeni geliştirme maddesi üretilmeyecek. Mevcut kodda diğer akışları etkileyen bölümleri varsa yalnızca teknik etkileri değerlendirilecek.

## 7. Kod inceleme yöntemi

Denetçi her teknik akışı aşağıdaki bakış açılarıyla inceleyecek.

| No | İnceleme yöntemi |
|---:|---|
| 1 | İşlemin başladığı gerçek kod noktasını bul. |
| 2 | Hangi fonksiyonların hangi sırayla çağrıldığını belirle. |
| 3 | Verinin nereden geldiğini tespit et. |
| 4 | Hangi dönüşümlere uğradığını belirle. |
| 5 | Verinin nereye yazıldığını kontrol et. |
| 6 | Yazılan verinin nereden ve nasıl okunduğunu kontrol et. |
| 7 | Hesap, mağaza, ürün ve işlem kimliklerini takip et. |
| 8 | İşlemin sonunda hangi kodun sonucu tükettiğini bul. |
| 9 | Alternatif, eski ve kullanılmayan kod yollarını incele. |
| 10 | Hata, eksik veri ve kesinti davranışlarını koddan değerlendir. |
| 11 | Mevcut testlerin hangi kod yolunu gerçekten çalıştırdığını belirle. |
| 12 | Sonucun kullanıcıya nasıl yansıdığını değerlendir. |

**Bir fonksiyonun yazılmış olması, o fonksiyonun uygulama tarafından kullanıldığını kanıtlamaz.**

Tanımlanmış ancak çağrılmayan, yalnızca testlerde kullanılan veya uygulama akışına bağlanmamış fonksiyonlar ayrıca raporlanacak.

## 8. Teknik doğrulama ve kanıt standardı

Denetçinin verdiği her kararın dayanağı açıkça belirtilecek.

| Kanıt türü | Anlamı |
|---|---|
| K01 | Kaynak kod incelemesi |
| K02 | Resmî teknik dokümantasyon |
| K03 | Mevcut birim testi ve sonucu |
| K04 | Yerel entegrasyon testi |
| K05 | Gerçek izole PostgreSQL doğrulaması |
| K06 | CI/F01 sonucu |
| K07 | Development ortamı doğrulaması |
| K08 | Gerçek sağlayıcı verisi |
| K09 | Gerçek Shopify Analizler ekranı |
| K10 | Ürün sahibi kabulü |

Bu kanıtlar birbirinin yerine kullanılamaz.

Örneğin:

- Birim testinin geçmesi PostgreSQL entegrasyonunu doğrulamaz.
- PostgreSQL testinin geçmesi Shopify gönderimini doğrulamaz.
- Shopify'ın gönderimi kabul etmesi raporun doğru göründüğünü doğrulamaz.
- Gerçek ekranın doğru görünmesi bütün hesaplamaların doğru olduğunu tek başına doğrulamaz.

## 9. Özel soruların cevaplanması

Her denetçinin kendisine özel soruları ayrı bir belgede bulunacak.

Bütün sorular tek tek cevaplanacak.

| Alan | Zorunlu |
|---|:---:|
| Soru numarası | ✓ |
| Sorunun orijinal metni | ✓ |
| Açık cevap | ✓ |
| Teknik gerekçe | ✓ |
| Dosya, fonksiyon ve satır | ✓ |
| Gerekliyse resmî kaynak | ✓ |
| İlgili bulgu numarası | ✓ |
| Cevap durumu | ✓ |
| Kapanış için gereken işlem | ✓ |

Sorular birleştirilemeyecek, atlanamayacak veya başka bir soruya verilen cevapla geçiştirilemeyecek.

## 10. Kısmi cevap yönetimi

V1'deki en önemli eksikliklerden birini burada düzeltiyoruz.

**Tek başına “kısmi cevap” şeklinde bir sonuç kabul edilmeyecek.**

| Kod | Cevap durumu | Yapılacak işlem |
|---|---|---|
| Y01 | Tam cevaplandı | Kapatılabilir |
| Y02 | Kod incelemesi eksik | Denetçiye geri gönderilir |
| Y03 | Resmî doküman incelemesi eksik | Denetçiye geri gönderilir |
| Y04 | Yerel test gerekli | Test kapsamı hazırlanır |
| Y05 | PostgreSQL doğrulaması gerekli | SQL doğrulama kapsamı hazırlanır |
| Y06 | Performans ölçümü gerekli | Ölçüm yöntemi hazırlanır |
| Y07 | Development doğrulaması gerekli | İlgili ortam kabulüne bağlanır |
| Y08 | Gerçek sağlayıcı verisi gerekli | Gerçek veri kabulüne bağlanır |
| Y09 | Shopify ekranı gerekli | Görsel kabule bağlanır |
| Y10 | Ürün sahibi kararı gerekli | Fırat’a sunulur |
| Y11 | İnceleme yetkisi eksik | Yetki gereksinimi bildirilir |
| Y12 | Sağlayıcı davranışı belirsiz | Araştırılan kaynaklar ve kalan belirsizlik belirtilir |

Y02 ve Y03 bulunması halinde denetim tamamlanmış sayılmayacak.

Diğer açık durumlarda aşağıdakiler mutlaka belirlenecek.

- Tam olarak ne eksik?
- Nasıl doğrulanacak?
- Kim doğrulayacak?
- Hangi ortamda doğrulanacak?
- Başarılı kabul kriteri nedir?
- Hangi geliştirmeyi engelliyor?

## 11. Bulguların sınıflandırılması

| Kod | Sınıf | Açıklama |
|---|---|---|
| B01 | 🔴 Kod hatası | Yanlış davranış üreten mevcut kod |
| B02 | 🔴 Eksik geliştirme | Gerekli fonksiyon veya bağlantı bulunmuyor |
| B03 | 🟠 Mimari risk | Belirli koşullarda problem yaratabilecek tasarım |
| B04 | 🟠 Veri bütünlüğü riski | Kayıp, mükerrerlik veya yanlış eşleme ihtimali |
| B05 | 🟡 Performans | Ölçülmesi gereken işlem veya darboğaz |
| B06 | 🟡 Teknik borç | Gereksiz tekrar, karmaşıklık veya eski kod |
| B07 | 🔵 Ürün kararı | Ürün sahibinin karar vermesi gerekiyor |
| B08 | 🟣 Sağlayıcı kısıtı | Dış platformdan kaynaklanan sınırlama |
| B09 | ⚪ Doğrulama gerekli | Çalıştırma veya ortam kanıtı gerekiyor |
| B10 | 🟢 Koru | Mevcut doğru davranış korunmalı |
| B11 | ⚫ İptal adayı | Artık ihtiyaç duyulmayan geliştirme |

Her bulgunun bir ana sınıfı olacak. Gerekirse birden fazla ikincil etkisi belirtilebilecek.

## 12. Her bulgunun zorunlu teslim formatı

Burası özellikle önemli. Genel tavsiye içeren teknik raporları kabul etmeyeceğiz.

| No | Alan | İçerik |
|---:|---|---|
| 1 | Bulgu kimliği | Benzersiz ve kalıcı numara |
| 2 | Başlık | Kısa ve anlaşılır tanım |
| 3 | Sınıflandırma | B01–B11 |
| 4 | Sağlayıcı | Etkilenen sağlayıcılar |
| 5 | Rapor | Etkilenen raporlar |
| 6 | Seviye | Product, Channel veya ortak |
| 7 | Dosya | Tam repository yolu |
| 8 | Kod konumu | Fonksiyon ve satır numarası |
| 9 | Mevcut davranış | Kodun bugün yaptığı işlem |
| 10 | Beklenen davranış | Kodun yapması gereken işlem |
| 11 | Kök neden | Problemin temel teknik kaynağı |
| 12 | Örnek | Gerçekçi kullanıcı veya veri örneği |
| 13 | Etki | Kullanıcıya ve diğer kodlara etkisi |
| 14 | Kod önerisi | Hangi fonksiyonun nasıl düzeltilmesi gerektiği |
| 15 | Alternatif | Varsa diğer uygulanabilir yöntem |
| 16 | Yan etki | Müdahalenin oluşturabileceği riskler |
| 17 | Müdahale edilmezse | Hangi koşulda ne olur? |
| 18 | Korunacak davranış | Değişiklik sırasında bozulmaması gerekenler |
| 19 | Bağımlılık | Önce yapılması gereken işler |
| 20 | Kabul kriteri | Düzeltmenin nasıl doğrulanacağı |
| 21 | Kanıt seviyesi | K01–K10 |
| 22 | Öncelik | P0–P4 |
| 23 | Önceki bulgularla ilişkisi | Karşılaştırma aşamasında doldurulacak |

Kod değişikliği önerilmeyen bulgularda bunun nedeni yazılacak.

## 13. Önceliklendirme

| Öncelik | Anlamı |
|---|---|
| P0 | Veri güvenliği, veri kaybı, yanlış finansal sonuç veya temel akışın çalışmaması |
| P1 | Üretim öncesinde çözülmesi gereken ciddi işlevsel eksiklik |
| P2 | Kontrollü kullanımda karşılaşılabilecek performans veya sürdürülebilirlik problemi |
| P3 | İyileştirme ve sadeleştirme |
| P4 | Gelecekte değerlendirilebilecek konu |

Denetçiler öncelik kararlarının teknik gerekçesini açıklayacak.

Bir maddenin önceliği ile geliştirme sırası ayrı tutulacak.

## 14. Denetçilerin kendilerine sorması gereken ortak sorular

Her denetçi kendi uzmanlık alanı için aşağıdaki soruları da cevaplayacak.

1. Bu kodu bugün sıfırdan yazsaydım aynı yapıyı kurar mıydım?
2. Hangi kodları kesinlikle korurdum?
3. Hangi kodları sadeleştirirdim?
4. Hangi kodları tamamen yeniden yazardım?
5. Aynı işlem gereksiz yere birden fazla noktada yapılıyor mu?
6. Bir defa hesaplanabilecek bilgi tekrar hesaplanıyor mu?
7. Bir defa doğrulanabilecek bilgi tekrar doğrulanıyor mu?
8. Bir defa saklanabilecek bilgi birden fazla yerde saklanıyor mu?
9. Bir sağlayıcı için yapılan geliştirme diğer sağlayıcıyı bozabilir mi?
10. Bir rapor için yapılan geliştirme diğer raporu bozabilir mi?
11. Hangi kontroller gerçekten gerekli?
12. Hangi kontroller başka bir kodlama hatasını telafi etmek için eklenmiş?
13. Hangi kontroller kaldırılırsa veri bütünlüğü bozulur?
14. Kodun çalışmasını zorlaştıran gereksiz bağımlılıklar var mı?
15. Mevcut testlerin tespit edemeyeceği hatalar neler?
16. Bir kullanıcı bugün uygulamayı kurduğunda hangi noktada sorun yaşayabilir?
17. 1.000 mağazada ilk darboğaz nerede oluşabilir?
18. Mevcut kodda bugüne kadar kimsenin incelemediği bir alan var mı?
19. Bu incelemede hangi noktaları doğrulayamadım?
20. Benim uzmanlık alanım dışında ayrıca incelenmesi gereken ne var?

## 15. Test ve senaryo kuralları

İlk bağımsız denetim aşaması salt okunur olacak.

Test çalıştırılması ayrıca onaylandığında:

- Önce tamamen nizami senaryolar uygulanacak.
- Bütün ilgili sağlayıcı ve kampanya türleri kapsanacak.
- Bütün ilgili raporlar ve seviyeler kapsanacak.
- Bütün ilgili rapor alanları kontrol edilecek.
- Sağlayıcının veri davranışlarına uygun örnekler kullanılacak.
- Beklenen sonuçlar kodun gerçek çıktısıyla karşılaştırılacak.
- Sonuçlar manipüle edilmeyecek.
- Simülasyon ile gerçek entegrasyon ayrılacak.
- Çelişkili ve belirsiz senaryolar Fırat’ın açık talebi olmadan çalıştırılmayacak.
- Nizami akışta eksik bulunduğunda derhal bildirilecek.

### 15.1 Kalıcı regresyon testleri ve sürüm yönetimi

[G01–G10 V1](D01-G-V1.md) · [Aşama dağılımı](D01-G-DEVIR.md) · [EO-07-F](EO-07-F-G.md) · 112 kimlik, 91 yerel kontrol, 21 tamamen devredilen. Sonuçlar açık. G08 ve G09 için önceki taslak kapsamı bu sürümle güncellendi.

D01’in A ve B grupları [Shopify kurulumu ve başlangıç · A01–A08 · V2](D01-A-V2.md) (71), [Products izni ve sağlayıcı bağımlılığı · A09 · V1](D01-A09-V1.md) (28), [B1 Meta · B01–B10 · V1](D01-B1-Meta-V1.md) (96), [B2 Google Ads · B01–B10 · V2](D01-B2-Google-V2.md) (84) ve [B3 Klaviyo · B01–B10 · V1](D01-B3-Klaviyo-V1.md) (110) olmak üzere toplam 389 senaryodur.

[Sağlayıcılara özgü hesap ve bağlantı kuralları · C01–C12 · V2](D01-C-V2.md) 60 ayrı kimlik ekler. D01’in onaylı A, B ve C toplamı 449 senaryodur. C grubunda atıf yapılan B kimlikleri ikinci kez sayılmaz. Bu sayı çalıştırma veya başarı sonucu değildir.

[Klaviyo Estimated Spend · D grubu · V1](D01-D-V1.md) 82 kimlik ekler. D01 denetiminde A–D toplamı 531 senaryodur. Bu sayı sonuçları göstermez.

[Bağlantı ve veritabanı bütünlüğü · E01–E10 · V1](D01-E-V1.md) 116 kimlik ekler. D01 A–E toplamı 647 kalıcı senaryodur. Alt kontroller ve önceki sürümler ikinci kez sayılmaz. Bu bir kapsam sayısıdır.

[Bağlantı ve günlük veri çekimi · F01–F10 · V1](D01-F-V1.md) 178 kimlik ekler. D01 A–F toplamı 825 kimliktir. F02.29 dahildir. İki fazda sınanan F09 kimlikleri tek sayılır.

Bu kurallar D01–D08 için geçerlidir. Denetim sürümü, senaryo sürümü ve çalıştırılan kod sürümü ayrı kaydedilir. Senaryo onayı, çalıştırma veya geliştirme yetkisi vermez.

1. Fırat ürün davranışını belirler. Codex geliştirmeden önce etkilenen senaryo kimliklerini ve korunacak davranışları belirler. Yeni veya değişen her senaryonun başlangıç durumunu, işlemini ve beklenen sonucunu sunar.
2. Fırat beklenen sonuçları onayladıktan sonra yeni sürüm kaydedilir. Önceki sürüm saklanır. Değişiklik kaydında tarih, gerekçe, onay, ilgili iş veya PR, etkilenen kimlikler ve eski/yeni beklentiler bulunur. Aynı davranışın Test ID’si korunur. Yeni davranış yeni kimlik alır. Kaldırılan kimlik başka bir davranışa verilmez.
3. Onaylı beklentiler geliştirmeden önce sabitlenir. Uygulama farklı sonuç verdiğinde geliştirici veya denetçi testi geçirmek için girdiyi, beklentiyi veya sonucu değiştiremez. Davranış değişikliği gerekiyorsa aynı onay süreci yeniden uygulanır.
4. Ayrı çalıştırma onayıyla bağımsız denetçi, geliştirme sonrasında ve sonraki denetimlerde ilgili paketin güncel onaylı sürümünün tamamını çalıştırır. Önceden geçen ve korunması kararlaştırılan senaryolar da kapsamdadır. Tekrar kullanılabilen testler gerçek uygulama fonksiyonlarını çağırır. Veritabanı işlemleri izole gerçek PostgreSQL üzerinde yürütülür. Dış servis simülasyonları açıkça belirtilir.
5. Her çalıştırmada başlangıç durumu yeniden kurulabilir olmalı. Testler birbirinin bozuk durumunu devralmamalı. Her Test ID için sürümler, başlangıç durumu, işlem, beklenen ve gerçekleşen sonuç, fark, durum, teknik kanıt ve tekrar çalıştırma yöntemi kaydedilir. Başka bir testin geçmesi o adımın kanıtı sayılmaz.
6. Tüm beklentiler doğrulandıysa **Başarılı**, en az bir beklenti karşılanmadıysa **Başarısız** yazılır. Çalıştırma tamamlanamadıysa gözlenen kısım ve engel kaydedilir. Bu durumda saptanmış bir başarısızlık varsa korunur, yoksa **Çalıştırılamadı** yazılır.
7. Codex teslim edilen kimlikleri onaylı listeyle birebir karşılaştırır, her kanıtın ilgili davranışı sınadığını denetler. Eksik, tekrarlı veya kanıtsız sonuçlarla paket kabul edilmez. Fırat ile sonuçlar değerlendirilir. Yeni riskler ayrı bildirilir ve onay olmadan mevcut kapsamı değiştirmez.

## 16. Denetçinin kendi eksiksizlik kontrolü

Her denetçi teslimden önce aşağıdaki tabloyu dolduracak.

| Kontrol | Sonuç |
|---|---|
| Görev kapsamındaki bütün başlıklar incelendi mi? | |
| Bütün özel sorular cevaplandı mı? | |
| Bütün ortak sorular cevaplandı mı? | |
| Koddan cevaplanabilecek açık soru kaldı mı? | |
| Resmî dokümandan cevaplanabilecek açık soru kaldı mı? | |
| Bütün bulguların dosya ve satır bilgileri mevcut mu? | |
| Bütün bulguların somut teknik önerisi mevcut mu? | |
| Bağımlılıklar belirlendi mi? | |
| Korunması gereken kodlar belirtildi mi? | |
| İncelenmeyen dosyalar ve kapsamlar açıklandı mı? | |
| Yetki nedeniyle incelenmeyen alanlar açıklandı mı? | |
| Gerekli testler ve kabul kriterleri belirlendi mi? | |
| İncelemenin sonuçlarını değiştirebilecek belirsizlikler açıklandı mı? | |

Bu tablo doldurulmadan denetim raporu teslim edilmiş sayılmayacak.

## 17. Önceki denetimlerle karşılaştırma

Denetçinin bağımsız raporu sabitlendikten sonra V1 arşivi ve ilgili V2 raporları erişime açılacak.

Her eski bulgu için ayrı değerlendirme yapılacak.

| Karar | Anlamı |
|---|---|
| Geçerli | Önceki bulgu doğrulandı |
| Giderilmiş | Sorun mevcut kodda çözülmüş |
| Kısmen giderilmiş | Bazı kod yollarında devam ediyor |
| Yeni bulguyla aynı | Tek geliştirme olarak ele alınmalı |
| Kapsam değişmiş | Ürün kararı nedeniyle yeniden değerlendirilmesi gerekiyor |
| Geçersiz | Önceki bulgu hatalı |
| Doğrulanamadı | Gerekli bilgi veya ortam bulunmuyor |

Hiçbir eski bulgu açıklama yapılmadan listeden çıkarılmayacak.

## 18. Denetçilerin teslim edeceği belgeler

Her denetçinin ayrı klasörü olacak.

| Belge | İçerik |
|---|---|
| 01-Kapsam | İncelenen süreçler, dosyalar ve sürümler |
| 02-Bagimsiz-Rapor | Teknik değerlendirme |
| 03-Bulgular | Bütün bulguların yapılandırılmış kayıtları |
| 04-Ozel-Sorular | Özel sorular ve cevapları |
| 05-Ortak-Sorular | Ortak 20 soru ve cevapları |
| 06-Eksiksizlik | Denetçinin kendi kontrolü |
| 07-V1-Karsilastirma | Önceki denetimlerle karşılaştırma |
| 08-V2-Karsilastirma | Diğer yeni denetçilerle ilişkiler |
| 09-Is-Plani | Teknik müdahale önerileri ve sıralama |
| 10-Yonetici-Ozeti | Fırat’ın okuyabileceği sade açıklama ve örnekler |

Makine tarafından kontrol edilecek kayıtlar JSON, okunacak belgeler Markdown ve gerektiğinde filtrelenebilir HTML olarak hazırlanacak.

## 19. Geliştirme sonrası bağımsız kabul

İleride bir geliştirme tamamlandığında:

1. Kod değişikliğinin ilgili bulguyu giderip gidermediği kontrol edilecek.
2. Önceden belirlenmiş kabul kriterleri uygulanacak.
3. Korunması istenen davranışların bozulmadığı doğrulanacak.
4. Diğer sağlayıcı ve raporlara etkisi değerlendirilecek.
5. Yeni teknik borç oluşturulup oluşturulmadığı kontrol edilecek.
6. Denetçi açıkça kabul veya ret kararı verecek.

Mümkünse aynı denetçi, mümkün değilse sabitlenmiş rapor ve kabul kriterleri verilen başka bir bağımsız denetçi kullanılacak.

## 20. Değiştirilemez temel kural

Denetçi mevcut kodun doğru olduğunu da yanlış olduğunu da peşinen varsaymayacak.

Kodun çalışıyor görünmesi yeterli kabul edilmeyecek. Teknik doğruluk, veri bütünlüğü, sürdürülebilirlik, güvenlik ve performans ayrı ayrı değerlendirilecek.

**Denetçi kendi uzmanlık alanındaki bir eksikliği başka bir denetçinin sorumluluğunda olduğu gerekçesiyle bırakamayacak.**

---

## Üç ek güvence

V1'de yaşadığımız deneyimlerden dolayı bu üç konuyu da özellikle önemsiyorum.

### 1. Erken bildirim

Denetçi kritik bir eksiklik tespit ettiğinde raporun sonunu beklemeden bize bildirecek.

### 2. Denetçinin de denetlenmesi

Denetçinin teslim ettiği kayıtların eksiksizliğini ben ayrıca kontrol edeceğim. Soru sayıları, cevap durumları, dosya referansları ve bulgu bağlantıları karşılaştırılacak.

### 3. Bitiş çizgisinin korunması

Her denetçinin başlangıç kapsamı önceden sabitlenecek. Sonradan bulunan bağımsız geliştirme fırsatları mevcut çalışmanın bitiş koşullarını kendiliğinden değiştirmeyecek.
