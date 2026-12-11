// Run against local Vite servers to compare the production renderer at matched
// Core poses. Each course starts in a fresh Chrome process with a cold cache.
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
import {mkdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const [candidate, output, baseline] = process.argv.slice(2);
if (!candidate || !output) throw new Error('Usage: node scripts/qualify-scenery.mjs CANDIDATE_VITE_URL OUTPUT [BASELINE_VITE_URL]');
const destination = resolve(output);
await mkdir(destination, {recursive: true});
const house = ['breakfast', 'unicorn-bedroom', 'garage-workshop'];
const promenade = ['sandbox-square', 'forest-picnic', 'christmas-garden'];
const runs = baseline ? [['baseline', baseline, house], ['candidate', candidate, house.concat(promenade)]] : [['candidate', candidate, house.concat(promenade)]];
const result = {viewport: [960,620], entries: [], seed:42, simulationHz:60, notes: 'Fixed-step demonstration, local Vite, 180 requestAnimationFrame intervals per camera in a fresh browser process per course and quality profile. Total Chrome RSS can double-count shared pages.'};

for (const quality of ['low','auto']) {
    for (const [label, url, tracks] of runs) {
        for (const track of tracks) {
            const browser = await chromium.launch({channel: 'chrome'});
            try {
                const cdp = await browser.newBrowserCDPSession();
                const page = await browser.newPage({viewport: {width:960,height:620},deviceScaleFactor:1});
                const errors = [];
                page.on('pageerror', error => errors.push(error.message));
                page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname); });
                await page.route('**/scenery-fixture.html*', route => route.fulfill({contentType: 'text/html',
                    body: '<style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>'}));
                await page.goto(new URL('scenery-fixture.html?quality='+quality, url).href);
                const measures = await page.evaluate(async track => {
                    const began = performance.now(), aspect = 960/620;
                    const [{createEngine}, {makeRaceRenderer}, bytes] = await Promise.all([
                        import('/src/engine.js'),import('/src/scene.js'),fetch('/runtime/race.wasm')]);
                    const [engine, view] = await Promise.all([createEngine(bytes),makeRaceRenderer(document.querySelector('canvas'))]);
                    function restart() { engine.start({track,mode:'championship',driver:'lola',difficulty:'picnic',seed:42}); }
                    const step = dt => engine.step(dt, {}, aspect, false, true);
                    restart(); await view.load(step(0));
                    view.draw(step(0),0,false,{});
                    const nextFrame = () => new Promise(requestAnimationFrame);
                    await nextFrame(); await nextFrame();
                    window.measureCamera = async (mode, animate) => {
                        await view.setCamera(mode); restart();
                        for (let i=0; i<240; i++) step(1/60);
                        const state = step(1/60);
                        view.draw(state,1/60,false,{});
                        await nextFrame(); await nextFrame();
                        if (!animate) return {pose:[state.racers[0].x,state.racers[0].y,state.racers[0].heading]};
                        const intervals = [];
                        let last = await nextFrame();
                        for (let i=0; i<180; i++) {
                            const now = await nextFrame(); intervals.push(now-last); last = now;
                            view.draw(step(1/60),1/60,false,{});
                        }
                        intervals.sort((a,b) => a-b);
                        return {p95ms: +intervals[171].toFixed(2), medianMs: +intervals[90].toFixed(2), frames:intervals.length};
                    };
                    return {backend:view.backend,coldMs:Math.round(performance.now()-began)};
                }, track);
                for (const mode of ['overhead','cockpit']) {
                    measures[mode] = await page.evaluate(mode => window.measureCamera(mode,false), mode);
                    await page.screenshot({path:resolve(destination,[label,quality,track,mode].join('-')+'.jpg'),type:'jpeg',quality:86});
                    Object.assign(measures[mode], await page.evaluate(mode => window.measureCamera(mode,true), mode));
                }
                if (process.platform === 'darwin') {
                    const {processInfo} = await cdp.send('SystemInfo.getProcessInfo');
                    const rss = execFileSync('ps',['-o','rss=','-p',processInfo.map(p=>p.id).join(',')],{encoding:'utf8'}).trim().split(/\s+/).map(Number);
                    measures.sampledTotalRssMiB = Math.round(rss.reduce((a,b)=>a+b,0)/1024);
                }
                result.entries.push({label,quality,track,browser:browser.version(),...measures,errors});
                await writeFile(resolve(destination,'report.json'),JSON.stringify(result,null,2)+'\n');
                if (errors.length) throw Error(errors.join('\n'));
                console.log(label,quality,track,measures.coldMs,measures.overhead.p95ms,measures.cockpit.p95ms);
            } finally { await browser.close(); }
        }
    }
}
