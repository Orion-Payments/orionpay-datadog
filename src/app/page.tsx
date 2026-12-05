'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import SockJS from 'sockjs-client';
import { Stomp } from '@stomp/stompjs';

import Header from '@/components/layout/Header';
import Terminal from '@/components/layout/Terminal';
import SoftPOS from '@/components/nodes/SoftPOS';
import MerchantService from '@/components/nodes/MerchantService';
import GatewayVisa from '@/components/nodes/GatewayVisa';
import SwitchAdq from '@/components/nodes/SwitchAdq';
import SoftHSM from '@/components/nodes/SoftHSM';
import VisaNet from '@/components/nodes/VisaNet';
import NetworkLog from '@/components/nodes/NetworkLog';
import PostgreSQL from '@/components/nodes/PostgreSQL';
import OutboxRelay from '@/components/nodes/OutboxRelay';
import RabbitMQ from '@/components/nodes/RabbitMQ';
import Settlement from '@/components/nodes/Settlement';
import Reconciliation from '@/components/nodes/Reconciliation';
import Payout from '@/components/nodes/Payout';
import SettingsModal, { AppConfig } from '@/components/modals/SettingsModal';

// Types
interface Log {
    id: number;
    time: string;
    msg: string;
    type: 'info' | 'warn' | 'error' | 'live';
}

interface Metrics {
    pdvCount: number;
    dbQueue: number;
    rmqQueue: number;
    logQueue: number;
    totalVolume: number;
    lastEvent: string;
}

interface ChaosState {
    gw: boolean;
    db: boolean;
    relay: boolean;
    rmq: boolean;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export default function Home() {
    const [wsConnected, setWsConnected] = useState(false);
    const [logs, setLogs] = useState<Log[]>([]);

    // Using refs for state that is mutated very frequently to avoid re-renders for animations
    const metricsRef = useRef<Metrics>({ pdvCount: 0, dbQueue: 0, rmqQueue: 0, logQueue: 0, totalVolume: 0, lastEvent: '' });
    // But we also need a state copy for UI rendering
    const [uiMetrics, setUiMetrics] = useState<Metrics>(metricsRef.current);

    const chaosRef = useRef<ChaosState>({ gw: true, db: true, relay: true, rmq: true });
    const [uiChaos, setUiChaos] = useState<ChaosState>(chaosRef.current);
    // referência ao token JWT usado nas conexões WS
    const tokenRef = useRef<string>('');
    // Evita re-processamento de animações duplicadas pela cascata de mensagens da mesma transação
    const processedTxIdsRef = useRef<Set<string>>(new Set());
    const hasWarnedHealthRef = useRef(false);

    const canvasRef = useRef<HTMLElement>(null);
    const svgRef = useRef<SVGSVGElement>(null);
    const particlesContainerRef = useRef<HTMLDivElement>(null);

    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isTerminalOpen, setIsTerminalOpen] = useState(false);

    // --- State Updaters ---
    const addLog = useCallback((msg: string, type: 'info' | 'warn' | 'error' | 'live' = 'info') => {
        setLogs(prev => [...prev, {
            id: Date.now() + Math.random(),
            time: new Date().toLocaleTimeString('pt-BR', { hour12: false, fractionalSecondDigits: 3 }),
            msg,
            type
        }]);
    }, []);

    const updateMetrics = useCallback(() => {
        setUiMetrics({ ...metricsRef.current });
    }, []);

    const toggleChaos = (key: keyof ChaosState) => {
        const nextState = !chaosRef.current[key];
        chaosRef.current[key] = nextState;
        setUiChaos({ ...chaosRef.current });

        if (nextState) {
            addLog(`[SYSTEM] Serviço ${key.toUpperCase()} restaurado.`, 'info');
        } else {
            addLog(`[SYSTEM] CHAOS: Serviço ${key.toUpperCase()} derrubado!`, 'error');
        }
    };

