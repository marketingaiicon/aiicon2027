import {getStore} from '@netlify/blobs';
import {normalizeSched} from './sched-normalize.mjs';
const apiBase='https://aiicon2027.sched.com';
const cacheKey=()=>process.env.AIICON_SCHED_CACHE_KEY||('schedule-'+(process.env.CONTEXT||'dev'));
const store=()=>getStore({name:'aiicon-sched-cache',consistency:'strong'});
const unwrap=(json,names)=>Array.isArray(json)?json:names.map(n=>json?.[n]).find(Array.isArray);
async function request(path,params){
 const secret=process.env.SCHED_API_KEY;if(!secret)throw new Error('SCHED_API_KEY is missing');
 const u=new URL(path,apiBase);u.searchParams.set('api_key',secret);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 let res;try{res=await fetch(u,{signal:AbortSignal.timeout(12000),redirect:'error'})}catch{throw new Error('Sched API request failed')}
 if(!res.ok)throw new Error('Sched API returned '+res.status);
 let json;try{json=await res.json()}catch{throw new Error('Sched API returned invalid JSON')};return json;
}
export async function refresh(){
 const [rawSessions,rawUsers]=await Promise.all([
  request('/api/session/list',{format:'json',custom_data:'Y'}),
  request('/api/user/list',{format:'json',fields:'id,username,name,url,about,role,avatar,company,position'})
 ]);
 const sessions=unwrap(rawSessions,['sessions','data','results']),users=unwrap(rawUsers,['users','data','results']);
 const result=normalizeSched(sessions,users);
 await store().setJSON(cacheKey(),result);
 return result.summary;
}
export async function getCached(){const result=await store().get(cacheKey(),{type:'json'});if(!result)return null;return {...result,stale:Date.now()-Date.parse(result.updatedAt)>2*60*60*1000}}
