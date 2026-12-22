# 04 · Test güvencesi ve geliştirme yöntemi

AdsTable · Denetçi önerisi · quality_review
Kaynak çalışma sürümü `8c20cbab` ve yerel çalışma kopyası. Bu belge uygulama onayı veya denetim sonucu değildir.

## Denetçinin yanıtı

Fırat, ilk olarak daha önce doğruladığımız bir raporun sonraki geliştirmelerde bozulduğunu otomatik olarak anlayabileceğimiz bir düzen kurardım. Bunu tek geliştiriciyle, mevcut testleri kullanarak yapardım.

## Neden aynı işi yeniden açıyoruz?

Google çapraz satış örneğini ele alalım. Git geçmişinde `ce1cef68` ile bir senaryo yeniden üretilmiş, ardından üç ayrı commit ile ilişkili kurallar ele alınmış.

Ayrıca Google ve Klaviyo Contribution raporlarının hücrelerini ve ara toplamlarını karşılaştıran kontroller yazılmış. Ancak bunların standart test çalıştırmasına bağlandığını doğrulayamadım.

Dolayısıyla bir senaryoyu bugün doğru çalıştırmış olabiliriz. Yarın başka bir hesaplama değiştiğinde aynı senaryonun hâlâ doğru olduğunu otomatik olarak öğrenemeyebiliriz. Bu, yeniden iş doğurabilecek somut bir süreç açığı. Geçmişteki her düzeltmenin bu nedenle yapıldığını söyleyemem.

## Nasıl yapardım?

### 1. Doğru kabul edilmiş sonucu sabitlerdim

İlk olarak mevcut Google çapraz satış örneğini ve Contribution kontrollerini ele alırdım. Kaynak ürün, satılan ürün, satış yönü, adetler, Product ve Channel satırları, ara toplamlar ve dip toplam için onaylanmış beklentileri kaydederdim.

Beklenen sonucu hesaplamayı yapan koddan bağımsız tutardım.

**Kabul:** Başka bir denetçi aynı girdiden beklenen sonucu bağımsız olarak açıklayabiliyor.

**Durma:** Beklenen değer tartışmalıysa veya ürün kararı eksikse hesaplama değiştirilmez. Önce sana somut karar sorusu getirilir.

### 2. Mevcut provayı kalıcı regresyon testine dönüştürürdüm

Mevcut `contribution-subtotals.mjs` ve `contribution-draft-checks.mjs` kontrollerini korurdum. Bunları çalıştıran senaryoları uygun otomatik test akışına bağlardım.

| Kontrol | Ne zaman çalışacak? |
|---|---|
| Bağımsız hesaplama ve satır kontrolleri | Her kod değişikliğinde |
| Veri tabanı gerektiren bütünleşme kontrolleri | Yetkili, izole test ortamında ilgili değişikliklerde |
| Shopify gönderimi ve gerçek rapor ekranı | Ayrı yetkili kabul aşamasında |

**Kabul:** Denetçi temiz bir çalışma kopyasında aynı sürüm için testi tekrarlayabiliyor. Çalışan senaryoların adları ve sonuçları görülebiliyor. Mevcut bir hatanın düzeltme öncesi ve sonrası sürümleri varsa testin farkı yakaladığı gösteriliyor.

**Durma:** Test çalışmıyorsa, sessizce atlanıyorsa veya gerekli ortam bulunmuyorsa ilgili doğrulama açık kalır. Sonucu geçirmek için veri ya da beklenti değiştirilmez.

### 3. Sana tek bir kapsam tablosu sunardım

Mevcut anayasanın istediği kapsam tablosunu takip aracı olarak kullanırdım. Yeni bir belge sistemi kurmazdım.

Örneğin aşağıdaki tablo yalnız gösterim örneğidir.

| Senaryo | Hesaplama | Dataset | Gönderim | Shopify ekranı |
|---|---|---|---|---|
| Google PMax çapraz satış | Geçti | Geçti | Açık | Açık |
| Google Shopping çapraz satış | Geçti | Açık | Açık | Açık |
| Klaviyo Flow | Açık | Açık | Açık | Açık |

Her hücrede sürüm, beklenen sonuç, gözlenen sonuç ve kanıt bağlantısı bulunurdu. Zorunlu tam kapsam tablosu korunurdu.

**Kabul:** Sen veya başka bir denetçi hangi işin gerçekten doğrulandığını tek bakışta görebiliyor.

**Durma:** Beklenen veri herhangi bir aşamada eksik veya hatalıysa mevcut kurala göre derhal sana bildirilir. Görülmeyen ekran geçmiş sayılmaz.

### 4. Teslimi küçük ve doğrulanabilir parçalara bölerdim

İncelediğim görev dalında 28 commit ve 118 değişmiş dosya vardı. Bundan sonraki işleri mümkün olduğunca tek ürün davranışı etrafında teslim ederdim.

Örneğin Google çapraz satış düzeltmesinin tesliminde yalnız ilgili değişiklikler, regresyon testleri, zorunlu sözleşme kayıtları ve kanıtlar bulunurdu.

**Kabul:** Aynı commit üzerinde zorunlu CI başarılı, kapsam farkı incelenmiş, uzak içerik doğrulanmış ve yerel envanter tamamlanmış. Merge için ayrıca senin onayın alınmış.

**Durma:** İlgisiz değişiklik, eksik kanıt veya başarısız kontrol varsa paket kapanmaz.

## Yeni bir öneri mevcut işi nasıl değiştirmeyecek?

İş başlangıcında onayladığın kabul koşullarını sabitlerdim. Sonradan gelen her öneriyi şu şekilde sınıflandırırdım.

| Durum | Karar |
|---|---|
| Onaylanmış davranış bozulmuş | Zorunlu düzeltme |
| Zorunlu doğrulama eksik | Açık kalan doğrulama tamamlanır |
| Yeni özellik veya farklı hesaplama önerisi | Ayrı iş, senin kararını bekler |
| Kodun daha şık veya hızlı yazılabileceği önerisi | Opsiyonel iyileştirme |

Bir denetçinin yeni fikri, mevcut kabul kriterlerini kendiliğinden değiştiremez. Kapanmış işin yeniden açılması için somut bir ihlal, eksik zorunlu kanıt veya senin onayladığın yeni kapsam gerekir.

## Önceliğim

**Zorunlu:** Mevcut ayrıntılı kontrolleri tekrarlanabilir hâle getirmek, kapsam tablosunu test sonuçlarına bağlamak ve teslimi doğrulanabilir parçalara ayırmak.

**Opsiyonel:** Yeni test altyapısı, özel takip paneli, kapsamlı refactor ve belge envanterindeki sabit sayıların sadeleştirilmesi. Bunları ilk aşamada yapmazdım.

İlk müdahalenin başarısını Google çapraz satış örneğiyle ölçerdim. Başka bir denetçi aynı sürümü alıp aynı kontrolleri tekrarlayabiliyor ve açık kalan aşamaları görebiliyorsa yöntem çalışıyor demektir.

Bu bir uygulama önerisidir. Mevcut inceleme, hangi prova dosyalarının hangi ortam bağımlılıklarına sahip olduğunu bütünüyle doğrulamaya yetmiyor. Uygulama öncesinde bu bağımlılıklar ve gerekli izinler netleştirilmeli. Canlı sağlayıcı, veri tabanı, Shopify gönderimi, korunan akışlar ve merge için mevcut onay sınırları devam eder.
