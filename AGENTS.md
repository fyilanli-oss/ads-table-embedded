# AdsTable Embedded repository çalışma kuralları

Bu repository temiz Shopify embedded-only AdsTable runtime'ıdır. **Execution Plan anayasadır.**

## Ham kayıt akış anayasası — zorunlu giriş kapısı (6 Kasım 2026)

Ham kayıt toplama, projection, sahiplik/kimlik, şifreli depolama, makbuz/readback,
eşleme, kaynak tüketimi, saklama veya silmeye doğrudan/dolaylı değen HER işten önce
[ham kayıt anayasası](docs/RAW_SOURCE_CONSTITUTION.md) ve
[makine sözleşmesi](contracts/raw-source/raw-source-constitution-v1.json) tamamen okunur.
Codex dahil hiçbir kişi/ajan somut kapsam ve önceden açık owner onayı olmadan bu
akışı değiştiremez. Append-only revizyon, exact changed_paths ve ilgili test kanıtı
zorunludur. Hash yenilemek onay değildir; guard/test/CI kaldırılamaz veya bypass
edilemez. OAuth kapısı ayrıca geçerlidir. Runtime, canlı DB/provider, merge ve yayın
ayrı yetkilerdir. CI onayın gerçekliğini ispatlamaz; owner review zorunludur.

## OAuth akış anayasası — zorunlu giriş kapısı (1 Kasım 2026)

OAuth'a doğrudan/dolaylı değen HER işten önce [OAuth akış anayasası](docs/OAUTH_FLOW_CONSTITUTION.md)
ve [makine sözleşmesi](contracts/oauth/oauth-flow-constitution-v1.json) tamamen okunur.
Codex dahil hiçbir kişi/ajan bu akış, copy, state/transition, scope, hesap/maliyet,
modal/lock veya güvenlik sınırlarını kendi takdiriyle değiştiremez. Önce somut kapsam
+ owner'ın açık onayı; sonra append-only revision, exact changed_paths ve ilgili
regresyon kanıtı gerekir. Hash/CI güncellemesi onay yerine geçmez. Runtime, provider,
SQL/config, merge ve yayın izinleri birbirinden ayrıdır. Korunan dosya/guard/test/CI
kaldırılamaz veya geçici bypass yapılamaz. Anayasa ile mevcut kayıt çelişirse durulur.
CI konuşma onayını doğrulayamaz; PR review ve platform bypass sınırı anayasada açıktır.

## OAuth — işlem öncesi zorunlu açık kullanıcı onayı (29 Ekim 2026)

**OAuth’a doğrudan veya dolaylı değen hiçbir çalışma, yapılacak somut işlem ve kapsam açıklanıp kullanıcıdan önceden açık izin alınmadan başlatılamaz.** Tüm sağlayıcılar ve Shopify dahildir.

- İnceleme/araştırma, akış ve ekran tasarımı, izin/kapsam, hesap/Reporting Account/Merchant/işletme/katalog seçimi veya bağlantıları bu kapıya tabidir.
- Kod, test, sözleşme, migration, config, callback/token/oturum, canlı çağrı, temizlik/kaldırma/geri alma/refactor, deploy ve merge de dahildir. Düzeltme veya geri alma amacı kendiliğinden izin oluşturmaz.
- Genel “devam edelim”, genel onay, önceki başka iş/merge onayı veya önceki plan kararı OAuth yetkisi değildir. Onay yalnız açıkça belirtilen somut iş ve kapsam için geçerlidir. Kapsam değişecekse durulur ve yeni açık izin alınır.
- Bu kapı, OAuth için önceki bağımsız kodlama veya izole test ilerleme izinlerinin önündedir; teknik olanak, başarılı test, geri alınabilirlik veya ajan takdiri yerine geçmez.
- #264’te katalog seçimi açık temizlik onayıyla kaldırıldı (kaynak a103b25). 31 Ekim’de onaylı arayüzün güncel main ile uyumlandırılması ve üç Settings hatasının düzeltilmesi ayrıca onaylandı. Katalog seçimi geri getirilemez. Gerçek görsel kabul ve ayrı merge onayı beklenir; canlı izin/config/deploy yetkisi yoktur. Önceki temizlenmedi/izin bekliyor ifadeleri 29 Ekim tarihsel durumudur.
- Bu kuralın AGENTS ve bağlayıcı belgelere kaydı kullanıcı tarafından açıkça istendi. Bu izin yalnız kural kaydına aittir; OAuth inceleme/kodlama/test/temizlik veya provider işlemi yetkisi vermez.

