import { useEffect, useRef, useState } from "react";
import { demo, upgrade, validate } from "../lib/academic.mjs";
import { initial, pakistanDate } from "../lib/student.mjs";
import Icon from "./Icon";
import { Account, Welcome } from "./Account";

const storage = "cadence.v1";
const openTab = "cadence.workspace-open";

async function request(method, payload) {
  const res = await fetch("/api/workspace",{
    method,cache:"no-store",headers:{"Content-Type":"application/json","X-Cadence":"1"},
    body:JSON.stringify(payload)
  });
  const body=await res.json();
  if(!res.ok) throw Object.assign(new Error(body.error || "Unable to reach Cadence."),{code:body.code});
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
  if (!code && !failed && !legacy) return {};
  for(const key of ["code","error","error_code","error_description","sb_flow_id"]) url.searchParams.delete(key);
  url.hash="";
  history.replaceState(history.state,"",url.pathname+url.search);
  if(failed) return {hint:"This email link is invalid, expired or already used. If you already confirmed, sign in with your password."};
  if(!code) return {hint:"This is an older email link. Sign in with your email and password to continue."};
  try {
    await request("POST",{action:"confirm",code});
    return {confirmed:true};
  } catch(e) {return {hint:e.message};}
}

// Only signal that cookies or records changed. Other tabs recheck the server.
function announce(type) {
  if (typeof BroadcastChannel==="undefined") return;
  const channel=new BroadcastChannel("cadence.workspace");
  channel.postMessage(type);
  channel.close();
}

