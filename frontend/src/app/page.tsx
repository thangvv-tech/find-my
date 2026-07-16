'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import axios from 'axios';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Device, LocationReport } from '@/types';
import { DeviceList } from '@/components/sidebar/DeviceList';
import { DeviceDetails } from '@/components/sidebar/DeviceDetails';
import { DeviceEditModal } from '@/components/sidebar/DeviceEditModal';
import { DeleteDeviceModal } from '@/components/sidebar/DeleteDeviceModal';
import { CreateDeviceModal } from '@/components/sidebar/CreateDeviceModal';
import { Logo } from '@/components/Logo';
import { PwaInstallButton } from '@/components/PwaInstallButton';
import { ThemeToggle } from '@/components/ThemeToggle';
import { THEME } from '@/config/theme';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

const TrackerMap = dynamic(() => import('@/components/Map'), { ssr: false });

type SidebarView = 'list' | 'details';

function DashboardContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();

    // Hybrid state to bypass Next.js App Router caching bugs on direct URL loads
    const [overrideDeviceId, setOverrideDeviceId] = React.useState<string | null | undefined>(undefined);
    
    const [prevSearchParams, setPrevSearchParams] = React.useState(searchParams);
    
    // Sync override state with actual URL changes (e.g. Browser Back button)
    if (searchParams !== prevSearchParams) {
        setPrevSearchParams(searchParams);
        setOverrideDeviceId(undefined);
    }

    const selectedDeviceId = overrideDeviceId !== undefined ? overrideDeviceId : searchParams.get('id');
    const sidebarView: SidebarView = selectedDeviceId ? 'details' : 'list';
    const urlQ = searchParams.get('q') || '';
    const urlIcon = searchParams.get('icon') || 'all';
    const urlBattery = searchParams.get('battery') || 'all';

    // State
    const [devices, setDevices] = React.useState<Device[]>([]);
    const [reports, setReports] = React.useState<LocationReport[]>([]);
    const [focusedLocation, setFocusedLocation] = React.useState<LocationReport | null>(null);

    const [isLoading, setIsLoading] = React.useState(false);
    const [isFetchingDevices, setIsFetchingDevices] = React.useState(true);
    const [isSidebarOpen, setIsSidebarOpen] = React.useState(true);
    const [isEditModalOpen, setIsEditModalOpen] = React.useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = React.useState(false);
    const [isCreateDeviceModalOpen, setIsCreateDeviceModalOpen] = React.useState(false);
    const [debugError, setDebugError] = React.useState<string | null>(null);
    const [hasMountedMap, setHasMountedMap] = React.useState(false);

    const abortControllerRef = React.useRef<AbortController | null>(null);

    const fetchDevices = React.useCallback(async () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
        const abortController = new AbortController();
        abortControllerRef.current = abortController;

        setIsFetchingDevices(true);
        try {
            const params = new URLSearchParams();
            if (urlQ) params.append('q', urlQ);
            if (urlIcon && urlIcon !== 'all') params.append('icon', urlIcon);
            if (urlBattery && urlBattery !== 'all') params.append('battery', urlBattery);

            const url = `${API_URL}/devices`;
            const res = await axios.get(url, { params, signal: abortController.signal });
            const resData = res.data;
            
            // Map backend entity format to frontend format (handle paginated response)
            const devicesList = resData.data || resData;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const mappedDevices: Device[] = devicesList.map((d: any) => ({
                id: d.id,
                code: d.code,
                name: d.name,
                battery: (d.batteryStatus ?? 'full') as 'full' | 'medium' | 'low' | 'critical',
                lastSeen: d.latestReportAt ? new Date(d.latestReportAt).getTime() : Date.now(),
                icon: d.icon || 'tag',
                color: d.color || THEME.colors.deviceDefault,
                latitude: d.latestLat,
                longitude: d.latestLon
            }));

            setDevices(mappedDevices);
        } catch (err: unknown) {
            if (err instanceof Error && err.name === 'AbortError') return;
            console.error('Failed to fetch devices:', err);
            setDebugError(err instanceof Error ? err.message : 'Unknown error fetching devices');
        } finally {
            if (abortControllerRef.current === abortController) {
                setIsFetchingDevices(false);
            }
        }
    }, [urlQ, urlIcon, urlBattery]);

    // Fetch initial data
    React.useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchDevices();
    }, [fetchDevices]);

    const fetchLocations = React.useCallback(async (deviceId: string) => {
        setIsLoading(true);
        try {
            const res = await axios.get(`${API_URL}/devices/${deviceId}/locations`);
            const resData = res.data;
            
            // Handle paginated response
            const reportsList = resData.data || resData;
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const mappedReports = reportsList.map((r: any) => ({
                timestamp: new Date(r.startAt || r.createdAt).getTime(),
                endAt: r.endAt ? new Date(r.endAt).getTime() : undefined,
                latitude: r.lat,
                longitude: r.lon,
                accuracy: r.acc,
                battery: (r.batteryStatus ?? 'full') as 'full' | 'medium' | 'low' | 'critical',
            }));

            setReports(mappedReports);
            if (mappedReports.length > 0) {
                setFocusedLocation(mappedReports[0]); // Focus on newest
            } else {
                setFocusedLocation(null);
            }
        } catch (err) {
            console.error('Failed to fetch locations:', err);
        } finally {
            setIsLoading(false);
        }
    }, []);

    React.useEffect(() => {
        if (selectedDeviceId) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            fetchLocations(selectedDeviceId);
        } else {
            setReports([]);
            setFocusedLocation(null);
        }
    }, [selectedDeviceId, fetchLocations]);

    if (!hasMountedMap && !isFetchingDevices && (!selectedDeviceId || !isLoading)) {
        setHasMountedMap(true);
    }

    const handleDeviceSelect = React.useCallback(
        (deviceId: string) => {
            setOverrideDeviceId(deviceId);
            const params = new URLSearchParams(searchParams.toString());
            params.set('id', deviceId);
            router.push(`${pathname}?${params.toString()}`);
            if (typeof window !== 'undefined' && window.innerWidth < 768) {
                setIsSidebarOpen(false);
            }
        },
        [searchParams, router, pathname],
    );

    const handleSearch = React.useCallback(
        (q: string, icon: string, battery: string) => {
            const params = new URLSearchParams(searchParams.toString());
            if (q) params.set('q', q);
            else params.delete('q');
            if (icon !== 'all') params.set('icon', icon);
            else params.delete('icon');
            if (battery !== 'all') params.set('battery', battery);
            else params.delete('battery');
            params.delete('id');
            router.push(`${pathname}?${params.toString()}`);
        },
        [searchParams, router, pathname],
    );



    const handleFileUpload = React.useCallback(
        async (event: React.ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0];
            if (!file) return;

            try {
                const text = await file.text();
                const jsonData = JSON.parse(text);
                
                // Allow both the original array format and new single object format
                const payload = Array.isArray(jsonData) ? jsonData[0] : jsonData;

                // Format it to match CreateDeviceDto if they upload an old openhaystack json
                const createPayload = {
                    name: payload.name || file.name.replace('.json', ''),
                    color: payload.color || THEME.colors.deviceDefault,
                    icon: payload.icon || 'tag',
                    privateKeys: payload.privateKeys || payload.privateKeysBase64 || 
                        (payload.privateKey ? [payload.privateKey, ...(payload.additionalKeys || [])] : undefined)
                };

                const res = await axios.post(`${API_URL}/devices`, createPayload);
                const newDevice: Device = {
                    ...res.data,
                    lastSeen: res.data.latestReportAt ? new Date(res.data.latestReportAt).getTime() : Date.now(),
                };

                setDevices((prev) => [newDevice, ...prev]);
                alert(`Device ${newDevice.name} imported successfully!`);
            } catch (err) {
                console.error('Failed to import device', err);
                alert('Failed to import device. Make sure it is a valid JSON.');
            }
            
            // Clear input
            event.target.value = '';
        },
        [],
    );

    const handleBackToList = React.useCallback(() => {
        setOverrideDeviceId(null);
        const params = new URLSearchParams(searchParams.toString());
        params.delete('id');
        const queryString = params.toString();
        const newUrl = queryString ? `${pathname}?${queryString}` : pathname;
        
        router.push(newUrl, { scroll: false });
    }, [searchParams, router, pathname]);

    const handleDeviceSave = React.useCallback(async (deviceId: string, data: Partial<Device>) => {
        try {
            await axios.patch(`${API_URL}/devices/${deviceId}`, data);
            setDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, ...data } : d)));
        } catch (err) {
            console.error('Failed to update device', err);
        }
    }, []);

    const handleDeviceDelete = React.useCallback(
        async (deviceId: string) => {
            try {
                await axios.delete(`${API_URL}/devices/${deviceId}`);
                setDevices((prev) => prev.filter((d) => d.id !== deviceId));
                handleBackToList();
            } catch (err) {
                console.error('Failed to delete device', err);
            }
        },
        [handleBackToList],
    );

    const activeDevice = devices.find((d) => d.id === selectedDeviceId);

    const handleCreateDevice = React.useCallback(() => setIsCreateDeviceModalOpen(true), []);

    const handleSyncDevice = React.useCallback(async () => {
        if (activeDevice?.id) {
            setIsLoading(true);
            try {
                await axios.post(`${API_URL}/reports/re-sync`, { deviceId: activeDevice.id });
                // Fetch latest locations after a short delay (gives backend time to sync)
                setTimeout(() => fetchLocations(activeDevice.id), 3000);
            } catch (err) {
                console.error('Failed to trigger sync:', err);
                setIsLoading(false);
            }
        }
    }, [activeDevice, fetchLocations]);

    const handleEditDevice = React.useCallback(() => setIsEditModalOpen(true), []);

    const handleDeleteDeviceModalOpen = React.useCallback(() => setIsDeleteModalOpen(true), []);

    const handleLocationFocus = React.useCallback((report: LocationReport) => {
        setFocusedLocation(report);
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
            setIsSidebarOpen(false);
        }
    }, []);

    // Compute overview reports for the map when no specific device is selected
    const overviewReports: LocationReport[] = React.useMemo(() => {
        if (selectedDeviceId) return [];
        return devices
            .filter((d) => d.latitude !== undefined && d.longitude !== undefined)
            .map((d) => ({
                timestamp: d.lastSeen,
                latitude: d.latitude!,
                longitude: d.longitude!,
                accuracy: 50, // mock accuracy for overview
                battery: d.battery,
            }));
    }, [devices, selectedDeviceId]);

    const displayReports = selectedDeviceId ? reports : overviewReports;
    const isOverviewMode = !selectedDeviceId;

    return (
        <div className="flex flex-col md:flex-row h-[100dvh] bg-background text-foreground overflow-hidden relative font-sans">
            {/* Floating Toggle Button */}
            {!isSidebarOpen && (
                <Button
                    variant="secondary"
                    size="icon"
                    onClick={() => setIsSidebarOpen(true)}
                    className="md:hidden absolute top-4 left-4 z-50 rounded-full shadow-sm border border-rule bg-paper/90 text-ink hover:bg-muted"
                >
                    <ChevronRight size={20} />
                </Button>
            )}

            {/* Main Sidebar Container */}
            <div
                className={`sidebar-pane flex flex-col z-40 shadow-sm transition-all duration-300 ease-in-out absolute md:relative h-full ${
                    isSidebarOpen
                        ? 'w-full md:w-[380px] translate-x-0'
                        : 'w-full md:w-[380px] -translate-x-full md:translate-x-0'
                }`}
            >
                {/* Header */}
                <div className="p-6 border-b border-rule flex items-center justify-between bg-paper">
                    <div className="flex-1">
                        <h1 
                            className="select-none cursor-pointer hover:opacity-80 transition-opacity"
                            onClick={handleBackToList}
                        >
                            <Logo />
                        </h1>
                    </div>
                    <div className="flex items-center gap-2">
                        <PwaInstallButton />
                        <ThemeToggle />
                        <Button
                            variant="ghost"
                            size="icon"
                            className="md:hidden relative z-50 p-2 bg-muted text-muted-foreground hover:text-ink rounded-full"
                            onClick={() => setIsSidebarOpen(false)}
                        >
                            <X size={20} />
                        </Button>
                    </div>
                </div>

                {/* Main Content Area */}
                <div className="flex-1 flex flex-col h-full min-h-0 overflow-hidden">
                    {debugError && (
                        <div className="m-4 p-4 rounded-lg bg-rose-500/10 border border-rose-500/20 shadow-lg">
                            <p className="text-sm font-semibold text-rose-400 mb-1">
                                Error Fetching Devices
                            </p>
                            <p className="text-xs text-rose-300 break-all">{debugError}</p>
                        </div>
                    )}
                    {sidebarView === 'list' && (
                        <DeviceList
                            devices={devices}
                            isFetching={isFetchingDevices}
                            selectedDeviceId={selectedDeviceId}
                            onDeviceSelect={handleDeviceSelect}
                            onFileUpload={handleFileUpload}
                            onCreateDevice={handleCreateDevice}
                            onSearch={handleSearch}
                            initialQuery={urlQ}
                            initialIcon={urlIcon}
                            initialBattery={urlBattery}
                        />
                    )}

                    {sidebarView === 'details' && activeDevice && (
                        <DeviceDetails
                            device={activeDevice}
                            reports={reports}
                            focusedLocation={focusedLocation}
                            isLoading={isLoading}
                            onBack={handleBackToList}
                            onSync={handleSyncDevice}
                            onEdit={handleEditDevice}
                            onDelete={handleDeleteDeviceModalOpen}
                            onLocationFocus={handleLocationFocus}
                        />
                    )}
                </div>
            </div>

            {/* Main Map View */}
            <div className="flex-1 relative w-full h-full z-0 isolate bg-muted">
                {hasMountedMap && (
                    <div className="absolute inset-0 animate-in fade-in duration-1000 fill-mode-both">
                        <TrackerMap
                            reports={displayReports}
                            focusedLocation={focusedLocation}
                            onMarkerClick={setFocusedLocation}
                            onDeviceMarkerClick={handleDeviceSelect}
                            isOverview={isOverviewMode}
                            devices={devices}
                            activeColor={activeDevice?.color || THEME.colors.deviceDefault}
                            activeIcon={activeDevice?.icon || 'tag'}
                        />
                    </div>
                )}
            </div>

            <DeviceEditModal
                device={activeDevice || null}
                open={isEditModalOpen}
                onOpenChange={setIsEditModalOpen}
                onSave={handleDeviceSave}
            />

            <DeleteDeviceModal
                device={activeDevice || null}
                open={isDeleteModalOpen}
                onOpenChange={setIsDeleteModalOpen}
                onConfirm={handleDeviceDelete}
            />

            <CreateDeviceModal
                open={isCreateDeviceModalOpen}
                onOpenChange={setIsCreateDeviceModalOpen}
                onCreate={async (deviceData) => {
                    const res = await axios.post(`${API_URL}/devices`, {
                        name: deviceData.name,
                        code: deviceData.code,
                        color: deviceData.color,
                        icon: deviceData.icon
                    });
                    const created = res.data;
                    
                    const newDevice: Device = {
                        id: created.id,
                        code: created.code,
                        name: created.name,
                        battery: (created.batteryStatus ?? 'full') as 'full' | 'medium' | 'low' | 'critical',
                        lastSeen: created.latestReportAt ? new Date(created.latestReportAt).getTime() : Date.now(),
                        icon: created.icon || 'tag',
                        color: created.color || THEME.colors.deviceDefault,
                        latitude: created.latestLat,
                        longitude: created.latestLon,
                    };
                    setDevices((prev) => [newDevice, ...prev]);

                    // Trigger Keyfile Download Automatically
                    const downloadRes = await axios.get(`${API_URL}/devices/${created.id}/keyfile`, { responseType: 'blob' });
                    const url = window.URL.createObjectURL(new Blob([downloadRes.data]));
                    const link = document.createElement('a');
                    link.href = url;
                    link.setAttribute('download', `${created.code}.keyfile`);
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                }}
            />
        </div>
    );
}

export default function Dashboard() {
    return (
        <React.Suspense
            fallback={
                <div className="h-screen w-screen bg-background flex items-center justify-center text-muted-foreground font-medium font-mono">
                    Loading Tracker...
                </div>
            }
        >
            <DashboardContent />
        </React.Suspense>
    );
}
