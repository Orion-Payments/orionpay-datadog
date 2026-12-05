import React from 'react';
import BaseNode from './BaseNode';

export default function OutboxRelay() {
    return (
        <BaseNode
            id="node-relay"
            icon="fa-solid fa-truck-fast"
            iconColor="text-orange-400"
            title="Outbox Relay"
            subtitle="Debezium / Worker"
            glowClass="glow-orange"
        />
    );
}
