"use client";

import { useCallback, useEffect, useState } from "react";
import { attendance, budget, categories, colors, dateLabel, gpa, initial, offset, pakistanDate } from "../lib/student.mjs";
import Icon from "./Icon";
import Focus from "./Focus";
import Editor from "./Editor";

const pages = ["Overview", "Planner", "Courses", "Wallet", "Focus"];
const storage = "cadence.v1";
const rupees = amount => "Rs. " + amount.toLocaleString("en-US");
const label = p => p === "Focus" ? "Focus room" : p;

function Heading({title, target, go, children}) {
  return <div className="between heading"><h2>{title}</h2>
    {go?<button className="link" onClick={()=>go(target)}>{target==="Wallet"?"Open wallet":"View all"}<Icon name="arrow" size={16}/></button>:children}</div>;
}

export default function Page() {
  const [view, go] = useState("Overview");
  const [data, update] = useState(null);
  const [today, setDay] = useState("");
  const [problem, warn] = useState("");
  const [editor, setEditor] = useState(null);
  const [quick, setQuick] = useState(false);
  const [menu, setMenu] = useState(false);
  const [resetKey, setReset] = useState(0);
  const [notice, notify] = useState("");
  const [filter, choose] = useState("All");
  useEffect(()=>{
    const date = pakistanDate();
    setDay(date);
    try {
      const raw = localStorage.getItem(storage);
      const loaded = raw ? JSON.parse(raw) : initial(date);
      if (!["courses","tasks","sessions","expenses"].every(k=>Array.isArray(loaded?.[k]))) throw Error();
      update(loaded);
    } catch {
      warn("Cannot load saved records. Changes will only last until you reload.");
      update(initial(date));
    }
    const timer = setInterval(()=>setDay(pakistanDate()), 15000);
    return ()=>clearInterval(timer);
  },[]);
  useEffect(()=>{
    if (!data || problem) return;
    try { localStorage.setItem(storage, JSON.stringify(data)); }
    catch { warn("Browser storage unavailable. Changes are temporary."); }
  },[data, problem]);
  useEffect(()=>{
    if (!notice) return;
    const timer = setTimeout(()=>notify(""),4500);
    return ()=>clearTimeout(timer);
  },[notice]);
  const finish = useCallback(minutes=>{
    update(d=>({...d,sessions:[{date:pakistanDate(),minutes,id:crypto.randomUUID()},...d.sessions]}));
    notify(minutes + " minutes of focus logged.");
  },[]);
  if(!data) return <main className="loading">Opening Cadence…</main>;

  const overview = view==="Overview";
  const edit = (kind,item) => { setEditor({kind,item}); setQuick(false); setMenu(false); };
  function navigate(p) {
    go(p);
    choose("All");
    setMenu(false);
    setQuick(false);
    window.scrollTo(0,0);
  }
  function clear() {
    if(!confirm("Clear all records, including sample data? This cannot be undone.")) return;
    update({...data,tasks:[],expenses:[],sessions:[],courses:[]});
    setReset(x=>x+1);
    setEditor(null);
    navigate("Overview");
  }
  const tasks = data.tasks.filter(t=>overview ? !t.done : filter==="All" || (filter==="Done")===t.done)
    .sort((a,b)=>Number(a.done)-Number(b.done)||a.date.localeCompare(b.date));
  const wallet = budget(data,today);
  const month = dateLabel(today,{month:"long"});
  const focused = data.sessions.filter(s=>s.date===today).reduce((n,s)=>n+s.minutes,0);
  const pending = data.tasks.filter(t=>!t.done).length;
  const formatDate = date => date===today?"Today":date===offset(today,1)?"Tomorrow":dateLabel(date);
  const open = overview?navigate:null;
  const addKind = { Planner:"Task", Courses:"Course", Wallet:"Expense" }[view];
  return <div className="shell" onKeyDown={e=>{if(e.key==="Escape"){setMenu(false);setQuick(false);}}}>
    {menu && <button className="shade" aria-label="Close navigation" onClick={()=>setMenu(false)}/>}
    <aside className={menu?"visible":""}>
      <button className="brand" onClick={()=>navigate("Overview")}><Icon name="brand" size={30}/>Cadence</button>
      <small className="eyebrow">Workspace</small>
      <nav>{pages.map(p=><button key={p} aria-current={view===p?"page":undefined} onClick={()=>navigate(p)}>
        <Icon name={p}/>{label(p)}{p==="Planner" && pending>0 && <b>{pending}</b>}</button>)}</nav>
      <div className="spacer"/>
      <button className="settings" onClick={()=>edit("Settings")}><Icon name="Settings"/>Settings</button>
      <button className="profile" onClick={()=>edit("Settings")}><strong>{data.name[0].toUpperCase()}</strong>
        <span>{data.name}<small>{data.semester}</small></span><Icon name="edit" size={16}/></button>
    </aside>
    <main>
      <div className="mobile"><button aria-label="Open navigation" onClick={()=>setMenu(true)}><Icon name="menu"/></button>Cadence</div>
      <header className="between">
        <div><p className="date">{dateLabel(today,{ weekday:"long",day:"numeric",month:"long",year:"numeric" })}</p>
        <h1>{overview?<>Salaam, {data.name}<em>.</em></>:label(view)}</h1></div>
        {view==="Focus"?<button className="link" onClick={()=>navigate("Overview")}>Overview<Icon name="arrow" size={16}/></button>:
        <div className="quick">
          <button className="primary" onClick={()=>addKind?edit(addKind):setQuick(!quick)} aria-expanded={overview?quick:undefined}>
            <Icon name="plus" size={18}/>{overview?"Quick add":"Add "+addKind.toLowerCase()}</button>
          {quick && <><button className="dismiss" aria-label="Close quick add" onClick={()=>setQuick(false)}/>
            <div className="options">{["Task","Expense","Course"].map(k=><button key={k} onClick={()=>edit(k)}>Add {k.toLowerCase()}</button>)}</div></>}
        </div>}
      </header>
      {problem && <p role="alert">{problem}</p>}
      <div className={overview?"grid":"stack"}>
        <div hidden={!overview && view!=="Focus"}><Focus full={view==="Focus"} onFinish={finish} resetKey={resetKey}/></div>
        {view==="Focus" && <section className="card">
          <Heading title="Focus history"><small>{focused} min today</small></Heading>
          <p>Finish a full timer to log a session. Music plays independently of the timer.</p>
          {data.sessions.map(s=><div key={s.id} className="row between"><strong>{formatDate(s.date)}</strong>{s.minutes} min</div>)}
        </section>}
        {(overview||view==="Wallet") && <section className="card money">
          <Heading title="Monthly budget" target="Wallet" go={open}>
            <button className="link" onClick={()=>edit("Settings")}>Edit budget<Icon name="edit" size={16}/></button>
          </Heading>
          <p>{month} · {wallet.remaining<0?"Over budget":"Remaining"}</p>
          <div className="balance">{rupees(Math.abs(wallet.remaining))}</div>
          <div className="bar">{wallet.sums.map((sum,i)=><i key={i} style={{background:colors[i],width:100*sum/Math.max(wallet.spent,data.allowance)+"%"}}/>)}</div>
          <div className="between spent"><span>{rupees(wallet.spent)} spent</span><span>of {rupees(data.allowance)}</span></div>
          <div className="daily"><Icon name="Wallet" size={17}/>{wallet.remaining<0?"Over by "+rupees(-wallet.remaining):rupees(wallet.daily)+" / day"}<span>{wallet.days} {wallet.days===1?"day":"days"} left</span></div>
          {!overview && <div className="categories">{categories.map((c,i)=><div className="flex" key={c}>
            <i className="dot" style={{background:colors[i]}}/>{c} · {rupees(wallet.sums[i])}</div>)}</div>}
        </section>}
        {view==="Wallet" && <section className="card"><Heading title="Expense history"/>
          {!data.expenses.length && <p>No spending logged yet.</p>}
          {data.expenses.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(x=>
            <button key={x.id} className="row full" onClick={()=>edit("Expense",x)}>
              <i className="dot" style={{background:colors[categories.indexOf(x.category)]}}/>
              <span className="grow">{x.title}<small>{x.category} · {x.date}</small></span>{rupees(x.amount)}<Icon name="edit" size={16}/></button>)}
        </section>}
        {(overview||view==="Planner") && <section className="card tasks">
          <Heading title={overview?"Up next":"Assignments & tasks"} target="Planner" go={open}/>
          {!overview && <div className="pills">{["All","Pending","Done"].map(f=>
            <button key={f} onClick={()=>choose(f)} aria-pressed={filter===f}>{f}</button>)}</div>}
          {!tasks.length && <p>{overview?"All caught up.":"No tasks here yet."}</p>}
          {tasks.slice(0,overview?4:undefined).map(t=>{
            const courseIndex=data.courses.findIndex(c=>c.id===t.course);
            return <div key={t.id} className="row">
              <input type="checkbox" aria-label={"Complete "+t.title} checked={t.done} onChange={()=>
                update({...data,tasks:data.tasks.map(x=>x.id===t.id?{...x,done:!x.done}:x)})}/>
              <button className="full grow" onClick={()=>edit("Task",t)}>
                <span className="grow"><span className={t.done?"strike":""}>{t.title}</span>
                  <small><i className="dot" style={{background:colors[courseIndex%4]||"#aaa"}}/>{data.courses[courseIndex]?.title||"Personal"}</small></span>
                <span className={"due "+(t.date<=today&&!t.done?"soon":"")}>{t.done?"Done":formatDate(t.date)}</span>
              </button>
            </div>;
          })}
        </section>}
        {(overview||view==="Courses") && <section className="card courses">
          <Heading title="Attendance" target="Courses" go={open}>
            <button className="link" onClick={()=>edit("Settings")}>{data.target}% minimum<Icon name="edit" size={16}/></button>
          </Heading>
          {!overview && <p>Projected semester GPA <strong>{gpa(data.courses)}</strong> / 4.00 · Only courses with grade points count.</p>}
          {!data.courses.length && <p>Add a course to track attendance.</p>}
          {data.courses.slice(0,overview?4:undefined).map(c=>{
            const {percent,advice}=attendance(c,data.target);
            const color=percent<data.target?"#be5948":percent<data.target+5?"#dd873c":"#36866c";
            return <button className="course" key={c.id} onClick={()=>edit("Course",c)}>
              <span className="between"><span>{c.title}</span><strong style={{color}}>{percent===null?"—":Number(percent.toFixed(1))+"%"}</strong></span>
              <span className="bar"><i style={{width:(percent||0)+"%",background:color}}/></span>
              {!overview && <small>{c.attended}/{c.held} classes · {advice} · {c.credits} credit hours · {c.points??"No"} grade points</small>}
            </button>;
          })}
        </section>}
      </div>
      <footer><Icon name="clock" size={15}/> {focused} min focused today <span>·</span> {problem?"Temporary session":"Saved in this browser"}</footer>
    </main>
    {editor && <Editor {...{editor,data,update,today,clear}} close={()=>setEditor(null)}/>}
    {notice && <div role="status">{notice}</div>}
  </div>;
}
