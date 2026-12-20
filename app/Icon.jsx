const paths = {
  Marks:"M5 2h14v20H5zM8 6h8v3H8zM9 13h.1m3 0h.1m3 0h.1M9 17h.1m3 0h.1m3 0h.1",
  Timetable:"M3 4h18v16H3zM3 9h18M3 14h18M9 9v11m6-11v11",
  Exams:"M6 3h9l4 4v14H5V3zM14 3v5h5M9 12h6m-6 4h4",
  account:"M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
  brand: "M2 10v4m5-9v14m5-17v20m5-15v10m5-7v4",
  Overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  Planner: "M7 3v4m10-4v4M3 10h18M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M8 15l3 3 5-5",
  Courses: "M2 9l10-5 10 5-10 5zM6 12v5q6 5 12 0v-5m4-3v7",
  Wallet: "M20 8H5a2 2 0 0 1 0-4h12v4M3 6v12q0 2 2 2h15V8m1 4h-5a2 2 0 0 0 0 4h5z",
  Focus: "M3 15v-3a9 9 0 0 1 18 0v3M3 13h4v7H5q-2 0-2-2zM21 13h-4v7h2q2 0 2-2z",
  Settings: "M3 6h4m4 0h10M3 12h11m4 0h3M3 18h5m4 0h9M7 4h4v4H7zm7 6h4v4h-4zm-6 6h4v4H8z",
  plus: "M5 12h14M12 5v14", close: "M6 6l12 12M6 18L18 6", arrow: "M4 12h16M14 6l6 6-6 6",
  check: "M4 12l5 5L20 6", play: "M7 4l13 8-13 8Z", pause: "M7 5v14M17 5v14",
  reset: "M3 4v6h6M3 10a9 9 0 1 1 2 8", menu:"M3 6h18M3 12h18M3 18h18",
  sound: "M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6m3-9q6 6 0 12",
  mute: "M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5",
  edit: "M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4", clock:"M12 7v6l4 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  pin:"M19 10q0 5-7 12-7-7-7-12a7 7 0 1 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0"
};
export default function Icon({name,size=20}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={name==="play"?"currentColor":"none"} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={name==="brand"||name==="pause"?3:1.8}><path d={paths[name]}/></svg>;
}
