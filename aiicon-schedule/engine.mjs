export const isIcon=ticket=>ticket==='ICON'||ticket==='PREMIER';
export const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
export const eligible=(s,ticket)=>s.published===true&&s.secret!==true&&['General Admission','ICON'].includes(s.access)&&(s.access!=='ICON'||isIcon(ticket));
export const isReadiness=s=>s.subtype==='Digital Readiness'||/digital readiness/i.test(s.title);
export const isPlayground=s=>/digital playground/i.test(s.title);
export const isLunch=s=>s.subtype==='Lunch'||/\bicon luncheon\b/i.test(s.title);
const isUpgradeBenefit=s=>isLunch(s)||s.subtype==='Reception'||/\bicon reception\b/i.test(s.title);
export const isLeveled=s=>(['Workshop','Panel'].includes(s.subtype)&&[1,2,3].includes(s.level))||isReadiness(s);
export const isMasterclass=s=>s.subtype==='Masterclass'||/masterclass/i.test(s.title);
export function fmt(m){const h=Math.floor(m/60),min=m%60;return (h%12||12)+':'+String(min).padStart(2,'0')+' '+(h>=12?'PM':'AM')}
export const timeRange=s=>fmt(s.start)+'–'+fmt(s.end);
export function assessScore(answers,config){
 const single=config.assessment.filter(q=>!q.multi).reduce((a,q)=>a+(Number(answers[q.id])||0),0);
 const multi=config.assessment.find(q=>q.multi);
 const total=multi.o.reduce((sum,o)=>sum+(o[2]||0),0);
 const selected=multi.o.filter(o=>(answers[multi.id]||[]).includes(o[0])).reduce((sum,o)=>sum+(o[2]||0),0);
 return Math.round((single+(total?selected/total*3:0))*10)/10;
}
export function assessLevel(score,c){return score<c.thresholds.intermediate?1:score<c.thresholds.advanced?2:3}
const norm=s=>String(s||'').trim().toLowerCase();
const canonical=(value,groups)=>{
 const raw=String(value||'').trim();const lower=norm(raw);
 if(!raw)return [];
 // Exact configured labels and aliases; phrases can contain qualifying text in parentheses.
 let hits=groups.filter(g=>[g.label,...g.aliases].some(x=>lower===norm(x)||lower.startsWith(norm(x)+' (')||lower.startsWith(norm(x)+' pro')||lower.startsWith(norm(x)+' or ')));
 if(hits.length)return hits.map(g=>g.id);
 return ['raw:'+raw.toLowerCase().replace(/\s+/g,' ')];
};
function toolParts(s){return Array.isArray(s)?s:String(s||'').split(/[,;|]+/).map(t=>t.trim()).filter(Boolean)}
export function sessionToolIds(s,c){
 const aliases={heygen:'video',capcut:'video'};
 const raw=toolParts(s.tools);
 const hits=[...(s.toolIds||[]).map(id=>aliases[id]||id),...raw.flatMap(t=>canonical(t,c.toolGroups))];
 // Explicit alternatives in a tool tag (e.g. "ChatGPT, Gemini, Claude or Copilot").
 if(raw.some(t=>/\bcopilot\b/i.test(t)))hits.push('copilot');
 return [...new Set(hits)];
}
export function sessionInterestIds(s,c){
 const known=Object.keys(c.interests);
 const tags=(s.interests||[]).map(i=>known.find(k=>norm(k)===norm(i))||i);
 if(sessionToolIds(s,c).includes('appbuild'))tags.push('AI App Building');
 return [...new Set(tags)];
}
export function deriveOptions(sessions,c){
 const interestSet=new Set(Object.keys(c.interests));
 for(const s of sessions){
  if(!eligible(s,'ICON'))continue;
  for(const i of sessionInterestIds(s,c))if(!c.excludedInterests.some(x=>norm(x)===norm(i)))interestSet.add(i);
 }
 return {interests:[...interestSet].map(id=>({id,label:c.interests[id]||id})),tools:c.toolGroups.map(g=>({id:g.id,label:g.label}))};
}
export function upgradeRecommendation(data,a,c,options){
 if(a.ticket==='PREMIER')return null;
 if(a.privateBuild)return {ticket:'PREMIER',reason:'You want dedicated one-on-one help building something of your own. Premier ICON includes two private, 90-minute workshops; choose two Premier trainers or book the same trainer twice.'};
 if(a.ticket!=='GA')return null;
 const potential=data.sessions.filter(s=>eligible(s,'ICON')&&s.access==='ICON'&&s.subtype==='Workshop'&&s.level<=a.level+1&&s.level>=a.level-1&&sessionInterestIds(s,c).some(g=>a.goals.slice(0,2).includes(g)));
 const upgradePlan=makePlan(data,{...a,ticket:'ICON'},c,options);
 const scheduled=new Set(upgradePlan.flatMap(d=>d.items.map(i=>i.session?.id)));
 const best=potential.filter(s=>scheduled.has(s.id)).map(s=>score(s,{...a,ticket:'ICON'},c,options)).sort((a,b)=>b.sc-a.sc)[0];
 return best?{ticket:'ICON',reason:'Your interests align with the ICON-only workshop “'+best.title+'”. ICON access would let you include it in your schedule.',session:best.id}:null;
}
export function score(s,a,c,options){
 let sc=0,why=[];
 const level=s.level||1, gap=level-a.level;
 sc+=c.score.levelGap[String(gap)]??0;
 if(!isReadiness(s)){
   if(gap===0)why.push('matches your '+c.levels[a.level].toLowerCase()+' level');
   if(gap===-1)why.push('a comfortable '+c.levels[level].toLowerCase()+' session');
   if(gap===1)why.push('a stretch to '+c.levels[level].toLowerCase());
 }
 a.goals.forEach((g,i)=>{if(sessionInterestIds(s,c).includes(g)){sc+=c.score.interest[i]||0;why.push('your #'+(i+1)+': '+(options.interests.find(x=>x.id===g)?.label||g).toLowerCase())}});
 const tools=sessionToolIds(s,c);const matches=[...new Set(a.tools)].filter(t=>tools.includes(t));
 if(matches.length){sc+=c.score.tool*matches.length;why.push('uses '+matches.map(t=>options.tools.find(x=>x.id===t)?.label||t).join(', '))}
 if(s.access==='ICON'&&isIcon(a.ticket)){sc+=c.score.icon;why.push('included with your ICON access')}
 if(isReadiness(s)){sc+=c.score.digitalReadiness;why.push('open-to-all Digital Readiness')}
 return {...s,sc,why};
}
export function makePlan(data,a,c,options,{lunchOn=true,choices={},recommendation=a.ticket==='GA'?upgradeRecommendation(data,a,c,options):null}={}){
 // Locked suggestions are informational, and only accompany an actual upgrade.
 // The recommendation evaluates an ICON plan, which never generates locked suggestions.
 const showLocked=a.ticket==='GA'&&['ICON','PREMIER'].includes(recommendation?.ticket);
 const available=data.sessions.filter(s=>eligible(s,a.ticket));
 const days=[];
 for(const day of [1,2,3]){
   const all=available.filter(s=>s.day===day).sort((a,b)=>a.start-b.start||a.end-b.end);
   const items=[],playground=all.filter(isPlayground);
   const dr=day===1?all.filter(isReadiness):[];
   // Sched may rename the opening masterclass and classify it as an ICON Workshop.
   const openingMaster=s=>day===1&&(isMasterclass(s)||(s.access==='ICON'&&s.subtype==='Workshop'&&dr.some(r=>overlap(s,r))));
   const matchedLocked=s=>s.id===recommendation?.session||(isLeveled(s)&&s.level>0&&Math.abs(s.level-a.level)<=1&&(sessionInterestIds(s,c).some(g=>a.goals.includes(g))||sessionToolIds(s,c).some(t=>a.tools.includes(t))));
   // The unlevelled opening masterclass is an all-level alternative for an upgraded pass:
   // show it only with an actual upgrade recommendation, not as a fabricated profile match.
   const openingAccessOption=s=>openingMaster(s)&&s.level===0;
   const restricted=showLocked?data.sessions.filter(s=>s.day===day&&eligible(s,'ICON')&&!eligible(s,a.ticket)&&!isPlayground(s)).sort((a,b)=>a.start-b.start||a.end-b.end):[];
   // Fixed networking benefits are display-only, separate from personalized recommendations
   // and scheduled items, so they never affect selection, overlap checks, copy or print.
   const upgradeBenefits=restricted.filter(isUpgradeBenefit);
   const markedLocked=restricted.filter(s=>!isUpgradeBenefit(s)&&(matchedLocked(s)||openingAccessOption(s))).map(s=>({...s,profileMatch:matchedLocked(s)}));
   const placedLocked=new Set();
   const attachLocked=list=>{list.forEach(s=>placedLocked.add(s.id));return list};
   if(day===1){
     const master=all.filter(openingMaster);
     const selected=isIcon(a.ticket)&&master.length?(choices.day1==='readiness'&&dr.length?dr[0]:master[0]):dr[0];
     all.filter(s=>!isReadiness(s)&&!openingMaster(s)&&!isPlayground(s)&&!isLeveled(s)).forEach(session=>items.push({session}));
     if(selected)items.push({session:selected,preferredId:isIcon(a.ticket)&&master.length?master[0].id:dr[0]?.id,day1Swap:isIcon(a.ticket)&&master.length&&dr.length?(selected.id===master[0].id?dr[0]:master[0]):null,locked:attachLocked(markedLocked.filter(openingMaster))});
   }else{
     const fixed=all.filter(s=>!isPlayground(s)&&!isLeveled(s)&&!(['Workshop','Panel'].includes(s.subtype))&&(!isLunch(s)||lunchOn));
     fixed.forEach(session=>items.push({session}));
     const chosen=[];
     for(let index=0;index<c.blocks.length;index++){
       const block=c.blocks[index],key=day+'-'+index;
       const blockLocked=markedLocked.filter(s=>['Workshop','Panel'].includes(s.subtype)&&s.start>=block.start&&s.start<=block.end);
       const candidates=all.filter(s=>isLeveled(s)&&!isPlayground(s)&&s.start>=block.start&&s.start<=block.end)
         .filter(s=>!fixed.some(f=>overlap(s,f))&&!chosen.some(f=>overlap(s,f)))
         .map(s=>score(s,a,c,options)).filter(s=>s.sc>0||isReadiness(s))
         .sort((a,b)=>b.sc-a.sc||a.start-b.start||a.title.localeCompare(b.title));
       if(!candidates.length){
         // Don't mark a block entirely occupied by a fixed event as open; show genuine free time only.
         const starts=all.filter(s=>isLeveled(s)&&s.start>=block.start&&s.start<=block.end);
         const blocked=starts.length&&starts.every(s=>fixed.some(f=>overlap(s,f))||chosen.some(f=>overlap(s,f)));
         const startEnd=block.end+1;
         const containsFixed=fixed.some(f=>f.start<=block.start&&f.end>=startEnd);
         const afterClosing=fixed.some(f=>/closing ceremony/i.test(f.title)&&f.start<=block.end&&index===c.blocks.length-1);
         if(!blocked&&!containsFixed&&!afterClosing)items.push({open:true,start:block.start,block:block.label,locked:attachLocked(blockLocked)});
         continue;
       }
       const top=candidates[0];
       const near=candidates.filter(s=>s.sc>0&&top.sc-s.sc<=c.score.options);
       // A manual selection stays selected when it remains eligible and compatible,
       // even if a preference change moves it outside the recommended score range.
       const picked=candidates.find(s=>s.id===choices[key])||top;
       chosen.push(picked);
       const alternatives=near.filter(s=>s.id!==picked.id);
       items.push({session:picked,key,alternatives,preferredId:top.id,locked:attachLocked(blockLocked)});
     }
   }
   items.sort((a,b)=>(a.session?.start??a.start)-(b.session?.start??b.start));
   days.push({day,items,playground,upgradeBenefits,otherLocked:markedLocked.filter(s=>!placedLocked.has(s.id))});
 }
 return days;
}
