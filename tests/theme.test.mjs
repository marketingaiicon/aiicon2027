import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const script=fs.readFileSync(new URL('../theme.js',import.meta.url),'utf8');
function harness({query='',systemDark=false,embedded=false,parentTheme='light'}={}){
 const listeners=new Map(),mediaListeners=new Map(),buttonListeners=new Map();
 const rootAttrs=new Map(),rootClasses=new Set(),buttonAttrs=new Map();
 const siteOrigin='https://example.test',location=new URL(siteOrigin+'/build-your-schedule/'+query);
 const root={setAttribute:(k,v)=>rootAttrs.set(k,v),getAttribute:k=>rootAttrs.get(k),classList:{add:c=>rootClasses.add(c)}};
 const button={setAttribute:(k,v)=>buttonAttrs.set(k,v),addEventListener:(t,fn)=>buttonListeners.set(t,fn)};
 const links=['/trainers/','/#assessment','https://aiicon2027.sched.com/list/descriptions','#register'].map(href=>{
  const a={href,getAttribute:k=>k==='href'?a.href:undefined,setAttribute:(k,v)=>{if(k==='href')a.href=v}};return a
 });
 const document={documentElement:root,readyState:'complete',getElementById:id=>id==='themeToggle'?button:null,querySelectorAll:()=>links};
 const window={location,matchMedia:()=>({matches:systemDark,addEventListener:(t,fn)=>mediaListeners.set(t,fn)}),addEventListener:(t,fn)=>listeners.set(t,fn)};
 window.parent=embedded?{location,document:{documentElement:{getAttribute:()=>parentTheme}}}:window;
 vm.runInNewContext(script,{window,document,location,URL,URLSearchParams});
 return {window,rootAttrs,rootClasses,buttonAttrs,links,click:()=>buttonListeners.get('click')?.(),system:matches=>mediaListeners.get('change')?.({matches}),msg:(data,origin=siteOrigin,source=window.parent)=>listeners.get('message')?.({origin,source,data})};
}
const standalone=harness({systemDark:false});
assert.equal(standalone.rootAttrs.get('data-theme'),'light');
standalone.system(true);assert.equal(standalone.rootAttrs.get('data-theme'),'dark');
standalone.click();assert.equal(standalone.rootAttrs.get('data-theme'),'light');
standalone.system(true);assert.equal(standalone.rootAttrs.get('data-theme'),'light');
assert.equal(standalone.links[0].href,'/trainers/?theme=light');
assert.equal(standalone.links[2].href,'https://aiicon2027.sched.com/list/descriptions');
assert.equal(standalone.links[3].href,'#register');
assert.equal(standalone.buttonAttrs.get('aria-pressed'),'false');
const inherited=harness({query:'?theme=dark',systemDark:false});
assert.equal(inherited.rootAttrs.get('data-theme'),'dark');
assert.equal(inherited.window.AIICONTheme.link('/#assessment'),'/?theme=dark#assessment');
const frame=harness({query:'?embed=1',embedded:true,parentTheme:'dark'});
assert(frame.rootClasses.has('embed-mode'));
assert.equal(frame.rootAttrs.get('data-theme'),'dark');
frame.msg({type:'aiicon-assessment-theme',theme:'light'},'https://other.test');
frame.msg({type:'aiicon-assessment-theme',theme:'light'},'https://example.test',{});
frame.msg({type:'aiicon-assessment-theme',theme:'bogus'});
assert.equal(frame.rootAttrs.get('data-theme'),'dark');
frame.msg({type:'aiicon-assessment-theme',theme:'light'});
assert.equal(frame.rootAttrs.get('data-theme'),'light');
frame.msg({type:'aiicon-assessment-theme',theme:'dark'});
assert.equal(frame.rootAttrs.get('data-theme'),'dark');
assert.equal(frame.links[0].href,'/trainers/?theme=dark');
console.log('PASS: shared theme follows system, honors explicit toggles, carries theme through internal links, validates iframe messages, and keeps external URLs unchanged.');

