import fs from 'node:fs';
import assert from 'node:assert/strict';
import {deriveOptions,makePlan,assessScore,assessLevel,overlap} from '../aiicon-schedule/engine.mjs';
const c=JSON.parse(fs.readFileSync(new URL('../aiicon-schedule/config.json',import.meta.url)));
const data=JSON.parse(fs.readFileSync(new URL('./fixtures/schedule.json',import.meta.url)));
const opts=deriveOptions(data.sessions,c);const profile=(ticket,level,goals)=>({ticket,level,goals,tools:[]});
const list=plan=>plan.flatMap(d=>d.items.map(i=>i.session).filter(Boolean));
const check=plan=>{for(const d of plan){const sessions=d.items.map(i=>i.session).filter(Boolean);for(let i=0;i<sessions.length;i++)for(let j=i+1;j<sessions.length;j++)assert(!overlap(sessions[i],sessions[j]),sessions[i].title+' overlaps '+sessions[j].title)}};
const ga=makePlan(data,profile('GA',1,['AI Video & Storytelling','Marketing & Brand Content','Sales & Client Growth']),c,opts);
assert(list(ga).some(x=>x.title.includes('Create Your AI Clone')));assert(list(ga).some(x=>x.subtype==='Digital Readiness'));assert(!list(ga).some(x=>x.access==='ICON'||x.room==='Lone Star'));check(ga);
const iconProfile=profile('ICON',2,['Sales & Client Growth','Workflow Automation','AI Assistants & Agents']);
const icon=makePlan(data,iconProfile,c,opts);assert(list(icon).some(x=>x.id==='masterclass'));assert(list(icon).some(x=>x.id==='reception'));assert.equal(list(icon).filter(x=>x.subtype==='Lunch').length,2);check(icon);
const noLunch=makePlan(data,iconProfile,c,opts,{lunchOn:false});assert(!list(noLunch).some(x=>x.subtype==='Lunch'));check(noLunch);
const swap=makePlan(data,iconProfile,c,opts,{choices:{day1:'readiness'}});assert(list(swap).some(x=>x.id==='readiness-1'));assert(!list(swap).some(x=>x.id==='masterclass'));check(swap);
for(const ticket of ['GA','ICON','PREMIER'])for(const level of [1,2,3])for(const lunchOn of [true,false])for(const g of opts.interests){
const a=profile(ticket,level,[g.id,...opts.interests.filter(i=>i.id!==g.id).slice(0,2).map(i=>i.id)]);const p=makePlan(data,a,c,opts,{lunchOn});check(p);
for(const day of p)for(const i of day.items)for(const alt of i.alternatives||[])check(makePlan(data,a,c,opts,{lunchOn,choices:{[i.key]:alt.id}}));
}
assert.equal(assessLevel(0,c),1);assert.equal(assessLevel(5.9,c),1);assert.equal(assessLevel(6,c),2);assert.equal(assessLevel(10.9,c),2);assert.equal(assessLevel(11,c),3);
assert.equal(assessScore({freq:3,how:3,fix:3,setup:3,done:c.assessment[2].o.map(x=>x[0])},c),15);
const panel={...data.sessions[0],id:'new-panel',title:'New Panel',subtype:'Panel',interests:['New Topic']};
const changed={...data,sessions:[...data.sessions,panel]};assert(deriveOptions(changed.sessions,c).interests.some(x=>x.label==='New Topic'));
console.log('PASS: ticket access, skill thresholds, top-three matching, Day 1 swap, luncheon, non-overlap across 144 scenarios and alternatives, dynamic interest values.');
const {sessionToolIds,sessionInterestIds,upgradeRecommendation}=await import('../aiicon-schedule/engine.mjs');
const employ=data.sessions.find(s=>s.title==='Employ Your AI');
assert(sessionToolIds(employ,c).includes('appbuild'));
assert(sessionInterestIds(employ,c).includes('AI App Building'));
assert(opts.interests.some(i=>i.id==='AI App Building'));
assert(opts.tools.every(t=>!t.label.includes('RAINMAKER')));
assert(sessionToolIds(data.sessions.find(s=>s.title.startsWith('Create Your AI Clone')),c).includes('video'));
assert.equal(upgradeRecommendation(data,{...profile('GA',1,['AI App Building','AI Assistants & Agents','AI Strategy & Planning']),privateBuild:true},c,opts).ticket,'PREMIER');
assert.equal(upgradeRecommendation(data,profile('GA',3,['Sales & Client Growth','Workflow Automation','AI Assistants & Agents']),c,opts)?.ticket,'ICON');
assert.equal(upgradeRecommendation(data,profile('GA',1,['AI Video & Storytelling','Marketing & Brand Content','AI App Building']),c,opts),null);
console.log('PASS: curated tools, AI app-building tags and grounded ticket recommendations.');
// Locked options are display-only metadata, never scheduled items or selectable alternatives.
const lockedIds=p=>p.flatMap(d=>[...d.otherLocked,...d.items.flatMap(i=>i.locked||[])]).map(s=>s.id);
const expectedLocked=['masterclass','preview-22','preview-9'].sort();
const highFit=profile('GA',3,['Sales & Client Growth','Workflow Automation','AI Assistants & Agents']);
const lowFit=profile('GA',1,['AI Video & Storytelling','Marketing & Brand Content','AI App Building']);
for(const a of [highFit,lowFit]){
 const p=makePlan(data,a,c,opts);
 assert.deepEqual(lockedIds(p).sort(),a.level===3?expectedLocked:[]);
 assert(!list(p).some(s=>s.access==='ICON'));
 for(const d of p)for(const i of d.items){assert(!(i.alternatives||[]).some(s=>s.access==='ICON'));assert(i.day1Swap?.access!=='ICON')}
 const matches=p.flatMap(d=>[...d.otherLocked,...d.items.flatMap(i=>i.locked||[])]).filter(s=>s.profileMatch);
 if(a.level===3)assert(matches.some(s=>s.id==='preview-9')&&matches.some(s=>s.id==='preview-22'));else assert.equal(matches.length,0);
}
for(const ticket of ['ICON','PREMIER'])assert.equal(lockedIds(makePlan(data,{...highFit,ticket},c,opts)).length,0);
const extraLocked=[{...data.sessions.find(s=>s.id==='preview-9'),id:'hidden',secret:true},{...data.sessions.find(s=>s.id==='preview-9'),id:'unpublished',published:false}];
assert.deepEqual(lockedIds(makePlan({...data,sessions:[...data.sessions,...extraLocked]},highFit,c,opts)).sort(),expectedLocked);
const withChoices=makePlan(data,highFit,c,opts);
for(const d of withChoices)for(const i of d.items)if(i.alternatives?.length){
 assert.equal(i.preferredId,i.session.id);
 const alt=i.alternatives[0];
 const amended=makePlan(data,highFit,c,opts,{choices:{[i.key]:alt.id}});
 const replaced=amended.find(k=>k.day===d.day).items.find(k=>k.key===i.key);
 assert.equal(replaced.session.id,alt.id);assert.equal(replaced.preferredId,i.preferredId);
 check(amended);
}
assert.deepEqual(lockedIds(makePlan(data,{...highFit,goals:[],tools:['chatgpt']},c,opts)),[],'tool match alone must not show locked events without an upgrade');
assert.deepEqual(lockedIds(makePlan(data,{...lowFit,goals:[],privateBuild:true},c,opts)),['masterclass'],'private workshop upgrade may show the unlevelled opening alternative, not unrelated leveled workshops or receptions');
assert.deepEqual(lockedIds(makePlan(data,highFit,c,opts,{recommendation:null})),[],'explicitly suppressed upgrade must also suppress locked cards');
assert(lockedIds(makePlan(data,highFit,c,opts)).includes(upgradeRecommendation(data,highFit,c,opts).session),'the actual upgrade recommendation must appear');
console.log('PASS: locked sessions appear only for a recommended upgrade and matching workshops, remain display-only, and preferred swaps persist.');

