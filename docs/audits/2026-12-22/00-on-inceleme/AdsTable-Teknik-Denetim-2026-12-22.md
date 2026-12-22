# AdsTable teknik durum tespiti

22 Aralık 2026 · Sekiz inceleme alanı · Dört ana görüş ve bir kapasite doğrulaması

**Devir kararı.** Dört ana denetçi de kodu koruyarak devam etmeyi öneriyor. Veri mimarisi denetçisi rapor ve teslim bağlantılarında orta-büyük ölçekli düzenleme öngörüyor. Performans denetçisinin olumlu görüşü kontrollü pilotla sınırlı. Hiçbiri geniş üretim kullanımına hazır olunduğu sonucuna varmadı.

**Tekrar işin nedeni.** Rapor kuralları aynı fonksiyonda toplanıyor. Bazı ortak SQL alanları farklı okuyuculara ayrı ayrı taşınıyor. Provalarda yapılan kontrollerin bir bölümü standart testlerden otomatik çağrılmıyor. Bir aşamanın başarılı olması sonraki aşamanın da doğru çalıştığını göstermiyor.

**Karar için ilk kontrol.** Tek bir normal çapraz satışın, aynı kod ve SQL sürümünde kaynaktan rapora kadar hangi adımlarda gerçekten sınandığını gösterin. Satır, ara toplam ve dip toplam beklentilerini aynı senaryoyla yeniden çalıştırılabilir tutun. Mağaza sayısını artırmadan önce Google eşleme sınırını ve zamanlanmış işlerin kapasitesini ölçün.

**Yöntem ve sınır.** Bu bölüm denetçi görüşlerinin editoryal özetidir. Ardından ayrı bağlamlarda çalışan yapay zekâ denetçilerinin kendi görüşleri yer alıyor. Denetçiler sohbet geçmişini ve birbirlerinin raporlarını almadı. İnceleme seçili kaynaklar, yapılandırma, test tanımları ve Git geçmişine dayanıyor. Harici şirket denetimi, tam güvenlik incelemesi, OAuth incelemesi, canlı Supabase şema karşılaştırması, yük testi veya Shopify ekran kabulü yapılmadı.

**Sürüm kaydı.** Koordinasyon sırasında GitHub main ve yerel origin/main aynı commit olarak doğrulandı (`39fc8e39`). Yerel `codex/eo07a-product-funnel` dalı `8c20cbab` sürümünde. Ek altı C3 dosyası çalışma kopyasında değişmiş veya yeni. Bu yerel değişiklikler için yayında oldukları varsayılmadı. Dosya ve satır referansları denetim anına aittir.

---

## 6 ve 8 — Test güvencesi ve geliştirme yöntemi

**Devir kararı — Mevcut kodla devam ederim.** Önce rapor doğrulamasını tekrarlanabilir hâle getirir, teslim sürecini toparlardım. İncelediğim kanıtlar tüm uygulamayı yeniden yazmayı gerektirmiyor. Ancak mevcut testlerin başarılı olması, mağaza sahibinin doğru raporu gördüğünü kanıtlamaya yetmiyor.

### Yüksek önem — Ayrıntılı kontrollerin bir bölümü standart test çalıştırmasına bağlı görünmüyor

`package.json:13` yalnız `tests/*.test.js` dosyalarını otomatik seçiyor. HEAD’de bu kalıba uyan 255 dosya var. `.github/workflows/repository-governance.yml:34–49` bağımlılık kilidini, anayasa kontrollerini, testleri, tip denetimini ve derlemeyi çalıştırıyor. Bunlar değerli kontroller.

