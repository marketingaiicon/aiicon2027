import {stripHtml} from './sched-normalize.mjs';

const origin='https://aiicon2027.sched.com';
const usernamePattern=/^[A-Za-z0-9_.-]{1,80}$/;
const clean=html=>String(html??'').replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
const nameKey=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const attrs=value=>Object.fromEntries([...value.matchAll(/(?:^|\s)([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m=>[m[1].toLowerCase(),m[2]??m[3]]));
const hasClass=(a,name)=>String(a.class||'').split(/\s+/).includes(name);
const utfLink=value=>String(value??'').replace(/&amp;/gi,'&').trim();

export function linkedinProfileUrl(value){
 try{
  const u=new URL(utfLink(value));
  if(u.protocol!=='https:'||u.username||u.password||u.port||!/(^|\.)linkedin\.com$/i.test(u.hostname))return '';
  // Only public professional profile or organization paths, not posts, share links or login pages.
  if(!/^\/(?:in|company|pub|school)\/[\p{L}\p{N}_.%/-]+\/?$/u.test(u.pathname))return '';
  u.search='';u.hash='';
  return u.href;
 }catch{return ''}
}

export function publicDirectoryUsernames(markup){
 const ids=new Set();
 for(const m of clean(markup).matchAll(/<a\b([^>]*)>/gi)){
  try{
   const u=new URL(utfLink(attrs(m[1]).href),origin+'/');
   const id=u.pathname.match(/^\/speaker\/([A-Za-z0-9_.-]{1,80})\/?$/)?.[1];
   if(u.origin===origin&&!u.username&&!u.password&&id&&id!=='.'&&id!=='..')ids.add(id);
  }catch{}
 }
 return ids;
}

// Locate a single explicitly marked Sched HTML div (including nested divs).
// A changed or ambiguous layout must fail closed rather than finding an arbitrary link in a bio.
function divBody(html,predicate){
 const tags=[...html.matchAll(/<\/?div\b([^>]*)>/gi)];
 const starts=tags.map((m,i)=>({m,i})).filter(({m})=>!m[0].startsWith('</')&&predicate(attrs(m[1])));
 if(starts.length!==1)return '';
 const {m,i}=starts[0];
 let depth=1;
 for(const t of tags.slice(i+1)){
  if(t[0].startsWith('</'))depth--;else depth++;
  if(depth===0)return html.slice(m.index+m[0].length,t.index);
 }
 return '';
}
export function extractPublicLinkedIn(markup,expectedName){
 const html=clean(markup);
 const names=[...html.matchAll(/<h2\b([^>]*)>([\s\S]*?)<\/h2\s*>/gi)].filter(m=>hasClass(attrs(m[1]),'user-profile__name'));
 if(names.length!==1||!nameKey(expectedName)||nameKey(stripHtml(names[0][2]))!==nameKey(expectedName))return '';
 const social=divBody(html,a=>a.id==='user-profile__social'&&hasClass(a,'user-profile__social'));
 if(!social)return '';
 const linkedin=divBody(social,a=>hasClass(a,'social-profile')&&hasClass(a,'linkedin'));
 if(!linkedin)return '';
 const links=[...linkedin.matchAll(/<a\b([^>]*)>/gi)].map(m=>linkedinProfileUrl(attrs(m[1]).href));
 return links.length===1?links[0]:'';
}

// The API does not document a separate LinkedIn field. Enrich only verified public
// session trainers whose username is in the public speaker directory. No credential,
// cookie, API key, raw HTML or other social/contact information is retained.
export async function enrichPublicLinkedIn(result,{fetcher=fetch,budgetMs=9500}={}){
 const attached=new Set(result.sessions.filter(s=>s.published===true&&s.secret===false&&['General Admission','ICON'].includes(s.access)).flatMap(s=>s.speakers||[]));
 const candidates=result.trainers.filter(t=>attached.has(t.id)&&usernamePattern.test(t.id)&&t.id!=='.'&&t.id!=='..'&&!linkedinProfileUrl(t.url));
 const coverage={candidates:candidates.length,directoryMatched:0,profilesChecked:0,linkedinFound:0,profilesUnavailable:0,directoryAvailable:false,skippedTooMany:false};
 if(!candidates.length)return coverage;
 // Limit traffic to the conference's own public roster; avoid unbounded requests.
 if(candidates.length>24){coverage.skippedTooMany=true;return coverage}
 const deadline=Date.now()+budgetMs;
 async function page(path){
  const remaining=deadline-Date.now();if(remaining<=0)return null;
  try{
   const r=await fetcher(origin+path,{method:'GET',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(Math.max(1,Math.min(remaining,3500))),headers:{'Accept':'text/html','User-Agent':'AIICON2027-Schedule/1.0'}});
   if(!r.ok||!String(r.headers.get('content-type')||'').includes('text/html')||Number(r.headers.get('content-length')||0)>1_500_000)return null;
   const body=await r.text();return body.length<=1_500_000?body:null;
  }catch{return null}
 }
 const directory=await page('/directory/speakers');
 if(!directory)return coverage;
 coverage.directoryAvailable=true;
 const ids=publicDirectoryUsernames(directory);
 const queue=candidates.filter(t=>ids.has(t.id));coverage.directoryMatched=queue.length;
 // Four concurrent requests, with a shared deadline so optional enrichment never blocks a schedule refresh.
 let cursor=0;
 async function worker(){
  while(cursor<queue.length){
   const t=queue[cursor++];
   const html=await page('/speaker/'+encodeURIComponent(t.id));
   if(!html){coverage.profilesUnavailable++;continue}
   coverage.profilesChecked++;
   const url=extractPublicLinkedIn(html,t.name);
   if(url){t.url=url;coverage.linkedinFound++}
  }
 }
 await Promise.all(Array.from({length:Math.min(4,queue.length)},worker));
 return coverage;
}
