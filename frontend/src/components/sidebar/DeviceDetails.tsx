import * as React from 'react';
import {
    ChevronLeft,
    RefreshCw,
    Crosshair,
    Settings2,
    Copy,
    Check,
    Navigation,
    Trash2,
    Zap,
    Terminal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Device, LocationReport } from '@/types';
import { getIcon, getBatteryIcon, getBatteryColor } from '@/lib/icons';
import dayjs from 'dayjs';
import { FlashFirmwareModal } from './FlashFirmwareModal';
import { SerialMonitorModal } from './SerialMonitorModal';

interface DeviceDetailsProps {
    device: Device;
    reports: LocationReport[];
    focusedLocation: LocationReport | null;
    isLoading: boolean;
    onBack: () => void;
    onSync: () => void;
    onEdit: () => void;
    onLocationFocus: (report: LocationReport) => void;
    onDelete: () => void;
}

export const DeviceDetails = React.memo(function DeviceDetails({
    device,
    reports,
    focusedLocation,
    isLoading,
    onBack,
    onSync,
    onEdit,
    onLocationFocus,
    onDelete,
}: DeviceDetailsProps) {
    const [isFlashModalOpen, setIsFlashModalOpen] = React.useState(false);
    const [isSerialModalOpen, setIsSerialModalOpen] = React.useState(false);
    const [copiedId, setCopiedId] = React.useState<string | null>(null);

    const handleCopy = React.useCallback((id: string, text: string) => {
        navigator.clipboard.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    }, []);

    return (
        <div className="flex-1 flex flex-col min-h-0 animate-in fade-in slide-in-from-right-4 duration-300 bg-zinc-950">
            {/* Detail Header */}
            <div className="p-6 pb-4 border-b border-zinc-800/50 bg-zinc-900/20">
                <div className="mb-4">
                    <button
                        onClick={onBack}
                        className="flex items-center h-8 px-2 -ml-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-md transition-colors w-max relative z-50 cursor-pointer"
                    >
                        <ChevronLeft size={16} className="mr-1 pointer-events-none" /> Back to devices
                    </button>
                </div>

                <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-3">
                        <div
                            className="p-2.5 rounded-full text-white shadow-lg shrink-0"
                            style={{
                                backgroundColor: device.color || '#3b82f6',
                                boxShadow: `0 4px 14px ${device.color || '#3b82f6'}66`,
                            }}
                        >
                            {getIcon(device.icon)}
                        </div>
                        <div className="flex-1 min-w-0">
                            <h2 className="text-lg font-bold text-white leading-tight truncate pr-2">
                                {device.name}
                            </h2>
                            <div className="flex flex-col gap-1 text-xs text-zinc-500 mt-1.5">
                                <span className={`flex items-center gap-1 ${getBatteryColor(device.battery)}`}>
                                    {getBatteryIcon(device.battery, { size: 12 })}
                                    {device.battery}
                                </span>
                                <span className="break-all font-mono bg-zinc-900 px-1.5 py-0.5 rounded text-zinc-400 w-max border border-zinc-800">
                                    {device.code || device.id.split('-').pop()}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-zinc-800/50 pt-3 mt-1">
                        <div className="text-[11px] text-zinc-600 whitespace-nowrap">
                            Cập nhật: {device.lastSeen ? dayjs(device.lastSeen).format('HH:mm:ss DD/MM/YYYY') : 'Chưa có dữ liệu'}
                        </div>
                        <div className="flex gap-0.5 shrink-0">
                            {reports.length > 0 && (
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => {
                                        const r = reports[0];
                                        window.open(
                                            `https://www.google.com/maps/dir/?api=1&destination=${r.latitude},${r.longitude}`,
                                            '_blank',
                                        );
                                    }}
                                    className="h-8 w-8 text-zinc-400 hover:text-blue-400 hover:bg-blue-500/10 rounded-full"
                                    title="Get Directions"
                                >
                                    <Navigation size={16} />
                                </Button>
                            )}
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={onEdit}
                                className="h-8 w-8 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-full"
                                title="Edit Device"
                            >
                                <Settings2 size={16} />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setIsFlashModalOpen(true)}
                                className="h-8 w-8 text-zinc-400 hover:text-amber-400 hover:bg-amber-400/10 rounded-full"
                                title="Flash Firmware"
                            >
                                <Zap size={16} />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setIsSerialModalOpen(true)}
                                className="h-8 w-8 text-zinc-400 hover:text-emerald-400 hover:bg-emerald-400/10 rounded-full"
                                title="Serial Monitor"
                            >
                                <Terminal size={16} />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={onDelete}
                                className="h-8 w-8 text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-full"
                                title="Delete Device"
                            >
                                <Trash2 size={16} />
                            </Button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Controls */}
            <div className="px-6 py-4 flex items-center justify-between border-b border-zinc-800/30">
                <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                    Location History
                </h3>
                <Button
                    variant="secondary"
                    size="sm"
                    onClick={onSync}
                    disabled={isLoading}
                    className="h-7 px-3 text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                >
                    <RefreshCw
                        className={`h-3 w-3 mr-1.5 ${isLoading ? 'animate-spin text-zinc-400' : 'text-zinc-400'}`}
                        style={isLoading ? { color: device.color || '#3b82f6' } : {}}
                    />
                    {isLoading ? 'Syncing...' : 'Sync Now'}
                </Button>
            </div>

            {/* History Timeline */}
            <div className="flex-1 min-h-0">
                <ScrollArea className="h-full px-6">
                    <div className="relative border-l border-zinc-800 ml-3 py-4 flex flex-col gap-6">
                        {reports.length === 0 ? (
                            <div className="pl-6 text-sm text-zinc-500 italic">
                                No location data found.
                            </div>
                        ) : (
                            reports.map((r, i) => {
                                const isFocused = focusedLocation?.timestamp === r.timestamp;
                                return (
                                    <div
                                        key={i}
                                        onClick={() => onLocationFocus(r)}
                                        className="relative pl-6 cursor-pointer group"
                                    >
                                        {/* Timeline dot */}
                                        <div
                                            className={`absolute -left-[5px] top-1 w-2.5 h-2.5 rounded-full border-2 transition-all duration-300 ${
                                                isFocused
                                                    ? 'border-zinc-900 scale-150'
                                                    : 'bg-zinc-800 border-zinc-950 group-hover:border-zinc-700 group-hover:bg-zinc-600'
                                            }`}
                                            style={
                                                isFocused
                                                    ? {
                                                          backgroundColor:
                                                              device.color || '#3b82f6',
                                                          boxShadow: `0 0 10px ${device.color || '#3b82f6'}80`,
                                                          borderColor: '#18181b',
                                                      }
                                                    : {}
                                            }
                                        />

                                        <div
                                            className={`flex flex-col p-3 rounded-lg border transition-all duration-200 ${
                                                isFocused
                                                    ? 'bg-zinc-900/60'
                                                    : 'bg-zinc-900/30 border-zinc-800/50 group-hover:bg-zinc-800/60 group-hover:border-zinc-700'
                                            }`}
                                            style={
                                                isFocused
                                                    ? {
                                                          borderColor: `${device.color || '#3b82f6'}40`,
                                                          backgroundColor: `${device.color || '#3b82f6'}1a`,
                                                      }
                                                    : {}
                                            }
                                        >
                                            <div className="flex items-center justify-between mb-1.5">
                                                <span
                                                    className={`text-sm font-medium ${isFocused ? '' : 'text-zinc-200'}`}
                                                    style={
                                                        isFocused
                                                            ? { color: device.color || '#3b82f6' }
                                                            : {}
                                                    }
                                                >
                                                    {dayjs(r.timestamp).format('HH:mm:ss')}
                                                </span>
                                                <span className="text-xs text-zinc-500">
                                                    {dayjs(r.timestamp).format('DD/MM/YYYY')}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between text-xs text-zinc-500">
                                                <span
                                                    className="flex items-center gap-1"
                                                    title="Accuracy"
                                                >
                                                    <Crosshair size={12} /> ±
                                                    {Math.round(r.accuracy)}m
                                                </span>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-5 w-5 text-zinc-500 hover:text-zinc-300 rounded"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleCopy(i.toString(), `${r.latitude}, ${r.longitude}`);
                                                    }}
                                                    title="Copy coordinates"
                                                >
                                                    {copiedId === i.toString() ? (
                                                        <Check size={12} className="text-emerald-500" />
                                                    ) : (
                                                        <Copy size={12} />
                                                    )}
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </ScrollArea>
            </div>
            
            <FlashFirmwareModal
                open={isFlashModalOpen}
                onOpenChange={setIsFlashModalOpen}
                device={device}
            />
            <SerialMonitorModal
                open={isSerialModalOpen}
                onOpenChange={setIsSerialModalOpen}
            />
        </div>
    );
});
