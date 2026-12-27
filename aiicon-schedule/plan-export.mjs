import {timeRange} from './engine.mjs';

const premierNote='Includes two private, 90-minute workshops with Premier trainers of your choice. Book two trainers or the same trainer twice.';
const playgroundHours=s=>timeRange(s)+(s.room?' · '+s.room:'');

// Keep the export readable in plain-text email, notes and messaging apps.
export function formatPlanText(plan,cfg,state,speakerNames){
 const ticket=cfg.tickets.find(t=>t.id===state.ticket)?.label||state.ticket;
 const days=plan.map(day=>{
  const entries=[];
  if(day.playground.length)entries.push('Digital Playground hours: '+day.playground.map(playgroundHours).join('; '));
  for(const item of day.items){
   if(item.open){entries.push(item.block+': Open time — Digital Playground (Ballroom B)');continue}
   const s=item.session,names=speakerNames(s);
   entries.push(timeRange(s)+(s.room?' · '+s.room:'')+' — '+s.title+(names.length?' ('+names.join(' + ')+')':'')+(s.url?'\n  Session link: '+s.url:''));
  }
  return cfg.days[day.day]+(entries.length?'\n'+entries.join('\n\n'):'');
 });
 return ['AI ICON 2027 — '+ticket+' / '+cfg.levels[state.level],...days,state.ticket==='PREMIER'?premierNote:'','Official schedule: '+cfg.schedUrl].filter(Boolean).join('\n\n');
}
