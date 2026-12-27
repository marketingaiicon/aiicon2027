import {getDeployStore} from '@netlify/blobs';
import {normalizeSched,parseCsv,stripHtml} from './sched-normalize.mjs';
import {enrichPublicLinkedIn,enrichExportLinkedIn,linkedinProfileUrl} from './sched-public-social.mjs';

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
 if(!['/api/session/list','/api/session/export','/api/user/list','/api/role/export'].includes(path))throw new Error('Unsupported Sched API path');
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
  trainerProfilesWithLinkedIn:result.trainers.filter(t=>linkedinProfileUrl(t.url)).length,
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
  if(url.protocol==='http:')url.protocol='https:';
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
// Resolve the two export schemas to an unambiguous event fingerprint. Normalization here
// is only for matching timestamps; authorization always comes from the explicit CSV flags.
function identity(raw){
 const row=canonicalSession(raw);
 const title=textValue(field(raw,'Title','Name','Session name'));
 const room=textValue(field(raw,'Room or Building Name','Venue','Room','Location'));
 try{
  const s=normalizeSched([{title,session_type:row.session_type,session_start:row.session_start,session_end:row.session_end,published:'Y',secret:'N'}],[]).sessions[0];
  const titleKey= comparisonText(title);
  if(!titleKey)return null;
  const timeKey=JSON.stringify([titleKey,s.day,s.start,s.end]);
  return {titleKey,timeKey,key:JSON.stringify([titleKey,s.day,s.start,s.end,comparisonText(s.access)]),room:comparisonText(room)};
 }catch{return null}
}
function joinVerifiedSessions(csvRows,jsonRows,userRows){
 if(!Array.isArray(csvRows)||!Array.isArray(jsonRows)||!Array.isArray(userRows))throw new Error('Unexpected Sched export structure');
 const byId=indexBy(jsonRows,r=>r.id),byHash=indexBy(jsonRows,r=>r.event_key);
 const identities=new Map(jsonRows.map(row=>[row,identity(row)]));
 const byIdentity=indexBy(jsonRows,r=>identities.get(r)?.key);
 const csvIdentities=new Map(csvRows.map(row=>[row,identity(row)]));
 const uniqueCsvIdentity=indexBy(csvRows,r=>csvIdentities.get(r)?.key);
 const speakerUsers=userRows.filter(r=>/\b(speaker|trainer|presenter)\b/i.test(String(r.role||'')));
 const profiles=speakerUsers.map(r=>({...r,avatar:profilePhoto(r.avatar)}));
 const diagnostics={verifiedCsvPublic:0,excludedNonPublic:0,excludedVolunteer:0,unverifiedVisibility:0,unmappedAccess:0,matchedById:0,matchedByHash:0,matchedByComposite:0,unmatched:0,unmatchedWorkshops:0,conflicts:0,duplicatePublicIds:0,
  idHashConflicts:0,accessConflicts:0,titleConflicts:0,publicationConflicts:0,roomConflicts:0,timeConflicts:0,missingCsvIdentity:0,missingJsonIdentity:0,matchingTitle:0,matchingTitleAndTime:0,missingCsvId:0,missingCsvHash:0,missingJsonId:0,missingJsonHash:0,normalizedCount:0,withAudience:0,withSubject:0,withArea:0,withCompany:0,photoKinds:{}};
 for(const r of speakerUsers){const k=photoKind(r.avatar);diagnostics.photoKinds[k]=(diagnostics.photoKinds[k]||0)+1}
 const merged=[],seenIds=new Set(),usedJson=new Set();
 diagnostics.missingJsonId=jsonRows.filter(r=>!textValue(r.id)).length;
 diagnostics.missingJsonHash=jsonRows.filter(r=>!textValue(r.event_key)).length;
 diagnostics.missingJsonIdentity=jsonRows.filter(r=>!identities.get(r)).length;
 for(const raw of csvRows){
  const csv=canonicalSession(raw);
  if(csv.session_type==='Volunteer'){diagnostics.excludedVolunteer++;continue}
  if(csv.secret==='Y'||csv.published==='N'){diagnostics.excludedNonPublic++;continue}
  if(csv.secret!=='N'||csv.published!=='Y'){diagnostics.unverifiedVisibility++;continue}
  if(!['General Admission','ICON'].includes(csv.session_type)){diagnostics.unmappedAccess++;continue}
  diagnostics.verifiedCsvPublic++;
  const id=textValue(field(raw,'ID','session_id')),hash=textValue(field(raw,'Hashed ID','event_key','session_key'));
  const publicId=hash||id;
  if(!id)diagnostics.missingCsvId++;
  if(!hash)diagnostics.missingCsvHash++;
  if(!publicId||seenIds.has(publicId)){diagnostics.duplicatePublicIds++;continue}
  seenIds.add(publicId);
  const csvIdentity=csvIdentities.get(raw);
  const titleKey=comparisonText(field(raw,'Title','Name'));
  if(!csvIdentity)diagnostics.missingCsvIdentity++;
  if(jsonRows.some(r=>comparisonText(r.name)===titleKey))diagnostics.matchingTitle++;
  if(csvIdentity&&jsonRows.some(r=>identities.get(r)?.timeKey===csvIdentity.timeKey))diagnostics.matchingTitleAndTime++;
  const fromId=byId.get(id),fromHash=byHash.get(hash);
  let json=fromId||fromHash,method=fromId?'Id':fromHash?'Hash':'Composite';
  if(fromId&&fromHash&&fromId!==fromHash){diagnostics.conflicts++;diagnostics.idHashConflicts++;json=null}
  if(!json&&csvIdentity&&uniqueCsvIdentity.get(csvIdentity.key)===raw){
   json=byIdentity.get(csvIdentity.key);method='Composite';
  }
  if(json){
   const other=identities.get(json);
   const accessConflict=!sameText(csv.session_type,json.event_type);
   const titleConflict=!sameText(field(raw,'Title','Name'),json.name);
   const publicationConflict=resolveVisibility(json,publishedKeys,false)==='N'||resolveVisibility(json,secretKeys,true)==='Y';
   const timeConflict=!csvIdentity||!other||csvIdentity.timeKey!==other.timeKey;
   const roomConflict=Boolean(csvIdentity?.room&&other?.room&&csvIdentity.room!==other.room);
   if(accessConflict||titleConflict||publicationConflict||timeConflict||roomConflict||usedJson.has(json)){
    diagnostics.conflicts++;
    if(accessConflict)diagnostics.accessConflicts++;
    if(titleConflict)diagnostics.titleConflicts++;
    if(publicationConflict)diagnostics.publicationConflicts++;
    if(timeConflict)diagnostics.timeConflicts++;
    if(roomConflict)diagnostics.roomConflicts++;
    json=null;
   }else{usedJson.add(json);diagnostics['matchedBy'+method]++}
  }
  if(!json){diagnostics.unmatched++;if(comparisonText(csv.session_subtype)==='workshop')diagnostics.unmatchedWorkshops++}
  const audience=filterValues(json?.audience),interests=filterValues(json?.geo_area),tools=filterValues(json?.subject);
  if(audience.length)diagnostics.withAudience++;
  if(tools.length)diagnostics.withSubject++;
  if(interests.length)diagnostics.withArea++;
  if(json?.company)diagnostics.withCompany++;
  const url=/^[A-Za-z0-9_-]{3,64}$/.test(hash)?apiBase+'/event/'+encodeURIComponent(hash):'';
  // CSV is authoritative for all public content. JSON enriches ONLY the public filter
  // metadata after an unambiguous identity match; never copy descriptions or speakers.
  merged.push({
   session_key:publicId,title:textValue(field(raw,'Title','Name')),session_type:csv.session_type,
   session_subtype:csv.session_subtype,session_start:csv.session_start,session_end:csv.session_end,
   published:'Y',secret:'N',venue:textValue(field(raw,'Room or Building Name','Venue','Room','Location')),
   description:field(raw,'Description'),
   'Filter: Track':audience.length===1?audience[0]:'',
   'Filter: Interests':interests,'Filter: Tools':tools,'Filter: Company':textValue(json?.company),
   speakers:field(raw,'Speakers','Speaker names'),session_url:url
  });
 }
 const invalid=diagnostics.unverifiedVisibility+diagnostics.unmappedAccess+diagnostics.conflicts+diagnostics.duplicatePublicIds+diagnostics.missingCsvIdentity;
 if(invalid||!merged.length)return {diagnostics,valid:false,reason:'CSV visibility, identity or conflicting record check failed'};
 try{
  const result=normalizeSched(merged,profiles,{source:'csv'});
  result.source='sched';
  diagnostics.normalizedCount=result.sessions.length;
  if(result.sessions.length!==merged.length)return {diagnostics,valid:false,reason:'Some verified records have invalid dates or incomplete fields',normalized:coverage(result)};
  return {diagnostics,valid:true,result,normalized:coverage(result)};
 }catch{return {diagnostics,valid:false,reason:'Combined record normalization failed'}}
}
export async function refresh(){
 const [rawUsers,exportJson,exportCsv,listJson,speakerExport]=await Promise.allSettled([
  request('/api/user/list',{format:'json',fields:'id,username,name,url,about,role,avatar,company,position'}),
  request('/api/session/export',{format:'json',custom_data:'Y',strip_html:'Y'}),
  request('/api/session/export',{format:'csv',custom_data:'Y',strip_html:'N'}),
  request('/api/session/list',{format:'json',custom_data:'Y'}),
  // Probe explicitly requested social fields from the documented speaker-role export without risking the main verification.
  liveEnabled()?request('/api/role/export',{format:'json',role:'speaker',fields:'username,name,privacy_mode,url,linkedin,linkedin_url,linkedin_profile,linkedin_profile_url,social_links,social_profiles'}):Promise.resolve(null)
 ]);
 if(rawUsers.status!=='fulfilled'||exportCsv.status!=='fulfilled')throw new Error('Required Sched export requests failed; no cache updated');
 const users=unwrap(rawUsers.value,['users','data','results']);
 const csv=unwrap(exportCsv.value,['sessions','data','results']);
 const candidates=[];
 for(const [label,response] of [['exportJson',exportJson],['sessionList',listJson]]){
  if(response.status!=='fulfilled')continue;
  const rows=unwrap(response.value,['sessions','data','results']);
  if(!Array.isArray(rows))continue;
  candidates.push({label,...joinVerifiedSessions(csv,rows,users)});
 }
 const usable=candidates.filter(c=>c.valid&&c.normalized?.workshopsWithLevel&&c.normalized?.workshopsWithInterests);
 const quality=c=>(c.normalized?.workshopsWithLevel||0)*4+(c.normalized?.workshopsWithInterests||0)*2+(c.normalized?.sessionsWithTools||0);
 usable.sort((a,b)=>quality(b)-quality(a));
 const best=usable[0];
 const checks=candidates.map(c=>({source:c.label,validated:c.valid,join:c.diagnostics,reason:c.reason||null,coverage:c.normalized||null}));
 if(!liveEnabled())return {validationOnly:true,validated:Boolean(best),preferredSource:best?'verifiedCsv+'+best.label:null,...best?.normalized,checks};
 if(!best)throw new Error('Public session or workshop metadata verification failed; cache was not changed. Diagnostics: '+JSON.stringify(checks));
 const roleRows=speakerExport.status==='fulfilled'?unwrap(speakerExport.value,['users','speakers','data','results']):null;
 const speakerSocialExport=enrichExportLinkedIn(best.result,roleRows);
 const publicSocial=await enrichPublicLinkedIn(best.result);
 await store().setJSON(cacheKey,best.result);
 return {validationOnly:false,preferredSource:'verifiedCsv+'+best.label,...coverage(best.result),speakerSocialExport,publicSocial,join:best.diagnostics};
}

export async function getCached(){
 if(!liveEnabled())return null;
 const result=await store().get(cacheKey,{type:'json'});
 if(!result)return null;
 return {...result,stale:Date.now()-Date.parse(result.updatedAt)>2*60*60*1000};
}
