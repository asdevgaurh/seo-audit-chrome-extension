const byId = id=>document.getElementById(id);
function append(parent,tag,value,cls='') {
  const node=document.createElement(tag);
  node.textContent=value;
  node.className=cls;
  parent.append(node);
  return node;
}
function show(page,mode) {
  const {checks,score}=evaluate(page);
  const count=checks.filter(c=>!c.pass).length;
  byId('error').textContent='';
  byId('intro').hidden=true;
  byId('report').hidden=false;
  byId('mode').textContent=mode+' · '+new Date().toLocaleDateString('en-GB');
  byId('site').textContent=page.url;
  byId('score').textContent=score;
  byId('summary').textContent=count+' to review · '+(checks.length-count)+' passed';
  const metrics=byId('metrics'),list=byId('list'),outline=byId('outline');
  for(const el of [metrics,list,outline]) el.replaceChildren();
  for(const [title,n] of [['Headings',page.headings.length],['Images',page.images],['Internal links',page.links.internal],['External links',page.links.external]]) {
    const box=append(metrics,'div','');
    append(box,'strong',n);
    append(box,'span',title);
  }
  for(const c of checks) {
    const card=append(list,'article','','check'+(c.pass?' pass':' issue'));
    const row=append(card,'div','','row');
    append(row,'strong',c.name);
    append(row,'span',c.pass?'Passed':'Review',c.pass?'':'review');
    append(card,'div',c.info);
    if(c.fix) append(card,'p',c.fix);
  }
  if(!page.headings.length) outline.textContent='No headings found.';
  for(const h of page.headings) append(outline,'div','H'+h.level+'  ·  '+(h.text||'(empty)'));
  extras(page,mode,checks);
  window.scrollTo(0,0);
}
const extension=location.protocol==='chrome-extension:';
let current;
if(extension) byId('env').textContent='Chrome · 2.1';
function switchMode(source){
  byId('source').hidden=!source;
  byId('html').required=source;
  byId('paste').setAttribute('aria-pressed',String(source));
  byId('direct').setAttribute('aria-pressed',String(!source));
  byId('error').textContent='';
  byId('help').textContent=source?'HTML stays in your browser. The URL resolves relative links.':
    extension?'Allow the requested website when prompted. For a rendered audit, open the site and click the extension icon.':
    'Your browser requests this page directly. If the site blocks cross-origin access, choose HTML source or open the site and click the extension icon.';
}
switchMode(false);
byId('direct').onclick=()=>switchMode(false);
byId('paste').onclick=()=>switchMode(true);
function words(text){
  return text.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu)||[];
}
function analyse(text,term){
  const tokens=words(text),phrase=words(term),freq=new Map();
  let hits=0;
  tokens.forEach((word,i)=>{
    if(word.length>2) freq.set(word,(freq.get(word)||0)+1);
    if(phrase.length && phrase.every((part,j)=>tokens[i+j]===part)) hits++;
  });
  const top=[...freq].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([w,n])=>w+' × '+n).join(' · ');
  return {total:tokens.length,top,hits,density:tokens.length?(100*hits/tokens.length).toFixed(2)+'%':'—'};
}
function extras(page,mode,checks){
  current=page;
  byId('phrase').value=byId('keyword').value;
  byId('phrase').oninput=()=>{
    byId('keyword').value=byId('phrase').value;
    renderContent(page);
  };
  for(const id of ['plan','timing','content','results']) byId(id).replaceChildren();
  const fixes=checks.filter(c=>!c.pass).slice(0,3);
  if(!fixes.length) append(byId('plan'),'div','All applicable checks passed. Review the content and links manually.');
  fixes.forEach((c,i)=>append(byId('plan'),'div',(i+1)+'. '+c.name+' — '+c.fix));
  const t=page.timing, box=byId('timing');
  if(t && 'dom' in t){
    append(box,'strong',t.ms?t.ms+' ms · page load':'Page still loading');
    append(box,'div','First byte '+t.ttfb+' ms · DOM ready '+t.dom+' ms');
    append(box,'div','One browser navigation, including any cache effects.');
  }else if(t){
    append(box,'strong',t.ms+' ms · HTML fetch');
    append(box,'div',Math.ceil(t.size/1024)+' KB · HTML only');
    append(box,'div','Excludes rendering, images and scripts.');
  }else append(box,'div','No timing data for saved HTML or examples. Use a URL audit or scan a loaded tab.');
  renderContent(page);
  const demo=mode==='SAMPLE REPORT';
  byId('probe').hidden=demo || !page.targets.length;
  byId('probe').disabled=false;
  byId('status').textContent=demo?'Sample only. No external requests were sent.':page.targets.length?
    'Optional · Send HEAD requests to '+page.targets.length+' distinct destinations (up to 20). Check only links you have permission to test. Query strings are skipped.':'No eligible links found.';
}
function renderContent(page){
  byId('content').replaceChildren();
  const term=byId('keyword').value.trim(),stats=analyse(page.text,term);
  const content=byId('content');
  append(content,'strong',stats.total+' words');
  if(words(term).length) append(content,'div','“'+term+'” · '+stats.hits+' matches · '+stats.density+' of word count');
  append(content,'div',stats.top?'Frequent terms · '+stats.top:'No frequent terms found.');
}
class AuditError extends Error {}
async function readPage(url){
  const origin=new URL(url).origin+'/*';
  const grant={origins:[origin]};
  let granted=false;
  try {
    if(extension){
      try { granted=await chrome.permissions.request(grant); }
      catch { throw new AuditError('Chrome could not request site access. Open the page and click the extension icon.'); }
      if(!granted) throw new AuditError('Access was not granted. Open the site in Chrome and click the extension icon instead.');
    }
    const start=performance.now();
    const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
    if(!response.ok) throw new AuditError('HTTP '+response.status+'. Open the working page in Chrome and scan the loaded tab.');
    if(!/text\/html|application\/xhtml\+xml/i.test(response.headers.get('content-type'))) throw new AuditError('This address returned a non-HTML document. Use a web page URL.');
    const reader=response.body.getReader(),parts=[];
    let size=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done) break;
      size+=value.length;
      if(size>3000000){await reader.cancel();throw new AuditError('HTML exceeds 3 MB. Scan the loaded tab with the extension.');}
      parts.push(value);
    }
    const html=await new Blob(parts).text();
    return {html,url:response.url,size,ms:Math.round(performance.now()-start)};
  }finally{
    if(granted) await chrome.permissions.remove(grant).catch(()=>false);
  }
}
function scan(url,html,mode,timing){
  if(!/<[a-z][^>]*>/i.test(html)) throw Error();
  const doc=new DOMParser().parseFromString(html,'text/html');
  const page=collect(doc,url);
  page.timing=timing;
  show(page,mode);
}
byId('form').onsubmit=async e=>{
  e.preventDefault();
  const direct=byId('source').hidden;
  const button=byId('run');
  byId('error').textContent='';
  try{
    const raw=byId('url').value.trim();
    let url;
    try{url=new URL(raw.includes('://')?raw:'https://'+raw);}
    catch{throw new AuditError('Check the website address. Example: https://example.org/');}
    if(!/^https?:$/.test(url.protocol)||url.username||url.password) throw new AuditError('Use an HTTP or HTTPS page without login details.');
    url.hash='';
    if(!direct) return scan(url.href,byId('html').value,'HTML SNAPSHOT');
    for(const el of byId('form').elements) el.disabled=true;
    button.textContent='Reading page…';
    const data=await readPage(url.href);
    scan(data.url,data.html,'URL AUDIT',{size:data.size,ms:data.ms});
  }catch(error){
    byId('error').textContent=error instanceof AuditError?error.message:
      error.name==='TimeoutError'?'The page took longer than 20 seconds. Scan the loaded tab instead.':
      direct?'The browser could not read this page. Possible causes include a redirect, connection failure or site restrictions. Open the final URL in Chrome and click the extension icon.':'Check the URL and paste valid HTML.';
  }finally{
    for(const el of byId('form').elements) el.disabled=false;
    button.textContent='Run audit →';
  }
};
byId('file').onchange=async e=>{
  const file=e.target.files[0];
  if(file) byId('html').value=await file.text();
};
byId('demo').onclick=()=>scan('https://example.com/studio','<html lang="en"><title>Studio | Oak</title><meta name="viewport" content="width=device-width"><h1>Oak Studio</h1><p>Our design studio builds websites for local brands. Explore our design work and meet the studio team.</p><h3>Work</h3><img src="design.jpg"><a href="/about">Team</a><a href="https://example.org">Partners</a>','SAMPLE REPORT');
byId('back').onclick=()=>{current=null;byId('intro').hidden=false;byId('report').hidden=true;};
byId('print').onclick=()=>window.print();
async function probe(url){
  try{
    const r=await fetch(url,{method:'HEAD',redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000)});
    return r.status;
  }catch{return 0;}
}
async function batch(urls){
  const codes=[];
  for(let i=0;i<urls.length;i+=4) codes.push(...await Promise.all(urls.slice(i,i+4).map(probe)));
  return codes;
}
byId('probe').onclick=async()=>{
  const page=current,urls=page.targets;
  byId('probe').disabled=true;
  byId('status').textContent='Checking destinations…';
  let codes;
  try{codes=await batch(urls);}
  catch{codes=urls.map(()=>0);}
  if(page!==current) return;
  let broken=0,ok=0;
  codes.forEach((n,i)=>{
    let label='Unverified';
    if(n===404||n===410){broken++;label='Broken';}
    else if(n>=200&&n<300){ok++;label='OK';}
    else if(n>=300&&n<400) label='Redirect';
    append(byId('results'),'div',label+' · '+(n||'No readable status')+' · '+urls[i]);
  });
  byId('status').textContent=broken+' broken · '+ok+' OK · '+(urls.length-broken-ok)+' redirects or unverified. Confirm flagged URLs manually.';
  byId('probe').hidden=true;
};
async function loadScan(){
  const key=location.hash.slice(1);
  if(!key||location.protocol!=='chrome-extension:') return;
  const page=(await chrome.storage.session.get(key))[key];
  if(!page) {byId('error').textContent='Open a regular website and click the extension again. Restricted pages cannot be scanned.';return;}
  await chrome.storage.session.remove(key);
  history.replaceState(null,'',location.pathname);
  show(page,'LIVE PAGE');
}
loadScan();
