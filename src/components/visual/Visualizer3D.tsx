'use client';

import React, { useRef, useState, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Text, RoundedBox, Sphere, Trail, Float } from '@react-three/drei';
import * as THREE from 'three';

// --- Configurations ---
export const NODE_POSITIONS: { [key: string]: [number, number, number] } = {
    'node-softpos': [-6, 3, 0],
    'node-merchant': [-2, 3, 0],
    'node-gateway': [3, 3, 0],
    'node-db': [-6, -1, 0],
    'node-relay': [-2, -1, 0],
    'node-rmq': [3, -1, 0],
    'node-listener': [7, -1, 0],
    'node-batch': [-6, -5, 0],
    'node-payout': [-2, -5, 0]
};

interface NodeConfig {
    id: string;
    label: string;
    color: string;
    icon: string;
}

const NODES: NodeConfig[] = [
    { id: 'node-softpos', label: 'SoftPOS', color: '#06b6d4', icon: '📱' },
    { id: 'node-merchant', label: 'Merchant Service', color: '#a855f7', icon: '⚙️' },
    { id: 'node-gateway', label: 'Gateway', color: '#3b82f6', icon: '🛡️' },
    { id: 'node-db', label: 'PostgreSQL', color: '#6366f1', icon: '🗄️' },
    { id: 'node-relay', label: 'Outbox Relay', color: '#f97316', icon: '🚚' },
    { id: 'node-rmq', label: 'RabbitMQ', color: '#f97316', icon: '✉️' },
    { id: 'node-listener', label: 'Settlement', color: '#22c55e', icon: '👂' },
    { id: 'node-batch', label: 'Spring Batch', color: '#eab308', icon: '⏳' },
    { id: 'node-payout', label: 'Payout', color: '#10b981', icon: '💸' }
];

const CONNECTIONS = [
    ['node-softpos', 'node-merchant'],
    ['node-merchant', 'node-gateway'],
    ['node-merchant', 'node-db'],
    ['node-db', 'node-relay'],
    ['node-relay', 'node-rmq'],
    ['node-rmq', 'node-listener'],
    ['node-listener', 'node-db'],
    ['node-db', 'node-batch'],
    ['node-batch', 'node-payout']
];

// --- Subcomponents ---

function Node({ position, config, isActive }: { position: [number, number, number], config: NodeConfig, isActive?: boolean }) {
    return (
        <Float speed={1.5} rotationIntensity={0.2} floatIntensity={0.3}>
            <group position={position}>
                {/* Outer Glass Shell */}
                <RoundedBox args={[2.2, 1.3, 0.5]} radius={0.1} smoothness={4}>
                    <meshPhysicalMaterial 
                        transmission={0.8}
                        thickness={0.5}
                        roughness={0.1}
                        envMapIntensity={1}
                        clearcoat={1}
                        color="#1f2937"
                        transparent
                        opacity={0.6}
                    />
                </RoundedBox>

                {/* Inner Glow / Accent Ring */}
                <mesh scale={[isActive ? 1.05 : 1, isActive ? 1.05 : 1, 1]}>
                    <boxGeometry args={[2.2, 1.3, 0.5]} />
                    <meshBasicMaterial 
                        color={config.color} 
                        wireframe 
                        transparent 
                        opacity={isActive ? 0.8 : 0.2} 
                    />
                </mesh>

                {/* Active Core Glow */}
                {isActive && (
                    <pointLight color={config.color} intensity={1.5} distance={4} />
                )}

                {/* Label */}
                <Text
                    position={[0, 0.2, 0.26]}
                    fontSize={0.22}
                    fontWeight="bold"
                    color="white"
                    anchorX="center"
                    anchorY="middle"
                >
                    {config.label}
                </Text>
                <Text
                    position={[0, -0.3, 0.26]}
                    fontSize={0.3}
                    anchorX="center"
                    anchorY="middle"
                >
                    {config.icon}
                </Text>
            </group>
        </Float>
    );
}

