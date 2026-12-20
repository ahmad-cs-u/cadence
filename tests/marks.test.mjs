import {test} from "node:test";
import assert from "node:assert/strict";
import {blankMarks,coursePlan,gradeFor,labAssignments,marksError,semesterPlan} from "../lib/marks.mjs";
import {initial} from "../lib/student.mjs";
import {demo,validate} from "../lib/academic.mjs";
import {artworks} from "../lib/gallery.mjs";

const theory={credits:3,lab:false,points:null};
const both={...theory,lab:true};
function marks() {
  return {...blankMarks(),quiz:12,assignment:8,mid:20,labMid:15,
    labs:[{earned:8,max:10},{earned:16,max:20},{earned:24,max:30},{earned:4,max:5}]};
}

test("the CUI table uses half-up rounding at all 10 grade boundaries",()=>{
  const cases=[[85,4],[80,3.66],[75,3.33],[71,3],[68,2.66],[64,2.33],[61,2],[58,1.66],[54,1.3],[50,1]];
  for (const [cutoff,points] of cases){
    assert.equal(gradeFor(cutoff-0.5).points,points);
    assert.ok(gradeFor(cutoff-0.51).points<points);
  }
  assert.equal(gradeFor(100).letter,"A");
  assert.equal(gradeFor(49.49).letter,"F");
});

test("lab assignments have equal weights even with different denominators",()=>{
  assert.equal(labAssignments([{earned:1,max:1},{earned:0,max:100},{earned:1,max:2},{earned:1,max:2}]),12.5);
  assert.equal(labAssignments(blankMarks().labs),null);
});

test("theory, lab only, 2+1 and 3+1 use exact credit proportions",()=>{
  const m=marks();
  assert.equal(coursePlan(theory,m).needed,44.5);
  assert.equal(coursePlan({...both,credits:1},m).needed,49.5);
  assert.equal(coursePlan(both,m).needed,46.17);
  assert.equal(coursePlan({...both,credits:4},m).needed,45.75);
  assert.equal(coursePlan({...both,credits:4},{...m,labFinal:48}).needed,45);
  assert.equal(coursePlan({...both,credits:4},{...m,final:48}).needed,39);
  assert.equal(coursePlan(both,{...m,labFinal:0}).needed,null);
  assert.equal(coursePlan(both,{...m,final:45,labFinal:49}).current.points,4);
});

test("an empty final is unknown, an entered zero is fixed, missing and invalid marks are distinct",()=>{
  assert.equal(coursePlan(theory,blankMarks()).incomplete,true);
  assert.equal(coursePlan(theory,{...marks(),final:0}).needed,null);
  assert.equal(coursePlan(theory,{...marks(),mid:0}).needed,null);
  assert.equal(coursePlan(theory,{...marks(),mid:25,quiz:15,assignment:10,target:1}).needed,0);
  for (const patch of [{quiz:16},{assignment:-1},{mid:26},{labMid:26},{labFinal:51},{target:3.9},{labs:[]}]){
    assert.ok(marksError({...marks(),...patch}));
  }
  const m=marks();
  m.labs[2].max=0;
  assert.ok(marksError(m));
  m.labs[2].max=10;
  assert.ok(marksError(m));
});

test("semester planner respects credits, fixed grades, draft finals and impossible targets",()=>{
  const courses=[{...theory,marks:marks()},{...both,credits:1,points:2}];
  assert.equal(semesterPlan(courses,3.5).needed,44.5);
  assert.equal(semesterPlan(courses,3.51).needed,null);
  assert.equal(semesterPlan(courses,3.5).best,3.5);
  assert.equal(semesterPlan([theory],3).incomplete,true);
  assert.equal(semesterPlan([{...theory,points:3}],3).pending,0);
  assert.equal(semesterPlan([{...theory,marks:{...marks(),mid:null},points:4}],3).incomplete,true);
});

test("workspace validation checks marks while accepting older courses",()=>{
  const d=demo(initial("2026-12-20"),"2026-12-20");
  assert.equal(validate(d),"");
  d.courses[0].marks=marks();
  assert.equal(validate(d),"");
  d.courses[0].marks.final=51;
  assert.ok(validate(d));
});

test("gallery records point to distinct Commons pages and image hosts",()=>{
  assert.equal(new Set(artworks.map(w=>w.source)).size,6);
  for(const w of artworks){
    assert.equal(new URL(w.source).hostname,"commons.wikimedia.org");
    assert.ok(w.urls.every(url=>/^https:\/\/(thumb|upload)\.wikimedia\.org\//.test(url)));
  }
});
