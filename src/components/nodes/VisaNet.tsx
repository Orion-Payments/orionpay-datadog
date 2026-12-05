import React from 'react';
import BaseNode from './BaseNode';

export default function VisaNet() {
    return (
        <BaseNode
            id="node-visanet"
            icon="fa-solid fa-globe"
            iconColor="text-blue-400"
            title="VisaNet"
            subtitle="Rede Externa"
            glowClass="glow-blue"
        />
    );
}
