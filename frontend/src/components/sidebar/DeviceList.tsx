import * as React from 'react';
import dayjs from 'dayjs';
import { Upload, Plus, Search } from 'lucide-react';
import { Device } from '@/types';
import { getIcon, getBatteryIcon, getBatteryColor } from '@/lib/icons';
import { THEME } from '@/config/theme';
import { ScrollArea } from '@/components/ui/scroll-area';

interface DeviceListProps {
    devices: Device[];
    isFetching?: boolean;
    initialQuery?: string;
    initialIcon?: string;
    initialBattery?: string;
    selectedDeviceId: string | null;
    onDeviceSelect: (id: string) => void;
    onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onCreateDevice: () => void;
    onSearch: (q: string, icon: string, battery: string) => void;
}

export const DeviceList = React.memo(function DeviceList({
    devices,
    isFetching,
    initialQuery = '',
    initialIcon = 'all',
    initialBattery = 'all',
    selectedDeviceId,
    onDeviceSelect,
    onFileUpload,
    onCreateDevice,
    onSearch,
}: DeviceListProps) {
    const [searchQuery, setSearchQuery] = React.useState(initialQuery);
    const [iconFilter, setIconFilter] = React.useState(initialIcon);
    const [batteryFilter, setBatteryFilter] = React.useState(initialBattery);

    const isInitialMount = React.useRef(true);
    const debounceTimeout = React.useRef<NodeJS.Timeout | null>(null);
    const lastSearchedQuery = React.useRef<string>('');

    const triggerSearch = React.useCallback(
        (query: string, icon: string, battery: string) => {
            const cacheKey = `${query}|${icon}|${battery}`;
            if (lastSearchedQuery.current === cacheKey) return;
            lastSearchedQuery.current = cacheKey;
            onSearch(query, icon, battery);
        },
        [onSearch],
    );

    React.useEffect(() => {
        if (isInitialMount.current) {
            isInitialMount.current = false;
            return;
        }

        if (debounceTimeout.current) {
            clearTimeout(debounceTimeout.current);
        }

        debounceTimeout.current = setTimeout(() => {
            triggerSearch(searchQuery, iconFilter, batteryFilter);
        }, 800);

        return () => {
            if (debounceTimeout.current) {
                clearTimeout(debounceTimeout.current);
            }
        };
    }, [searchQuery, iconFilter, batteryFilter, triggerSearch]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            if (debounceTimeout.current) {
                clearTimeout(debounceTimeout.current);
            }
            triggerSearch(searchQuery, iconFilter, batteryFilter);
        }
    };

    const hasActiveSearchOrFilter =
        searchQuery.trim() !== '' || iconFilter !== 'all' || batteryFilter !== 'all';

    if (devices.length === 0 && !hasActiveSearchOrFilter && !isFetching) {
        return (
            <div className="flex-1 p-4">
                <div className="bg-muted border border-rule rounded-xl p-4 text-center">
                    <div className="w-12 h-12 bg-paper rounded-full flex items-center justify-center mx-auto mb-3 border border-rule-2">
                        <Plus size={24} className="text-muted-foreground" />
                    </div>
                    <h3 className="text-sm font-medium text-ink mb-1">No Trackers Found</h3>
                    <p className="text-xs text-muted-foreground mb-4">
                        Add your first tracking device to start monitoring locations.
                    </p>

                    <div className="flex flex-col gap-2">
                        <button
                            onClick={onCreateDevice}
                            className="w-full flex items-center justify-center gap-2 py-2 px-4 btn--technical shadow-sm"
                        >
                            <Plus size={16} />
                            Create Device
                        </button>
                        <label className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-paper border border-rule hover:border-accent transition-colors rounded-md text-sm font-medium text-ink cursor-pointer">
                            <Upload size={16} />
                            Import .json
                            <input
                                type="file"
                                className="hidden"
                                accept=".json"
                                onChange={onFileUpload}
                            />
                        </label>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col min-h-0 animate-in fade-in slide-in-from-left-4 duration-300">
            <div className="p-6 pb-2">
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-4 font-mono">
                    My Devices
                </h2>
                <div className="relative mb-3">
                    <Search
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                        size={16}
                    />
                    <input
                        type="text"
                        placeholder="Search devices..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                        className="w-full bg-muted border border-rule rounded-md py-2 pl-9 pr-4 text-sm text-ink placeholder:text-muted-foreground focus:outline-none focus:border-accent focus:bg-paper transition-colors"
                    />
                </div>
                <div className="flex gap-2 mb-2">
                    <select
                        value={iconFilter}
                        onChange={(e) => setIconFilter(e.target.value)}
                        className="flex-1 bg-muted border border-rule rounded-md py-1.5 px-3 text-xs text-ink focus:outline-none focus:border-accent focus:bg-paper transition-colors appearance-none cursor-pointer"
                    >
                        <option value="all">All Icons</option>
                        <option value="key">Key</option>
                        <option value="bag">Bag</option>
                        <option value="bike">Bike</option>
                        <option value="car">Car</option>
                        <option value="watch">Watch</option>
                        <option value="smartphone">Smartphone</option>
                        <option value="laptop">Laptop</option>
                        <option value="dog">Dog</option>
                        <option value="headphones">Headphones</option>
                        <option value="tag">Tag</option>
                    </select>
                    <select
                        value={batteryFilter}
                        onChange={(e) => setBatteryFilter(e.target.value)}
                        className="flex-1 bg-muted border border-rule rounded-md py-1.5 px-3 text-xs text-ink focus:outline-none focus:border-accent focus:bg-paper transition-colors appearance-none cursor-pointer"
                    >
                        <option value="all">All Battery</option>
                        <option value="full">Full</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                        <option value="critical">Critical</option>
                    </select>
                </div>
            </div>
            <ScrollArea className="flex-1 min-h-0 px-6">
                <div className="flex flex-col gap-3 pb-6">
                    {isFetching ? (
                        <div className="text-center py-12 text-sm text-muted-foreground flex flex-col items-center">
                            <div className="w-6 h-6 rounded-full border-2 border-rule border-t-accent animate-spin mb-3" />
                            Loading...
                        </div>
                    ) : devices.length === 0 ? (
                        <div className="text-center py-8 text-sm text-muted-foreground italic">
                            No devices found matching your filters.
                        </div>
                    ) : (
                        devices.map((dev) => {
                            const isSelected = selectedDeviceId === dev.id;
                            return (
                                <div
                                    key={dev.id}
                                    onClick={() => onDeviceSelect(dev.id)}
                                    className={`group relative flex flex-col p-4 rounded-md border cursor-pointer transition-all duration-200 ${
                                        isSelected
                                            ? 'bg-muted border-accent shadow-sm'
                                            : 'card-technical'
                                    }`}
                                    style={
                                        isSelected
                                            ? {
                                                  borderColor: `var(--accent)`,
                                                  backgroundColor: `color-mix(in oklch, var(--accent) 5%, var(--paper))`,
                                              }
                                            : {}
                                    }
                                >
                                    <div className="flex items-center gap-4">
                                        <div
                                            className={`p-3 rounded-full transition-colors ${isSelected ? 'text-white shadow-lg' : 'group-hover:brightness-110'}`}
                                            style={
                                                isSelected
                                                    ? {
                                                          backgroundColor:
                                                              dev.color ||
                                                              THEME.colors.deviceDefault,
                                                          boxShadow: `0 4px 14px ${dev.color || THEME.colors.deviceDefault}66`,
                                                      }
                                                    : {
                                                          backgroundColor: `${dev.color || THEME.colors.deviceDefault}20`,
                                                          color:
                                                              dev.color ||
                                                              THEME.colors.deviceDefault,
                                                      }
                                            }
                                        >
                                            {getIcon(dev.icon)}
                                        </div>
                                        <div className="flex flex-col flex-1 min-w-0 pr-2">
                                            <span
                                                className={`font-medium text-base truncate ${isSelected ? 'text-ink' : 'text-ink-2'}`}
                                            >
                                                {dev.name}
                                            </span>
                                            <span className="text-xs text-accent mt-0.5 truncate font-mono bg-muted px-1.5 py-0.5 rounded-sm w-max border border-rule">
                                                {dev.code || dev.id.split('-').pop()}
                                            </span>
                                            <span className="text-xs text-muted-foreground mt-0.5 font-mono">
                                                {dev.latestReportAt
                                                    ? `seen ${dayjs(dev.latestReportAt).format('HH:mm - DD/MM')}`
                                                    : 'no data'}
                                                {typeof dev.latestAcc === 'number' &&
                                                    ` · ±${Math.round(dev.latestAcc)}m`}
                                            </span>
                                        </div>
                                        <div className="flex flex-col items-end gap-1">
                                            <div
                                                className={`flex items-center gap-1 text-xs font-medium ${getBatteryColor(dev.batteryStatus || 'full')}`}
                                            >
                                                {getBatteryIcon(dev.batteryStatus || 'full', {
                                                    size: 14,
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </ScrollArea>

            <div className="p-6 bg-paper border-t border-rule">
                <div className="flex gap-2">
                    <button
                        onClick={onCreateDevice}
                        className="flex-1 flex items-center justify-center gap-2 py-3 px-4 btn--technical"
                    >
                        <Plus size={16} />
                        <span className="text-[12px] font-semibold uppercase tracking-wider font-mono">
                            Create
                        </span>
                    </button>
                    <label className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-md border border-rule border-dashed cursor-pointer bg-muted hover:bg-paper hover:border-accent transition-all text-ink-2 hover:text-ink">
                        <Upload size={16} />
                        <span className="text-[12px] font-semibold uppercase tracking-wider font-mono">
                            Import
                        </span>
                        <input
                            type="file"
                            className="hidden"
                            accept=".json"
                            onChange={onFileUpload}
                        />
                    </label>
                </div>
            </div>
        </div>
    );
});
