# D01 C V2 · Sabitleme sonrası karşılaştırma

Bağımsız kayıt zamanı 2026-12-25T09:18:57.841Z. 408 dosyanın SHA-256 doğrulaması geçti. freeze.json SHA-256 fea27a5b9afa800c8b06d3f2e6d1f63fc22146dd70e7de7325a0a2e001789bc9. Bundan sonra b33036c5 ve b5c0fe5d senaryolarındaki audit.json ile karşılaştırıldı.

- C08.1’de her iki hata kodunda reddedilen hesap eski sürümde dört, yeni sürümde bir kez sorgulandı. Yeni yetkilendirmede keşif yeniden çalıştı.
- C11.3 ve C11.7 beklentisi değişti. Önceki MMS doğrulaması kapanmış sayılmaz. Yeni Text Messaging kimliği ve tek maliyet koşulları 12 USD ve 6 USD ile geçti.
- C07.42 ile ilgili önceki dipnot sürüyor. 970000002 yeniden doğrulandı. Otomatik kota rotası ve müdahalesiz ilk iş D02’de açık olduğu için koşullu gösterildi. Böylece 59 yerel geçti ve bir koşullu sonuç var. Önceki sayım yöntemiyle 60 yerel senaryonun kendi dar beklentisi karşılandı.
- B kontrollerinde sınıf değişmedi. 89 yerel geçti, üç farklı döviz koşumu boş e-posta tutarı verdi, iki doğrulama açık. B04.12 için sabit UTC saatiyle ek SQL denemesi güvenlik penceresinin dışında kaldı.

