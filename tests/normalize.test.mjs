import assert from 'node:assert/strict';
import {normalizeSched,parseCsv} from '../netlify/lib/sched-normalize.mjs';
const rows=parseCsv('Title,Start,End,Type/Track,Sub-type,Filter: Track,Filter: Interests,Filter: Tools,Published?,Secret?,Venue,Description,Speakers,Session URL\n"New workshop",2027-02-08 09:00,2027-02-08 10:30,General Admission,Workshop,Advance,"AI Assistants & Agents,Integration","Claude, Zapier",Y,N,Room A,"<p>Visible &amp; valid</p><script>nope</script>","A Person; B Person",https://aiicon2027.sched.com/event/ABC\nSecret,2027-02-08 09:00,2027-02-08 10:30,General Admission,Workshop,Beginner,,,Y,Y,Room A,,,\nUnpublished,2027-02-08 09:00,2027-02-08 10:30,ICON,Workshop,Beginner,,,N,N,Room A,,,\nVolunteer,2027-02-08 09:00,2027-02-08 10:30,Volunteer,Workshop,Beginner,,,Y,N,Room A,,,');
const result=normalizeSched(rows,[],{source:'csv'});assert.equal(result.sessions.length,1);assert.equal(result.sessions[0].level,3);assert.equal(result.sessions[0].description,'Visible & valid');assert.equal(result.sessions[0].start,540);assert.equal(result.trainers.length,2);assert.equal(result.sessions[0].url,'https://aiicon2027.sched.com/event/ABC');
const a=normalizeSched([{name:'Panel',session_start:'2027-02-09T16:00:00Z',session_end:'2027-02-09T17:00:00Z',session_type:'ICON',session_subtype:'Panel',active:'Y',secret:'N',custom_data:{Track:'Intermediate',Interests:'New Topic',Tools:'Zapier'},speakers:['p1']}],[{username:'p1',name:'A Speaker',role:'speaker',email:'private@example.com',url:'https://www.linkedin.com/in/person'}]);assert.equal(a.sessions[0].start,600);assert.equal(a.sessions[0].level,2);assert.equal(a.sessions[0].subtype,'Panel');assert(!JSON.stringify(a).includes('private@example.com'));assert.equal(a.trainers.length,1);
assert.throws(()=>normalizeSched([{...rows[0],'Secret?':''}],[],{source:'csv'}));
console.log('PASS: CSV and API field mapping, CT times, new Panel, visibility exclusion, HTML stripping, no private contact data.');

const speakers=[
 {username:'devon',name:'Divine Devon',role:'speaker',avatar:'https://avatars.sched.co/one.jpg'},
 {username:'staci',name:'Staci Williams',role:'trainer'},
 {username:'credential',name:'Jane Example, PhD',role:'presenter'},
 {username:'attendee',name:'Attendee Private',role:'attendee',about:'private bio'}
];
const coTaught=normalizeSched([{...rows[0],Speakers:'Divine Devon, Staci Williams',Description:'<h2>Overview</h2><p>First paragraph.</p><p>Second paragraph.</p><ul><li>One</li><li>Two</li></ul><script>alert(1)</script>'},{...rows[0],Title:'Another workshop',Speakers:'Jane Example, PhD'}],speakers,{source:'csv'});
assert.deepEqual(coTaught.sessions[0].speakers,['devon','staci']);
assert.deepEqual(coTaught.sessions[1].speakers,['credential']);
assert.equal(coTaught.trainers.length,3);
assert(!JSON.stringify(coTaught).includes('private bio'));
assert.equal(coTaught.sessions[0].description,'Overview\n\nFirst paragraph.\n\nSecond paragraph.\n\n• One\n\n• Two');
console.log('PASS: comma-delimited confirmed co-presenters, exact names with credentials, formatted plain-text descriptions, and attendee exclusion.');

