import test from "node:test";
import assert from "node:assert/strict";
import {checkGoogleMerchant} from "../app/lib/oauth/google-merchant-setup.server.js";

const old = "970000002", valid = "970000001", extra = "970000003";
const account = {id:"9900011111",loginAccountId:"9900011111"};

function denial(id, code) {
  return {code,status:code===401?"UNAUTHENTICATED":"PERMISSION_DENIED",details:[{
    "@type":"type.googleapis.com/google.rpc.ErrorInfo",domain:"merchantapi.googleapis.com",
    reason:"unauthorized",metadata:{REASON:"PERMISSION_DENIED_ACCOUNTS",ACCOUNT_IDS:"["+id+"]"}
  }]};
}

function setup(ids, {reject=denial(old,401), after=ids}={}) {
  const products=[], names=[];
  let reads=0;
  const fetchFn=async input=>{
    const url=new URL(input);
    if(url.hostname==="googleads.googleapis.com"){
      const links=reads++===0?ids:after;
      return Response.json({results:links.map(id=>({productLink:{
        type:"MERCHANT_CENTER",productLinkId:id,merchantCenter:{merchantCenterId:id},
        resourceName:"customers/"+account.id+"/productLinks/"+id
      }}))});
    }
    assert.equal(url.hostname,"merchantapi.googleapis.com");
    const id=url.pathname.split("/accounts/").at(-1).split("/")[0];
    if(url.pathname.endsWith("/products")){
      products.push(id);
      assert.equal(url.searchParams.get("pageSize"),"1");
      return Response.json({products:[{name:"accounts/"+id+"/products/tr~TR~silver"}]});
    }
    names.push(id);
    if(id===old)return Response.json({error:reject},{status:reject.code});
    return Response.json({accountId:id,name:"accounts/"+id,accountName:"Silver Jewelry"});
  };
  return {products,names,run:(options={})=>checkGoogleMerchant({
    account,accessToken:"local-access",developerToken:"local-developer",fetchFn,...options
  })};
}

for(const status of [401,403])for(const ids of [[old,valid],[valid,old]]){
  test("C07.43 verified alternative after "+status+" for "+ids.join(", "),async()=>{
    const x=setup(ids,{reject:denial(old,status)});
    const result=await x.run();
    assert.equal(result.stage,"verified");
    assert.equal(result.id,valid);
    assert.deepEqual(x.products,[valid]);
  });
}

test("C07.43 two accessible accounts remain selectable, list-only never reads products",async()=>{
  const x=setup([old,valid,extra]);
  const result=await x.run();
  assert.equal(result.stage,"select_merchant");
  assert.deepEqual(result.choices.map(c=>c.id),[valid,extra]);
  assert.deepEqual(x.products,[]);
  const y=setup([old,valid]);
  assert.equal((await y.run({listOnly:true})).stage,"select_merchant");
  assert.deepEqual(y.products,[]);
});

test("C07.43 denied choice never switches accounts and zero accessible does not connect",async()=>{
  const single=setup([old]);
  assert.deepEqual(await single.run(),{stage:"merchant_denied",choices:[]});
  assert.deepEqual(single.products,[]);
  const x=setup([old,valid]);
  assert.deepEqual(await x.run({choice:old}),{stage:"merchant_denied",choices:[]});
  assert.deepEqual(x.names,[old]);
  assert.deepEqual(x.products,[]);
});

test("C07.43 general auth, quota or unrelated denial stops discovery",async()=>{
  for(const reject of [{code:401,status:"UNAUTHENTICATED"},{code:403,status:"PERMISSION_DENIED"},
    {code:429,status:"RESOURCE_EXHAUSTED"},denial(extra,401),
    {...denial(old,403),details:[...denial(old,403).details,...denial(extra,403).details]}]){
    const x=setup([old,valid],{reject});
    await assert.rejects(x.run(),/GOOGLE_MERCHANT_HTTP_FAILED/);
    assert.deepEqual(x.names,[old]);
    assert.deepEqual(x.products,[]);
  }
});

test("C07.43 auto-selection requires the same links after product verification",async()=>{
  const x=setup([old,valid],{after:[extra,valid]});
  await assert.rejects(x.run(),/GOOGLE_MERCHANT_LINK_CHANGED/);
});