function Connection({ start, end }: { start: [number, number, number], end: [number, number, number] }) {
    const points = useMemo(() => [
        new THREE.Vector3(...start),
        new THREE.Vector3(...end)
    ], [start, end]);

    const curve = useMemo(() => new THREE.CatmullRomCurve3(points), [points]);

    return (
        <mesh>
            <tubeGeometry args={[curve, 20, 0.04, 8, false]} />
            <meshBasicMaterial color="#374151" transparent opacity={0.3} />
        </mesh>
    );
}

interface FlightData {
    id: number;
    from: string;
    to: string;
    color: string;
    duration: number;
    onDone: () => void;
}

function FlyingParticle({ data }: { data: FlightData }) {
    const meshRef = useRef<THREE.Mesh>(null);
    const startTime = useRef(Date.now());
    
    const startPos = new THREE.Vector3(...NODE_POSITIONS[data.from]);
    const endPos = new THREE.Vector3(...NODE_POSITIONS[data.to]);

    useFrame(() => {
        if (!meshRef.current) return;
        
        const elapsed = Date.now() - startTime.current;
        let progress = elapsed / data.duration;
        
        if (progress >= 1) {
            progress = 1;
            data.onDone(); // Removido da lista externamente
        }

        // Lerp along straight line
        meshRef.current.position.lerpVectors(startPos, endPos, progress);
        
        // Add nice vertical arc
        const arc = Math.sin(progress * Math.PI) * 0.5;
        meshRef.current.position.y += arc;
        meshRef.current.position.z = 0.5; // Lifted off plane
    });

    return (
        <Trail width={1.5} length={4} color={data.color} attenuation={(t) => t}>
            <Sphere ref={meshRef} args={[0.12, 16, 16]}>
                <meshBasicMaterial color={data.color} />
                <pointLight color={data.color} intensity={2} distance={3} />
            </Sphere>
        </Trail>
    );
}

export default function Visualizer3D({ activeNodes, activeParticles, onParticleDone }: { 
    activeNodes: Set<string>, 
    activeParticles: FlightData[],
    onParticleDone: (id: number) => void
}) {
    return (
        <div className="w-full h-full bg-[#030712] relative">
            <div className="absolute top-4 right-4 z-10 bg-indigo-900/40 border border-indigo-500/30 px-3 py-1.5 rounded-full text-[10px] font-mono text-indigo-300 backdrop-blur-md pointer-events-none flex items-center gap-2">
                <i className="fa-solid fa-cube"></i>
                RENDERIZADOR 3D ATIVO (ARRASTE PARA GIRAR)
            </div>
            
            <Canvas camera={{ position: [0, 0, 12], fov: 45 }}>
                <color attach="background" args={['#030712']} />
                
                {/* Space Grid for context */}
                <gridHelper args={[40, 40, '#111827', '#0c1018']} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -1]} />
                
                <ambientLight intensity={0.4} />
                <pointLight position={[10, 10, 10]} intensity={0.8} />
                <directionalLight position={[-5, 5, 5]} intensity={0.5} />

                {/* Nodes Rendering */}
                {NODES.map(n => (
                    <Node 
                        key={n.id} 
                        config={n} 
                        position={NODE_POSITIONS[n.id]} 
                        isActive={activeNodes.has(n.id)} 
                    />
                ))}

                {/* Connection Pipes */}
                {CONNECTIONS.map(([s, e], i) => (
                    <Connection 
                        key={i} 
                        start={NODE_POSITIONS[s]} 
                        end={NODE_POSITIONS[e]} 
                    />
                ))}

                {/* Dynamic Particles (The flow logic) */}
                {activeParticles.map(p => (
                    <FlyingParticle key={p.id} data={p} />
                ))}

                <OrbitControls 
                    enablePan={true} 
                    enableZoom={true} 
                    maxDistance={25} 
                    minDistance={5} 
                    maxPolarAngle={Math.PI / 1.5}
                />
            </Canvas>
        </div>
    );
}
