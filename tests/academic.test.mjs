import {test} from "node:test";
import assert from "node:assert/strict";
import {demo,upgrade,meetings,progress,removeCourse,validate} from "../lib/academic.mjs";
import {initial} from "../lib/student.mjs";

const today="2026-12-20";
const sample=()=>demo(initial(today),today);

test("previous guest records keep credits, grades, expenses and work without creating meetings",()=>{
  const original=initial(today);
  delete original.classes;
  delete original.exams;
  const d=upgrade(original);
  assert.equal(validate(d),"");
  assert.deepEqual(d.classes,[]);
  assert.deepEqual(d.exams,[]);
  assert.deepEqual(d.expenses,original.expenses);
  assert.equal(d.tasks[2].type,"Quiz");
  assert.deepEqual(upgrade(d),d);
  assert.deepEqual(meetings(d.courses[1]).map(m=>m.minutes),[90,90,180]);
  assert.deepEqual(meetings(d.courses[0]).map(m=>m.minutes),[90,90]);
});

test("assessment minimums apply independently and completed counts follow planner entries",()=>{
  const d=sample(), c=d.courses[0];
  assert.equal(validate(d),"");
  for (const field of ["assignments","quizzes"]) {
    c[field]=3;
    assert.match(validate(d),/at least 4/);
    c[field]=4;
  }
  d.tasks[0].done=true;
  assert.deepEqual(progress(d,c,"Assignment"),{done:1,planned:1,total:4});
  assert.deepEqual(progress(d,c,"Quiz"),{done:0,planned:0,total:4});
  d.tasks[0].course="";
  assert.match(validate(d),/course/);
});

test("back-to-back lectures are allowed, duplicate sessions and overlaps are rejected",()=>{
  const d=sample();
  assert.equal(validate(d),"");
  const second=d.classes[3];
  second.start="11:29";
  assert.match(validate(d),/overlap/);
  second.start="11:30";
  second.slot=1;
  assert.match(validate(d),/already/);
  second.slot=2;
  d.classes[4].start="21:01";
  assert.match(validate(d),/midnight/);
});

test("dates must exist, exams can touch but cannot overlap, deletion keeps personal tasks",()=>{
  const d=sample();
  d.exams[1].date="2027-02-29";
  assert.match(validate(d),/exam date/);
  d.exams[1].date=d.exams[0].date;
  d.exams[1].start="11:59";
  assert.match(validate(d),/overlap/);
  d.exams[1].start="12:00";
  assert.equal(validate(d),"");
  const remaining=removeCourse(d,d.courses[0].id);
  assert.equal(remaining.tasks[0].course,"");
  assert.equal(remaining.tasks[0].type,"Task");
  assert.equal(remaining.exams.length,3);
  assert.equal(remaining.classes.length,7);
  assert.equal(validate(remaining),"");
});
