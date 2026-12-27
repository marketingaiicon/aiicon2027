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
 const links=['/trainers/','/#assessment','https://aiicon2027.sched.com/','#register'].map(href=>{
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
assert.equal(standalone.links[2].href,'https://aiicon2027.sched.com/');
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