const {preferredProfileUrl,profileIcon,shortDescription}=await import('../aiicon-schedule/trainer-profile.mjs');
const professional=normalizeSched([{...rows[0],Speakers:'A Person'}],[{username:'a',name:'A Person',role:'trainer',url:'https://example.com/',linkedin:'https://www.linkedin.com/in/a-person'}],{source:'csv'});
assert.equal(professional.trainers[0].url,'https://www.linkedin.com/in/a-person');
assert.equal(preferredProfileUrl('https://example.com/','https://www.linkedin.com/in/name'),'https://www.linkedin.com/in/name');
assert.equal(preferredProfileUrl('javascript:alert(1)','https://example.com/'),'https://example.com/');
assert.equal(preferredProfileUrl('https://linkedin.com.evil.example/','https://linkedin.com/in/real'),'https://linkedin.com/in/real');
assert.equal(preferredProfileUrl('https://user:pass@example.com/'),'');
const icon=profileIcon({name:'A & B',url:'https://example.com/',linkedin:'https://www.linkedin.com/in/a-person'});
assert.equal((icon.match(/<a /g)||[]).length,1);assert.match(icon,/is-linkedin/);assert.match(icon,/A &amp; B on LinkedIn/);assert(!icon.includes('example.com'));
assert.match(profileIcon({name:'A Person',url:'https://example.com/'}),/<svg/);
assert.equal(profileIcon({name:'A Person',url:'javascript:alert(1)'}),'');
assert.equal(shortDescription('A short description.'),'A short description.');
const excerpt=shortDescription('A workshop description. '.repeat(20));assert(excerpt.length<=240);assert(excerpt.startsWith('A workshop description.'));
const words=shortDescription('A longer description without punctuation '.repeat(20));assert(words.length<=241);assert(words.endsWith('…'));
console.log('PASS: one professional icon, LinkedIn priority, secure website fallback, escaped label, missing URL and compact session excerpts.');

const {linkedinProfileUrl,publicDirectoryUsernames,extractPublicLinkedIn,enrichPublicLinkedIn,enrichExportLinkedIn}=await import('../netlify/lib/sched-public-social.mjs');
const publicProfile=(name,link)=>`<div class="user-profile__container"><h2 class="user-profile__name">${name}</h2><div id="user-profile__social" class="user-profile__social"><h3>Find me on</h3><div class="user-profile__social-grid"><div class="social-profile facebook"><a href="https://facebook.com/example">Facebook</a></div><div class="social-profile linkedin"><a target="_blank" href="${link}"><img alt="LinkedIn">LinkedIn</a></div></div></div></div><p><a href="https://www.linkedin.com/in/other">Bio link</a></p>`;
const known='https://www.linkedin.com/in/test-speaker/';
assert.equal(extractPublicLinkedIn(publicProfile('Test Speaker',known),'Test Speaker'),known);
assert.equal(extractPublicLinkedIn(publicProfile('Test &amp; Speaker',known),'Test & Speaker'),known);
assert.equal(extractPublicLinkedIn(publicProfile('Another Speaker',known),'Test Speaker'),'');
assert.equal(extractPublicLinkedIn(publicProfile('Test Speaker','https://linkedin.com.evil.example/in/person'),'Test Speaker'),'');
assert.equal(extractPublicLinkedIn(publicProfile('Test Speaker','https://user:pass@linkedin.com/in/person'),'Test Speaker'),'');
assert.equal(extractPublicLinkedIn(publicProfile('Test Speaker','https://linkedin.com/feed/'),'Test Speaker'),'');
assert.equal(extractPublicLinkedIn(publicProfile('Test Speaker',known).replace('class="social-profile linkedin"','class="social-profile other"'),'Test Speaker'),'');
assert.equal(extractPublicLinkedIn('<script>'+publicProfile('Test Speaker',known)+'</script>','Test Speaker'),'');
assert.equal(extractPublicLinkedIn(publicProfile('Test Speaker',known).replace('</a></div></div></div>','</a><a href="https://www.linkedin.com/in/other/">Other</a></div></div></div>'),'Test Speaker'),'');
assert.equal(linkedinProfileUrl(known+'?trk=public#other'),known);
assert.deepEqual([...publicDirectoryUsernames('<a href="speaker/speaker.1">Public</a><a href="/speaker/other">Second</a><a href="https://evil.example/speaker/secret">Bad</a>')],['speaker.1','other']);
const publicData={sessions:[{published:true,secret:false,access:'General Admission',speakers:['speaker.1','speaker.2','removed','timeout']},{published:true,secret:true,access:'ICON',speakers:['hidden']},{published:true,secret:false,access:'Volunteer',speakers:['volunteer']}],trainers:[{id:'speaker.1',name:'Test Speaker',url:'https://example.com/'},{id:'speaker.2',name:'Website Only',url:'https://valid.example/'},{id:'removed',name:'Removed',url:''},{id:'timeout',name:'Unavailable',url:'https://fallback.example/'},{id:'hidden',name:'Hidden',url:''},{id:'volunteer',name:'Volunteer',url:''}]};
const calls=[];
const diagnostic=await enrichPublicLinkedIn(publicData,{fetcher:async(url,options)=>{
 calls.push(url);assert.equal(options.credentials,'omit');assert.equal(options.redirect,'manual');assert(!options.headers.Authorization);
 if(url.endsWith('/directory/speakers'))return new Response('<a href="speaker/speaker.1">Public</a><a href="/speaker/speaker.2">Second</a><a href="/speaker/timeout">Third</a><a href="/speaker/hidden">Hidden</a>',{headers:{'content-type':'text/html'}});
 if(url.endsWith('/speaker/timeout'))throw Error('network unavailable');
 const body=url.endsWith('/speaker/speaker.1')?publicProfile('Test Speaker',known):publicProfile('Website Only','').replace('class="social-profile linkedin"','class="social-profile other"');
 return new Response(body,{headers:{'content-type':'text/html'}});
}});
assert.equal(diagnostic.linkedinFound,1);assert.equal(diagnostic.directoryMatched,3);assert.equal(diagnostic.profilesUnavailable,1);
assert.equal(publicData.trainers[0].url,known);assert.equal(publicData.trainers[1].url,'https://valid.example/');assert.equal(publicData.trainers[3].url,'https://fallback.example/');
assert(!calls.some(url=>/\/(hidden|removed|volunteer)$/.test(url)));
console.log('PASS: public LinkedIn only for matched listed public-session speakers, verified identity, HTTPS profile URL, website fallback and failure isolation.');