Örneğin `tests/shopify-contribution-draft.test.js:16–45` aynı başlığa sahip iki ürünün kimliklerini ve alışveriş yönünü iki rapor seviyesinde doğruluyor. Buna karşılık ayrıntı hücrelerini ve ara toplamları bağımsız beklentilerle karşılaştıran `tests/fixtures/contribution-subtotals.mjs:18–42,55,96` kontrolleri iki ayrı prova dosyasından çağrılıyor. `tests/fixtures/google-contribution-placements.mjs:2–3,143` ve `tests/fixtures/klaviyo-contribution-send-day.mjs:2,318` için HEAD’de standart testlerden veya iş akışlarından çağrı bulamadım.

Böylece daha önce provada yakalanmış bir toplam hatası sonraki değişiklikte geri dönerse standart kontroller bunu kaçırabilir. Gerçekleşmiş bir yanlış toplam saptamadım. İlk önceliğim bu kontrollerin çalıştırılabileceği ortamı açıkça tanımlamak, her değişiklikte uygulanabilir olanları otomatik çalıştırmak ve atlananları görünür kılmak olurdu.

### Yüksek önem — Kapsam kuralı güçlü, tamamlanma kanıtı parçalı

`docs/EXECUTION_PLAN.md:44–52` ve `contracts/a6-eo-implementation-master-v1.json:5459–5489` her sağlayıcı testinin tam kapsam tablosuyla ilişkilendirilmesini ve gerçek ekran kanıtını istiyor. İncelediğim genel CI akışında her senaryonun hangi aşamaya kadar doğrulandığını denetleyen bir adım göremedim.

Git geçmişinde `ce1cef68` ile bir çapraz satış örneği yeniden üretilmiş, `22b2a26a`, `48d51a00` ve `e33f89be` ile ilişkili kurallar art arda ele alınmış. Bu sıra tek başına kusur kanıtı sayılmaz. Ancak her yeni örneğin önceki örneklerle birlikte yeniden doğrulanması kişilerin takibine kalırsa aynı rapor tekrar tekrar açılır. Her senaryoya kalıcı kimlik verip beklenen değerleri, gözlenen aşamayı, çalıştırılan sürümü ve açık kalan ekran kabulünü aynı kayıtta izlerdim.

### Orta önem — Teslim yükü ve bakım maliyeti

Yerel `origin/main` `39fc8e39` ile görev HEAD’i `8c20cbab` arasında 28 commit, 118 dosya ve 11.978 ek satır var. Görev dalının upstream’i yok. Çalışma kopyasında ayrıca dört değiştirilmiş ve iki izlenmeyen dosya var. Bu geniş fark, bir gerilemenin kaynağını ayırmayı zorlaştırır. `AGENTS.md:107–115` teslim koşulları açısından paket kapanmış sayılamaz. Uzak durum doğrulanmadı.

Küçük bir bakım örneği de `tests/a6-docs-01-turkish-standardization.test.js:26–30,58–61`. Yeni plan belgesi eklenince hem liste hem sabit belge sayısı değişmiş. Tarihsel envanter kontrolünü koruyup tekrar eden sayımı türetirdim.

**Sınır** — İnceleme yerel ve statikti. Test, CI, veri tabanı veya canlı ekran çalıştırmadım. GitHub’daki zorunlu kontrolleri, uzak teslimi ve fiilî test sonuçlarını doğrulamadım.

---

## Mimari, kod kalitesi ve teknik borç

**Devir kararı — Mevcut kodla devam ederim.** Raporlama katmanında orta ölçekli, aşamalı bir düzenleme için bütçe ayırırım. Baştan yazımı gerektiren bir bulgu görmedim. En büyük maliyet, yeni bir rapor kuralının mevcut diğer raporları nasıl etkilediğini yeniden araştırmak.

### 1. Yüksek öncelik — Farklı kararlar aynı fonksiyonda toplanıyor

`app/lib/reporting/shopify-report-row.server.js:198–210` üç ayrı kullanım biçimini ortak `projectRows` fonksiyonuna yönlendiriyor. Bu fonksiyon taslak ve yayın ayrımını, Google’a özgü koşulları, Klaviyo etiket ve tarihlerini, çapraz satışın iki yönünü ve çıktı biçimini birlikte yönetiyor (`:242–276, 300–309, 329–375`).

