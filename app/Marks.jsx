import { useState } from "react";
import { assessmentUrl, blankMarks, coursePlan, grades, gradingUrl, labAssignments, marksError, semesterPlan } from "../lib/marks.mjs";
import Icon from "./Icon";

const fmt=n=>n==null?"—":String(Number(n.toFixed(2)));
const points=n=>n.toFixed(2);
const pct=n=>fmt(100*n)+"%";
// A value just below the half-mark boundary can look like a passing score at two decimals.
const totalLabel=(n,rounded)=>Number(fmt(n))>=rounded+0.5?"< "+(rounded+0.5):fmt(n);

function Score({label,ariaLabel=label,value,max,onChange,positive=false}) {
  return <label className="score">{label}
    <span><input type="number" min={positive?0.01:0} max={max??100000} step="0.01"
      value={value??""} placeholder="—" aria-label={ariaLabel} onChange={e=>onChange(e.target.value===""?null:Number(e.target.value))}/>
      {max!=null && <small>/ {max}</small>}</span>
  </label>;
}

function TargetResult({plan}) {
  const {needed,best,current,weight,target,max,pending,base}=plan;
  const pendingName=pending?.length===2?"on each final":pending?.[0]==="lab"?"on the lab final":"on the theory final";
  return <div className="targetResult" aria-live="polite">
    {plan.error?<p role="alert">{plan.error}</p>:plan.incomplete?
      <p>Fill in your internal marks to see the minimum final score. Use 0 for a missed assessment.</p>:<>
      <small>{target.letter} · {points(target.points)} goal · {target.minimum} rounded marks</small>
      {needed===null?<><h2>my condolences twin</h2>
        <p>{weight?"Even with full marks on every remaining final, the highest possible grade is ":"With these scores, your grade is "}
          <b>{best.letter} ({points(best.points)})</b>.</p></>:
        !weight?<><strong>{current.letter} · {points(current.points)}</strong><p>Target met with the scores entered.</p></>:
        <><strong>{fmt(needed)} <span>/ 50</span></strong>
          <p>Minimum {pendingName}.{!Number.isInteger(needed) && " Aim for "+Math.ceil(needed)+" in whole marks."}</p></>}
      <div className="marksLine"><span>Weighted internals</span><b>{fmt(plan.internals)} / 50</b></div>
      <div className="marksLine"><span>{weight?"Best possible total":"Weighted total"}</span>
        <b>{totalLabel(max,best.rounded)} → {best.rounded} / 100</b></div>
      {weight>0 && <div className="marksLine"><span>With zero on remaining finals</span><b>{fmt(base)} · {current.letter}</b></div>}
    </>}
  </div>;
}

function Scheme(){
  return <details className="card scale">
    <summary>COMSATS grading scale</summary>
    <p>Course totals round to the nearest whole mark, with .5 rounding up. An 84.5 becomes 85. Grade points apply to one course. Semester GPA weights grades by credits.</p>
    <table><thead><tr><th>Marks</th><th>Grade</th><th>Points</th></tr></thead>
      <tbody>{grades.map((g,i)=><tr key={g.letter}><td>{g.minimum}–{i?grades[i-1].minimum-1:100}</td><td>{g.letter}</td><td>{points(g.points)}</td></tr>)}</tbody>
    </table>
    <p>Source · CUI Academic Council, effective for Fall 2021 admissions onward.</p>
    <a href={gradingUrl} target="_blank" rel="noreferrer">Grade points and rounding ↗</a>
    <a href={assessmentUrl} target="_blank" rel="noreferrer">Assessment weights ↗</a>
  </details>;
}

function Semester({courses,open,target,setTarget}) {
  const plan=semesterPlan(courses,target===""?null:Number(target));
  return <div className="marksGrid">
    <section className="card semesterList">
      <h2>Semester courses</h2>
      <p>Open a course to enter marks. A course with no plan uses its recorded grade points. Draft scores are included in this estimate.</p>
      {courses.map((c,i)=>{
        const r=plan.rows?.[i];
        const projection=r?.projected??(!c.marks?c.points:null);
        const status=!c.marks && c.points!==null?"Fixed grade":!r || r.incomplete || r.error?"Enter internal marks":
          r.pending?.length===2?"2 pending finals":r.pending?.length?"1 pending final":"Finals entered";
        return <button key={c.id} className="row full" onClick={()=>open(c.id)}>
          <span className="grow">{c.title}<small>{c.credits} credits · {status}</small></span>
          <b>{projection!=null?points(projection):"—"}</b><Icon name="arrow" size={16}/>
        </button>;
      })}
    </section>
    <div className="stack">
      <section className="card">
        <label>Desired semester GPA<input type="number" min="0" max="4" step="0.01" value={target} onChange={e=>setTarget(e.target.value)}/></label>
        <div className="targetResult" aria-live="polite">
          {plan.error?<p>{plan.error}</p>:plan.incomplete?<p>Enter internal marks or grade points for every course first.</p>:<>
            {plan.needed===null?<h2>my condolences twin</h2>:plan.pending?
              <><strong>{fmt(plan.needed)} <span>/ 50</span></strong><p>Minimum common score on each of your {plan.pending} remaining {plan.pending===1?"final":"finals"}.</p></>:<h2>All courses graded</h2>}
            <div className="marksLine"><span>Projected GPA</span><b>{points(plan.projected)}</b></div>
            <div className="marksLine"><span>Highest possible GPA</span><b>{points(plan.best)}</b></div>
          </>}
        </div>
        <small>This estimate uses the unrounded credit-weighted average for this semester. Different scores across exams can also meet the target.</small>
      </section>
      <Scheme/>
    </div>
  </div>;
}

