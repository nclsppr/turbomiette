// Run against local Vite servers to compare the production renderer at matched
// Core poses. Each course starts in a fresh Chrome process with a cold cache.
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
import {mkdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const args = process.argv.slice(2);
const [candidate, output, baseline] = args.filter(arg => !arg.startsWith('--'));
const hairpin = args.includes('--ice-hairpin');
const coldTrials = args.includes('--cold');
if (!candidate || !output || (coldTrials && (!baseline || hairpin))) {
    throw new Error('Usage: node scripts/qualify-scenery.mjs CANDIDATE_VITE_URL OUTPUT [BASELINE_VITE_URL] [--cold|--ice-hairpin]');
}
const destination = resolve(output);
await mkdir(destination, {recursive: true});
const house = ['breakfast', 'unicorn-bedroom', 'garage-workshop'];
const promenade = ['sandbox-square', 'forest-picnic', 'christmas-garden'];
const candidateTracks = hairpin ? ['christmas-garden'] : house.concat(promenade);
const builds = [['candidate', candidate, candidateTracks]];
if (baseline && !hairpin) builds.unshift(['baseline', baseline, house]);

function* trials() {
    if (coldTrials) {
        for (let repeat = 1; repeat <= 5; repeat++) {
            const order = repeat % 2 ? builds : [...builds].reverse();
            for (const quality of ['low', 'auto']) {
                for (const track of house) {
                    for (const [label, url] of order) yield {label, url, track, quality, repeat};
                }
            }
        }
        return;
    }
    for (const quality of ['low', 'auto']) {
        for (const [label, url, tracks] of builds) {
            for (const track of tracks) yield {label, url, track, quality};
        }
    }
}

const result = {viewport: [960, 620], entries: [], seed:42, simulationHz:60,
    notes: 'Local Vite, one new Chrome process per trial. Summed process RSS can double-count shared pages. Frame p95 uses 180 animation intervals per camera.'};

for (const {label, url, track, quality, repeat} of trials()) {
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
        const measures = await page.evaluate(async ({track, hairpin}) => {
            const began = performance.now(), aspect = 960/620;
            const [{createEngine}, {makeRaceRenderer}, bytes] = await Promise.all([
                import('/src/engine.js'),import('/src/scene.js'),fetch('/runtime/race.wasm')]);
            const [engine, view] = await Promise.all([createEngine(bytes),makeRaceRenderer(document.querySelector('canvas'))]);
            function restart() { engine.start({track,mode:hairpin ? 'timeTrial' : 'championship',driver:'lola',difficulty:'picnic',seed:42}); }
            const step = dt => engine.step(dt, {}, aspect, false, true);
            restart(); await view.load(step(0));
            view.draw(step(0),0,false,{});
            const nextFrame = () => new Promise(requestAnimationFrame);
            await nextFrame(); await nextFrame();
            window.measureCamera = async (mode, animate) => {
                await view.setCamera(mode); restart();
                let state;
                if (hairpin) {
                    // Follow the course to the fir, then steer into its icy inside line.
                    for (let i = 0; i < 635; i++) step(1/60);
                    for (let i = 0; i < 35; i++) state = engine.step(1/60, {steering:0.4}, aspect, false, false);
                } else {
                    for (let i = 0; i <= 240; i++) state = step(1/60);
                }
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
        }, {track, hairpin});
        if (coldTrials) {
            await page.evaluate(() => window.measureCamera('cockpit', false));
        } else {
            for (const mode of ['overhead','cockpit']) {
                measures[mode] = await page.evaluate(mode => window.measureCamera(mode,false), mode);
                await page.screenshot({path:resolve(destination,[label,quality,track,mode].join('-')+'.jpg'),type:'jpeg',quality:86});
                Object.assign(measures[mode], await page.evaluate(mode => window.measureCamera(mode,true), mode));
            }
        }
        if (process.platform === 'darwin') {
            const {processInfo} = await cdp.send('SystemInfo.getProcessInfo');
            const rss = execFileSync('ps',['-o','rss=','-p',processInfo.map(p=>p.id).join(',')],{encoding:'utf8'}).trim().split(/\s+/).map(Number);
            measures.sampledTotalRssMiB = Math.round(rss.reduce((a,b)=>a+b,0)/1024);
        }
        result.entries.push({label,quality,track,repeat,browser:browser.version(),...measures,errors});
        await writeFile(resolve(destination,'report.json'),JSON.stringify(result,null,2)+'\n');
        if (errors.length) throw Error(errors.join('\n'));
        console.log(label,quality,track,measures.coldMs,measures.overhead?.p95ms,measures.cockpit?.p95ms);
    } finally { await browser.close(); }
}
