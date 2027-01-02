# D01 · Shopify A grubu · Ara durum

28 Aralık 2026 · [A01.7 ilk kurulum uyarısı ve G08–G09 güncel kararı](D01-G08-G09-V2.md). Henüz sınanmadı.

24 Aralık 2026 · [PR #529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · [D02’ye devredilen iki konu](D02-REFRESH.md)

[A01–A08 V2](D01-A-V2.md) ve [A09 V1](D01-A09-V1.md) beklentileri korunuyor. Bu belge farklı sürümlerdeki son kanıtları bir araya getirir. 99 senaryonun güncel kodda bağımsız tekrarı ve nihai kabul yapılmadı.

| Grup | Olumlu yerel kayıt | Açık | Toplam |
|---|---:|---:|---:|
| A01–A08 | 70 | 1 | 71 |
| A09 | 21 | 7 | 28 |
| Toplam | 91 | 8 | 99 |

## Olumlu sonuçların kaynağı

- İlk bağımsız koşu, yerel D01 b2b04bd7 sürümünde 74 başarılı, 17 başarısız, 8 çalıştırılamadı sonucu verdi. A01–A08’de A02.6 ve A06.8 dışında 69, A09’da .5, .6, .19, .22 ve .24 başarılıydı.
- c0c962af çalışmasında A06.8, A09.1–4 ve A09.7 olumlu sonuç verdi. A09.5 ve .6 tekrar sayılmadı.
- ff348328 çalışmasında A09.8–18 için 11 olumlu yerel sonuç var. A09.16 gerçek beş dakikalık beklemeyle sınandı. A09.17 normal kapanışta geçti. Kesilen işlerin kurtarılması ayrıca D02’de izlenir. Gönderim defteri simülasyonu ile PostgreSQL geçiş kontrolü ayrı çalıştırıldı.

## Açık sekiz senaryo

| Kimlik | Gözlenen ve kalan kontrol | Takip |
|---|---|---|
| A02.6 | Products ve Orders için iki hazırlık ve iki App Bridge talebi görüldü. Son durumda tek kurulum ve tek izin kümesi var. Aynı işlemin yalnız bir kez kaydedildiği doğrulanamadı. | D01 · çift izin talebi |
| A09.20 | Products kaldırıldıktan sonra bağlı sağlayıcılarda “Connected · Refresh paused” ve Products gereksinimi gösterilmedi. İlk başarısız sonuç korunuyor. | D01 · Settings |
| A09.21 | İş emri kabulündeki engel, planlı çalışmanın doğrulanması için yeterli değil. İlk zamanlayıcı kontrolü yapılandırılmamıştı. Products yokken planlı girişten üç sağlayıcıya sıfır istek doğrulanmalı. | D01 · planlı giriş |
| A09.23 | Ham kayıt ve Dataset korundu. Shopify’daki geçmiş raporlar öncesi ve sonrasıyla okunmadı. | D01 · Shopify |
| A09.25 | Üçü de tamamlandığında yeni kaynak işi seçilmedi. Sentetik tamamlanma kayıtları kullanıldı. Gerçek iş zincirinde Dataset ve Shopify gönderim tekrarının da sıfır olduğu doğrulanmalı. | D01 · tekrar kontrolü |
| A09.26 | Üç sağlayıcı için yalnız dünün işi otomatik başladı. Bu başlangıç gözlemi korunur. Sabah ve akşam ayrımı bağımsız tekrarda doğrulanmalı. Google ve Klaviyo’nun sonradan durması başlangıç beklentisini değiştirmez. | D01 · başlangıç, D02 · kesinti |
| A09.27 | Yalnız Klaviyo seçildi. Bu koşuda çalışma planı verilmedi. Yalnız Klaviyo isteğinin başladığı aynı koşuda gösterilmeli. | D01 · seçici başlatma, D02 · tekrar öncesi kesinti |
| A09.28 | Takvim hesabı doğrulandı. 1–11 Aralık kesintisi sonrası sadece 10 Aralık işinin başlatıldığı ve 1–9 Aralık işlerinin açılmadığı tek akışta gösterilmeli. | D01 · tarih, D02 · tekrar öncesi kesinti |

D02’ye devredilen işler A grubuna yeni senaryo eklemez. A09.17–18 ve A09.25–28, D02 değişikliğinden sonra tekrar kontrol edilir. Önceki olumlu sonuçlar yalnız sınandıkları koşullar için geçerlidir.

## Yerel kanıt dizini

D01-exec altında ilk ölçüm için `D01-A-99-b2b04bd7/99-guncel.md`, çift istek için `D01-A026-1798102863860/A02.6-check.json`, izin kapısı için `D01-A09-products-1798103365143/runs/`, kilit için `D01-A09-refresh-1798108154787/A09-rapor.md`, yeniden başlatma için `D01-A09-start-1798112023033/start-work.mjs` ve D02 notundaki birleşik prova kullanıldı. Yerel kayıtlar GitHub’da çalışan testler olarak sayılmadı.
