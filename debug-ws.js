const SockJS = require('sockjs-client');
const { Stomp } = require('@stomp/stompjs');

console.log("Tentando conectar ao WebSocket do servidor em 192.168.15.187:8085...");

const socket = new SockJS('http://192.168.15.187:8085/ws-orionpay-live');
const stompClient = Stomp.over(socket);

// Suprimir logs debug verbosos
stompClient.debug = (msg) => console.log("[STOMP DBG]", msg);

stompClient.connect({}, (frame) => {
    console.log("\n✅ SUCESSO: Conectado ao WebSocket!");
    console.log("Aguardando mensagens no /topic/live-telemetry por 15 segundos...\n");

    stompClient.subscribe('/topic/live-telemetry', (message) => {
        console.log("\n📨 MENSAGEM RECEBIDA DO BACKEND:");
        console.log(message.body);
        console.log("------------------------------");
    });
}, (error) => {
    console.error("\n❌ ERRO DE CONEXÃO:", error);
    process.exit(1);
});

// Espera 15s para capturar tráfego ativo e encerra
setTimeout(() => {
    console.log("\n⏱ Tempo esgotado. Fechando conexão...");
    process.exit(0);
}, 15000);
