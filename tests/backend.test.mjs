import {test} from "node:test";
import assert from "node:assert/strict";
import {handleWorkspace} from "../lib/backend.mjs";
import {initial} from "../lib/student.mjs";

const config={SUPABASE_URL:"https://example.supabase.co",SUPABASE_PUBLISHABLE_KEY:"sb_publishable_example"};
const origin="https://cadence.example";
function request(method="GET",body,from=origin) {
  return new Request(origin+"/api/workspace",{method,headers:{origin:from,"content-type":"application/json","x-cadence":"1"},body:JSON.stringify(body)});
}

test("guest mode, same-origin checks and unverified writes",async()=>{
  const jar=new Map();
  const guest=await handleWorkspace(request(),jar,{});
  assert.deepEqual(await guest.json(),{configured:false});
  assert.equal((await handleWorkspace(request("PUT",{},"https://elsewhere.example"),jar,config)).status,403);
  assert.equal((await handleWorkspace(request("PUT",{}),jar,config)).status,401);
});

test("authenticated API sends a user token to RPCs, rejects invalid saves and handles stale revisions",async()=>{
  const jar=new Map([["cadence-access",{value:"test-token"}]]);
  const data=initial("2026-12-20",false);
  const send=async (url,opts)=>{
    assert.equal(opts.headers.Authorization,"Bearer test-token");
    if (url.endsWith("/user")) return Response.json({id:"u",email:"u@example.org"});
    if (url.endsWith("/cadence_load")) return Response.json({revision:1,data});
    assert.ok(url.endsWith("/cadence_save"));
    const body=JSON.parse(opts.body);
    assert.deepEqual(body.payload,data);
    return Response.json(body.expected===1?2:0);
  };
  const run=(method,payload)=>handleWorkspace(request(method,payload),jar,config,send);
  const loaded=await run("GET");
  assert.match(loaded.headers.get("cache-control"),/no-store/);
  assert.deepEqual((await loaded.json()).data,data);
  const change={account:"u",data,revision:1};
  assert.equal((await run("PUT",{...change,account:"other"})).status,409);
  assert.equal((await run("PUT",{...change,data:{...data,target:0}})).status,422);
  assert.deepEqual(await (await run("PUT",change)).json(),{revision:2});
  assert.equal((await run("PUT",{...change,revision:0})).status,409);
});

test("sign-in and refresh keep tokens in HttpOnly cookies, logout expires them",async()=>{
  const jar=new Map();
  jar.set=(key,value,options)=>Map.prototype.set.call(jar,key,{value,...options});
  const send=async url=>{
    if(url.endsWith("/user")) return Response.json({id:"u"});
    if(url.includes("token?grant_type=")) return Response.json({access_token:"access",refresh_token:"refresh",expires_in:3600});
    return Response.json(null);
  };
  const run=req=>handleWorkspace(req,jar,config,send);
  const login=await run(request("POST",{action:"login",email:"u@example.org",password:"test-only"}));
  assert.deepEqual(await login.json(),{signedIn:true});
  for (const opts of jar.values()) {
    assert.ok(opts.secure && opts.httpOnly);
    assert.equal(opts.sameSite,"lax");
  }
  jar.delete("cadence-access");
  assert.equal((await (await run(request())).json()).user.id,"u");
  assert.equal(jar.get("cadence-access").value,"access");
  await run(request("DELETE"));
  for (const opts of jar.values()) assert.equal(opts.maxAge,0);
});
