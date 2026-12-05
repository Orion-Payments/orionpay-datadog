import React from 'react';

interface BaseNodeProps {
    id: string;
    icon: string;
    iconColor: string;
    title: string;
    subtitle: string;
    glowClass: string;
    extraClasses?: string;
    children?: React.ReactNode;
}

export default function BaseNode({
    id,
    icon,
    iconColor,
    title,
    subtitle,
    glowClass,
    extraClasses = '',
    children
}: BaseNodeProps) {
    return (
        <div id={id} className={`node ${glowClass} ${extraClasses}`}>
            {children}
            <i className={`${icon} node-icon ${iconColor}`}></i>
            <span className="node-title">{title}</span>
            <span className="node-subtitle">{subtitle}</span>
        </div>
    );
}
