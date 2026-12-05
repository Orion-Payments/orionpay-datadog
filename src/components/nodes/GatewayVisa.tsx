import React from 'react';
import BaseNode from './BaseNode';

export default function GatewayVisa() {
    return (
        <BaseNode
            id="node-gateway-visa"
            icon="fa-brands fa-cc-visa"
            iconColor="text-blue-600"
            title="Gateway Visa"
            subtitle="Conector Bandeira"
            glowClass="glow-blue"
        />
    );
}
