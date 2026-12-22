# Kurulum ve OAuth • Yedi bulgu

[Bağımsız rapordaki](24-Bagimsiz.md) örnekler olası davranışları gösterir. Canlı mağaza sonuçları değildir.

## 24-01 · Günlük işin zamanlayıcıdan başlatılması eksik

Kontrol HTTP 200 queue_checked dönebiliyor. Sunucu work sağlamadığı için preflight çalışmadan dönüyor.

**Örnek** — İlk bağlantıdan sonraki sabah kuyruk kontrolü başarılı, rapor gelmiyor.

**Etkisi** — Otomatik ilk gün garantisi yok.

**Öneri** — Kontrol rotasını dar tut. Ayrı yetkili sunucu işçisinde work planını, gün kapatmayı ve teslimi bağla.

## 24-02 · Aynı tarihli Email tahminleri tutarlı seçilmiyor

Settings tarih, kayıt zamanı ve kimliği azalan sıralar. İki rapor sorgusunda yalnız tarih ve LIMIT 1 var.

**Örnek** — Aynı gün 300 ardından 600 USD girilirse beklenen 20 USD yerine 10 USD seçilebilir. Bu bir risk örneğidir.

**Etkisi** — Geri okumalar farklı maliyet seçebilir.

**Öneri** — Her iki sorguda aynı ortak dönem seçicisini kullan. effective_from, created_at, id DESC ile seç ve dönem kimliğini döndür.

## 24-03 · Alt yönetici altındaki reklamveren keşif dışında kalabilir

Sorgu düzeyi en fazla bir. Döngü yalnız erişilebilir kökleri tarıyor. Alt yöneticiler yeni kök olarak eklenmiyor.

**Örnek** — Doğrudan yalnız ana MCC erişimi olan kişi alt MCC müşterisini göremeyebilir.

**Etkisi** — Geçerli hesap seçilemeyebilir.

**Öneri** — Kapsam onaylanırsa ziyaret edilmiş yönetici kümesiyle sınırlı dolaşım ve loginCustomerId doğrulaması ekle. Kısıt kaldığında kapsamı açıkça göster.

## 24-04 · Bağlantı ve raporlama kapsamları farklı doğrulanıyor

Token çözümleme accounts:read arıyor. Raporlama dört ek kapsam istiyor. İncelenen tamamlama fonksiyonunda bu dört kapsamın denetimi görünmüyor.

**Örnek** — Eksik kapsamlı geçerli hesap yanıtı alınırsa kullanıcı maliyet girip rapor bekleyebilir.

**Etkisi** — İlk rapor çağrısı durabilir.

**Öneri** — İzin kanıtını ortak gereksinimle değerlendir. Eksik kapsamı ayrı göster ve gerekli kullanıcı adımını belirt.

## 24-05 · USD dışı mobil maliyet kapalı kalıyor

Kaynak para birimi USD değilse text_message_spend unknown tutuluyor. Shopify taslağı yalnız USD satırı alıyor.

**Örnek** — EUR hesapta satış görünse de SMS maliyeti eksik kalabilir.

**Etkisi** — Eksik maliyet veya durmuş gönderim

**Öneri** — Mobil maliyetin özgün dövizini ayrı taşı. Kanıtlı dönüşüm ve tarih olmadan hazır sayma.

## 24-06 · Maliyet sürümü rapor satırında izlenemiyor

SQL yalnız tutarı döndürüyor. Dağıtım hesaplanıyor ve taslak tahmin bayrağı taşıyor. Dönem kimliği ve düzeltme sürümü bu zincirde taşınmıyor.

**Örnek** — Aynı tutarlı iki değişiklikten hangisinin geçmiş gönderime temel olduğu satırdan bulunamıyor.

**Etkisi** — Düzeltme mutabakatı eksik kalır.

**Öneri** — Dönem kimliği, sürüm, hesap, tarih ve dağıtım anahtarlarını iç kanıta bağla.

## 24-07 · Yerel Connected bilgisi güncel erişim kanıtı sağlamıyor

Google ve Klaviyo inspect yerel otoriteyi okuyor. Meta ayrıca süre ve kimlik kontrolü yapıyor. Bunlar tüm rapor isteklerinin başarılı olacağını göstermiyor.

**Örnek** — Uygulama dışında izin kaldırıldıktan sonra son başarılı kayıt görüntülenebilir.

**Etkisi** — Kullanıcı yeniden izin gerektiğini geç öğrenebilir.

**Öneri** — Son başarılı okuma zamanını ve son kesin yetki reddini sürümle ilişkilendir. Geçici hatayı ayrı tut.
