# 05 · Teknik düzeltme dosyası

8c20cbab üzerine yerel çalışma kopyası. D01–D05, envanterdeki aynı numaralı satırlara bağlıdır. Beş öneri de yalnız inceleme içindir. Kod, test, SQL, sağlayıcı ve yapılandırma değişmedi. Uygulama öncesi OAuth veya ham kayıt için ilgili açık kapsam onayı, append-only kayıt, kesin yol listesi, koruma ve regresyon kanıtı gerekir. Aşağıda yalnız hedef satır aralığının yerine geçecek bloklar var. Testler çalıştırılmadı. Sağlayıcı provasında AGENTS.md kapsam tablosu ve normal akış önce gelir. Hata, eksik yanıt ve sınır aşımı senaryoları ayrı onayla ele alınır. Canlı olay sıklığı ölçülmedi.

## D01 · Google hesap keşfinde devam belirtecini doğrula

1. **Dosya** `app/lib/providers/google-account-discovery.server.js`
2. **Konum** `discoverGoogleAdsAccounts` 121–124
3. **Mevcut blok**

```js
      continue;
    }

    for (const row of result.results) {
```

4. **Teknik problem** Kök başına tek search var. Devam belirteci bulunan ilk sayfa tam sonuç gibi kabul edilebilir.
5. **Kök neden** REST istemcisi next_page_token alanını taşırken keşif yalnız results üzerinde dönüyor. 1000 benzersiz hesap sınırı sayfa bütünlüğünü kanıtlamıyor.
6. **Etki** İlk sayfa 1–1000 uygun hesap içeriyor ve devam varsa sonraki hesaplar eksik kalabilir. Bu durumun gerçek sağlayıcıda gözlendiği iddia edilmiyor.
7. **Önerilen blok**

```js
      continue;
    }

    if (result.next_page_token !== null && result.next_page_token !== "") {
      throw new Error("GOOGLE_ACCOUNT_DISCOVERY_INCOMPLETE");
    }
    for (const row of result.results) {
```

8. **Bağlantılar** app/lib/providers/google-ads-rest.server.js:439–482 search → app/lib/oauth/google-oauth-runtime.server.js:99–178 discoverWithCredential ve 293–339 callback, seçim aşaması. Kontrol catch dışında kalır. Yeni hata 401 taşımadığından 154–165 yenilemesini tetiklemez.
9. **Risk** Yüksek. İlk sayfayı göstermek yerine bu keşfin tüm kökleri durur. Tamamlanmış farklı kökleri de bu denemede seçmek mümkün olmaz. Kayıtlı hesap silme yok. 403 istisnaları korunur. Ek sayfa okumak ayrıca kota ve onay gerektirir.
10. **Kabul testi** null ve boş belirteç aynı listeyi üretir. Dolu belirteçte ikinci istek, verifiedAt sonucu, seçim stage veya token yenilemesi yok. 1000 ve 1001 benzersiz hesap eşiğini ve iki izinli dışlamayı ayrı kontrol et.

## D02 · Google Merchant son bağlantı okumasına yer ayır

1. **Dosya** `app/lib/refresh/google-raw-datasets.server.js`
2. **Konum** `createGoogleRawDatasetReader → run` 129–133
3. **Mevcut blok**

```js
    if(Object.keys(c.merchant).some(k=>initial.merchant?.[k]!==c.merchant[k])||before.filter(r=>r.merchantCenter.merchantCenterId===c.merchant.targetAccountId).length!==1)fail("merchant_target_not_linked");
    const source=await readMerchantProductSourceSnapshot({merchantId:c.merchant.targetAccountId,accessToken:current.tokenSet.access_token,
     fetchFn:async(url,init)=>{await guard();const r=await transport(url,{...init,signal:child});await guard();
      if(!r.ok)return r;const text=await r.text();parseGoogleRawJson(text);return new Response(text,{status:r.status,headers:r.headers});},signal:child,maxPages:l.maxPages,maxRows:Math.max(1,l.maxRows-totalRows),captureSource:true});
    totalRows+=source.records.length;if(totalRows>l.maxRows)fail("row_limit");
```

