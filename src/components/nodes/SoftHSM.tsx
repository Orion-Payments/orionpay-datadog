import React from 'react';
import BaseNode from './BaseNode';

export default function SoftHSM() {
    return (
        <BaseNode
            id="node-softhsm"
            icon="fa-solid fa-vault"
            iconColor="text-red-400"
            title="SoftHSM"
            subtitle="Cofre Criptográfico"
            glowClass="glow-red"
        />
    );
}
