import {test} from "node:test";
import assert from "node:assert/strict";
import { attendance, budget, gpa, initial, offset, pakistanDate } from "../lib/student.mjs";

test("the day rolls over at midnight in Pakistan", () => {
  assert.equal(pakistanDate(new Date("2026-12-31T19:00:00Z")), "2027-01-01");
  assert.equal(offset("2026-12-31",1),"2027-01-01");
});

test("attendance handles a new course, the cutoff, safe absences and recovery",()=>{
  const result = n=>attendance({attended:n, held:20},75);
  assert.equal(attendance({attended:0,held:0},75).percent,null);
  assert.equal(result(15).advice,"Attend next class");
  assert.equal(result(18).advice,"Can miss 4");
  assert.equal(result(14).advice,"Attend next 4 to recover");
  assert.equal(attendance({attended:7,held:10},80).advice,"Attend next 5 to recover");
});

test("GPA is weighted, excludes pending grades, and includes zeroes",()=>{
  assert.equal(gpa([]),"—");
  assert.equal(gpa([{credits:3,points:4},{credits:1,points:0},{credits:4,points:null}]),"3.00");
});

test("monthly totals, daily limit, leap day and overspending",()=>{
  const data = initial("2028-02-28",false);
  data.allowance = 1000;
  data.expenses = [{category:"Food",amount:501,date:"2028-02-28"},{category:"Study",amount:800,date:"2028-01-25"}];
  const feb = budget(data,"2028-02-28");
  assert.equal(feb.daily,249);
  assert.equal(feb.remaining,499);
  data.allowance = 500;
  assert.equal(budget(data,"2028-02-29").daily,0);
  assert.equal(budget(data,"2028-03-01").remaining,500);
});
