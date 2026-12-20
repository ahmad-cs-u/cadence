import {clock, days, endOf, meetingFor, meetings, progress} from "../lib/academic.mjs";
import {colors, dateLabel} from "../lib/student.mjs";
import Icon from "./Icon";

export function CourseDetail({course:c,data}) {
  return <>
    <small>{c.credits} credits · {c.credits-Number(c.lab)} theory + {Number(c.lab)} lab · {c.lab?"3h lab weekly · ":""}{c.points??"No"} grade points</small>
    <span className="counts">{["Quiz","Assignment"].map(type=>{
      const {planned,done,total}=progress(data,c,type);
      return <span key={type}><b>{done}/{total}</b> {type==="Quiz"?"quizzes":"assignments"} done · {planned} planned</span>;
    })}{c.lab && <span><b>{c.marks?.labs.filter(a=>a.earned!==null && a.max!==null).length??0}/4</b> lab assignments scored · {c.marks?.labMid!=null?1:0}/1 lab midterm · {c.marks?.labFinal!=null?1:0}/1 lab final</span>}</span>
  </>;
}

export default function Schedule({data, edit, exams, today}) {
  const rows = exams ? data.exams : data.classes;
  const groups = exams ? [...new Set(rows.map(r=>r.date))].sort() : days.map((_,i)=>i);
  const slots = data.courses.flatMap(c=>meetings(c));
  const weekday=(new Date(today+"T00:00:00Z").getUTCDay()+6)%7;
  const hours=rows.reduce((total,r)=>total+(exams?r.minutes:meetingFor(data,r).minutes),0)/60;
  return <section className="card schedule">
    <div className="heading between">
      <h2>{exams?"Exam schedule":"Weekly classes"}</h2>
      <small>{exams?rows.length+" exams":rows.length+" of "+slots.length+" sessions"} · {hours.toLocaleString("en",{maximumFractionDigits:2})} h · PKT</small>
    </div>
    {!data.courses.length && <button className="link" onClick={()=>edit("Course")}>Add your first course <Icon name="arrow" size={16}/></button>}
    {exams && !rows.length && <p>No exams scheduled yet.</p>}
    {groups.map(key=>{
      const dayRows=rows.filter(r=>(exams?r.date:r.day)===key).sort((a,b)=>a.start.localeCompare(b.start));
      const active=exams?key===today:key===weekday;
      return <div key={key} className={"day"+(active?" active":"")}>
        <div className="dayName">{exams?dateLabel(key,{weekday:"short",day:"numeric",month:"short",year:"numeric"}):days[key]}
          {active && <small>Today</small>}{exams && key<today && <small>Past</small>}</div>
        <div className="events">
          {!dayRows.length && <small>No classes</small>}
          {dayRows.map(r=>{
            const index=data.courses.findIndex(c=>c.id===r.course);
            const name=exams?r.type:meetingFor(data,r).label;
            return <button className="event" key={r.id} style={{borderColor:colors[index%4]}} onClick={()=>edit(exams?"Exam":"Class",r)}>
              <b>{r.start} – {clock(endOf(data,r))}</b>
              <span>{data.courses[index].title}<small>{name}{r.room?" · "+r.room:""}</small></span>
              <Icon name="edit" size={15}/>
            </button>;
          })}
        </div>
      </div>;
    })}
  </section>;
}
