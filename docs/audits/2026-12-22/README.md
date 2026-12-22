# AdsTable — Bağımsız Teknik Denetim ve İyileştirme Planı

22 Aralık 2026 · Taslak · İlk denetim kaydı

[216 kaydın sağlayıcı dağılımını aç](01-sinirlar/11-216-Kayit.csv) · [Müdahalelerle ölçümlerin ilişkisini oku](01-sinirlar/10-Degerlendirme.md) · [Ölçüm planını aç](01-sinirlar/09-199-Olcum-Plani.csv)

Bu dosya dört bağımsız teknik incelemeyi bir araya getirir. İlk incelemenin kararları öneri aşamasında. Bu paketle ölçüm, uygulama değişikliği veya canlı kabul yapılmadı.

**İncelenen sürüm** `codex/eo07a-product-funnel` dalında `8c20cbab7b20f9c4295b2bce9202b38de6983b15` ve o tarihteki yerel değişiklikler. Bu belgelerin eklendiği `main` tabanı `39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6`. Bulguların kaynak satırları incelenen çalışma kopyasına aittir. Yerel kod değişiklikleri bu pakete dahil edilmedi. Uygulama öncesi ilgili bulgu hedef sürümde tekrar kontrol edilmeli.

## 1. Sınırlar ve kısıtlamalar

Denetçi 54 gruptaki 790 kayıttan değer seçimi açıklama gerektiren 327 kaydı yeniden değerlendirdi. 111 kontrol için koruma, 199 kayıt için ölçüm, 7 kayıt için değişiklik ve 10 kayıt için yeniden tasarım önerdi. Kaldırma önerisi yok. [327 kararın tamamı](01-sinirlar/08-327-Karar.csv) koruma kararlarını da içerir.

| Sorumlu alan | Müdahale | Ölçüm | Toplam |
| --- | ---: | ---: | ---: |
| Google | 4 | 36 | 40 |
| Klaviyo | 9 | 42 | 51 |
| Meta | 1 | 21 | 22 |
| Shopify | 3 | 33 | 36 |
| Ortak altyapı | 0 | 67 | 67 |
| **Toplam** | **17** | **199** | **216** |

Her kayıt bir kez sayılır. Ortak ölçümlerin hangi sağlayıcılarla ele alınabileceği dağılım dosyasındaki `applies` alanında yer alır. İlk Google paketindeki 27 ölçüm, Google'a özgü 36 ölçüme dahildir. Ölçüm planındaki 64 grup ortak hazırlık fırsatlarını gösterir. Gerçek çalıştırma sayısı henüz belirlenmedi.

### Kayıtların izlenmesi

11 numaralı dağılım güncel kapsamı, 10 numaralı değerlendirme önceki sıralama önerisini gösterir. Dosyalar arasında kayıt kimliğini kullanın. Ölçüm grubu kodu farklı bir alanı belirtir. HTML dosyalarını filtrelemek için indirip yerel tarayıcıda açabilirsiniz.

| Aşama | Okuma ve inceleme | Kaynak kayıtlar |
| --- | --- | --- |
| 05 · İlk tarama | [Envanter](01-sinirlar/05-Sinir-Envanteri.md) · [Teknik öneriler](01-sinirlar/05-Teknik-Duzeltmeler.md) | [HTML](01-sinirlar/05-Sinir-Denetimi.html) |
| 06 · Tekil sınırlar | [HTML](01-sinirlar/06-Sinir-Denetimi.html) | [790 kayıt](01-sinirlar/06-Sinirlar-Tek-Tek.json) |
| 07 · Teknik yanıtlar | [Yanıtlar](01-sinirlar/07-Yanitlar.json) | [Satır geçmişi](01-sinirlar/07-kaynak.json) |
| 08 · Denetçi kararları | [CSV](01-sinirlar/08-327-Karar.csv) · [HTML](01-sinirlar/08-327-Karar.html) | [JSON](01-sinirlar/08-Kararlar.json) |
| 09 · Ölçüm yöntemleri | [CSV](01-sinirlar/09-199-Olcum-Plani.csv) · [HTML](01-sinirlar/09-199-Olcum-Plani.html) | [JSON](01-sinirlar/09-Olcum-Plani.json) |
| 10 · Bağımlılıklar | [Değerlendirme](01-sinirlar/10-Degerlendirme.md) | [İlişkiler](01-sinirlar/10-Iliski.csv) |
| 11 · Sağlayıcı dağılımı | [CSV](01-sinirlar/11-216-Kayit.csv) · [HTML](01-sinirlar/11-216-Kayit.html) | [Denetçi dağılımı](01-sinirlar/11-Denetci-Dagilim.json) |

## 2. Ham kayıt → Dataset

Bağımsız teknik inceleme bekliyor. Kaynak okuması, ürün eşlemesi, aktarım ve geri okuma bulguları bu bölümde izlenecek.

## 3. Dataset ve veritabanı

Bağımsız teknik inceleme bekliyor. Veri bütünlüğü, veritabanı işlemleri ve performans bulguları burada izlenecek.

## 4. Dataset → Shopify Analizler

Bağımsız teknik inceleme bekliyor. Rapor hazırlama, gönderim, teslim sonucu ve görünür rapor arasındaki tutarlılık burada izlenecek.

## Birleşik iyileştirme planı

Dört değerlendirme ayrı ayrı incelendikten sonra aynı soruna ait bulgular, özgün kimlikleri korunarak bir araya getirilecek. Ortak bağımlılıklar ve sağlayıcı sırası bu aşamada kesinleştirilecek. Bir ölçüm önerisi tek başına hata veya değişiklik onayı anlamına gelmez.
