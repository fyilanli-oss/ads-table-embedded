import test from "node:test";
import assert from "node:assert/strict";
import {installDailyProductsFixture} from "./fixtures/daily-products-fixture.js";
import {googleRawDatasetsFixture} from "./fixtures/google-raw-datasets-fixture.js";
import {metaRawDatasetsFixture} from "./fixtures/meta-raw-datasets-fixture.js";
import {klaviyoRawDatasetsFixture} from "./fixtures/klaviyo-raw-datasets-fixture.js";
import {createMetaDailyRefreshExecution} from "../app/lib/refresh/meta-raw-server.server.js";
import {createGoogleDailyRefreshExecution} from "../app/lib/refresh/google-daily-refresh.server.js";
import {createKlaviyoDailyRefreshExecution} from "../app/lib/refresh/klaviyo-daily-refresh.server.js";

for (const [provider,fixture,start] of [
  ["Meta",metaRawDatasetsFixture,createMetaDailyRefreshExecution],
  ["Google",()=>googleRawDatasetsFixture({merchant:true, googleProducts:1}),createGoogleDailyRefreshExecution],
  ["Klaviyo",()=>klaviyoRawDatasetsFixture({linkClicksReady:true}),createKlaviyoDailyRefreshExecution],
]) test("F02.1 F06.8 F08.10 "+provider+" stops before provider traffic when Products was removed",async()=>{
  const x=fixture(), {options}=x;
  const scopes=await installDailyProductsFixture({x,options},false);
  const send=options.fetchFn, hosts=[];
  options.fetchFn=(url,init)=>{
    hosts.push(new URL(url).hostname);
    return send(url,init);
  };
  let deliveries=0;
  const result=await start({...options,deliver:async()=>{deliveries++;}}).run();
  assert.deepEqual(scopes,["scope"]);
  assert.deepEqual(hosts,["partners.shopify.com",x.plan.target.shopDomain]);
  assert.equal(result.status,"stopped");
  assert.equal(result.reason,"authority_required");
  assert.equal(result.reservationMayExist,false);
  assert.equal(result.sourceStored,false);
  assert.equal(result.DatasetWritePerformed,false);
  assert.equal(x.writes.length,0);
  assert.equal(deliveries,0);
  assert.equal(x.f.state.stops,1);
});