Yerel `origin/main` ile görev dalı arasındaki 28 commit’in 10’u bu dosyaya dokunmuş. Dosya 241 satırdan 376’ya çıkmış. Geçmişte ayrı ayrı ele alınan kararlar arasında PMax yerleşimleri, Klaviyo gönderim tarihi, TRY yuvarlama ve USD desteği var. Bunların her birini geçmiş bir hata olarak saymak yanlış olur. **Tekrar işin somut göstergesi, birbirinden farklı kararların sürekli aynı kodu değiştirmesi.**

Bu yapı sürerse örneğin Google’a özgü bir düzeltmede diğer sağlayıcıların ve yayın biçimlerinin etkilenmediğini yeniden göstermek gerekecek. Önce ortak satır hesaplamasını sağlayıcı kararlarından ve çıktı biçiminden ayırırım. Mevcut çıktıları koruyarak küçük adımlarla ilerlerim.

### 2. Yüksek öncelik — Tür denetiminin kapsadığı alan dar

`tsconfig.json:2–6` sıkı TypeScript denetimini etkinleştiriyor. `package.json:16` tür kontrolü için `tsc --noEmit` çağırıyor. Ancak yapılandırma JavaScript gövdelerini denetlemiyor. Görev dalında `app` altındaki 374 dosyanın 282’si JavaScript. Raporlamada 31 JavaScript dosyasına karşılık üç `.d.ts` bildirim dosyası var. Bu durum ana dalda da mevcut, orada 274 JavaScript dosyası bulunuyor.

Örneğin `conversion-metrics.server.js:5–8` ile `shopify-report-row.server.js:86–89` aynı isimli `channelIdentity` fonksiyonlarında farklı kapsam ve dönüş biçimleri kullanıyor. Fark amaçlı olabilir. Yeni ekibin hangi bağlamda hangisinin geçerli olduğunu çağrı noktalarından çıkarması gerekiyor. Önce bu sınırları açıkça adlandırır, rapor girdi ve çıktılarını denetlenebilir türlerle tanımlarım. Tüm uygulamayı tek seferde dönüştürmem.

### 3. Orta öncelik — Hesaplama iki yerde ifade ediliyor

`conversion-metrics.server.js:27–40` oranları altı basamak hassasiyetle hesaplıyor ve sıfır paydada sonuç üretmiyor. `shopify-conversions-draft-templates.js:12–16` CPC ve ROAS hesaplarını rapor sorgusuna da yazıyor. Aynı dosyanın `:25–26` satırları Shopify tarafında doğrulanacak koşulları açıkça belirtiyor. Farklı sonuç gözlemlemedim. İki taraf için aynı örnekleri, yuvarlama beklentilerini ve kabul ölçütlerini birlikte sürdürürüm.

**Korunacak güçlü yönler** arasında eksik değerin sıfıra dönüşmesini önleyen toplama (`conversion-metrics.server.js:3, 21–25`), açık alan doğrulaması (`shopify-initial-report-schema.server.js:47–60`) ve sağlayıcı, yenileme, raporlama modüllerinin ayrı dizinlerde örgütlenmesi var.

**Kapsam ve sınırlar** — Yerel `origin/main` `39fc8e39`, görev dalı `HEAD` `8c20cbab`. Dört değiştirilmiş ve iki izlenmeyen dosya ayrı tutuldu. Bulgular ağırlıkla raporlama kodu ve uygulama envanterine dayanıyor. Uzak güncellik, OAuth akışı, canlı sonuçlar, testler, CI ve veritabanı doğrulanmadı. Bu incelemeden üretime hazır olma kararı çıkarılamaz.

---

## 3. Veri mimarisi ve 4. Veritabanı

