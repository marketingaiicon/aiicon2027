// Only the currently published production deployment can access the durable store.
// Requests/hostnames never select a store. All other deployments are isolated.
export const cacheKey='verified-public-schedule';
// Scheduled refreshes are eight hours apart. Allow a short delay and one missed run.
export const STALE_MS=10*60*60*1000;
export const EXPIRE_MS=18*60*60*1000;
export function cacheScope(context){
 return context?.deploy?.context==='production'&&context.deploy.published===true?'production':'deploy';
}
const strings=value=>Array.isArray(value)&&value.every(v=>typeof v==='string');
const nonempty=value=>typeof value==='string'&&value.trim().length>0;
const exactKeys=(obj,keys)=>obj&&typeof obj==='object'&&Object.keys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key));
export function validPublicSchedule(data){
 if(!exactKeys(data,['source','updatedAt','sessions','trainers','summary'])||data.source!=='sched'||!Array.isArray(data.sessions)||!data.sessions.length||!Array.isArray(data.trainers))return false;
 if(!Number.isFinite(Date.parse(data.updatedAt)))return false;
 const ids=new Set(),people=new Set();
 for(const t of data.trainers){
  if(!exactKeys(t,['id','name','company','position','bio','avatar','url'])||!nonempty(t.id)||!nonempty(t.name)||people.has(t.id))return false;
  for(const key of ['company','position','bio','avatar','url'])if(typeof t[key]!=='string')return false;
  people.add(t.id);
 }
 const attached=new Set();
 for(const s of data.sessions){
  if(!exactKeys(s,['id','title','day','start','end','room','level','access','subtype','description','company','interests','tools','speakers','url','published','secret'])||!nonempty(s.id)||!nonempty(s.title)||ids.has(s.id)||s.published!==true||s.secret!==false||!['General Admission','ICON'].includes(s.access))return false;
  if(![1,2,3].includes(s.day)||!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<0||s.end>1440||s.end<=s.start||![0,1,2,3].includes(s.level))return false;
  if(!strings(s.speakers)||!strings(s.interests)||!strings(s.tools)||s.speakers.some(id=>!people.has(id)))return false;
  for(const key of ['room','subtype','description','company','url'])if(typeof s[key]!=='string')return false;
  ids.add(s.id);s.speakers.forEach(id=>attached.add(id));
 }
 return exactKeys(data.summary,['publicSessions','trainers','unmappedAccess'])&&people.size===attached.size&&data.summary?.publicSessions===ids.size&&data.summary?.trainers===people.size&&data.summary?.unmappedAccess===0;
}
// Organizer publication holds: remove the presenter identity from the public
// projection, not from the verified upstream snapshot. Keep scheduled events
// and their full access/time metadata. Remove the hold once confirmed.
const heldPresenters=[
 {id:'justin_burns.2agtbw9a',name:'Justin Burns'}
];
const identityName=value=>String(value??'').trim().replace(/\s+/g,' ').toLowerCase();
export function publicScheduleProjection(data){
 const hidden=new Set(data.trainers.filter(t=>heldPresenters.some(h=>t.id===h.id||identityName(t.name)===identityName(h.name))).map(t=>t.id));
 if(!hidden.size)return data;
 const trainers=data.trainers.filter(t=>!hidden.has(t.id));
 const sessions=data.sessions.map(s=>s.speakers.some(id=>hidden.has(id))?{...s,speakers:s.speakers.filter(id=>!hidden.has(id))}:s);
 return {...data,trainers,sessions,summary:{...data.summary,trainers:trainers.length}};
}
export function cacheStatus(data,now=Date.now()){
 if(!validPublicSchedule(data))return null;
 const age=now-Date.parse(data.updatedAt);
 if(age<0||age>=EXPIRE_MS)return null;
 return {data:{...publicScheduleProjection(data),stale:age>=STALE_MS},cacheControl:age>=STALE_MS?'no-store':'public, max-age='+Math.min(300,Math.floor((STALE_MS-age)/1000))};
}
// Capture the ETag before requesting upstream data. If another refresh wins,
// do not overwrite its verified snapshot with a competing response.
export async function replaceVerified(store,prior,data){
 if(!validPublicSchedule(data))throw new Error('Invalid verified public schedule; cache was not changed');
 if(prior&&!prior.etag)throw new Error('Missing cache version; cache was not changed');
 const result=await store.setJSON(cacheKey,data,prior?{onlyIfMatch:prior.etag}:{onlyIfNew:true});
 if(!result.modified)throw new Error('Another refresh updated the cache; retry if needed');
}
