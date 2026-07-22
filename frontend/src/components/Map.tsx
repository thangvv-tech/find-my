'use client';

import * as React from 'react';
import Map, { Marker, Source, Layer, NavigationControl, MapRef } from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useTheme } from 'next-themes';
import { LocationReport, Device } from '@/types';
import { getIcon, getBatteryIcon, getBatteryColor } from '@/lib/icons';
import dayjs from 'dayjs';
import { THEME } from '@/config/theme';
import { DEFAULT_MAP_CENTER } from '@/config/constants';

interface TrackerMapProps {
    reports: LocationReport[];
    focusedLocation?: LocationReport | null;
    onMarkerClick?: (location: LocationReport) => void;
    onDeviceMarkerClick?: (deviceId: string) => void;
    isOverview?: boolean;
    devices?: Device[];
    activeColor?: string;
    activeIcon?: string;
}

// Helper to create a smooth curve from an array of points using Catmull-Rom spline
function getSmoothCoordinates(points: number[][], numSegments = 15): number[][] {
    if (points.length < 3) return points;

    const result: number[][] = [];

    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[Math.max(i - 1, 0)];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[Math.min(i + 2, points.length - 1)];

        for (let t = 0; t < (i === points.length - 2 ? numSegments + 1 : numSegments); t++) {
            const t0 = t / numSegments;
            const t1 = t0 * t0;
            const t2 = t1 * t0;

            const q0 = -t2 + 2.0 * t1 - t0;
            const q1 = 3.0 * t2 - 5.0 * t1 + 2.0;
            const q2 = -3.0 * t2 + 4.0 * t1 + t0;
            const q3 = t2 - t1;

            const x = 0.5 * (p0[0] * q0 + p1[0] * q1 + p2[0] * q2 + p3[0] * q3);
            const y = 0.5 * (p0[1] * q0 + p1[1] * q1 + p2[1] * q2 + p3[1] * q3);

            result.push([x, y]);
        }
    }

    return result;
}

