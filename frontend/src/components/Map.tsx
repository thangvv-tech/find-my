'use client';

import * as React from 'react';
import Map, { Marker, Source, Layer, NavigationControl, MapRef } from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
// Removed unused lucide-react import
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
    activeColor = '#3b82f6',
    activeIcon = 'tag',
}: TrackerMapProps) {
    const mapRef = React.useRef<MapRef>(null);
    const [mapLoaded, setMapLoaded] = React.useState(false);
    const hasInitialJumped = React.useRef(false);

    React.useEffect(() => {
        if (mapLoaded && mapRef.current && focusedLocation && !isOverview) {
            if (!hasInitialJumped.current) {
                hasInitialJumped.current = true;
                const currentCenter = mapRef.current.getCenter();
                // Only jump if the map was somehow initialized far away
                if (
                    Math.abs(currentCenter.lng - focusedLocation.longitude) > 0.0001 ||
                    Math.abs(currentCenter.lat - focusedLocation.latitude) > 0.0001
                ) {
                    mapRef.current.jumpTo({
                        center: [focusedLocation.longitude, focusedLocation.latitude],
                        zoom: 16,
                        pitch: 45,
                    });
                }
            } else {
                mapRef.current.flyTo({
                    center: [focusedLocation.longitude, focusedLocation.latitude],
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
            const pt = [r.longitude, r.latitude];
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
        const firstDev = devices.find((d) => d.latitude !== undefined);
        initialViewState = {
            longitude: firstDev?.longitude ?? DEFAULT_MAP_CENTER.lng,
            latitude: firstDev?.latitude ?? DEFAULT_MAP_CENTER.lat,
            zoom: 5,
            pitch: 0,
        };
    } else {
        const defaultLoc = focusedLocation || (reports && reports.length > 0 ? reports[0] : null);
        initialViewState = {
            longitude: defaultLoc?.longitude ?? DEFAULT_MAP_CENTER.lng,
            latitude: defaultLoc?.latitude ?? DEFAULT_MAP_CENTER.lat,
            zoom: defaultLoc ? 16 : 14,
            pitch: defaultLoc ? 45 : 0,
        };
    }

    return (
        <Map
            ref={mapRef}
            onLoad={() => setMapLoaded(true)}
            initialViewState={initialViewState}
            mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"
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
            {devices
                .filter((d) => d.latitude !== undefined)
                .map((dev, index) => (
                    <Marker
                        key={dev.id}
                        longitude={dev.longitude!}
                        latitude={dev.latitude!}
                        anchor="bottom"
                        style={{ zIndex: 10 + index }}
                        onClick={(e) => {
                            if (!isOverview) return;
                            e.originalEvent.stopPropagation();
                            if (onDeviceMarkerClick) onDeviceMarkerClick(dev.id);
                        }}
                    >
                        <div 
                            className="relative flex flex-col items-center group cursor-pointer transition-all duration-300 origin-bottom scale-100 hover:scale-110 z-10"
                            style={{
                                opacity: isOverview ? 1 : 0,
                                pointerEvents: isOverview ? 'auto' : 'none',
                                transform: isOverview ? 'scale(1)' : 'scale(0.8)'
                            }}
                        >
                            <div
                                className="relative p-2.5 rounded-full text-white shadow-lg z-10"
                                style={{
                                    backgroundColor: dev.color || THEME.colors.deviceDefault,
                                    boxShadow: `0 4px 14px ${dev.color || THEME.colors.deviceDefault}66`,
                                }}
                            >
                                {getIcon(dev.icon, { size: 20 })}
                            </div>
                            {/* Downward Caret */}
                            <div
                                className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] z-0 -mt-[1px]"
                                style={{
                                    borderTopColor: dev.color || THEME.colors.deviceDefault,
                                }}
                            />
                            <div className="absolute bottom-full mb-2 hidden group-hover:block w-max bg-zinc-900 border border-zinc-800 rounded-lg shadow-xl z-50 overflow-hidden">
                                <div className="px-3 py-2 bg-zinc-800/50 border-b border-zinc-700 font-medium text-sm text-zinc-100">
                                    {dev.name}
                                </div>
                                <div className="px-3 py-2 flex flex-col gap-1 text-xs text-zinc-400">
                                    <div className="font-mono bg-zinc-800/50 px-1 py-0.5 rounded text-[10px] break-all">
                                        {dev.code || dev.id.split('-').pop()}
                                    </div>
                                    <div className={`flex items-center gap-1 ${getBatteryColor(dev.battery)}`}>
                                        {getBatteryIcon(dev.battery, { size: 14 })}
                                        <span>{dev.battery}</span>
                                    </div>
                                    <span>Cập nhật: {dev.lastSeen ? dayjs(dev.lastSeen).format('HH:mm:ss DD/MM') : 'Chưa rõ'}</span>
                                </div>
                            </div>
                        </div>
                    </Marker>
                ))}

            {/* Tracking Mode: Draw Location History Markers */}
            {!isOverview &&
                reports.map((report, index) => {
                    const isLatest = index === 0;
                    const isFocused =
                        focusedLocation && focusedLocation.timestamp === report.timestamp;

                    return (
                        <Marker
                            key={index}
                            longitude={report.longitude}
                            latitude={report.latitude}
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
                                        className={`relative p-2 rounded-full text-white shadow-lg flex items-center justify-center ${!isFocused && !isLatest ? 'bg-zinc-800 text-zinc-400' : ''}`}
                                        style={
                                            isFocused || isLatest
                                                ? {
                                                      backgroundColor: activeColor,
                                                      boxShadow: `0 0 15px ${activeColor}80`,
                                                  }
                                                : {}
                                        }
                                    >
                                        {isFocused || isLatest
                                            ? getIcon(activeIcon, { size: 20 })
                                            : getIcon(activeIcon, { size: 14 })}
                                    </div>
                                </div>

                                {/* Downward Caret */}
                                <div
                                    className={`w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[7px] z-0 -mt-[1px] ${!isFocused && !isLatest ? 'border-t-zinc-800' : ''}`}
                                    style={
                                        isFocused || isLatest ? { borderTopColor: activeColor } : {}
                                    }
                                />

                                {/* Tooltip on hover */}
                                <div className="absolute bottom-full mb-2 hidden group-hover:block w-max min-w-[130px] bg-zinc-900 border border-zinc-800 text-xs p-2 rounded-lg shadow-xl z-50 text-zinc-300">
                                    <div className="font-semibold text-zinc-100 border-b border-zinc-700/50 pb-1.5 mb-1.5 flex items-center justify-between gap-3">
                                        <span>±{Math.round(report.accuracy)}m</span>
                                        <span className={`flex items-center gap-1 ${getBatteryColor(report.battery)}`}>
                                            {getBatteryIcon(report.battery, { size: 12 })} {report.battery}
                                        </span>
                                    </div>
                                    
                                    <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[11px]">
                                        <span className="text-zinc-500">Start</span>
                                        <span className="text-zinc-200 font-mono">
                                            {dayjs(report.timestamp).format('DD/MM/YYYY HH:mm:ss')}
                                        </span>
                                        
                                        {!isLatest && report.endAt && (
                                            <>
                                                <span className="text-zinc-500">End</span>
                                                <span className="text-zinc-200 font-mono">
                                                    {dayjs(report.endAt).format('DD/MM/YYYY HH:mm:ss')}
                                                </span>
                                                <span className="text-zinc-500">Dur.</span>
                                                <span className="text-zinc-400 font-mono">
                                                    {(() => {
                                                        const diff = dayjs(report.endAt).diff(report.timestamp, 'minute');
                                                        return diff < 60 ? `${diff}m` : `${Math.floor(diff / 60)}h ${diff % 60}m`;
                                                    })()}
                                                </span>
                                            </>
                                        )}

                                        {isLatest && (
                                            <>
                                                <span className="text-zinc-500">Status</span>
                                                <span className="text-emerald-400 font-medium">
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
