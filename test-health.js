const axios = require('axios');

async function check() {
    try {
        console.log("Tentando Login...");
        const login = await axios.post('http://192.168.15.187:8085/api/auth/login', {
            email: process.env.ORIONPAY_EMAIL,
            password: process.env.ORIONPAY_PASSWORD
        });
        const token = login.data.accessToken;
        console.log("Token obtido com sucesso.");

        console.log("Consultando Actuator Health...");
        const health = await axios.get('http://192.168.15.187:8085/actuator/health', {
            headers: { Authorization: `Bearer ${token}` }
        });
        console.log("HEALTH JSON:");
        console.log(JSON.stringify(health.data, null, 2));
    } catch (err) {
        console.error("ERRO:");
        if (err.response) {
            console.error(err.response.status);
            console.error(err.response.data);
        } else {
            console.error(err.message);
        }
    }
}

check();
