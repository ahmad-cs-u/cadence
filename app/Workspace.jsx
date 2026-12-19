import { useEffect, useRef, useState } from "react";
import { demo, upgrade, validate } from "../lib/academic.mjs";
import { initial, pakistanDate } from "../lib/student.mjs";
import Icon from "./Icon";

const storage = "cadence.v1";

async function request(method, payload) {
  const res = await fetch("/api/workspace",{
    method,cache:"no-store",headers:{"Content-Type":"application/json","X-Cadence":"1"},
    body:JSON.stringify(payload)
  });
  const body=await res.json();
  if(!res.ok) throw Error(body.error || "Unable to reach Cadence.");
  return body;
}

function localData() {
  const raw = localStorage.getItem(storage);
  const date = pakistanDate();
  const data = raw ? upgrade(JSON.parse(raw)) : demo(initial(date),date);
  const error = validate(data);
  if (error) throw Error(error);
  return data;
}

// Read the return once, before rendering a guest workspace. Never put credentials
// from older implicit links into storage or accept them as a new session.
async function completeRegistration() {
  const url=new URL(location.href);
  const hash=new URLSearchParams(url.hash.slice(1));
  const code=url.searchParams.get("code");
  const failed=["error","error_code","error_description"].some(k=>hash.has(k)||url.searchParams.has(k));
  const legacy=hash.has("access_token") || hash.has("refresh_token");
  if (!code && !failed && !legacy) return "";
  for(const key of ["code","error","error_code","error_description","sb_flow_id"]) url.searchParams.delete(key);
  url.hash="";
  history.replaceState(history.state,"",url.pathname+url.search);
  if(failed) return "This email link is invalid, expired or already used. If you already confirmed, sign in below.";
  if(!code) return "This link uses the previous confirmation flow. Sign in with your email and password to continue.";
  try {
    await request("POST",{action:"confirm",code});
    return "Sign in with your password to finish opening your account.";
  } catch(e) {return e.message;}
}

function Account({onClose,initialMessage}) {
  const ref=useRef(null);
  const [signup,setSignup]=useState(false);
  const [message,setMessage]=useState(initialMessage);
  const [waiting,busy]=useState(false);
  useEffect(()=>{ref.current.showModal();},[]);
  async function submit(e) {
    e.preventDefault();
    const fields=new FormData(e.currentTarget);
    setMessage("");
    busy(true);
    try {
      const res=await request("POST",{action:signup?"signup":"login",email:fields.get("email").trim(),password:fields.get("password")});
      if (res.confirm) {
        setMessage("Open the confirmation email in this browser to sign in automatically. If you confirm on another device, sign in here with your password.");
        setSignup(false);
      } else location.reload();
    } catch(e){setMessage(e.message);}
    finally {busy(false);}
  }
  return <dialog ref={ref} onCancel={onClose} aria-label="Cadence account">
    <div className="between"><h2>{signup?"Create account":"Sign in to Cadence"}</h2>
      <button className="round" aria-label="Close" onClick={onClose}><Icon name="close"/></button></div>
    <form onSubmit={submit}>
      <p>Access your courses, schedule and budget on other devices.</p>
      <label>Email<input name="email" type="email" required autoComplete="email" maxLength="254"/></label>
      <label>Password<input name="password" type="password" minLength="8" maxLength="256" required
        autoComplete={signup?"new-password":"current-password"}/></label>
      {message && <p role="status" className="authMessage">{message}</p>}
      <button className="primary" disabled={waiting}>{waiting?"Please wait…":signup?"Create account":"Sign in"}</button>
      <button type="button" className="link" disabled={waiting} onClick={()=>{setSignup(!signup);setMessage("");}}>
        {signup?"Already registered? Sign in":"New to Cadence? Create an account"}</button>
    </form>
  </dialog>;
}

