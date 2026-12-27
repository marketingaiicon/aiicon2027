import {getDeployStore} from '@netlify/blobs';
import {normalizeSched,parseCsv,stripHtml} from './sched-normalize.mjs';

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
  sessionsWithLinks:result.sessions.filter(s=>s.url).length,
  sessionsWithRoom:result.sessions.filter(s=>s.room).length,
  workshops:result.sessions.filter(s=>s.subtype==='Workshop').length,
  workshopsWithLevel:result.sessions.filter(s=>s.subtype==='Workshop'&&s.level).length,
  workshopsWithInterests:result.sessions.filter(s=>s.subtype==='Workshop'&&s.interests.length).length,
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
  session_start:field(row,'event_start','session_start','Start','Start Time','Start Date Time'),
  session_end:field(row,'event_end','session_end','End','End Time','End Date Time'),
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
const textValue=value=>typeof value==='string'||typeof value==='number'?String(value).trim():'';
const comparisonText=value=>stripHtml(textValue(value)).normalize('NFKC').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').trim().toLowerCase();
const sameText=(a,b)=>comparisonText(a)===comparisonText(b);
function filterValues(value){
 const list=Array.isArray(value)?value:[value];
 return [...new Set(list.flatMap(item=>textValue(typeof item==='object'&&item!==null?item.name||item.label:item).split(/[,;|\n]+/).map(v=>v.trim()).filter(Boolean)))];
}
function profilePhoto(value){
 if(typeof value!=='string'||!value.trim())return '';
 let raw=value.trim();
 if(raw.startsWith('//'))raw='https:'+raw;
 if(/^([a-z0-9-]+\.)*sched\.(?:co|com)\//i.test(raw))raw='https://'+raw;
 try{
  const url=new URL(raw,apiBase);
  const schedHost=/(^|\.)sched\.(?:com|co)$/i.test(url.hostname);
  if(url.protocol==='http:'&&schedHost)url.protocol='https:';
  // Only public HTTPS image URLs; never resolve bare relative tokens or embed credentials.
  if(url.protocol!=='https:'||url.username||url.password||(!/^https?:\/\//i.test(raw)&&!raw.startsWith('/')))return '';
  return url.href;
 }catch{return ''}
}
function photoKind(value){
 if(!value)return 'missing';
 if(typeof value!=='string')return 'non-string';
 if(value.startsWith('//'))return 'protocol-relative';
 if(/^https:\/\//i.test(value))return 'https';
 if(/^http:\/\//i.test(value))return 'http';
 if(value.startsWith('/'))return 'root-relative';
 return 'other';
}
function indexBy(rows,selector){
 const map=new Map(),duplicate=new Set();
 for(const row of rows){
  const key=textValue(selector(row));if(!key)continue;
  if(map.has(key)){duplicate.add(key);map.delete(key)}else if(!duplicate.has(key))map.set(key,row);
 }
 return map;
}
function joinVerifiedSessions(csvRows,jsonRows,userRows){
 if(!Array.isArray(csvRows)||!Array.isArray(jsonRows)||!Array.isArray(userRows))throw new Error('Unexpected Sched export structure');
 const byId=indexBy(jsonRows,r=>r.id),byHash=indexBy(jsonRows,r=>r.event_key);
 const speakerUsers=userRows.filter(r=>/\b(speaker|trainer|presenter)\b/i.test(String(r.role||'')));
 const profileByUsername=indexBy(speakerUsers,r=>r.username);
 const profileByName=indexBy(speakerUsers,r=>textValue(r.name).toLowerCase());
 const profiles=speakerUsers.map(r=>({...r,avatar:profilePhoto(r.avatar)}));
 const diagnostics={verifiedCsvPublic:0,excludedNonPublic:0,excludedVolunteer:0,unverifiedVisibility:0,unmappedAccess:0,matchedById:0,matchedByHash:0,unmatched:0,conflicts:0,duplicatePublicIds:0,
  idHashConflicts:0,accessConflicts:0,titleConflicts:0,publicationConflicts:0,missingCsvId:0,missingCsvHash:0,missingJsonId:0,missingJsonHash:0,normalizedCount:0,withAudience:0,withSubject:0,withArea:0,withCompany:0,withJsonSpeakers:0,withCsvSpeakerFallback:0,photoKinds:{}};
 for(const r of speakerUsers){const k=photoKind(r.avatar);diagnostics.photoKinds[k]=(diagnostics.photoKinds[k]||0)+1}
 const merged=[],seenIds=new Set();
 diagnostics.missingJsonId=jsonRows.filter(r=>!textValue(r.id)).length;
 diagnostics.missingJsonHash=jsonRows.filter(r=>!textValue(r.event_key)).length;
 for(const raw of csvRows){
  const csv=canonicalSession(raw);
  if(csv.session_type==='Volunteer'){diagnostics.excludedVolunteer++;continue}
  if(csv.secret==='Y'||csv.published==='N'){diagnostics.excludedNonPublic++;continue}
  if(csv.secret!=='N'||csv.published!=='Y'){diagnostics.unverifiedVisibility++;continue}
  if(!['General Admission','ICON'].includes(csv.session_type)){diagnostics.unmappedAccess++;continue}
  diagnostics.verifiedCsvPublic++;
  const id=textValue(field(raw,'ID','session_id')),hash=textValue(field(raw,'Hashed ID','event_key','session_key'));
  const fromId=byId.get(id),fromHash=byHash.get(hash);
  if(!id)diagnostics.missingCsvId++;
  if(!hash)diagnostics.missingCsvHash++;
  if(fromId&&fromHash&&fromId!==fromHash){diagnostics.conflicts++;diagnostics.idHashConflicts++;continue}
  const json=fromId||fromHash;
  if(!json){diagnostics.unmatched++;continue}
  if(fromId)diagnostics.matchedById++;else diagnostics.matchedByHash++;
  const accessConflict=!sameText(csv.session_type,json.event_type),titleConflict=!sameText(field(raw,'Title','Name'),json.name),publicationConflict=resolveVisibility(json,publishedKeys,false)==='N';
  if(accessConflict||titleConflict||publicationConflict){
   diagnostics.conflicts++;if(accessConflict)diagnostics.accessConflicts++;if(titleConflict)diagnostics.titleConflicts++;if(publicationConflict)diagnostics.publicationConflicts++;continue;
  }
  const publicId=textValue(json.id)||id||hash;
  if(!publicId||seenIds.has(publicId)){diagnostics.duplicatePublicIds++;continue}
  seenIds.add(publicId);
  const audience=filterValues(json.audience),interests=filterValues(json.geo_area),tools=filterValues(json.subject);
  if(audience.length)diagnostics.withAudience++;
  if(tools.length)diagnostics.withSubject++;
  if(interests.length)diagnostics.withArea++;
  if(json.company)diagnostics.withCompany++;
  const refs=Array.isArray(json.speakers)?json.speakers.map(s=>{
   const value=typeof s==='object'&&s!==null?textValue(s.username)||textValue(s.name)||textValue(s.id):textValue(s);
   const profile=profileByUsername.get(value)||profileByName.get(value.toLowerCase());
   if(profile)return textValue(profile.username)||textValue(profile.name);
   // Names on a verified public session may be included without a full profile.
   const publicName=typeof s==='object'&&s!==null?textValue(s.name):value;
   return /\s/.test(publicName)?publicName:'';
  }).filter(Boolean):[];
  const csvSpeakers=field(raw,'Speakers','Speaker names');
  const useJson=refs.length>0&&refs.length===json.speakers.length;
  if(useJson)diagnostics.withJsonSpeakers++;
  else if(csvSpeakers)diagnostics.withCsvSpeakerFallback++;
  const key=hash||textValue(json.event_key);
  const url=/^[A-Za-z0-9_-]{3,64}$/.test(key)?apiBase+'/event/'+encodeURIComponent(key):'';
  // Deliberately project only the public fields. CSV is authoritative for visibility and access.
  merged.push({
   session_key:publicId,title:textValue(field(raw,'Title','Name')),session_type:csv.session_type,
   session_subtype:csv.session_subtype||textValue(json.event_subtype),
   session_start:json.event_start,session_end:json.event_end,
   published:'Y',secret:'N',venue:textValue(json.venue)||textValue(field(raw,'Room or Building Name','Venue')),
   description:json.description||field(raw,'Description'),
   'Filter: Track':audience.length===1?audience[0]:'',
   'Filter: Interests':interests,'Filter: Tools':tools,'Filter: Company':textValue(json.company),
   speakers:useJson?refs:csvSpeakers,session_url:url
  });
 }
 const invalid=diagnostics.unverifiedVisibility+diagnostics.unmappedAccess+diagnostics.unmatched+diagnostics.conflicts+diagnostics.duplicatePublicIds;
 if(invalid||!merged.length)return {diagnostics,valid:false};
 try{
  const result=normalizeSched(merged,profiles);
  diagnostics.normalizedCount=result.sessions.length;
  if(result.sessions.length!==merged.length)return {diagnostics,valid:false,reason:'Some verified records have invalid dates or incomplete fields',normalized:coverage(result)};
  return {diagnostics,valid:true,result,normalized:coverage(result)};
 }catch{return {diagnostics,valid:false,reason:'Combined record normalization failed'}}
}
export async function refresh(){
 const [rawUsers,exportJson,exportCsv]=await Promise.allSettled([
  request('/api/user/list',{format:'json',fields:'id,username,name,url,about,role,avatar,company,position'}),
  request('/api/session/export',{format:'json',custom_data:'Y',strip_html:'Y'}),
  request('/api/session/export',{format:'csv',custom_data:'Y',strip_html:'Y'})
 ]);
 if(rawUsers.status!=='fulfilled'||exportJson.status!=='fulfilled'||exportCsv.status!=='fulfilled')throw new Error('One or more Sched export requests failed; no cache updated');
 const users=unwrap(rawUsers.value,['users','data','results']);
 const json=unwrap(exportJson.value,['sessions','data','results']);
 const csv=unwrap(exportCsv.value,['sessions','data','results']);
 const joined=joinVerifiedSessions(csv,json,users);
 const schema={users:auditUsers(users),exportCsv:auditSessions(csv),exportJson:auditSessions(json)};
 if(!liveEnabled())return {validationOnly:true,validated:joined.valid,preferredSource:'verifiedCsv+json',...joined.normalized,join:joined.diagnostics,reason:joined.reason||null,schema};
 if(!joined.valid)throw new Error('Public session verification or stable-ID join failed; cache was not changed. Diagnostics: '+JSON.stringify({join:joined.diagnostics,reason:joined.reason||null,coverage:joined.normalized||null}));
 if(!joined.normalized.workshopsWithLevel||!joined.normalized.workshopsWithInterests)throw new Error('No usable workshop metadata; cache was not changed. Diagnostics: '+JSON.stringify({join:joined.diagnostics,coverage:joined.normalized}));
 await store().setJSON(cacheKey,joined.result);
 return {validationOnly:false,preferredSource:'verifiedCsv+json',...joined.normalized};
}

export async function getCached(){
 if(!liveEnabled())return null;
 const result=await store().get(cacheKey,{type:'json'});
 if(!result)return null;
 return {...result,stale:Date.now()-Date.parse(result.updatedAt)>2*60*60*1000};
}
