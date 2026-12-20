import { categories, offset } from "./student.mjs";
import { marksError } from "./marks.mjs";

export const days = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
export const taskTypes = ["Task","Quiz","Assignment"];
export const examTypes = ["Midterm","Final","Lab exam","Other"];

// Upgrade existing browser records without inventing meetings in a student's timetable.
export function upgrade(data) {
  return {
    ...data,
    classes: data.classes ?? [],
    exams: data.exams ?? [],
    courses: data.courses.map(c => ({
      lab: c.credits === 4, quizzes: 4, assignments: 4, ...c
    })),
    tasks: data.tasks.map(t => ({
      type: t.course && /^quiz\b/i.test(t.title) ? "Quiz" : "Task", ...t
    }))
  };
}

export function demo(data, today) {
  const d = upgrade(data);
  d.tasks[0].type = "Assignment";
  d.tasks[3].type = "Assignment";
  d.classes = [
    [0,1,0,"08:30","A-12"], [0,2,2,"08:30","A-12"],
    [1,1,1,"10:00","B-04"], [1,2,1,"11:30","B-04"], [1,0,3,"13:30","Lab 3"],
    [2,1,0,"10:00","C-17"], [2,2,3,"10:00","C-17"],
    [3,1,2,"11:30","A-08"], [3,2,4,"08:30","A-08"]
  ].map(([course,slot,day,start,room], i)=>({id:"class"+i,course:d.courses[course].id,slot,day,start,room}));
  d.exams = d.courses.map((c,i)=>({id:"exam"+i, course:c.id, type:"Final",
    date:offset(today,8+i*3),start:i%2?"13:00":"09:00",minutes:180,room:"Hall "+(i+1)}));
  return d;
}

export function progress(data, course, type) {
  const tasks = data.tasks.filter(t=>t.course===course.id && t.type===type);
  const total = type==="Quiz" ? course.quizzes : course.assignments;
  return {planned:tasks.length, done:tasks.filter(t=>t.done).length, total:Math.max(total,tasks.length)};
}

// Slot 0 is the weekly lab. Numbered theory meetings may run back to back.
export function meetings(course) {
  if (!course || !Number.isInteger(course.credits) || course.credits<1 || course.credits>12) return [];
  const theory = course.credits - Number(course.lab);
  const duration = theory % 3 === 0 ? 90 : 60;
  const slots = Array.from({length:theory*60/duration},(_,i)=>({
    slot:i+1, label:"Theory "+(i+1), minutes:duration
  }));
  if (course.lab) slots.push({slot:0,label:"Lab",minutes:180});
  return slots;
}

export function meetingFor(data, row) {
  return meetings(data.courses.find(c=>c.id===row.course)).find(s=>s.slot===row.slot);
}

export const clock = n => String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
export const startOf = row => Number(row.start.slice(0,2))*60 + Number(row.start.slice(3));
export const endOf = (data,row) => startOf(row) + (row.minutes ?? meetingFor(data,row)?.minutes);

const int = (v,low,high) => Number.isInteger(v) && v>=low && v<=high;
const text = (v,max=80) => typeof v==="string" && !!v.trim() && v.length<=max;
const validDate = d => typeof d==="string" && /^20\d\d-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && offset(d,0)===d;
const validTime = t => typeof t==="string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

function scheduleError(d, exams) {
  const used = new Set();
  const ends = new Map();
  const rows = exams ? d.exams : d.classes;
  for (const row of rows.slice().sort((a,b)=>String(a.start).localeCompare(String(b.start)))) {
    if (!validTime(row.start) || typeof row.room!=="string" || row.room.length>64)
      return "Check the room and start time.";
    if (!d.courses.some(c=>c.id===row.course)) return "Select a course first.";
    if (exams) {
      if (!validDate(row.date) || !examTypes.includes(row.type) || !int(row.minutes,1,600))
        return "Check the exam date, type and duration.";
    } else {
      if (!int(row.day,0,6) || !meetingFor(d,row)) return "Remove incompatible timetable sessions before changing the course credits.";
      const key = row.course + ":" + row.slot;
      if (used.has(key)) return "This weekly session is already on the timetable.";
      used.add(key);
    }
    const day = exams ? row.date : row.day;
    const end = endOf(d,row);
    if (end>1440) return "Sessions must finish by midnight.";
    if (startOf(row)<ends.get(day)) return exams ? "This exam overlaps another exam." : "This class overlaps another class.";
    ends.set(day,end);
  }
  return "";
}

export function validate(d) {
  if (!d || !text(d.name,28) || !text(d.semester,36) || !int(d.target,1,99) || !int(d.allowance,1,999999999))
    return "Check the profile, attendance target and monthly budget.";
  for (const key of ["courses","tasks","classes","exams","expenses","sessions"]) {
    const rows = d[key];
    if (!Array.isArray(rows) || rows.length>(key==="courses"?100:5000) ||
        rows.some(r=>!text(r?.id,64) || !/^[\w-]+$/.test(r.id)) ||
        new Set(rows.map(r=>r.id)).size!==rows.length) return "Invalid "+key+" list.";
  }
  for (const c of d.courses) {
    if(c.marks!=null && marksError(c.marks)) return marksError(c.marks);
    if (!text(c.title) || typeof c.lab!=="boolean" || !int(c.credits,1,12) ||
        (c.points!==null && (!Number.isFinite(c.points)||c.points<0||c.points>4))) return "Check course details.";
    if (!int(c.held,0,9999) || !int(c.attended,0,c.held)) return "Classes attended cannot exceed classes held.";
    if (!int(c.quizzes,4,99) || !int(c.assignments,4,99)) return "Each course needs at least 4 quizzes and 4 assignments.";
  }
  if (d.tasks.some(t=>!text(t.title)||!validDate(t.date)||typeof t.done!=="boolean"||!taskTypes.includes(t.type)||
      !(t.course==="" && t.type==="Task" || d.courses.some(c=>c.id===t.course)))) return "Choose a course for each quiz or assignment and check the due date.";
  if (d.expenses.some(x=>!text(x.title)||!validDate(x.date)||!categories.includes(x.category)||!int(x.amount,1,999999999)))
    return "Check the expense details.";
  if (d.sessions.some(x=>!validDate(x.date)||![15,25,50].includes(x.minutes))) return "Invalid focus session.";
  return scheduleError(d,false) || scheduleError(d,true);
}

export function removeCourse(d,id) {
  return {...d,courses:d.courses.filter(c=>c.id!==id),
    tasks:d.tasks.map(t=>t.course===id?{...t,course:"",type:"Task"}:t),
    classes:d.classes.filter(x=>x.course!==id), exams:d.exams.filter(x=>x.course!==id)};
}
