import React, { useEffect, useRef } from 'react';

interface Log {
    id: number;
    time: string;
    msg: string;
    type: 'info' | 'warn' | 'error' | 'live';
}

interface TerminalProps {
    logs: Log[];
}

export default function Terminal({ logs }: TerminalProps) {
    const endRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [logs]);

    return (
        <footer className="h-40 bg-black border-t border-gray-800 shrink-0 p-4 font-mono text-xs overflow-y-auto terminal-scroll">
            {logs.map(log => {
                let color = 'text-green-400';
                if (log.type === 'error') color = 'text-red-400';
                if (log.type === 'warn') color = 'text-yellow-400';
                if (log.type === 'live') color = 'text-purple-400 font-bold';

                return (
                    <div key={log.id} className={`mb-1 ${color}`}>
                        <span className="text-gray-500 font-normal">[{log.time}]</span> {log.msg}
                    </div>
                );
            })}
            <div ref={endRef} />
        </footer>
    );
}
