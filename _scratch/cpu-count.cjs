// Prints the machine's core count, since Parallel's maxWorkers is navigator.hardwareConcurrency
// and that is the ceiling on the NFP worker pool.
const os = require('os');
console.log(`cores: ${os.cpus().length}  (${os.cpus()[0].model})`);