function CloudSave({data,user,revision,original,onBusy}) {
  const saved=useRef(original);
  const version=useRef(revision);
  const writing=useRef(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const dirty=data!==saved.current;
  useEffect(()=>{
    onBusy(dirty || pending);
    if(!dirty || pending || error || writing.current) return;
    writing.current=true;
    setPending(true);
    request("PUT",{account:user.id,data,revision:version.current}).then(res=>{
      saved.current=data;
      version.current=res.revision;
    }).catch(e=>setError(e.message)).finally(()=>{writing.current=false;setPending(false);});
  },[data,dirty,pending,user,onBusy,error]);
  useEffect(()=>{
    if(!dirty) return;
    const guard=e=>{e.preventDefault();e.returnValue=true;};
    window.addEventListener("beforeunload",guard);
    return ()=>window.removeEventListener("beforeunload",guard);
  },[dirty]);
  if(error) return <div className="saveError" role="alert">
    {error} <button className="link" onClick={()=>setError("")}>Retry</button>
    <a download="cadence-unsaved.json" href={"data:application/json;charset=utf-8,"+encodeURIComponent(JSON.stringify(data))}>Download edits</a>
    <button className="link" onClick={()=>location.reload()}>Reload</button></div>;
  return <small aria-live="polite">{pending || dirty?"Saving…":"Saved to Supabase"}</small>;
}

export function Workspace({children}) {
  const [remote,setRemote]=useState(null);
  const [data,update]=useState(null);
  const [error,report]=useState("");
  const [modal,show]=useState(false);
  const [signInHint,setSignInHint]=useState("");
  const confirmation=useRef(null);
  const [busy,setBusy]=useState(false);
  const [temporary,setTemporary]=useState(false);

  function loadGuest(){
    try { update(localData()); }
    catch {
      setTemporary(true);
      update(initial(pakistanDate(),false));
      report("Could not read browser records. Your original copy is untouched. New guest edits are temporary.");
    }
  }
  useEffect(()=>{
    let disposed=false;
    async function load(){
      try {
        // React development mode can run this effect twice. Reuse the one-time exchange.
        confirmation.current ??= completeRegistration();
        const hint=await confirmation.current;
        if(disposed) return;
        const r=location.protocol==="file:"?{configured:false}:await request("GET");
        if(disposed) return;
        setRemote(r);
        if (!r.user) {
          loadGuest();
          if (hint && r.configured) {
            setSignInHint(hint);
            show(true);
          }
        }
        else if (r.data) update(r.data);
      } catch(e){ if(!disposed) report(e.message); }
    }
    load();
    return ()=>{disposed=true;};
  },[]);
  useEffect(()=>{
    if(!data || !remote || remote.user || temporary) return;
    try {localStorage.setItem(storage,JSON.stringify(data));}
    catch {setTemporary(true);report("Browser storage unavailable. Changes are temporary.");}
  },[data,remote,temporary]);

  async function logout(){
    if(busy || !confirm("Sign out and return to the guest workspace on this device?")) return;
    try {await request("DELETE");location.reload();}
    catch(e){report(e.message);}
  }

  if(!remote || !data) return <main className="welcome"><div className="card stack">
    <h2><Icon name="brand"/>Cadence</h2>
    {error && <p role="alert">{error}</p>}
    {!remote && (!error ? <p>Opening your workspace…</p> : <>
      <button className="primary" onClick={()=>location.reload()}>Retry</button>
      <button className="link" onClick={()=>{report("");setRemote({configured:false});loadGuest();}}>Continue as guest</button>
      <button className="link" onClick={logout}>Sign out</button></>)}
    {remote?.user && <>
      <h2>Set up your workspace</h2>
      <p>Signed in as {remote.user.email}. Start fresh or copy this browser’s guest records, including sample data, into your account. The guest copy stays on this device.</p>
      <button className="primary" onClick={()=>{report("");update(initial(pakistanDate(),false));}}>Start empty</button>
      <button className="link" onClick={()=>{try{report("");update(localData());}catch{report("Guest records cannot be imported.");}}}>Copy guest records</button>
      <button className="link" onClick={logout}>Sign out</button>
    </>}
  </div></main>;

  const user=remote.user;
  const account=remote.configured && <button className="settings" disabled={busy} title={user?.email}
    onClick={user?logout:()=>show(true)}><Icon name="account"/>{user?"Sign out":"Sign in"}</button>;
  const status=user?<CloudSave data={data} user={user} revision={remote.revision} original={remote.data} onBusy={setBusy}/>:
    temporary?"Temporary guest session":"Guest · Saved in this browser";
  return <>
    {children({data,update,account,status,user,error})}
    {modal && <Account initialMessage={signInHint} onClose={()=>{show(false);setSignInHint("");}}/>}
  </>;
}