## Zorunlu başlangıç kapısı

### Geliştirmeden önce izinleri ürün sahibine bildir (1 Aralık 2026)

Her geliştirmede kod, test veya uygulama değişikliğine başlamadan önce ilgili izinleri
ürün sahibine açıkça bildir. Her gerekli izin için yetkiyi **kimin kime verdiğini**
(sağlayıcı, mağaza sahibi/kullanıcı veya AdsTable ürün sahibi), kapsamın tam adını,
hangi işlem ve ortam için gerektiğini (Development/canlı), mevcut durumunu ve izin
verilmezse kullanıcının hangi işlevi kullanamayacağını belirt. Sağlayıcı incelemesi
ile kullanıcı onayını ayrı göster. Yeni izin gerekmiyorsa bunu açıkça söyle.

Ön incelemede gereksinim belirsizse bunu belirt ve etkilenen geliştirmeye başlamadan
önce doğrula. İzin gereksinimi veya kapsamı sonradan değişirse etkilenen işi durdur,
yeni gereksinimi ve sonucunu bildir ve gereken açık onayı al. Mevcut OAuth, ham kayıt,
canlı işlem, merge ve yayın onay sınırları geçerlidir.

1. Dış provider, platform, API, framework veya kütüphane işi başlamadan önce ilgili tarafın güncel resmî dokümantasyonu okunur; kaynak ve kontrol tarihi kullanıcıya bildirilir.
2. İş başında GitHub Connector erişimi, uzak `main`, görev branch'i ve yerel envanter ayrı ayrı doğrulanır.
3. GitHub Connector veya zorunlu yetki geçmiyorsa implementasyon başlamaz; web editörü, yerel Git onarımı, GCM/ACL değişikliği, process/servis/VM restart fallback'i kullanılmaz.
4. Kanıtlanmamış provider davranışı implementasyon gerçeği kabul edilmez.

## Provider ilk hata durma ve kullanıcıya dönüş kapısı

1. Token, credential, permission, deploy, app configuration veya başka bir dış-provider mutation'ı ilk açık ya da açıklamasız provider hatasında durdurulur.
2. Aynı işlem ikinci kez denenmez; farklı tarayıcı, CLI, authentication yöntemi, legacy panel veya alternatif teknik rota kullanıcıya açıklanmadan ve açık onayı alınmadan kullanılmaz.
3. Kullanıcının provider arayüzünde kısa sürede tamamlayabileceği işlem için otomasyon ısrarı yapılmaz. Kullanıcıya yalnız exact ekran, exact alan/aksiyon, exact hedef ve tamamlandığında vereceği kısa dönüş söylenir.
4. İlk hata sonrasında durum tek cümlede sınıflandırılır: ne oluşmadı, nerede değişiklik yapılmadı ve hangi tek manuel adım gerekiyor. Kanıt olmadan izin, rol, hesap veya platform arızası nedeni uydurulmaz.
5. Kullanıcı alternatif rota istemedikçe çalışma güvenli biçimde durur; arka planda yeni token, secret, oturum, deploy veya provider değişikliği üretilmez.

- 31 Ekim owner onaylı dar kod/test istisnası: Google hesap keşfinde yalnız gerçek REST search HTTP403/PERMISSION_DENIED ve tamamı CUSTOMER_NOT_ENABLED authorizationError kayıtlarından oluşan yanıt ilgili hesabı eler; aynı hesap tekrar denenmez, kalan kökler değerlendirilir. Diğer strict hatalar ilk anda durur. Bu hazırlık canlı istek, OAuth tekrarı, config, deploy veya merge yetkisi vermez. Ayrıntı: contracts/eo-05-permission-explanation-design-v1.json#Google_unavailable_account_exclusion_2026_10_31.

