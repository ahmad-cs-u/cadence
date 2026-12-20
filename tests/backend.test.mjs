import {test} from "node:test";
import assert from "node:assert/strict";
import {handleWorkspace} from "../lib/backend.mjs";
import {initial} from "../lib/student.mjs";
import {createHash} from "node:crypto";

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

test("confirmation binds the returned code to the signup browser and consumes the verifier once",async()=>{
  const jar=new Map();
  jar.set=(key,value,options)=>Map.prototype.set.call(jar,key,{value,...options});
  const calls=[];
  const send=async(url,options)=>{
    calls.push({url:new URL(url),body:JSON.parse(options.body)});
    if(url.includes("/signup"))return Response.json({id:"user"});
    return Response.json({access_token:"access",refresh_token:"refresh",expires_in:3600});
  };
  const post=body=>handleWorkspace(request("POST",body),jar,config,send);
  const signup=await post({action:"signup",email:"u@example.org",password:"test-only"});
  assert.deepEqual(await signup.json(),{confirm:true});
  assert.equal(calls[0].url.searchParams.get("redirect_to"),origin+"/");
  const secret=jar.get("cadence-signup-verifier");
  assert.ok(secret.httpOnly && secret.secure);
  assert.equal(calls[0].body.code_challenge_method,"s256");
  assert.equal(calls[0].body.code_challenge,createHash("sha256").update(secret.value).digest("base64url"));
  const callback={action:"confirm",code:"confirmation-code"};
  assert.equal((await handleWorkspace(request("POST",callback),new Map(),config,send)).status,400);
  assert.deepEqual(await (await post(callback)).json(),{signedIn:true});
  assert.equal(calls[1].url.searchParams.get("grant_type"),"pkce");
  assert.deepEqual(calls[1].body,{auth_code:callback.code,code_verifier:secret.value});
  assert.equal(jar.get("cadence-access").value,"access");
  assert.equal(jar.get("cadence-refresh").value,"refresh");
  assert.equal(jar.get("cadence-signup-verifier").maxAge,0);
  assert.equal((await post(callback)).status,400);
  assert.equal(calls.length,2);
});

test("failed email exchange and unconfirmed sign-in give actionable messages without setting a session",async()=>{
  const jar=new Map([["cadence-signup-verifier",{value:"temporary"}]]);
  const send=async()=>Response.json({error_code:"email_not_confirmed"},{status:400});
  const post=body=>handleWorkspace(request("POST",body),jar,config,send);
  const error=await post({action:"confirm",code:"expired-code"});
  assert.match((await error.json()).error,/expired/);
  const login=await post({action:"login",email:"u@example.org",password:"test-only"});
  assert.equal((await login.json()).code,"unconfirmed");
  assert.equal(jar.size,1);
});

test("resending a confirmation binds the latest link and never resends a password",async()=>{
  const jar=new Map();
  jar.set=(key,value,options)=>Map.prototype.set.call(jar,key,{value,...options});
  const calls=[];
  const send=async(url,opts)=>{
    calls.push({url:new URL(url),body:JSON.parse(opts.body)});
    return Response.json({});
  };
  const post=action=>handleWorkspace(request("POST",{action,email:"u@example.org",password:"test-only"}),jar,config,send);
  await post("signup");
  const previous=jar.get("cadence-signup-verifier").value;
  assert.deepEqual(await (await post("resend")).json(),{confirm:true});
  const secret=jar.get("cadence-signup-verifier");
  assert.notEqual(secret.value,previous);
  assert.ok(secret.httpOnly);
  assert.equal(calls[1].url.pathname,"/auth/v1/resend");
  assert.equal(calls[1].url.searchParams.get("redirect_to"),origin+"/");
  assert.deepEqual(calls[1].body,{email:"u@example.org",type:"signup",code_challenge_method:"s256",
    code_challenge:createHash("sha256").update(secret.value).digest("base64url")});
});

test("sign in uses the password endpoint and leaves existing signup state intact on failure",async()=>{
  const jar=new Map();
  const send=async url=>{
    assert.ok(url.endsWith("/token?grant_type=password"));
    return Response.json({error_code:"invalid_credentials"},{status:400});
  };
  const result=await handleWorkspace(request("POST",{action:"login",email:"u@example.org",password:"testme"}),jar,config,send);
  assert.match((await result.json()).error,/Email or password incorrect/);
  assert.equal(jar.size,0);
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

test("marks saving is advertised only after the database upgrade, including on new accounts",async()=>{
  const jar=new Map([["cadence-access",{value:"test-token"}]]);
  const data=initial("2026-12-20",false);
  for(const workspace of [null,{revision:1,data},{revision:0,data:null,marksEnabled:true},{revision:1,data,marksEnabled:true}]){
    const send=async url=>Response.json(url.endsWith("/user")?{id:"u"}:workspace);
    const response=await handleWorkspace(request(),jar,config,send);
    assert.equal(response.status,200);
    const loaded=await response.json();
    assert.equal(loaded.marksEnabled,workspace?.marksEnabled===true);
    assert.deepEqual(loaded.data,workspace?.data??null);
  }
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
  assert.equal(jar.get("cadence-refresh").maxAge,undefined);
  jar.delete("cadence-access");
  assert.equal((await (await run(request())).json()).user.id,"u");
  assert.equal(jar.get("cadence-access").value,"access");
  assert.equal(jar.get("cadence-refresh").maxAge,undefined);
  await run(request("DELETE"));
  for (const opts of jar.values()) assert.equal(opts.maxAge,0);
});