4. **Teknik problem** Satır hakkı kalmamışken alt okuyucuya en az bir ürün hakkı veriliyor.
5. **Kök neden** Math.max(1, …) alt okuyucu önkoşulunu karşılıyor ama ikinci links() sonucunu da bütçeden düşmek gerekiyor.
6. **Etki** İlk bağlantı kontrolüyle toplam 2000/2000 ise ürün sorgusu boş dönse bile ikinci aynı bağlantı en az 1 satır gerektirir. Başarılı tam sonuç olanaksızken kota harcanabilir. Üst sınırı aşan kayıt başarıya geçmez.
7. **Önerilen blok**

```js
    if(Object.keys(c.merchant).some(k=>initial.merchant?.[k]!==c.merchant[k])||before.filter(r=>r.merchantCenter.merchantCenterId===c.merchant.targetAccountId).length!==1)fail("merchant_target_not_linked");
    const remaining=l.maxRows-totalRows-before.length;
    if(remaining<0)fail("row_limit");
    const source=await readMerchantProductSourceSnapshot({merchantId:c.merchant.targetAccountId,accessToken:current.tokenSet.access_token,
     fetchFn:async(url,init)=>{await guard();const r=await transport(url,{...init,signal:child});await guard();
      if(!r.ok)return r;const text=await r.text();parseGoogleRawJson(text);return new Response(text,{status:r.status,headers:r.headers});},signal:child,maxPages:l.maxPages,maxRows:Math.max(1,remaining),captureSource:true});
    if(source.records.length>remaining)fail("row_limit");
    totalRows+=source.records.length;
```

8. **Bağlantılar** app/lib/refresh/google-raw-server.server.js:130 ve google-raw-request.server.js:9–20. Aynı okuyucuda :116–136 links iki kez toplamı artırıyor. app/lib/providers/google-product-identity-reader.server.js:57–62,99 en az bir kapasite istiyor.
9. **Risk** Orta. remaining=0 ve boş katalog hâlâ geçerli olabilir. Bu nedenle boşluğu kanıtlamak için o durumda çağrı sürer. Çok ürün varsa alt okuyucu daha erken MERCHANT_IDENTITY_ROW_LIMIT üretebilir. Önceden saklanan diğer aileleri silme veya tekrar gönderme yok.
10. **Kabul testi** maxRows=2000 ve tek bağlantıda ilk links sonrası toplam 2000 ise ürün HTTP sayısı 0. Toplam 1999 ve boş katalogda son bağlantı ile tam 2000 kabul. 1999 ve tek üründe dur. 1998 ve tek üründe iki bağlantı eşitse kabul. Bağlantı değişikliği hiçbir durumda başarılı sayılmasın.

## D03 · Meta opsiyonel katalog taramasında erken çıkışı görünür yap

1. **Dosya** `app/lib/refresh/meta-raw-datasets.server.js`
2. **Konum** `createMetaRawDatasetReader → run` 73–75
3. **Mevcut blok**

```js
     for(const adId of adIds){
      if(requests>=l.maxRequests-1||rows>=l.maxRows)break;
      await guard();checkPermission();
```

4. **Teknik problem** Katalog bilgisi özellikle istendiğinde kalan ilanlar atlanabiliyor.
5. **Kök neden** break sonrası :92 civarında complete:true ile yazım sürüyor. Sayaçlar ana sorguyu koruyor ancak katalog taramasının sonuna gelindiğini bildirmiyor.
6. **Etki** Örneğin maxRequests=3, izin denetimi ve hesap sayfası sonrası requests=2 ise ürün için ayrılan son hak nedeniyle ilk katalog çağrısı bile atlanabilir. Bu isteğe bağlı yolun etkin standart çağrısı saptanmadı.
7. **Önerilen blok**

```js
     for(const adId of adIds){
      if(requests>=l.maxRequests-1)fail("request_limit");
      if(rows>=l.maxRows)fail("row_limit");
      await guard();checkPermission();
```

8. **Bağlantılar** app/lib/refresh/meta-raw-server.server.js:35,109–110 varsayılan false. meta-raw-request.server.js standart çağrısı seçeneği açmıyor. Okuyucu :70–98 ve hata izin listesi :99–105.
9. **Risk** Yüksek ve koşullu. Yalnız açıkça tam katalog taraması istenirse uygulanmalı. Bu dalda ana hesap saklaması ve ürün aşaması da durur. İsteğe bağlı zenginleştirme kabul ediliyorsa değişiklik uygulanmamalı.
10. **Kabul testi** false ile mevcut iki aile sonucu değişmesin. true ve yetersiz istek veya satırda ilgili neden dönsün, eksik taramaya tam makbuz verilmesin. Son ilanla tam sınırda biten döngü başarıya devam etsin.

