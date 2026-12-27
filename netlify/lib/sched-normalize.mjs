import {preferredProfileUrl} from '../../aiicon-schedule/trainer-profile.mjs';
const key=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const val=(v)=>v==null?'':String(v).trim();
function flatten(row){const result={};for(const [k,v] of Object.entries(row||{})){result[key(k)]=v;if(['customdata','customfields','filters','custom'].includes(key(k))&&v&&typeof v==='object'&&!Array.isArray(v))for(const [a,b] of Object.entries(v))result[key(a)]=b}return result}
const pick=(r,...names)=>{for(const n of names){const v=r[key(n)];if(v!==undefined&&v!==null&&String(v).trim()!=='')return v}return ''};
const split=(s,separator=/[,;|]/)=>Array.isArray(s)?s.map(val).filter(Boolean):val(s).split(separator).map(s=>s.trim()).filter(Boolean);
const yes=v=>[true,1,'1','y','yes','true','published','active','public'].includes(typeof v==='string'?v.trim().toLowerCase():v);
const no=v=>[false,0,'0','n','no','false','unpublished','inactive','private'].includes(typeof v==='string'?v.trim().toLowerCase():v);
const basicEntities={'&amp;':'&','&quot;':'"','&apos;':"'",'&#39;':"'",'&nbsp;':' ','&lt;':'<','&gt;':'>'};
export function stripHtml(v){
 return val(v)
  .replace(/<(script|style|iframe|object|template)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
  .replace(/<br\s*\/?\s*>/gi,'\n')
  .replace(/<li\b[^>]*>/gi,'\n• ')
  .replace(/<\/?(?:p|h[1-6]|div|blockquote|section|ul|ol|hr)\b[^>]*>/gi,'\n\n')
  .replace(/<\/(?:li|tr)>/gi,'\n')
  .replace(/<[^>]*>/g,'')
  .replace(/&(?:amp|quot|apos|nbsp|lt|gt|#39);/gi,m=>basicEntities[m.toLowerCase()]||m)
  .replace(/&#(\d+);|&#x([\da-f]+);/gi,(_,n,h)=>{const x=n?Number(n):parseInt(h,16);return x<=0x10ffff&&!(x>=0xd800&&x<=0xdfff)?String.fromCodePoint(x):''})
  .replace(/[ \t]+\n/g,'\n').replace(/\n[ \t]+/g,'\n').replace(/\n{3,}/g,'\n\n').trim()
}
function https(v,{sched=false}={}){try{const u=new URL(val(v));if(u.protocol!=='https:')return '';if(sched&&u.hostname!=='aiicon2027.sched.com')return '';return u.href}catch{return ''}}
function dateParts(value){
 const s=val(value);if(!s)return null;
 // Sched's documented local YYYY-MM-DD HH:mm; timestamps with offsets converted to Central.
 let m=s.match(/^(\d{4})-(\d\d?)-(\d\d?)[ T](\d\d?):(\d\d)(?::\d\d)?(?:\s*(AM|PM))?$/i);
 if(!m)m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})[ ,T]+(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i)?.reduce((a,x,i,arr)=>i===0?[x,arr[3],arr[1],arr[2],arr[4],arr[5],arr[6]]:a,[]);
 if(m){let h=+m[4],minute=+m[5];if(m[6])h=h%12+(m[6].toUpperCase()==='PM'?12:0);if(h>23||minute>59)return null;return {year:+m[1],month:+m[2],date:+m[3],minutes:h*60+minute}}
 if(/(?:Z|[+-]\d\d:?\d\d)$/i.test(s)){const date=new Date(s);if(Number.isNaN(date.getTime()))return null;const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(date).map(x=>[x.type,x.value]));return{year:+p.year,month:+p.month,date:+p.day,minutes:+p.hour*60+ +p.minute}}
 return null;
}
const slug=v=>val(v).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const lower=v=>val(v).toLowerCase();
const level=v=>({'beginner':1,'intermediate':2,'advance':3,'advanced':3}[lower(v)]||0);
function readSpeaker(value){if(value&&typeof value==='object')return val(value.username||value.id||value.name);return val(value)}
export function normalizeSched(sessionRows,userRows=[],{source='sched',updatedAt=new Date().toISOString()}={}){
 if(!Array.isArray(sessionRows)||!Array.isArray(userRows))throw new Error('Unexpected Sched response structure');
 const people=new Map(),byName=new Map();
 const nameKey=name=>val(name).normalize('NFKC').replace(/\s+/g,' ').toLowerCase();
 for(const row of userRows){const r=flatten(row);const role=split(pick(r,'role','roles')).map(lower);
  // No generic attendee personal information is published; retain only confirmed speaker/trainer roles.
  if(role.length&&!role.some(x=>/\b(speaker|trainer|presenter)\b/.test(x)))continue;
  const name=val(pick(r,'name','full name','display name'));const id=val(pick(r,'username','id'))||slug(name);if(!id||!name)continue;
  const t={id,name,company:stripHtml(pick(r,'company','organization')),position:stripHtml(pick(r,'position','job title')),bio:stripHtml(pick(r,'about','bio')),avatar:https(pick(r,'avatar','photo')),url:preferredProfileUrl(pick(r,'linkedin','linkedin url'),pick(r,'url'),pick(r,'website'))};people.set(id,t);const k=nameKey(name);byName.set(k,byName.has(k)&&byName.get(k)!==id?null:id);
 }
 const sessions=[],unknownVisibility=[],unmapped=[];
 for(const [i,row] of sessionRows.entries()){
  const r=flatten(row);const title=val(pick(r,'title','name','session name'));if(!title)continue;
  const access=val(pick(r,'type/track','session_type','type','access'));
  if(access==='Volunteer')continue;
  if(!['ICON','General Admission'].includes(access)){unmapped.push('access');continue}
  const secret=pick(r,'secret?','secret','is_secret','hidden');
  const published=pick(r,'published?','published','is_published','active');
  // Do not leak private/unpublished content. If the export omits either visibility flag, quarantine it.
  if(yes(secret)||no(published))continue;
  if(!no(secret)||!yes(published)){unknownVisibility.push(i);continue}
  const s=dateParts(pick(r,'start','session_start','start time','start date time'));
  const e=dateParts(pick(r,'end','session_end','end time','end date time'));
  if(!s||!e||s.year!==2027||s.month!==2||s.date<8||s.date>10||e.year!==s.year||e.month!==s.month||e.date!==s.date||e.minutes<=s.minutes)continue;
  const id=val(pick(r,'session_key','id','session_id','key','event_key'))||slug(title)+'-'+s.date+'-'+s.minutes;
  let rawSpeakers=pick(r,'speakers','speaker','speaker names','speaker usernames','presenters');
  const resolve=name=>people.has(name)?name:byName.get(nameKey(name));
  const speakerNames=(Array.isArray(rawSpeakers)?rawSpeakers.map(readSpeaker):split(rawSpeakers,/;/)).flatMap(name=>{
   // Prefer an exact identity, including names with commas or credentials.
   if(resolve(name))return [name];
   const parts=split(name,/,/);
   // Sched's CSV can place multiple names in a single comma-separated cell.
   // Only split commas when every name resolves to a confirmed profile.
   return parts.length>1&&parts.every(resolve)?parts:[name];
  });
  let speakers=speakerNames.map(name=>{
   const resolved=resolve(name);if(resolved)return resolved;
   // CSV exports can omit speaker users: published names can still appear with initials.
   // Avoid accidentally displaying unidentified API user IDs as names.
   if(!/\s/.test(name)&&source==='sched')return null;
   const id='speaker-'+slug(name);if(id==='speaker-')return null;
   if(!people.has(id))people.set(id,{id,name,company:'',position:'',bio:'',avatar:'',url:''});
   return id;
  }).filter(Boolean);
  const url=https(pick(r,'session url','url','public_url','session_link','link','full link','short link'),{sched:true});
  const subtype=val(pick(r,'sub-type','session_subtype','subtype'))||'Event';
  sessions.push({id,title,day:s.date-7,start:s.minutes,end:e.minutes,room:stripHtml(pick(r,'venue','room','location')),level:level(pick(r,'filter: track','track','custom_track','level')),access,subtype,description:stripHtml(pick(r,'description','session description')),company:stripHtml(pick(r,'filter: company','company','custom_company')),interests:split(pick(r,'filter: interests','interests','custom_interests')),tools:split(pick(r,'filter: tools','tools','custom_tools')),speakers:[...new Set(speakers)],url,published:true,secret:false});
 }
 if(!sessions.length)throw new Error('No verified public sessions found. Confirm visibility flags, date formats, and Type/Track in the Sched response.');
 if(unknownVisibility.length)throw new Error('Some sessions omit publication or secret flags; refresh rejected to avoid disclosing private schedule data.');
 const attached=new Set(sessions.flatMap(x=>x.speakers));
 return {source,updatedAt,sessions:sessions.sort((a,b)=>a.day-b.day||a.start-b.start),trainers:[...people.values()].filter(t=>attached.has(t.id)),summary:{publicSessions:sessions.length,trainers:attached.size,unmappedAccess:unmapped.length}};
}
export function parseCsv(text){
 const rows=[];let row=[],cell='',quote=false;const chars=String(text).replace(/^\uFEFF/,'');
 for(let i=0;i<chars.length;i++){const c=chars[i];if(quote){if(c==='"'&&chars[i+1]==='"'){cell+='"';i++}else if(c==='"'){quote=false}else cell+=c}
 else if(c==='"'&&cell==='')quote=true;else if(c===','){row.push(cell);cell=''}else if(c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell=''}else cell+=c}
 if(quote)throw new Error('Unclosed CSV quote');if(cell||row.length){row.push(cell.replace(/\r$/,''));rows.push(row)}
 const headers=rows.shift();if(!headers?.length)throw new Error('CSV file has no header');
 return rows.filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]||''])));
}
