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
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 text-center">
                    <div className="w-12 h-12 bg-zinc-800 rounded-full flex items-center justify-center mx-auto mb-3">
                        <Plus size={24} className="text-zinc-500" />
                    </div>
                    <h3 className="text-sm font-medium text-zinc-200 mb-1">No Trackers Found</h3>
                    <p className="text-xs text-zinc-500 mb-4">
                        Add your first tracking device to start monitoring locations.
                    </p>

                    <div className="flex flex-col gap-2">
                        <button
                            onClick={onCreateDevice}
                            className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-emerald-600 hover:bg-emerald-700 transition-colors rounded-lg text-sm font-medium text-white shadow-lg shadow-emerald-900/20"
                        >
                            <Plus size={16} />
                            Create Device
                        </button>
                        <label className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-zinc-800 hover:bg-zinc-700 transition-colors rounded-lg text-sm font-medium text-white cursor-pointer">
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
                <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-widest mb-4">
                    My Devices
                </h2>
                <div className="relative mb-3">
                    <Search
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
                        size={16}
                    />
                    <input
                        type="text"
                        placeholder="Search devices..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                        className="w-full bg-zinc-900/50 border border-zinc-800 rounded-lg py-2 pl-9 pr-4 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-700 focus:bg-zinc-900 transition-colors"
                    />
                </div>
                <div className="flex gap-2 mb-2">
                    <select
                        value={iconFilter}
                        onChange={(e) => setIconFilter(e.target.value)}
                        className="flex-1 bg-zinc-900/50 border border-zinc-800 rounded-lg py-1.5 px-3 text-xs text-zinc-300 focus:outline-none focus:border-zinc-700 focus:bg-zinc-900 transition-colors appearance-none cursor-pointer"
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
                        className="flex-1 bg-zinc-900/50 border border-zinc-800 rounded-lg py-1.5 px-3 text-xs text-zinc-300 focus:outline-none focus:border-zinc-700 focus:bg-zinc-900 transition-colors appearance-none cursor-pointer"
                    >
                        <option value="all">All Battery</option>
                        <option value="high">High (&gt;80%)</option>
                        <option value="medium">Medium (41-80%)</option>
                        <option value="low">Low (16-40%)</option>
                        <option value="critical">Critical (&le;15%)</option>
                    </select>
                </div>
            </div>
            <ScrollArea className="flex-1 min-h-0 px-6">
                <div className="flex flex-col gap-3 pb-6">
                    {isFetching ? (
                        <div className="text-center py-12 text-sm text-zinc-500 flex flex-col items-center">
                            <div className="w-6 h-6 rounded-full border-2 border-zinc-600 border-t-emerald-500 animate-spin mb-3" />
                            Loading...
                        </div>
                    ) : devices.length === 0 ? (
                        <div className="text-center py-8 text-sm text-zinc-500 italic">
                            No devices found matching your filters.
                        </div>
                    ) : (
                        devices.map((dev) => {
                            const isSelected = selectedDeviceId === dev.id;
                            return (
                                <div
                                    key={dev.id}
                                    onClick={() => onDeviceSelect(dev.id)}
                                    className={`group relative flex flex-col p-4 rounded-xl border cursor-pointer transition-all duration-200 ${
                                        isSelected
                                            ? 'bg-zinc-900/60 border-zinc-700'
                                            : 'bg-zinc-900/40 border-zinc-800/80 hover:bg-zinc-800/60 hover:border-zinc-700'
                                    }`}
                                    style={
                                        isSelected
                                            ? {
                                                  borderColor: `${dev.color || THEME.colors.deviceDefault}80`,
                                                  backgroundColor: `${dev.color || THEME.colors.deviceDefault}1a`,
                                                  boxShadow: `0 0 15px ${dev.color || THEME.colors.deviceDefault}1a`,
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
                                                className={`font-medium text-base truncate ${isSelected ? 'text-zinc-50' : 'text-zinc-200'}`}
                                            >
                                                {dev.name}
                                            </span>
                                            <span className="text-xs text-zinc-500 mt-0.5 truncate font-mono bg-zinc-900/50 px-1 py-0.5 rounded w-max">
                                                {dev.code || dev.id.split('-').pop()}
                                            </span>
                                            <span className="text-xs text-zinc-500 mt-0.5">
                                                Cập nhật: {dev.lastSeen ? dayjs(dev.lastSeen).format('HH:mm - DD/MM') : 'Chưa có dữ liệu'}
                                            </span>
                                        </div>
                                        <div className="flex flex-col items-end gap-1">
                                            <div
                                                className={`flex items-center gap-1 text-xs font-medium ${getBatteryColor(dev.battery)}`}
                                            >
                                                <span>{dev.battery}</span>{' '}
                                                {getBatteryIcon(dev.battery, { size: 14 })}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </ScrollArea>

            <div className="p-6 bg-zinc-950/90 border-t border-zinc-800/50">
                <div className="flex gap-2">
                    <button
                        onClick={onCreateDevice}
                        className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 transition-colors text-white shadow-lg shadow-emerald-900/20"
                    >
                        <Plus size={16} />
                        <span className="text-[12px] font-semibold uppercase tracking-wider">
                            Create
                        </span>
                    </button>
                    <label className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl border-2 border-zinc-800 border-dashed cursor-pointer bg-zinc-900/30 hover:bg-zinc-800/50 hover:border-zinc-600 transition-all text-zinc-400 hover:text-zinc-200">
                        <Upload size={16} />
                        <span className="text-[12px] font-semibold uppercase tracking-wider">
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
