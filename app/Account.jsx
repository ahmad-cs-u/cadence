import { useState } from "react";
import Icon from "./Icon";

export function Welcome({children}) {
  return <main className="entry">
    <section className="entryCard">
      <div className="entryArt">
        <div className="brand"><Icon name="brand" size={30}/>Cadence</div>
      </div>
      <div className="entryContent">{children}</div>
    </section>
  </main>;
}

export function Account({request,initialMessage,onSignedIn,onGuest}) {
  const [signup,setSignup]=useState(false);
  const [message,setMessage]=useState(initialMessage);
  const [error,setError]=useState("");
  const [waiting,busy]=useState("");
  const [verify,setVerify]=useState(!!initialMessage);
  const [email,setEmail]=useState("");
  const [visible,reveal]=useState(false);

  async function submit(event) {
    event.preventDefault();
    const form=event.currentTarget;
    const action=event.nativeEvent.submitter?.value==="resend"?"resend":signup?"signup":"login";
    const fields=new FormData(form);
    const address=String(fields.get("email")).trim();
    if(!form.elements.email.reportValidity() || waiting) return;
    setError("");
    setMessage("");
    busy(action);
    try {
      const result=await request("POST",{action,email:address,
        ...(action==="resend"?{}:{password:fields.get("password")})});
      if(result.confirm) {
        form.elements.password.value="";
        setEmail(address);
        setVerify(true);
        setSignup(false);
        reveal(false);
        setMessage("Check "+address+" for the latest confirmation link. Open it in this browser profile. If you already confirmed, sign in below.");
      } else await onSignedIn();
    } catch(e) {
      if(e.code==="unconfirmed") setVerify(true);
      setError(e.message);
    } finally {busy("");}
  }

  function toggle() {
    setSignup(!signup);
    setMessage("");
    setError("");
    setVerify(false);
    reveal(false);
  }
  return <Welcome>
    <h1>{signup?"Create account":verify?"Confirm your email":"Sign in"}</h1>
    <p>{signup?"Keep your semester in sync across devices.":"Use your Cadence email and password."}</p>
    <form onSubmit={submit}>
      {message && <p role="status" className="authMessage">{message}</p>}
      <label>Email<input type="email" required name="email" maxLength="254" value={email}
        autoComplete="email" onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
      <div className="passwordField">
        <label>Password<input key={signup?"new":"current"} type={visible?"text":"password"} name="password"
          autoComplete={signup?"new-password":"current-password"} minLength={signup?8:1}
          required maxLength="256" placeholder={signup?"At least 8 characters":"Your password"}/></label>
        <button type="button" className="link" onClick={()=>reveal(!visible)}>{visible?"Hide":"Show"}</button>
      </div>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="primary" disabled={!!waiting}>
        {waiting?"Please wait…":signup?"Create account":"Sign in"}<Icon name="arrow" size={17}/></button>
      {verify && <button type="submit" value="resend" formNoValidate disabled={!!waiting} className="link">Resend confirmation email</button>}
      <button type="button" className="link" disabled={!!waiting} onClick={toggle}>
        {signup?"Already registered? Sign in":"New to Cadence? Create an account"}</button>
    </form>
    <button type="button" className="guestLink" disabled={!!waiting} onClick={onGuest}>Continue as guest</button>
  </Welcome>;
}
