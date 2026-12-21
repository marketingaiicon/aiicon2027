import {getDeployStore} from '@netlify/blobs';
import {normalizeSched,parseCsv} from './sched-normalize.mjs';

const apiBase='https://aiicon2027.sched.com';
const env=name=>globalThis.Netlify?.env?.get(name)??process.env[name];
const liveEnabled=()=>env('AIICON_SCHED_LIVE_ENABLED')==='true';
const cacheKey='verified-public-schedule';
const store=()=>getDeployStore({name:'aiicon-sched-cache',consistency:'strong'});
const unwrap=(json,names)=>Array.isArray(json)?json:names.map(n=>json?.[n]).find(Array.isArray);

// Request credentials only in a server-to-server POST body, not in URLs, logs or client code.
async function request(path,params){
 const secret=env('SCHED_API_KEY');
 if(!secret)throw new Error('SCHED_API_KEY is missing from the function environment');
 if(!['/api/session/list','/api/session/export','/api/user/list'].includes(path))throw new Error('Unsupported Sched API path');
 const body=new URLSearchParams({api_key:secret,...params});
 let res;
 try{
  res=await fetch(new URL(path,apiBase),{
   method:'POST',body,signal:AbortSignal.timeout(12000),redirect:'error',
   headers:{'User-Agent':'AIICON2027-Schedule/1.0','Accept':'application/json','Content-Type':'application/x-www-form-urlencoded'}
  });
 }catch{throw new Error('Sched API request failed ('+path+')')}
 if(!res.ok)throw new Error('Sched API returned HTTP '+res.status+' ('+path+')');
 try{return params.format==='csv'?parseCsv(await res.text()):await res.json()}catch{throw new Error('Sched API returned invalid '+params.format.toUpperCase()+' ('+path+')')}
}

// Shape diagnostics are intentionally restricted to field names and counts. Never return raw rows.
function describeRows(rows){
 if(!Array.isArray(rows))return {count:null,fields:[]};
 const fields=new Set();
 const customFields=new Set();
 for(const row of rows){
  if(!row||typeof row!=='object'||Array.isArray(row))continue;
  for(const [key,value] of Object.entries(row)){
   if(/^[a-zA-Z][a-zA-Z0-9 _?:/-]{0,63}$/.test(key))fields.add(key);
   if(/^(custom.data|custom.fields|filters|custom)$/i.test(key)&&value&&typeof value==='object'&&!Array.isArray(value)){
    for(const name of Object.keys(value))if(/^[a-zA-Z][a-zA-Z0-9 _?:/-]{0,63}$/.test(name))customFields.add(name);
   }
  }
 }
 return {count:rows.length,fields:[...fields].sort().slice(0,100),customFields:[...customFields].sort().slice(0,50)};
}

function coverage(result){
 return {
  ...result.summary,
  levelsMapped:result.sessions.filter(s=>s.level>0).length,
  sessionsWithSpeakers:result.sessions.filter(s=>s.speakers.length).length,
  sessionsWithInterests:result.sessions.filter(s=>s.interests.length).length,
  sessionsWithTools:result.sessions.filter(s=>s.tools.length).length,
  trainerProfilesWithBio:result.trainers.filter(t=>t.bio).length,
  trainerProfilesWithPhoto:result.trainers.filter(t=>t.avatar).length,
  trainerProfilesWithLink:result.trainers.filter(t=>t.url).length,
  generalAdmission:result.sessions.filter(s=>s.access==='General Admission').length,
  icon:result.sessions.filter(s=>s.access==='ICON').length
 };
}

