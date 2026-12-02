const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync('d:/source_code/plushify/.vscode/launch.json', 'utf8'));
console.log('launch.json JSON OK —', cfg.configurations.length, 'configurations');
console.log(cfg.configurations.map((c) => '  - ' + c.name).join('\n'));
console.log('compounds:', cfg.compounds.map((c) => c.name).join(', '));
