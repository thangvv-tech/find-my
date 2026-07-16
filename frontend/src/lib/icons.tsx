import * as React from 'react';
import {
    Key,
    Briefcase,
    Bike,
    Tag,
    BatteryFull,
    BatteryMedium,
    BatteryLow,
    BatteryWarning,

    Car,
    Watch,
    Smartphone,
    Laptop,
    Dog,
    Headphones,
    LucideProps,
} from 'lucide-react';

export const getIcon = (iconStr: string, props?: LucideProps) => {
    const defaultProps = { size: 16, ...props };
    switch (iconStr) {
        case 'key':
            return <Key {...defaultProps} />;
        case 'bag':
            return <Briefcase {...defaultProps} />;
        case 'bike':
            return <Bike {...defaultProps} />;
        case 'car':
            return <Car {...defaultProps} />;
        case 'watch':
            return <Watch {...defaultProps} />;
        case 'smartphone':
            return <Smartphone {...defaultProps} />;
        case 'laptop':
            return <Laptop {...defaultProps} />;
        case 'dog':
            return <Dog {...defaultProps} />;
        case 'headphones':
            return <Headphones {...defaultProps} />;
        default:
            return <Tag {...defaultProps} />;
    }
};

export const getBatteryColor = (val: 'full' | 'medium' | 'low' | 'critical') => {
    if (val === 'full')     return 'text-emerald-500';
    if (val === 'medium')   return 'text-lime-500';
    if (val === 'low')      return 'text-amber-500';
    return 'text-rose-500';
};

export const getBatteryIcon = (val: 'full' | 'medium' | 'low' | 'critical', props?: LucideProps) => {
    if (val === 'full')     return <BatteryFull {...props} />;
    if (val === 'medium')   return <BatteryMedium {...props} />;
    if (val === 'low')      return <BatteryLow {...props} />;
    return <BatteryWarning {...props} />;
};

export const AVAILABLE_ICONS = [
    { id: 'key', label: 'Key', icon: <Key size={18} /> },
    { id: 'bag', label: 'Bag', icon: <Briefcase size={18} /> },
    { id: 'bike', label: 'Bike', icon: <Bike size={18} /> },
    { id: 'car', label: 'Car', icon: <Car size={18} /> },
    { id: 'watch', label: 'Watch', icon: <Watch size={18} /> },
    { id: 'smartphone', label: 'Phone', icon: <Smartphone size={18} /> },
    { id: 'laptop', label: 'Laptop', icon: <Laptop size={18} /> },
    { id: 'dog', label: 'Pet', icon: <Dog size={18} /> },
    { id: 'headphones', label: 'Audio', icon: <Headphones size={18} /> },
    { id: 'tag', label: 'Tag', icon: <Tag size={18} /> },
];
