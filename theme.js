// Shared theme for the main site and schedule views. No cookies or storage.
(function(){
 'use strict';
 const root=document.documentElement;
 const params=new URLSearchParams(location.search);
 const embedded=params.get('embed')==='1'&&window.parent!==window;
 const valid=theme=>theme==='light'||theme==='dark';
 let mq=null;
 try{mq=window.matchMedia('(prefers-color-scheme: dark)')}catch{}
 const explicit=params.get('theme');
 let chosen=valid(explicit);
 let initial=chosen?explicit:mq?.matches?'dark':'light';
 if(embedded){
  root.classList.add('embed-mode');
  // Set the initial same-origin theme before styles load; messages keep it in sync.
  try{
   if(window.parent.location.origin===location.origin){
    const inherited=window.parent.document.documentElement.getAttribute('data-theme');
    if(valid(inherited))initial=inherited;
   }
  }catch{}
 }
 const allowed=new Set(['/','/index.html','/schedule.html','/trainers','/build-your-schedule']);
 function link(path){
  try{
   if(typeof path!=='string'||path.startsWith('#'))return path;
   const url=new URL(path,location.href);
   if(url.origin!==location.origin||!allowed.has(url.pathname.replace(/\/$/,'')||'/'))return path;
   url.searchParams.set('theme',root.getAttribute('data-theme')==='dark'?'dark':'light');
   return url.pathname+url.search+url.hash;
  }catch{return path}
 }
 function updateUI(){
  const dark=root.getAttribute('data-theme')==='dark';
  const toggle=document.getElementById('themeToggle');
  if(toggle){
   toggle.setAttribute('aria-pressed',String(dark));
   toggle.setAttribute('aria-label',dark?'Switch to light mode':'Switch to dark mode');
   toggle.title=dark?'Switch to light mode':'Switch to dark mode';
  }
  for(const anchor of document.querySelectorAll('a[href]')){
   const old=anchor.getAttribute('href'),next=link(old);
   if(next!==old)anchor.setAttribute('href',next);
  }
 }
 function setTheme(theme){
  if(!valid(theme))return;
  root.setAttribute('data-theme',theme);
  updateUI();
 }
 root.setAttribute('data-theme',initial);
 window.AIICONTheme=Object.freeze({link});
 if(embedded){
  window.addEventListener('message',e=>{
   if(e.origin===location.origin&&e.source===window.parent&&e.data?.type==='aiicon-assessment-theme'&&valid(e.data.theme)){
    chosen=true;setTheme(e.data.theme);
   }
  });
 }
 function systemChanged(e){if(!chosen&&!embedded)setTheme(e.matches?'dark':'light')}
 if(mq?.addEventListener)mq.addEventListener('change',systemChanged);
 else if(mq?.addListener)mq.addListener(systemChanged);
 function ready(){
  updateUI();
  if(!embedded)document.getElementById('themeToggle')?.addEventListener('click',()=>{
   chosen=true;setTheme(root.getAttribute('data-theme')==='dark'?'light':'dark');
  });
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});
 else ready();
})();