| Kimlik | Eski | Yeni | Beklenti |
|---|---|---|---|
| C01.1 | Başarılı | Yerel geçti | Aynı |
| C01.2 | Başarılı | Yerel geçti | Aynı |
| C02.1 | Başarılı | Yerel geçti | Aynı |
| C03.1 | Başarılı | Yerel geçti | Aynı |
| C04.1 | Başarılı | Yerel geçti | Aynı |
| C04.2 | Başarılı | Yerel geçti | Aynı |
| C05.1 | Başarılı | Yerel geçti | Aynı |
| C07.1 | Başarılı | Yerel geçti | Aynı |
| C07.2 | Başarılı | Yerel geçti | Aynı |
| C07.3 | Başarılı | Yerel geçti | Aynı |
| C07.4 | Başarılı | Yerel geçti | Aynı |
| C07.5 | Başarılı | Yerel geçti | Aynı |
| C07.6 | Başarılı | Yerel geçti | Aynı |
| C07.7 | Başarılı | Yerel geçti | Aynı |
| C07.8 | Başarılı | Yerel geçti | Aynı |
| C07.9 | Başarılı | Yerel geçti | Aynı |
| C07.10 | Başarılı | Yerel geçti | Aynı |
| C07.11 | Başarılı | Yerel geçti | Aynı |
| C07.12 | Başarılı | Yerel geçti | Aynı |
| C07.13 | Başarılı | Yerel geçti | Aynı |
| C07.14 | Başarılı | Yerel geçti | Aynı |
| C07.15 | Başarılı | Yerel geçti | Aynı |
| C07.16 | Başarılı | Yerel geçti | Aynı |
| C07.17 | Başarılı | Yerel geçti | Aynı |
| C07.18 | Başarılı | Yerel geçti | Aynı |
| C07.19 | Başarılı | Yerel geçti | Aynı |
| C07.20 | Başarılı | Yerel geçti | Aynı |
| C07.21 | Başarılı | Yerel geçti | Aynı |
| C07.22 | Başarılı | Yerel geçti | Aynı |
| C07.23 | Başarılı | Yerel geçti | Aynı |
| C07.24 | Başarılı | Yerel geçti | Aynı |
| C07.25 | Başarılı | Yerel geçti | Aynı |
| C07.26 | Başarılı | Yerel geçti | Aynı |
| C07.27 | Başarılı | Yerel geçti | Aynı |
| C07.28 | Başarılı | Yerel geçti | Aynı |
| C07.29 | Başarılı | Yerel geçti | Aynı |
| C07.30 | Başarılı | Yerel geçti | Aynı |
| C07.31 | Başarılı | Yerel geçti | Aynı |
| C07.32 | Başarılı | Yerel geçti | Aynı |
| C07.33 | Başarılı | Yerel geçti | Aynı |
| C07.34 | Başarılı | Yerel geçti | Aynı |
| C07.35 | Başarılı | Yerel geçti | Aynı |
| C07.36 | Başarılı | Yerel geçti | Aynı |
| C07.37 | Başarılı | Yerel geçti | Aynı |
| C07.38 | Başarılı | Yerel geçti | Aynı |
| C07.39 | Başarılı | Yerel geçti | Aynı |
| C07.40 | Başarılı | Yerel geçti | Aynı |
| C07.41 | Başarılı | Yerel geçti | Aynı |
| C07.42 | Başarılı | Koşullu | Aynı |
| C07.43 | Başarılı | Yerel geçti | Aynı |
| C07.44 | Başarılı | Yerel geçti | Aynı |
| C08.1 | Başarısız | Yerel geçti | Aynı |
| C11.1 | Başarılı | Yerel geçti | Aynı |
| C11.2 | Başarılı | Yerel geçti | Aynı |
| C11.3 | Doğrulanamadı | Yerel geçti | Değişti |
| C11.4 | Başarılı | Yerel geçti | Aynı |
| C11.5 | Başarılı | Yerel geçti | Aynı |
| C11.6 | Başarılı | Yerel geçti | Aynı |
| C11.7 | Doğrulanamadı | Yerel geçti | Değişti |
| C11.8 | Başarılı | Yerel geçti | Aynı |
| B1 B01.5 | Başarılı | Yerel geçti | Aynı |
| B1 B01.6 | Başarılı | Yerel geçti | Aynı |
| B1 B01.7 | Başarılı | Yerel geçti | Aynı |
| B1 B01.8 | Başarılı | Yerel geçti | Aynı |
| B1 B01.9 | Başarılı | Yerel geçti | Aynı |
| B1 B01.10 | Başarılı | Yerel geçti | Aynı |
| B1 B01.11 | Başarılı | Yerel geçti | Aynı |
| B1 B02.1 | Başarılı | Yerel geçti | Aynı |
| B1 B02.7 | Başarılı | Yerel geçti | Aynı |
| B1 B02.8 | Başarılı | Yerel geçti | Aynı |
| B1 B02.9 | Başarılı | Yerel geçti | Aynı |
| B1 B02.10 | Başarılı | Yerel geçti | Aynı |
| B1 B05.3 | Başarılı | Yerel geçti | Aynı |
| B1 B05.4 | Başarılı | Yerel geçti | Aynı |
| B1 B05.5 | Başarılı | Yerel geçti | Aynı |
| B1 B05.6 | Başarılı | Yerel geçti | Aynı |
| B1 B05.7 | Başarılı | Yerel geçti | Aynı |
| B1 B07.8 | Başarılı | Yerel geçti | Aynı |
| B1 B07.9 | Başarılı | Yerel geçti | Aynı |
| B1 B07.10 | Başarılı | Yerel geçti | Aynı |
| B1 B07.11 | Başarılı | Yerel geçti | Aynı |
| B2 B04.5 | Başarılı | Yerel geçti | Aynı |
| B2 B04.6 | Başarılı | Yerel geçti | Aynı |
| B2 B04.7 | Başarılı | Yerel geçti | Aynı |
| B2 B04.8 | Başarılı | Yerel geçti | Aynı |
| B2 B04.9 | Başarılı | Yerel geçti | Aynı |
| B2 B04.10 | Başarılı | Yerel geçti | Aynı |
| B2 B04.11 | Başarılı | Yerel geçti | Aynı |
| B2 B05.1 | Başarılı | Yerel geçti | Aynı |
| B2 B05.3 | Başarılı | Yerel geçti | Aynı |
| B2 B05.5 | Başarılı | Yerel geçti | Aynı |
| B2 B05.8 | Başarılı | Yerel geçti | Aynı |
| B2 B05.9 | Başarılı | Yerel geçti | Aynı |
| B2 B06.1 | Başarılı | Yerel geçti | Aynı |
| B2 B06.2 | Başarılı | Yerel geçti | Aynı |
| B2 B06.3 | Başarılı | Yerel geçti | Aynı |
| B2 B06.4 | Başarılı | Yerel geçti | Aynı |
| B2 B06.5 | Başarılı | Yerel geçti | Aynı |
| B2 B06.6 | Başarılı | Yerel geçti | Aynı |
| B2 B06.7 | Başarılı | Yerel geçti | Aynı |
| B2 B07.1 | Başarılı | Yerel geçti | Aynı |
| B2 B07.2 | Başarılı | Yerel geçti | Aynı |
| B2 B07.3 | Başarılı | Yerel geçti | Aynı |
| B2 B07.4 | Başarılı | Yerel geçti | Aynı |
| B2 B07.5 | Çalıştırılamadı | Açık Y09 | Aynı |
| B2 B07.6 | Başarılı | Yerel geçti | Aynı |
| B2 B07.7 | Başarılı | Yerel geçti | Aynı |
| B2 B07.8 | Başarılı | Yerel geçti | Aynı |
| B2 B07.9 | Başarılı | Yerel geçti | Aynı |
| B2 B07.10 | Başarılı | Yerel geçti | Aynı |
| B2 B07.11 | Başarılı | Yerel geçti | Aynı |
| B2 B10.10 | Başarılı | Yerel geçti | Aynı |
| B3 B01.1 | Başarılı | Yerel geçti | Aynı |
| B3 B01.2 | Başarılı | Yerel geçti | Aynı |
| B3 B01.3 | Başarılı | Yerel geçti | Aynı |
| B3 B01.4 | Başarılı | Yerel geçti | Aynı |
| B3 B01.5 | Başarılı | Yerel geçti | Aynı |
| B3 B01.6 | Başarılı | Yerel geçti | Aynı |
| B3 B01.7 | Başarılı | Yerel geçti | Aynı |
| B3 B01.8 | Başarılı | Yerel geçti | Aynı |
| B3 B02.1 | Başarılı | Yerel geçti | Aynı |
| B3 B02.2 | Başarılı | Yerel geçti | Aynı |
| B3 B02.3 | Başarılı | Yerel geçti | Aynı |
| B3 B02.4 | Başarılı | Yerel geçti | Aynı |
| B3 B02.5 | Başarılı | Yerel geçti | Aynı |
| B3 B02.6 | Başarılı | Yerel geçti | Aynı |
| B3 B04.4 | Başarılı | Yerel geçti | Aynı |
| B3 B04.5 | Başarılı | Yerel geçti | Aynı |
| B3 B04.6 | Başarılı | Yerel geçti | Aynı |
| B3 B04.7 | Başarılı | Yerel geçti | Aynı |
| B3 B04.8 | Başarılı | Yerel geçti | Aynı |
| B3 B04.9 | Başarılı | Yerel geçti | Aynı |
| B3 B04.10 | Başarılı | Yerel geçti | Aynı |
| B3 B04.11 | Başarılı | Yerel geçti | Aynı |
| B3 B04.12 | Çalıştırılamadı | Açık Y05 | Aynı |
| B3 B04.13 | Başarılı | Yerel geçti | Aynı |
| B3 B04.14 | Başarılı | Yerel geçti | Aynı |
| B3 B04.15 | Başarılı | Yerel geçti | Aynı |
| B3 B04.16 | Başarılı | Yerel geçti | Aynı |
| B3 B04.17 | Başarısız | Açık FX | Aynı |
| B3 B04.18 | Başarılı | Yerel geçti | Aynı |
| B3 B04.19 | Başarılı | Yerel geçti | Aynı |
| B3 B04.20 | Başarılı | Yerel geçti | Aynı |
| B3 B04.21 | Başarılı | Yerel geçti | Aynı |
| B3 B04.22 | Başarısız | Açık FX | Aynı |
| B3 B04.23 | Başarısız | Açık FX | Aynı |
| B3 B07.1 | Başarılı | Yerel geçti | Aynı |
| B3 B07.3 | Başarılı | Yerel geçti | Aynı |
| B3 B07.4 | Başarılı | Yerel geçti | Aynı |
| B3 B08.5 | Başarılı | Yerel geçti | Aynı |
| B3 B08.6 | Başarılı | Yerel geçti | Aynı |
| B3 B08.7 | Başarılı | Yerel geçti | Aynı |
| B3 B09.5 | Başarılı | Yerel geçti | Aynı |
| B3 B09.6 | Başarılı | Yerel geçti | Aynı |
