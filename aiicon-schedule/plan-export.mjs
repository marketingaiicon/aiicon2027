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

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function httpsUrl(value){try{const url=new URL(value);return url.protocol==='https:'?url.href:''}catch{return ''}}

// The browser prints this compact, chronological itinerary instead of the
// interactive result cards, so paper and PDF both contain only chosen sessions.
export function formatPrintPlan(plan,cfg,state,speakerNames){
 const ticket=cfg.tickets.find(t=>t.id===state.ticket)?.label||state.ticket;
 const days=plan.map(day=>{
  const playground=day.playground.length?'<p class="print-playground"><strong>Digital Playground hours:</strong> '+esc(day.playground.map(playgroundHours).join('; '))+'</p>':'';
  const rows=day.items.map(item=>{
   if(item.open)return '<div class="print-row print-open"><div class="print-time">'+esc(item.block)+'</div><div>Open time · Digital Playground (Ballroom B)</div></div>';
   const s=item.session,names=speakerNames(s),url=httpsUrl(s.url);
   return '<div class="print-row"><div class="print-time">'+esc(timeRange(s))+(s.room?'<span>'+esc(s.room)+'</span>':'')+'</div><div><strong class="print-session-title">'+(url?'<a href="'+esc(url)+'">'+esc(s.title)+'</a>':esc(s.title))+'</strong>'+(names.length?'<span class="print-speakers">'+esc(names.join(' + '))+'</span>':'')+'</div></div>';
  }).join('');
  return '<section class="print-day"><h3>'+esc(cfg.days[day.day])+'</h3>'+playground+rows+'</section>';
 }).join('');
 const scheduleUrl=httpsUrl(cfg.schedUrl);
 return '<article class="print-plan" aria-label="Printable personalized schedule"><header class="print-heading"><h2>AI ICON 2027 · My Schedule</h2><p class="print-ticket">'+esc(ticket)+' · '+esc(cfg.levels[state.level])+'</p><p>February 8–10, 2027 · Killeen Civic &amp; Conference Center · All times Central</p></header>'+(state.ticket==='PREMIER'?'<p class="print-premier">'+esc(premierNote)+'</p>':'')+days+'<footer class="print-footer">Official schedule: '+(scheduleUrl?'<a href="'+esc(scheduleUrl)+'">'+esc(scheduleUrl)+'</a>':esc(cfg.schedUrl))+'<span>Schedule subject to change.</span></footer></article>';
}