// Regression: the real opening-day masterclass is now named "The Future Is Now"
// and Sched returns Workshop, rather than Masterclass.
const renamed={...data,sessions:data.sessions.map(s=>s.id==='masterclass'?{...s,id:'renamed-masterclass',title:'The Future Is Now',subtype:'Workshop',level:0,access:'ICON'}:s)};
const updatedOpts=deriveOptions(renamed.sessions,c);
for(const ticket of ['GA','ICON','PREMIER'])for(const level of [1,2,3]){
 const p=profile(ticket,level,['AI App Building','Workflow Automation','Sales & Client Growth']);
 const plan=makePlan(renamed,p,c,updatedOpts);check(plan);
 if(ticket==='GA'){
  assert(!list(plan).some(s=>s.id==='renamed-masterclass'));
  const recommendation=upgradeRecommendation(renamed,p,c,updatedOpts);
  assert.equal(lockedIds(plan).includes('renamed-masterclass'),!!recommendation,'opening alternative only when an upgrade is recommended');
 }else{
  assert(list(plan).some(s=>s.id==='renamed-masterclass'));
  assert(!list(plan).some(s=>s.subtype==='Digital Readiness'&&s.day===1));
  const readiness=makePlan(renamed,p,c,updatedOpts,{choices:{day1:'readiness'}});check(readiness);
  assert(list(readiness).some(s=>s.subtype==='Digital Readiness'&&s.day===1));
  assert(!list(readiness).some(s=>s.id==='renamed-masterclass'));
 }
}
console.log('PASS: renamed Sched masterclass and Digital Readiness are mutually exclusive for all ticket tiers and levels.');