- 31 Ekim güncel owner onaylı dar kod/test kapsamı: yukarıdaki hesap elemesi yalnız CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION koduyla genişletilir. Gerçek REST search HTTP403/PERMISSION_DENIED ve tamamı aynı izinli authorizationError olan dolu kayıtlar gerekir; karışık/eksik yanıtlar ve diğer strict hatalar durur. Tek hesap reddi diğer okunabilen hesapları engellemez; bütün hesaplar reddedilirse başarı yoktur. Canlı çağrı/config/merge/yayın yetkisi yoktur. Kayıt: contracts/eo-05-permission-explanation-design-v1.json#Google_mixed_account_access_isolation_2026_10_31.

## Sağlayıcı prova ve test kapsamı (16 Aralık 2026)

Meta, Google Ads ve Klaviyo ile ilgili en küçük test dahil her prova ve test, ilgili sağlayıcının tam kapsam tablosuna bağlanır. Testin küçük olması kapsamı daraltmaz. Önce normal akış kullanılır. Çelişkili senaryo için Fırat’ın açık isteği gerekir.

- Sağlayıcının tüm kampanya tiplerini ve her tipin tüm alt kırılımlarını kapsa. Örneğin Google Ads için PMax, Shopping ve Search ile her birine uygulanabilen kataloglu ve katalogsuz durumlar. Klaviyo için Campaign ve Flow. Uygulanmayan kombinasyonun nedenini yaz ve beklenen satır yokluğu varsa doğrula.
- Testin konusu olan tüm rapor tiplerini, Product ve Channel seviyelerini ve her rapordaki bütün sütunları kapsa. Rapor belirtilmemişse Conversions ve onun tüm alanları varsayılandır. Her hücre için beklenen ve gözlenen değeri veya beklenen yokluğu kaydet. Satır, ara toplam ve dip toplamı karşılaştır. Gerçek sıfırı eksik değerden ayır.
- Sağlayıcı yanıtı ve ham kayıt → Dataset yazımı ve geri okuma → Shopify gönderim yükü ve gönderim sonucu → Shopify Analizler rapor ekranı dahil her adımı ayrı doğrula. Birim testi, sentetik yanıt, yerel gönderim ve CI yalnız gözlemlenen adımı kanıtlar. Kapsam tablosunda denenmeyen satır veya görülemeyen ekran açık kalır. Canlı sağlayıcı, ortak veritabanı, Shopify gönderimi, yayın ve merge için mevcut izin kapıları geçerlidir.
- Beklenen bir veri herhangi bir adımda eksik veya hatalıysa Fırat’a **tespit edildiği anda** bildir. Sağlayıcıyı, kampanya ve alt kırılımı, raporu, seviyeyi, alanı, farkın ilk görüldüğü adımı ve beklenen/görülen değeri belirt. Kapsam dışı kalan ya da doğrulanamayan her adımı sonuçta, kapanıştan ve merge onayı istemeden önce açıkça göster.

- Testte mevcut kodun gerçek davranışı esas alınır. Prova verisi sağlayıcının doğrulanmış veri davranışına ve e-ticaret reklamcılığının doğal akışına uygun olur. Kodun yürütmediği bir adımı geçmiş saymak, sonucu geçirmek için girdiyi, çıktıyı veya çalışan akışı değiştirmek ve manipüle edilmiş veriden yeni test ya da kanıt üretmek yasaktır.
- Normal akış provasında belirsiz, çelişkili, anlamsız veya sağlayıcının veri davranışına aykırı veri kullanılmaz. Fırat belirsiz veya çelişkili bir senaryoyu açıkça isterse, yalnız istenen senaryo normal akış provasından ayrı çalıştırılır. Manipülasyon yasağı ve bildirim yükümlülüğü bu senaryoda da geçerlidir.
- Nizami akışta geçerli veri bir rapor formülünü uygulamaya elvermiyorsa etkilenen prova derhal durdurulur ve Fırat’a tespit anında bildirilir. Formül, etkilenen alan, ilk aşama ve beklenen ile gözlenen değer kaydedilir. Testi sürdürmek için varsayımsal değer eklenmez veya veri değiştirilmez.

