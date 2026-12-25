# D V3 · Bağımsız tekrar ve önceki koşum

82 kimlik (`KARSILASTIRMA.json`) · [Yerel denetim](D01-D.md) · Kanıt özetleri (`freeze.json`)

Yeni sonuçlar 2026-12-25T16:16:14.882Z tarihinde sabitlendi. Karşılaştırma daha sonra yapıldı. Her iki tam koşum aynı 2821363c ürün sürümündedir.

V1 tam koşumunda 77 başarılı, 5 açık sonuç vardı. V3 yerel işlemlerinin 82’si de başarılı. Gerçek Shopify ekranı da kapsamda sayıldığında 81 tamamlandı ve yalnız D12.8 açık kaldı. Önceden başarılı olan kimliklerde gerileme gözlenmedi.

## Değişen beş senaryo

D05.4, D05.5, D07.1 ve D07.4 artık tamamlanmış takvim günleri ile çalışır. Dört takvim örneğinde de önceki V2 kaydındaki tarih, aylık tutar ve iki seviyenin toplamı yeniden doğrulandı. D10.9 Click alanı bulunmayan Campaign Push girdisini kullandı. Veri değişikliği yalnız bu senaryonun tanımından kaynaklanıyor.

**D05.4** — AbC123 90.00 USD v1 (2025-12-01) · Settings 90 USD · 2025-12-31 · aylık 90.00 · günlük 3/3 · dip P/C 3/3 USD · İşlem günü 2026-12-25 · işlem sonrası 2026-12-25 · başlangıç 2025-12-01 · rapor 2025-12-31 · seçilen dönem efb44834-750f-4493-88c3-5d8e6918062b v1

**D05.5** — AbC123 90.00 USD v1 (2025-12-01) · Settings 90 USD · 2026-01-01 · aylık 90.00 · günlük 3/3 · dip P/C 3/3 USD · İşlem günü 2026-12-25 · işlem sonrası 2026-12-25 · başlangıç 2025-12-01 · rapor 2026-01-01 · seçilen dönem 41ad0555-c282-4647-8c09-e4661124e190 v1

**D07.1** — AbC123 90.00 USD v1 (2026-12-15), AbC123 120.00 USD v1 (2026-12-25) · Settings 120 USD · 2026-12-24 · aylık 90.00 · günlük 3/3 · dip P/C 3/3 USD · İşlem günü 2026-12-25 · işlem sonrası 2026-12-25 · başlangıç 2026-12-15 · rapor 2026-12-24 · seçilen dönem 13ae8b3d-9193-433e-8d7a-bb36534dd6e2 v1

**D07.4** — AbC123 90.00 USD v1 (2025-12-01) · Settings 90 USD · 2026-01-01 · aylık 90.00 · günlük 3/3 · dip P/C 3/3 USD · İşlem günü 2026-12-25 · işlem sonrası 2026-12-25 · başlangıç 2025-12-01 · rapor 2026-01-01 · seçilen dönem b8c061fc-e27b-4e9e-8b53-ad9668277e81 v1

**D10.9** — AbC123 90.00 USD v1 (2026-12-01) · Settings 90 USD · 2026-12-01 · aylık 90.00 · günlük 33/33 · dip P/C 33/33 USD · campaign-email 1.5, campaign-sms 12, campaign-whatsapp 9, campaign-push null, flow-email 1.5, flow-sms 6, flow-whatsapp 3 · Kaynakta Click ve açılış alanı yok · Dataset, Product ve Channel Push Click/Spend boş · 21 senaryo kontrolü

## Sınırlar

D12.8 iki farklı kurulumda eksik ve sıfır sonuçlarını ayırdı. Shopify’a gönderim ve ekran gözlemi yok. D09.7’de yanlış EUR etiketi yok. Gerçek FX dönüşümü ayrıca açık.
