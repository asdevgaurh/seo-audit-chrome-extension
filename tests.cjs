const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launchPersistentContext('',{
    ignoreDefaultArgs:['--disable-extensions'], channel:'chromium', executablePath:process.env.CHROME_PATH,
    args:['--disable-extensions-except='+__dirname,'--load-extension='+__dirname]
  });
  try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('file://'+__dirname+'/index.html');
    await page.click('#demo');
    assert.equal(await page.innerText('#summary'),'4 to review · 7 passed');
    await page.pdf({path:process.env.REPORT||'/tmp/demo2.pdf',format:'A4',printBackground:true});
    await page.click('#back');
    const source='<html lang="en"><title>Studio</title><meta name="description" content="Oak studio"><link rel="canonical" href="/"><meta name="viewport" content="width=device-width"><h1>Work</h1><a href="/p">Products</a><img alt="">';
    await page.click('#paste');
    await page.fill('#url','https://example.org');
    await page.fill('#html',source);
    await page.click('#run');
    assert.equal(await page.innerText('#score'),'100');
    await page.click('#back');
    await page.fill('#html',source+'<meta name="robots" content="NOINDEX, follow"><h3>Test</h3><img><script>window.hacked=true</script>');
    await page.click('#run');
    assert.equal(await page.innerText('#summary'),'3 to review · 8 passed');
    assert.equal(await page.evaluate(()=>window.hacked),undefined);
    await page.setViewportSize({width:360,height:800});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=360));
    assert.deepEqual(errors,[]);
    console.log('HTML, scoring, PDF and mobile checks passed');
    await page.click('#back');
    await page.click('#direct');
    await page.route('https://fixture.test/**',r=>{
      const route=new URL(r.request().url()).pathname;
      return r.fulfill({status:route==='/missing'?404:200,headers:{'access-control-allow-origin':'*'},contentType:'text/html',
        body:'<h1>Local SEO local SEO</h1><a href="/missing"></a><a href="/ok"></a><a href="/missing#here"></a>'});
    });
    await page.fill('#url','https://fixture.test/');
    await page.fill('#keyword','local seo');
    await page.click('#run');
    await page.waitForSelector('#report',{timeout:3000});
    assert.match(await page.innerText('#content'),/2 matches · 50.00%/);
    await page.click('#probe');
    await page.waitForSelector('#results div',{timeout:3000});
    assert.match(await page.innerText('#status'),/1 broken · 1 OK/);
    console.log('URL, keyword and destination checks passed');
    // Exercise the click handler with a real DOM and mocked Chrome APIs.
    const vm=require('node:vm'),fs=require('node:fs');
    const read=name=>fs.readFileSync(__dirname+'/'+name,'utf8');
    const store={};
    let click,opened;
    const context=vm.createContext({
      crypto:require('node:crypto').webcrypto,
      importScripts:name=>vm.runInContext(read(name),context),
      chrome:{
        action:{onClicked:{addListener:fn=>click=fn}},
        storage:{session:{set:async obj=>Object.assign(store,obj),remove:async key=>delete store[key]}},
        runtime:{getURL:path=>path},
        tabs:{create:async ({url})=>opened=url},
        scripting:{executeScript:async ({func})=>[{result:await page.evaluate('('+func.toString()+')()')}]}
      }
    });
    vm.runInContext(read('worker.js'),context);
    await page.route('https://example.org/**',r=>r.fulfill({contentType:'text/html',body:source}));
    await page.goto('https://example.org/');
    await click({id:1,url:page.url()});
    const snapshot=store[opened.split('#')[1]];
    assert.equal(snapshot.title[0],'Studio');
    assert.equal(snapshot.links.internal,1);
    assert.equal(snapshot.canonical[0],'https://example.org/');
    await click({id:2,url:'chrome://settings'});
    assert.equal(opened,'index.html#error');
    console.log('Worker simulation and live DOM checks passed');
    if(process.env.STANDALONE) return;
    const worker=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker',{timeout:5000});
    await page.route('https://example.org/**',r=>r.fulfill({contentType:'text/html',body:source}));
    await page.goto('https://example.org/');
    const result=await browser.newPage();
    await result.goto(worker.url().replace('worker.js','index.html'));
    const data=await page.evaluate(require('fs').readFileSync(__dirname+'/audit.js','utf8')+';collect()');
    await worker.evaluate(async data=>chrome.storage.session.set({test:data}),data);
    await result.goto(result.url()+'#test');
    await result.reload();
    await result.waitForSelector('#report',{timeout:3000});
    assert.equal(await result.innerText('#score'),'100');
    console.log('Extension worker, DOM extraction and report transfer passed');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
