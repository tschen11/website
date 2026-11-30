const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync('assets/research-region.js', 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));
const germanyOpensAt = Date.parse('2027-02-27T23:00:00Z');
async function run(responses, now = germanyOpensAt - 1) {
  const classes = new Set();
  const item = { get hidden() { return classes.has('hide-control-applications'); } };
  const events = {};
  let calls = 0;
  const timers = new Map();
  vm.runInNewContext(script, {
    document:{documentElement:{classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)}}},
    window:{addEventListener:(name,fn)=>{events[name]=fn;}},
    AbortController,
    Date: {parse:Date.parse, now:()=>now},
    setTimeout(fn, delay) {
      const id = Symbol();
      timers.set(id, {fn, delay});
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    fetch:async()=>{
      calls++;
      const data=responses.shift();
      if (data instanceof Error) throw data;
      return {ok:true,json:async()=>data};
    }
  });
  await settle();
  return {item,events,get calls() { return calls; },timers,advanceTo(time) {
    now = time;
    const pending = [...timers.values()];
    timers.clear();
    pending.forEach(timer => timer.fn());
  }};
}
(async()=>{
  for(const country of 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ')) {
    assert.equal((await run([{country}])).item.hidden,country==='DE',country);
  }
  for(const country of ['HK','CN','US','GB','CH','NO']) {
    assert.equal((await run([{country}])).item.hidden,false,country);
  }
  const nearExpiry = await run([{country:'DE'}]);
  assert.equal(nearExpiry.item.hidden,true);
  assert.equal([...nearExpiry.timers.values()][0].delay,1);
  nearExpiry.advanceTo(germanyOpensAt);
  assert.equal(nearExpiry.item.hidden,false);
  assert.equal(nearExpiry.timers.size,0);
  const longVisit = await run([{country:'DE'}], Date.parse('2026-11-30T00:00:00+01:00'));
  assert.equal([...longVisit.timers.values()][0].delay,2147483647);
  for (const now of [germanyOpensAt, germanyOpensAt + 86400000]) {
    const expired = await run([], now);
    assert.equal(expired.item.hidden, false);
    assert.equal(expired.calls, 0);
    assert.equal(expired.timers.size, 0);
  }
  const fallback=await run([Error('timeout'),{success:true,country_code:'HK'}]);
  assert.equal(fallback.item.hidden,false);assert.equal(fallback.calls,2);
  assert.equal((await run([{}, {success:true,country_code:'DE'}])).item.hidden,true);
  assert.equal((await run([Error('offline'),Error('offline')])).item.hidden,false);
  const restored=await run([{country:'HK'},{country:'DE'}]);
  restored.events.pageshow({persisted:true});await settle();
  assert.equal(restored.item.hidden,true);
  const online=await run([Error('offline'),Error('offline'),{country:'HK'}]);
  online.events.online();await settle();assert.equal(online.item.hidden,false);
  for(const [name, count] of [['research.html',2],['biography.html',1],['research-control-applications.html',1]]) {
    const html=fs.readFileSync(name,'utf8');
    assert(html.includes('research-region.js?v=germany-only'));
    assert.equal((html.match(/ data-control-applications>/g)||[]).length,count);
    assert(!html.includes('data-control-applications hidden'));
    assert(html.includes('.hide-control-applications [data-control-applications] { display: none !important; }'));
    assert(html.includes('Control applications'));
  }
  assert(fs.readFileSync('index.html','utf8').includes('applications in control and spatiotemporal data modeling'));
  assert(fs.readFileSync('research.html','utf8').includes('underwater-robot-and-maze.png'));
  console.log('Passed: all 27 EU countries, HK and other non-EU countries, fallback, failures, history restore, reconnection, and page integration.');
})();