**Devir kararı — Mevcut kodla devam ederdim.** Kaynak saklama ve Dataset katmanlarını korur, rapor üretimi ile teslim arasındaki sözleşmeleri ve SQL sürüm yönetimini öncelikli olarak yeniden düzenlerdim. Müdahale orta-büyük ölçekli. Mevcut kanıtlar veritabanının baştan kurulmasını gerektirmiyor. Canlı rapor doğruluğunu da kanıtlamıyor.

**İncelenen sürümler.** Yerel `origin/main` kaydı `39fc8e39`, görev dalı `HEAD` değeri `8c20cbab`. Aralarında 118 dosya değişmiş ve 16 SQL migration eklenmiş. Çalışma kopyasında ayrıca dört değiştirilmiş, iki izlenmeyen dosya var. Aşağıdaki Google çapraz satış düzeltmesi bu son grupta. Uzak GitHub veya kurulu şema doğrulanmadı.

### Yüksek öncelikli bulgular

**1. Google çapraz satış düzeltmesi eski şemayla sessizce etkisiz kalabilir.** Çalışma kopyasındaki `app/lib/reporting/google-product-conversions.server.js:44–78`, reklamı gösterilen ürünle satılan ürün farklıysa satılan ürünün tekil yerleşimini arıyor. `native_advertised_product_id` eksikse mevcut satırı olduğu gibi döndürüyor. Bu alanı Conversions okuyucusuna ekleyen `supabase/migrations/20261222200000_eo07a_google_conversion_advertised_id.sql:10–26` henüz izlenmiyor. Yeni uygulama eski SQL ile çalışırsa PMax ve Shopping’de satış eski kanalda kalabilir. Gerçek mağazada yanlış değer gözlenmedi. Alanın sonuç şemasında bulunmasını zorunlu kılar, alanın mevcut olup değerinin boş gelmesini ayrı işlerdim.

**2. Shopify gönderimi yarıda kalırsa sonraki satırlar bekleyebilir.** `app/lib/reporting/shopify-initial-report-dispatch.server.js:90–115` gönderimden önce satırı ayırıyor. İşlem kesilir veya gönderim sonucu kaydedilemezse aynı satıra tekrar gelindiğinde `prior_delivery_incomplete` ile duruyor. Bu kontrol mükerrer gönderimi önlüyor. Ancak ilgili görünümün kalan satırları da ulaşmayabilir. `app/lib/refresh/closed-dataset-delivery.server.js:4–12` ayrıntıyı `unconfirmed` durumuna indiriyor. Önceliğim bekleyen satırları ve nedenlerini görünür kılmak, belirsiz teslimi yeniden veri toplamadan ve otomatik tekrar göndermeden uzlaştırmak olurdu.

**3. Shopify’a ulaşma ile Analizler’de görünme ayrı ölçülmeli.** `supabase/migrations/20261130193237_eo06e_shopify_report_delivery_ledger.sql:32–35,125–128` HTTP 202 kabulünü ve görünürlük kanıtını ayırıyor. `app/lib/reporting/shopify-initial-report-snapshot-writer.server.js:69–80` ise gönderilen satır sayılarını doğrulayınca başarı döndürüyor. Boş görünüm de bu kontrolü geçebiliyor. Kullanıcıya gösterilecek tamamlanma durumunda beklenen satır yokluğu, gönderim kabulü ve gerçek rapor görünürlüğü ayrı gösterilmeli.

### Tekrar işin nedeni

Görev dalındaki 16 yeni migration’ın 12’si mevcut fonksiyon tanımını `pg_get_functiondef` ile okuyor. Örneğin `20261220140000_eo07a_product_funnel.sql:10–49` Conversions okuyucusundan ayrı Funnel fonksiyonu türetiyor. `20261222180000_eo07a_klaviyo_email_click_day.sql:8–51` daha sonra Conversions metnini değiştiriyor. Metin eşleşmesi bozulunca işlemin durması olumlu. Ancak ortak bir düzeltmenin hangi okuyuculara taşınacağı her seferinde yeniden araştırılıyor. Ortak alanları sürümlü bir SQL arayüzünde toplar, rapora özgü tarih ve satış kurallarını ayrı tutardım. Temiz kurulum ile önceki sürümden yükseltmenin aynı sonuç şemasına ulaştığını doğrulardım.

