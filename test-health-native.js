const http = require('http');

function post(url, body) {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify(body);
        const u = new URL(url);
        const options = {
            hostname: u.hostname,
            port: u.port,
            path: u.pathname,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': data.length
            }
        };
        const req = http.request(options, (res) => {
            let raw = '';
            res.on('data', d => raw += d);
            res.on('end', () => resolve(JSON.parse(raw)));
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

function get(url, token) {
    return new Promise((resolve, reject) => {
        const u = new URL(url);
        const options = {
            hostname: u.hostname,
            port: u.port,
            path: u.pathname,
            method: 'GET',
            headers: { 'Authorization': `Bearer ${token}` }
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
        console.log("Authenticating...");
        const auth = await post("http://192.168.15.187:8085/api/auth/login", {
            email: process.env.ORIONPAY_EMAIL,
            password: process.env.ORIONPAY_PASSWORD
        });
        const token = auth.accessToken;
        console.log("Token achieved.");
        
        console.log("Querying /actuator/health...");
        const health = await get("http://192.168.15.187:8085/actuator/health", token);
        console.log("HEALTH OUTPUT:");
        console.log(JSON.stringify(health, null, 2));
    } catch(e) {
        console.error("Error:", e);
    }
}

run();
