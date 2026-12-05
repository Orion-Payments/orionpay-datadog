const SockJS = require('sockjs-client');
const { Stomp } = require('@stomp/stompjs');

console.log("Tentando conectar ao WebSocket do servidor em 192.168.15.187:8085...");

// Descomente se o SockJS exigir um XMLHttpRequest compatível com node
// global.XMLHttpRequest = require("xmlhttprequest").XMLHttpRequest;

const socket = new SockJS('http://192.168.15.187:8085/ws-orionpay-live');
const stompClient = Stomp.over(socket);

// Configura logging verboso
stompClient.debug = (msg) => console.log("[STOMP]", msg);

stompClient.connect({}, (frame) => {
    console.log("\n✅ SUCESSO: Conectado ao WebSocket!");
    console.log("Aguardando mensagens no /topic/system-status por 30 segundos...\n");

    stompClient.subscribe('/topic/system-status', (message) => {
        console.log("\n🚨 MENSAGEM DE STATUS RECEBIDA DO BACKEND:");
        console.log(message.body);
        console.log("------------------------------------------");
    });
}, (error) => {
    console.error("\n❌ ERRO DE CONEXÃO:", error);
    process.exit(1);
});

// Espera 30s para capturar tráfego ativo e encerra
setTimeout(() => {
    console.log("\n⏱ Tempo esgotado de monitoramento. Fechando conexão...");
    process.exit(0);
}, 30000);