**Korunacak kontroller.** `app/lib/database/dataset-reconciliation.server.js:204–225,287–290,318–339` tüketim makbuzunu, geri okumayı, sahipliği ve iş kapanışını denetliyor. Teslim hatası kapanmış kaynak işini tekrar açmıyor. Bu ayrım devir açısından değerli.

İnceleme yerel ve statiktir. Test, CI, F01, veritabanı, sağlayıcı ve Shopify Analizler ekranı çalıştırılmadı. Bulgular gerçekleşmiş veri kaybı veya mükerrer satış tespiti değildir.

---

## 5. Performans, ölçeklenebilirlik ve işletim

**Devralma kararı.** Mevcut kodla kontrollü pilotu sürdürürdüm. Geniş müşteri kabulünden önce Google ürün işleme sınırını ve zamanlanmış yenilemenin kapasitesini ele alırdım. İlk somut sınır tek bir mağazada bile görülebilir.

**Yüksek öncelik — Google ürün sayısı ve işlem maliyeti.** PMax ve Shopping için kayıtlı Merchant verisi işlendiğinde aynı ürün performans, satılan ve reklamı yapılan ürün rollerinde ayrı hedefler oluşturuyor. 200 hedef aşılınca işlem duruyor. Örneğin üç rolde de eşleşen 67 farklı ürün 201 hedef eder. Hazırlama ve kayıt hataları aynı `validation_failed_after_request` sonucuna dönüşüyor. Bu durumda günlük Dataset aktarımına ulaşılamıyor. Kullanıcı güncel raporu alamayabilir ve işletim ekibi dış sonuçtan hangi sınırın aşıldığını ayırt edemez (`app/lib/refresh/google-daily-product-identity.server.js:29–49`, `google-raw-server.server.js:150–164`).

200 sınırı yerel `origin/main` sürümünde de vardı (`google-daily-product-identity.server.js:27`). HEAD hedefleri kaynak satırlarından çıkarıyor. Kimlik kontrolleri ve hedef kayıtları sırayla yürütülüyor. Her hedef için bütün Google verisi yeniden işlenip taranıyor ve eşleme tekrar okunuyor. Satır ve hedef sayısı birlikte büyüdüğünde işlem maliyeti çarpılarak artıyor (`google-daily-product-identity.server.js:74–76,114–117`, `app/lib/database/google-report-product-registration.server.js:29–39,66`). Tekrar işin nedeni, ortak verinin hazırlanmasıyla hedef başına güncellik doğrulamasının aynı işlemde tekrarlanması. Önceliğim ortak veriyi bir kez hazırlayıp indekslemek, güncellik kontrollerini korumak ve büyük işleri güvenle devam ettirilebilir parçalara ayırmak olurdu.

**Yüksek öncelik — mağaza sayısı ve güncellik.** Cron girişinde HTTP 200 `queue_checked` yalnızca kuyruk kontrolünü doğrulayabiliyor. Bu giriş bilinçli olarak yenileme başlatmıyor (`app/lib/refresh/queue-cron-entry.server.js:40–49`). İş verilen ayrı yolda adaylar sırayla planlanıyor, kalan liste her tur yeniden sıralanıyor ve çağrı başına en fazla bir iş seçiliyor (`preflight-bridge.server.js:34–72`, `admission-policy.server.js:169–178,213`). Dataset yazımları süreç içinde sıraya giriyor ve beklerken süreleri dolabiliyor (`dataset-write-queue.server.js:12–31,58–65`). Saatlik gelen iş tamamlanabileni aşarsa gecikme birikir.

