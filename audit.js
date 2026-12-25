// This function also runs in the active tab. Keep it self-contained.
function collect(doc=document, address=location.href) {
  const all = selector => Array.from(doc.querySelectorAll(selector));
  const clean = str => (str || '').replace(/\s+/g,' ').trim();
  const meta = name => all('meta[name]').filter(m=>m.name.toLowerCase()===name).map(m=>clean(m.content));
  const resolve = value => {
    try {
      const url = new URL(value,base);
      return /^https?:$/.test(url.protocol) ? url : null;
    } catch { return null; }
  };
  const page = new URL(address);
  let base = page.href;
  const baseTag = doc.querySelector('base[href]');
  if (baseTag) base = resolve(baseTag.getAttribute('href'))?.href || base;
  const targets = new Set();
  const links = {internal:0,external:0};
  for (const el of all('a[href]')) {
    const href = el.getAttribute('href').trim();
    if (!href || href.startsWith('#')) continue;
    const url = resolve(href);
    if(url && !url.password && !url.username && !url.search && targets.size<20){
      url.hash='';
      if(url.href!==page.origin+page.pathname) targets.add(url.href);
    }
    if (url) links[url.hostname === page.hostname ? 'internal':'external']++;
  }
  const images = all('img');
  const missing = images.filter(i=>!i.hasAttribute('alt'));
  const headings = all('h1,h2,h3,h4,h5,h6').map(h=>({level:+h.tagName[1],text:clean(h.textContent).slice(0,160)}));
  const body = doc.body?.cloneNode(true);
  body?.querySelectorAll('script,style,template,noscript,svg,nav,footer,header,[hidden]').forEach(el=>el.remove());
  const copy = [];
  if(body){
    const walker = doc.createTreeWalker(body,4);
    while(walker.nextNode()) copy.push(walker.currentNode.nodeValue);
  }
  const nav = doc===document && performance.getEntriesByType('navigation')[0];
  return {
    text:clean(copy.join(' ')).slice(0,300000), targets:[...targets],
    timing:nav ? {ms:Math.round(nav.loadEventEnd),ttfb:Math.round(nav.responseStart),dom:Math.round(nav.domContentLoadedEventEnd)} : null,
    url:page.origin+page.pathname,
    title:all('title').filter(e=>e.namespaceURI==='http://www.w3.org/1999/xhtml').map(t=>clean(t.textContent)),
    description:meta('description'), viewport:meta('viewport'),
    canonical:all('link[rel~="canonical" i]').map(e=>clean(e.getAttribute('href'))).map(v=>v && resolve(v)?.href || ''),
    robots:[...meta('robots'),...meta('googlebot')].join(' '),
    lang:clean(doc.documentElement.lang), headings,links,
    images:images.length, missing:missing.length,
    samples:missing.slice(0,4).map(i=>(i.getAttribute('src')||'').split(/[?#]/)[0].split('/').pop().slice(0,80)||'Unnamed image'),
    empty:images.filter(i=>i.hasAttribute('alt')&&!clean(i.alt)).length
  };
}

function evaluate(p) {
  const checks = [];
  function add(name,pass,info,fix,weight=1) {
    checks.push({name,pass,info,fix:pass?'':fix,weight});
  }
  const one = values => values.length===1 && Boolean(values[0]);
  const details = values => values.length===1 && values[0] ? values[0].length+' characters · '+values[0].slice(0,300) : values.length+' tags found';
  const h1 = p.headings.filter(h=>h.level===1);
  const skips = p.headings.filter((h,i,a)=>i && h.level>a[i-1].level+1);
  const blocked = /(?:^|[\s,])(noindex|none)(?=$|[\s,])/i.test(p.robots);
  add('Indexing directives',!blocked,blocked?'Indexing restricted by a meta tag':'No meta noindex detected','Keep this setting for private pages. For a public landing page, review robots and Googlebot directives.',2);
  add('Page title',one(p.title),details(p.title),'Use one descriptive title that names the page and its main topic.',2);
  add('Main heading',h1.length===1 && !!h1[0].text,h1.length+' H1 elements'+(h1[0]?' · '+h1[0].text:''),'Give the page one clear main heading. Use H2 for its major sections.',2);
  add('Meta description',one(p.description),details(p.description),'Write a single, specific summary of what visitors will find.');
  add('Canonical URL',one(p.canonical),p.canonical.length===1?p.canonical[0]||'Invalid URL':p.canonical.length+' tags found','Check the preferred URL and add one valid canonical link if appropriate.');
  add('Mobile viewport',p.viewport.some(v=>/\bwidth\s*=\s*device-width\b/i.test(v)),p.viewport.join(', ')||'Missing viewport','Set width=device-width, initial-scale=1 in the viewport meta tag.');
  add('Document language',!!p.lang,p.lang||'Missing language','Set the HTML lang attribute to match the page language.');
  add('HTTPS',p.url.startsWith('https:'),p.url.split(':')[0].toUpperCase(),'Serve the page over HTTPS and update internal links.');
  add('Internal navigation',p.links.internal>0,p.links.internal+' same-host links · '+p.links.external+' external links','Link to relevant pages on the same host using descriptive anchor text.');
  if(p.images) add('Image alternatives',!p.missing,p.missing+' missing alt · '+p.empty+' blank alt · '+p.images+' total'+(p.missing?' — '+p.samples.join(', '):''),'Describe meaningful images. For decorative images use alt="". Review blank values manually.');
  if(p.headings.length) add('Heading structure',!skips.length && p.headings.every(h=>h.text),skips.length+' skipped levels · '+p.headings.filter(h=>!h.text).length+' empty headings','Fill empty headings and nest sections without skipping levels.');
  const sum = list => list.reduce((s,c)=>s+c.weight,0);
  return {checks:checks.sort((a,b)=>Number(a.pass)-Number(b.pass)),score:Math.round(100*sum(checks.filter(c=>c.pass))/sum(checks))};
}
