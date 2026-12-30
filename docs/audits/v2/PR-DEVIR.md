# Denetim V2 · Eski PR’lardan devralınan işler

30 Aralık 2026 · [#529](https://github.com/fyilanli-oss/ads-table-embedded/pull/529) · İncelenen entegrasyon [98048220](https://github.com/fyilanli-oss/ads-table-embedded/commit/9804822057e0dc207fb077bda7ed4495f655b513) · [Governance](https://github.com/fyilanli-oss/ads-table-embedded/actions/runs/52745275679)

Bu kayıt 13 taslağın yerine geçer. PR kapanışı iş kabulü sağlamaz. Aşağıdaki kaynaklar tarihsel sürümlerdir. Kod çalıştırma, yeni izin, canlı kabul veya yayın yetkisi vermez. Karşılaştırma main 39fc8e39 ile eski dalın ortak atasından itibaren değişen dosyaları kapsar. Dosya eşitliği davranış testi sayılmaz.

## Güncel sürümle karşılaştırılan geliştirmeler

- **#526 · D03, D04, D05, D07.** 90 dosyanın 46’sı birebir aynı, 44’ü değişmiş. 11 migration aynı. 02ccdc47, entegrasyonda kullanılan ca4faa2b sürümünün atası. Eski dalı yeniden uygulama. F01 için 32 senaryonun kaynakları, izole PostgreSQL ve geri alma kontrolleri güncel sürüm üzerinden değerlendirilecek. Eski F01 sonucu yeni sürümü kapsamaz.
- **#523 · D03, D07.** 40 dosyanın 7’si aynı, 33’ü değişmiş. Üç migration aynı. Google ürün dili, Merchant ve ürün başlığı eşlemesini güncel sorgulardan izle. Search ham kayıt ve Dataset kapsamında kalır. Eski rapor kapsamını geri getirme.
- **#264 · D01, EO-07-F.** 40 dosyanın 2’si aynı, 38’i değişmiş. Meta katalog seçimini geri getirme. Sonraki C07 Google Merchant kararını koru. Ayarlar ekranının masaüstü ve mobil görsel kabulü ayrı.
- **#491 · D05.** Eski Product Intent yerine Funnel geçerli. Eski Page Add, dönem sorgusu ve gönderim kanıtları referanstır. Güncel rapor açılışını bu eski provaya dayanarak geçmiş sayma.

## Korunan kabul, karar ve prova kayıtları

- **#525 · D03, D04, D05, D07.** [27 maddenin tamamı](https://github.com/fyilanli-oss/ads-table-embedded/blob/622a4ded936d97464fb7a476c97913d0a61485cd/docs/EO_07_A_CONVERSIONS_PHASES.md). Satış ve kimlik eşleme D03, kalıcılık D04, rapor sütunları ve 2.5 D05, adet ve maliyet hesapları D07. 5.2 ve 5.3 karşılaştırmalarını güncel rapor kararlarıyla birlikte oku.
- **#524 · D08.** Bağımsız çift denetim önerisi entegrasyonun AGENTS.md ve çalışma planında birebir yer almıyor. [Ortak talimatla](ORTAK-TALIMAT.md) uzlaştırılacak. Aynı sabit sürüm, ayrı oturumlar, ilk raporlar öncesi bulguların paylaşılmaması, önceki açıklarla sonradan karşılaştırma ve teslim öncesi sonuçların kaydı korunacak. Bu arşiv kuralları değiştirmez.
- **#512 · 26 adım.** [EO_05_06_REVISED_PLAN_2026_10_27.md](https://github.com/fyilanli-oss/ads-table-embedded/blob/4897e1ad1993ffcb9f3dd7a854144c3ba8b519c5/docs/plans/EO_05_06_REVISED_PLAN_2026_10_27.md). 01–03 kapsam ve hata yönetimi D01/D08, 04–11 kaynaklar D03, 12 kota D02, 13–15 kalıcılık D03/D04, 16–22 satış ilişkileri D03/D07, 23 Dataset ve kur D04/D07, 24–25 Shopify ve maliyet D05/D07, 26 bütünleşik kabul EO-07-F. Zamanlayıcı D02’de kalır.
- **#493 · D01, D02, D03, D05, D07, D08.** [A6_EO_IMPLEMENTATION_MASTER_TABLE.md](https://github.com/fyilanli-oss/ads-table-embedded/blob/a413612590d260609d721a70ba899905a13cf3b1/docs/A6_EO_IMPLEMENTATION_MASTER_TABLE.md) ve [EO_06_V1_REPORT_READ_CONTRACT.md](https://github.com/fyilanli-oss/ads-table-embedded/blob/a413612590d260609d721a70ba899905a13cf3b1/docs/EO_06_V1_REPORT_READ_CONTRACT.md). Products ön koşulu D01, refresh ve güncellik D02, GAQL doğrulaması D03/EO-07-F, geçmiş gün düzeltmeleri, gerçek sıfır ile eksik değer, rapor kategorisi, ad, önekler ve Ad Spend araştırması D05. Raporlama dövizi, FX, mobil harcama ve Contribution D05/D07. Comparison ve grafik fikirleri tarihsel öneri. Paket güncellemeleri ve sonraki işler D08.
- **#279 · D01, Faz 1.5, EO-07-F.** [EO_05_STEP07_SETTINGS_CORRECTIONS_BRIEF.md](https://github.com/fyilanli-oss/ads-table-embedded/blob/5709630c07ad1f00945763d28bbefd3352fd7e95/docs/EO_05_STEP07_SETTINGS_CORRECTIONS_BRIEF.md). Tek kurulum eylemi, hesap seçiminden Reporting Account’a geçiş, Shopify izin görünümü ve dört bağlantının mesajları güncel A–G kararlarıyla karşılaştırılacak. Geçici hatada gerekli Check status davranışını eski not yüzünden kaldırma.
- **#497 · D05, EO-07-F.** DRAFT-ONLY sürüm adımı arşivdir. Eski Purchase şemasını yeniden yayımlama.
- **#498 · D05, EO-07-F.** 13 Aralık Development provası, üç Product ve beş Channel olayı. [delivery.json](https://github.com/fyilanli-oss/ads-table-embedded/blob/42284c01e4d37f62a9b40caf7ad09db70d747e79/docs/evidence/eo07a-shopify-conversions-purchase-proof/delivery.json) ve [events.json](https://github.com/fyilanli-oss/ads-table-embedded/blob/42284c01e4d37f62a9b40caf7ad09db70d747e79/docs/evidence/eo07a-shopify-conversions-purchase-proof/events.json). Yeniden gönderme. Güncel rapor kabulü ayrı.

## Açık teknik işler

- **#520 · D02, D05, EO-07-F.** [run-development-conversions.mjs](https://github.com/fyilanli-oss/ads-table-embedded/blob/67bc56d12576ce187973d42b64a8b49553ed0a1e/tools/run-development-conversions.mjs) entegrasyonda yok. Sunucu modülü mevcut. Development’ta tek sağlayıcı ve tek gün için güncel başlangıç yolunu ve yetki sınırını doğrula. Otomatik başlatmayı ayrı değerlendir.
- **#454 · D03, D04.** Meta Channel sorgusundaki objective ve pd_facts.campaign_type aktarımı entegrasyonda bulunamadı. Gereksinimi, sürümlü ham kaydın geriye uyumunu ve Dataset geri okumasını değerlendir. Ürün satırına kampanya hedefi ekleme. Eski dalı doğrudan uygulama.

## Kaynak sürümleri

Her satırdaki fark bağlantısı sabit commit’lere gider. PR bağlantısı tartışmaları ve geçmiş kararları korur.

| PR | Kaynak | Son kapsam |
|---|---|---|
| [#526](https://github.com/fyilanli-oss/ads-table-embedded/pull/526) | [02ccdc47](https://github.com/fyilanli-oss/ads-table-embedded/compare/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6...02ccdc475a563595ced4e268c15e761de0ec33c2) | EO-07-A · Google ve Klaviyo Conversions · F01 PostgreSQL provası ve Channel toplamları |
| [#525](https://github.com/fyilanli-oss/ads-table-embedded/pull/525) | [622a4ded](https://github.com/fyilanli-oss/ads-table-embedded/compare/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6...622a4ded936d97464fb7a476c97913d0a61485cd) | EO-07-A · Conversions geliştirme ve kabul takibi · 5 faz |
| [#524](https://github.com/fyilanli-oss/ads-table-embedded/pull/524) | [91e27722](https://github.com/fyilanli-oss/ads-table-embedded/compare/39fc8e3920bd8761a2b8dc2f615c2a7c1de464a6...91e27722bc06ca273e73604b2611027f4b45e336) | EO-07-A · Bağımsız çift denetimi çalışma kurallarına ekle |
| [#523](https://github.com/fyilanli-oss/ads-table-embedded/pull/523) | [3e2db114](https://github.com/fyilanli-oss/ads-table-embedded/compare/3d6372162a875802c2374267d218eaf1cd00d1d1...3e2db114c4545e049161270b9fdeab090853b46c) | EO-07-A · Google ürün dili eşlemesi ve Search Contribution |
| [#520](https://github.com/fyilanli-oss/ads-table-embedded/pull/520) | [67bc56d1](https://github.com/fyilanli-oss/ads-table-embedded/compare/5f791187da4aebc90fea887d406f4a27fbda64d7...67bc56d12576ce187973d42b64a8b49553ed0a1e) | EO-07-A · Development Conversions başlatma komutunu bağla |
| [#512](https://github.com/fyilanli-oss/ads-table-embedded/pull/512) | [4897e1ad](https://github.com/fyilanli-oss/ads-table-embedded/compare/a705b9066d11ac16bb3022e5e29d84ae3164c286...4897e1ad1993ffcb9f3dd7a854144c3ba8b519c5) | EO-05 · 26 adımlık kabul tablosunu güncelle |
| [#498](https://github.com/fyilanli-oss/ads-table-embedded/pull/498) | [42284c01](https://github.com/fyilanli-oss/ads-table-embedded/compare/fc0ae7ca89ecb46aa962ae037ae62566c9920bc1...42284c01e4d37f62a9b40caf7ad09db70d747e79) | EO-07-A · Shopify Development Conversions Purchase provası |
| [#497](https://github.com/fyilanli-oss/ads-table-embedded/pull/497) | [92e8f42f](https://github.com/fyilanli-oss/ads-table-embedded/compare/fc0ae7ca89ecb46aa962ae037ae62566c9920bc1...92e8f42f2aeffd0581ae6e8217788914119a17f6) | EO-07-A · AdsTable Development Conversions Purchase sürüm taslağı |
| [#493](https://github.com/fyilanli-oss/ads-table-embedded/pull/493) | [a4136125](https://github.com/fyilanli-oss/ads-table-embedded/compare/b886b996906d923bd7aca1c662e95022991ffc11...a413612590d260609d721a70ba899905a13cf3b1) | EO-07-A · Shopify rapor kabulü ve ürün erişimi ön koşulu |
| [#491](https://github.com/fyilanli-oss/ads-table-embedded/pull/491) | [306c48c5](https://github.com/fyilanli-oss/ads-table-embedded/compare/bc3edcbd7f31f50e323c8171eed102da5ebc377d...306c48c575d92f18faa0efad9b938c85498f7871) | EO-07-A · Product Intent raporu ve Page Add bağlantısı |
| [#454](https://github.com/fyilanli-oss/ads-table-embedded/pull/454) | [1c6dc360](https://github.com/fyilanli-oss/ads-table-embedded/compare/3cb0ec0800e87ef1e09c9789b5a83f0f6d474969...1c6dc36013c14f06d771b43f92e1226c341430b5) | EO-06-A Meta kampanya hedefini Channel Dataset’e taşı |
| [#279](https://github.com/fyilanli-oss/ads-table-embedded/pull/279) | [5709630c](https://github.com/fyilanli-oss/ads-table-embedded/compare/b7cc06f9677b2be961267ee81eb3b5114ff55096...5709630c07ad1f00945763d28bbefd3352fd7e95) | docs: OAuth ve Settings için ürün sahibinin sadeleştirme notları |
| [#264](https://github.com/fyilanli-oss/ads-table-embedded/pull/264) | [a103b25e](https://github.com/fyilanli-oss/ads-table-embedded/compare/565abe86ac551a686ad151b60c8b01b8628f9a80...a103b25ec8857ab29ddf9a5cbe750f28a615ed64) | EO-05: onaylı temizlik — OAuth katalog seçim adımı kaldırıldı |
