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

// Optional read-only speaker export probe: use only explicit LinkedIn fields,
// never search arbitrary bio text, generic social links or attendee records.
const linkedinKeys=new Set(['linkedin','linkedinurl','linkedinprofile','linkedinprofileurl']);
const socialKeys=new Set(['sociallinks','socialprofiles']);
const fieldKey=value=>String(value??'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function enrichExportLinkedIn(result,rows){
 const diagnostic={available:Array.isArray(rows),rows:Array.isArray(rows)?rows.length:0,matched:0,linkedinFound:0,linkedinApplied:0,privacyUnverified:0,returnedLinkFields:[]};
 if(!Array.isArray(rows))return diagnostic;
 const attached=new Set(result.sessions.filter(s=>s.published===true&&s.secret===false&&['General Admission','ICON'].includes(s.access)).flatMap(s=>s.speakers||[]));
 const byId=new Map(),fields=new Set();
 for(const row of rows){
  if(!row||typeof row!=='object'||Array.isArray(row))continue;
  for(const k of Object.keys(row)){const f=fieldKey(k);if(linkedinKeys.has(f)||socialKeys.has(f)||f==='url')fields.add(f)}
  if(typeof row.username!=='string'||!usernamePattern.test(row.username))continue;
  byId.set(row.username,byId.has(row.username)?null:row);
 }
 diagnostic.returnedLinkFields=[...fields].sort();
 for(const t of result.trainers){
  const row=byId.get(t.id);
  if(!attached.has(t.id)||!row||nameKey(row.name)!==nameKey(t.name))continue;
  diagnostic.matched++;
  const candidates=[];
  for(const [k,value] of Object.entries(row)){
   const field=fieldKey(k);
   if(linkedinKeys.has(field)||field==='url')candidates.push(value);
   if(socialKeys.has(field)&&value&&typeof value==='object'&&!Array.isArray(value)){
    for(const [platform,link] of Object.entries(value))if(linkedinKeys.has(fieldKey(platform)))candidates.push(typeof link==='object'&&link?link.url??link.href:link);
   }
   if(socialKeys.has(field)&&Array.isArray(value)){
    for(const item of value)if(item&&fieldKey(item.platform??item.type??item.name)==='linkedin')candidates.push(item.url??item.href);
   }
  }
  const links=[...new Set(candidates.map(linkedinProfileUrl).filter(Boolean))];
  if(links.length===1){
   diagnostic.linkedinFound++;
   // Sched documents privacy 0 as off/public. Do not promote an authenticated-only
   // social link unless the role export expressly confirms public visibility.
   const privacy=Object.entries(row).find(([k])=>fieldKey(k)==='privacymode')?.[1];
   if(privacy===0||privacy==='0'||String(privacy).toLowerCase()==='public'){t.url=links[0];diagnostic.linkedinApplied++}
   else diagnostic.privacyUnverified++;
  }
 }
 return diagnostic;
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
export async function enrichPublicLinkedIn(result,{fetcher=fetch,budgetMs=11000}={}){
 const attached=new Set(result.sessions.filter(s=>s.published===true&&s.secret===false&&['General Admission','ICON'].includes(s.access)).flatMap(s=>s.speakers||[]));
 const candidates=result.trainers.filter(t=>attached.has(t.id)&&usernamePattern.test(t.id)&&t.id!=='.'&&t.id!=='..'&&!linkedinProfileUrl(t.url));
 const coverage={candidates:candidates.length,directoryMatched:0,profilesChecked:0,linkedinFound:0,profilesUnavailable:0,directoryAvailable:false,directoryStatus:null,directoryOutcome:'not_attempted',profileOutcomes:{},skippedTooMany:false};
 if(!candidates.length)return coverage;
 // Limit traffic to the conference's own public roster; avoid unbounded requests.
 if(candidates.length>24){coverage.skippedTooMany=true;return coverage}
 const deadline=Date.now()+budgetMs;
 async function page(path){
  const directoryRequest=path==='/directory/speakers';
  const report=(outcome,status=null)=>{
   if(directoryRequest){coverage.directoryStatus=status;coverage.directoryOutcome=outcome}
   else coverage.profileOutcomes[outcome]=(coverage.profileOutcomes[outcome]||0)+1;
  };
  const remaining=deadline-Date.now();if(remaining<=0){report('budget_expired');return null}
  try{
   const r=await fetcher(origin+path,{method:'GET',redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(Math.max(1,Math.min(remaining,directoryRequest?5000:3500))),headers:{'Accept':'text/html','User-Agent':'AIICON2027-Schedule/1.0'}});
   if(r.status>=300&&r.status<400){report('redirect',r.status);return null}
   if(!r.ok){report('http_'+r.status,r.status);return null}
   if(!String(r.headers.get('content-type')||'').toLowerCase().includes('text/html')){report('unexpected_content_type',r.status);return null}
   if(Number(r.headers.get('content-length')||0)>1_500_000){report('too_large',r.status);return null}
   const body=await r.text();
   if(body.length>1_500_000){report('too_large',r.status);return null}
   if(!body.trim()){report('empty',r.status);return null}
   report('ok',r.status);return body;
  }catch(e){report(/TimeoutError|AbortError/.test(String(e?.name))?'timeout':'network_error');return null}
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
