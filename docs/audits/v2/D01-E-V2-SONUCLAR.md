# D01 · E grubu · 25 Aralık 2026

**Faz 1 E grubu kayıtlı istisnalarla kapatıldı.** Bağımsız denetçi [V2 kapsamındaki](D01-E-V2.md) 116 senaryoyu tekrarladı. Son iki tur arasında yalnız E10.10 başarısızdan başarılıya geçti.

| Ürün sürümü | Başarılı | Başarısız | Tamamlanamadı |
|---|---:|---:|---:|
| 2821363c | 109 | 5 | 2 |
| e4027147 | 111 | 3 | 2 |
| f4042399 | 112 | 2 | 2 |

E10.10 kapsamında Shopify, Meta, Google ve Klaviyo işlem sonucu doğrulanamadığında kullanıcıya yanlış sonuç bildirmedi. Shopify yeniden açıldığında tek etkin kurulum korundu. Klaviyo güncel 120 USD okunana kadar önceki 90 USD tutarını güncel olarak sunmadı.

## Başarı sayılmayan sonuçlar

| Senaryo | Gözlem ve karar |
|---|---|
| E03.7 | Eski Google Ads hesabında Merchant seçimi gereksinimi ekranda görünmedi. Eski sürümden taşınacak canlı müşteri bulunmadığı için bu geçiş üretim öncesi kapsam dışında tutuldu. Senaryo korunuyor. |
| E08.4 | Merchant seçimi okundu. İlk iş için kota hazırlığı otomatik tamamlanmadı. [D02 · C07.42 ile birlikte](D02-REFRESH.md#e084) açık. |
| E03.6 | SQL çağrı kapsamı 67/70. Aşağıdaki üç çağrı bu turda çalışmadı. |
| E06.13 | Aynı üç çağrının yetkili rollerle yürütülmesi bu turda doğrulanamadı. |

- operations.apply_refresh_entitlement_snapshot için [önceki E01.5 yerel doğrulaması](D01-E01-5/entitlement.json) korunuyor. Bu turun sayısına eklenmedi.
- integrations.commit_google_refresh_renewal [D02 günlük yenileme](D02-REFRESH.md#e0613-google) kapsamında açık.
- app.select_reporting_currency [EO-07-A raporlama dövizi](D01-B3-FX.md#e0613-doviz) kapsamında açık.

## Denetim sınırı

Ürün f40423998a84d82ee45fa5fed3a8585f7f81570f, senaryo kaydı aac1d5be603e1f6f446313434a3ca2110047a0c0. İzole PostgreSQL ve sentetik dış servis yanıtları kullanıldı. Tekrar adımları ayrı ayrı yürütüldü. Canlı sağlayıcı ve görsel kabul kapsam dışı. E01.5 ilk istek kontrolü geçti. E04.9 güncel V2 beklentisiyle geçti.

Yerel kanıt paketi D01-E-V2-f4042399.zip · SHA-256 82d2cd6e22cdaa36eec208d566536387758d008118a161f22eeaf61df09470bb. Aşağıdaki 216 kanıt başvurusu paketteki dosyalara aittir.

## Senaryo sonuçları

| Senaryo ve beklenti | Sonuç | Paket içindeki kanıt |
|---|---|---|
| [E01.1](D01-E-V2.md#L25) | Başarılı | — proof/clean.json#install,start,shop |
| [E01.2](D01-E-V2.md#L26) | Başarılı | — proof/clean.json#login,start,shop |
| [E01.3](D01-E-V2.md#L27) | Başarılı | — proof/bound.json#products1,settings,before |
| [E01.4](D01-E-V2.md#L28) | Başarılı | — proof/clean.json#products,loaded,shop |
| [E01.5](D01-E-V2.md#L29) | Başarılı | — proof/offline.json#setup,verify,requests |
| [E01.6](D01-E-V2.md#L30) | Başarılı | — proof/clean.json#Mcallback,Mstaged,start |
| [E01.7](D01-E-V2.md#L31) | Başarılı | — proof/clean.json#Mpicked,start |
| [E01.8](D01-E-V2.md#L32) | Başarılı | — proof/clean.json#Mreported,Mconnected,start |
| [E01.9](D01-E-V2.md#L33) | Başarılı | — proof/clean.json#loaded,Mread |
| [E01.10](D01-E-V2.md#L34) | Başarılı | — proof/clean.json#Mread,Msource,Mcalls |
| [E01.11](D01-E-V2.md#L35) | Başarılı | — proof/clean.json#Gcallback,Gstaged,start |
| [E01.12](D01-E-V2.md#L36) | Başarılı | — proof/clean.json#Gpicked,start |
| [E01.13](D01-E-V2.md#L37) | Başarılı | — proof/clean.json#Greported,Gconnected,start |
| [E01.14](D01-E-V2.md#L38) | Başarılı | — proof/clean.json#Gselect_merchant,Gread,start |
| [E01.15](D01-E-V2.md#L39) | Başarılı | — proof/clean.json#loaded,Gread |
| [E01.16](D01-E-V2.md#L40) | Başarılı | — proof/clean.json#Gread,Gsource,Gproducts,Gcalls |
| [E01.17](D01-E-V2.md#L41) | Başarılı | — proof/clean.json#Kcallback,Kstaged,start |
| [E01.18](D01-E-V2.md#L42) | Başarılı | — proof/savedK.json#select,spendModal,sentFields,saved<br>— proof/clean.json#Kpick,Kconnected |
| [E01.19](D01-E-V2.md#L43) | Başarılı | — proof/clean.json#Kcomplete,Kread,start |
| [E01.20](D01-E-V2.md#L44) | Başarılı | — proof/clean.json#Kconnected,Kread,start |
| [E01.21](D01-E-V2.md#L45) | Başarılı | — proof/clean.json#loaded,Kread |
| [E01.22](D01-E-V2.md#L46) | Başarılı | — proof/clean.json#Kread,Ksource,Kcalls |
| [E01.23](D01-E-V2.md#L47) | Başarılı | — proof/clean.json#shop,start |
| [E01.24](D01-E-V2.md#L48) | Başarılı | — proof/clean.json#login,shop,Mread,Gread,Kread<br>— proof/renewGfalse.json#previous,current,events |
| [E01.25](D01-E-V2.md#L49) | Başarılı | — proof/clean.json#start,afterM,afterG,afterK |
| [E01.26](D01-E-V2.md#L50) | Başarılı | — proof/clean.json#loaded,start,Msource,Gsource,Ksource,Mread,Gread,Kread |
| [E02.1](D01-E-V2.md#L58) | Başarılı | — inventory.json<br>— postgres.json |
| [E02.2](D01-E-V2.md#L59) | Başarılı | — inventory.json<br>— postgres.json |
| [E02.3](D01-E-V2.md#L60) | Başarılı | — inventory.json<br>— postgres.json |
| [E02.4](D01-E-V2.md#L61) | Başarılı | — inventory.json<br>— postgres.json |
| [E02.5](D01-E-V2.md#L62) | Başarılı | — inventory.json<br>— postgres.json |
| [E02.6](D01-E-V2.md#L63) | Başarılı | — inventory.json<br>— proof/clean.json#install<br>— proof/duplicate.json#correct |
| [E02.7](D01-E-V2.md#L64) | Başarılı | — inventory.json<br>— postgres.json |
| [E03.1](D01-E-V2.md#L72) | Başarılı | — proof/clean.json#login,shop,start,loaded<br>— proof/bound.json#products1,orders1 |
| [E03.2](D01-E-V2.md#L73) | Başarılı | — proof/clean.json#Mread,loaded,start |
| [E03.3](D01-E-V2.md#L74) | Başarılı | — proof/clean.json#Gread,loaded,start |
| [E03.4](D01-E-V2.md#L75) | Başarılı | — proof/clean.json#Kread,loaded,start |
| [E03.5](D01-E-V2.md#L76) | Başarılı | — proof/clean.json#Mread,Gread,Kread,start<br>— inventory.json |
| [E03.6](D01-E-V2.md#L77) | Çalıştırılamadı | — proof/clean.json#loaded,Msource,Gsource,Ksource<br>— inventory.json |
| [E03.7](D01-E-V2.md#L78) | Başarısız | — proof/upgrade.json#legacy,priorSchema,migration,loaded,start,Gread,Gproducts,Kread<br>— proof/clean.json#loaded |
| [E04.1](D01-E-V2.md#L86) | Başarılı | — proof/install-before.json#install,committed |
| [E04.2](D01-E-V2.md#L87) | Başarılı | — proof/pauseS.json#ask,reopen,final |
| [E04.3](D01-E-V2.md#L88) | Başarılı | — proof/Mcallback-before.json#Mcallback,committed |
| [E04.4](D01-E-V2.md#L89) | Başarılı | — proof/pendingM.json#source,count,committed<br>— proof/pauseM.json#reopen |
| [E04.5](D01-E-V2.md#L90) | Başarılı | — proof/Gcallback-before.json#Gcallback,committed |
| [E04.6](D01-E-V2.md#L91) | Başarılı | — proof/pendingG.json#source,count,committed<br>— proof/pauseG.json#reopen |
| [E04.7](D01-E-V2.md#L92) | Başarılı | — proof/store_provider_credential_envelope-before.json#Kcallback,committed,reopen<br>— proof/stage_provider_account_selection-before.json#Kcallback,committed,reopen<br>— proof/complete_oauth_transaction-before.json#Kcallback,committed,reopen |
| [E04.8](D01-E-V2.md#L93) | Başarılı | — proof/pendingK.json#source,count,committed<br>— proof/pauseK.json#reopen |
| [E04.9](D01-E-V2.md#L94) | Başarılı | — proof/pauseM.json#Mreconcile<br>— proof/pauseG.json#Greconcile<br>— proof/pauseS.json#reopen<br>— proof/handoff.json#continue,spendModal,closed,pause,newMount,beforeSave,noRefresh<br>— proof/samePage.json#continue,spendModal,resumed,beforeSave,noRefresh<br>— proof/pauseK.json#Kstatus |
| [E04.10](D01-E-V2.md#L95) | Başarılı | — proof/pauseM.json#before,final<br>— proof/pauseG.json#before,final<br>— proof/pauseK.json#before,final<br>— proof/shopOther.json#before,failed,final |
| [E05.1](D01-E-V2.md#L103) | Başarılı | — proof/duplicate.json#install,again,first |
| [E05.2](D01-E-V2.md#L104) | Başarılı | — proof/bound.json#products1,products2,orders1,orders2 |
| [E05.3](D01-E-V2.md#L105) | Başarılı | — proof/duplicate.json#Mcallback,Mcallback2,first |
| [E05.4](D01-E-V2.md#L106) | Başarılı | — proof/duplicate.json#Mselect_accounts2,Mselect_reporting2,first |
| [E05.5](D01-E-V2.md#L107) | Başarılı | — proof/duplicate.json#Gcallback,Gcallback2,first |
| [E05.6](D01-E-V2.md#L108) | Başarılı | — proof/duplicate.json#Gselect_accounts2,Gselect_reporting2,first |
| [E05.7](D01-E-V2.md#L109) | Başarılı | — proof/duplicate.json#Gselect_merchant,Gselect_merchant2,first |
| [E05.8](D01-E-V2.md#L110) | Başarılı | — proof/duplicate.json#Kcallback,Kcallback2,Kpick,Kpick2,first |
| [E05.9](D01-E-V2.md#L111) | Başarılı | — proof/duplicate.json#Kcomplete,Kcomplete2,first |
| [E05.10](D01-E-V2.md#L112) | Başarılı | — proof/duplicate.json#Kupdate,Kupdate2,update |
| [E05.11](D01-E-V2.md#L113) | Başarılı | — proof/duplicate.json#Kcorrect,Kcorrect2,correct |
| [E05.12](D01-E-V2.md#L114) | Başarılı | — proof/changes.json#afterUpdates,updates |
| [E05.13](D01-E-V2.md#L115) | Başarılı | — proof/duplicate.json#correct,open1,open2,final |
| [E06.1](D01-E-V2.md#L123) | Başarılı | — proof/clean.json#install,login,shop |
| [E06.2](D01-E-V2.md#L124) | Başarılı | — proof/bound.json#products1,orders1 |
| [E06.3](D01-E-V2.md#L125) | Başarılı | — proof/clean.json#Mcallback,Mconnected<br>— proof/access.json#sourceRoleM |
| [E06.4](D01-E-V2.md#L126) | Başarılı | — proof/clean.json#Gcallback,Gconnected<br>— proof/access.json#sourceRoleG |
| [E06.5](D01-E-V2.md#L127) | Başarılı | — proof/changes.json#Gchange_merchant,afterMerchant,merchantView |
| [E06.6](D01-E-V2.md#L128) | Başarılı | — proof/savedK.json#select,spendModal,sentFields,saved |
| [E06.7](D01-E-V2.md#L129) | Başarılı | — proof/duplicate.json#first,update,correct |
| [E06.8](D01-E-V2.md#L130) | Başarılı | — proof/clean.json#Mread,Gread,Kread<br>— proof/renew.json#start,current,final<br>— proof/renewGfalse.json#events |
| [E06.9](D01-E-V2.md#L131) | Başarılı | — proof/reconnect.json#Moff,afterM,Goff,afterG,Koff,afterK |
| [E06.10](D01-E-V2.md#L132) | Başarılı | — inventory.json |
| [E06.11](D01-E-V2.md#L133) | Başarılı | — inventory.json |
| [E06.12](D01-E-V2.md#L134) | Başarılı | — inventory.json<br>— proof/access.json#routemeta,loadQuotaContextG,currentK<br>— proof/separation.json#coordIdentity,appQuota |
| [E06.13](D01-E-V2.md#L135) | Çalıştırılamadı | — inventory.json<br>— proof/access.json#sourceRoleG,sourceRoleM,sourceRoleK<br>— proof/separation.json#datasetmeta,datasetgoogle,datasetklaviyo<br>— proof/legacyAuth.json#invalidate,establish,deletePkce,deleteCredential<br>— proof/alternative.json#reconnect,cancel<br>— proof/regrant.json#readRenewal,warning,Srevoke_products |
| [E07.1](D01-E-V2.md#L143) | Başarılı | — E07.json<br>— inventory.json |
| [E07.2](D01-E-V2.md#L144) | Başarılı | — E07.json<br>— inventory.json |
| [E07.3](D01-E-V2.md#L145) | Başarılı | — E07.json<br>— inventory.json |
| [E07.4](D01-E-V2.md#L146) | Başarılı | — E07.json<br>— inventory.json |
| [E07.5](D01-E-V2.md#L147) | Başarılı | — E07.json<br>— inventory.json |
| [E07.6](D01-E-V2.md#L148) | Başarılı | — E07.json<br>— proof/clean.json#Mread,Gread,Msource,Gsource |
| [E07.7](D01-E-V2.md#L149) | Başarılı | — E07.json<br>— inventory.json |
| [E07.8](D01-E-V2.md#L150) | Başarılı | — E07.json<br>— inventory.json |
| [E08.1](D01-E-V2.md#L158) | Başarılı | — E08.json<br>— proof/clean.json#shop,start |
| [E08.2](D01-E-V2.md#L159) | Başarılı | — E08.json<br>— proof/clean.json#Mread,start<br>— proof/access.json#routemeta |
| [E08.3](D01-E-V2.md#L160) | Başarılı | — E08.json<br>— proof/clean.json#Gread,start<br>— proof/access.json#routegoogle_ads |
| [E08.4](D01-E-V2.md#L161) | Başarısız | — E08.json<br>— proof/bound.json#quota,settings |
| [E08.5](D01-E-V2.md#L162) | Başarılı | — E08.json<br>— proof/clean.json#Kread,Ksource,start |
| [E08.6](D01-E-V2.md#L163) | Başarılı | — E08.json<br>— proof/clean.json#start<br>— proof/access.json#currentM |
| [E08.7](D01-E-V2.md#L164) | Başarılı | — E08.json<br>— proof/access.json#routeshopify_admin,routemeta,routegoogle_ads,routeklaviyo<br>— proof/clean.json#start |
| [E08.8](D01-E-V2.md#L165) | Başarılı | — E08.json<br>— proof/offline.json#setup,verify,requests |
| [E08.9](D01-E-V2.md#L166) | Başarılı | — E08.json<br>— proof/reconnect.json#before,afterM,afterG,afterK |
| [E08.10](D01-E-V2.md#L167) | Başarılı | — E08.json<br>— proof/bound.json#quota<br>— proof/clean.json#start |
| [E09.1](D01-E-V2.md#L175) | Başarılı | — proof/clean.json#shop,start<br>— E09.json |
| [E09.2](D01-E-V2.md#L176) | Başarılı | — proof/clean.json#Mread,start<br>— E09.json |
| [E09.3](D01-E-V2.md#L177) | Başarılı | — proof/clean.json#Gread,start<br>— E09.json |
| [E09.4](D01-E-V2.md#L178) | Başarılı | — proof/clean.json#Kread,start<br>— E09.json |
| [E09.5](D01-E-V2.md#L179) | Başarılı | — proof/renew.json#previous,current<br>— proof/renewGtrue.json#previous,current,Gchange_reporting |
| [E09.6](D01-E-V2.md#L180) | Başarılı | — proof/changes.json#Mview,Gview,afterM,afterG |
| [E09.7](D01-E-V2.md#L181) | Başarılı | — proof/changes.json#afterMerchant,merchantView |
| [E09.8](D01-E-V2.md#L182) | Başarılı | — proof/reconnect.json#before,prior |
| [E09.9](D01-E-V2.md#L183) | Başarılı | — proof/reconnect.json#before,afterK |
| [E09.10](D01-E-V2.md#L184) | Başarılı | — E09.json<br>— proof/clean.json#start<br>— proof/changes.json#afterG<br>— proof/reconnect.json#afterK |
| [E10.1](D01-E-V2.md#L192) | Başarılı | — proof/install-before.json#install,committed |
| [E10.2](D01-E-V2.md#L193) | Başarılı | — proof/products-before.json#products,reopen<br>— proof/orders-before.json#orders,reopen<br>— proof/grantproducts.json#return,reopen<br>— proof/grantorders.json#return,reopen |
| [E10.3](D01-E-V2.md#L194) | Başarılı | — proof/Mcallback-before.json#Mcallback,committed,reopen |
| [E10.4](D01-E-V2.md#L195) | Başarılı | — proof/Mreport-before.json#committed,reopen<br>— proof/uiMbefore.json#screen,committed |
| [E10.5](D01-E-V2.md#L196) | Başarılı | — proof/Gcallback-before.json#Gcallback,committed,reopen |
| [E10.6](D01-E-V2.md#L197) | Başarılı | — proof/Greport-before.json#committed,reopen<br>— proof/uiGbefore.json#screen,committed<br>— proof/merchant-before.json#committed,reopen |
| [E10.7](D01-E-V2.md#L198) | Başarılı | — proof/handoff.json#spendModal,pause<br>— proof/Kcost-before.json#Kcomplete,committed,reopen |
| [E10.8](D01-E-V2.md#L199) | Başarılı | — proof/Kupdate-before.json#Kupdate,committed,reopen |
| [E10.9](D01-E-V2.md#L200) | Başarılı | — proof/shopifyScreenlost.json#response,committed,reopen,after<br>— proof/statuslost.json#screen,check,checkedScreen,committed,after<br>— proof/install-lost.json#install,committed,final<br>— proof/uiMlost.json#screen,committed,reopen<br>— proof/uiGlost.json#screen,committed,reopen<br>— proof/Kupdate-lost.json#Kupdate,committed,reopen,final |
| [E10.10](D01-E-V2.md#L201) | Başarılı | — proof/shopifyScreenblind.json#response,committed,reopen,after<br>— proof/install-blind.json#blind,committed<br>— proof/uiMblind.json#screen,check,committed,reopen<br>— proof/uiGblind.json#screen,check,committed,reopen<br>— proof/Kui.json#screen,blocked,saved<br>— proof/statusblind.json#check,checkedScreen,restoredCheck,restoredScreen,committed,after<br>— proof/shopifyScreenlost.json#response,committed,after |
| [E10.11](D01-E-V2.md#L202) | Başarılı | — proof/shopifyScreenlost.json#response,committed,reopen,after<br>— proof/statuslost.json#screen,check,checkedScreen,committed,after<br>— proof/install-lost.json#install,committed,final<br>— proof/uiMlost.json#screen,committed,reopen<br>— proof/uiGlost.json#screen,committed,reopen<br>— proof/Kupdate-lost.json#Kupdate,committed,reopen,final<br>— proof/Kui.json#reopen<br>— proof/uiMblind.json#reopen<br>— proof/uiGblind.json#reopen<br>— proof/statusblind.json#reopen<br>— proof/shopifyScreenblind.json#reopen |
| [E10.12](D01-E-V2.md#L203) | Başarılı | — proof/shopOther.json#prior,before,committed,reopen<br>— proof/Mreport-before.json#prior,before,committed,reopen<br>— proof/merchant-before.json#prior,before,committed,reopen<br>— proof/Kupdate-before.json#prior,before,committed,reopen |
