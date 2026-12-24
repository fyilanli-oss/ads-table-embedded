# D02 · Sınırlar ve kısıtlamalar · D01’den devralınan iki açık konu

24 Aralık 2026 · [D01 A grubu](D01-A-DURUM.md) · [PR #529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529)

Kapsam Shopify Products ile başlayan akış dahil Meta, Google Ads ve Klaviyo’nun ortak refresh işleyişidir. Bu iki kayıt D02 denetiminde incelenecek. D01’de süre veya kilit davranışı değiştirilmeyecek.

## 1. Yetki ve kota kontrollerinin toplam süresi

Yerel PostgreSQL 17.11, 23 Aralık iş günü, sentetik boş faaliyet günü. Süreler yalnız kaynak okuyucusundaki `operations.load_refresh_quota_context` çağrıları toplamıdır. Aynı çalışmadaki koordinatörün 9 çağrısı ayrıca 16.167 ms sürdü.

| Sağlayıcı | Sentetik API isteği | Kontrol | Toplam ms | Yeni ham paket |
|---|---:|---:|---:|---|
| Meta | 3 | 17 | 41.769 | Hesap ve ürün performansı |
| Google Ads | 5 | 25 | 56.409 | Yok |
| Klaviyo | 6 | 27 | 67.557 | Yalnız yapılandırma |

İstek sayıları Shopify Partner çağrılarını içermez. Üç sağlayıcı da başladı. Yalnız Meta ham kaydı tamamladı. Bu ölçüm canlı performansı veya iki kesintinin tek nedenini kanıtlamaz.

D02, çağrı zincirinde tekrarlanan sorguları, izin ve hesap değişikliğinin ne zaman kontrol edildiğini, sağlayıcı beklemelerini ve kalan süreyi ayrı ölçsün. Mevcut yetki korumalarını sürdürerek üç sağlayıcının gerekli paketleri aynı provada yazdığını doğrulasın. Süre veya kota artışı kararı alınmadı.

## 2. Sonucu bilinmeyen işin güvenli kapatılması

Google Ads ve Klaviyo için durdurma kaydı `request_outcome_unknown / uncertain`, iş emri ise `running` kaldı. Aynı mağazada Products kaldırma kontrolü `busy` döndürdü. Başka günlerde aynı hesabın çalışması ve ortak kapasite üzerindeki etki ayrıca ölçülmeli.

- `20261020100851_eo05a_refresh_stop_records.sql` içindeki `record_refresh_work_stop` belirsiz işi açık tutuyor. `resolve_refresh_work_stop` yalnız uygun blocked ve paused kayıtlarını çözebiliyor.
- `20261020184556_eo05a_refresh_interrupted_work.sql` içindeki `review_refresh_interrupted_work` zaten bekletilen hesapları atlıyor. Beklemek tek başına kilidi çözmüyor.
- `20261224094000_d01_products_refresh_interlock.sql` içindeki `shopify.products_interlock` çalışan iş, yayın rezervasyonu veya aktif gönderim varsa kaldırmayı engelliyor.

D02, eski işlemin artık yazamayacağı nasıl doğrulanır ve saklanan paketlerle nasıl devam edilir sorularını yanıtlasın. Aktif iş korunmalı. Güvenli duruş doğrulandığında kapasite ve Products kilidi gereksiz yere tutulmamalı. Eksik gün tamamlanmış sayılmamalı, aynı kayıt ikinci kez yazılmamalı. Üç sağlayıcıda ve normal zamanlanmış akışta kontrol edilsin. Sadece saat geçtiği için kilit kaldırılmasın.

## Ölçüm sınırı

Yerel çalıştırıcı 1dda6b2d, önceki günlük kontrol kayıtları 2318f278 ve b4abbdbc. Kanıtlar `D01-exec/D01-A09-start-1798112348055-ordered/` içindeki `full.mjs`, `check-final.cjs` ve `A09-local.txt`. Dış ağ kapalıydı. Yerel rol sırası kullanıldı, pg_cron çalıştırılmadı. Deneme kopyasında kullanılmayan readDailyProgress yardımcı yöntemi ve bir tip bildirimi güncel değildi. Sıfırdan Google rol kurulumundaki iki fonksiyon sürümü uyuşmazlığı bu iki bulgudan ayrı ve çözülmedi.
