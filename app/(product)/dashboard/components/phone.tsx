import { useState } from "react";
import type { CalendarCell, DashboardStatSummary } from "../dashboard-shared";

export type Tab = "Today" | "Calendar" | "Activity";
const tabs = ["Today", "Calendar", "Activity"] as const;
const icons = [
  "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  "M3 5h18v16H3zM3 10h18M7 3v4m10-4v4",
  "M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12",
];
export function PhoneTabs({tab, select}: {tab: Tab; select: (tab: Tab)=>void}) {
  return <nav className="phone-tabs" aria-label="Attendance">
    {tabs.map((t,i) => <button key={t} aria-current={tab===t ? "page" : undefined} onClick={()=>select(t)}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d={icons[i]}/></svg>{t}
    </button>)}
  </nav>;
}

const filters = ["All","Office","Leave","Home","Needs review"];
function activityLabels(cell: CalendarCell) {
  // The dashboard groups punches newest first. Read each day in time order.
  const punches = cell.badges.filter(b => b.tone.startsWith("present-")).reverse();
  const other = cell.badges.filter(b => !b.tone.startsWith("present-"));
  return [...punches, ...other].map(b => b.label).join(" · ");
}

function issue(c: CalendarCell) {
  if (c.planned) return "";
  const n = (tone:string)=>c.badges.filter(b=>b.tone===tone).length;
  if (c.hasLeave && (c.hasPresent || c.hasWfh)) return "Overlapping entries";
  if (n("present-in") > n("present-out") + (c.isToday ? 1 : 0)) return "Missing check-out";
  if (n("present-out") > n("present-in")) return "Missing check-in";
  if (c.hasLeave && c.hasWeeklyOff) return "Leave on weekly off";
  return "";
}
export function PhoneMonth({cells, stats, hours, activity, select, loading}: {
  cells:CalendarCell[]; stats:DashboardStatSummary; hours:(key:string)=>string|undefined;
  activity:boolean; select:(key:string,current:boolean)=>void; loading:boolean;
}) {
  const [filter,setFilter]=useState(0);
  const [reverse,setReverse]=useState(true);
  const rows=cells.filter(c=>c.inCurrentMonth && c.badges.length && [true,c.hasPresent,c.hasLeave,c.hasWfh,!!issue(c)][filter]);
  if(reverse) rows.reverse();
  if(activity) return <div className="phone-feed">
    <div>{filters.map((f,i)=><button key={f} aria-pressed={i===filter} onClick={()=>setFilter(i)}>{f}</button>)}</div>
    <button onClick={()=>setReverse(!reverse)}>{reverse?"Newest first ↓":"Oldest first ↑"}</button>
    {rows.map(c=><button className="phone-row" key={c.dateKey} onClick={()=>select(c.dateKey,true)}>
      <b>{c.dayNumber}<small>{new Date(c.dateKey+"T12:00").toLocaleDateString("en",{weekday:"short"})}</small></b>
      <span>
        {c.planned && (c.hasPresent || c.hasLeave || c.hasWfh) && <small>Planned</small>}
        {activityLabels(c)}
        {issue(c) && <em>{issue(c)}</em>}
      </span>+
    </button>)}
    {!rows.length && <p>{loading?"Loading…":"No matching records"}</p>}
  </div>;
  return <>
    <div className="phone-counts">{[stats.presentDays,stats.leaveDays,stats.wfhDays].map((n,i)=>
      <div key={i}>{["Present","Leave","From home"][i]}<strong>{loading?"…":n+(n===1?" day":" days")}</strong></div>)}</div>
    <div className="phone-grid" style={{gridTemplateRows: `auto repeat(${cells.length / 7}, minmax(52px, 1fr))`}}>
      {Array.from("SMTWTFS",(d,i)=><small key={i}>{d}</small>)}
      {cells.map(c=><button key={c.dateKey} aria-label={[c.dateKey,...c.badges.map(b=>b.label)].join(", ")}
        aria-current={c.isToday?"date":undefined} className={!c.inCurrentMonth?"outside":c.hasWeeklyOff?"rest":""}
        onClick={()=>select(c.dateKey,c.inCurrentMonth)}>
        {c.dayNumber}
        {c.inCurrentMonth && <><small>{hours(c.dateKey)?.replace("h ",":").replace("m","").replace(/:(\d)$/,":0$1")}</small>
        <span data-planned={c.planned}>{c.hasPresent&&<i/>}{c.hasLeave&&<i className="leave"/>}{c.hasWfh&&<i className="remote"/>}</span></>}
      </button>)}
    </div>
    <div className="phone-key"><span><i/>Office</span><span><i className="leave"/>Leave</span><span><i className="remote"/>Home</span><span><i className="rest"/>Weekly off</span></div>
  </>;
}