// Interests are optional; any selection count from zero through three must
// still yield an eligible, non-overlapping plan in the regression fixture.
const sources=[data,JSON.parse(fs.readFileSync(new URL('./fixtures/verified-schedule.json',import.meta.url)))];
for(const source of sources){
 const options=deriveOptions(source.sessions,c);
 for(const ticket of ['GA','ICON','PREMIER'])for(const level of [1,2,3])for(const count of [0,1,2,3]){
  const a=profile(ticket,level,options.interests.slice(0,count).map(g=>g.id));
  for(const tools of [[],['chatgpt']]){
   const plan=makePlan(source,{...a,tools},c,options);
   check(plan);assert.equal(plan.length,3);
   assert(list(plan).length>0);
   if(ticket==='GA')assert(list(plan).every(s=>s.access!=='ICON'));
   if(!count)assert.equal(upgradeRecommendation(source,{...a,tools},c,options),null);
  }
 }
 assert.equal(upgradeRecommendation(source,{...profile('GA',1,[]),privateBuild:true},c,options).ticket,'PREMIER');
}
console.log('PASS: zero through three optional goals for all ticket tiers and levels, with or without tools; private-workshop recommendation remains independent.');

// Current verified schedule: the opening workshop has neither level nor interest tags.
const liveFixture=sources.at(-1), liveOptions=deriveOptions(liveFixture.sessions,c);
const opening=liveFixture.sessions.find(s=>s.day===1&&s.access==='ICON'&&s.subtype==='Workshop');
assert(opening&&opening.level===0&&!opening.interests.length);
for(const level of [1,2,3]){
 const a=profile('GA',level,[]);
 const noUpgrade=makePlan(liveFixture,a,c,liveOptions);assert(!lockedIds(noUpgrade).length);
 for(const recommendation of [{ticket:'ICON'},{ticket:'PREMIER'}]){
  const plan=makePlan(liveFixture,a,c,liveOptions,{recommendation});
  const day=plan.find(d=>d.day===1);
  const item=day.items.find(i=>i.session?.subtype==='Digital Readiness');
  assert(item?.locked?.some(s=>s.id===opening.id&&!s.profileMatch));
  assert.equal(day.otherLocked.length,0);
  assert(!list(plan).some(s=>s.access==='ICON'));
  assert(!item.day1Swap);
  assert.equal(lockedIds(plan).filter(id=>id===opening.id).length,1);
  check(plan);
  for(const flags of [{secret:true},{published:false},{access:'Volunteer'}]){
   const changed={...liveFixture,sessions:liveFixture.sessions.map(s=>s.id===opening.id?{...s,...flags}:s)};
   assert(!lockedIds(makePlan(changed,a,c,liveOptions,{recommendation})).includes(opening.id));
  }
 }
 for(const ticket of ['ICON','PREMIER']){
  const plan=makePlan(liveFixture,{...a,ticket},c,liveOptions);
  assert(list(plan).some(s=>s.id===opening.id));assert(!lockedIds(plan).length);
 }
}
console.log('PASS: Day 1 unlevelled masterclass shown beside Digital Readiness only for recommended upgrades, never selectable on GA, not a false profile match; hidden/restricted sessions excluded.');

