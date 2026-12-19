import { validate } from "./academic.mjs";

const access = "cadence-access";
const refresh = "cadence-refresh";
const reply = (data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail = (message,status)=>reply({error:message},status);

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

  function store(token) {
    const options = {httpOnly:true, sameSite:"lax", path:"/api/workspace",
      secure:env.VERCEL==="1" || new URL(request.url).protocol==="https:"};
    jar.set(access, token?.access_token || "",{...options,maxAge:token ? token.expires_in || 3600 : 0});
    jar.set(refresh, token?.refresh_token || "",{...options,maxAge:token ? 2592000 : 0});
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
      if(token) await api("/auth/v1/logout?scope=local",{},token).catch(()=>{});
      return reply({signedOut:true});
    }
    if(method==="POST") {
      const form = await bodyOf(request,4096);
      if (!["signup","login"].includes(form?.action) || typeof form.email!=="string" ||
          !/^\S+@\S+\.\S+$/.test(form.email) || form.email.length>254 ||
          typeof form.password!=="string" || form.password.length<8 || form.password.length>256)
        return fail("Enter your email and a password of at least 8 characters.",400);
      const signup = form.action==="signup";
      const res = await api(signup?"/auth/v1/signup":"/auth/v1/token?grant_type=password",
        {email:form.email,password:form.password});
      if (res.status===429) return fail("Too many attempts. Please wait before trying again.",429);
      if (!res.ok) return fail(signup?"Could not sign up. Try a stronger password or sign in.":"Check your credentials and confirm your email first.",400);
      if (signup && !res.result?.access_token) return reply({confirm:true});
      if (!res.result?.access_token || !res.result.refresh_token) return fail("Could not start a session.",502);
      store(res.result);
      return reply({signedIn:true});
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
      if (!ok) return fail("Could not load Cadence. Check that supabase/setup.sql has run.",503);
      if (result!==null && (!Number.isInteger(result?.revision) || validate(result?.data)))
        return fail("Stored records could not be verified. No changes were made.",422);
      return reply({configured:true,user:{id,email},revision:result?.revision??0,data:result?.data??null});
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
