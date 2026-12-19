import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { categories } from "../lib/student.mjs";
import { days, examTypes, meetings, removeCourse, taskTypes, validate } from "../lib/academic.mjs";

const lists = { Task: "tasks", Course: "courses", Expense: "expenses", Class:"classes", Exam:"exams" };
export default function Editor({editor, data, update, close, today, clear, user}) {
  const ref = useRef(null);
  const [error, setError] = useState("");
  const {kind, item} = editor;
  const row = item || {};
  const scheduled=kind==="Class" || kind==="Exam";
  const firstAvailable=kind==="Class" && data.courses.find(c=>meetings(c).some(s=>
    !data.classes.some(r=>r.course===c.id && r.slot===s.slot)));
  const [selected,select]=useState(row.course??(scheduled?firstAvailable?.id??data.courses[0]?.id:""));
  const [credits,setCredits]=useState(row.credits??3);
  const [lab,setLab]=useState(row.lab??false);
  const slots=meetings(data.courses.find(c=>c.id===selected)).filter(s=>
    !data.classes.some(r=>r.course===selected && r.slot===s.slot && r.id!==row.id));
  const collection = lists[kind];
  useEffect(()=>{ ref.current.showModal(); }, []);
  function remove() {
    if (!window.confirm(kind==="Course"?"Delete this course and its classes and exams? Planner entries will become personal tasks.":"Delete this " + kind.toLowerCase() + "?")) return;
    const next = kind==="Course"?removeCourse(data,row.id):{ ...data, [collection]: data[collection].filter(x=>x.id!==row.id) };
    update(next);
    close();
  }
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = field => String(form.get(field) ?? "").trim();
    const num = field => Number(read(field));
    if(kind === "Settings") {
      if(!read("name") || !read("semester")) return setError("Enter your name and semester.");
      update({...data,name:read("name"), semester:read("semester"), target:num("target"), allowance:num("allowance")});
    } else {
      const next = { ...row, id:row.id || crypto.randomUUID() };
      if (!scheduled) {
        next.title=read("title");
        if (!next.title) return setError("Please enter a title.");
      } else {
        Object.assign(next,{course:read("course"),start:read("start"),room:read("room")});
        if(kind==="Class") Object.assign(next,{day:num("day"),slot:num("slot")});
        else Object.assign(next,{date:read("date"),type:read("type"),minutes:num("minutes")});
      }
      if (kind === "Task") Object.assign(next,{course:read("course"),type:read("type"),date:read("date"),done:row.done || false});
      if (kind === "Expense") Object.assign(next,{category:read("category"),amount:num("amount"),date:read("date")});
      if (kind === "Course") {
        if(num("attended")>num("held")) return setError("Classes attended cannot exceed classes held.");
        Object.assign(next,{held:num("held"),attended:num("attended"), credits:num("credits"),lab,
          quizzes:num("quizzes"),assignments:num("assignments"),
          points:read("points")==="" ? null : num("points")});
      }
      const result={...data,[collection]:item?data[collection].map(x=>x.id===row.id?next:x):[next,...data[collection]]};
      const issue=validate(result);
      if(issue) return setError(issue);
      update(result);
    }
    close();
  }
  return <dialog ref={ref} onCancel={close} aria-labelledby="editor-title">
    <div className="between"><h2 id="editor-title">{kind==="Settings"?"Workspace settings":(item?"Edit ":"Add ")+kind.toLowerCase()}</h2>
      <button className="round" onClick={close} aria-label="Close"><Icon name="close"/></button></div>
    <form onSubmit={submit}>
      {kind==="Settings"?<>
        <label>First name<input name="name" required maxLength="28" defaultValue={data.name}/></label>
        <label>Semester<input name="semester" required maxLength="36" defaultValue={data.semester}/></label>
        <label>Minimum attendance (%)<input type="number" name="target" min="1" max="99" required defaultValue={data.target}/></label>
        <label>Monthly budget (PKR)<input type="number" name="allowance" required min="1" max="999999999" defaultValue={data.allowance}/></label>
        <p>{user?"Signed in as "+user.email+". Clearing deletes your account’s records across devices.":"Guest records stay in this browser. Clearing removes all guest records."} Profile settings are preserved.</p>
      </>:!scheduled && <label>{kind==="Expense"?"Description":"Title"}<input name="title" required maxLength="80" defaultValue={row.title}/></label>}
      {(kind==="Task"||scheduled) && <label>Course<select name="course" required={scheduled} value={selected||""} onChange={e=>select(e.target.value)}>
        {!scheduled && <option value="">Personal</option>}
        {data.courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>}
      {kind==="Task" && <label>Type<select name="type" defaultValue={row.type}>
        {taskTypes.map(t=><option key={t}>{t}</option>)}</select></label>}
      {kind==="Class" && <>
        <label>Weekly session<select key={selected} name="slot" required defaultValue={row.slot}>
          {slots.map(s=><option key={s.slot} value={s.slot}>{s.label} · {s.minutes} min</option>)}
        </select></label>
        {!slots.length && <p>All sessions for this course are scheduled. Edit a session on the timetable or choose another course.</p>}
        <label>Weekday<select name="day" defaultValue={row.day}>{days.map((d,i)=><option key={d} value={i}>{d}</option>)}</select></label>
      </>}
      {kind==="Exam" && <div className="pair">
        <label>Exam type<select name="type" defaultValue={row.type}>{examTypes.map(t=><option key={t}>{t}</option>)}</select></label>
        <label>Duration (min)<input type="number" required name="minutes" min="1" max="600" defaultValue={row.minutes??180}/></label>
      </div>}
      {scheduled && <div className="pair">
        <label>Start (PKT)<input type="time" required name="start" defaultValue={row.start||"09:00"}/></label>
        <label>Room<input name="room" maxLength="64" defaultValue={row.room} placeholder="Optional"/></label>
      </div>}
      {kind==="Expense" && <>
        <label>Amount (PKR)<input name="amount" type="number" required min="1" max="999999999" defaultValue={row.amount}/></label>
        <label>Category<select name="category" defaultValue={row.category}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
      </>}
      {(kind==="Expense"||kind==="Task"||kind==="Exam") && <label>{kind==="Task"?"Due date":"Date"}
        <input type="date" name="date" required min="2000-01-01" max={kind==="Expense"?today:"2099-12-31"} defaultValue={row.date||today}/></label>}
      {kind==="Course" && <>
        <div className="pair">
          <label>Total credits<input required name="credits" type="number" min="1" max="12" value={credits} onChange={e=>{setCredits(e.target.value);setLab(+e.target.value===4);}}/></label>
          <label>Grade points<input name="points" type="number" step="0.01" min="0" max="4" placeholder="Optional · 0–4" defaultValue={row.points??""}/></label>
        </div>
        <label className="flex"><input type="checkbox" checked={lab} onChange={e=>setLab(e.target.checked)}/>Includes one lab credit</label>
        <small>{Math.max(0,Number(credits)-Number(lab))} theory credits · {meetings({credits:Number(credits),lab}).map(s=>s.minutes+" min").join(" + ")} per week</small>
        <div className="pair">
          <label>Quizzes (min 4)<input required name="quizzes" type="number" min="4" max="99" defaultValue={row.quizzes??4}/></label>
          <label>Assignments (min 4)<input required name="assignments" type="number" min="4" max="99" defaultValue={row.assignments??4}/></label>
        </div>
        <div className="pair">
          <label>Classes attended<input required name="attended" type="number" min="0" max="9999" defaultValue={row.attended??0}/></label>
          <label>Classes held<input required name="held" type="number" min="0" max="9999" defaultValue={row.held??0}/></label>
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="between">
        {item?<button className="danger" type="button" onClick={remove}>Delete</button>:kind==="Settings"?
          <button type="button" className="danger" onClick={clear}>Clear records</button>:<span/>}
        <button type="submit" disabled={kind==="Class"&&!slots.length} className="primary">Save {kind==="Settings"?"settings":kind.toLowerCase()}</button>
      </div>
    </form>
  </dialog>;
}
