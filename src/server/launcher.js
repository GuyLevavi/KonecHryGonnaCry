var config,
    packageInfo = require('../package.json');

try {
    config = require('../config.json');
} catch (error) {
    config = {
        port: 8020,
        inspector: { enabled: false }
    };
}

// PORT (env) overrides config.json, handy for containers and local runs.
if (process.env.PORT) {
    config.port = parseInt(process.env.PORT, 10);
}

var server = new Server({ port: config.port });

if (config.inspector.enabled) {
    try {
      new Inspector(server, config.inspector);
    } catch (error) {
        console.error('Inspector error:', error);
    }
}

module.exports = server;