export default React.memo(function TrackerMap({
    reports,
    focusedLocation,
    onMarkerClick,
    onDeviceMarkerClick,
    isOverview = false,
    devices = [],
    activeColor = THEME.colors.deviceDefault,
    activeIcon = 'tag',
}: TrackerMapProps) {
    const { theme } = useTheme();
    const mapRef = React.useRef<MapRef>(null);
    const [mapLoaded, setMapLoaded] = React.useState(false);
    const [currentZoom, setCurrentZoom] = React.useState(5);
    const hasInitialJumped = React.useRef(false);

    React.useEffect(() => {
        if (mapLoaded && mapRef.current && focusedLocation && !isOverview) {
            if (!hasInitialJumped.current) {
                hasInitialJumped.current = true;
                const currentCenter = mapRef.current.getCenter();
                // Only jump if the map was somehow initialized far away
                if (
                    Math.abs(currentCenter.lng - focusedLocation.lon) > 0.0001 ||
                    Math.abs(currentCenter.lat - focusedLocation.lat) > 0.0001
                ) {
                    mapRef.current.jumpTo({
                        center: [focusedLocation.lon, focusedLocation.lat],
                        zoom: 16,
                        pitch: 45,
                    });
                }
            } else {
                mapRef.current.flyTo({
                    center: [focusedLocation.lon, focusedLocation.lat],
                    zoom: 16,
                    pitch: 45,
                    duration: 1500,
                });
            }
        } else if (mapRef.current && isOverview) {
            hasInitialJumped.current = true;
            const currentCenter = mapRef.current.getCenter();
            mapRef.current.flyTo({
                center: [currentCenter.lng, currentCenter.lat],
                zoom: 4,
                pitch: 0,
                duration: 1500,
            });
        }
    }, [focusedLocation, isOverview, devices, mapLoaded]);

    const geojson = React.useMemo(() => {
        if (!reports || reports.length === 0 || isOverview) {
            return {
                type: 'FeatureCollection',
                features: [],
            };
        }

        // Deduplicate adjacent points to prevent spline glitches
        const uniquePoints: number[][] = [];
        reports.forEach((r) => {
            const pt = [r.lon, r.lat];
            const last = uniquePoints[uniquePoints.length - 1];
            if (!last || last[0] !== pt[0] || last[1] !== pt[1]) {
                uniquePoints.push(pt);
            }
        });

        // Use smoothed coordinates if we have enough points, otherwise just use the points directly
        const coordinates =
            uniquePoints.length >= 3 ? getSmoothCoordinates(uniquePoints, 20) : uniquePoints;

        return {
            type: 'FeatureCollection',
            features: [
                {
                    type: 'Feature',
                    geometry: {
                        type: 'LineString',
                        coordinates: coordinates,
                    },
                },
            ],
        };
    }, [reports, isOverview]);

    let initialViewState;
    if (isOverview) {
        const firstDev = devices.find((d) => d.latestLat !== undefined);
        initialViewState = {
            longitude: firstDev?.latestLon ?? DEFAULT_MAP_CENTER.lng,
            latitude: firstDev?.latestLat ?? DEFAULT_MAP_CENTER.lat,
            zoom: 5,
            pitch: 0,
        };
    } else {
        const defaultLoc = focusedLocation || (reports && reports.length > 0 ? reports[0] : null);
        initialViewState = {
            longitude: defaultLoc?.lon ?? DEFAULT_MAP_CENTER.lng,
            latitude: defaultLoc?.lat ?? DEFAULT_MAP_CENTER.lat,
            zoom: defaultLoc ? 16 : 14,
            pitch: defaultLoc ? 45 : 0,
        };
    }

    return (
        <Map
            ref={mapRef}
            onLoad={() => setMapLoaded(true)}
            onZoomEnd={(e) => setCurrentZoom(e.viewState.zoom)}
            initialViewState={initialViewState}
            mapStyle={
                theme === 'dark'
                    ? 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
                    : 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json'
            }
            style={{ width: '100%', height: '100%' }}
        >
            <NavigationControl position="bottom-right" />

            {/* Draw Path (Always mount Source to prevent WebGL stutter, pass empty features when hidden) */}
            <Source id="route" type="geojson" data={geojson as GeoJSON.FeatureCollection}>
                {/* Glow Layer */}
                <Layer
                    id="route-glow"
                    type="line"
                    paint={{
                        'line-color': activeColor,
                        'line-width': 12,
                        'line-blur': 8,
                        'line-opacity': 0.3,
                    }}
                    layout={{
                        'line-join': 'round',
                        'line-cap': 'round',
                    }}
                />
                {/* Inner Thick Layer */}
                <Layer
                    id="route-inner-glow"
                    type="line"
                    paint={{
                        'line-color': activeColor,
                        'line-width': 6,
                        'line-blur': 2,
                        'line-opacity': 0.6,
                    }}
                    layout={{
                        'line-join': 'round',
                        'line-cap': 'round',
                    }}
                />
                {/* Core Line Layer */}
                <Layer
                    id="route-line"
                    type="line"
                    paint={{
                        'line-color': activeColor,
                        'line-width': 3,
                        'line-opacity': 1.0,
                    }}
                    layout={{
                        'line-join': 'round',
                        'line-cap': 'round',
                    }}
                />
            </Source>

            {/* Overview Mode: Draw Device Markers (Always in DOM to prevent mount stutter, hide via opacity) */}
            {(() => {
                // Auto cluster nearby devices based on zoom level
                // 40 pixels on screen = how many degrees?
                const degreePerPixel = 360 / (256 * Math.pow(2, currentZoom));
                const threshold = degreePerPixel * 40;

                const groups: Device[][] = [];
                devices
                    .filter((d) => d.latestLat != null && d.latestLon != null)
                    .forEach((dev) => {
                        const group = groups.find(
                            (g) =>
                                Math.abs(g[0].latestLat! - dev.latestLat!) < threshold &&
                                Math.abs(g[0].latestLon! - dev.latestLon!) < threshold,
                        );
                        if (group) group.push(dev);
                        else groups.push([dev]);
                    });

                return groups.map((group, groupIdx) => {
                    const centerLat =
                        group.reduce((sum, d) => sum + d.latestLat!, 0) / group.length;
                    const centerLon =
                        group.reduce((sum, d) => sum + d.latestLon!, 0) / group.length;

                    if (group.length === 1) {
                        const dev = group[0];
                        return (
                            <Marker
                                key={dev.id}
                                longitude={dev.latestLon!}
                                latitude={dev.latestLat!}
                                anchor="bottom"
                                style={{ zIndex: 10 + groupIdx }}
                                onClick={(e) => {
                                    if (!isOverview) return;
                                    e.originalEvent.stopPropagation();
                                    if (onDeviceMarkerClick) onDeviceMarkerClick(dev.id);
                                }}
                            >
                                <div
                                    className="relative flex flex-col items-center group/marker cursor-pointer hover:scale-110 hover:z-50 transition-transform origin-bottom"
                                    style={{
                                        opacity: isOverview ? 1 : 0,
                                        pointerEvents: isOverview ? 'auto' : 'none',
                                        transform: isOverview ? 'scale(1)' : 'scale(0.8)',
                                    }}
                                >
                                    <div
                                        className="relative p-2.5 rounded-full text-white shadow-lg z-10"
                                        style={{
                                            backgroundColor:
                                                dev.color || THEME.colors.deviceDefault,
                                            boxShadow: `0 4px 14px ${dev.color || THEME.colors.deviceDefault}66`,
                                        }}
                                    >
                                        {getIcon(dev.icon, { size: 20 })}
                                    </div>
                                    <div
                                        className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] z-0 -mt-[1px]"
                                        style={{
                                            borderTopColor: dev.color || THEME.colors.deviceDefault,
                                        }}
                                    />
                                    <div className="absolute bottom-full mb-2 hidden group-hover/marker:block w-max bg-paper border border-rule rounded-lg shadow-xl shadow-black/10 dark:shadow-black/50 z-[100] overflow-hidden">
                                        <div className="px-3 py-2 bg-muted border-b border-rule flex items-center justify-between gap-3">
                                            <span className="font-medium text-sm text-ink">
                                                {dev.name}
                                            </span>
                                            <span className="font-mono bg-paper px-1.5 py-0.5 border border-rule rounded text-[10px] text-ink">
                                                {dev.code || dev.id.split('-').pop()}
                                            </span>
                                        </div>
                                        <div className="px-3 py-2 flex flex-col gap-1 text-xs text-muted-foreground">
                                            <div className="flex items-center gap-3">
                                                <div
                                                    className={`flex items-center gap-1 font-mono ${getBatteryColor(dev.batteryStatus || 'full')}`}
                                                >
                                                    {getBatteryIcon(dev.batteryStatus || 'full', {
                                                        size: 14,
                                                    })}
                                                </div>
                                                {typeof dev.latestAcc === 'number' && (
                                                    <span className="font-mono text-[11px]">
                                                        ±{Math.round(dev.latestAcc)}m
                                                    </span>
                                                )}
                                            </div>
                                            <span className="font-mono">
                                                Last seen:{' '}
                                                {dev.latestReportAt
                                                    ? dayjs(dev.latestReportAt).format(
                                                          'HH:mm:ss DD/MM',
                                                      )
                                                    : 'Unknown'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </Marker>
                        );
                    }

                    // Render Cluster
                    return (
                        <Marker
                            key={`cluster-${groupIdx}`}
                            longitude={centerLon}
                            latitude={centerLat}
                            anchor="bottom"
                            style={{ zIndex: 20 + groupIdx }}
                            onClick={(e) => {
                                if (!isOverview) return;
                                e.originalEvent.stopPropagation();
                                // Fly to cluster and zoom in to split them
                                mapRef.current?.flyTo({
                                    center: [centerLon, centerLat],
                                    zoom: currentZoom + 3,
                                    duration: 800,
                                });
                            }}
                        >
                            <div
                                className="relative flex flex-col items-center group/cluster cursor-pointer hover:scale-110 transition-transform origin-bottom z-50"
                                style={{
                                    opacity: isOverview ? 1 : 0,
                                    pointerEvents: isOverview ? 'auto' : 'none',
                                }}
                            >
                                <div className="relative flex items-center justify-center w-10 h-10 bg-paper rounded-full shadow-lg border-2 border-accent text-ink z-10">
                                    <span className="font-mono font-bold text-sm tracking-tighter">
                                        {group.length}+
                                    </span>
                                </div>
                                {/* Downward Caret */}
                                <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-accent z-0 -mt-[1px]" />
                            </div>
                        </Marker>
                    );
                });
            })()}

            {/* Tracking Mode: Draw Location History Markers */}
            {!isOverview &&
                reports.map((report, index) => {
                    const isLatest = index === 0;
                    const isFocused = focusedLocation && focusedLocation.startAt === report.startAt;

                    return (
                        <Marker
                            key={index}
                            longitude={report.lon}
                            latitude={report.lat}
                            anchor="bottom"
                            style={{ zIndex: isFocused || isLatest ? 30 : index }}
                            onClick={(e) => {
                                e.originalEvent.stopPropagation();
                                if (onMarkerClick) onMarkerClick(report);
                            }}
                        >
                            <div
                                className={`relative flex flex-col items-center group cursor-pointer transition-all duration-300 origin-bottom ${isFocused || isLatest ? 'scale-125 z-20' : 'scale-75 opacity-70 hover:scale-100'}`}
                            >
                                <div className="relative flex flex-col items-center z-10">
                                    {isLatest && (
                                        <div
                                            className="absolute top-0 left-0 w-full h-full rounded-full animate-ping opacity-60"
                                            style={{ backgroundColor: activeColor }}
                                        />
                                    )}
                                    <div
                                        className={`relative p-2 rounded-full shadow-lg flex items-center justify-center transition-all text-white ${!isFocused && !isLatest ? 'border-[1.5px] border-paper shadow-black/20' : ''}`}
                                        style={{
                                            backgroundColor: activeColor,
                                            boxShadow:
                                                isFocused || isLatest
                                                    ? `0 0 15px ${activeColor}80`
                                                    : undefined,
                                        }}
                                    >
                                        {isFocused || isLatest
                                            ? getIcon(activeIcon, { size: 20 })
                                            : getIcon(activeIcon, { size: 14 })}
                                    </div>
                                </div>

                                <div
                                    className={`w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[7px] z-0 -mt-[1px] ${!isFocused && !isLatest ? 'drop-shadow-sm' : ''}`}
                                    style={{ borderTopColor: activeColor }}
                                />

                                {/* Tooltip on hover */}
                                <div className="absolute bottom-full mb-2 hidden group-hover:block w-max min-w-[130px] bg-paper border border-rule text-xs p-2 rounded-lg shadow-xl shadow-black/10 dark:shadow-black/50 z-50 text-ink">
                                    <div className="font-semibold text-ink border-b border-rule pb-1.5 mb-1.5 flex items-center justify-between gap-3">
                                        <span className="font-mono">
                                            ±{Math.round(report.acc)}m
                                        </span>
                                        <span
                                            className={`flex items-center gap-1 font-mono ${getBatteryColor(report.batteryStatus || 'full')}`}
                                        >
                                            {getBatteryIcon(report.batteryStatus || 'full', {
                                                size: 12,
                                            })}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[11px]">
                                        <span className="text-muted-foreground">Start</span>
                                        <span className="text-ink font-mono">
                                            {dayjs(report.startAt).format('DD/MM/YYYY HH:mm:ss')}
                                        </span>

                                        {!isLatest && report.endAt && (
                                            <>
                                                <span className="text-muted-foreground">End</span>
                                                <span className="text-ink font-mono">
                                                    {dayjs(report.endAt).format(
                                                        'DD/MM/YYYY HH:mm:ss',
                                                    )}
                                                </span>
                                                <span className="text-muted-foreground">Dur.</span>
                                                <span className="text-ink font-mono">
                                                    {(() => {
                                                        const diff = dayjs(report.endAt).diff(
                                                            report.startAt,
                                                            'minute',
                                                        );
                                                        return diff < 60
                                                            ? `${diff}m`
                                                            : `${Math.floor(diff / 60)}h ${diff % 60}m`;
                                                    })()}
                                                </span>
                                            </>
                                        )}

                                        {isLatest && (
                                            <>
                                                <span className="text-muted-foreground">
                                                    Status
                                                </span>
                                                <span className="text-emerald-500 font-medium font-mono">
                                                    Active Now
                                                </span>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </Marker>
                    );
                })}
        </Map>
    );
});
