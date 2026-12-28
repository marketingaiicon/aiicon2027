// Format only known, recognizable section labels in Sched's sanitized plain text.
// Never interpret presenter-provided HTML as markup.
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labelPattern=[
 "Who(?:['’]s| is) it for","Who it(?:['’]s| is) for","Who should attend","Who should participate",
 "What (?:you['’]ll|you will|you can) (?:walk away with|take away|leave with|learn|need|bring|build|do)",
 "What to bring","What to expect","What will you learn","You(?:['’]ll| will) leave with",
 "Learning outcomes","Learning objectives","Key takeaways","Workshop overview","Workshop description",
 "Session overview","Session description","Prerequisites","Requirements","Tool\\(s\\)","Tools","Overview","Summary","Agenda"
].join('|').replace(/ /g,'[ \\t]+');

function repairedText(value){
 // Existing URLs and email addresses should not be modified by spacing repair.
 return value.split(/(https?:\/\/[^\s]+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,})/gi).map((part,i)=>i%2?part:part
  .replace(/([a-z0-9)\]’”]|[A-Z]{2})([.!?])(?=[A-Z][a-z]|[AI][ \t]|AI\b|LLM\b|MCP\b)/g,'$1$2 ')
  .replace(/([:;,])(?=[A-Za-z])/g,'$1 ')
  .replace(/[ \t]*([•●])[ \t]*/g,'\n$1 ')
  .replace(/([.!?:])[ \t]*(?=[*-][ \t]+)/g,'$1\n')
 ).join('');
}

function textBlocks(value){
 const lines=repairedText(value).split('\n');
 const blocks=[];let paragraph=[],list=[];
 const bullet=line=>line.trim().match(/^(?:[•●][ \t]*|[-*][ \t]+)(.+)$/);
 const flushParagraph=()=>{if(paragraph.length)blocks.push({type:'paragraph',text:paragraph.join('\n')});paragraph=[]};
 const flushList=()=>{if(list.length)blocks.push({type:'list',items:list});list=[]};
 for(let i=0;i<lines.length;i++){
  const line=lines[i].trim();
  if(!line){
   flushParagraph();
   const next=lines.slice(i+1).find(l=>l.trim());
   if(list.length&&(!next||!bullet(next)))flushList();
   continue;
  }
  const item=bullet(line);
  if(item){flushParagraph();list.push(item[1].trim());continue}
  flushList();paragraph.push(line);
 }
 flushParagraph();flushList();return blocks;
}

export function descriptionBlocks(value){
 const text=String(value??'').replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').trim();
 if(!text)return [];
 const pattern=new RegExp('(^|[.!?][ \\t]*|\\n[ \\t]*)('+labelPattern+')([ \\t]*:)?','gi');
 const blocks=[];let cursor=0;
 for(const match of text.matchAll(pattern)){
  const [whole,prefix,label,colon]=match;
  const next=text.slice(match.index+whole.length);
  // A colon, actual line break, explicit bullet, or capitalized continuation
  // confirms a heading. Do not promote ordinary prose such as "You'll leave with a..."
  if(!colon&&next.trim()&&!/^[ \t]*\n/.test(next)&&!/^[ \t]*(?:[•●]|[-*][ \t]|[A-Z])/.test(next))continue;
  blocks.push(...textBlocks(text.slice(cursor,match.index+prefix.length)));
  blocks.push({type:'heading',text:label.replace(/[ \t]+/g,' ')+(colon?':':'')});
  cursor=match.index+whole.length;
 }
 blocks.push(...textBlocks(text.slice(cursor)));
 return blocks;
}
export function formatWorkshopDescription(value){
 return descriptionBlocks(value).map(block=>block.type==='heading'
  ?'<h5 class="description-heading">'+escapeHtml(block.text)+'</h5>'
  :block.type==='list'?'<ul class="description-list">'+block.items.map(item=>'<li>'+escapeHtml(item)+'</li>').join('')+'</ul>'
  :'<p>'+escapeHtml(block.text)+'</p>').join('');
}

export function cleanDescriptionText(value,{omitLeadingSummary=false}={}){
 const blocks=descriptionBlocks(value);
 if(omitLeadingSummary&&blocks[0]?.type==='heading'&&/^(summary|overview|workshop overview|session overview):?$/i.test(blocks[0].text))blocks.shift();
 return blocks.map(block=>block.type==='list'?block.items.map(item=>'• '+item).join('\n'):block.text).join('\n\n');
}
export function descriptionListsTools(value){
 return descriptionBlocks(value).some(block=>block.type==='heading'&&/^tools?(?:\(s\))?:?$/i.test(block.text));
}
