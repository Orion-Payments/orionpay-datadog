import React from 'react';
import BaseNode from './BaseNode';

export default function Reconciliation() {
    return (
        <BaseNode
            id="node-batch"
            icon="fa-solid fa-server"
            iconColor="text-yellow-400"
            title="Spring Batch"
            subtitle="Job Noturno (Recon)"
            glowClass="glow-yellow"
            extraClasses="relative"
        >
            <i id="batch-clock-icon" className="fa-solid fa-clock absolute -top-3 -right-3 text-gray-600 text-2xl transition-all duration-300 bg-gray-900 rounded-full"></i>
        </BaseNode>
    );
}
