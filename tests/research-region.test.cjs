const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync('assets/research-region.js', 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));
async function run(responses) {
  const item = {hidden:true};
  const events = {};
  let calls = 0;
  vm.runInNewContext(script, {
    document:{querySelectorAll:()=>[item]},
    window:{addEventListener:(name,fn)=>{events[name]=fn;}},
    AbortController,setTimeout,clearTimeout,
    fetch:async()=>{
      calls++;
      const data=responses.shift();
      if (data instanceof Error) throw data;
      return {ok:true,json:async()=>data};
    }
  });
  await settle();
  return {item,events,calls};
}
(async()=>{
  for(const country of 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ')) {
    assert.equal((await run([{country}])).item.hidden,true,country);
  }
  for(const country of ['HK','CN','US','GB','CH','NO']) {
    assert.equal((await run([{country}])).item.hidden,false,country);
  }
  const fallback=await run([Error('timeout'),{success:true,country_code:'HK'}]);
  assert.equal(fallback.item.hidden,false);assert.equal(fallback.calls,2);
  assert.equal((await run([{}, {success:true,country_code:'DE'}])).item.hidden,true);
  assert.equal((await run([Error('offline'),Error('offline')])).item.hidden,true);
  const restored=await run([{country:'HK'},{country:'DE'}]);
  restored.events.pageshow({persisted:true});await settle();
  assert.equal(restored.item.hidden,true);
  const online=await run([Error('offline'),Error('offline'),{country:'HK'}]);
  online.events.online();await settle();assert.equal(online.item.hidden,false);
  for(const [name, count] of [['research.html',2],['biography.html',1],['research-high-precision-control.html',1]]) {
    const html=fs.readFileSync(name,'utf8');
    assert(html.includes('research-region.js?v=visibility-4'));
    assert.equal((html.match(/data-non-eu-only hidden/g)||[]).length,count);
    assert(html.includes('[data-non-eu-only][hidden] { display: none !important; }'));
    assert(html.includes('Control applications'));
  }
  assert(fs.readFileSync('index.html','utf8').includes('applications in control and spatiotemporal data modeling'));
  assert(fs.readFileSync('research.html','utf8').includes('underwater-robot-and-maze.png'));
  console.log('Passed: all 27 EU countries, HK and other non-EU countries, fallback, failures, history restore, reconnection, and page integration.');
})();
