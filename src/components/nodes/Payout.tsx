import React from 'react';
import BaseNode from './BaseNode';

export default function Payout() {
    return (
        <BaseNode
            id="node-payout"
            icon="fa-solid fa-building-columns"
            iconColor="text-emerald-400"
            title="Payout & Ledger"
            subtitle="Liquidação Financeira"
            glowClass="glow-emerald"
        />
    );
}
