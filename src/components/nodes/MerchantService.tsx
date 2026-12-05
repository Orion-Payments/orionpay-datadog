import React from 'react';
import BaseNode from './BaseNode';

export default function MerchantService() {
    return (
        <BaseNode
            id="node-merchant"
            icon="fa-solid fa-microchip"
            iconColor="text-purple-400"
            title="Merchant Service"
            subtitle="API Orquestradora"
            glowClass="glow-purple"
        />
    );
}
