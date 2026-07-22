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
        <div className="flex-1 flex flex-col min-h-0 animate-in fade-in slide-in-from-right-4 duration-300 bg-paper">
            {/* Detail Header */}
            <div className="p-6 pb-4 border-b border-rule bg-muted">
                <div className="mb-4">
                    <button
                        onClick={onBack}
                        className="flex items-center h-8 px-2 -ml-2 text-muted-foreground hover:text-ink hover:bg-paper rounded-md transition-colors w-max relative z-50 cursor-pointer text-sm font-medium"
                    >
                        <ChevronLeft size={16} className="mr-1 pointer-events-none" /> Back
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
                            <h2 className="text-lg font-bold text-ink leading-tight truncate pr-2">
                                {device.name}
                            </h2>
                            <div className="flex flex-col gap-1 text-xs text-muted-foreground mt-1.5">
                                <span
                                    className={`flex items-center gap-1 font-mono ${getBatteryColor(device.batteryStatus || 'full')}`}
                                >
                                    {getBatteryIcon(device.batteryStatus || 'full', { size: 12 })}
                                </span>
                                <span className="break-all font-mono bg-paper px-1.5 py-0.5 rounded text-accent w-max border border-rule">
                                    {device.code || device.id.split('-').pop()}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between border-t border-rule pt-3 mt-1 gap-x-2 gap-y-3">
                        <div className="text-[11px] text-muted-foreground whitespace-nowrap font-mono">
                            Last seen:{' '}
                            {device.latestReportAt
                                ? dayjs(device.latestReportAt).format('HH:mm:ss DD/MM/YYYY')
                                : 'No data'}
                        </div>
                        <div className="flex flex-nowrap gap-0.5">
                            {reports.length > 0 && (
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => {
                                        const r = reports[0];
                                        window.open(
                                            `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lon}`,
                                            '_blank',
                                        );
                                    }}
                                    className="h-8 w-8 text-muted-foreground hover:text-accent hover:bg-paper rounded-full border border-transparent hover:border-rule"
                                    title="Get Directions"
                                >
                                    <Navigation size={16} />
                                </Button>
                            )}
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={onEdit}
                                className="h-8 w-8 text-muted-foreground hover:text-ink hover:bg-paper rounded-full border border-transparent hover:border-rule"
                                title="Edit Device"
                            >
                                <Settings2 size={16} />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setIsFlashModalOpen(true)}
                                className="h-8 w-8 text-muted-foreground hover:text-amber-600 hover:bg-paper rounded-full border border-transparent hover:border-rule"
                                title="Flash Firmware"
                            >
                                <Zap size={16} />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setIsSerialModalOpen(true)}
                                className="h-8 w-8 text-muted-foreground hover:text-emerald-600 hover:bg-paper rounded-full border border-transparent hover:border-rule"
                                title="Serial Monitor"
                            >
                                <Terminal size={16} />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={onDelete}
                                className="h-8 w-8 text-muted-foreground hover:text-red-600 hover:bg-paper rounded-full border border-transparent hover:border-rule"
                                title="Delete Device"
                            >
                                <Trash2 size={16} />
                            </Button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Controls */}
            <div className="px-6 py-4 flex items-center justify-between border-b border-rule bg-paper">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider font-mono">
                    Location History
                </h3>
                <Button
                    variant="secondary"
                    size="sm"
                    onClick={onSync}
                    disabled={isLoading}
                    className="h-7 px-3 text-xs bg-muted hover:bg-rule text-ink border border-rule font-mono rounded-md"
                >
                    <RefreshCw
                        className={`h-3 w-3 mr-1.5 ${isLoading ? 'animate-spin text-accent' : 'text-muted-foreground'}`}
                        style={isLoading ? { color: `var(--accent)` } : {}}
                    />
                    {isLoading ? 'Syncing...' : 'Sync Now'}
                </Button>
            </div>

            {/* History Timeline */}
            <div className="flex-1 min-h-0 bg-paper">
                <ScrollArea className="h-full px-6">
                    <div className="relative border-l border-rule ml-3 py-4 flex flex-col gap-6">
                        {reports.length === 0 ? (
                            <div className="pl-6 text-sm text-zinc-500 italic">
                                No location data found.
                            </div>
                        ) : (
                            reports.map((r, i) => {
                                const isFocused =
                                    focusedLocation && focusedLocation.startAt === r.startAt;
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
                                                    ? 'scale-125'
                                                    : 'bg-muted border-rule group-hover:border-accent group-hover:bg-paper'
                                            }`}
                                            style={
                                                isFocused
                                                    ? {
                                                          backgroundColor: `var(--accent)`,
                                                          borderColor: `var(--paper)`,
                                                      }
                                                    : {}
                                            }
                                        />

                                        <div
                                            className={`flex flex-col p-3 rounded-md border transition-all duration-200 ${
                                                isFocused
                                                    ? 'bg-muted border-accent shadow-sm'
                                                    : 'card-technical border-rule'
                                            }`}
                                            style={
                                                isFocused
                                                    ? {
                                                          backgroundColor: `color-mix(in oklch, var(--accent) 5%, var(--paper))`,
                                                      }
                                                    : {}
                                            }
                                        >
                                            <div className="flex items-center justify-between mb-1.5 font-mono">
                                                <span
                                                    className={`text-sm font-medium ${isFocused ? 'text-accent' : 'text-ink'}`}
                                                >
                                                    {dayjs(r.startAt).format('HH:mm:ss')}
                                                </span>
                                                <span className="text-xs text-muted-foreground">
                                                    {dayjs(r.startAt).format('DD/MM/YYYY')}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between text-xs text-muted-foreground font-mono">
                                                <span
                                                    className="flex items-center gap-1"
                                                    title="Accuracy"
                                                >
                                                    <Crosshair size={12} /> ±{Math.round(r.acc)}m
                                                </span>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-5 w-5 text-muted-foreground hover:text-ink hover:!bg-transparent"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleCopy(
                                                            i.toString(),
                                                            `${r.lat}, ${r.lon}`,
                                                        );
                                                    }}
                                                    title="Copy coordinates"
                                                >
                                                    {copiedId === i.toString() ? (
                                                        <Check size={12} className="text-accent" />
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
            <SerialMonitorModal open={isSerialModalOpen} onOpenChange={setIsSerialModalOpen} />
        </div>
    );
});
