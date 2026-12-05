const http = require('http');

function get(url) {
    return new Promise((resolve, reject) => {
        const u = new URL(url);
        const options = {
            hostname: u.hostname,
            port: u.port,
            path: u.pathname,
            method: 'GET',
            headers: { 'Accept': 'application/json' }
        };
        const req = http.request(options, (res) => {
            let raw = '';
            res.on('data', d => raw += d);
            res.on('end', () => {
                try { resolve(JSON.parse(raw)); } catch(e) { resolve(raw); }
            });
        });
        req.on('error', reject);
        req.end();
    });
}

async function run() {
    try {
        console.log("Querying /actuator/health (ANONYMOUS)...");
        const health = await get("http://192.168.15.187:8085/actuator/health");
        console.log("ANONYMOUS HEALTH OUTPUT:");
        console.log(JSON.stringify(health, null, 2));
    } catch(e) {
        console.error("Error:", e);
    }
}

run();
