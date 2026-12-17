const fs = require('node:fs');
const path = require('node:path');

// Inline the interface modules in file-based browser fixtures without a web server.
module.exports = ['student-map-language','student-story-language','student-quiz-language','student-challenge-language','student-journey-language','student-guidance-language','student-interface']
    .map(name => fs.readFileSync(path.join(__dirname, '../js', name+'.js'), 'utf8')
        .replace(/^import .*$/gm,'').replace(/export /g,''))
    .join('\n');