## D04 · Klaviyo bağımsız toplulaştırma okuyucusunda akışı sınırlı oku

1. **Dosya** `app/lib/providers/klaviyo-email-click-aggregate.server.js`
2. **Konum** `readKlaviyoEmailClickAggregate` 159–163
3. **Mevcut blok**

```js
    if (!response.ok) fail("KLAVIYO_CLICK_AGGREGATE_REQUEST_REJECTED");
    const body = await response.text();
    responseBytes += Buffer.byteLength(body, "utf8");
    if (responseBytes > maxBytes) fail("KLAVIYO_CLICK_AGGREGATE_RESPONSE_LIMIT_EXCEEDED");
    let payload;
```

4. **Teknik problem** 2.000.000 bayt kontrolü tamamı belleğe alınmış metinde yapılıyor.
5. **Kök neden** response.text() bitmeden sayaç ilerlemiyor.
6. **Etki** Tek büyük yanıt, reddedilmeden önce sınırdan büyük metin oluşturabilir. Bu modül için yalnız test ithalatı bulundu. Günlük ham okuyucuda aynı sorun varsayılmadı.
7. **Önerilen blok**

```js
    if (!response.ok) fail("KLAVIYO_CLICK_AGGREGATE_REQUEST_REJECTED");
    const reader = response.body?.getReader();
    if (!reader) fail("KLAVIYO_CLICK_AGGREGATE_RESPONSE_INVALID");
    const chunks = [];
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        responseBytes += part.value.byteLength;
        if (responseBytes > maxBytes) {
          void reader.cancel().catch(() => {});
          fail("KLAVIYO_CLICK_AGGREGATE_RESPONSE_LIMIT_EXCEEDED");
        }
        chunks.push(part.value);
      }
    } finally {
      reader.releaseLock();
    }
    const body = Buffer.concat(chunks).toString("utf8");
    let payload;
```

8. **Bağlantılar** tests/eo-06a-klaviyo-email-click-aggregate.test.js:3,34. app/lib/refresh/klaviyo-raw-datasets.server.js:82–89 kendi akış kontrolünü içerir.
9. **Risk** Düşük, kullanıma alınırsa. Gövdesiz veya yalnız text sunan test taşıyıcıları değişebilir. Sayaç çözülen metnin yeniden kodlanan uzunluğundan gerçek stream baytına geçer. Bu değer süreç RAM sınırı değildir.
10. **Kabul testi** İki sayfada toplam 2.000.000 bayt kabul. Bir sonraki baytta cancel çalışsın ve yeni istek olmasın. Parçalanmış çok baytlı karakter, boş gövde ve zaman aşımı davranışını denetle.

## D05 · Google günlük 200 rol ve teklif hedefi içinde yinelenen projeksiyon

1. **Dosya** `app/lib/database/google-report-product-registration.server.js`.
2. **Konum** Modülün 16. satırından sonra özel yardımcı, registerReviewedGoogleReportProduct 28–32 satırları. Sınırın kendisi app/lib/refresh/google-daily-product-identity.server.js:49 dailyTargets içinde.
3. **Mevcut blok**

```js
  const owner=source.owner, [table,nativeField]=roleFields[target.role];
  const product=source.datasets.find(dataset=>dataset.dataset==="product_performance");
  const page=product?.pages.find(item=>item.ref.page_id===target.pageId);
  const matches=projectStoredGoogleDataset(source,{googleDailyPackages:refreshClaim}).rows.filter(item=>item.table===table
    && item.row[nativeField]===target.identity.nativeId && item.row.provenance.sources.some(ref=>ref.page_id===target.pageId));
```

