import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
    title: 'OrionPay - Arquitetura Transactional Outbox (Live APM)',
    description: 'Monitoramento em tempo real e arquitetura visual.',
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="pt-BR">
            <head>
                <link 
                    rel="stylesheet" 
                    href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" 
                />
            </head>
            <body className="text-white font-sans overflow-hidden flex flex-col h-screen w-screen bg-[#030712]">
                {children}
            </body>
        </html>
    );
}
