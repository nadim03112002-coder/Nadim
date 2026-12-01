import React, { useEffect, useMemo, useState } from "react";
import { MapPin, Link2, Crosshair, Loader2, X, ExternalLink, LocateFixed, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { resolveGoogleMapsLocationInput, haversineMeters } from "../../utils/busProximity";
import { getLocalRoutes, type SchoolBusRoute } from "../../utils/schoolTransportStore";
import { toUpperFormText } from "../../utils/schoolFormUtils";
import { LiveBusGoogleMap, type MapRouteOverlay, type MapHomePinOverlay } from "./LiveBusGoogleMap";

interface StudentStopLocationFieldsProps {
  schoolId?: string;
  schoolName?: string;
  schoolCode?: string;
  schoolLat?: number;
  schoolLng?: number;
  googleMapsApiKey?: string;
  busRoute: string;
  busStop: string;
  homeLat?: number;
  homeLng?: number;
  busFee?: number;
  showBusFee?: boolean;
  allowMapPicker?: boolean;
  homeOnlyMode?: boolean;
  onAutoDistanceKm?: (distanceKm: string) => void;
  onChange: (patch: {
    busRoute?: string;
    busStop?: string;
    busFee?: number;
    homeLat?: number;
    homeLng?: number;
    busNumber?: string;
    driverName?: string;
    driverPhone?: string;
  }) => void;
  compact?: boolean;
}

function isValidCoord(v: unknown): v is number {
  const n = Number(v);
  return Number.isFinite(n) && Math.abs(n) > 0.001;
}

export const StudentStopLocationFields: React.FC<StudentStopLocationFieldsProps> = ({
  schoolId,
  schoolName,
  schoolCode,
  schoolLat,
  schoolLng,
  googleMapsApiKey,
  busRoute,
  busStop,
  homeLat,
  homeLng,
  busFee,
  showBusFee = false,
  allowMapPicker = true,
  homeOnlyMode = false,
  onAutoDistanceKm,
  onChange,
  compact = false,
}) => {
  const [routesTick, setRoutesTick] = useState(0);
  useEffect(() => {
    const bump = () => setRoutesTick((c) => c + 1);
    window.addEventListener("school-transport-updated", bump);
    return () => window.removeEventListener("school-transport-updated", bump);
  }, []);

  const routes: SchoolBusRoute[] = useMemo(
    () => (schoolId ? getLocalRoutes(schoolId) : []),
    [schoolId, routesTick]
  );

  const selectedRoute = useMemo(() => {
    const q = (busRoute || "").trim().toLowerCase();
    if (!q) return undefined;
    return routes.find(
      (r) =>
        r.routeName.toLowerCase() === q ||
        q.startsWith(r.routeName.toLowerCase()) ||
        r.routeName.toLowerCase().includes(q)
    );
  }, [routes, busRoute]);

  const hasCoords =
    typeof homeLat === "number" &&
    typeof homeLng === "number" &&
    Number.isFinite(homeLat) &&
    Number.isFinite(homeLng) &&
    (Math.abs(homeLat) > 0.001 || Math.abs(homeLng) > 0.001);

  const hasSchoolCoords = isValidCoord(schoolLat) && isValidCoord(schoolLng);

  const distanceFromSchoolKm = useMemo(() => {
    if (!hasCoords || !hasSchoolCoords) return null;
    const m = haversineMeters(Number(schoolLat), Number(schoolLng), Number(homeLat), Number(homeLng));
    return (m / 1000).toFixed(1);
  }, [hasCoords, hasSchoolCoords, schoolLat, schoolLng, homeLat, homeLng]);

  const [pinInput, setPinInput] = useState<string>(() =>
    hasCoords ? `${homeLat}, ${homeLng}` : ""
  );
  const [resolving, setResolving] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [mapFocus, setMapFocus] = useState<{ lat: number; lng: number; zoom?: number; seq: number } | null>(null);

  useEffect(() => {
    if (hasCoords) {
      setPinInput(`${homeLat}, ${homeLng}`);
    } else {
      setPinInput("");
    }
  }, [homeLat, homeLng, hasCoords]);

  const applyResolvedCoords = (lat: number, lng: number, successMsg?: string) => {
    onChange({ homeLat: lat, homeLng: lng });
    setPinInput(`${lat}, ${lng}`);
    if (hasSchoolCoords && onAutoDistanceKm) {
      const meters = haversineMeters(Number(schoolLat), Number(schoolLng), lat, lng);
      const kmStr = Math.max(0.1, meters / 1000).toFixed(1);
      onAutoDistanceKm(kmStr);
    }
    if (successMsg) toast.success(successMsg);
  };

  const handleApplyLink = async () => {
    const raw = pinInput.trim();
    if (!raw) {
      toast.error("Google Maps share link ya 'lat, lng' daalein (jaise: 28.4595, 77.0266)");
      return;
    }
    setResolving(true);
    try {
      const parsed = await resolveGoogleMapsLocationInput(raw);
      if (!parsed) {
        toast.error("Valid Google Maps link ya 'lat, lng' coordinates daalein.");
        return;
      }
      applyResolvedCoords(
        parsed.lat,
        parsed.lng,
        `Stop GPS (${parsed.lat.toFixed(4)}, ${parsed.lng.toFixed(4)}) set ho gaya!`
      );
    } finally {
      setResolving(false);
    }
  };

  const handleCaptureGps = (alsoFocusMap = false) => {
    if (!navigator.geolocation) {
      toast.error("Is device par GPS supported nahi hai.");
      return;
    }
    setCapturing(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        applyResolvedCoords(
          lat,
          lng,
          `Live GPS (${lat.toFixed(4)}, ${lng.toFixed(4)}) capture ho gaya!`
        );
        if (alsoFocusMap) {
          setMapFocus({ lat, lng, zoom: 16, seq: Date.now() });
        }
        setCapturing(false);
      },
      (err) => {
        setCapturing(false);
        toast.error(err?.message || "GPS location capture nahi ho saki.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const pickerRoutes = useMemo<MapRouteOverlay[]>(() => {
    const list = selectedRoute ? [selectedRoute] : routes;
    return list
      .map((r) => {
        const stops = (r.stops || [])
          .filter((s) => isValidCoord(s.lat) && isValidCoord(s.lng))
          .map((s) => ({
            id: s.id,
            stopName: s.stopName,
            pickupTime: s.pickupTime,
            dropTime: s.dropTime,
            lat: Number(s.lat),
            lng: Number(s.lng),
          }));
        if (hasSchoolCoords && stops.length > 0) {
          const alreadyHasSchool = stops.some(
            (s) => haversineMeters(Number(schoolLat), Number(schoolLng), s.lat, s.lng) < 120
          );
          if (!alreadyHasSchool) {
            stops.unshift({
              id: `school_${r.id}`,
              stopName: schoolName ? `${schoolName} (School)` : "School Campus",
              pickupTime: "",
              dropTime: "",
              lat: Number(schoolLat),
              lng: Number(schoolLng),
            });
          }
        }
        return {
          busId: r.busId || r.id,
          busNumber: r.busNumber,
          routeName: r.routeName,
          color: r.routeColor,
          stops,
        };
      })
      .filter((r) => r.stops.length > 0);
  }, [routes, selectedRoute, hasSchoolCoords, schoolLat, schoolLng, schoolName]);

  const pickerHomePins = useMemo<MapHomePinOverlay[]>(() => {
    if (!hasCoords) return [];
    return [
      {
        id: "admission_stop_pick",
        label: homeOnlyMode ? "Student Home" : (busStop.trim() || "Student Stop"),
        sublabel: homeOnlyMode
          ? "Student Home GPS Location"
          : (busRoute.trim() ? `Route: ${busRoute.trim()}` : "Selected Pickup/Drop Stop"),
        lat: Number(homeLat),
        lng: Number(homeLng),
        isOwnHome: true,
        distanceText: distanceFromSchoolKm ? `${distanceFromSchoolKm} km from School` : undefined,
      },
    ];
  }, [hasCoords, homeLat, homeLng, busStop, busRoute, distanceFromSchoolKm, homeOnlyMode]);

  const routeMatchExact = routes.some((r) => r.routeName === busRoute);

  return (
    <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700/80 space-y-2.5 text-xs">
      {!homeOnlyMode && (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
            Bus Route (रूट चुनें — Route 1 / 2...)
          </label>
          {routes.length > 0 ? (
            <select
              value={routeMatchExact ? busRoute : "__custom__"}
              onChange={(e) => {
                const val = e.target.value;
                if (val === "__custom__") {
                  if (routeMatchExact) onChange({ busRoute: "" });
                  return;
                }
                const found = routes.find((r) => r.routeName === val);
                onChange({
                  busRoute: val,
                  ...(found && Number(found.monthlyFee) > 0 && showBusFee
                    ? { busFee: Number(found.monthlyFee) }
                    : {}),
                  ...(found
                    ? {
                        busNumber: found.busNumber,
                        driverName: found.driverName,
                        driverPhone: found.driverPhone,
                      }
                    : {}),
                });
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-white"
            >
              <option value="__custom__">-- Custom Route (e.g. Route 1) --</option>
              {routes.map((r) => (
                <option key={r.id} value={r.routeName}>
                  {r.routeName} {r.busNumber ? `(${r.busNumber})` : ""}
                  {showBusFee && r.monthlyFee ? ` · ₹${r.monthlyFee}` : ""}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={busRoute}
              onChange={(e) => onChange({ busRoute: toUpperFormText(e.target.value) })}
              placeholder="E.G. ROUTE 1 / ROUTE 2"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold uppercase text-slate-800 dark:text-white"
            />
          )}
        </div>

        {routes.length > 0 && !routeMatchExact && (
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Custom Route Name
            </label>
            <input
              type="text"
              value={busRoute}
              onChange={(e) => onChange({ busRoute: toUpperFormText(e.target.value) })}
              placeholder="E.G. ROUTE 1"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold uppercase text-slate-800 dark:text-white"
            />
          </div>
        )}

        <div>
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
            Pickup Stop Name (स्टॉप का नाम)
          </label>
          <input
            type="text"
            value={busStop}
            onChange={(e) => onChange({ busStop: toUpperFormText(e.target.value) })}
            placeholder="E.G. NAGRA CHOWK / MAIN MARKET"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold uppercase text-slate-800 dark:text-white"
          />
        </div>

        {showBusFee && (
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Monthly Bus Fee (₹)
            </label>
            <input
              type="number"
              min={0}
              value={busFee ?? 0}
              onChange={(e) => onChange({ busFee: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white"
            />
          </div>
        )}
      </div>
      )}

      {/* Quick Stop Chips from Selected Route */}
      {!homeOnlyMode && selectedRoute && Array.isArray(selectedRoute.stops) && selectedRoute.stops.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            Route Stops:
          </span>
          {selectedRoute.stops.map((st, idx) => {
            const active = busStop.trim().toLowerCase() === (st.stopName || "").trim().toLowerCase();
            const hasGps = isValidCoord(st.lat) && isValidCoord(st.lng);
            return (
              <button
                key={`${st.id || st.stopName}_${idx}`}
                type="button"
                onClick={() => {
                  onChange({
                    busStop: toUpperFormText(st.stopName || ""),
                    ...(hasGps ? { homeLat: Number(st.lat), homeLng: Number(st.lng) } : {}),
                  });
                  if (hasGps && hasSchoolCoords && onAutoDistanceKm) {
                    const km = Math.max(0.1, haversineMeters(Number(schoolLat), Number(schoolLng), Number(st.lat), Number(st.lng)) / 1000).toFixed(1);
                    onAutoDistanceKm(km);
                  }
                }}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                  active
                    ? "bg-amber-500 border-amber-500 text-slate-950"
                    : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400"
                }`}
              >
                {idx + 1}. {st.stopName}
                {hasGps ? " 📍" : ""}
              </button>
            );
          })}
        </div>
      )}

      {/* Stop / Home Live GPS Coordinates / Map Pin Picker / Google Maps Link */}
      <div className={compact ? "space-y-1.5" : "space-y-2"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-[11px] font-bold text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>
              {homeOnlyMode
                ? "Student Home Live Location (घर की लोकेशन — मैप पिन / लाइव GPS / लिंक)"
                : "Stop / Home Live Location (मैप पिन / लाइव GPS / गूगल मैप लिंक)"}
            </span>
          </label>
          {hasCoords && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
              <span>
                📍 Pin: {homeLat!.toFixed(4)}, {homeLng!.toFixed(4)}
              </span>
              {distanceFromSchoolKm && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-sans text-[10px]">
                  🏫 ~{distanceFromSchoolKm} km
                </span>
              )}
              <a
                href={`https://www.google.com/maps?q=${homeLat},${homeLng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-0.5 font-sans"
              >
                <ExternalLink className="w-3 h-3" /> Map
              </a>
              <button
                type="button"
                onClick={() => {
                  onChange({ homeLat: undefined, homeLng: undefined });
                  setPinInput("");
                }}
                className="text-rose-500 hover:text-rose-600 cursor-pointer"
                title="Clear GPS Pin"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Google Maps link paste karein ya lat, lng (e.g. 28.4595, 77.0266)"
            className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-white"
          />
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleApplyLink}
              disabled={resolving}
              className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {resolving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>Link Set</span>
            </button>
            <button
              type="button"
              onClick={() => handleCaptureGps(false)}
              disabled={capturing}
              className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {capturing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crosshair className="w-3.5 h-3.5" />}
              <span>My GPS</span>
            </button>
            {allowMapPicker && (
              <button
                type="button"
                onClick={() => setShowMapPicker(true)}
                className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer shadow-xs"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>Map Par Pin</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Live Map Stop Location Picker Modal */}
      {showMapPicker && (
        <div className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
          <div className="w-full max-w-3xl bg-slate-950 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
            <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-sm font-black text-white flex items-center gap-1.5">
                  <LocateFixed className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Student Stop Live Location Pick Karein</span>
                </h4>
                <p className="text-[11px] text-slate-400 truncate">
                  मैप पर उस जगह टैप करें जहाँ से बच्चे को बस पिक/ड्रॉप करेगी {busStop ? `(${busStop})` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCaptureGps(true)}
                  disabled={capturing}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {capturing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crosshair className="w-3.5 h-3.5" />}
                  <span>Use My Live GPS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowMapPicker(false)}
                  className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="relative h-[360px] sm:h-[460px] w-full bg-slate-900">
              <LiveBusGoogleMap
                buses={[]}
                routes={pickerRoutes}
                homePins={pickerHomePins}
                schoolPin={
                  hasSchoolCoords
                    ? {
                        name: schoolName || "School Campus",
                        lat: Number(schoolLat),
                        lng: Number(schoolLng),
                      }
                    : null
                }
                heightClass="h-full"
                schoolId={schoolId}
                schoolCode={schoolCode}
                googleMapsApiKey={googleMapsApiKey}
                pinPickLabel={busStop.trim() || "Student Stop"}
                onPickLocation={(lat, lng) => {
                  applyResolvedCoords(
                    lat,
                    lng,
                    `📍 Stop Pin Set: ${lat.toFixed(4)}, ${lng.toFixed(4)}`
                  );
                }}
                focusPoint={mapFocus}
                showOpenInMapsButton={false}
                fitAllOnLoad={!hasCoords}
              />
            </div>

            <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-slate-300">
                {hasCoords ? (
                  <span className="inline-flex items-center gap-1.5 font-mono font-bold text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    Selected: {homeLat!.toFixed(5)}, {homeLng!.toFixed(5)}
                    {distanceFromSchoolKm ? ` • 🏫 ${distanceFromSchoolKm} km from School` : ""}
                  </span>
                ) : (
                  <span className="text-amber-300 font-semibold">
                    👆 मैप पर कहीं भी क्लिक/टैप करें या "Use My Live GPS" दबाएं
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowMapPicker(false)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer"
              >
                {hasCoords ? "✓ Done (Confirm Stop Pin)" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

