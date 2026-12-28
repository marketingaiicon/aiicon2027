import {isIcon,eligible,isReadiness,isLunch,fmt,timeRange,assessScore,assessLevel,deriveOptions,makePlan,upgradeRecommendation} from './engine.mjs';
import {profileIcon,shortDescription,isWorkshop,eventNoun} from './trainer-profile.mjs';
import {formatWorkshopDescription,cleanDescriptionText,descriptionListsTools} from './session-description.mjs';
import {cardMatches} from './session-card.mjs';
import {formatPlanText,formatPrintPlan} from './plan-export.mjs';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=esc;
const safeUrl=value=>{try{const url=new URL(value);return url.protocol==='https:'?url.href:''}catch{return ''}};
const plain=v=>esc(v);
const paragraphs=v=>String(v||'').split(/\n\s*\n/).map(p=>'<p>'+plain(p.trim())+'</p>').join('');
const levelClass={1:'beg',2:'int',3:'adv'};
let cfg,data,opts,trainerMap,steps,step=0,questionIndex=0,answers={},state={ticket:null,level:null,goals:[],tools:[],privateBuild:false},selectedTicket=null,lunchOn=true,choices={},completed=false,plan=[],lastDialogTrigger=null,toastTimer,editSnapshot=null;
const rootPath='/build-your-schedule',trainerPath='/trainers';
const premierAnchor='#premier-trainers';
const themeHref=path=>window.AIICONTheme?.link(path)||path;
const embedded=document.documentElement.classList.contains('embed-mode')&&window.parent!==window;
const postToHost=(type,payload={})=>window.parent.postMessage({type,...payload},window.location.origin);
function reportFrameHeight(){
 if(!embedded)return;
 const main=document.querySelector('main.shell');
 if(main)postToHost('aiicon-assessment-height',{height:main.offsetTop+main.offsetHeight+4});
}
function scrollToAssessment(el){
 if(!embedded){el.scrollIntoView({block:'start'});return;}
 reportFrameHeight();
 postToHost('aiicon-assessment-scroll',{offset:el.getBoundingClientRect().top+window.scrollY});
}
if(embedded){
 const main=document.querySelector('main.shell');
 new ResizeObserver(reportFrameHeight).observe(main);
 window.addEventListener('load',reportFrameHeight);
 window.addEventListener('resize',reportFrameHeight);
 window.addEventListener('message',e=>{if(e.origin===window.location.origin&&e.source===window.parent&&e.data?.type==='aiicon-assessment-measure')reportFrameHeight()});
 reportFrameHeight();
}

