const fs = require('node:fs');
const { performance } = require('node:perf_hooks');
const ts = require('typescript');

// Load the same TypeScript modules as the app without adding a benchmark runtime.
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  module._compile(outputText, filename);
};

const { decodeSnapshot } = require('../src/data/snapshotCodec');
const { execute } = require('../src/domain/engine');
const { createSeed } = require('../src/domain/seed');

const samples = 25;

function fixture(count) {
  let state = createSeed();
  const lots = Array.from({ length: count }, (_, index) => ({
    ...state.stock[0],
    key: `benchmark-lot-${index}`,
    sku: `DEMO-${index}`,
  }));
  state.stock.push(...lots);
  for (const [index, lot] of lots.entries()) {
    state = execute(
      state,
      {
        type: 'quality.start',
        subjectKind: 'lot',
        subjectKey: lot.key,
        inspector: 'Демо',
      },
      {
        key: `benchmark-${index}`,
        at: '2026-12-05T10:00:00.000Z',
        expectedRevision: state.revision,
      },
    );
  }
  return JSON.stringify(state);
}

function percentile(values, percent) {
  return +values[Math.ceil(values.length * percent) - 1].toFixed(2);
}

for (const inspections of [100, 1000, 2500]) {
  const serialized = fixture(inspections);
  for (let i = 0; i < 8; i++) decodeSnapshot(serialized);
  const durations = [];
  for (let i = 0; i < samples; i++) {
    const start = performance.now();
    decodeSnapshot(serialized);
    durations.push(performance.now() - start);
  }
  durations.sort((a, b) => a - b);
  console.log({
    inspections,
    bytes: Buffer.byteLength(serialized),
    p50Ms: percentile(durations, 0.5),
    p95Ms: percentile(durations, 0.95),
  });
}