[Execution Plan](docs/EXECUTION_PLAN.md#sağlayıcı-provaları-ve-test-kapsamı) ve [makine sözleşmesi](contracts/a6-eo-implementation-master-v1.json#eo07a_provider_proof_coverage_2026_12_16) bu kuralın bağlayıcı kaydıdır.

## Bağımsız çift denetim (18 Aralık 2026)

Her geliştirmede [çift denetim adımlarını](docs/EXECUTION_PLAN.md#bağımsız-çift-denetim) uygula. Geliştirme öncesinde, nizami testlerden sonra ve düzeltmelerin son kontrolünde iki denetçi aynı sabit sürümü ayrı, temiz oturumlarda salt okunur inceler. Denetçiler birbirinin sonuçlarını, geliştiricinin varsayımlarını ve geçmiş bulguları ilk raporlarını teslim edene kadar görmez. İkisine de iş kurallarını ve kapsamı ver.

Sorumlu geliştirici bulguları koddan doğrular, sonra geçmiş kayıtlarla karşılaştırır. İki denetçinin de atladığı açıklar kendiliğinden kapanmaz. Eksik incelemeyi açıkça bildir. Anında bildirim, durdurma ve izin kuralları her aşamada geçerlidir. CI ve F01 öncesinde sonuçları, açıkları ve doğrulama sınırlarını kaydet.

## Governing authority

- `docs/EXECUTION_PLAN.md` ve `contracts/a6-eo-implementation-master-v1.json` bağlayıcıdır.
- Legacy repository `fyilanli-oss/ads-table-dev` yalnız evidence/reference kaynağıdır.
- Legacy application/runtime, package manifest, lockfile, route, environment variable veya Git history toplu taşınamaz.
- Aktif provider hedefleri yalnız Meta, Google Ads ve Klaviyo'dur.
- Ürün yüzeyleri yalnız `/`, `/ad-analysis` ve `/settings`'dir.

## Shopify embedded UI zorunlu kapısı

Application route, App Home, Settings, Ad Analysis veya bunların testlerinden önce tamamı okunur:

1. `docs/SHOPIFY_EMBEDDED_UI_CONSTITUTION.md`
2. `contracts/shopify/shopify-embedded-ui-constitution-v1.json`
3. `docs/templates/SHOPIFY_EMBEDDED_UI_TASK_TEMPLATE.md`
4. Aktif EO paketi contract ve analist brief'i

Görsel ve etkileşimli UI yalnız güncel Shopify App Bridge ve stable Polaris web componentleriyle kurulur. Raw HTML action control, custom Shopify-look CSS, inline style, literal renk ve doğrulanmamış component/property yasaktır. Kullanıcı açıkça kabul etmeden görsel aşama PASS veya Done sayılamaz.

## Teslim ve local-only sıfır

- GitHub `main` başlangıç ve ürün otoritesidir.
- İş güncel `main`den açılan `codex/*` branch, PR ve zorunlu CI ile teslim edilir.
- Merge için açık kullanıcı onayı gerekir.
- Anlamlı kod, test, contract, karar, migration veya kanıt yalnız yerelde bırakılamaz.
- **Her iş paketinin sonunda zorunlu kapı:** staged/tracked/untracked, stash, worktree ve upstream'siz/ahead branch envanteri alınır; bu kapı geçmeden paket kapanmış sayılamaz.
- Secret, cache, dependency/build çıktısı GitHub'a yüklenmez.
- Uzak dosya exact content/blob/commit olarak tekrar doğrulanmadan “GitHub güncel” denmez.
- Yerel içerik uzak eşdeğeri doğrulanmadan silinmez; merge sonrası görev worktree'si geri alınabilir biçimde arşivlenir.

## Güvenlik sınırı

Production domain, Shopify app config, provider mutation, live token/data carry, database provisioning, cutover ve legacy deletion yalnız kendi ileriki kapılarında ve açık yetkiyle yapılır. Missing, unknown, unsupported, partial, stale ve gerçek zero ayrı durumlardır.


## 31 Ekim — açık hesap adımı ve ayrı Klaviyo maliyet modalı

Klaviyo OAuth dönüşünde tek hesap dahi otomatik seçilerek atlanmaz. Açık hesap seçimi ayrı modalda, estimated spend ayrı modalda gösterilir; Continue sonrası native afterhide tamamlanmadan sonraki modal açılmaz. Bu ürün sahibi kararıdır; aynı modalda adım değiştirme veya otomatik geçiş performans/kolaylık gerekçesiyle geri getirilemez. Bu somut düzeltme ve sunucu yayın koşullarının kod bağlantısı onaylıdır; canlı ayar/izin/config/deploy/merge için ayrı açık onay kapısı sürer.
