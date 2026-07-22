'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import dayjs from 'dayjs';
import { listDevices, createDevice, updateDevice, deleteDevice } from '@/lib/api/devices';
import { listLocations } from '@/lib/api/locations';
import { triggerReSync } from '@/lib/api/reports';
import { downloadKeyfile } from '@/lib/api/keyfile';
import { usePathname, useSearchParams } from 'next/navigation';
import { ChevronRight, X, LogOut } from 'lucide-react';
import { signOut } from 'next-auth/react';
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

const TrackerMap = dynamic(() => import('@/components/Map'), { ssr: false });

type SidebarView = 'list' | 'details';

function DashboardContent() {
    const pathname = usePathname();
    const searchParams = useSearchParams();

    // Hybrid state to bypass Next.js App Router caching bugs on direct URL loads
    const [overrideDeviceId, setOverrideDeviceId] = React.useState<string | null | undefined>(
        undefined,
    );

    const [prevSearchParams, setPrevSearchParams] = React.useState(searchParams);

    // Sync override state with actual URL changes (e.g. Browser Back button)
    if (searchParams !== prevSearchParams) {
        setPrevSearchParams(searchParams);
        setOverrideDeviceId(undefined);
    }

    const selectedDeviceId =
        overrideDeviceId !== undefined ? overrideDeviceId : searchParams.get('id');
    const sidebarView: SidebarView = selectedDeviceId ? 'details' : 'list';
    const urlQ = searchParams.get('q') || '';
    const urlIcon = searchParams.get('icon') || 'all';
    const urlBattery = searchParams.get('battery') || 'all';

    // State
    const [devices, setDevices] = React.useState<Device[]>([]);
    const [reports, setReports] = React.useState<LocationReport[]>([]);
    const [focusedLocation, setFocusedLocation] = React.useState<LocationReport | null>(null);

    const [isLoading, setIsLoading] = React.useState(false);
    const [deviceNotFound, setDeviceNotFound] = React.useState(false);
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
            const resData = await listDevices(
                {
                    q: urlQ || undefined,
                    icon: urlIcon && urlIcon !== 'all' ? urlIcon : undefined,
                    battery: urlBattery && urlBattery !== 'all' ? urlBattery : undefined,
                },
                abortController.signal,
            );

            // Map backend entity format to frontend format (handle paginated response)
            const devicesList = resData.data || (resData as unknown as Device[]);
            const mappedDevices: Device[] = devicesList.map((d) => ({
                id: d.id,
                code: d.code,
                name: d.name,
                batteryStatus: d.batteryStatus,
                latestReportAt: d.latestReportAt,
                icon: d.icon || 'tag',
                color: d.color || THEME.colors.deviceDefault,
                latestLat: d.latestLat,
                latestLon: d.latestLon,
                latestAcc: d.latestAcc,
                privateKeys: d.privateKeys,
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
        setDeviceNotFound(false);
        try {
            const mappedReports: LocationReport[] = await listLocations(deviceId);

            mappedReports.sort((a, b) => dayjs(b.startAt).valueOf() - dayjs(a.startAt).valueOf());

            setReports(mappedReports);
            if (mappedReports.length > 0) {
                setFocusedLocation(mappedReports[0]);
            } else {
                setFocusedLocation(null);
            }
        } catch (err: unknown) {
            const status = (err as { response?: { status?: number } })?.response?.status;
            if (status === 404) {
                setDeviceNotFound(true);
            } else {
                console.error('Failed to fetch locations:', err);
            }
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
            setDeviceNotFound(false);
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
            const newUrl = `${pathname}?${params.toString()}`;
            window.history.pushState(null, '', newUrl);
            if (typeof window !== 'undefined' && window.innerWidth < 768) {
                setIsSidebarOpen(false);
            }
        },
        [searchParams, pathname],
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
            const newUrl = `${pathname}?${params.toString()}`;
            window.history.pushState(null, '', newUrl);
        },
        [searchParams, pathname],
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
                    privateKeys:
                        payload.privateKeys ||
                        payload.privateKeysBase64 ||
                        (payload.privateKey
                            ? [payload.privateKey, ...(payload.additionalKeys || [])]
                            : undefined),
                };

                const created = await createDevice(createPayload);
                const newDevice: Device = { ...created };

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

        window.history.pushState(null, '', newUrl);
    }, [searchParams, pathname]);

    const handleDeviceSave = React.useCallback(async (deviceId: string, data: Partial<Device>) => {
        try {
            await updateDevice(deviceId, data);
            setDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, ...data } : d)));
        } catch (err) {
            console.error('Failed to update device', err);
        }
    }, []);

    const handleDeviceDelete = React.useCallback(
        async (deviceId: string) => {
            try {
                await deleteDevice(deviceId);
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
                await triggerReSync(activeDevice.id);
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
        return devices.map((d) => ({
            id: `overview-${d.id}`,
            lat: d.latestLat || 0,
            lon: d.latestLon || 0,
            acc: d.latestAcc || 50,
            batteryStatus: d.batteryStatus,
            startAt: d.latestReportAt || dayjs().toISOString(),
            endAt: d.latestReportAt || dayjs().toISOString(),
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
                            className="relative z-50 p-2 bg-muted text-muted-foreground hover:text-ink rounded-full"
                            onClick={() => signOut({ callbackUrl: '/login' })}
                            title="Sign out"
                        >
                            <LogOut size={20} aria-hidden="true" />
                        </Button>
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

                    {sidebarView === 'details' && deviceNotFound && (
                        <div className="flex flex-col items-center justify-center flex-1 p-6 animate-in fade-in zoom-in-95 duration-300">
                            <div className="w-full max-w-sm p-8 rounded-2xl border border-rule border-dashed bg-muted/30 flex flex-col items-center text-center shadow-sm">
                                <div className="h-12 w-12 rounded-full bg-paper border border-rule flex items-center justify-center mb-5 shadow-sm">
                                    <span className="text-lg font-mono text-ink-2">?</span>
                                </div>
                                <h3 className="font-medium text-ink tracking-tight">Device not found</h3>
                                <p className="text-sm text-ink-2 mt-2 mb-6 max-w-[200px] leading-relaxed">
                                    This device does not exist or you do not have access.
                                </p>
                                <button
                                    type="button"
                                    onClick={handleBackToList}
                                    className="px-5 py-2.5 rounded-xl bg-paper border border-rule text-sm font-medium text-ink hover:bg-muted hover:border-rule-2 transition-all duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                >
                                    Return to list
                                </button>
                            </div>
                        </div>
                    )}

                    {sidebarView === 'details' && activeDevice && !deviceNotFound && (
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
                    const created = await createDevice({
                        name: deviceData.name,
                        code: deviceData.code,
                        color: deviceData.color,
                        icon: deviceData.icon,
                    });

                    const newDevice: Device = {
                        id: created.id,
                        code: created.code,
                        name: created.name,
                        batteryStatus: created.batteryStatus,
                        latestReportAt: created.latestReportAt,
                        icon: created.icon || 'tag',
                        color: created.color || THEME.colors.deviceDefault,
                        latestLat: created.latestLat,
                        latestLon: created.latestLon,
                        latestAcc: created.latestAcc,
                        privateKeys: created.privateKeys,
                    };
                    setDevices((prev) => [newDevice, ...prev]);

                    // Trigger Keyfile Download Automatically
                    await downloadKeyfile(created.id, created.code ?? '');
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
