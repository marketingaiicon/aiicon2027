import {getDeployStore} from '@netlify/blobs';
import {normalizeSched} from './sched-normalize.mjs';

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
 if(!['/api/session/list','/api/user/list'].includes(path))throw new Error('Unsupported Sched API path');
 const body=new URLSearchParams({api_key:secret,...params});
 let res;
 try{
  res=await fetch(new URL(path,apiBase),{
   method:'POST',body,signal:AbortSignal.timeout(12000),redirect:'error',
   headers:{'User-Agent':'AIICON2027-Schedule/1.0','Accept':'application/json','Content-Type':'application/x-www-form-urlencoded'}
  });
 }catch{throw new Error('Sched API request failed ('+path+')')}
 if(!res.ok)throw new Error('Sched API returned HTTP '+res.status+' ('+path+')');
 try{return await res.json()}catch{throw new Error('Sched API returned invalid JSON ('+path+')')}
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

export async function refresh(){
 const [rawSessions,rawUsers]=await Promise.all([
  request('/api/session/list',{format:'json',custom_data:'Y'}),
  request('/api/user/list',{format:'json',fields:'id,username,name,url,about,role,avatar,company,position'})
 ]);
 const sessions=unwrap(rawSessions,['sessions','data','results']),users=unwrap(rawUsers,['users','data','results']);
 const schema={sessions:describeRows(sessions),users:describeRows(users)};
 let result;
 try{result=normalizeSched(sessions,users)}
 catch(e){
  // Only fixed messages from the normalizer, plus names/counts of returned fields.
  const known=[
   'Unexpected Sched response structure',
   'No verified public sessions found. Confirm visibility flags, date formats, and Type/Track in the Sched response.',
   'Some sessions omit publication or secret flags; refresh rejected to avoid disclosing private schedule data.'
  ];
  throw new Error((known.includes(e.message)?e.message:'Schedule normalization failed')+' Schema: '+JSON.stringify(schema));
 }
 const summary=coverage(result);
 // Never write or serve an API cache until we explicitly enable it after verification.
 if(!liveEnabled())return {validationOnly:true,...summary,schema};
 await store().setJSON(cacheKey,result);
 return {validationOnly:false,...summary};
}

export async function getCached(){
 if(!liveEnabled())return null;
 const result=await store().get(cacheKey,{type:'json'});
 if(!result)return null;
 return {...result,stale:Date.now()-Date.parse(result.updatedAt)>2*60*60*1000};
}