const labels=['Your Access','Your Experience','Your Goals'];
const ticketName=()=>cfg.tickets.find(t=>t.id===state.ticket)?.label||'';
function notify(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3300)}
async function json(url){const resp=await fetch(url,{cache:'no-cache'});if(!resp.ok)throw new Error('Data not available');return resp.json()}
async function load(){
 try{
  cfg=await json('/aiicon-schedule/config.json');
  const d=await json(cfg.liveEndpoint);
  if(d.source!=='sched'||!Array.isArray(d.sessions)||!Array.isArray(d.trainers)||!d.sessions.length||!Number.isFinite(Date.parse(d.updatedAt)))throw new Error('Invalid schedule');
  data=d;
  trainerMap=new Map(data.trainers.map(t=>[t.id,t]));opts=deriveOptions(data.sessions,cfg);
  const notice=$('source-notice');
  notice.hidden=!data.stale;
  notice.textContent=data.stale?'Schedule refresh delayed; showing the last verified schedule.':'';
  const stamp=new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Chicago'}).format(new Date(data.updatedAt));
  $('source-stamp').textContent='Sched schedule data · Updated '+stamp+' CT';
  $('source-stamp').hidden=false;
  steps=[
   {q:'Which ticket are you considering?',h:'Choose the pass you have or plan to buy. We’ll suggest a different one if it better fits your goals.'},
   {q:'',h:''},
   {q:'Your recommended learning track',h:''},
   {q:'What would you like to learn?',h:'Optional. Choose up to three interests in order of importance.'},
   {q:'Which tools interest you?',h:'Tell us what you use or want to explore. This is optional.'}
  ];
  resetAnswers();renderWizard();route(false);
 }catch{
  data=null;
  $('source-notice').hidden=false;
  $('source-notice').textContent='Live schedule data is temporarily unavailable.';
  $('source-stamp').hidden=true;
  const fallback='<p>We couldn’t load the latest schedule. You can try again or view the official event directly on Sched.</p><div class="nav-actions"><button class="btn" type="button" data-retry-schedule>Try again</button><a class="btn primary" href="https://aiicon2027.sched.com/list/descriptions" target="_blank" rel="noopener noreferrer">Open official Sched schedule</a></div>';
  $('wizard').innerHTML=fallback;
  $('trainer-content').innerHTML='<div class="panel">'+fallback+'</div>';
  $('trainer-search').disabled=true;
  $('result').hidden=true;
  $('wizard').hidden=false;
  document.querySelectorAll('[data-retry-schedule]').forEach(btn=>btn.addEventListener('click',()=>location.reload()));
  route(false);reportFrameHeight();
 }
}
function resetAnswers(){answers=Object.fromEntries(cfg.assessment.map(q=>[q.id,q.multi?[]:null]))}
function route(scroll=true){
 const trainers=location.pathname.replace(/\/$/,'')===trainerPath||location.hash==='#trainers';
 $('builder').hidden=trainers;$('trainers').hidden=!trainers;
 $('builder-nav').classList.toggle('active',!trainers);$('trainers-nav').classList.toggle('active',trainers);
 $('builder-nav').setAttribute('aria-current',trainers?'false':'page');$('trainers-nav').setAttribute('aria-current',trainers?'page':'false');
 if(trainers&&data)renderTrainers();
 document.title=(trainers?'Meet the Trainers':'Build Your Schedule')+' | AI ICON 2027';
 const premierHeading=trainers&&location.hash===premierAnchor?$('premier-trainers'):null;
 if(premierHeading){premierHeading.focus({preventScroll:true});premierHeading.scrollIntoView({block:'start',behavior:'instant'});}
 else if(scroll)window.scrollTo({top:0,behavior:'instant'});
}
for(const [id,path] of [['builder-nav',rootPath],['trainers-nav',trainerPath]])$(id).addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();if(location.pathname!==path)history.pushState({},'',themeHref(path));route()});
window.addEventListener('popstate',()=>route());
function focusToken(){return document.activeElement?.dataset?.focus||''}
function restoreFocus(token){if(!token)return;[...document.querySelectorAll('[data-focus]')].find(el=>el.dataset.focus===token)?.focus({preventScroll:true})}
const selMark='<span class="selection" aria-hidden="true"></span>';
function option({title,description='',value,type,selected=false,rank=0,price='',extra='',multi=false,disabled=false}){
 const token=type+':'+value;
 return '<button type="button" class="opt '+(selected?'sel ':'')+(multi?'mult':'')+'" aria-pressed="'+selected+'" data-type="'+attr(type)+'" data-value="'+attr(value)+'" data-focus="'+attr(token)+'" '+(disabled?'disabled':'')+'><span class="opt-top"><span class="opt-title">'+plain(title)+'</span>'+(rank?'<span class="rank">#'+rank+'</span>':selMark)+'</span>'+(price?'<span class="price">'+plain(price)+'</span>':'')+(description?'<small>'+plain(description)+'</small>':'')+extra+'</button>';
}
function renderWizard(keepFocus=false){
 const focus=keepFocus?focusToken():'';const stage=step===0?0:step<=2?1:2;const q=cfg.assessment[questionIndex];const cur=step===1?{q:q.q,h:q.multi?'Select any that apply, or skip.':''}:editSnapshot&&step===2?{q:'Your learning track',h:''}:steps[step];
 let h=(editSnapshot?'<button class="edit-back text-action" data-action="edit-menu">← All preferences</button>':'<div class="stage-progress" aria-label="'+labels[stage]+'"><ol>'+labels.map((label,i)=>'<li class="'+(i===stage?'on':i<stage?'done':'')+'" '+(i===stage?'aria-current="step"':'')+'>'+plain(label)+'</li>').join('')+'</ol><div class="steps" aria-hidden="true">'+labels.map((_,i)=>'<span class="'+(i===stage?'on':i<stage?'done':'')+'"></span>').join('')+'</div></div>')+'<h2 class="q" id="step-heading" tabindex="-1">'+plain(cur.q)+'</h2>'+(cur.h?'<p class="hint">'+plain(cur.h)+'</p>':'');
 let ok=true,next='Continue';
 if(step===0){h+='<div class="opts single-opts ticket-opts">'+cfg.tickets.map(t=>option({title:t.label,description:t.description,value:t.id,type:'ticket',price:t.price,selected:state.ticket===t.id})).join('')+'</div>';ok=state.ticket!==null}
 if(step===1){
  h+='<div class="opts single-opts experience-opts">'+q.o.map(o=>option({title:o[1],value:o[0],type:'answer-'+q.id,selected:q.multi?answers[q.id].includes(o[0]):answers[q.id]===o[0],multi:q.multi})).join('')+'</div>';
  ok=q.multi||answers[q.id]!==null;
  if(q.multi&&!answers[q.id].length)next='Skip';
 }
 if(step===2){
  const recommended=assessLevel(assessScore(answers,cfg),cfg);if(state.level===null)state.level=recommended;
  const names={1:'START',2:'APPLY',3:'BUILD'};
  h+='<div class="track-card"><span class="track-name">'+names[state.level]+' <span>('+cfg.levels[state.level]+')</span></span><p>'+plain(cfg.levelDescriptions[state.level])+'</p></div><label class="track-change" for="level-select">Want a different level? <select id="level-select" data-focus="level-select">'+[1,2,3].map(l=>'<option value="'+l+'" '+(l===state.level?'selected':'')+'>'+names[l]+' ('+cfg.levels[l]+')'+(l===recommended?' — recommended':'')+'</option>').join('')+'</select></label>';
 }
 if(step===3){h+='<div class="opts goal-opts">'+opts.interests.map(g=>option({title:g.label,value:g.id,type:'goal',selected:state.goals.includes(g.id),rank:state.goals.indexOf(g.id)+1,multi:true})).join('')+'</div><p class="hint ranking" aria-live="polite">'+state.goals.length+' selected (3 max)</p><label class="private-build"><input type="checkbox" id="private-build" '+(state.privateBuild?'checked':'')+'><span>I’d like one-on-one help building something specific to my business or work.</span></label>'}
 if(step===4){h+='<div class="opts tool-opts">'+opts.tools.map(t=>option({title:t.label,value:t.id,type:'tool',selected:state.tools.includes(t.id),multi:true})).join('')+'</div>';next=state.tools.length?'Build my schedule':'Skip &amp; build my schedule'}
 if(editSnapshot&&step===2)h+='<button class="text-action experience-review" data-action="edit-experience">Review my experience answers</button>';
 if(editSnapshot){h+='<div class="nav-actions"><div>'+(step===1?'<button class="btn" data-action="edit-prev">Back</button>':'<button class="text-action" data-action="edit-cancel">Cancel</button>')+'</div><div class="right">'+(step===1?'<button class="btn primary" data-action="next" '+(!ok?'disabled':'')+'>'+next+'</button>':'<button class="btn primary" data-action="edit-save">Update my schedule</button>')+'</div></div>';}
 else h+='<div class="nav-actions">'+(step===0?'<span></span>':'<button class="btn" data-action="back">Back</button>')+'<div class="right"><button class="btn primary" data-action="next" '+(!ok?'disabled':'')+'>'+next+'</button></div></div>';
 $('wizard').innerHTML=h;restoreFocus(focus);
}
function resolvedLevel(){return state.level??assessLevel(assessScore(answers,cfg),cfg)}
function showEditMenu(scroll=false){
 const list=(selected,options)=>selected.map(id=>options.find(o=>o.id===id)?.label||id).join(', ')||'None selected';
 const original=cfg.tickets.find(t=>t.id===selectedTicket)?.label;
 const preferences=[
  [0,'Ticket',ticketName()+(state.ticket!==selectedTicket?' (preview; selected '+original+')':'')],
  [2,'Experience & learning track',cfg.levels[resolvedLevel()]],
  [3,'Goals',list(state.goals,opts.interests)+(state.privateBuild?' · One-on-one help':'')],
  [4,'Tools',list(state.tools,opts.tools)]
 ];
 $('wizard').innerHTML='<h2 class="q" id="step-heading" tabindex="-1">Edit my answers</h2><p class="hint">Change only what you need. Your other answers and compatible workshop choices will stay.</p><div class="edit-options">'+preferences.map(([index,label,value])=>'<button type="button" class="edit-option" data-action="edit-section" data-target="'+index+'"><span><strong>'+plain(label)+'</strong><small>'+plain(value)+'</small></span><span aria-hidden="true">›</span></button>').join('')+'</div><div class="nav-actions"><button class="text-action" data-action="edit-cancel">Cancel</button><div class="right"><button class="btn primary" data-action="edit-save">Update my schedule</button></div></div>';
 $('step-heading').focus({preventScroll:true});if(scroll)scrollToAssessment($('wizard'));
}
function beginEdit(){
 editSnapshot={state:structuredClone(state),answers:structuredClone(answers),selectedTicket,choices:{...choices},step,questionIndex};
 $('result').hidden=true;$('wizard').hidden=false;showEditMenu(true);
}
function finishEdit(cancel=false){
 if(!editSnapshot)return;
 if(cancel){({state,answers,selectedTicket,choices,step,questionIndex}=editSnapshot)}
 else state.level=resolvedLevel();
 const previous=Object.keys(choices).length;
 editSnapshot=null;
 $('wizard').hidden=true;$('result').hidden=false;renderPlan();
 if(!cancel){
  // Keep only manual choices that are still scheduled; removed choices must not silently return.
  const retained={};
  for(const day of plan)for(const item of day.items){
   if(item.key&&choices[item.key]===item.session?.id)retained[item.key]=choices[item.key];
   if(day.day===1&&item.preferredId&&item.session&&choices.day1===(isReadiness(item.session)?'readiness':'masterclass'))retained.day1=choices.day1;
  }
  choices=retained;
 }
 $('result-heading').focus({preventScroll:true});scrollToAssessment($('result'));
 if(cancel)restoreFocus('edit-plan');
 else notify(previous>Object.keys(choices).length?'Schedule updated. Some previous choices no longer fit your plan.':'Schedule updated.');
}
function toggle(list,value,max=Infinity){const i=list.indexOf(value);if(i>=0)list.splice(i,1);else if(list.length<max)list.push(value);else return false;return true}
function showStep(){
 // Keep the viewport steady as an answer advances to the next question.
 renderWizard();
 $('step-heading').focus({preventScroll:true});
}
function advanceExperience(){if(questionIndex<cfg.assessment.length-1)questionIndex++;else step=2;showStep()}
$('wizard').addEventListener('change',e=>{
 if(e.target.id==='private-build')state.privateBuild=e.target.checked;
 if(e.target.id==='level-select'){state.level=Number(e.target.value);renderWizard(true)}
});
$('wizard').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.type){const t=b.dataset.type,v=b.dataset.value;
  if(t==='ticket'){state.ticket=v;selectedTicket=v;if(editSnapshot){renderWizard(true);return}step=1;questionIndex=0;showStep();return}
  if(t==='goal'&&!toggle(state.goals,v,3)){notify('Remove one interest before choosing another.');return}
  if(t==='tool')toggle(state.tools,v);
  if(t.startsWith('answer-')){const id=t.slice(7),q=cfg.assessment.find(x=>x.id===id);if(q.multi){state.level=null;toggle(answers[id],v)}else {if(answers[id]!==Number(v))state.level=null;answers[id]=Number(v);advanceExperience();return}}
  renderWizard(true);return;
 }
 if(editSnapshot){
  const action=b.dataset.action;
  if(action==='edit-menu'){showEditMenu();return}
  if(action==='edit-section'){step=Number(b.dataset.target);showStep();return}
  if(action==='edit-experience'){step=1;questionIndex=0;showStep();return}
  if(action==='edit-prev'){if(questionIndex>0)questionIndex--;else step=2;showStep();return}
  if(action==='edit-cancel'||action==='edit-save'){finishEdit(action==='edit-cancel');return}
 }
 if(b.dataset.action==='back'){if(step===1&&questionIndex>0)questionIndex--;else{step=Math.max(0,step-1);if(step===1)questionIndex=cfg.assessment.length-1;}showStep();}
 if(b.dataset.action==='next'){
  if(step===1){advanceExperience();return}
  if(step<steps.length-1){step++;if(step===1)questionIndex=0;showStep();}
  else{completed=true;choices={};$('wizard').hidden=true;$('result').hidden=false;renderPlan();$('result-heading').focus({preventScroll:true});scrollToAssessment($('result'));}
 }
});
function speakerNames(s){return (s.speakers||[]).map(id=>trainerMap.get(id)?.name).filter(Boolean)}
function tags(s){let h='';if(s.level)h+='<span class="tag '+levelClass[s.level]+'">'+plain(cfg.levels[s.level])+'</span>';if(s.access==='ICON')h+='<span class="tag icon">ICON &amp; Premier ICON</span>';else if(!s.level)h+='<span class="tag">Open to all</span>';if(s.company)h+='<span class="tag">'+plain(s.company)+'</span>';return h}
// Consistent, glanceable card hierarchy across selected, alternative and locked sessions.
function sessionWhen(s,{date=false}={}){
 return '<span class="session-when"><span class="t session-time">'+(date?plain(cfg.days[s.day])+' · ':'')+plain(timeRange(s))+'</span>'+(s.room?'<span class="session-room">'+plain(s.room)+'</span>':'')+'</span>';
}
function sessionByline(names,tag){
 if(!names.length&&!tag)return '';
 return '<span class="session-byline">'+(names.length?'<span class="m">'+plain(names.join(' + '))+'</span>':'')+(tag?'<span class="tags">'+tag+'</span>':'')+'</span>';
}
function slot(s,{extra='',detailOpen=false,date=false,coTrainer=null,choice=false,preferred=false}={}){
 const read=isReadiness(s),title=s.title;const names=coTrainer!==null?speakerNames(s).filter(n=>n!==trainerMap.get(coTrainer)?.name):speakerNames(s);
 let tag=tags(s);if(coTrainer!==null&&names.length)tag+='<span class="tag">Co-taught with '+plain(names.join(', '))+'</span>';
 const desc=formatWorkshopDescription(s.description||'Description coming soon.');
 const hasTools=Array.isArray(s.tools)?s.tools.length>0:!!s.tools;
 const reasons=(s.why||[]).filter(Boolean);
 const hasDetail=s.level||s.description||hasTools||read||reasons.length;
 const {fit,uses}=cardMatches(reasons,opts.interests);
 const match=fit.length||uses?'<div class="session-fit-summary">'+(fit.length?'<ul class="fit-reasons" role="list">'+fit.map(reason=>'<li><span class="fit-check" aria-hidden="true">✓</span><span>'+plain(reason)+'</span></li>').join('')+'</ul>':'')+(uses?'<p class="matched-tools">Uses: '+plain(uses)+'</p>':'')+'</div>':'';
 const detail=hasDetail?'<details class="det" '+(detailOpen?'open':'')+'><summary>'+('About this '+eventNoun(s))+'</summary><div class="session-detail-body"><div class="description">'+desc+'</div>'+(hasTools&&!descriptionListsTools(s.description)?'<p class="session-tools"><b>Tools:</b> '+plain(Array.isArray(s.tools)?s.tools.join(', '):s.tools)+'</p>':'')+'</div></details>':'';
 return '<article class="slot '+(s.access==='ICON'?'icon':levelClass[s.level]||'')+(choice?' choice-selected':'')+'" data-session="'+attr(s.id)+'"'+(choice?' tabindex="-1" aria-label="Selected: '+attr(s.title)+'"':'')+'>'+(choice?'<div class="choice-state"><span class="radio-mark checked" aria-hidden="true"></span><strong>Selected</strong>'+(preferred?'<span class="recommended-tag">Recommended</span>':'')+'</div>':'')+sessionWhen(s,{date})+'<h4 class="n">'+plain(title)+'</h4>'+sessionByline(coTrainer===null?names:[],tag)+match+(detail?'<div class="session-actions">'+detail+'</div>':'')+extra+'</article>';
}
const accessText='ICON-only events, including workshops in the ICON Room, are available to ICON and Premier ICON ticket holders. They are shown for reference and are not included in your current plan.';
const lockIcon='<svg class="lock-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
function alternativeCard(s,item){
 const day1=!!item.day1Swap,preferred=s.id===item.preferredId;
 const kind=day1?'day1':'swap',target=day1?(isReadiness(s)?'readiness':'masterclass'):s.id;
 return '<button type="button" class="choice-option'+(s.access==='ICON'?' icon-access':'')+'" data-action="'+kind+'" data-key="'+attr(item.key||'day1')+'" data-target="'+attr(target)+'" data-session-target="'+attr(s.id)+'" data-focus="'+attr('choice-'+s.id)+'"><span class="choice-state"><span class="radio-mark" aria-hidden="true"></span><strong>Select this '+eventNoun(s)+'</strong>'+(preferred?'<span class="recommended-tag">Recommended</span>':'')+'</span>'+sessionWhen(s)+'<span class="n">'+plain(s.title)+'</span>'+sessionByline(speakerNames(s),tags(s))+'</button>';
}
function lockedCard(s){
 return '<article class="locked-option" aria-label="'+attr(s.title+' — not included with your ticket')+'"><div class="lock-access">'+lockIcon+' ICON / Premier ICON</div>'+sessionWhen(s)+'<h4 class="n">'+plain(s.title)+'</h4>'+sessionByline(speakerNames(s),s.level?'<span class="tag">'+plain(cfg.levels[s.level])+'</span>':'')+'</article>';
}
function lockedList(list,standalone=false,heading='Recommended, but not included with your ticket'){
 if(!list?.length)return '';
 return '<div class="locked-list'+(standalone?' locked-standalone':'')+'"><h4 class="locked-heading">'+plain(heading)+'</h4>'+list.map(lockedCard).join('')+'</div>';
}
function renderPlanItem(item){
 const alternatives=item.day1Swap?[item.day1Swap]:(item.alternatives||[]);
 if(item.open)return '<div class="empty"><strong>'+plain(item.block)+'</strong>Open time: visit the Digital Playground (Ballroom B) for demos and conversations.</div>'+lockedList(item.locked);
 if(!alternatives.length&&!item.locked?.length)return slot(item.session);
 const selectable=alternatives.length>0;
 const choiceNoun=[item.session,...alternatives].every(isWorkshop)?'workshop':'option';
 return '<section class="choice-group" aria-label="'+attr(selectable?'Choose a '+choiceNoun:'Ticket access')+'">'+(selectable?'<div class="choice-heading"><h4>You have options</h4><p>Choose one '+choiceNoun+' for this time block.</p></div>':'')+slot(item.session,{choice:selectable,preferred:item.preferredId===item.session.id})+(selectable?'<div class="choice-alternatives">'+alternatives.map(s=>alternativeCard(s,item)).join('')+'</div>':'')+lockedList(item.locked)+'</section>';
}
function renderPlan(keepFocus=false){
 const focus=keepFocus?focusToken():'';
 const recommendation=upgradeRecommendation(data,{...state,ticket:selectedTicket||state.ticket},cfg,opts);
 const showRecommendation=recommendation&&state.ticket!==recommendation.ticket;
 plan=makePlan(data,state,cfg,opts,{lunchOn,choices,recommendation:showRecommendation?recommendation:null});
 const hasLocked=plan.some(d=>d.upgradeBenefits.length||d.otherLocked.length||d.items.some(i=>i.locked?.length));
 let h='<div class="plan-heading"><h2 id="result-heading" tabindex="-1">Your personalized schedule</h2><span class="summary-tag">'+plain(ticketName())+' · '+cfg.levels[state.level]+'</span></div><p class="plan-intro">Your plan for '+(state.ticket==='ICON'?'an':'a')+' <strong>'+plain(ticketName())+'</strong> ticket, '+cfg.levels[state.level].toLowerCase()+' level. Where you see <strong>“You have options,”</strong> choose the option you prefer. We’ve preselected a recommendation. Later blocks may adjust to avoid conflicts.</p>';
 if(showRecommendation)h+='<section class="ticket-fit"><h3>Consider '+plain(cfg.tickets.find(t=>t.id===recommendation.ticket).label)+'</h3><p>'+plain(recommendation.reason)+'</p><div class="fit-actions"><button class="btn primary" data-action="preview-ticket" data-target="'+recommendation.ticket+'">Preview '+plain(cfg.tickets.find(t=>t.id===recommendation.ticket).label)+' schedule</button><a href="'+attr(themeHref('/#register'))+'" target="_top" class="btn">Compare passes</a></div>'+(hasLocked?'<p class="ticket-info">'+plain(accessText)+'</p>':'')+'</section>';
 if(state.ticket!==selectedTicket)h+='<div class="note">You’re previewing a different pass. Your original selection has not changed. <button class="btn small" data-action="preview-ticket" data-target="'+attr(selectedTicket)+'">Return to my selected pass</button></div>';
 if(state.ticket==='PREMIER')h+='<div class="note gold"><strong>Premier ICON:</strong> you also get two private, 90-minute workshops. Book two Premier trainers or the same trainer twice ('+plain(cfg.premierTrainers.join(', '))+'). Scheduling details will be shared.</div>';
 const lunchEvents=data.sessions.filter(s=>eligible(s,state.ticket)&&isLunch(s)&&[2,3].includes(s.day));
 h+='<div class="toolbar">'+(isIcon(state.ticket)&&lunchEvents.length?'<label class="lunch-control"><input type="checkbox" id="lunch-toggle" '+(lunchOn?'checked':'')+' data-focus="lunch-toggle"><span>Include the ICON Luncheon<small>'+plain(lunchEvents.map(s=>'Day '+s.day+': '+timeRange(s)).join(' · '))+'</small></span></label>':'<span></span>')+'<div class="actions"><button class="btn edit-plan" data-action="edit" data-focus="edit-plan">Edit my answers</button><button class="btn" data-action="print">Print / save as PDF</button><button class="btn" data-action="copy">Copy my plan</button><button class="text-action" data-action="restart">Start over</button><a class="btn" href="'+attr(cfg.schedUrl)+'" target="_blank" rel="noopener noreferrer">Open Sched</a></div></div><div class="days">';
 for(const day of plan){
  h+='<section class="day" aria-label="'+attr(cfg.days[day.day])+'"><div class="day-header"><h3>'+plain(cfg.days[day.day])+'</h3><small>'+(day.day===1?'Opening day':'Workshops')+'</small></div>';
  if(day.playground.length)h+='<aside class="empty playground-hours"><strong>Digital Playground hours</strong>'+day.playground.map(s=>plain(playgroundHours(s))).join('<br>')+'</aside>';
  h+='<div class="slots">';
  // Merge display-only benefits into the visible chronology without changing the itinerary.
  const timeline=[...day.items.map(item=>({start:item.session?.start??item.start,html:renderPlanItem(item)})),...day.upgradeBenefits.map(s=>({start:s.start,html:lockedList([s],false,'Also included with ICON & Premier ICON')}))].sort((a,b)=>a.start-b.start);
  for(const entry of timeline)h+=entry.html;
  h+=lockedList(day.otherLocked,true);
  if(!day.items.length)h+='<div class="empty">No events are currently available for this day.</div>';
  h+='</div></section>';
 }
 h+='</div><div class="results-footer"><div class="legend">'+[['var(--beg)','Beginner'],['var(--int)','Intermediate'],['var(--adv)','Advanced'],['var(--gold-accent)','ICON & Premier ICON'],['var(--event)','Open to all']].filter(([color])=>color!=='var(--gold-accent)'||isIcon(state.ticket)||hasLocked).map(([color,label])=>'<span><i style="background:'+color+'"></i>'+plain(label)+'</span>').join('')+'</div><p class="footnote">Lunch is on your own schedule and depends on the workshops and events you choose. <br>The official schedule is published on <a href="'+attr(cfg.schedUrl)+'" target="_blank" rel="noopener noreferrer">Sched</a> and may change.'+(data.source==='preview'?' Preview schedule links and Digital Playground hours are pending confirmation.':'')+'</p></div>';
 h+=formatPrintPlan(plan,cfg,state,speakerNames);
 $('result').innerHTML=h;restoreFocus(focus);
}
$('result').addEventListener('change',e=>{if(e.target.id==='lunch-toggle'){lunchOn=e.target.checked;choices={...choices,day1:choices.day1};for(const k of Object.keys(choices))if(k!=='day1')delete choices[k];renderPlan(true)}});
$('result').addEventListener('click',async e=>{
 const btn=e.target.closest('[data-action]');if(!btn)return;const a=btn.dataset.action;
 if(a==='swap'){const day=btn.dataset.key;choices[day]=btn.dataset.target;renderPlan();const item=[...$('result').querySelectorAll('[data-session]')].find(x=>x.dataset.session===btn.dataset.target);if(item){item.tabIndex=-1;item.focus({preventScroll:true})}notify('Schedule updated. Your plan has been checked for overlaps.')}
 if(a==='day1'){const target=btn.dataset.sessionTarget;choices.day1=btn.dataset.target;renderPlan();const item=[...$('result').querySelectorAll('[data-session]')].find(x=>x.dataset.session===target);if(item){item.tabIndex=-1;item.focus({preventScroll:true})}notify('Opening-day schedule updated.')}
 if(a==='preview-ticket'){state.ticket=btn.dataset.target;choices={};renderPlan();$('result-heading').focus({preventScroll:true});scrollToAssessment($('result'));}
 if(a==='edit')beginEdit();
 if(a==='print')window.print();
 if(a==='copy'){
  const txt=formatPlanText(plan,cfg,state,speakerNames);
  const copied=()=>{notify('Your plan is copied.');btn.textContent='Copied!';setTimeout(()=>{if(btn.isConnected)btn.textContent='Copy my plan'},2200)};
  try{await navigator.clipboard.writeText(txt);copied()}catch{
   const el=document.createElement('textarea');el.value=txt;el.style.position='fixed';el.style.opacity='0';document.body.append(el);el.select();let ok=false;
   try{ok=document.execCommand('copy')}catch{}finally{el.remove();btn.focus({preventScroll:true})}
   if(ok)copied();else window.prompt('Copy your schedule:',txt);
  }
 }
 if(a==='restart'){editSnapshot=null;state={ticket:null,level:null,goals:[],tools:[],privateBuild:false};selectedTicket=null;questionIndex=0;step=0;resetAnswers();lunchOn=true;choices={};completed=false;$('result').hidden=true;$('wizard').hidden=false;renderWizard();$('step-heading').focus({preventScroll:true});scrollToAssessment($('wizard'));}
});
function playgroundHours(s){return timeRange(s)+(s.room?' · '+s.room:'')}
const initials=n=>n.replace(/^Dr\.\s*/i,'').replace(/"[^"]*"/g,'').trim().split(/\s+/).map(x=>x.charAt(0)).filter(Boolean).filter((_,i,a)=>i===0||i===a.length-1).join('').toUpperCase();
function avatar(t){const u=safeUrl(t.avatar);return '<div class="avatar"><span>'+plain(initials(t.name))+'</span>'+(u?'<img src="'+attr(u)+'" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer" hidden>':'')+'</div>'}
function applyAvatars(container){for(const img of container.querySelectorAll('.avatar img')){const loaded=()=>{img.hidden=false;img.previousElementSibling.hidden=true};if(img.complete&&img.naturalWidth)loaded();else img.addEventListener('load',loaded,{once:true})}}
const premiere=t=>cfg.premierTrainers.some(n=>n.toLowerCase()===t.name.toLowerCase());
const sortKey=t=>t.name.replace(/^Dr\.\s*/i,'').trim().split(/\s+/).at(-1)||t.name;
function trainerCard(t){return '<article class="trainer-card '+(premiere(t)?'prem-card':'')+'" data-trainer="'+attr(t.id)+'">'+(premiere(t)?'<span class="prem-badge">Premier</span>':'')+avatar(t)+'<h3>'+plain(t.name)+'</h3><p class="org">'+plain(t.company||'')+'</p>'+(t.position?'<p class="position">'+plain(t.position)+'</p>':'')+'<div class="card-actions"><button class="btn small" type="button" data-open-trainer="'+attr(t.id)+'">View profile</button></div></article>'}
function renderTrainers(){
 if(!data)return;
 const valid=new Set(data.sessions.filter(s=>eligible(s,'PREMIER')).flatMap(s=>s.speakers||[]));
 const query=$('trainer-search').value.trim().toLowerCase();
 const ts=data.trainers.filter(t=>valid.has(t.id)&&(!query||[t.name,t.company,t.position].join(' ').toLowerCase().includes(query))).sort((a,b)=>sortKey(a).localeCompare(sortKey(b))||a.name.localeCompare(b.name));
 let h='';for(const [isPremier,list] of [[true,ts.filter(premiere)],[false,ts.filter(t=>!premiere(t))]])if(list.length){
  h+='<h2 class="section-title"'+(isPremier?' id="premier-trainers" tabindex="-1"':'')+'>'+(isPremier?'Premier Trainers':'Trainers')+'</h2>';
  if(isPremier)h+='<p class="premier-trainers-intro">Explore each trainer’s expertise and workshops to see what you could build together. Premier ICON includes two private, 90-minute workshops. Premier ICON meets you where you are. Work with two different trainers, or go deeper with the same one twice.</p>';
  h+='<div class="trainer-grid">'+list.map(trainerCard).join('')+'</div>';
 }
 $('trainer-content').innerHTML=h||'<div class="empty">No trainers match your search.</div>';applyAvatars($('trainer-content'));
}
$('trainer-search').addEventListener('input',()=>renderTrainers());
$('trainer-content').addEventListener('click',e=>{if(e.target.closest('a'))return;const target=e.target.closest('[data-open-trainer]')||e.target.closest('[data-trainer]');if(!target)return;lastDialogTrigger=target.matches('button')?target:target.querySelector('button');openTrainer(target.dataset.openTrainer||target.dataset.trainer)});
function trainerSession(s,id){
 const meta=[cfg.days[s.day],timeRange(s),s.room,s.level?cfg.levels[s.level]:''].filter(Boolean);
 const co=speakerNames(s).filter(n=>n!==trainerMap.get(id)?.name);
 const url=safeUrl(s.url);
 return '<article class="trainer-session'+(s.access==='ICON'?' trainer-session-icon':'')+'"><div><h4>'+plain(s.title)+'</h4>'+(s.description?'<p class="trainer-excerpt">'+plain(shortDescription(cleanDescriptionText(s.description,{omitLeadingSummary:true})))+'</p>':'')+'<div class="trainer-session-meta">'+meta.map(plain).join(' · ')+(s.access==='ICON'?' <span class="trainer-access">ICON &amp; Premier ICON</span>':'')+'</div>'+(co.length?'<p class="trainer-co">Co-taught with '+plain(co.join(', '))+'</p>':'')+'</div><a class="trainer-session-link" href="'+attr(url||cfg.schedUrl)+'" target="_blank" rel="noopener noreferrer" aria-label="'+attr((url?'View '+eventNoun(s)+': ':'Open Sched for ')+s.title)+'">'+(url?'View '+eventNoun(s):'Open Sched')+' <span aria-hidden="true">↗</span></a></article>';
}
function openTrainer(id){
 const t=trainerMap.get(id);if(!t)return;
 const ss=data.sessions.filter(s=>eligible(s,'PREMIER')&&(s.speakers||[]).includes(id)).sort((a,b)=>a.day-b.day||a.start-b.start);
 const first=t.name.replace(/^Dr\.\s*/i,'').split(' ')[0];
 let h='<button class="close" type="button" aria-label="Close trainer profile">×</button><div class="trainer-profile-main">'+avatar(t)+'<div class="trainer-profile-copy"><div class="trainer-identity"><div class="trainer-name-row"><h2 id="trainer-dialog-title">'+plain(t.name)+'</h2>'+profileIcon(t)+'</div>'+(t.position?'<p class="trainer-role">'+plain(t.position)+'</p>':'')+(t.company?'<p class="trainer-company">'+plain(t.company)+'</p>':'')+(premiere(t)?'<span class="trainer-premier">Premier trainer</span>':'')+'</div><div class="bio trainer-bio">'+paragraphs(t.bio||'Bio coming soon.')+'</div></div></div>';
 const workshops=ss.filter(isWorkshop),otherEvents=ss.filter(s=>!isWorkshop(s));
 if(workshops.length)h+='<section class="trainer-sessions" aria-labelledby="trainer-workshops-title"><div class="trainer-sessions-heading"><h3 id="trainer-workshops-title">Workshops with '+plain(first)+'</h3><span>'+workshops.length+' '+(workshops.length===1?'workshop':'workshops')+'</span></div>'+workshops.map(s=>trainerSession(s,id)).join('')+'</section>';
 if(otherEvents.length)h+='<section class="trainer-sessions" aria-labelledby="trainer-events-title"><div class="trainer-sessions-heading"><h3 id="trainer-events-title">'+(workshops.length?'Also at AI ICON':'At AI ICON')+'</h3></div>'+otherEvents.map(s=>trainerSession(s,id)).join('')+'</section>';
 h+='<div class="trainer-schedule-panel"><p>Find the workshops that fit your goals, experience, and ticket.</p><a class="schedule-return-pill" href="'+attr(themeHref('/#assessment'))+'" target="_top">Build My Schedule</a></div>';
 $('trainer-dialog-content').innerHTML=h;applyAvatars($('trainer-dialog-content'));$('trainer-dialog').showModal();$('trainer-dialog').scrollTop=0;$('trainer-dialog-content').querySelector('.close').focus({preventScroll:true});
}
$('trainer-dialog').addEventListener('click',e=>{if(e.target===$('trainer-dialog')||e.target.closest('.close'))$('trainer-dialog').close()});
$('trainer-dialog').addEventListener('close',()=>lastDialogTrigger?.focus());
load();
