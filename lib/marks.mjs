// CUI Academic Council notification of 18 November 2021, pages 1–2.
export const gradingUrl = "https://ww2.comsats.edu.pk/qec/downloads/Notification4304.pdf";
export const assessmentUrl = "https://ww2.comsats.edu.pk/qec/downloads/Notification%202321%20CUI%20Revised%20Criteria.pdf";
export const grades = [
  [85,"A",4], [80,"A-",3.66], [75,"B+",3.33], [71,"B",3],
  [68,"B-",2.66], [64,"C+",2.33], [61,"C",2], [58,"C-",1.66],
  [54,"D+",1.30], [50,"D",1], [0,"F",0]
].map(([minimum,letter,points])=>({minimum,letter,points}));

const epsilon = 1e-9;
export function gradeFor(percent) {
  const rounded = Math.floor(percent+0.5+epsilon);
  return {...grades.find(g=>rounded>=g.minimum),rounded};
}

export function blankMarks() {
  return {target:4,quiz:null,assignment:null,mid:null,final:null,labMid:null,labFinal:null,
    labs:Array.from({length:4},()=>({earned:null,max:null}))};
}

const within=(n,limit)=>n===null || (Number.isFinite(n) && n>=0 && n<=limit);
export function marksError(m) {
  if (!m || !grades.some(g=>g.points===m.target && g.points>0) ||
      !Array.isArray(m.labs) || m.labs.length!==4) return "Check the target and lab assignments.";
  const limits={quiz:15,assignment:10,mid:25,final:50,labMid:25,labFinal:50};
  for (const [key,limit] of Object.entries(limits)) {
    if(!within(m[key],limit)) return "Each score must be between 0 and its maximum.";
  }
  if (m.labs.some(x=>!x || !within(x.max,100000) || x.max===0 || !within(x.earned,x.max??100000)))
    return "Use a positive lab maximum and enter no more than that amount.";
  return "";
}

export function labAssignments(labs) {
  if (labs.some(x=>x.earned===null || x.max===null)) return null;
  return labs.reduce((total,x)=>total+x.earned/x.max,0)*25/4;
}

export function breakdown(c,m) {
  const error=marksError(m);
  if(error) return {error};
  const labWeight=c.lab?1/c.credits:0;
  const theoryWeight=1-labWeight;
  const assignments=labAssignments(m.labs);
  const theory=[m.quiz,m.assignment,m.mid].includes(null)?null:m.quiz+m.assignment+m.mid;
  const lab=assignments===null || m.labMid===null ? null : assignments+m.labMid;
  if((theoryWeight && theory===null) || (labWeight && lab===null)) return {incomplete:true};
  const internals=theoryWeight*theory+labWeight*lab;
  const base=internals+theoryWeight*(m.final??0)+labWeight*(m.labFinal??0);
  const pending=[];
  if(theoryWeight && m.final===null) pending.push("theory");
  if(labWeight && m.labFinal===null) pending.push("lab");
  const weight=(m.final===null?theoryWeight:0)+(m.labFinal===null?labWeight:0);
  const target=grades.find(g=>g.points===m.target);
  return {base,weight,theory,lab,internals,pending,target};
}

// Find the lowest common final mark, in hundredths, without rounding a component
// before applying its credit weight. The CUI grade thresholds are step functions.
function minimumFinal(meets) {
  if (!meets(50)) return null;
  let lo=0, hi=5000;
  while(lo<hi) {
    const mid=Math.floor((lo+hi)/2);
    if(meets(mid/100)) hi=mid;
    else lo=mid+1;
  }
  return lo/100;
}

export function coursePlan(c,m) {
  const result=breakdown(c,m);
  if(result.error || result.incomplete) return result;
  const {base,weight,target}=result;
  const at=score=>gradeFor(base+weight*score);
  const needed=minimumFinal(score=>at(score).points>=target.points);
  return {...result,needed,best:at(50),current:at(0),max:base+50*weight};
}

export function semesterPlan(courses,target) {
  if (!Number.isFinite(target) || target<0 || target>4) return {error:"Choose a GPA from 0 to 4."};
  const rows=courses.map(c=>{
    if(!c.marks) return {course:c,points:c.points,incomplete:c.points===null};
    return {course:c,...breakdown(c,c.marks)};
  });
  if(!rows.length || rows.some(r=>r.error || r.incomplete)) return {rows,incomplete:true};
  const credits=courses.reduce((n,c)=>n+c.credits,0);
  const pointsAt=(r,score)=>r.points??gradeFor(r.base+r.weight*score).points;
  const average=score=>rows.reduce((sum,r)=>sum+pointsAt(r,score)*r.course.credits,0)/credits;
  const needed=minimumFinal(score=>average(score)+epsilon>=target);
  return {rows:rows.map(r=>({...r,projected:pointsAt(r,needed??50)})),
    pending:rows.reduce((sum,r)=>sum+(r.pending?.length??0),0),credits,needed,
    best:average(50),projected:average(needed??50)};
}