// Premier registration card deep-links to the loaded trainer section, retaining theme.
assert.equal(inherited.window.AIICONTheme.link('/trainers/#premier-trainers'),'/trainers/?theme=dark#premier-trainers');
const home=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const config=JSON.parse(fs.readFileSync(new URL('../aiicon-schedule/config.json',import.meta.url)));
for(const [level,description] of Object.entries(config.levelDescriptions))assert(home.includes('<p>'+description+'</p>'),'Track '+level+' differs from homepage');
assert.match(home,/Get Premier ICON Pass<\/a>\s*<a class="tier-premier-trainers-link" href="\/trainers\/#premier-trainers">Meet the Premier Trainers/);
const app=fs.readFileSync(new URL('../aiicon-schedule/app.mjs',import.meta.url),'utf8');
assert(app.includes('id="premier-trainers" tabindex="-1"')&&app.includes("premierHeading.scrollIntoView"));
for(const file of ['../trainers/index.html','../build-your-schedule/index.html']){
 const html=fs.readFileSync(new URL(file,import.meta.url),'utf8');
 assert(html.includes('explore their expertise and workshops'));
 assert(!html.includes("the classes they're teaching"));
 assert.match(html,/<div id="trainer-content"><\/div>\s*<\/section>\s*<p class="source-stamp" id="source-stamp" hidden><\/p>\s*<\/main>/);
}
const {isWorkshop,eventNoun}=await import('../aiicon-schedule/trainer-profile.mjs');
assert(isWorkshop({subtype:'Workshop'}));assert(isWorkshop({subtype:'Masterclass'}));
for(const subtype of ['Event','Panel','Reception','Lunch','Digital Readiness'])assert.equal(eventNoun({subtype}),'event');
const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/verified-schedule.json',import.meta.url)));
const justin=fixture.trainers.find(t=>t.name==='Justin Burns');
const appearances=fixture.sessions.filter(s=>s.speakers.includes(justin.id));
assert(appearances.some(isWorkshop));assert(appearances.some(s=>!isWorkshop(s)&&/Keynote/.test(s.title)));
console.log('PASS: Premier trainer deep link and theme, aligned learning tracks, workshop terminology without mislabeling keynote/other events.');

// All public agenda entry points share the descriptions view, not the event root.
const agenda='https://aiicon2027.sched.com/list/descriptions';
assert.equal(config.schedUrl,agenda);
assert.match(home,/href="https:\/\/aiicon2027\.sched\.com\/list\/descriptions"[^>]*>Explore Sched Agenda/);
assert.match(home,/href="https:\/\/aiicon2027\.sched\.com\/list\/descriptions"[^>]*>View on Sched\.com/);
const schedule=fs.readFileSync(new URL('../schedule.html',import.meta.url),'utf8');
assert(schedule.includes('src="'+agenda+'"'));
for(const html of [home,schedule]){
 for(const label of ['Full Schedule','Full Sched Agenda']){
  const link=html.match(new RegExp('<a[^>]*>'+label+'</a>'))?.[0];
  assert(link?.includes('href="'+agenda+'"')&&link.includes('target="_blank"'),label+' must open Sched descriptions directly');
 }
 assert(!html.includes('href="./schedule.html"'));
}
const openFull=home.match(/<a[^>]*>Open Full Schedule<\/a>/)?.[0];
assert(openFull?.includes('href="'+agenda+'"')&&openFull.includes('target="_blank"'));

for(const html of [home,schedule,app,...['../trainers/index.html','../build-your-schedule/index.html'].map(path=>fs.readFileSync(new URL(path,import.meta.url),'utf8'))]){
 assert(!html.includes('https://aiicon2027.sched.com/"'),'Generic agenda must use descriptions view');
 assert(html.includes(agenda));
}
assert.match(home,/href="https:\/\/aiicon2027\.sched\.com\/registration"[^>]*>Get General Admission/);
assert.match(home,/href="https:\/\/aiicon2027\.sched\.com\/registration"[^>]*>Get ICON Pass/);
assert.match(home,/href="https:\/\/aiicon2027\.sched\.com\/registration"[^>]*>Get Premier ICON Pass/);
console.log('PASS: descriptions-view agenda links throughout the site, registration paths unchanged.');

// Result footer retains existing horizontal spacing, centers the wrapped legend and note.
const css=fs.readFileSync(new URL('../aiicon-schedule/style.css',import.meta.url),'utf8');
assert.match(css,/\.results-footer\{padding-block:20px\}/);
assert.match(css,/\.legend\{[^}]*justify-content:center;text-align:center/);
assert.match(css,/\.footnote\{[^}]*text-align:center/);

// Use a centered drawn checkmark instead of a font-dependent glyph.
assert.match(css,/\.mult\.sel \.selection:after\{content:"";width:9px;height:5px;box-sizing:border-box;border-left:2px solid currentColor;border-bottom:2px solid currentColor;transform:translateY\(-1\.5px\) rotate\(-45deg\)\}/);
