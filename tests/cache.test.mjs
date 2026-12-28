import fs from 'node:fs';
import assert from 'node:assert/strict';
import {cacheKey,cacheScope,cacheStatus,replaceVerified,validPublicSchedule,STALE_MS,EXPIRE_MS} from '../netlify/lib/cache-policy.mjs';

const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/verified-schedule.json',import.meta.url)));
const {stale:capturedStale,...captured}=fixture;
const data={...captured,source:'sched'};
const now=Date.parse(data.updatedAt);
assert(validPublicSchedule(data));
// Keep both opening-day events, while hiding the held presenter everywhere
// consumers receive the public cache (including fresh and stale responses).
const held=data.trainers.find(t=>t.name==='Justin Burns');
const heldEvents=data.sessions.filter(s=>s.speakers.includes(held.id));
assert.deepEqual(heldEvents.map(s=>s.title).sort(),['Opening Ceremony/Keynote','The Future Is Now'].sort());
for(const time of [now,now+STALE_MS]){
 const {stale,...visible}=cacheStatus(data,time).data;
 assert(validPublicSchedule(visible));
 assert.equal(visible.summary.publicSessions,data.summary.publicSessions);
 assert.equal(visible.summary.trainers,data.summary.trainers-1);
 assert.deepEqual(visible.sessions,data.sessions.map(s=>({...s,speakers:s.speakers.filter(id=>id!==held.id)})));
 assert.deepEqual(visible.trainers,data.trainers.filter(t=>t.id!==held.id));
 assert(!JSON.stringify(visible).includes(held.name));
 assert(!JSON.stringify(visible).includes(held.id));
}
assert(data.trainers.includes(held),'Verified upstream snapshot remains untouched');
const future=structuredClone(data);
const renamed=future.trainers.find(t=>t.id===held.id);
renamed.id='new-account-id';renamed.name=' JUSTIN  BURNS ';
future.sessions.forEach(s=>s.speakers=s.speakers.map(id=>id===held.id?renamed.id:id));
future.updatedAt=new Date(now+60000).toISOString();
assert(validPublicSchedule(future));
assert(!cacheStatus(future,now+60000).data.trainers.some(t=>t.id===renamed.id),'Hold survives a refresh with changed account ID');

for(const context of [undefined,{}, {deploy:{context:'deploy-preview',published:true}},{deploy:{context:'branch-deploy',published:true}},{deploy:{context:'production',published:false}},{deploy:{context:'production'}}])assert.equal(cacheScope(context),'deploy');
assert.equal(cacheScope({deploy:{context:'production',published:true}}),'production');
const hour=60*60*1000;
assert.equal(STALE_MS,10*hour);
assert.equal(EXPIRE_MS,18*hour);
assert.match(fs.readFileSync(new URL('../netlify/functions/aiicon-sched-hourly.mjs',import.meta.url),'utf8'),/schedule:'0 4,12,20 \* \* \*'/);
assert.equal(cacheStatus(data,now+8*hour).data.stale,false,'Normal refresh cadence stays fresh');
assert.equal(cacheStatus(data,now+16*hour).data.stale,true,'One missed run can recover before expiration');
assert.equal(cacheStatus(data,now).data.stale,false);
assert.equal(cacheStatus(data,now).cacheControl,'public, max-age=300');
assert.equal(cacheStatus(data,now+STALE_MS-1000).cacheControl,'public, max-age=1');
assert.equal(cacheStatus(data,now+STALE_MS).data.stale,true);
assert.equal(cacheStatus(data,now+STALE_MS).cacheControl,'no-store');
assert(cacheStatus(data,now+EXPIRE_MS-1));
for(const time of [now-1,now+EXPIRE_MS,now+EXPIRE_MS*2])assert.equal(cacheStatus(data,time),null);
for(const invalid of [
 null,fixture,{...data,updatedAt:'bad'},{...data,sessions:[]},{...data,rawUsers:[]},
 {...data,trainers:data.trainers.map((t,i)=>i===0?{...t,email:'private@example.invalid'}:t)},
 ...['secret','published','access','speakers','level'].map(key=>({...data,sessions:data.sessions.map((s,i)=>i===0?{...s,[key]:({secret:true,published:false,access:'Volunteer',speakers:['missing'],level:7})[key]}:s)})),
 {...data,sessions:[...data.sessions,data.sessions[0]]}
])assert.equal(cacheStatus(invalid,now),null);
let cached=null,etag=null;
const store={
 async setJSON(key,value,options){
  assert.equal(key,cacheKey);
  if(options.onlyIfNew?etag!==null:options.onlyIfMatch!==etag)return {modified:false};
  cached=structuredClone(value);etag=(etag||'')+'v';return {modified:true,etag};
 }
};
await replaceVerified(store,null,data);
assert.deepEqual(cached,data);
const prior={etag};
// A new event and a deleted trainer/session are reflected by full replacement,
// not appended to existing cache entries. Recompute only the still-attached people.
const revised=structuredClone(data);
const removedId=revised.trainers[0].id;
revised.sessions=revised.sessions.filter(s=>!s.speakers.includes(removedId));
revised.sessions.push({...revised.sessions[0],id:'new-public-session',title:'New public session'});
const people=new Set(revised.sessions.flatMap(s=>s.speakers));
revised.trainers=revised.trainers.filter(t=>people.has(t.id));
revised.summary={publicSessions:revised.sessions.length,trainers:revised.trainers.length,unmappedAccess:0};
revised.updatedAt=new Date(now+60000).toISOString();
await replaceVerified(store,prior,revised);
assert.deepEqual(cached,revised);
assert(!cached.trainers.some(t=>t.id===removedId));
await assert.rejects(replaceVerified(store,prior,data),/Another refresh/);
assert.deepEqual(cached,revised);
await assert.rejects(replaceVerified(store,{etag},{...data,sessions:[]}),/Invalid verified/);
assert.deepEqual(cached,revised);
await assert.rejects(replaceVerified(store,{},data),/Missing cache version/);
assert.deepEqual(cached,revised);
const app=fs.readFileSync(new URL('../aiicon-schedule/app.mjs',import.meta.url),'utf8');
assert(!app.includes('review-snapshot.json')&&!app.includes('/aiicon-schedule/schedule.json'));
assert(app.includes('Open official Sched schedule')&&app.includes("$('trainer-content').innerHTML='<div class=\"panel\">'+fallback"));
assert(!fs.existsSync(new URL('../aiicon-schedule/review-snapshot.json',import.meta.url)));
assert(!fs.existsSync(new URL('../aiicon-schedule/schedule.json',import.meta.url)));
console.log('PASS: published-production store selection, deploy isolation, cache freshness/expiry, public-only schema, atomic refresh and replacement, stale static fallback removal, reversible presenter publication hold preserving all events.');