4. **Teknik problem** Her rol için kanıt yeniden seçilmeli. Bunun için değişmez kaynak kümesinin bütün satırları yeniden üretiliyor. Sınırı 200'den artırmak bu maliyeti büyütür.
5. **Kök neden** dailyTargets ilk projeksiyonu hedefleri oluşturmak için kullanıyor. Kayıt işlevi kaynak nesnesini alıyor ve aynı modda her çağrıda yeniden projekte edip filtreliyor. 74–80 civarında ön okuma kimliğe göre zaten tekilleştiriliyor. Tekrar eden işin tümü dış sağlayıcı çağrısı değildir.
6. **Etki** T hedefin tamamı kayda gelirse yalnız bu iki bölümde 1+T projeksiyon var. T=200 için 201. Öneriyle ilk hedef çıkarımı ve kayıt indeksi için toplam 2 kalır. Aynı teklif üç ayrı rolde yer alıyorsa 66×3=198 kabul, 67×3=201 ret olabilir. Günlük işlemde kaç saniye kazanılacağı ölçülmedi. 201. hedefi kabul etme yetkisi verilmez.
7. **Önerilen blok** İlk parçayı 16 sonrasına ekle. WeakMap yalnız doğrulanmış kaynak nesnesine bağlıdır. roleFields içindeki mevcut tablo ve alan çiftleri kullanılır. Birden çok satır aynı kimliğe aitse bütün bağlamlar korunur.

```js
const registrationIndexes = new WeakMap();

function registrationRows(source, daily, role, nativeId, pageId) {
  let modes = registrationIndexes.get(source);
  if (!modes) {
    modes = new Map();
    registrationIndexes.set(source, modes);
  }
  if (!modes.has(daily)) {
    const byRole = new Map();
    const projection = projectStoredGoogleDataset(source, {googleDailyPackages: daily});
    for (const [name, [table, field]] of Object.entries(roleFields)) {
      const byId = new Map();
      byRole.set(name, byId);
      for (const item of projection.rows) {
        if (item.table !== table) continue;
        const idValue = item.row[field];
        if (!byId.has(idValue)) byId.set(idValue, []);
        byId.get(idValue).push(item);
      }
    }
    modes.set(daily, byRole);
  }
  const bucket = modes.get(daily).get(role).get(nativeId) ?? [];
  return bucket.filter(item =>
    item.row[roleFields[role][1]] === nativeId &&
    item.row.provenance.sources.some(ref => ref.page_id === pageId));
}
```

28–32 yerine aşağıdaki bölüm gelir.

```js
  const owner=source.owner;
  const product=source.datasets.find(dataset=>dataset.dataset==="product_performance");
  const page=product?.pages.find(item=>item.ref.page_id===target.pageId);
  const matches=registrationRows(source, refreshClaim, target.role, target.identity.nativeId, target.pageId);
  if (signal?.aborted || now()>=deadlineAt) fail("STOPPED");
```

8. **Bağlantılar** app/lib/database/dataset-source-reader.server.js:4,13,136–140 derin dondurma ve WeakMap ile doğrulanmış nesne kimliğini sağlıyor. app/lib/providers/stored-dataset-projection.server.js:575 proje üreticisi. app/lib/refresh/google-raw-server.server.js:143–161 → google-daily-product-identity.server.js:11–50,55–119 → google-source-mapping-flow.server.js:18–33 bir ana ve en çok 199 ek plan. Kayıt dosyası :33–72 bağlam eşitliği, güncel mapping, süre, teklif özeti, onay, SQL ve birebir makbuz denetimleri her hedefte kalır. Aynı role ait birden fazla sayfada mevcut son hedef seçimi değişmez.
9. **Risk** Orta. Satırlar bellekte kaynak nesnesi yaşadığı sürece tutulur. Tek kimliğin çok satırı varsa sayfa filtresi hâlâ o kümede çalışır. İndeksin yetki, mapping, onay, süre, işlem veya SQL sonucunu saklamaması zorunludur. Dondurma garantisi kaldırılırsa öneri yeniden değerlendirilmeli. Kaynak yapısı veya projeksiyon seçenekleri değişirse anahtar kapsamı da denetlenmeli.
10. **Kabul testi** Aynı kaynakta 1, 198, 200 hedef için eski ve yeni seçilen her satırın kaynak sayfası, tablo, rol, merchant, dil, feed ve makbuz alanlarını karşılaştır. Kayıt projeksiyonu çağrısı mod başına 1 olsun. Aynı kimlik ve farklı kaynak nesnesinde yeni indeks, günlük ve diğer mod için ayrı sonuç gerekli. 201 hedefte plan ve kayıt başlamadan TARGET_LIMIT korunsun. İkinci hedefte mapping değişimi, iptal, bitmiş onay, farklı bağlam, hatalı makbuz ayrı ayrı durmalı. Aynı kanıtla süre, tepe bellek ve SQL sayısını karşılaştır. Kapsam matrisi PMax ve Shopping için üç rolü, Search için beklenen hedef yokluğunu içersin.