    // --- WebSocket & Autenticação ---
    useEffect(() => {
        let stompClient: any = null;

        // Recupera configs dinamicamente no arranque
        let currentConfig: AppConfig = {
            apiUrl: 'http://192.168.15.187:8085',
            wsUrl: 'http://192.168.15.187:8085/ws-orionpay-live',
            email: process.env.NEXT_PUBLIC_ORIONPAY_EMAIL ?? '',
            pass: process.env.NEXT_PUBLIC_ORIONPAY_PASSWORD ?? ''
        };

        try {
            const saved = localStorage.getItem('orionpay-config');
            if (saved) currentConfig = { ...currentConfig, ...JSON.parse(saved) };
        } catch (e) {}

        function connectWS(token: string = '') {
            addLog(`[SYSTEM] Conectando em ${currentConfig.wsUrl}...`, "info");
            try {
                const socketFactory = () => new SockJS(currentConfig.wsUrl);
                stompClient = Stomp.over(socketFactory);
                stompClient.debug = () => {};

                // Injeta o cabeçalho de Autorização se o token existir
                const headers: any = {};
                if (token) {
                    headers['Authorization'] = `Bearer ${token}`;
                }

                stompClient.connect(headers, () => {
                    setWsConnected(true);
                    addLog(`[SYSTEM] Conectado via WebSocket com sucesso.`, "info");

                    // ASSINANDO O TÓPICO REAL DO BACKEND
                    stompClient.subscribe('/topic/live-transactions', (message: any) => {
                        try {
                            const payload = JSON.parse(message.body);
                            routeTelemetryEvent(payload);
                        } catch (e) {
                            console.error(e);
                        }
                    });

                    // Assinatura de fallback legada
                    stompClient.subscribe('/topic/live-telemetry', (message: any) => {
                        try {
                            const payload = JSON.parse(message.body);
                            routeTelemetryEvent(payload);
                        } catch (e) {
                            console.error(e);
                        }
                    });
                }, () => {
                    setWsConnected(false);
                    addLog("[ERROR] Servidor STOMP não encontrado. Reconectando em 10s...", "error");
                    setTimeout(() => connectWS(token), 10000);
                });
            } catch (e) {
                setWsConnected(false);
            }
        }

        async function doLoginAndStart() {
            addLog(`[SYSTEM] Autenticando API em ${currentConfig.apiUrl}...`, "info");
            let token = '';
            try {
                const authRes = await fetch(`${currentConfig.apiUrl}/api/auth/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email: currentConfig.email,
                        password: currentConfig.pass
                    })
                });
                if (!authRes.ok) throw new Error(`Falha na Autenticação`);
                
                const authData = await authRes.json();
                token = authData.accessToken; // Captura o Token Real
                tokenRef.current = token; // Preserva no Ref para acesso via Timer

                addLog("[SYSTEM] Autenticado. Transmitindo credenciais ao canal...", "info");
            } catch (e) {
                addLog("[WARN] Falha na Autenticação. Tentando conectar anônimo...", "warn");
            } finally {
                // Passa o token capturado para a função de WebSocket
                setTimeout(() => connectWS(token), 500);
            }
        }

        doLoginAndStart();

        // --- BACKGROUND HEALTH MONITOR (POLLING) ---
        const monitorHealth = async () => {
            const hPath = currentConfig.healthPath || '/actuator/health';
            const fullUrl = `${currentConfig.apiUrl}${hPath}`;
            
            try {
                const headers: any = { 'Accept': 'application/json' };
                if (tokenRef.current) {
                    headers['Authorization'] = `Bearer ${tokenRef.current}`;
                }
                
                const res = await fetch(fullUrl, { headers });
                if (res.ok) {
                    const data = await res.json();
                    
                    // ESTRATÉGIA DE BUSCA INTELIGENTE (Varre o JSON do cliente para achar a chave do RabbitMQ automaticamente)
                    let rabbitStatus: string | undefined = undefined;
                    let dbStatus: string | undefined = undefined;

                    // 1. Tenta mapear os componentes dinamicamente (independente do nome que o Spring gerou)
                    const comps = data.components || data.details || data;
                    
                    for (const key in comps) {
                        const lowerKey = key.toLowerCase();
                        if (lowerKey.includes('rabbit') || lowerKey.includes('mq') || lowerKey.includes('amqp')) {
                            rabbitStatus = comps[key]?.status;
                        }
                        if (lowerKey.includes('db') || lowerKey.includes('datasource') || lowerKey.includes('postgres')) {
                            dbStatus = comps[key]?.status;
                        }
                    }

                    // Fallback Global: Se o Spring não reportar componentes e disser 'DOWN' na raiz, assumimos erro sistêmico
                    const isRmqDown = rabbitStatus === 'DOWN' || rabbitStatus === 'OUT_OF_SERVICE' || (data.status === 'DOWN' && !rabbitStatus);
                    const isDbDown = dbStatus === 'DOWN' || dbStatus === 'OUT_OF_SERVICE';

                    let hasChanges = false;

                    if (isRmqDown && chaosRef.current.rmq) {
                        chaosRef.current.rmq = false;
                        hasChanges = true;
                        addLog("[SENSOR] Detetada Falha REAL na Fila! Desativando fluxo.", "error");
                    } else if (!isRmqDown && !chaosRef.current.rmq && (rabbitStatus === 'UP' || data.status === 'UP')) {
                        chaosRef.current.rmq = true;
                        hasChanges = true;
                        addLog("[SENSOR] Sistema recuperado e ativo.", "info");
                    }

                    if (isDbDown && chaosRef.current.db) {
                        chaosRef.current.db = false;
                        hasChanges = true;
                    } else if (!isDbDown && !chaosRef.current.db && data.components?.db?.status === 'UP') {
                        chaosRef.current.db = true;
                        hasChanges = true;
                    }

                    if (hasChanges) {
                        setUiChaos({...chaosRef.current});
                    }
                } else if (res.status === 401) {
                    // O Endpoint existe, mas a política de segurança do Spring bloqueou a leitura pública
                    if (!hasWarnedHealthRef.current) {
                        addLog("[CONFIG] Acesso negado ao /actuator (Erro 401). Libere o endpoint no Spring Security para monitoramento automático!", "warn");
                        hasWarnedHealthRef.current = true;
                    }
                }
            } catch (e) {
                // Em caso de erro de rede completo (API fora), podemos derrubar o farol visual
            }
        };

        // Inicia o monitoramento a cada 8 segundos
        const healthInterval = setInterval(monitorHealth, 8000);

        return () => {
            if (stompClient) stompClient.disconnect();
            clearInterval(healthInterval);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // --- Core Logic ---
    const routeTelemetryEvent = useCallback((event: any) => {
        // Log debug removido
        // addLog(`[DEBUG] Frame recebido do WebSocket: ${JSON.stringify(event)}`, "warn");

        let transactionId = 'N/A';
        let amount = 0;
        let stepName = '';
        let isRealBackendEvent = false;

        // 1. Tenta interpretar o Formato REAL do Backend (LiveTransactionDTO)
        if (event.transactionId && event.amount) {
            transactionId = String(event.transactionId).substring(0, 8); // Abreviado para UI
            amount = parseFloat(event.amount);
            stepName = event.step || event.status || 'EVENT';
            isRealBackendEvent = true;
        } 
        // 2. Tenta interpretar o Formato Legado de Simulação
        else if (event.serviceName && event.payload) {
            transactionId = event.payload.transactionId || 'N/A';
            amount = parseFloat(event.payload.amount || 0);
            stepName = event.action || 'EVENT';
        } else {
            addLog("[DEBUG] Evento descartado: Formato desconhecido. Verifique JSON acima.", "error");
            return;
        }

        // Atualiza Dashboard com base nos valores descobertos
        metricsRef.current.lastEvent = transactionId;
        metricsRef.current.totalVolume += amount;
        updateMetrics();

        // Log no terminal consolidado
        const logPrefix = isRealBackendEvent ? "[REAL-BACKEND]" : `[${event.serviceName || 'SIM'}]`;
        addLog(`${logPrefix} ${stepName} - TX: ${transactionId} (R$ ${amount.toFixed(2)})`, "live");

        // --- MOTOR DE ANIMAÇÃO ÚNICO POR TRANSAÇÃO ---
        // Garante Idempotência: Se já processamos este ID, ignoramos novas mensagens dele para evitar duplicar cascata visual!
        if (processedTxIdsRef.current.has(transactionId)) {
            return; // Aborta. O fluxo para esta transação já está agendado e respeitando os bloqueios.
        }
        
        // Registra ID para travar disparos futuros desta transação
        processedTxIdsRef.current.add(transactionId);

        // DISPARA A CASCATA UNIFICADA E IDEMPOTENTE
        simulateAuthFlowAnimation();
        setTimeout(() => simulateRelayAnimation(), 3200);
        setTimeout(() => simulateListenerAnimation(), 6400);
    }, [addLog, updateMetrics]);

    const simulateLocalTest = () => {
        const amount = (Math.random() * 500 + 10).toFixed(2);

        // 1. Simulate Auth Flow
        routeTelemetryEvent({
            serviceName: 'orionpay-merchant-service',
            action: 'TRANSACTION_AUTHORIZED',
            payload: { transactionId: 'TX-' + Math.floor(Math.random() * 900000 + 100000), amount }
        });

        // 2. Simulate Relay (after 3.5s)
        setTimeout(() => {
            routeTelemetryEvent({
                serviceName: 'OUTBOX-RELAY',
                action: 'EVENT_PUBLISHED',
                payload: { transactionId: 'TX-RELAY', amount }
            });
        }, 3500);
    };

    // --- SVG Drawing ---
    const drawLine = useCallback((id1: string, id2: string, dashed = false, arrow = true, twoWay = false) => {
        const el1 = document.getElementById(id1);
        const el2 = document.getElementById(id2);
        const container = canvasRef.current;
        if (!el1 || !el2 || !container) return '';

        const r1 = el1.getBoundingClientRect();
        const r2 = el2.getBoundingClientRect();
        const cRect = container.getBoundingClientRect();

        const cx1 = r1.left - cRect.left + container.scrollLeft + r1.width / 2;
        const cy1 = r1.top - cRect.top + container.scrollTop + r1.height / 2;
        const cx2 = r2.left - cRect.left + container.scrollLeft + r2.width / 2;
        const cy2 = r2.top - cRect.top + container.scrollTop + r2.height / 2;

        const dx = cx2 - cx1;
        const dy = cy2 - cy1;
        const angle = Math.atan2(dy, dx);
        
        const getIntersection = (w: number, h: number, ang: number) => {
            const absCos = Math.abs(Math.cos(ang));
            const absSin = Math.abs(Math.sin(ang));
            if (w/2 * absSin <= h/2 * absCos) {
                return (w/2) / (absCos === 0 ? 1 : absCos);
            } else {
                return (h/2) / (absSin === 0 ? 1 : absSin);
            }
        };

        const dist1 = getIntersection(r1.width, r1.height, angle) + 5;
        const dist2 = getIntersection(r2.width, r2.height, angle) + 5;

        const x1 = cx1 + Math.cos(angle) * dist1;
        const y1 = cy1 + Math.sin(angle) * dist1;
        
        const x2 = cx2 - Math.cos(angle) * dist2;
        const y2 = cy2 - Math.sin(angle) * dist2;

        const dash = dashed ? 'stroke-dasharray="6 6"' : '';
        const markerEnd = arrow ? 'marker-end="url(#arrowhead)"' : '';
        const markerStart = twoWay ? 'marker-start="url(#arrowhead-start)"' : '';
        return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#374151" stroke-width="2" ${dash} ${markerEnd} ${markerStart} />`;
    }, []);

    const drawElbowLine = useCallback((id1: string, id2: string, dashed = false, offsetY = 70, label = "") => {
        const el1 = document.getElementById(id1);
        const el2 = document.getElementById(id2);
        const container = canvasRef.current;
        if (!el1 || !el2 || !container) return '';

        const r1 = el1.getBoundingClientRect();
        const r2 = el2.getBoundingClientRect();
        const cRect = container.getBoundingClientRect();

        const cx1 = r1.left - cRect.left + container.scrollLeft + r1.width / 2;
        const cy1 = r1.top - cRect.top + container.scrollTop + r1.height / 2;
        const cx2 = r2.left - cRect.left + container.scrollLeft + r2.width / 2;
        const cy2 = r2.top - cRect.top + container.scrollTop + r2.height / 2;

        const x1 = cx1;
        const y1 = cy1 + r1.height / 2 + 5;
        const x2 = cx2;
        const y2 = cy2 + r2.height / 2 + 5; 
        const yMid = cy1 + offsetY;

        const dash = dashed ? 'stroke-dasharray="6 6"' : '';
        const d = `M ${x1} ${y1} L ${x1} ${yMid} L ${x2} ${yMid} L ${x2} ${y2}`;
        
        let labelSvg = '';
        if (label) {
            const midX = (x1 + x2) / 2;
            labelSvg = `
            <rect x="${midX - 45}" y="${yMid - 10}" width="90" height="20" fill="#111827" />
            <text x="${midX}" y="${yMid + 4}" fill="#9CA3AF" font-size="12" text-anchor="middle" font-weight="bold">${label}</text>`;
        }
        
        return `<path d="${d}" stroke="#374151" stroke-width="2" fill="none" ${dash} marker-end="url(#arrowhead)" />${labelSvg}`;
    }, []);

    const drawBottomElbowLine = useCallback((id1: string, id2: string, label = "") => {
        const el1 = document.getElementById(id1);
        const el2 = document.getElementById(id2);
        const container = canvasRef.current;
        if (!el1 || !el2 || !container) return '';

        const r1 = el1.getBoundingClientRect();
        const r2 = el2.getBoundingClientRect();
        const cRect = container.getBoundingClientRect();

        const cx1 = r1.left - cRect.left + container.scrollLeft + r1.width / 2;
        const cy1 = r1.top - cRect.top + container.scrollTop + r1.height / 2;
        const cx2 = r2.left - cRect.left + container.scrollLeft + r2.width / 2;
        const cy2 = r2.top - cRect.top + container.scrollTop + r2.height / 2;

        const x1 = cx1;
        const y1 = cy1 + r1.height / 2 + 5;
        const x2 = cx2;
        const y2 = cy2 + r2.height / 2 + 5;

        const yMid = cy1 + 70;
        const d = `M ${x1} ${y1} L ${x1} ${yMid} L ${x2} ${yMid} L ${x2} ${y2}`;
        
        let labelSvg = '';
        if (label) {
            const midX = (x1 + x2) / 2;
            labelSvg = `
            <rect x="${midX - 45}" y="${yMid - 10}" width="90" height="20" fill="#111827" />
            <text x="${midX}" y="${yMid + 4}" fill="#9CA3AF" font-size="12" text-anchor="middle" font-weight="bold">${label}</text>`;
        }
        
        return `<path d="${d}" stroke="#374151" stroke-width="2" fill="none" marker-end="url(#arrowhead)" />${labelSvg}`;
    }, []);

    const renderLines = useCallback(() => {
        if (!svgRef.current) return;
        svgRef.current.innerHTML = `
            <defs>
                <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                    <polygon points="0 0, 10 3.5, 0 7" fill="#374151" />
                </marker>
                <marker id="arrowhead-start" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto-start-reverse">
                    <polygon points="0 0, 10 3.5, 0 7" fill="#374151" />
                </marker>
            </defs>
            ${drawLine('node-softpos', 'node-merchant', false, true)}
            ${drawLine('node-merchant', 'node-switch', false, true)}
            ${drawLine('node-switch', 'node-softhsm', false, true, true)}
            ${drawLine('node-switch', 'node-gateway-visa', false, true)}
            ${drawLine('node-gateway-visa', 'node-visanet', false, true)}
            
            ${drawLine('node-merchant', 'node-db', false, true)}
            ${drawLine('node-db', 'node-relay', false, true)}
            ${drawLine('node-relay', 'node-rmq', false, true)}
            ${drawLine('node-rmq', 'node-listener', false, true)}
            ${drawElbowLine('node-listener', 'node-db', true, 70)}
            
            ${drawLine('node-switch', 'node-network-log', false, true)}
            ${drawLine('node-network-log', 'node-batch', false, true)}
            ${drawLine('node-batch', 'node-payout', false, true)}
            ${drawBottomElbowLine('node-batch', 'node-visanet', "Envio TC50")}
        `;
    }, [drawLine, drawElbowLine, drawBottomElbowLine]);

    useEffect(() => {
        renderLines();
        // Recalcular após o layout estabilizar
        const timer = setTimeout(renderLines, 500);
        window.addEventListener('resize', renderLines);
        
        // Também precisamos recalcular no scroll do container
        const container = canvasRef.current;
        if (container) {
            container.addEventListener('scroll', renderLines);
        }
        
        return () => {
            clearTimeout(timer);
            window.removeEventListener('resize', renderLines);
            if (container) {
                container.removeEventListener('scroll', renderLines);
            }
        };
    }, [renderLines, isTerminalOpen]);

    // --- Particle Engine ---
    class Particle {
        el: HTMLElement;

        constructor(startNodeId: string, colorClass: string) {
            this.el = document.createElement('i');
            this.el.className = `particle fa-solid fa-file-invoice-dollar ${colorClass}`;
            if (particlesContainerRef.current) {
                particlesContainerRef.current.appendChild(this.el);
            }

            const node = document.getElementById(startNodeId);
            const c = canvasRef.current;
            if (node && c) {
                const r = node.getBoundingClientRect();
                const cRect = c.getBoundingClientRect();
                this.el.style.left = `${r.left - cRect.left + c.scrollLeft + r.width / 2}px`;
                this.el.style.top = `${r.top - cRect.top + c.scrollTop + r.height / 2}px`;
            }
        }

        async moveTo(nodeId: string, duration = 500) {
            return new Promise<void>(resolve => {
                void this.el.offsetWidth;
                const node = document.getElementById(nodeId);
                const c = canvasRef.current;
                if (node && c) {
                    const r = node.getBoundingClientRect();
                    const cRect = c.getBoundingClientRect();

                    this.el.style.transition = `left ${duration}ms linear, top ${duration}ms linear`;
                    this.el.style.left = `${r.left - cRect.left + c.scrollLeft + r.width / 2}px`;
                    this.el.style.top = `${r.top - cRect.top + c.scrollTop + r.height / 2}px`;
                }
                setTimeout(resolve, duration);
            });
        }

        async moveBottomElbowTo(nodeId: string, duration = 1000) {
            return new Promise<void>(async resolve => {
                const node = document.getElementById(nodeId);
                const c = canvasRef.current;
                if (!node || !c) {
                    resolve();
                    return;
                }

                const startLeftStr = this.el.style.left;
                const startTopStr = this.el.style.top;
                
                const startX = parseFloat(startLeftStr || '0');
                const startY = parseFloat(startTopStr || '0');

                const r = node.getBoundingClientRect();
                const cRect = c.getBoundingClientRect();
                const targetX = r.left - cRect.left + c.scrollLeft + r.width / 2;
                const targetY = r.top - cRect.top + c.scrollTop + r.height / 2;

                const yMid = startY + 70;

                void this.el.offsetWidth; // Force reflow

                // Segmento 1: Desce até o cotovelo
                const dur1 = duration * 0.25;
                this.el.style.transition = `left ${dur1}ms linear, top ${dur1}ms linear`;
                this.el.style.top = `${yMid}px`;
                await sleep(dur1);

                // Segmento 2: Vai reto na horizontal
                const dur2 = duration * 0.5;
                this.el.style.transition = `left ${dur2}ms linear, top ${dur2}ms linear`;
                this.el.style.left = `${targetX}px`;
                await sleep(dur2);

                // Segmento 3: Sobe/Desce até o destino
                const dur3 = duration * 0.25;
                this.el.style.transition = `left ${dur3}ms linear, top ${dur3}ms linear`;
                this.el.style.top = `${targetY}px`;
                await sleep(dur3);

                resolve();
            });
        }

        setType(colorClass: string) {
            this.el.className = `particle fa-solid fa-file-invoice-dollar ${colorClass}`;
        }

        destroy() {
            this.el.remove();
        }
    }

    // --- Animations ---
    const simulateAuthFlowAnimation = async () => {
        const softposBox = document.getElementById('node-softpos');
        const merchantBox = document.getElementById('node-merchant');
        const switchBox = document.getElementById('node-switch');
        const softhsmBox = document.getElementById('node-softhsm');
        const gatewayVisaBox = document.getElementById('node-gateway-visa');
        const visaNetBox = document.getElementById('node-visanet');
        const dbBox = document.getElementById('node-db');
        const networkLogBox = document.getElementById('node-network-log');

        // 0. Disparo inicial do PDV
        if (softposBox) softposBox.classList.add('node-active-cyan');
        const p = new Particle('node-softpos', 'bg-cyan-400 text-cyan-400');
        await sleep(300);
        if (softposBox) softposBox.classList.remove('node-active-cyan');

        // 1. Chegada no Orquestrador
        await p.moveTo('node-merchant', 400);
        if (merchantBox) merchantBox.classList.add('node-active-purple');

        // FORK DB (Mensageria Assíncrona Fire-and-Forget)
        const forkDb = async () => {
            const pDb = new Particle('node-merchant', 'bg-cyan-400 text-cyan-400');
            await pDb.moveTo('node-db', 600);
            if (dbBox) dbBox.classList.add('node-active-db');
            
            if (!chaosRef.current.db) {
                addLog("[ERROR] DB Core Offline! Falha no Insert.", "error");
                pDb.setType('bg-red-500 text-red-500');
                await sleep(500);
                if (dbBox) dbBox.classList.remove('node-active-db');
                pDb.destroy();
                return;
            }

            metricsRef.current.dbQueue++;
            updateMetrics();
            
            await sleep(500);
            if (dbBox) dbBox.classList.remove('node-active-db');
            pDb.destroy();
        };
        forkDb();

        await sleep(300);
        if (merchantBox) merchantBox.classList.remove('node-active-purple');

        // 2. Encaminhamento para o Switch Adq
        await p.moveTo('node-switch', 400);
        if (switchBox) switchBox.classList.add('node-active-blue');
        
        if (!chaosRef.current.gw) {
            addLog("[ERROR] Switch Adq (C++) Offline. Autorização negada.", "error");
            p.setType('bg-red-500 text-red-500');
            await sleep(500);
            if (switchBox) switchBox.classList.remove('node-active-blue');
            await p.moveTo('node-merchant', 400);
            await p.moveTo('node-softpos', 400);
            p.destroy();
            return;
        }

        // FORK TC57 (Log de Rede Fire-and-Forget) - Desacoplado do Batch
        const forkLog = async () => {
            const pLog = new Particle('node-switch', 'bg-gray-400 text-gray-400');
            await pLog.moveTo('node-network-log', 500);
            if (networkLogBox) networkLogBox.classList.add('node-active-gray');
            await sleep(300);
            if (networkLogBox) networkLogBox.classList.remove('node-active-gray');
            pLog.destroy(); // A bolinha some aqui! O dado foi salvo e o Batch rodará depois separadamente.
            
            metricsRef.current.logQueue++;
            updateMetrics();
        };
        forkLog();

        await sleep(300);

        // 2.1 Tradução de PIN Block no SoftHSM (Desvio síncrono)
        const hsmParticle = new Particle('node-switch', 'bg-red-400 text-red-400');
        await hsmParticle.moveTo('node-softhsm', 300);
        if (softhsmBox) softhsmBox.classList.add('node-active-red');
        await sleep(200);
        if (softhsmBox) softhsmBox.classList.remove('node-active-red');
        await hsmParticle.moveTo('node-switch', 300);
        hsmParticle.destroy();

        // 2.2 Encaminhamento para o Gateway Visa
        await p.moveTo('node-gateway-visa', 400);
        if (gatewayVisaBox) gatewayVisaBox.classList.add('node-active-blue');
        await sleep(300);
        if (gatewayVisaBox) gatewayVisaBox.classList.remove('node-active-blue');
        
        // 2.3 Chegada na VisaNet
        await p.moveTo('node-visanet', 400);
        if (visaNetBox) visaNetBox.classList.add('node-active-blue');
        await sleep(500);
        if (visaNetBox) visaNetBox.classList.remove('node-active-blue');
        
        // 3. CAMINHO DE RETORNO (Autorização Síncrona)
        p.setType('bg-green-400 text-green-400'); // Fica verde indicando sucesso

        // Retorno: VisaNet -> Gateway
        await p.moveTo('node-gateway-visa', 300);
        if (gatewayVisaBox) gatewayVisaBox.classList.add('node-active-blue');
        await sleep(200);
        if (gatewayVisaBox) gatewayVisaBox.classList.remove('node-active-blue');

        // Retorno: Gateway -> Switch
        await p.moveTo('node-switch', 300);
        if (switchBox) switchBox.classList.remove('node-active-blue'); // Retira o brilho ativado lá na ida
        
        // Retorno: Switch -> Merchant
        await p.moveTo('node-merchant', 400);
        if (merchantBox) merchantBox.classList.add('node-active-purple');
        await sleep(300);
        if (merchantBox) merchantBox.classList.remove('node-active-purple');

        // Retorno: Merchant -> SoftPOS
        await p.moveTo('node-softpos', 400);
        if (softposBox) softposBox.classList.add('node-active-cyan');
        
        metricsRef.current.pdvCount++;
        updateMetrics();
        
        await sleep(600);
        if (softposBox) softposBox.classList.remove('node-active-cyan');
        
        p.destroy();
    };

    // Relay Animation (Triggered by Telemetry)
    const simulateRelayAnimation = async () => {
        // 1. CHECAGENS ESTÁTICAS (Sem Mutação de Estado)
        if (metricsRef.current.dbQueue <= 0) return;
        
        // Se o Relay estiver offline, não consome nada! As transações ficam no DB.
        if (!chaosRef.current.relay) {
            return; 
        }

        // 2. CLAIM ATÔMICO: Reserva a mensagem IMEDIATAMENTE
        // Isso impede que disparos concorrentes próximos processem a mesma transação!
        metricsRef.current.dbQueue--;
        updateMetrics();

        // Agora que "seguramos" a reserva, iniciamos o transporte visual
        const p = new Particle('node-db', 'bg-indigo-400 text-indigo-400');
        await p.moveTo('node-relay', 700);

        const relayBox = document.getElementById('node-relay');
        if (relayBox) {
            relayBox.classList.add('node-active-relay');
        }

        // Processamento no Relay (brilho rápido)
        await sleep(600);

        if (relayBox) {
            relayBox.classList.remove('node-active-relay');
        }

        // 3. VERIFICAÇÃO DE DESTINO (RABBITMQ)
        if (!chaosRef.current.rmq) {
            addLog("[ERROR] Outbox Relay: RabbitMQ indisponível. Revertendo para o banco.", "error");
            p.setType('bg-red-500 text-red-500');
            await p.moveTo('node-db', 700);
            
            // DEVOLVE O ITEM AO BANCO pois a entrega falhou! 🔒
            metricsRef.current.dbQueue++;
            updateMetrics();

            p.destroy();
            return;
        }

        // 4. ENTREGA COM SUCESSO NO RMQ
        await p.moveTo('node-rmq', 700);
        p.setType('bg-orange-400 text-orange-400');

        // Faz o RabbitMQ brilhar quando a mensagem chega
        const rmqBox = document.getElementById('node-rmq');
        if (rmqBox) {
            rmqBox.classList.add('node-active-relay');
        }

        // Aumenta a fila do RMQ
        metricsRef.current.rmqQueue++;
        updateMetrics();

        const rmqClock = document.getElementById('rmq-clock-icon');
        if (rmqClock) {
            rmqClock.classList.add('spin-waiting', 'fa-spin');
        }

        // Repousa o arquivo um pouco no nó para dar tempo de visualizar
        await sleep(800);

        // Remove o brilho do nó
        if (rmqBox) {
            rmqBox.classList.remove('node-active-relay');
        }

        p.destroy();
    };

    const simulateListenerAnimation = async () => {
        // BLOQUEIO CRÍTICO 1: Se a fila do RMQ está zerada, o Listener não lê nada!
        if (metricsRef.current.rmqQueue <= 0) return;

        // BLOQUEIO CRÍTICO 2: Se o RabbitMQ estiver DOWN, o Listener não consegue consumir nada dele!
        if (!chaosRef.current.rmq) {
            addLog("[ERROR] Falha de Consumo: RabbitMQ fora do ar.", "error");
            return; // Aborta imediatamente, deixando as mensagens paradas no nó RMQ!
        }

        // Quando o arquivo sai do RabbitMQ, remove da fila visual e real
        if (metricsRef.current.rmqQueue > 0) {
            metricsRef.current.rmqQueue--;
            updateMetrics();
        }

        // Se não há mais ninguém na fila, esconde o relógio
        if (metricsRef.current.rmqQueue === 0) {
            const rmqClock = document.getElementById('rmq-clock-icon');
            if (rmqClock) {
                rmqClock.classList.remove('spin-waiting', 'fa-spin');
            }
        }

        const p = new Particle('node-rmq', 'bg-orange-400 text-orange-400');

        await p.moveTo('node-listener', 700);

        const mdrIcon = document.getElementById('mdr-engine-icon');
        const listenerBox = document.getElementById('node-listener');
        
        if (mdrIcon) {
            mdrIcon.classList.add('spin-calculating', 'fa-spin');
        }
        if (listenerBox) {
            listenerBox.classList.add('node-active-engine');
        }

        p.setType('bg-yellow-400 text-yellow-400 shadow-yellow-500');
        await sleep(1200);

        if (mdrIcon) {
            mdrIcon.classList.remove('spin-calculating', 'fa-spin');
        }
        if (listenerBox) {
            listenerBox.classList.remove('node-active-engine');
        }

        p.setType('bg-green-400 text-green-400');

        const dbNode = document.getElementById('node-db');
        const listenerNode = document.getElementById('node-listener');
        const c = canvasRef.current;

        if (dbNode && listenerNode && c) {
            const rDb = dbNode.getBoundingClientRect();
            const rList = listenerNode.getBoundingClientRect();
            const cRect = c.getBoundingClientRect();

            const dbX = rDb.left - cRect.left + c.scrollLeft + rDb.width / 2;
            const listY = rList.top - cRect.top + c.scrollTop + rList.height / 2;

            p.el.style.transition = 'top 300ms linear';
            p.el.style.top = `${listY + 70}px`;
            await sleep(300);

            p.el.style.transition = 'left 600ms linear';
            p.el.style.left = `${dbX}px`;
            await sleep(600);

            await p.moveTo('node-db', 300);
        } else {
            await p.moveTo('node-db', 900);
        }

        // --- BRILHO NO DB AO RETORNAR O ARQUIVO ---
        const dbBox = document.getElementById('node-db');
        if (dbBox) dbBox.classList.add('node-active-db');
        
        await sleep(500);
        if (dbBox) dbBox.classList.remove('node-active-db');

        p.destroy();
    };

    const runBatch = () => {
        let count = metricsRef.current.logQueue;
        
        if (count === 0) {
            addLog("[INFO] Settlement: O Log de Rede (TC57) está vazio. Nenhuma liquidação a processar.");
            return;
        } else {
            addLog(`[INFO] Spring Batch: Extraindo ${count} registros do Log de Rede para liquidação...`);
        }

        // Apenas o ícone de relógio gira imediatamente indicando que o Job iniciou
        const clockIcon = document.getElementById('batch-clock-icon');
        if (clockIcon) {
            clockIcon.classList.remove('text-gray-600');
            clockIcon.classList.add('text-yellow-400', 'fa-spin');
        }

        for (let i = 0; i < count; i++) {
            setTimeout(() => {
                simulateBatchAnimation(i === count - 1);
            }, i * 700);
        }

        // Duração aproximada do ciclo: Último item começa em (count-1)*700 e leva ~2700ms
        const totalDuration = ((count - 1) * 700) + 2700;

        // Encerra relógio ao término
        setTimeout(() => {
            if (clockIcon) {
                clockIcon.classList.remove('text-yellow-400', 'fa-spin');
                clockIcon.classList.add('text-gray-600');
            }
        }, totalDuration);
    };

    const simulateBatchAnimation = async (isLast: boolean) => {
        if (metricsRef.current.logQueue > 0) {
            metricsRef.current.logQueue--;
            updateMetrics();
        }

        const p = new Particle('node-network-log', 'bg-yellow-400 text-yellow-400 shadow-[0_0_15px_#facc15]'); 
        
        const logBox = document.getElementById('node-network-log');
        if (logBox) logBox.classList.add('node-active-gray');
        await sleep(300);
        if (logBox) logBox.classList.remove('node-active-gray');

        await p.moveTo('node-batch', 600);

        // O Batch só "acende" quando o dado chega nele!
        const batchBox = document.getElementById('node-batch');
        if (batchBox) batchBox.classList.add('node-active-batch');

        p.setType('bg-green-400 text-green-400');
        await sleep(400);

        if (batchBox) batchBox.classList.remove('node-active-batch');

        // Fork: One goes to Payout, one goes to VisaNet
        const tc50Particle = new Particle('node-batch', 'bg-blue-400 text-blue-400');
        tc50Particle.moveBottomElbowTo('node-visanet', 1000).then(async () => {
            const visaNetBox = document.getElementById('node-visanet');
            if (visaNetBox) visaNetBox.classList.add('node-active-blue');
            await sleep(400);
            if (visaNetBox) visaNetBox.classList.remove('node-active-blue');
            tc50Particle.destroy();
        });

        await p.moveTo('node-payout', 600);

        p.setType('bg-emerald-400 text-emerald-400');
        await sleep(500);
        p.destroy();
    };

    return (
        <>
            <Header
                wsConnected={wsConnected}
                onSimulateLocal={simulateLocalTest}
                onRunBatch={runBatch}
                chaos={uiChaos}
                toggleChaos={toggleChaos}
                metrics={uiMetrics}
                onOpenSettings={() => setIsSettingsOpen(true)}
                isTerminalOpen={isTerminalOpen}
                onToggleTerminal={() => setIsTerminalOpen(!isTerminalOpen)}
            />


            <SettingsModal 
                isOpen={isSettingsOpen} 
                onClose={() => setIsSettingsOpen(false)}
                onSave={() => {
                    // Força refresh para carregar as novas configs na inicialização dos sockets
                    window.location.reload();
                }}
            />

            <main ref={canvasRef} className={`flex-1 relative w-full ${isTerminalOpen ? 'overflow-auto' : 'overflow-hidden'}`}>
                {/* Dividers */}
                <div className="absolute inset-x-0 top-[26%] border-b-2 border-dashed border-gray-800 w-full z-0">
                    <div className="absolute left-10 -top-6 text-xs font-bold text-gray-600 uppercase tracking-widest">
                        <i className="fa-solid fa-bolt text-cyan-500 mr-2"></i> Fase 1: Autorização (Síncrona)
                    </div>
                </div>
                <div className="absolute inset-x-0 top-[60%] border-b-2 border-dashed border-gray-800 w-full z-0">
                    <div className="absolute left-10 -top-6 text-xs font-bold text-gray-600 uppercase tracking-widest">
                        <i className="fa-solid fa-network-wired text-purple-500 mr-2"></i> Fase 2: Mensageria (Assíncrona)
                    </div>
                    <div className="absolute left-10 top-2 text-xs font-bold text-gray-600 uppercase tracking-widest">
                        <i className="fa-solid fa-clock text-blue-500 mr-2"></i> Fase 3: Liquidação (Batch / Pull)
                    </div>
                </div>

                <svg ref={svgRef} className="absolute inset-0 w-full h-full pointer-events-none z-0 overflow-visible"></svg>
                <div ref={particlesContainerRef} className="absolute inset-0 pointer-events-none z-50"></div>

                <div className="grid grid-cols-5 gap-6 w-full max-w-7xl mx-auto h-full pt-8 pb-32 relative z-10 items-center justify-items-center">

                    {/* Row 1: Crypto Vault */}
                    <div className="col-start-3 row-start-1 mb-12">
                        <SoftHSM />
                    </div>

                    {/* Row 2: Hot Path */}
                    <div className="col-start-1 row-start-2">
                        <SoftPOS />
                    </div>
                    <div className="col-start-2 row-start-2">
                        <MerchantService />
                    </div>
                    <div 
                        className={`col-start-3 row-start-2 transition-all duration-300 ${!uiChaos.gw ? 'opacity-60 grayscale' : ''}`}
                    >
                        <SwitchAdq />
                    </div>
                    <div className="col-start-4 row-start-2">
                        <GatewayVisa />
                    </div>
                    <div className="col-start-5 row-start-2">
                        <VisaNet />
                    </div>

                    {/* Row 3: Event Path */}
                    <div 
                        className={`col-start-2 row-start-3 mt-12 transition-all duration-300 ${!uiChaos.db ? 'opacity-60 grayscale' : ''}`}
                    >
                        <PostgreSQL queueCount={uiMetrics.dbQueue} />
                    </div>
                    <div 
                        className={`col-start-3 row-start-3 mt-12 transition-all duration-300 ${!uiChaos.relay ? 'opacity-60 grayscale' : ''}`}
                    >
                        <OutboxRelay />
                    </div>
                    <div 
                        className={`col-start-4 row-start-3 mt-12 transition-all duration-300 ${!uiChaos.rmq ? 'opacity-60 grayscale' : ''}`}
                    >
                        <RabbitMQ queueCount={uiMetrics.rmqQueue} />
                    </div>
                    <div className="col-start-5 row-start-3 mt-12">
                        <Settlement /> {/* Settlement Listener */}
                    </div>

                    {/* Row 4: Log */}
                    <div className="col-start-3 row-start-4 mt-8">
                        <NetworkLog queueCount={uiMetrics.logQueue} />
                    </div>

                    {/* Row 5: Batch Path */}
                    <div className="col-start-3 row-start-5 mt-8">
                        <Reconciliation /> {/* Spring Batch */}
                    </div>
                    <div className="col-start-4 row-start-5 mt-8">
                        <Payout />
                    </div>

                </div>
            </main>

            {isTerminalOpen && <Terminal logs={logs} />}
        </>
    );
}