export default function Marks({courses,update,enabled,edit,selected,select}) {
  const [semester,setSemester]=useState(false);
  const [target,setTarget]=useState("3.50");
  const [drafts,setDrafts]=useState({});
  const [saved,message]=useState("");
  const course=courses.find(c=>c.id===selected)??courses[0];
  if(!course) return <section className="card stack"><h2>Plan your finals</h2>
    <p>Add your first course and its credit hours to get started.</p>
    <button className="link" onClick={()=>edit("Course")}>Add a course <Icon name="arrow" size={16}/></button></section>;
  const id=course.id;
  const m=drafts[id]??course.marks??blankMarks();
  const plan=coursePlan(course,m);
  const lab=course.lab, theory=course.credits>Number(lab);
  const theoryShare=1-Number(lab)/course.credits;
  const labTotal=lab&&!marksError(m)?labAssignments(m.labs):null;
  function change(field,value){
    message("");
    setDrafts(previous=>({...previous,[id]:{...m,[field]:value}}));
  }
  function open(courseId){select(courseId);setSemester(false);message("");}
  function score(field,label,max) {
    return <Score label={label} max={max} value={m[field]} onChange={n=>change(field,n)}/>;
  }
  function save(clear=false){
    if(clear && !confirm("Clear this course’s marks and target? Recorded grade points stay unchanged.")) return;
    update(d=>({...d,courses:d.courses.map(c=>c.id===id?{...c,marks:clear?null:m}:c)}));
    setDrafts(previous=>{const next={...previous};delete next[id];return next;});
    message(clear?"Plan cleared.":"Plan applied to this workspace.");
  }
  const termCourses=courses.map(c=>drafts[c.id]?{...c,marks:drafts[c.id]}:c);
  return <div className="marks stack">
    <div className="pills">
      <button aria-pressed={!semester} onClick={()=>setSemester(false)}>Course target</button>
      <button aria-pressed={semester} onClick={()=>setSemester(true)}>Semester GPA</button>
    </div>
    {!enabled && <p className="marksNotice">Calculator only. Run the updated supabase/setup.sql in Supabase and reload to enable saving. Drafts last until reload.</p>}
    {semester?<Semester courses={termCourses} open={open} target={target} setTarget={setTarget}/>:<>
      <div className="marksGrid">
        <div className="stack">
          <section className="card">
            <label>Course<select value={id} onChange={e=>open(e.target.value)}>
              {courses.map(c=><option key={c.id} value={c.id}>{c.title}{drafts[c.id]?" · draft":""}</option>)}
            </select></label>
            <p>{course.credits} credits · {lab?(course.credits-1)+" + 1 · "+pct(theoryShare)+" theory / "+pct(1/course.credits)+" lab":"Theory only"}</p>
          </section>
          {theory && <section className="card">
            <div className="between"><h2>Theory</h2><small>{pct(theoryShare)} of course</small></div>
            <p>Use weighted totals for quizzes and assignments.</p>
            <div className="pair">
              {score("quiz","Quizzes",15)}{score("assignment","Assignments",10)}
              {score("mid","Theory midterm",25)}{score("final","Theory final (optional)",50)}
            </div>
            {m.quiz!=null && m.assignment!=null && m.mid!=null && !plan.error &&
              <div className="marksLine"><span>Theory internals</span><b>{fmt(m.quiz+m.assignment+m.mid)} / 50</b></div>}
          </section>}
          {lab && <section className="card">
            <div className="between"><h2>Lab</h2><small>{pct(1/course.credits)} of course</small></div>
            <p>Four assignments, each worth 6.25 marks. Enter your score and each assignment’s maximum.</p>
            {m.labs.map((a,i)=>{
              const set=(key,n)=>change("labs",m.labs.map((row,j)=>j===i?{...row,[key]:n}:row));
              return <div className="labScore" key={i}><b>Lab {i+1}</b>
                <Score label="Earned" ariaLabel={"Lab "+(i+1)+" earned"} value={a.earned} onChange={n=>set("earned",n)}/>
                <Score label="Maximum" ariaLabel={"Lab "+(i+1)+" maximum"} value={a.max} positive onChange={n=>set("max",n)}/>
              </div>;
            })}
            <div className="marksLine"><span>Lab assignments</span><b>{fmt(labTotal)} / 25</b></div>
            <div className="pair">{score("labMid","Lab midterm",25)}{score("labFinal","Lab final (optional)",50)}</div>
            {labTotal!=null && m.labMid!=null && <div className="marksLine"><span>Lab internals</span><b>{fmt(labTotal+m.labMid)} / 50</b></div>}
          </section>}
        </div>
        <div className="stack marksSummary">
          <section className="card">
            <label>Desired course GPA<select value={m.target} onChange={e=>change("target",Number(e.target.value))}>
              {grades.slice(0,-1).map(g=><option key={g.letter} value={g.points}>{points(g.points)} · {g.letter} · {g.minimum}+ marks</option>)}
            </select></label>
            <TargetResult plan={plan}/>
            <small>Leave finals blank to solve for them. Enter a predicted or known score to hold it fixed. Rounding applies once to the weighted course total.</small>
            {enabled && <div className="between marksActions">
              <button className="primary" disabled={!!plan.error || !drafts[id]} onClick={()=>save()}>Save plan</button>
              <button className="link" disabled={!drafts[id]&&!course.marks} onClick={()=>save(true)}>Clear</button>
            </div>}
            {enabled && <small>{drafts[id]?"Unsaved draft. Your recorded grade stays unchanged.":saved|| (course.marks?"Saved course plan.":"")}</small>}
          </section>
          <Scheme/>
        </div>
      </div>
    </>}
  </div>;
}