// Sched uses different field names in its JSON and spreadsheet exports.
const cleanKey=k=>String(k||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const field=(row,...aliases)=>{
 const fields=Object.fromEntries(Object.entries(row||{}).map(([key,value])=>[cleanKey(key),value]));
 for(const alias of aliases){const value=fields[cleanKey(alias)];if(value!==undefined&&value!==null&&String(value).trim()!=='')return value}
 return '';
};
const yes=value=>[true,1,'1','y','yes','true','active','published','public'].includes(typeof value==='string'?value.trim().toLowerCase():value);
const no=value=>[false,0,'0','n','no','false','inactive','unpublished','private'].includes(typeof value==='string'?value.trim().toLowerCase():value);
const secretKeys=['secret','issecret','hidden','private','isprivate'];
const publishedKeys=['published','ispublished','active'];
function resolveVisibility(row,keys,secret){
 const values=Object.entries(row||{}).filter(([key,value])=>keys.includes(cleanKey(key))&&value!==null&&value!==undefined&&String(value).trim()!=='').map(([,value])=>String(value).trim().toLowerCase());
 if(!values.length)return '';
 const affirmative=['1','y','yes','true',...(secret?['private','secret','hidden']:['active','published','public'])];
 const negative=['0','n','no','false',...(secret?['public']:['inactive','unpublished','private','hidden'])];
 const mapped=values.map(value=>affirmative.includes(value)?'Y':negative.includes(value)?'N':'');
 if(secret&&mapped.includes('Y'))return 'Y';
 if(!secret&&mapped.includes('N'))return 'N';
 return mapped.every(v=>v===mapped[0])?mapped[0]:'';
}
function canonicalSession(row){
 // Conflicting visibility flags fail toward privacy. Do not let alias selection
 // choose a less restrictive value.
 const original=Object.fromEntries(Object.entries(row||{}).filter(([key])=>!secretKeys.includes(cleanKey(key))&&!publishedKeys.includes(cleanKey(key))));
 return {...original,
  session_start:field(row,'event_start','session_start','Start','Start Time'),
  session_end:field(row,'event_end','session_end','End','End Time'),
  session_type:field(row,'event_type','session_type','Type/Track','Type','Access'),
  session_subtype:field(row,'event_subtype','session_subtype','Sub-type'),
  secret:resolveVisibility(row,secretKeys,true),
  published:resolveVisibility(row,publishedKeys,false)
 };
}

const accessTypes=['General Admission','ICON','Volunteer'];
function auditSessions(rows){
 const schema=describeRows(rows);
 if(!Array.isArray(rows))return schema;
 const normalized=rows.map(canonicalSession);
 const counts=(probe)=>Object.fromEntries([...new Set(normalized.map(probe))].sort().map(k=>[k,normalized.filter(r=>probe(r)===k).length]));
 const flag=v=>yes(v)?'yes':no(v)?'no':'unknown';
 return {...schema,
  access:counts(r=>accessTypes.includes(r.session_type)?r.session_type:'other-or-missing'),
  published:counts(r=>flag(r.published)),
  secret:counts(r=>flag(r.secret)),
  dates:counts(r=>/^\d{4}-\d{2}-\d{2}[T ]/.test(String(r.session_start))?'ISO-like':r.session_start?'other':'missing'),
  speakerField:counts(r=>Array.isArray(r.speakers)?'array':r.speakers?typeof r.speakers:'missing'),
  audienceField:counts(r=>Array.isArray(r.audience)?'array':r.audience?typeof r.audience:'missing')
 };
}
function auditUsers(rows){
 const shape=describeRows(rows);
 if(!Array.isArray(rows))return shape;
 const counts={speakerOrTrainer:0,otherOrUnknown:0,withBio:0,withPhoto:0,withLink:0};
 for(const row of rows){
  if(/\b(speaker|trainer|presenter)\b/i.test(String(row.role||'')))counts.speakerOrTrainer++;else counts.otherOrUnknown++;
  if(row.about)counts.withBio++;if(row.avatar)counts.withPhoto++;if(row.url)counts.withLink++;
 }
 return {...shape,coverage:counts};
}
export async function refresh(){
 const [rawSessions,rawUsers,exportJson,exportCsv]=await Promise.allSettled([
  request('/api/session/list',{format:'json',custom_data:'Y'}),
  request('/api/user/list',{format:'json',fields:'id,username,name,url,about,role,avatar,company,position'}),
  request('/api/session/export',{format:'json',custom_data:'Y',strip_html:'Y'}),
  request('/api/session/export',{format:'csv',custom_data:'Y',strip_html:'Y'})
 ]);
 if(rawUsers.status!=='fulfilled')throw new Error('Sched user list request failed');
 const users=unwrap(rawUsers.value,['users','data','results']);
 const candidates=[['exportCsv',exportCsv],['exportJson',exportJson],['sessionList',rawSessions]];
 const schema={users:auditUsers(users)};
 const valid=[];
 for(const [label,response] of candidates){
  if(response.status!=='fulfilled'){schema[label]={error:'Request failed or unsupported response format'};continue}
  const rows=unwrap(response.value,['sessions','data','results']);
  schema[label]=auditSessions(rows);
  try{
   const result=normalizeSched(Array.isArray(rows)?rows.map(canonicalSession):rows,users);
   const summary=coverage(result);
   schema[label].normalized=summary;
   valid.push({label,result,summary});
  }catch(e){schema[label].normalized={error:'Visibility, ticket category or date validation failed'}}
 }
 // Authentication and raw response checks are separate from publication authorization.
 // Prefer the verified export with the richest usable assessment metadata.
 valid.sort((a,b)=>(b.summary.levelsMapped+b.summary.sessionsWithInterests+b.summary.sessionsWithTools)-(a.summary.levelsMapped+a.summary.sessionsWithInterests+a.summary.sessionsWithTools)||b.summary.publicSessions-a.summary.publicSessions);
 const best=valid[0];
 if(!liveEnabled())return {validationOnly:true,validated:Boolean(best),preferredSource:best?.label||null,...(best?.summary||{}),schema};
 if(!best)throw new Error('No verified public sessions found; cache was not changed');
 await store().setJSON(cacheKey,best.result);
 return {validationOnly:false,preferredSource:best.label,...best.summary};
}

export async function getCached(){
 if(!liveEnabled())return null;
 const result=await store().get(cacheKey,{type:'json'});
 if(!result)return null;
 return {...result,stale:Date.now()-Date.parse(result.updatedAt)>2*60*60*1000};
}