const benefitIds=p=>p.flatMap(d=>d.upgradeBenefits.map(s=>s.id));
const liveBenefits=liveFixture.sessions.filter(s=>s.access==='ICON'&&['Reception','Lunch'].includes(s.subtype));
assert.equal(liveBenefits.length,3);
for(const level of [1,2,3]){
 const a=profile('GA',level,[]);
 assert(!benefitIds(makePlan(liveFixture,a,c,liveOptions)).length);
 for(const ticket of ['ICON','PREMIER']){
  const plan=makePlan(liveFixture,a,c,liveOptions,{recommendation:{ticket}});
  assert.deepEqual(benefitIds(plan),liveBenefits.map(s=>s.id));
  for(const day of plan){
   assert.equal(day.upgradeBenefits.length,1);
   assert.equal(day.upgradeBenefits[0].day,day.day);
   assert(!day.items.some(i=>i.session?.id===day.upgradeBenefits[0].id));
  }
  assert(!list(plan).some(s=>s.access==='ICON'));
  assert(!lockedIds(plan).some(id=>benefitIds(plan).includes(id)));
 }
 for(const ticket of ['ICON','PREMIER']){
  const standard=makePlan(liveFixture,{...a,ticket},c,liveOptions);
  assert(!benefitIds(standard).length);
  assert.equal(list(standard).filter(s=>liveBenefits.some(b=>b.id===s.id)).length,3);
  const noLunch=makePlan(liveFixture,{...a,ticket},c,liveOptions,{lunchOn:false});
  assert.equal(list(noLunch).filter(s=>liveBenefits.some(b=>b.id===s.id)).length,1);
 }
 for(const flags of [{secret:true},{published:false},{access:'Volunteer'}]){
  const changed={...liveFixture,sessions:liveFixture.sessions.map(s=>liveBenefits.some(b=>b.id===s.id)?{...s,...flags}:s)};
  assert(!benefitIds(makePlan(changed,a,c,liveOptions,{recommendation:{ticket:'ICON'}})).length);
 }
}
console.log('PASS: reception and both luncheons are separate, public-only upgrade benefits; no-upgrade GA and ICON/Premier previews contain no locked benefits, luncheon opt-out remains intact.');



