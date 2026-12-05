import React from 'react';

interface HeaderProps {
    wsConnected: boolean;
    onSimulateLocal: () => void;
    onRunBatch: () => void;
    chaos: { gw: boolean; db: boolean; relay: boolean; rmq: boolean };
    toggleChaos: (key: 'gw' | 'db' | 'relay' | 'rmq') => void;
    metrics: { pdvCount: number; dbQueue: number; rmqQueue: number; totalVolume: number; lastEvent: string };
    onOpenSettings: () => void;
    isTerminalOpen: boolean;
    onToggleTerminal: () => void;
}

export default function Header({ wsConnected, onSimulateLocal, onRunBatch, chaos, toggleChaos, metrics, onOpenSettings, isTerminalOpen, onToggleTerminal }: HeaderProps) {
    return (
        <header className="bg-gray-900 border-b border-gray-800 p-4 shrink-0 shadow-lg z-20 relative">
            <div className="max-w-screen-2xl mx-auto flex justify-between items-center">
                
                <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 shadow-[0_0_20px_rgba(99,102,241,0.5)] flex items-center justify-center">
                        <i className="fa-solid fa-network-wired text-white"></i>
                    </div>
                    <div>
                        <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-purple-400 tracking-wide">OrionPay Datadog</h1>
                        <div className="text-xs text-gray-500 font-mono flex items-center">
                            Transactional Outbox <span className="mx-2">|</span> 
                            <div className={`w-2 h-2 rounded-full mr-1 ${wsConnected ? 'bg-green-500 shadow-[0_0_5px_rgba(34,197,94,1)]' : 'bg-red-500 shadow-[0_0_5px_rgba(239,68,68,1)]'}`}></div> 
                            <span className={wsConnected ? 'text-green-400 text-[10px]' : 'text-gray-400 text-[10px]'}>
                                {wsConnected ? 'WS CONNECTED' : 'WS OFFLINE'}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center space-x-5">
                    {/* Metrics */}
                    <div className="flex space-x-3">
                        <div className="bg-gray-800/50 rounded p-2 border border-gray-700 min-w-[90px] flex flex-col items-center justify-center">
                            <span className="text-[9px] text-gray-400 uppercase">Transações Live</span>
                            <span className="text-lg font-bold text-cyan-400">{metrics.pdvCount}</span>
                        </div>
                        <div className="bg-gray-800/50 rounded p-2 border border-gray-700 min-w-[100px] flex flex-col items-center justify-center">
                            <span className="text-[9px] text-gray-400 uppercase">Volume (R$)</span>
                            <span className="text-lg font-bold text-green-400">{metrics.totalVolume.toFixed(2).replace('.', ',')}</span>
                        </div>
                        <div className="bg-gray-800/50 rounded p-2 border border-red-900/50 min-w-[90px] flex flex-col items-center justify-center">
                            <span className="text-[9px] text-gray-400 uppercase text-center leading-tight">Presos no DB</span>
                            <span className="text-lg font-bold text-red-400">{metrics.dbQueue}</span>
                        </div>
                        <div className="bg-gray-800/50 rounded p-2 border border-gray-700 min-w-[90px] flex flex-col items-center justify-center">
                            <span className="text-[9px] text-gray-400 uppercase">Fila RMQ</span>
                            <span className="text-lg font-bold text-orange-400">{metrics.rmqQueue}</span>
                        </div>
                    </div>

                    {/* Settings */}
                    <div className="h-8 w-px bg-gray-800" />
                    
                    {/* Simular Local */}
                    <button 
                        onClick={onSimulateLocal}
                        className="w-10 h-10 rounded-lg border border-gray-700 bg-gray-800 text-cyan-400 hover:text-cyan-300 hover:bg-gray-700 hover:border-cyan-500/50 flex items-center justify-center transition-all active:scale-95"
                        title="Simular Transação Local"
                    >
                        <i className="fa-solid fa-rocket text-lg"></i>
                    </button>

                    {/* Rodar Batch (Fase 3) */}
                    <button 
                        onClick={onRunBatch}
                        className="w-10 h-10 rounded-lg border border-gray-700 bg-gray-800 text-yellow-400 hover:text-yellow-300 hover:bg-gray-700 hover:border-yellow-500/50 flex items-center justify-center transition-all active:scale-95"
                        title="Simular Liquidação (Batch / Pull)"
                    >
                        <i className="fa-solid fa-business-time text-lg"></i>
                    </button>

                    {/* Settings */}
                    <button 
                        onClick={onOpenSettings}
                        className="w-10 h-10 rounded-lg border border-gray-700 bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700 hover:border-indigo-500/50 flex items-center justify-center transition-all active:scale-95"
                        title="Configurações de Conexão"
                    >
                        <i className="fa-solid fa-gear text-lg"></i>
                    </button>

                    {/* Toggle Terminal */}
                    <button 
                        onClick={onToggleTerminal}
                        className={`w-10 h-10 rounded-lg border border-gray-700 ${isTerminalOpen ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'} flex items-center justify-center transition-all active:scale-95`}
                        title="Ver Logs / Terminal"
                    >
                        <i className="fa-solid fa-terminal text-lg"></i>
                    </button>
                </div>
            </div>
        </header>
    );
}
