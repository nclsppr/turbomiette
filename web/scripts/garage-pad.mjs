// Exercise the actual menu polling loop. Each change of dialog must observe
// neutral input before another press. Tests may restore the native API after use.
export async function garagePad(page) {
  await page.evaluate(()=>{
    const pad={axes:[0,0],buttons:[]};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
  });
  return button=>page.evaluate(async button=>{
    const pad=navigator.getGamepads()[0];
    const poll=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    await poll();
    pad.buttons[button]={pressed:true};
    await poll();
    pad.buttons=[];
    await poll();
  },button);
}