const roleData={sessions:[{published:true,secret:false,access:'ICON',speakers:['speaker1','speaker2','speaker3','speaker4']},{published:false,secret:true,access:'ICON',speakers:['hidden']}],trainers:[{id:'speaker1',name:'First Person',url:'https://website.example/'},{id:'speaker2',name:'Second Person',url:''},{id:'speaker3',name:'Third Person',url:''},{id:'speaker4',name:'Fourth Person',url:''},{id:'hidden',name:'Hidden User',url:''}]};
const roleResult=enrichExportLinkedIn(roleData,[{username:'speaker1',name:'First Person',privacy_mode:'0',linkedin_url:known},{username:'speaker2',name:'Wrong Name',linkedin:known},{username:'speaker3',name:'Third Person',privacy_mode:'1',social_profiles:{linkedin:{url:known}}},{username:'speaker4',name:'Fourth Person',about:known},{username:'hidden',name:'Hidden User',linkedin:known}]);
assert.equal(roleResult.linkedinFound,2);assert.equal(roleResult.linkedinApplied,1);assert.equal(roleResult.privacyUnverified,1);assert.equal(roleResult.matched,3);assert.equal(roleData.trainers[0].url,known);assert.equal(roleData.trainers[1].url,'');assert.equal(roleData.trainers[2].url,'');assert.equal(roleData.trainers[3].url,'');assert.equal(roleData.trainers[4].url,'');
const directoryBlocked=await enrichPublicLinkedIn(publicData,{fetcher:async()=>new Response('Forbidden',{status:403,headers:{'content-type':'text/html'}})});
assert.equal(directoryBlocked.directoryStatus,403);assert.equal(directoryBlocked.directoryOutcome,'http_403');assert.equal(directoryBlocked.profilesChecked,0);
const directoryRedirect=await enrichPublicLinkedIn(publicData,{fetcher:async()=>new Response(null,{status:302,headers:{location:'https://aiicon2027.sched.com/login'}})});
assert.equal(directoryRedirect.directoryStatus,302);assert.equal(directoryRedirect.directoryOutcome,'redirect');assert.equal(directoryRedirect.profilesChecked,0);
console.log('PASS: optional role export uses exact verified identities and explicit LinkedIn fields; denied/redirected public pages are not followed.');
