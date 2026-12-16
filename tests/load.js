// Loads the Apps Script source files into one shared scope, the way Apps
// Script does, so the tests can call parseUpiSms and categorize directly.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadScripts(files) {
  const context = vm.createContext({});
  for (const file of files) {
    const code = fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');
    vm.runInContext(code, context, { filename: file });
  }
  return context;
}

module.exports = { loadScripts };