// The copied plan is the actual selected itinerary, with portable plain-text links.
const {formatPlanText}=await import('../aiicon-schedule/plan-export.mjs');
const exportedSource=sources.at(-1),exportedOptions=deriveOptions(exportedSource.sessions,c);
const exportProfile=profile('GA',1,[]);
const exportPlan=makePlan(exportedSource,exportProfile,c,exportedOptions);
const swappable=exportPlan.flatMap(d=>d.items).find(i=>i.alternatives?.length);
const swapped=swappable?makePlan(exportedSource,exportProfile,c,exportedOptions,{choices:{[swappable.key]:swappable.alternatives[0].id}}):exportPlan;
const namesFor=s=>(s.speakers||[]).map(id=>exportedSource.trainers.find(t=>t.id===id)?.name).filter(Boolean);
const lockedPlan=makePlan(exportedSource,exportProfile,c,exportedOptions,{recommendation:{ticket:'ICON'}});
assert(lockedIds(lockedPlan).includes(opening.id));
assert(!formatPlanText(lockedPlan,c,exportProfile,namesFor).includes(opening.title));
for(const b of liveBenefits)assert(!formatPlanText(lockedPlan,c,exportProfile,namesFor).includes(b.title)&&!formatPlanText(lockedPlan,c,exportProfile,namesFor).includes(b.url));
const copiedText=formatPlanText(swapped,c,exportProfile,namesFor);
assert.match(copiedText,/AI ICON 2027 — General Admission \/ Beginner/);
assert.equal((copiedText.match(/Digital Playground hours:/g)||[]).length,2);
assert.match(copiedText,/Day 2[^\n]*\nDigital Playground hours:[^\n]*\n\n/);
for(const session of list(swapped)){
 assert(copiedText.includes(session.title));
 if(session.url)assert(copiedText.includes('\n  Session link: '+session.url));
}
if(swappable)assert(copiedText.includes(swappable.alternatives[0].title)&&!copiedText.includes(swappable.session.title));
for(const locked of exportedSource.sessions.filter(s=>s.access==='ICON'))if(locked.url)assert(!copiedText.includes(locked.url));
assert.match(copiedText,/Session link: https:\/\/[^\n]+\n\n/);
assert(copiedText.endsWith('Official schedule: '+c.schedUrl));
const premierExport=profile('PREMIER',3,[]);
assert.match(formatPlanText(makePlan(exportedSource,premierExport,c,exportedOptions,{lunchOn:false}),c,premierExport,namesFor),/two private, 90-minute workshops/);
console.log('PASS: readable copied schedule with labeled indented links, blank lines, selected/swapped sessions only, Playground first, and Premier note.');

const {formatPrintPlan}=await import('../aiicon-schedule/plan-export.mjs');
assert(!formatPrintPlan(lockedPlan,c,exportProfile,namesFor).includes(opening.title));
for(const b of liveBenefits)assert(!formatPrintPlan(lockedPlan,c,exportProfile,namesFor).includes(b.title)&&!formatPrintPlan(lockedPlan,c,exportProfile,namesFor).includes(b.url));
const printHtml=formatPrintPlan(swapped,c,exportProfile,namesFor);
assert.match(printHtml,/AI ICON 2027 · My Schedule/);
assert.match(printHtml,/All times Central/);
assert.equal((printHtml.match(/class="print-day"/g)||[]).length,3);
assert.equal((printHtml.match(/class="print-playground"/g)||[]).length,2);
for(const s of list(swapped))if(s.url)assert(printHtml.includes('href="'+s.url+'"'));
for(const s of exportedSource.sessions.filter(s=>s.access==='ICON'))if(s.url)assert(!printHtml.includes(s.url));
assert(!/You have options|Select this session|Copy my plan|Start over|Recommended/.test(printHtml));
const injected={day:1,playground:[],items:[{session:{title:'<img src=x>',room:'R & R',start:600,end:660,url:'javascript:alert(1)',speakers:[]}}]};
const safePrint=formatPrintPlan([injected],c,exportProfile,()=>['<unsafe>']);
assert(!safePrint.includes('<img')&&!safePrint.includes('javascript:')&&!safePrint.includes('<unsafe>'));
assert(safePrint.includes('&lt;img src=x&gt;')&&safePrint.includes('&lt;unsafe&gt;'));
console.log('PASS: print-only itinerary contains eligible selected sessions, direct HTTPS links, Playground hours, and safely escaped source text.');
