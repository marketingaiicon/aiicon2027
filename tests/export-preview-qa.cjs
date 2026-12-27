const {chromium}=require('playwright');
const fs=require('fs'),assert=require('node:assert/strict'),path=require('path');
const root=process.cwd();
const snapshot=JSON.parse(fs.readFileSync(path.join(root,'aiicon-schedule/review-snapshot.json')));
const origin='http://127.0.0.1:8765';const out=path.join(root,'qa-output');fs.mkdirSync(out,{recursive:true});
const byId=new Map(snapshot.sessions.map(x=>[x.id,x]));
async function build(f,ticket,score=0,goalCount=0){
 await f.locator('[data-type="ticket"][data-value="'+ticket+'"]').click();
 for(const id of ['freq','how'])await f.locator('[data-type="answer-'+id+'"][data-value="'+score+'"]').click();
 await f.locator('[data-action="next"]').click();
 for(const id of ['fix','setup'])await f.locator('[data-type="answer-'+id+'"][data-value="'+score+'"]').click();
 await f.locator('[data-action="next"]').click();
 assert(await f.locator('[data-action="next"]').isEnabled(),'no-goal next blocked');
 for(let i=0;i<goalCount;i++)await f.locator('[data-type="goal"]').nth(i).click();
 assert(await f.locator('[data-action="next"]').isEnabled(),'partial-goal next blocked');
 await f.locator('[data-action="next"]').click();
 await f.locator('[data-action="next"]').click();
 await f.locator('#result-heading').waitFor();
}
async function main(){
 const profile=fs.mkdtempSync('/tmp/aiicon-print-profile-');
 fs.mkdirSync(path.join(profile,'Default'),{recursive:true});
 fs.writeFileSync(path.join(profile,'Default','Preferences'),JSON.stringify({
  printing:{print_preview_sticky_settings:{appState:JSON.stringify({version:2,recentDestinations:[{id:'Save as PDF',origin:'local',account:''}],selectedDestinationId:'Save as PDF',isHeaderFooterEnabled:false,isCssBackgroundEnabled:true})}},
  download:{default_directory:out,prompt_for_download:false},savefile:{default_directory:out}
 }));
 const context=await chromium.launchPersistentContext(profile,{headless:false,channel:'chromium',args:['--kiosk-printing','--no-sandbox'],viewport:{width:1440,height:1000},permissions:['clipboard-read','clipboard-write']});
 try{
 await context.route('**/*',async route=>{const u=route.request().url();if(u.startsWith(origin+'/.netlify/functions/aiicon-schedule'))return route.fulfill({json:snapshot});if(u.startsWith(origin))return route.continue();return route.abort()});
 await context.addInitScript(()=>{window.__qaPrints=0;window.addEventListener('beforeprint',()=>window.__qaPrints++);});
 const page=await context.newPage();
 for(const [ticket,score,goals,theme] of [['PREMIER',3,2,'dark']]){
  await page.goto('about:blank');await page.goto(origin+'/?theme='+theme+'#assessment',{waitUntil:'domcontentloaded'});
  const f=page.frameLocator('#schedule-builder-frame');
  await build(f,ticket,score,goals);
  const swap=f.locator('button[data-action="swap"]').first();
  if(await swap.count()){const id=await swap.getAttribute('data-target');await swap.click();assert(await f.locator('[data-session="'+id+'"]').count());}
  if(ticket==='ICON')await f.locator('#lunch-toggle').uncheck();
  const selected=await f.locator('#result .slot[data-session]').evaluateAll(nodes=>nodes.map(n=>n.dataset.session));
  const excluded=await f.locator('[data-session-target],.locked-option').evaluateAll(nodes=>nodes.map(n=>n.dataset.sessionTarget||n.querySelector('.n')?.textContent));
  await page.locator('#sidebar a[data-section="assessment"]').click();await page.waitForTimeout(650);await f.locator('[data-action="copy"]').click();await f.locator('#toast').filter({hasText:'Your plan is copied.'}).waitFor();
  const txt=await page.evaluate(()=>navigator.clipboard.readText());fs.writeFileSync(path.join(out,ticket+'.txt'),txt);
  assert.match(txt,/AI ICON 2027/);assert.equal((txt.match(/Digital Playground hours:/g)||[]).length,2);
  assert.match(txt,/Ballroom B/);assert.match(txt,/\n  Session link: https:\/\/[^\n]+\n\n/);assert.match(txt,/Day 1/);assert.match(txt,/Day 2/);assert.match(txt,/Day 3/);
  for(const id of selected){const s=byId.get(id);assert(s,'unknown session');assert(txt.includes(s.title),'missing '+s.title);assert(txt.includes('  Session link: '+s.url),'missing link '+s.title)}
  for(const id of excluded){const s=byId.get(id);if(s&&!selected.includes(id))assert(!txt.includes(s.url),'unselected included '+s.title);else if(!s&&id&&!snapshot.sessions.some(x=>selected.includes(x.id)&&x.title===id))assert(!txt.includes(id),'locked included '+id)}
  if(ticket==='PREMIER')assert.match(txt,/two private, 90-minute workshops/);
  if(ticket==='ICON')assert(!/ICON Luncheon/.test(txt));
  // Actual browser clipboard paste, not a value read only.
  const pastePage=await context.newPage();await pastePage.goto(origin+'/build-your-schedule/');await pastePage.evaluate(()=>{const el=document.createElement('textarea');el.id='qa-paste';document.body.prepend(el);el.focus()});await pastePage.keyboard.press('Control+V');assert.equal(await pastePage.locator('#qa-paste').inputValue(),txt);await pastePage.close();
  assert.equal(await f.locator('.toolbar a').getAttribute('href'),'https://aiicon2027.sched.com/');
  console.log('PASS copy/paste (embedded)',ticket,selected.length,'sessions,',selected.length,'URLs, 3 days, Playground, correct exclusions,',goals,'goals');
  // Actual kiosk-mode Save as PDF from the embedded print button.
  const filesBefore=new Set(fs.readdirSync(out));
  await f.locator('[data-action="print"]').click();
  let pdf;
  for(let i=0;i<100;i++){pdf=fs.readdirSync(out).find(x=>x.endsWith('.pdf')&&!filesBefore.has(x));if(pdf&&fs.statSync(path.join(out,pdf)).size>1000)break;await new Promise(r=>setTimeout(r,200))}
  if(!pdf)throw new Error('No PDF saved by the embedded print button');
  const target=path.join(out,ticket+'.pdf');fs.renameSync(path.join(out,pdf),target);
  const {execFileSync}=require('node:child_process');
  const content=execFileSync('pdftotext',['-layout',target,'-'],{encoding:'utf8'});fs.writeFileSync(path.join(out,ticket+'-print.txt'),content);
  const normalized=execFileSync('pdftotext',[target,'-'],{encoding:'utf8'}).replace(/\s+/g,' ');
  const info=execFileSync('pdfinfo',[target],{encoding:'utf8'});const pages=Number(info.match(/Pages:\s+(\d+)/)[1]);console.log('PRINT',ticket,'pages:',pages);assert(pages>=1&&pages<=2,'unexpected page count');
  const pdfUrls=execFileSync('pdfinfo',['-url',target],{encoding:'utf8'});
  for(const id of selected)assert(pdfUrls.includes(byId.get(id).url),'PDF missing clickable URL '+byId.get(id).title);
  console.log('PRINT TEXT',content.slice(0,1800));
  for(const id of selected){const title=byId.get(id).title;assert(normalized.includes(title),'printed plan missing '+title)}
  for(const id of excluded){const session=byId.get(id);const title=session?.title||id;if(title&&!snapshot.sessions.some(x=>selected.includes(x.id)&&x.title===title))assert(!normalized.includes(title),'unselected/locked printed '+title)}
  assert.match(normalized,/Digital Playground hours/);assert.match(normalized,/Day 1/);assert.match(normalized,/Day 2/);assert.match(normalized,/Day 3/);
  assert(!/Get Tickets|Copy my plan|Start over|You have options|Consider Premier ICON/.test(normalized),'interactive/homepage content printed');
  if(ticket==='PREMIER')assert.match(normalized,/two private, 90-minute workshops/);
  if(ticket==='ICON')assert(!/ICON Luncheon/.test(normalized));
  console.log('PASS actual embedded PDF',ticket);
  const prefix=path.join(out,ticket+'-print');execFileSync('pdftoppm',['-jpeg','-scale-to','1050','-jpegopt','quality=78',target,prefix]);
  for(const image of fs.readdirSync(out).filter(x=>x.startsWith(ticket+'-print-')&&x.endsWith('.jpg'))){
   const b64=fs.readFileSync(path.join(out,image)).toString('base64');
   b64.match(/.{1,3000}/g).forEach((chunk,i)=>console.log('QA_PDF_IMAGE:'+image+':'+i+':'+chunk));
  } 

 }
 await page.goto('about:blank');await page.setViewportSize({width:390,height:844});await page.goto(origin+'/?theme=dark#assessment');
 let mobile=page.frameLocator('#schedule-builder-frame');await build(mobile,'GA',0,0);
 assert.equal(await mobile.locator('html').getAttribute('data-theme'),'dark');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile homepage overflow');
 assert(await mobile.locator('html').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'mobile result overflow');
 await page.locator('.inline-assessment-intro a').click();
 await page.locator('.trainer-card button').first().click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 assert(await page.locator('#trainer-dialog').isVisible());assert(await page.locator('#trainer-dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'mobile trainer profile overflow');
 await page.locator('#trainer-dialog .schedule-return-pill').click();await page.frameLocator('#schedule-builder-frame').locator('[data-type="ticket"]').first().waitFor();
 assert(page.url().includes('theme=dark#assessment'));
 console.log('PASS mobile dark 390px: embedded schedule, trainer profile and homepage return with no horizontal overflow');
 }finally{await context.close().catch(()=>{})}
}
main().catch(e=>{console.error(e);process.exit(1)})