**Olumlu kontroller ve kabul ölçütü.** Kaynak bütçeleri, mağazalar arasında sıra gözetimi, çağrı öncesi süre kontrolü, belirsiz sonuçların ayrı tutulması ve güncellik alarmı kuralları mevcut (`chunk-worker.server.js:65–99`, `observability.server.js:150–157`). Devralırken mağaza başına son doğrulanmış rapor yaşını, kuyrukta beklemeyi, süre aşımını ve saatte tamamlanan işi ölçerdim.

İnceleme statiktir. Yerel `origin/main` `39fc8e39`, HEAD `8c20cbab` ve 28 commit ileride. Çalışma kopyasındaki ek değişiklikler belirtilen bulgu dosyalarını değiştirmiyor. Canlı arıza, alarm teslimi ve desteklenebilir mağaza sayısı doğrulanmadı.

---

## Ek — Google kapasite sınırının ikinci denetçi tarafından kontrolü

**200 sınırı günlük benzersiz rol × teklif kimliği çiftlerine uygulanıyor.** Aynı teklif PMax ve Shopping’de aynı rolde tekrarlanınca bir kez sayılıyor. Performans, satılan ve reklamı yapılan rolleri ayrı sayılıyor. Örneğin 150 performans teklifi ve bunlardan 26’sının hem satılan hem reklamı yapılan olarak görünmesi 202 hedef üretir. Mevcut eşlemeler kontrol edilmeden işlem durur. Merchant kaydı saklanmış olsa da o günün Google Dataset aktarımı başlamaz. Katalogda bulunmayan geçerli bağlamlı teklifler sayılmaz. [Hedef seçimi](../../../../app/lib/refresh/google-daily-product-identity.server.js#L29) · [Durdurma](../../../../app/lib/refresh/google-raw-server.server.js#L139)

Yerel `origin/main` (`39fc8e3`) zaten 200 sınırını isteğe bağlı, dışarıdan seçilen hedeflere uyguluyordu. Dalda (`8c20cba`) Merchant kaydı varsa hedefleri sistem belirliyor. Ayrıca 1 ana + 199 ek eksik kimlik planı sınırı var. Bunlar uygulama tercihleri. [Plan sınırı](../../../../app/lib/refresh/google-source-mapping-flow.server.js#L21)

**Katalog için daha erken ayrı bir sınır var.** Merchant paketi bölünmüyor. 1.000 kayıt bütçesine sayfalar ve satır referansları dahil. Tek Merchant bağlantısı, önce/sonra iki bağlantı satırı ve tek ürün sayfasıyla en fazla 995 teklif sığar. Daha düşük ayarlar, bayt sınırı ve tüm sorguların 2.000 satırlık toplam bütçesi bunu azaltabilir. [Plan](../../../../app/lib/refresh/google-raw-dataset-plan.server.js#L16) · [Paket](../../../../app/lib/database/google-dataset-source-store.server.js#L7) · [Sayaç](../../../../app/lib/database/source-evidence-store.server.js#L163)

Eksik kimlik varsa Merchant görüntüsü tüm eksikler için bir kez daha okunuyor, Shopify kontrolü eksiklerle sınırlı. Kayıt sırasında her rol için tüm izdüşüm tekrar hesaplanıyor ve eşleme yeniden okunuyor. Güncel kanıt ve rol bazlı onay gerekli, tam taramanın tekrarı optimizasyon adayı. [İkinci okuma](../../../../app/lib/providers/google-identity-collection.server.js#L65) · [Kayıt](../../../../app/lib/database/google-report-product-registration.server.js#L31)

Bu statik inceleme gerçek mağazalarda görülme sıklığını veya canlı dağıtımı kanıtlamıyor. Ağ, test, DB ve değişiklik yapılmadı.
