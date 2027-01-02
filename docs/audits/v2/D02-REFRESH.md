# D02 · Sınırlar ve kısıtlamalar · D01’den devralınan açık konular

24 Aralık 2026 · [D01 A grubu](D01-A-DURUM.md) · [PR #529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529)

Kapsam Shopify Products ile başlayan akış dahil Meta, Google Ads ve Klaviyo’nun ortak refresh işleyişidir. İlk iki kayıt A grubundan, [üçüncü kayıt](#kota) C07.42’den devredildi. D01’de süre veya kilit davranışı değiştirilmeyecek.

## 1. Yetki ve kota kontrollerinin toplam süresi

Yerel PostgreSQL 17.11, 23 Aralık iş günü, sentetik boş faaliyet günü. Süreler yalnız kaynak okuyucusundaki `operations.load_refresh_quota_context` çağrıları toplamıdır. Aynı çalışmadaki koordinatörün 9 çağrısı ayrıca 16.167 ms sürdü.

| Sağlayıcı | Sentetik API isteği | Kontrol | Toplam ms | Yeni ham paket |
|---|---:|---:|---:|---|
| Meta | 3 | 17 | 41.769 | Hesap ve ürün performansı |
| Google Ads | 5 | 25 | 56.409 | Yok |
| Klaviyo | 6 | 27 | 67.557 | Yalnız yapılandırma |

İstek sayıları Shopify Partner çağrılarını içermez. Üç sağlayıcı da başladı. Yalnız Meta ham kaydı tamamladı. Bu ölçüm canlı performansı veya iki kesintinin tek nedenini kanıtlamaz.

D02, çağrı zincirinde tekrarlanan sorguları, izin ve hesap değişikliğinin ne zaman kontrol edildiğini, sağlayıcı beklemelerini ve kalan süreyi ayrı ölçsün. Mevcut yetki korumalarını sürdürerek üç sağlayıcının gerekli paketleri aynı provada yazdığını doğrulasın. Süre veya kota artışı kararı alınmadı.

<a id="klaviyo-e015"></a>

### Klaviyo · İlk kabul sorgusunda zaman aşımı · Açık

25 Aralık 2026 · [D01 E01.5](D01-E01-5/README.md) · 8af81c5f. İlk boş veritabanında `operations.read_refresh_preflight_snapshot` sorgusu 5 saniyelik sınırda SQLSTATE 57014 ile durdu. Sonuç `admission_unconfirmed` oldu. Klaviyo veya Shopify çağrısı, ham paket ve Dataset yazımı yok. Aynı girdiler ve süre sınırlarıyla ayrı boş klonda iş 95,553 saniyede tamamlandı. 3 paket ve 20 satır doğrulandı. Klaviyo toplam iş sınırı 150 saniye. İlk hatanın kök nedeni belirlenmedi.

D02’de ilk sorguyu aynı koşullarda tekrarla. Bağlantı, kilit beklemesi ve sorgu çalışma sürelerini ayır. Nedeni ölçümle göster ve müdahale sonrasında boş veritabanında ilk denemenin süresini doğrula. Başlatma doğrulanamazsa dış çağrı veya veri yazımı yapılmadığını da koru. İkinci koşum ilk hatayı kapatmaz. D01 kapsamında süreler değişmedi.

## 2. Sonucu bilinmeyen işin güvenli kapatılması

2 Ocak 2027 · [Ortak duruş doğrulamasındaki iki bulgu kapandı](README.md#y01-ortak-durus). Duruşun doğrulanamadığı ve kapasitenin serbest bırakıldığı durumlar ayrı kaydedildi. Bu kayıt tek başına ikinci bir iş başlatma yetkisi vermez.

Google Ads ve Klaviyo için durdurma kaydı `request_outcome_unknown / uncertain`, iş emri ise `running` kaldı. Aynı mağazada Products kaldırma kontrolü `busy` döndürdü. Başka günlerde aynı hesabın çalışması ve ortak kapasite üzerindeki etki ayrıca ölçülmeli.

- `20261020100851_eo05a_refresh_stop_records.sql` içindeki `record_refresh_work_stop` belirsiz işi açık tutuyor. `resolve_refresh_work_stop` yalnız uygun blocked ve paused kayıtlarını çözebiliyor.
- `20261020184556_eo05a_refresh_interrupted_work.sql` içindeki `review_refresh_interrupted_work` zaten bekletilen hesapları atlıyor. Beklemek tek başına kilidi çözmüyor.
- `20261224094000_d01_products_refresh_interlock.sql` içindeki `shopify.products_interlock` çalışan iş, yayın rezervasyonu veya aktif gönderim varsa kaldırmayı engelliyor.

D02, eski işlemin artık yazamayacağı nasıl doğrulanır ve saklanan paketlerle nasıl devam edilir sorularını yanıtlasın. Aktif iş korunmalı. Güvenli duruş doğrulandığında kapasite ve Products kilidi gereksiz yere tutulmamalı. Eksik gün tamamlanmış sayılmamalı, aynı kayıt ikinci kez yazılmamalı. Üç sağlayıcıda ve normal zamanlanmış akışta kontrol edilsin. Sadece saat geçtiği için kilit kaldırılmasın.

**Meta · 27 Aralık 2026 · [F02.8](D01-F-V1-SONUCLAR.md).** Insights HTTP 503 yanıtı alındı. Bağlantı korundu, kayıt request_outcome_unknown / uncertain, iş running kaldı. Aynı kontrol kapsamında yanıt alınan geçici hata ile cevapsız isteği ayırın. Güvenli kapanışı ve sonraki işin davranışını doğrulayın. F02.9 HTTP 429 ise paused oldu.

**Google Ads · 27 Aralık 2026 · [F02.15](D01-F-V1-SONUCLAR.md).** 503 yanıtından sonra Connected korundu ancak iş running, durma kaydı uncertain kaldı. Hata kalkınca yeni iş Google’a ulaşmadan authority_required döndü. Bu madde kapsamında 503 ile yanıtsız isteği ayırın. Hem işin güvenli kapanışını hem de rejected kalan ilgili kota işleminin sonraki çalışmaya etkisini doğrulayın. Diğer engelleri ve harcanmış kotayı koruyun.

**Klaviyo · 27 Aralık 2026 · [F02.21 ve F02.25](D01-F-V1-SONUCLAR.md).** 503 sonrasında bağlantı korundu. Günlük iş running ve kuyruk held kaldı. Hata kalkınca yeni deneme dış istek yapamadı. Bu madde kapsamında 503 alan işi güvenle kapatmayı ve sonraki işin kullanıcı müdahalesi olmadan tamamlanmasını doğrulayın. Diğer engelleri ve harcanmış kotayı koruyun.

**F02.25 · 27 Aralık 2026 · [Günlük tekrar](D01-F-V1-SONUCLAR.md).** Meta dahil üç sağlayıcıda da 503 kaldırıldıktan sonra aynı hesap ve günün yeni denemesi dış istekten önce authority_required ile durdu. Ortak kabul ölçütü üçünde de bağlantıyı yenilemeden ve elle kilit kaldırmadan tek Dataset yazımı, doğrulanmış geri okuma ve tamamlanan iş emridir.

## İlk iki kaydın ölçüm sınırı

Yerel çalıştırıcı 1dda6b2d, önceki günlük kontrol kayıtları 2318f278 ve b4abbdbc. Kanıtlar `D01-exec/D01-A09-start-1798112348055-ordered/` içindeki `full.mjs`, `check-final.cjs` ve `A09-local.txt`. Dış ağ kapalıydı. Yerel rol sırası kullanıldı, pg_cron çalıştırılmadı. Deneme kopyasında kullanılmayan readDailyProgress yardımcı yöntemi ve bir tip bildirimi güncel değildi. Sıfırdan Google rol kurulumundaki iki fonksiyon sürümü uyuşmazlığı bu iki bulgudan ayrı ve çözülmedi.

<a id="kota"></a>

## 3. Otomatik kota yönetimi

**25 Aralık 2026 · Açık · Kaynak [D01 C07.42](D01-C-V2.md#c0742).** D01 bağlantının kime ait olduğunu ve eski yetkinin kullanılamadığını doğrular. D02, doğrulanmış bağlantıyı doğru kota kurallarıyla otomatik eşler ve ilk veri çekimini sınar. Bu devir geliştirme veya canlı işlem onayı içermez.

**Google Ads · 27 Aralık 2026 · [F02.16](D01-F-V1-SONUCLAR.md).** 429 sonrasında bağlantı korundu. Yerel kota süresi dolup kuyruk yenilense de paused hesap adaylara dönmedi. Diğer engelleri koruyarak güvenli yeniden başlatma ve durma onayının doğru bildirilmesi açık.

<a id="e084"></a>

### E08.4 · C07.42 ile ortak kabul

[D01 E08.4](D01-E-V2.md#L161) için seçilen Merchant okunabildi ancak günlük iş hazırlanamadı. C07.42 ile aynı koşumda, elle kota kaydı veya rota eklemeden güncel Google Ads bağlantısı, sürümü ve seçilen Merchant ile hazırlığın sonuç verdiğini doğrula. İlk günlük işin aynı hedefi kullandığını göster. İlk kurulum ve yeniden bağlantı kanıtlarını C07.42 ve E08.4 kayıtlarına birlikte işle. Yalnız seçim okuması bu maddeyi kapatmaz.

### C07.42 neden açık?

Yerel entegrasyon tabanı `da5a351a`, üzerine yerel `20261225080000_d01_google_merchant_reconnect.sql` ve `tests/fixtures/google-merchant-reconnect.js`. İzole PostgreSQL 17.11, sentetik Google ve Shopify yanıtları. Bu dosyalar denetim dalına dahil değil.

- İlk provada Reporting Account ve Merchant aynı kaldı. Bağlantı sürümü 3’ten 9’a geçti. Eski seçim kullanılamadı. Yeni yetkiyle kota eşleşmediği için günlük iş `authority_required` ile ilk ürün isteğinden önce durdu.
- Yerel düzeltme sonrasında eski kayıt tek başına kullanılamadı. Prova aracı yeni yetki için doğrulanmış eşlemeyi ayrıca ekledi. Merchant 970000002 için kota hesabı 88 idi. PostgreSQL bağlantıyı bir kez güncelledi, tekrarında ikinci güncelleme olmadı. Simülasyonda 3 ham yazım, 8 Dataset satırı ve gönderim adımına erişim gözlendi. Bu sonuç otomatik kurulumu, gerçek Dataset yazımını veya Shopify teslimini doğrulamaz.
- İlk kurulumdaki kota kayıtları da provada hazırlanıyordu. Gerçek ortamın kayıtları incelenmedi. C07.43 ve C07.44 bu provada çalıştırılmadı.

### Bağlantılar ve tekrar kapsamı

| İlişkili D01 kaydı | D02’de doğrulanacak davranış |
|---|---|
| [Shopify A01–A08](D01-A-V2.md), [A09.17, 20–21, 25–28](D01-A09-V1.md), [G08–G09](D01-G08-G09-V2.md) | İlk kurulumda Partner ve Admin kapsamlarını ayrı kur. Products yokken üç sağlayıcının çekimi durur. İzin geri geldiğinde yalnız eksik işleri başlat. Yeniden kurulumda eski yetkileri veya işleri taşıma. G05 gibi yalnız dünü yeni kurulumla işle. |
| [Meta B1](D01-B1-Meta-V2.md) B04, B07–B10 ve [C01–C04](D01-C-V2.md) | İlk bağlantı, Reporting Account değişimi, kesme ve yeniden bağlantıda doğru reklam hesabını ve ortak kullanım kapsamını doğrula. |
| [Google B2](D01-B2-Google-V3.md) B04, B07–B10 ve [C05–C08](D01-C-V2.md) | Google Ads projesi, müşteri, seçilen Merchant ve kotayı tüketen hesabı ayrı doğrula. Otomatik token yenilemesini kullanıcı yeniden bağlantısından ayrı sına. |
| [Google C07.20–44](D01-C-V2.md#c0742) | Hesap ve Merchant değişimi, yarım kalan seçim, süren iş ve geçmiş eşlemeleri koru. C07.40–41’de seçilmeyen veya kesilmiş hedefe ürün isteği gitmesin. C07.42’de aynı hedef yeniden doğrulansın. C07.43’te erişilemeyen hedef, C07.44’te eski hesap taşınmasın. |
| [Klaviyo B3](D01-B3-Klaviyo-V2.md) B04, B06–B10 ve [C09–C12](D01-C-V2.md) | İlk bağlantı, yeniden bağlantı ve Estimated Spend değişiminde güncel sürümü doğrula. Maliyet değişimi veri çekimini kesmesin, tüketimi sıfırlamasın. |
| Üç sağlayıcıda B10.8 ve Shopify A09.25–28 | G04 ile silme tamamlandıktan sonra Meta, Google Ads ve Klaviyo ayrı ayrı yeni kurulum sayılır. Aynı gün aynı hesapla dönülse bile yalnız dün işlenir. Önceki bağlantının Shopify gönderimi araştırılmaz. Yeni bağlantıdaki aynı işin teknik tekrarı önlenir. Products geri dönüşünde yalnız eksik dünü tamamla. Ara günleri doldurma. |

**Meta Settings · F02.23 · 27 Aralık 2026.** Bağlı identity_v1 hesabının her Settings açılışında yaptığı debug_token çağrısının kota ve süre etkisini refresh çağrılarından ayrı ölçün. Mevcut doğrulama korunur. Değişiklik önerilirse F02.5 geçersiz token ve F02.7 eksik izin adının Settings açılışında gösterilmesi ile F02.8–9 geçici hata ve kota davranışlarını birlikte doğrulayın.

### D02 çalışma sırası

1. **Kuralları doğrula.** 25 Aralık 2026 araştırmasını uygulama öncesi yenile. [Shopify Partner](https://shopify.dev/docs/api/partner/latest) istemci kapasitesi ile [Admin](https://shopify.dev/docs/apps/build/apis/graphql-admin/rate-limits) mağaza başına sorgu maliyetini ayır. [Meta](https://developers.facebook.com/docs/graph-api/overview/rate-limiting/) kullanım oranlarını, işlemci ve süre geri bildirimini değerlendir. [Google Ads](https://developers.google.com/google-ads/api/docs/best-practices/quotas) proje erişim seviyesi, müşteri, sayfalama ve [Developer Token bağımlılığını](https://developers.google.com/google-ads/api/docs/api-policy/developer-token) kontrol et. [Merchant kota gruplarını](https://developers.google.com/merchant/api/guides/quotas-limits/quotas) doğru yetkili hesap üzerinden doğrula. [Klaviyo](https://developers.klaviyo.com/en/docs/rate_limits_and_error_handling) hesap ve uygulama bazında sorgu türü, ek alanlar, saniyelik, dakikalık ve Campaign/Flow günlük sınırlarını incele. Prova sayılarını gerçek kapasite kabul etme.
2. **Otomatik eşlemeyi sına.** İlk bağlantıda ve her değişiklikte `operations.refresh_quota_contexts`, `operations.google_merchant_quota_routes`, işlem profilleri, sorgu yolları ve kota politikalarının birlikte çalıştığını göster. Hedef Merchant’tan kota hesabı türetme. Doğrulama yoksa eski yetkiyi kullanma. Geçerli tüketimi, rezervasyonları ve durdurma kayıtlarını koru.
3. **Ortak etkileri ölç.** Yukarıdaki 1 ve 2 numaralı açık konularla birlikte süre, bekleme, eşzamanlılık, istek bütçesi, paket sınırları, mağazalar arası kapasite paylaşımı ve kesintinin etkisini incele. [D03 ve D04](ORTAK-TALIMAT.md) için tekrarlanan sorguları, sayfalamayı, veritabanı yazımını, kilitleri ve saklama maliyetini ayrı kaydet. 100, 1.000 ve 10.000 mağaza için tahminleri gerçek ölçümlerden ayır.
4. **Kapanış.** İlk kurulumdan ve yeniden bağlantıdan sonraki günlük işi, prova aracının hesaba özel kota kaydı eklemesine veya düzeltmesine ihtiyaç duymadan çalıştır. Hangi kayıtların otomatik oluştuğunu, istek hedefini, tüketimi ve iş sonucunu göster. Gerçek SQL, simülasyon ve canlı kabulü ayır. [C07.42’ye](D01-C-V2.md#c0742) ve ilgili A/B/C/G kayıtlarına sürüm ve kanıt bağlantısıyla sonuç dön. Koşullu yerel geçiş tek başına kapanış değildir.

<a id="e0613-google"></a>

## 4. Google günlük işinde belirteç yenileme

25 Aralık 2026 · [D01 E06.13](README.md#e0613) · Açık. Geçerli Google günlük işinde erişim belirtecinin yenilenmesi gereken doğal durumu izole PostgreSQL ve sentetik dış yanıtla çalıştır. integrations.commit_google_refresh_renewal çağrısını adstable_runtime rolüyle, aynı mağaza, bağlantı ve iş bağlamında doğrula. Yeni şifreli kaydın etkinleştiğini, bağlantı sürümünü ve işin doğru hesapla devam ettiğini gizli değerleri kaydetmeden raporla. Yenileme gerektirmeyen koşum bu kabulü karşılamaz. Sonucu E06.13 ve E03.6’ya bağla.

<a id="f-grubu"></a>
## F grubu · Günlük çalışmanın kabulü

27 Aralık 2026 · [D01 F V1](D01-F-V2.md) · #529. Aşağıdaki 23 kontrol açıktır. Kimlikler F belgesinde korunur.

- F06.12 · Kota ve görev hazırlığından ilk otomatik çalışmaya kadar elle kayıt eklemeden doğrula. C07.42 ve E08.4 ile aynı çalışmanın kanıtını paylaş.
- F08.6, F08.7, F08.14, F08.15, F08.16, F08.17, F08.18 · Aynı mağazada kota, geçici hata ve eksik kayıt durumlarında diğer işlerin ilerlemesini, ham kaydı, Dataset yazımını ve kapanışı izle.
- F09.1–15 · Faz 1’deki kurulum ve uygunluk kontrolünü koru. İlk kurulum tamamlanır tamamlanmaz ilgili sağlayıcının yalnız dünkü verisini otomatik çek. Kullanıcının ayrılması, yeniden açılış, zamanlanmış iş ile çakışma ve yeniden bağlanma koşullarını ayrı kanıtla. A09.25–28 ve üç B10.8 ile birlikte değerlendir. Tamamlanmış işi yineleme.

Elle başlatılan sonuç otomasyonu doğrulamaz. Bu kayıt D02 geliştirme veya çalıştırma izni vermez.

### F09.2, F09.4, F09.6 ve F09.10–15 — İlk çekim ve yeniden bağlantı · 27 Aralık 2026

**Açık.** [F02.19–20](D01-F-V1-SONUCLAR.md) erişim engelini çözüyor. Yeni işin zamanında başlaması ve dünkü işin tamamlanması F09 kapsamındadır. Kuyruk saati (20261020120802) ile veri günü uygunluğunu ayrı kontrol et. Mevcut günlük ön kontroller bağlantı öncesindeki günü reddedebiliyor.

- Klaviyo F09.6, F09.11–13. UTC provasında 27 Aralık 16.54 bağlantısından sonra 26 Aralık işi not_due kaldı, ilk saat 17.06 idi. Sonraki saat çalıştırılmadı. 20261104181254 satır 35 önceki günü ayrıca reddediyor.
- Meta F09.2, F09.11–13. 20261104161732 satır 35 aynı tarih kontrolünü içeriyor. Kod incelemesi, uygulamalı tekrar açık.
- Google F09.4, F09.11–13. google-raw-server.server.js satır 139, commit_refresh_preflight_with_deadline ve 20261020143838 satır 71 üzerinden gün başlangıcını uygunluk anıyla karşılaştırıyor. Kod incelemesi, uygulamalı tekrar açık.

Her sağlayıcı için kurulumu tamamlanınca dünü beklemeden başlatma, G04 sonrası eski teslimi aramadan dünü alma, aynı bağlantıdaki tamamlanan günü ve eşzamanlı işi yinelememe, Dataset yazımı, geri okuma ve iş kapanışı ayrı doğrulanacak. Daha eski günlere açılma yok. Shopify Products geri dönüşü F09.14 ile birlikte ele alınacak. Zamanlama veya veri erişimi kuralları bu kayıtta değiştirilmedi.

### 28 Aralık 2026 · F05 ve F09 · #529

[Onaylanan günlük çalışma kuralı](D01-F-V1-SONUCLAR.md#f05-kararlar) aynı bağlantıdaki ilk seçim, hesap değişimi, izin yenilemesi ve zamanlayıcı için geçerlidir. F05.4, F05.9, F05.15 ve F06.9–10 ile birlikte izle. F05.10 için Merchant değişiminde geçmiş ve mükerrer gönderim kuralı korunur. Bu kayıt çalışma kanıtı değildir.

<a id="d01-baslatma"></a>
### 28 Aralık 2026 · D01’den devralınan otomatik başlatma · Açık

Mevcut F09 ve F06.9–10 denetiminde, test aracının işçiyi elle başlatmasına veya hazır plan vermesine gerek kalmadan ilk kurulum, hesap değişimi ve yeniden bağlantıda günlük işin başladığını doğrula. A09.25–28, Meta B10.8, Google Ads B10.8 ve Klaviyo B10.8 için ayrı sonuç kaydet. F05.4, F05.9 ve F05.15 için aynı hesabın dünü eksikse yalnız o gün işlenmeli. Tamamlanmışsa zamanlayıcı ikinci kez başlatmamalı. F05.10’da Merchant değişimi tek başına aynı satışı tekrarlatmamalı.

Bu çalışma Faz 2’ye aittir. Aynı bağımlılığı D01’de her karşılaşmada yeni bulgu olarak açma. İş ve gün kimliklerini [D05’in teslim kontrollerine](D05-SHOPIFY-ANALIZLER.md) aktar. D02 sonucu Shopify ekran kabulünü kapatmaz.

<a id="f05-17-kilit"></a>
### F05.17 · Eşzamanlı günlük işlerde veritabanı kilidi · Açık

28 Aralık 2026 · [F05 kapanışı](D01-F-V1-SONUCLAR.md#f05-kapanis). Aynı mağazada Meta, Google Ads ve Klaviyo doğru hesapları kullandı. İki örtüşen koşuda Google, commit_google_dataset_source sırasında refresh_control kilidini beklerken 57014 ile durdu. Google için Dataset’e satır yazılmadı. Kaynak kanıtlar F05.17 satırı, proof/overlap.json, proof/overlap-two.json ve private-pg.log.

D02’de üç günlük işi aynı mağazada örtüşen zamanlarda çalıştır. Hangi işlemin kilidi tuttuğunu, bekleme süresini ve her sağlayıcının iş sonucunu kaydet. Aynı çalışmada üç sağlayıcının da kendi hesabıyla Dataset yazımını ve iş kapanışını tamamladığını doğrula. Ayrı koşumlardaki başarı bu maddeyi kapatmaz.

<a id="f1011-fx"></a>
### F10.11 · Günlük refresh ve FX bağlantısı · Açık

[F10.11 bulgusu](D01-F-V1-SONUCLAR.md#f1011-devir). Doğal günlük akışta FX çözücüsü verilmedi. D03 maliyet girdisini sağladığında günlük akışın gerekli döviz işlemini çağırdığını, kur veya raporlama dövizi eksikken yanlış etiketle tutar yazılmadığını ve bekleme nedenini doğrula. Bağlantı ve kota kontrollerini koru. [D03](D03-HAM-KAYIT.md#f1011-fx) ve [kur kabulü](D01-B3-FX.md#f1011-fx) ayrı izlenir.

## G04 sonrası G05.13 · 28 Aralık 2026 · Fırat onayı · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529)

[G04–G05 kararı](D01-G04-G05.md) F06.10, F08.17 ve F09.12–13 için önceliklidir. G04 ile silme tamamlandıktan sonra Meta, Google Ads ve Klaviyo ayrı ayrı yeni kurulum sayılır. Aynı gün aynı hesapla dönülse bile yalnız dün işlenir. Önceki bağlantının Shopify gönderimi araştırılmaz. Yeni bağlantıdaki aynı işin teknik tekrarı önlenir.

## D01 · G grubu devri · 28 Aralık 2026

[G01–G10 V1](D01-G-V1.md) · [Aşama dağılımı](D01-G-DEVIR.md) · [EO-07-F](EO-07-F-G.md) · 112 kimlik, 91 yerel kontrol, 21 tamamen devredilen. Sonuçlar açık. Bu denetim için D02 satırlarını kullan.

<a id="y01-1-alarm"></a>

## Y01.1 · İnternet kesintisi ve teknik ekip uyarısı · Açık

30 Aralık 2026 · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · [Faz 1.5 soruları ve karar tablosu](README.md#y01-1-v2) · [EO-05-E alarm matrisi](../../../contracts/eo-05-refresh-alarm-matrix-v1.json)

| Ne olduğunda? | Hangi servis sorumlu? | Denetçiye sorulacak soru |
|---|---|---|
| Y01.1.01 · İlk ağ hatası | AdsTable’ın Vercel görevi | Hata hangi hedefte ve bölgede oluştu? Apple ve AWS kontrolleri yalnız ağ hatasında birlikte çalıştı mı? |
| Y01.1.02 · Kesinti şüphesi | AdsTable / Vercel | Tek hedef arızası ile ortak çıkış kaybı ayrıldı mı? Aynı Shopify hedefindeki üç hata tek hedef olarak mı değerlendirildi? |
| Y01.1.05 · Doğrulanmış kesinti | AdsTable / Vercel ve erişilebiliyorsa [Supabase](D04-VERITABANI.md#y01-1-kayit) | Yeni çekim ve gönderimler doğru kapsamda bekliyor mu? Tek olayın ilk ve son görülme zamanı, etkilenen işler ve tekrar sayısı korunuyor mu? |
| Teknik ekibe bildirim | iLert | Aynı kesintide mağaza başına alarm açmadan tek olayı güncelliyor muyuz? Bildirim kabulü, teslim ve insan onayı ayrı izleniyor mu? |
| AdsTable dışarıya haber veremiyor | Uygulama ve ana veritabanından bağımsız izleme → iLert | Beklenen yaşam sinyali kaybolduğunda ekip dışarıdan haberdar oluyor mu? Sinyal kaybını kesin internet teşhisi olarak sunma. İzleme yolunun kendisi de ayrıca sınanmalı. |
| Erişim düzeldi | AdsTable / Vercel, Supabase ve iLert | Servislerin geri geldiği, bekleyen işlerin güvenle ilerlediği ve eksik günlerin durumu doğrulandı mı? Tek başarılı kontrol veya alarmın görülmesi olayı kapatmaz. |

**Faz 2 görevi** · Ortak kontrolleri, yeni iş ve gönderim bekletmeyi, kademeli dönüşü ve eksik gün telafisini sınayacak. Tekrarlama aralığı, doğrulama eşiği ve bağımsız izleme yöntemi uygulama öncesi netleştirilecek. AL01’in 120 saniyesi kuyruk kontrolüne aittir. AL05 hedef hatası, AL06 belirsiz işlem ve AL15 izleme sağlığı bağlantılı kontrollerdir. [Y01.9’un iki saatlik Shopify makbuz uyarısı](D04-VERITABANI.md#y01-9-shopify) kendi koşuluyla çalışır.

Bu kayıt beklenen davranışı tanımlar. Mevcut 16 alarmın tanımları değişmedi. Yeni alarm, zamanlayıcı veya canlı bildirim kurulmadı. [iLert yaşam sinyali takibi](https://docs.ilert.com/alerting/heartbeat-monitoring) · 30 Aralık 2026

<a id="y01-1-telafi"></a>

## Geçici teknik kesintiler · Ortak 72 saatlik otomatik telafi sınırı · Açık

30 Aralık 2026 · [Fırat’ın onayladığı V3 kararı](README.md#y01-1-v3) · [D04 ilerleme kaydı](D04-VERITABANI.md#y01-1-ilerleme)

31 Aralık 2026 · Y01.1.19, 27 ve 28 ile başlayan sınır tüm geçici teknik kesintilere uygulanır. Her durumda ilgili servisin kendi güvenli dönüş kanıtını ara. Örneğin Y01.2’de adres çözümü ile güvenli bağlantı birlikte doğrulanmalı. Süre kuralı sonucun belirsiz olduğu bir yazımı tekrar etme izni vermez.

Meta, Google Ads, Klaviyo ve Shopify için 72 saatin hemen altında, tam 72 saatte ve hemen üstünde ayrı sonuç göster. İlk iki durumda yalnız eksik ve güvenle çalıştırılabilecek aşamaları kademeli planla. Yarım kalan işi ve hiç başlayamayan dönemi ayır. Tamamlanan veriyi tekrar çekme. Sonucu bilinmeyen Shopify teslimlerini Y01.9’a bırak. [Aynı kesintide farklı dönüş sürelerini](README.md#y01-1-v3) de karşılaştır. Servislerden birinin 72 saati aşması diğerlerinin süresini değiştirmemeli. Bağımlı adımlar beklemeli.

72 saat aşıldığında AdsTable / Vercel aynı kesinti olayını kritik seviyeye yükseltmeli. Supabase erişilebiliyorsa durumu saklamalı. Teknik ekip iLert üzerinden haberdar olmalı. Dışarıya haber verilemiyorsa bağımsız izleme ve teslim durumunu ayrıca doğrula. Her mağaza veya her kontrolde yeni alarm açma. İnternetin geri gelmesi tek başına kontrollü telafi kararını kaldırmaz. Bu eşik ilk kesinti bildirimini geciktirmez ve Y01.9’un iki saatlik eşiğini değiştirmez. Alarm kurulumu ve sınır testleri yapılmadı.

<a id="y01-1-b2"></a>

## Y01.1 · Bulgu 2 · Birden fazla eksik dönemi planlama · Açık

Mevcut Products yeniden bağlantı işi sağlayıcı başına tek gün tutuyor ve gün değişince eski işi geçersiz sayabiliyor (`20261224131500_d01_products_resume_work.sql`, satır 19, 51–58, 96). Kullanıcı yeniden bağlantısının kurallarını koru. Teknik kesinti telafisinde D04’ten uygun dönemleri ve eksik aşamaları al. Hiç başlamayan iş ile yarım kalanı ayır. [72 saatlik sınır](#y01-1-telafi) içinde kapasite ve kotaya göre sırala.

İki gün eksikse ikisini de bul. [Ortak kabulde](README.md#y01-1-devir) yalnız 27’nin eksik aşamalarını planla. 28 için iş oluşturma.

<a id="y01-1-b7"></a>

## Y01.1 · Bulgu 7 · Aynı dönemin tekrar çalıştırılması · Açık

Y01.1.29’daki ayrı provada tamamlanan güne yeni işlem kimliği verildiğinde ham paket sayısı Meta’da 2’den 4’e, Google Ads’te 8’den 11’e, Klaviyo’da 3’ten 6’ya çıktı. Dataset satır sayıları aynı kaldı. Bu sonuç otomatik telafi deneyinden gelmedi.

Sağlayıcı çağrısından önce [D04 ile](D04-VERITABANI.md#y01-1-b1) aynı mağaza, sağlayıcı, hesap, geçerli bağlantı ve seçim dönemi, veri aralığı, aşama ve sürüm için işi tek çalışanın almasını sağla. Yalnız işlem kimliğinin değişmesi yeni okuma başlatmamalı. İki eşzamanlı talepte eksik işi biri almalı, tamamlanmış dönemi hiçbiri almamalı. Doğrulanmış yazımın yalnız kapanışı eksikse sadece kapanışı tamamla. Sonucu bilinmeyen işlemi otomatik tekrarlama. [Ortak kabul](README.md#y01-1-devir).

[Ortak ilerleme tasarımı · 2 ve 7 · Dönem planı ve tek çalışan](README.md#y01-1-ortak-ilerleme) · Kısmi doğrulama aşağıdaki 4. adım kaydında. Kalan kabul koşulları açık.

[Faz 1.5 · Bildirim kararı](README.md#faz-1-5-notifications) · Denetim boyunca teknik ekibi ve mağazayı etkileyen durumları kaydet. iLert teknik alarmını (Y01.1.18) ve Notifications davranışlarını (Y01.1.17 ve Y01.1.33) Faz 1.5 sonunda kesinleştir. Teknik alarmın kapanışı her mağazanın eksiklerinin tamamlandığını tek başına kanıtlamaz.

[Y01.1 · Dört adım](README.md#y01-1-dort-adim) · 2 ve 7 · Başlangıç, kota ve çalışma yetkisini doğrula. Güncel işi durdurmadan eksikleri sıraya al. Kapasite kararını ölçümle ver.

[4. adımın bağımsız denetimi](README.md#y01-1-adim4-denetim) · 1 Ocak 2027 · 2 ve 7 için 27 Aralık’ın eksik Dataset işlemi 28 tamamlandıktan sonra sürdürüldü. Aynı devam isteği yeni işlem kimliğiyle tekrarlandığında üç sağlayıcıda da reddedildi. Otomatik sıralama, normal günlük yoldan yeniden başvuru ve eşzamanlı talepler ayrı kabul gerektiriyor.
