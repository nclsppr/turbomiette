// Measure from the start click to the first countdown frame. The engine is
// already in the garage. Use a fresh cache per cold start, then relaunch in
// the same tab. No trial tickets, results or telemetry are sent.
import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';
const [address,output,count='1']=process.argv.slice(2);
const url=new URL(address);
if(!output || !Number.isSafeInteger(Number(count)) || count<1)throw Error('Usage: measure-grid.mjs URL OUTPUT [REPEATS]');
url.searchParams.set('demo','1');
const software=!!process.env.BROWSER_QA_SOFTWARE;
const browser=await chromium.launch({
  ...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),
  args:software?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]
});
const report={revision:process.env.EXPECTED_REVISION||null,chrome:browser.version(),software,downloadMbps:25,latencyMs:50,
  quality:url.searchParams.get('quality')||'auto',viewport:{width:960,height:620},samples:[]};
try {
  for(let n=0;n<Number(count);n++)for(const id of ['breakfast','unicorn-bedroom','garage-workshop','sandbox-square','forest-picnic','christmas-garden']) {
    const page=await browser.newPage({viewport:report.viewport});
    page.setDefaultTimeout(120000);
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:report.latencyMs,
      downloadThroughput:report.downloadMbps*1e6/8,uploadThroughput:5e6/8});
    await page.goto(url.href);
    await page.locator('#sound').uncheck();
    await page.locator('#tracks [data-id="'+id+'"]').click();
    for(const cache of ['cold','warm']) {
      const row=await page.evaluate(async()=>{
        const signal=document.querySelector('#signal');
        const startedAt=performance.now();
        document.querySelector('#go').click();
        while (signal.textContent!=='3') {
          if(performance.now()-startedAt>90000 || document.querySelector('#race').hidden)
            throw Error('Grid did not load');
          await new Promise(requestAnimationFrame);
        }
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        const ms=Math.round(performance.now()-startedAt);
        const transfer=performance.getEntriesByType('resource').filter(r=>r.startTime>=startedAt)
          .reduce((sum,r)=>sum+r.transferSize,0);
        return {ms,transfer,backend:document.querySelector('#race').dataset.backend};
      });
      report.samples.push({track:id,cache,...row});
      console.log(id,cache,row.ms,'ms',row.transfer,'bytes');
      await writeFile(output,JSON.stringify(report,null,2)+'\n');
      await page.locator('#pause').click();
      await page.getByRole('button',{name:'Retour au garage'}).click();
    }
    await page.context().close();
  }
} finally { await browser.close(); }
