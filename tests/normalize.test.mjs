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

const {publicProfileUrl,profileIcon,shortDescription}=await import('../aiicon-schedule/trainer-profile.mjs');
const withUrl=normalizeSched([{...rows[0],Speakers:'A Person'}],[{username:'a',name:'A Person',role:'trainer',url:'https://example.com/',linkedin:'https://www.linkedin.com/in/a-person'}],{source:'csv'});
assert.equal(withUrl.trainers[0].url,'https://example.com/');
const withoutUrl=normalizeSched([{...rows[0],Speakers:'A Person'}],[{username:'a',name:'A Person',role:'trainer',linkedin:'https://www.linkedin.com/in/a-person'}],{source:'csv'});
assert.equal(withoutUrl.trainers[0].url,'');
assert.equal(publicProfileUrl('https://www.linkedin.com/in/name'),'https://www.linkedin.com/in/name');
assert.equal(publicProfileUrl('javascript:alert(1)'),'');
assert.equal(publicProfileUrl('https://user:pass@example.com/'),'');
const icon=profileIcon({name:'A & B',url:'https://example.com/?a=1&b=2',linkedin:'https://www.linkedin.com/in/a-person'});
assert.equal((icon.match(/<a /g)||[]).length,1);
assert.match(icon,/href="https:\/\/example.com\/\?a=1&amp;b=2"/);
assert.match(icon,/target="_blank"/);
assert.match(icon,/rel="noopener noreferrer"/);
assert.match(icon,/A &amp; B/);
assert.match(icon,/opens in a new tab/);
assert.match(icon,/<svg/);
assert(!icon.includes('linkedin'));
assert.match(profileIcon({name:'A Person',url:'https://www.linkedin.com/in/name'}),/class="trainer-profile-icon"/);
assert.equal(profileIcon({name:'A Person',linkedin:'https://www.linkedin.com/in/name'}),'');
assert.equal(profileIcon({name:'A Person',url:'javascript:alert(1)'}),'');
assert.equal(shortDescription('A short description.'),'A short description.');
const excerpt=shortDescription('A workshop description. '.repeat(20));assert(excerpt.length<=240);assert(excerpt.startsWith('A workshop description.'));
const words=shortDescription('A longer description without punctuation '.repeat(20));assert(words.length<=241);assert(words.endsWith('…'));
console.log('PASS: only Sched URL, generic external-link icon, new-tab safety, escaped label and URL, no social fallback, missing URL, compact session excerpts.');

const {descriptionBlocks,formatWorkshopDescription,cleanDescriptionText,descriptionListsTools}=await import('../aiicon-schedule/session-description.mjs');
const flattened="Intro.Who It's ForBusiness owners.What You'll Walk Away With- A plan.- Your own tool.What You'll NeedYour laptop.Tool(s):ChatGPT";
assert.deepEqual(descriptionBlocks(flattened),[
 {type:'paragraph',text:'Intro.'},
 {type:'heading',text:"Who It's For"},
 {type:'paragraph',text:'Business owners.'},
 {type:'heading',text:"What You'll Walk Away With"},
 {type:'list',items:['A plan.','Your own tool.']},
 {type:'heading',text:"What You'll Need"},
 {type:'paragraph',text:'Your laptop.'},
 {type:'heading',text:'Tool(s):'},
 {type:'paragraph',text:'ChatGPT'}
]);
assert.equal(formatWorkshopDescription("Who's it for:Anyone. Bring your laptop."),'<h5 class="description-heading">Who&#39;s it for:</h5><p>Anyone. Bring your laptop.</p>');
assert.equal(cleanDescriptionText('SUMMARYIn this session, you will learn. LEARNING OUTCOMESIn this session, participants will:● Learn things.● Make things.',{omitLeadingSummary:true}),'In this session, you will learn.\n\nLEARNING OUTCOMES\n\nIn this session, participants will:\n\n• Learn things.\n• Make things.');
assert.equal(cleanDescriptionText("You'll leave with a reusable plan. It includes tools."),"You'll leave with a reusable plan. It includes tools.");
assert.equal(cleanDescriptionText('A first sentence.Next is a second,connected sentence.'),'A first sentence. Next is a second, connected sentence.');
assert.equal(cleanDescriptionText('See https://example.com/a,b for more.'),'See https://example.com/a,b for more.');
assert.equal(cleanDescriptionText('Use AI.AI can help.'),'Use AI. AI can help.');
assert.equal(descriptionListsTools(flattened),true);
assert.equal(descriptionListsTools('You will learn to use tools.'),false);
assert(!formatWorkshopDescription("Overview:<img src=x onerror=alert(1)>").includes('<img'));
assert.match(formatWorkshopDescription("Overview:<img src=x onerror=alert(1)>"),/&lt;img/);
console.log('PASS: recognizable section labels, restored spacing, explicit bullet lists, cleaner trainer excerpts, no accidental HTML rendering or URL alteration.');

const {cardMatches}=await import('../aiicon-schedule/session-card.mjs');
const reasons=['matches your beginner level','your #1: finding clients and growing sales','your #2: building apps with ai','your #3: marketing and brand content','included with your ICON access','uses ChatGPT, Gemini / Google Workspace, Claude'];
const original=[...reasons];
assert.deepEqual(cardMatches(reasons,[{label:'Building apps with AI'},{label:'Finding clients and growing sales'},{label:'Marketing and brand content'}]),{fit:['Matches your beginner level','Finding clients and growing sales','Building apps with AI'],uses:'ChatGPT, Gemini / Google Workspace, Claude'});
assert.deepEqual(reasons,original);
assert.deepEqual(cardMatches(['uses Claude']),{fit:[],uses:'Claude'});
assert.equal(cleanDescriptionText('A new tool.A new resource. I can use it.'),'A new tool. A new resource. I can use it.');
console.log('PASS: no internal interest ranks, at most three checkmarked reasons, canonical interest labels and separate tools, no change to scoring.');
