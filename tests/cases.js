// The acceptance numbers from the gameplan. Runs in node (node tests/cases.js) and in the app at /selftest.
(function (root) {
  function run(Sim, D) {
    const { device: dev, model: m, tissues, claims, spots } = D, out = [];
    const near = (n, a, b, tol = .01) => out.push({ n, ok: Math.abs(a - b) <= Math.abs(b) * tol + 1e-12, got: +a.toPrecision(4), want: b });
    const is = (n, a, b) => out.push({ n, ok: a === b, got: a, want: b });
    const S = (mode, cm, min) => ({ mode, cm, min });
    for (const [mm, cm, mode, min, want] of [[0,15,'both',10,39],[2,15,'both',10,10.41],[5,15,'both',10,4.817],[10,15,'both',10,1.375],[15,15,'both',10,.4062],[20,15,'both',10,.1235],[35,15,'both',10,.003894],[70,15,'both',10,1.546e-6],[0,15,'red',8,15.6],[2,15,'red',8,3.829],[0,30,'both',10,9.75],[5,30,'both',10,1.204],[10,15,'both',20,2.75]])
      near(`${mm} mm, ${cm} cm, ${mode}, ${min} min`, Sim.layerDose(dev, m, S(mode, cm, min), mm, min * 60).total, want);
    near('beam at 15 cm', Sim.spot(dev, 15), 20.1); near('beam at 50 cm', Sim.spot(dev, 50), 38.9);
    near('activity peak', Sim.activity(m, 4), 1); near('activity at 10', Sim.activity(m, 10), .558);
    const t0 = 1e12, s = { ...S('both', 15, 10), start: t0, end: t0 + 6e5 }, at = (min) => t0 + min * 6e4;
    for (const [min, p] of [[-1,'idle'],[.1,'on'],[1,'priming'],[5,'charging'],[15,'carry'],[60,'wave'],[600,'tail'],[2000,'idle']]) is(`phase at ${min} min`, Sim.phase(s, at(min)), p);
    const fl = tissues.stacks.flank, skin = fl[0], kid = fl[4];
    is('kidney stays unreached', Sim.indices(dev, m, s, kid, at(9)).state, 'unreached');
    is('kidney shows no activity', Sim.indices(dev, m, s, kid, at(200)).atp, 0);
    is('flank skin inside at 4 min', Sim.indices(dev, m, s, skin, at(4)).state, 'inside');
    near('flow at 5 min', Sim.indices(dev, m, s, skin, at(5)).flow, .5); near('flow 20 min after', Sim.indices(dev, m, s, skin, at(30)).flow, 1);
    is('red only: no flow', Sim.indices(dev, m, { ...s, mode: 'red' }, skin, at(5)).flow, 0);
    const a = Sim.indices(dev, m, s, skin, at(10 + 240)); near('ATP at 4 h equals activity', a.atp, Sim.activity(m, a.dose.total));
    let bad = 0; for (const r of Object.values(spots.spots)) for (const l of tissues.stacks[r.stack]) for (const min of [-1,.1,1,5,15,60,600]) for (const mode of ['red','both','nir']) { const n = Sim.narrate(claims, dev, m, { ...s, mode }, tissues.stacks[r.stack], l, at(min)); if (!n.length || n.some((c) => /undefined|NaN|\{/.test(c.text) || !c.label)) bad++; }
    is('every region, layer, phase and mode has clean text', bad, 0);
    return out;
  }
  if (typeof module !== 'undefined') {
    module.exports = run;
    if (require.main === module) {
      const fs = require('fs'), D = {}; for (const k of ['device','model','spots','tissues','claims','sources']) D[k] = JSON.parse(fs.readFileSync(`${__dirname}/../data/${k}.json`));
      const r = run(require('../src/sim.js'), D); r.filter((x) => !x.ok).forEach((x) => console.log('FAIL', x)); console.log(r.filter((x) => x.ok).length + '/' + r.length + ' model checks pass'); process.exit(r.every((x) => x.ok) ? 0 : 1);
    }
  } else root.runCases = run;
})(typeof window !== 'undefined' ? window : globalThis);
