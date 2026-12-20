import { validate } from "./academic.mjs";
import { createHash, randomBytes } from "node:crypto";

const access = "cadence-access";
const refresh = "cadence-refresh";
const verifier = "cadence-signup-verifier";
const reply = (data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail = (message,status,code)=>reply({error:message,code},status);

async function bodyOf(request,limit) {
  if (request.headers.get("content-type")?.split(";")[0]!=="application/json" ||
      Number(request.headers.get("content-length"))>limit || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes=0, body="";
  for (;;) {
    const {done,value}=await reader.read();
    if (done) break;
    bytes+=value.length;
    if(bytes>limit) {await reader.cancel();return null;}
    body+=decoder.decode(value,{stream:true});
  }
  try { return JSON.parse(body+decoder.decode()); } catch { return null; }
}

// No privileged key. Both RPCs execute with the student's access token and Postgres RLS.
export async function handleWorkspace(request, jar, env=process.env, send=fetch) {
  const url = env.SUPABASE_URL?.trim().replace(/\/$/,"");
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const method = request.method;
  if (method!=="GET") {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host") || new URL(request.url).host;
    if (![ "https://"+host, "http://"+host ].includes(origin) ||
        request.headers.get("x-cadence")!=="1") return fail("Invalid request origin.",403);
  }
  if (!url && !key && method==="GET") return reply({configured:false});
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !key?.startsWith("sb_publishable_"))
    return fail("Check SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in .env.local.",503);

  const options = {httpOnly:true, sameSite:"lax", path:"/api/workspace",
    secure:env.VERCEL==="1" || new URL(request.url).protocol==="https:"};
  function store(token) {
    // Browser-session cookies. Supabase still checks token expiration on every load.
    const lifetime=token ? options : {...options,maxAge:0};
    jar.set(access, token?.access_token || "",lifetime);
    jar.set(refresh, token?.refresh_token || "",lifetime);
  }
  function finishSignIn(session) {
    if (!session?.access_token || !session.refresh_token) return fail("Could not start a session.",502);
    store(session);
    jar.set(verifier,"",{...options,maxAge:0});
    return reply({signedIn:true});
  }
  async function api(path,body,token) {
    const response = await send(url+path,{
      method:body===undefined?"GET":"POST", cache:"no-store", redirect:"error",
      signal:AbortSignal.timeout(12000), headers:{
        "Content-Type":"application/json", apikey:key,
        ...(token?{Authorization:"Bearer "+token}:{})
      }, body:JSON.stringify(body)
    });
    const result = await response.json().catch(()=>null);
    return {ok:response.ok, status:response.status, result};
  }

  try {
    let token = jar.get(access)?.value;
    if(method==="DELETE") {
      store(null);
      jar.set(verifier,"",{...options,maxAge:0});
      if(token) await api("/auth/v1/logout?scope=local",{},token).catch(()=>{});
      return reply({signedOut:true});
    }
    if(method==="POST") {
      const form = await bodyOf(request,4096);
      if (form?.action==="confirm") {
        const secret=jar.get(verifier)?.value;
        if (!secret || typeof form.code!=="string" || !/^[A-Za-z0-9_-]{1,512}$/.test(form.code))
          return fail("Open the email in the browser where you registered, or sign in here with your password.",400);
        const exchange=await api("/auth/v1/token?grant_type=pkce",{auth_code:form.code,code_verifier:secret});
        if (!exchange.ok) return fail("The confirmation link has expired or was already used. Sign in with your password.",400);
        return finishSignIn(exchange.result);
      }
      if (!["signup","login","resend"].includes(form?.action) || typeof form.email!=="string" ||
          !/^\S+@\S+\.\S+$/.test(form.email) || form.email.length>254)
        return fail("Enter a valid email address.",400);
      const signup = form.action==="signup";
      const resend = form.action==="resend";
      if (!resend && (typeof form.password!=="string" || !form.password || form.password.length>256 ||
          (signup && form.password.length<8)))
        return fail(signup?"Use at least 8 characters for your password.":"Enter your password.",400);
      const credentials=resend?{email:form.email,type:"signup"}:{email:form.email,password:form.password};
      let path="/auth/v1/token?grant_type=password";
      let secret;
      if (signup || resend) {
        // Bind the email return to the browser that initiated this registration.
        secret=randomBytes(32).toString("base64url");
        credentials.code_challenge=createHash("sha256").update(secret).digest("base64url");
        credentials.code_challenge_method="s256";
        path="/auth/v1/"+form.action+"?redirect_to="+encodeURIComponent(request.headers.get("origin")+"/");
      }
      const res = await api(path,credentials);
      if (res.status===429) return fail("Too many attempts. Wait a few minutes before trying again.",429);
      if (res.result?.error_code==="email_not_confirmed" || res.result?.code==="email_not_confirmed")
        return fail("Confirm your email first. Open the latest link or request another one below.",400,"unconfirmed");
      if (!res.ok) {
        if(resend) return fail("Could not send a confirmation. Check your address and try again later.",400);
        return fail(signup?"Could not create the account. Try a stronger password or sign in.":"Email or password incorrect. Use the address you registered with.",400);
      }
      if (resend || (signup && !res.result?.access_token)) {
        jar.set(verifier,secret,{...options,maxAge:3600});
        return reply({confirm:true});
      }
      return finishSignIn(res.result);
    }

    let user = token ? await api("/auth/v1/user",undefined,token) : null;
    const saved = jar.get(refresh)?.value;
    if ((!user || [401,403].includes(user.status)) && saved) {
      const res = await api("/auth/v1/token?grant_type=refresh_token",{refresh_token:saved});
      if (res.ok && res.result?.access_token && res.result.refresh_token) {
        store(res.result);
        token=res.result.access_token;
        user=await api("/auth/v1/user",undefined,token);
      } else if (res.status>=429) return fail("Session refresh unavailable. Retry shortly.",503);
      else store(null);
    }
    if (user && !user.ok && ![401,403].includes(user.status)) return fail("Cannot verify your account right now.",503);
    if (!user?.ok || !user.result?.id) return method==="GET" ?
      reply({configured:true}) : fail("Sign in again before saving.",401);
    const {id,email} = user.result;
    if(method==="GET") {
      const {ok,result} = await api("/rest/v1/rpc/cadence_load",{},token);
      if (!ok) return fail("You’re signed in, but Cadence could not load your records. Check that supabase/setup.sql has run in this project.",503);
      const fresh=result?.revision===0 && result?.data===null;
      if (result!==null && !fresh && (!Number.isInteger(result?.revision) || validate(result?.data)))
        return fail("Stored records could not be verified. No changes were made.",422);
      return reply({configured:true,user:{id,email},revision:result?.revision??0,data:result?.data??null,
        marksEnabled:result?.marksEnabled===true});
    }
    const changes = await bodyOf(request,1000000);
    if (!changes || !Number.isInteger(changes.revision) || changes.revision<0) return fail("Invalid or oversized request.",400);
    if (changes.account!==id) return fail("Account changed. Reload before editing.",409);
    const error=validate(changes.data);
    if(error) return fail(error,422);
    const save=await api("/rest/v1/rpc/cadence_save",{payload:changes.data,expected:changes.revision},token);
    if(!save.ok || !Number.isInteger(save.result)) return fail("Save failed. Check the database connection and retry.",503);
    if(!save.result) return fail("A newer copy exists. Download your edits before loading it.",409);
    return reply({revision:save.result});
  } catch {
    return fail("Could not reach Supabase. Check the connection and retry.",503);
  }
}
