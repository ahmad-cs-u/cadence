import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { categories } from "../lib/student.mjs";

const lists = { Task: "tasks", Course: "courses", Expense: "expenses" };
export default function Editor({editor, data, update, close, today, clear}) {
  const ref = useRef(null);
  const [error, setError] = useState("");
  const {kind, item} = editor;
  const row = item || {};
  const collection = lists[kind];
  useEffect(()=>{ ref.current.showModal(); }, []);
  function remove() {
    if (!window.confirm("Delete this " + kind.toLowerCase() + "?")) return;
    const next = { ...data, [collection]: data[collection].filter(x=>x.id!==row.id) };
    if(kind === "Course") next.tasks = data.tasks.map(t=>t.course===row.id?{...t,course:""}:t);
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
      const next = { ...row, title:read("title"), id:row.id || crypto.randomUUID() };
      if (!next.title) return setError("Please enter a title.");
      if (kind === "Task") Object.assign(next,{course:read("course"),date:read("date"),done:row.done || false});
      if (kind === "Expense") Object.assign(next,{category:read("category"),amount:num("amount"),date:read("date")});
      if (kind === "Course") {
        if(num("attended")>num("held")) return setError("Classes attended cannot exceed classes held.");
        Object.assign(next,{held:num("held"),attended:num("attended"), credits:num("credits"),
          points:read("points")==="" ? null : num("points")});
      }
      update({...data,[collection]:item?data[collection].map(x=>x.id===row.id?next:x):[next,...data[collection]]});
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
        <p>Data stays in this browser. Clearing it removes your courses, tasks, expenses and sessions.</p>
      </>:<label>{kind==="Expense"?"Description":"Title"}<input name="title" required maxLength="80" defaultValue={row.title}/></label>}
      {kind==="Task" && <label>Course<select name="course" defaultValue={row.course}><option value="">Personal</option>
        {data.courses.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>}
      {kind==="Expense" && <>
        <label>Amount (PKR)<input name="amount" type="number" required min="1" max="999999999" defaultValue={row.amount}/></label>
        <label>Category<select name="category" defaultValue={row.category}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
      </>}
      {(kind==="Expense"||kind==="Task") && <label>{kind==="Task"?"Due date":"Date"}
        <input type="date" name="date" required min="2000-01-01" max={kind==="Expense"?today:"2099-12-31"} defaultValue={row.date||today}/></label>}
      {kind==="Course" && <>
        <div className="pair">
          <label>Credit hours<input required name="credits" type="number" min="1" max="12" defaultValue={row.credits??3}/></label>
          <label>Grade points<input name="points" type="number" step="0.01" min="0" max="4" placeholder="Optional · 0–4" defaultValue={row.points??""}/></label>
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
        <button type="submit" className="primary">Save {kind==="Settings"?"settings":kind.toLowerCase()}</button>
      </div>
    </form>
  </dialog>;
}
