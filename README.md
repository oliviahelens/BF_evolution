# BF Evolution Lab + BFF Playground

Two interactive web tools. 

(Open either HTML file
directly in a browser.)

## `evolution_lab.html` — BF Evolution Lab
A genetic-programming tool that evolves a standard BF (Brainfuck) program from
random noise until its output matches a target string.

- Alphabet `+ - < > [ ] .` (no input). Tape 4000 cells, 6000-step execution cap.
- Population 400; fitness = per-byte distance to the target (+256 for missing
  bytes) plus a small bloat penalty; top 50% survive; 6 elites carried over;
  ~12% fresh random injected each generation; 60% crossover / 40% clone, then a
  burst-mutation operator (substitute / insert / delete).
- Type a target (default `hi`), press **Evolve**. `hi` solves in ~100–150
  generations. Longer targets (e.g. `brain`) take many thousands and may need a
  **Reset** — the diversity injection keeps runs off permanent plateaus.

## `bff_playground.html` — BFF Playground
An interactive for the self-modifying "BFF" variant from Agüera y Arcas et al.,
*Computational Life* (2024), where code and data share one tape and programs can
copy themselves. Three pointers run over one byte tape: an instruction pointer
and two heads (`head0`/read, `head1`/write).

**Mode A — Tape debugger.** Type a tape, set head start positions, then
**Step**/**Run**. The tape is drawn as cells (toggle value/glyph) with IP, R and
W marked in distinct colors; the log narrates each instruction and highlights the
cells it changed. Presets: the self-copier `[.>}]` and the paper's palindrome
replicator `[[{.>]-] ]-]>.{[[`.

**Mode B — Primordial soup.** The paper's experiment at real scale: 4,096 to
131,072 random 64-byte programs (default 16,384). Each epoch every program is
paired with a random partner; the pair is joined into a 128-byte tape, a few
random bytes are mutated (1/4096 per byte, as in the paper), the tape is run under
BFF rules, and it is split back. No fitness, no selection, nothing seeded, yet
self-replicators can arise on their own and take over the soup.

- **What to watch:** *chunk diversity* (share of distinct 8-byte chunks) sits
  near 97% while the soup is noise and collapses when copies of the same code
  spread; below 60% counts as a takeover, marked on the chart and announced in a
  banner. *Ops / interaction* (instructions per pairing) and *high-order entropy*
  (byte entropy minus deflate bits per byte, the paper's complexity measure) rise
  with it. The **bytes** view draws each program as an 8×8 block coloured by
  instruction, so takeover shows as the grey noise filling with code; the
  **programs** view colours each program by a hash, so identical copies match.
  *Most common programs* lists the winners; click one, or any cell, to inspect it
  and test whether it copies itself.
- **Emergence is rare.** Scanning seeds 1–21 at 16,384 programs, only seed 7
  took over within 8,000 epochs.
  **Demo seed** loads seed 7, which takes over at epoch 4,432 (about a minute on a
  4-core laptop). **Seed replicator** still overwrites 20% of the soup with the
  palindrome replicator.
- **Fast and reproducible:** the simulation runs in Web Workers (one per spare
  core) and measures/draws only a few times a second. All randomness is hashed from
  the seed, so the same size, seed and mutation give the same run in any browser,
  with any number of threads, and in the headless tool below.

**Mode C — Two-IP soup.** The same soup, but each concatenated pair is treated as
a 128-cell **ring** with **two** instruction pointers — one per program (starting
at positions 0 and 64), each with its own heads. Both run forward and wrap past the
end, alternating one step at a time, so either program can act on the other (the
setup is symmetric, so pairing order is irrelevant). With no "run off the end" to
stop them, reactions end at an adjustable **step cap** (default 1024) — the key
control. Near 300–350 the seeded palindrome briefly takes over and is then
displaced by novel replicators, but that regime is *transient* — over many
thousands of epochs self-copy decays back toward disorder. Higher (≈1024) the seed
never catches on, yet novel self-replicators emerge and *persist* (self-copy
~85–90%): the stable emergent regime. Unlike Mode B, no seeded lineage stays
dominant. These observations are all after seeding: an unseeded 40×40 run
produced no replicators.

The Two-IP soup reports, beyond the seed-template match (`replicators` / `avg seed
similarity`): **entropy** (normalized Shannon entropy of 4-grams across the soup, a
template-free order signal that falls as any motif spreads), **self-copy rate** (a
template-free, mirror-aware functional test — the fraction of programs that copy a
≥12-byte run of themselves into a fresh random partner, which catches novel
replicators the seed template misses), and a sparkline of these over time.

### Headless runs and seed scans
`tools/soup_headless.js` runs the page's own simulation core (the
`<script id="bff-core">` block) in Node, so its results match the browser epoch
for epoch:

```sh
node tools/soup_headless.js --size 16384 --seed 7 --every 500
node tools/soup_headless.js --size 16384 --seeds 1-24 --jobs 4 --epochs 8000
```

The first prints chunk diversity, ops/interaction and high-order entropy as it
goes and stops at takeover; the second scans seeds in parallel and lists which
took over and when. `--mut BITS` sets mutation to 1/2^BITS (0 = off).

### Why the old 40×40 soup never came alive
It held 1,600 programs, about 80× fewer than the paper's 131,072, and spent most
of each frame computing metrics, so it ran roughly 50 epochs a second. Headless
runs with the same rules found no unseeded takeover at 1,600 programs in 134k
epochs, and none in five 25k-epoch runs at 4,096 (including 2D pairing, 4×
mutation and a command-rich start). Bigger soups aren't just more compute: the
1,600 soup ran about 5× more pairings than a 16,384 soup needed to take over.

### Semantics (faithful to cubff)
Command bytes: `<`60 `>`62 `{`123 `}`125 `-`45 `+`43 `.`46 `,`44 `[`91 `]`93;
every other byte is a no-op. Loops test `tape[head0]`. Brackets are matched
**dynamically over the live tape** at jump time (the tape rewrites itself).
Heads wrap mod tape length; the IP halts when it runs off the tape, hits an
unmatched bracket, or after 8192 steps.

### Credits
Based on Agüera y Arcas et al., *Computational Life* (2024), and Google's
[cubff](https://github.com/paradigms-of-intelligence/cubff) (Apache-2.0), whose
`bff_noheads` rules the soup follows. Several ideas for Mode B (Web Workers,
deflate-based high-order entropy, the census of common programs, a fixed demo
seed) come from [alexbaker0/bff-soup](https://github.com/alexbaker0/bff-soup)
(Apache-2.0); the code here is an independent implementation.

### Notes on the soup
- The brief specifies heads start at position 0 of the concatenation. Under those
  semantics the palindrome replicator is genuinely self-replicating (it stamps a
  mirror copy of itself into its partner), which was verified directly.
- A *single* seeded program dies out stochastically, so **Seed replicator** seeds
  ~20% of the soup at once. This makes the takeover reliably demonstrable (the
  brief's stated goal) rather than chance-dependent; replicator coverage then
  climbs to ~70–90% within a couple hundred epochs.
