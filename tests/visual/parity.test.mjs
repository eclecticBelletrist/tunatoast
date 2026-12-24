// The short set of parity.mjs with every run of the tests: nobody starts the tool by hand often enough to see it break
process.argv.push('--quick');
await import('./parity.mjs');
