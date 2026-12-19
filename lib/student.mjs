export const categories = ["Food", "Transport", "Study", "Other"];
export const colors = ["#31846a", "#ed915d", "#8d85cc", "#cfaa48"];

export function pakistanDate(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(now);
}

export function offset(date, days) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function dateLabel(date, options = { day: "numeric", month: "short" }) {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
}

export function attendance({ attended, held }, target) {
  const percent = held ? 100 * attended / held : null;
  const balance = attended * 100 - held * target;
  if (!held) return { percent, advice: "No classes yet" };
  if (balance < 0) {
    const count = Math.ceil(-balance / (100 - target));
    return { percent, advice: "Attend next " + count + " to recover" };
  }
  const spare = Math.floor(balance / target);
  return { percent, advice: spare ? "Can miss " + spare : "Attend next class" };
}

export function gpa(courses) {
  const marked = courses.filter(c => c.points !== null);
  const credits = marked.reduce((sum, c) => sum + c.credits, 0);
  return credits ? (marked.reduce((sum, c) => sum + c.credits * c.points, 0) / credits).toFixed(2) : "—";
}

export function budget(data, today) {
  const month = today.slice(0, 7);
  const expenses = data.expenses.filter(x => x.date.startsWith(month));
  const sums = categories.map(category => expenses.filter(x => x.category === category)
    .reduce((sum, x) => sum + x.amount, 0));
  const spent = sums.reduce((a, b) => a + b, 0);
  const remaining = data.allowance - spent;
  const lastDay = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7), 0)).getUTCDate();
  const days = lastDay - Number(today.slice(-2)) + 1;
  return { expenses, sums, spent, remaining, days, daily: Math.max(0, Math.floor(remaining / days)) };
}

export function initial(today, demo = true) {
  const base = { name: demo ? "Ahmad" : "Student", semester: "Semester 6", target: 75, allowance: 25000,
    courses: [], tasks: [], expenses: [], sessions: [], classes: [], exams: [] };
  if (!demo) return base;
  base.courses = [
    ["CSC337", "Advanced Web Technologies", 3, 18, 20, 3.7],
    ["CSC321", "Operating Systems", 4, 17, 20, 3.3],
    ["CSC350", "Computer Networks", 3, 15, 20, 3],
    ["CSC462", "Artificial Intelligence", 3, 19, 20, 4]
  ].map(([id, title, credits, attended, held, points]) => ({ id, title, credits, attended, held, points }));
  base.tasks = [
    ["Deploy Next.js app on Vercel", 0, 0], ["Lab 08 · CPU scheduling", 1, 1],
    ["Quiz · Routing protocols", 2, 3], ["Search algorithms worksheet", 3, 4]
  ].map(([title, course, days], i) => ({ id: "task" + i, title, course: base.courses[course].id,
    date: offset(today, days), done: false }));
  base.expenses = [
    ["Campus café", 0, 450], ["Metro card", 1, 2000], ["Lab manuals", 2, 1500],
    ["Hostel mess", 0, 5500], ["Mobile package", 3, 1100], ["Ride to campus", 1, 950]
  ].map(([title, category, amount], i) => ({ id: "exp" + i, title, category: categories[category],
    amount, date: offset(today, -Math.min(i, Number(today.slice(-2)) - 1)) }));
  return base;
}
