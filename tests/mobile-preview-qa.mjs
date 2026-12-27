import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='https://6b3154ba2138163205ab276e--aiicon2027.netlify.app';
const candidateCSS="\n/* Keep the logo and all header actions inside compact phone viewports. */\n@media (max-width: 375px) {\n  .wrap.header-inner {\n    width: calc(100% - 20px);\n    gap: 8px;\n  }\n  .header-inner .logo-badge-img {\n    height: 28px;\n    padding-inline: 4px;\n  }\n}\n";
const browser=await chromium.launch({headless:true});
const results=[];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function audit(viewport,ticket,level){
 const context=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
 const page=await context.newPage();
 const result={width:viewport.width,ticket,level,issues:[],steps:[],scrollDeltas:[]};
 const inspect=async label=>{
  const outer=await page.evaluate(requested=>({width:innerWidth,rootWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,visualWidth:visualViewport?.width,overflow:[...document.querySelectorAll('body *')].map(e=>({e,r:e.getBoundingClientRect()})).filter(({e,r})=>r.width>0&&r.height>0&&(r.right>requested+3||r.left<-3)&&getComputedStyle(e).visibility!=='hidden').sort((a,b)=>b.r.right-a.r.right).slice(0,15).map(({e,r})=>({tag:e.tagName,id:e.id,cls:String(e.className).slice(0,100),left:Math.round(r.left),right:Math.round(r.right),width:Math.round(r.width),text:e.textContent.trim().slice(0,100)}))}),viewport.width);
  if(outer.width>viewport.width+2)result.issues.push(label+': expanded layout viewport '+JSON.stringify(outer));
  const inner=await page.frameLocator('#schedule-builder-frame').locator('html').evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth,columns:getComputedStyle(el.querySelector('#result .days')||el).gridTemplateColumns}));
  if(outer.scrollWidth>outer.width+2)result.issues.push(label+': outer horizontal overflow '+JSON.stringify(outer));
  if(inner.scrollWidth>inner.width+2)result.issues.push(label+': assessment horizontal overflow '+JSON.stringify(inner));
  return {outer,inner};
 };
 try{
  await page.goto(base+'/#assessment',{waitUntil:'domcontentloaded',timeout:45000});
  await page.addStyleTag({content:candidateCSS});
  const f=page.frameLocator('#schedule-builder-frame');
  await f.locator('#wizard button[data-type=ticket]').first().waitFor({state:'visible',timeout:30000});
  assert.match(await f.locator('#source-notice').innerText(),/Sched schedule data/);
  await inspect('ticket');
  const header=await page.locator('#navToggle').evaluate(e=>({right:e.getBoundingClientRect().right,width:document.documentElement.clientWidth,visible:getComputedStyle(e).display!=='none'}));
  assert(header.visible&&header.right<=header.width+1,'Mobile menu control exceeds viewport');
  await page.locator('#navToggle').tap({timeout:10000});
  assert.equal(await page.locator('#navToggle').getAttribute('aria-expanded'),'true');
  await page.locator('#navToggle').tap({timeout:10000});
  assert.equal(await page.locator('#navToggle').getAttribute('aria-expanded'),'false');
  result.header=header;
  const tap=async loc=>{
   result.steps.push((await loc.innerText()).slice(0,80));
   await loc.scrollIntoViewIfNeeded();
   const y=await page.evaluate(()=>scrollY);
   await loc.tap({timeout:10000});
   await pause(70);
   const after=await page.evaluate(()=>scrollY);
   result.scrollDeltas.push(after-y);
  };
  const v=level===1?'0':level===2?'2':'3';
  await tap(f.locator('button[data-type=ticket][data-value='+ticket+']'));
  for(let i=0;i<8;i++){
   let opt=f.locator('#wizard button[data-type^="answer-"]');
   if(!(await opt.count()))break;
   let type=await opt.first().getAttribute('data-type');
   if(type==='answer-done'){
    for(const id of level===1?[]:level===2?['custom','zap']:['custom','zap','mcp','agent','appbuild'])await tap(f.locator('button[data-type=answer-done][data-value='+id+']'));
    await tap(f.locator('#wizard button[data-action=next]'));
   }else await tap(f.locator('button[data-type="'+type+'"][data-value="'+v+'"]'));
  }
  const recommended=await f.locator('#level-select').inputValue();
  assert.equal(recommended,String(level));
  await inspect('level');
  await tap(f.locator('#wizard button[data-action=next]'));
  for(const goal of ['AI App Building','Workflow Automation','AI Strategy & Planning'])await tap(f.locator('button[data-type=goal][data-value="'+goal+'"]'));
  await inspect('goals');
  await tap(f.locator('#wizard button[data-action=next]'));
  await tap(f.locator('button[data-type=tool][data-value=appbuild]'));
  await tap(f.locator('#wizard button[data-action=next]'));
  await f.locator('#result').waitFor({state:'visible'});
  const dims=await inspect('results');
  result.layout=dims;
  assert.equal(await f.locator('#result .day').count(),3);
  assert.equal(await f.locator('#result .summary-tag').innerText(),({GA:'General Admission',ICON:'ICON',PREMIER:'Premier ICON'}[ticket])+' · '+(['','Beginner','Intermediate','Advanced'][level]));
  if(ticket==='GA')assert.equal(await f.locator('#result .slot.icon').count(),0);
  const swap=f.locator('#result button[data-action=swap],#result button[data-action=day1]').first();
  if(await swap.count()){
   const target=await swap.getAttribute('data-session-target');
   await tap(swap);
   assert.equal(await f.locator('#result .slot[data-session="'+target+'"]').count(),1);
  }
  const restart=f.locator('#result button[data-action=restart]');
  await tap(restart);
  await f.locator('#wizard button[data-type=ticket]').first().waitFor({state:'visible'});
  await page.goto(base+'/trainers/',{waitUntil:'domcontentloaded'});
  await page.locator('.trainer-card').first().waitFor({state:'visible',timeout:25000});
  const dir=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,columns:getComputedStyle(document.querySelector('.trainer-grid')).gridTemplateColumns}));
  if(dir.scrollWidth>dir.width+2)result.issues.push('Directory horizontal overflow '+JSON.stringify(dir));
  await page.locator('.trainer-card').filter({hasText:'Gibran Jones'}).getByRole('button',{name:'View profile'}).tap({timeout:10000});
  const dialog=page.locator('#trainer-dialog');
  await dialog.waitFor({state:'visible'});
  const d=await dialog.evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth,viewport:innerWidth,columns:getComputedStyle(el.querySelector('.trainer-profile-main')).gridTemplateColumns,portrait:!!el.querySelector('.avatar img'),bio:!!el.querySelector('.trainer-bio')?.textContent,iconCount:el.querySelectorAll('.trainer-profile-icon').length,sessionCount:el.querySelectorAll('.trainer-session').length}));
  result.directory={...dir,detail:d};
  if(d.scrollWidth>d.width+2||d.width>d.viewport)result.issues.push('Profile horizontal overflow '+JSON.stringify(d));
  assert(d.bio&&d.portrait&&d.iconCount===1&&d.sessionCount>0);
  await dialog.getByRole('button',{name:'Close trainer profile'}).tap({timeout:10000});
  await dialog.waitFor({state:'hidden'});
 }catch(error){result.issues.push(String(error));}
 finally{console.log(JSON.stringify(result));results.push(result);await context.close();}
}
try{
 await Promise.all([audit({width:320,height:667},'GA',1),audit({width:360,height:780},'ICON',2),audit({width:390,height:844},'ICON',2),audit({width:430,height:932},'PREMIER',3)]);
 console.log('MOBILE QA:',results.map(x=>({width:x.width,ticket:x.ticket,level:x.level,issues:x.issues})));
 if(results.some(x=>x.issues.length))process.exitCode=1;
}finally{await browser.close();}