function CloudSave({data,user,revision,original,onBusy}) {
  const saved=useRef(original);
  const version=useRef(revision);
  const writing=useRef(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const dirty=data!==saved.current;
  useEffect(()=>{
    onBusy(error?"unsaved":dirty || pending?"saving":"");
    if(!dirty || pending || error || writing.current) return;
    writing.current=true;
    setPending(true);
    request("PUT",{account:user.id,data,revision:version.current}).then(res=>{
      if(version.current===0) announce("created");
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
  const [hint,setHint]=useState("");
  const [open,setOpen]=useState(false);
  const [saveState,setSaveState]=useState("");
  const [temporary,setTemporary]=useState(false);
  const confirmation=useRef(null);

  function loadGuest(){
    setOpen(false);
    setRemote(r=>({configured:r?.configured??false}));
    report("");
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
        const result=await confirmation.current;
        if(disposed) return;
        const r=location.protocol==="file:"?{configured:false}:await request("GET");
        if(disposed) return;
        setRemote(r);
        if (!r.configured) {loadGuest();return;}
        if(result.hint) setHint(result.hint);
        if(!r.user) {
          if(result.confirmed) setHint("Your email link was accepted. Sign in using your password.");
          return;
        }
        // A fresh visit always identifies a saved session before opening any personal records.
        let reload=false;
        try {
          reload=performance.getEntriesByType("navigation")[0]?.type==="reload" &&
            sessionStorage.getItem(openTab)==="yes";
        } catch { /* If storage is unavailable, show the account chooser. */ }
        if(result.confirmed || (reload && !result.hint)) {
          update(r.data);
          setOpen(true);
        }
        if(result.confirmed) announce("signed-in");
      } catch(e){ if(!disposed) report(e.message); }
    }
    load();
    return ()=>{disposed=true;};
  },[]);

  // This tab preference only controls the welcome screen. It cannot grant a session.
  useEffect(()=>{
    if(!remote) return;
    try {
      if(remote.user && open) sessionStorage.setItem(openTab,"yes");
      else sessionStorage.removeItem(openTab);
    } catch { /* Cookies are still checked by the server. */ }
  },[remote,open]);

  useEffect(()=>{
    if(typeof BroadcastChannel==="undefined") return;
    const channel=new BroadcastChannel("cadence.workspace");
    let disposed=false;
    channel.onmessage=async ({data:event})=>{
      if(event==="created" && (!open || data)) return;
      if(event==="signed-out" && !remote?.user) return;
      if(saveState) {
        report("Your account changed in another tab. Save a copy of unsaved edits before reloading.");
        return;
      }
      try {
        const next=await request("GET");
        if(disposed) return;
        if(next.user && !remote?.user && data) {
          report("Signed in in another tab. Return to sign-in to open your account. These guest records stay on this device.");
          return;
        }
        setRemote(next);
        update(next.data??null);
        setOpen(!!next.user);
        setHint("");
        report("");
      } catch(e){if(!disposed) report(e.message);}
    };
    return ()=>{disposed=true;channel.close();};
  },[remote,data,open,saveState]);

  useEffect(()=>{
    if(!data || !remote || remote.user || temporary) return;
    try {localStorage.setItem(storage,JSON.stringify(data));}
    catch {setTemporary(true);report("Browser storage unavailable. Changes are temporary.");}
  },[data,remote,temporary]);

  async function signedIn(announceLogin=true) {
    try {
      const next=await request("GET");
      if(!next.user) throw Error("Your browser did not keep the session. Allow cookies for this site and try again.");
      setRemote(next);
      update(next.data);
      setOpen(true);
      setHint("");
      report("");
      if(announceLogin) announce("signed-in");
    } catch(e) {
      setRemote(null);
      report(e.message);
    }
  }

  async function logout(){
    if(saveState==="saving") return;
    if(saveState==="unsaved" && !confirm("Your latest edits are unsaved. Sign out and discard them?")) return;
    try {
      await request("DELETE");
      setSaveState("");
      setOpen(false);
      setRemote({configured:true});
      update(null);
      setHint("");
      report("");
      announce("signed-out");
    } catch(e){report(e.message);}
  }

  if(!remote) return <Welcome>
    {error ? <>
      <h1>Can’t open Cadence</h1>
      <p role="alert">{error}</p>
      <button className="primary" onClick={()=>location.reload()}>Retry</button>
      <button className="link" onClick={logout}>Sign out</button>
      <button className="guestLink" onClick={loadGuest}>Continue as guest</button>
    </>:<p aria-live="polite">Checking your session…</p>}
  </Welcome>;

  const user=remote.user;
  if(!user && !data) return <Account request={request} initialMessage={hint} onSignedIn={signedIn} onGuest={loadGuest}/>;
  if(user && !open) return <Welcome>
    <h1>Welcome back</h1>
    {hint && <p className="authMessage" role="status">{hint}</p>}
    <p>This browser is signed in as <strong>{user.email}</strong>.</p>
    {error && <p role="alert">{error}</p>}
    <button className="primary" onClick={()=>signedIn(false)}>Continue to Cadence <Icon name="arrow" size={17}/></button>
    <button className="link" onClick={logout}>Sign out and switch account</button>
  </Welcome>;
  if(!data) return <Welcome>
    <h1>Set up your workspace</h1>
    <p>Signed in as <strong>{user.email}</strong>. Start fresh or copy this browser’s guest records, including sample data, into your account. The guest copy stays on this device.</p>
    {error && <p role="alert">{error}</p>}
    <button className="primary" onClick={()=>{report("");update(initial(pakistanDate(),false));}}>Start empty</button>
    <button className="link" onClick={()=>{
      try {
        const guest=localData();
        if(!remote.marksEnabled && guest.courses.some(c=>c.marks)) {
          report("Run the updated supabase/setup.sql before importing guest marks.");
          return;
        }
        report("");
        update(guest);
      } catch {report("Guest records cannot be imported.");}
    }}>Copy guest records</button>
    <button className="link" onClick={logout}>Sign out</button>
  </Welcome>;

  const account=<div className="accountInfo">
    <small title={user?.email}>{user?.email || "Guest workspace"}</small>
    {remote.configured && <button className="settings" disabled={saveState==="saving"}
      onClick={user?logout:()=>location.reload()}><Icon name="account"/>{user?"Sign out":"Sign in"}</button>}
  </div>;
  const status=user?<CloudSave key={user.id} data={data} user={user} revision={remote.revision} original={remote.data} onBusy={setSaveState}/>:
    temporary?"Temporary guest session":"Guest · Saved in this browser";
  return <div key={user?.id??"guest"}>{children({data,update,account,status,user,error,
    marksEnabled:!user || remote.marksEnabled})}</div>;
}
