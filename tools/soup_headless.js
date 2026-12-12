#!/usr/bin/env node
// Headless runner for the playground's primordial soup. It loads the exact
// simulation core (<script id="bff-core">) from bff_playground.html, so a run
// with the same size, seed and mutation matches the browser epoch for epoch.
//
//   node tools/soup_headless.js --size 16384 --seed 7 --epochs 20000 --every 500
//   node tools/soup_headless.js --size 16384 --seeds 1-32 --jobs 4 --epochs 8000   # scan seeds
//
// Options: --size N (even)  --seed S | --seeds A-B  --mut BITS (mutation 1/2^BITS per byte
// per epoch; 0 = off; default 12 = 1/4096, as in the paper)  --epochs E (default 20000)
// --every K (progress line every K epochs; 0 = quiet)  --go-on (keep running after takeover)
// --jobs J (parallel processes when scanning). Takeover = chunk diversity below 60% (checked every 16 epochs).
//  --hash-at E (print a hash of the soup at epoch E)
"use strict";
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const { fork } = require('child_process');

const html = fs.readFileSync(path.join(__dirname, '..', 'bff_playground.html'), 'utf8');
const m = html.match(/<script id="bff-core">([\s\S]*?)<\/script>/);
if(!m) throw new Error('bff-core block not found in bff_playground.html');
const C = vm.runInThisContext(m[1] + '\n;BFFCore');

const args = {};
for(let i = 2; i < process.argv.length; i++){
  const k = process.argv[i].replace(/^--/, ''), v = process.argv[i+1];
  if(v === undefined || v.startsWith('--')) args[k] = true; else { args[k] = v; i++; }
}
const size = +(args.size || 16384), mut = args.mut !== undefined ? +args.mut : 12;
const epochs = +(args.epochs || 20000), every = args.every !== undefined ? +args.every : 1000;

function hoe(soup){                       // high-order entropy: byte entropy - deflate bits/byte
  return C.byteEntropy(soup) - zlib.deflateRawSync(soup).length * 8 / soup.length;
}
function runOne(seed, log){
  const s = C.makeState(size), tk = C.newTakeover(), t0 = Date.now();
  C.initSoup(s.soup, size, seed);
  for(let e = 0; e < epochs; e++){
    const ops = C.epochSerial(s, seed, e, mut) / (size >> 1);
    const done = e + 1, at = C.takeoverStep(tk, done, s.soup);
    if(args['hash-at'] && done === +args['hash-at']){
      let h = 0; for(let i = 0; i < size; i++) h = (Math.imul(h, 31) + C.progHash(s.soup, i)) >>> 0;
      log(`hash at epoch ${done}: ${h.toString(16)}`);
    }
    if(every && done % every === 0)
      log(`epoch ${done}  chunk diversity ${(100 * C.chunkDiversity(s.soup)).toFixed(1)}%  ops/interaction ${ops.toFixed(0)}  high-order entropy ${hoe(s.soup).toFixed(2)}  ${((Date.now()-t0)/1000).toFixed(0)}s`);
    if(at !== null && done === at){
      log(`TAKEOVER seed ${seed}: epoch ${at}  (chunk diversity ${(100 * tk.div).toFixed(1)}%, ops/interaction ${ops.toFixed(0)}, high-order entropy ${hoe(s.soup).toFixed(2)})`);
      if(!args['go-on']) return { seed, takeover: at };
    }
  }
  return { seed, takeover: tk.at };
}

if(process.send){                         // child process of a scan
  process.on('message', seed => { process.send(runOne(seed, () => {})); process.exit(0); });
} else if(args.seeds){
  const [a, b] = String(args.seeds).split('-').map(Number), queue = [];
  for(let s = a; s <= b; s++) queue.push(s);
  const jobs = +(args.jobs || 1), results = [];
  let active = 0;
  const next = () => {
    if(!queue.length){ if(!active) finish(); return; }
    const seed = queue.shift(); active++;
    const ch = fork(__filename, process.argv.slice(2).filter((x, i, a) => x !== '--seeds' && a[i-1] !== '--seeds'));
    ch.on('message', r => { results.push(r); console.log(`seed ${r.seed}: ${r.takeover === null ? `no takeover in ${epochs} epochs` : 'takeover at epoch ' + r.takeover}`); });
    ch.on('exit', () => { active--; next(); });
    ch.send(seed);
  };
  const finish = () => {
    const hit = results.filter(r => r.takeover !== null).sort((x, y) => x.takeover - y.takeover);
    console.log(`\n${hit.length}/${results.length} seeds took over within ${epochs} epochs (size ${size}, mutation 1/${mut ? 2**mut : '∞'})`);
    if(hit.length) console.log('earliest: ' + hit.slice(0, 5).map(r => `seed ${r.seed} @ ${r.takeover}`).join(', '));
  };
  for(let j = 0; j < jobs; j++) next();
} else {
  const r = runOne(+(args.seed || 1), console.log);
  if(r.takeover === null) console.log(`no takeover in ${epochs} epochs`);
}
