// Geolocation & School Campus Geofencing Utilities

export interface GeoCoordinates {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp?: number;
}

export interface SchoolCampusLocation {
  latitude: number;
  longitude: number;
  radiusMeters: number; // e.g. 200m geofence radius
  address?: string;
  landmark?: string;
  enforceGeofence?: boolean;
  updatedAt?: string;
}

/**
 * Calculate distance between two coordinates in meters using Haversine formula
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (
    typeof lat1 !== "number" ||
    typeof lon1 !== "number" ||
    typeof lat2 !== "number" ||
    typeof lon2 !== "number" ||
    isNaN(lat1) ||
    isNaN(lon1) ||
    isNaN(lat2) ||
    isNaN(lon2)
  ) {
    return 0;
  }

  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

/**
 * Format meters to human-readable string (e.g. "45m" or "1.2 km")
 */
export function formatDistance(meters: number): string {
  if (isNaN(meters) || meters < 0) return "--";
  if (meters < 1000) {
    return `${Math.round(meters)}m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

/**
 * Check if a given position is inside the school's configured campus geofence
 */
export function checkCampusGeofence(
  currentPos: { latitude: number; longitude: number },
  schoolLocation?: SchoolCampusLocation | null
): {
  isConfigured: boolean;
  isInside: boolean;
  distanceMeters: number;
  formattedDistance: string;
  statusText: string;
} {
  if (
    !schoolLocation ||
    typeof schoolLocation.latitude !== "number" ||
    typeof schoolLocation.longitude !== "number" ||
    isNaN(schoolLocation.latitude) ||
    isNaN(schoolLocation.longitude) ||
    (schoolLocation.latitude === 0 && schoolLocation.longitude === 0)
  ) {
    return {
      isConfigured: false,
      isInside: true, // Default to true if school location not yet pinned
      distanceMeters: 0,
      formattedDistance: "Not Set",
      statusText: "स्कूल लोकेशन सेट नहीं है (GPS Not Set)",
    };
  }

  const distance = calculateDistanceMeters(
    currentPos.latitude,
    currentPos.longitude,
    schoolLocation.latitude,
    schoolLocation.longitude
  );

  const radius = schoolLocation.radiusMeters || 200;
  const isInside = distance <= radius;

  return {
    isConfigured: true,
    isInside,
    distanceMeters: distance,
    formattedDistance: formatDistance(distance),
    statusText: isInside
      ? `स्कूल परिसर के अंदर (${formatDistance(distance)})`
      : `स्कूल परिसर से बाहर (${formatDistance(distance)} दूर)`,
  };
}

export interface GpsCaptureSuccess {
  ok: true;
  coords: GeoCoordinates;
}

export interface GpsCaptureFailure {
  ok: false;
  reason: "permission_denied" | "unavailable" | "timeout" | "unsupported";
  message: string;
  rawMessage?: string;
}

export type GpsCaptureResult = GpsCaptureSuccess | GpsCaptureFailure;

export function isGeolocationPermissionError(err: unknown): boolean {
  if (!err) return false;
  const e = err as { code?: number; message?: string };
  if (e?.code === 1) return true;
  const msg = String(e?.message || err || "").toLowerCase();
  return (
    msg.includes("permission") ||
    msg.includes("permissions policy") ||
    msg.includes("denied") ||
    msg.includes("not have sufficient geolocation")
  );
}

function tryReadNativeAndroidGps(): GeoCoordinates | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as {
    LifeMakerAndroid?: {
      getCurrentGpsLocation?: () => string;
      getCurrentLocation?: () => string;
      getLastKnownLocation?: () => string;
    };
  })?.LifeMakerAndroid;
  if (!bridge) return null;

  const candidates = [
    bridge.getCurrentGpsLocation,
    bridge.getCurrentLocation,
    bridge.getLastKnownLocation,
  ];
  for (const fn of candidates) {
    if (typeof fn !== "function") continue;
    try {
      const raw = fn.call(bridge);
      if (!raw) continue;
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      const lat = Number(parsed?.latitude ?? parsed?.lat);
      const lng = Number(parsed?.longitude ?? parsed?.lng);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001)
      ) {
        return {
          latitude: lat,
          longitude: lng,
          accuracy: Number(parsed?.accuracy) || undefined,
          timestamp: Date.now(),
        };
      }
    } catch {
      // Ignore bridge parse errors and fall back to browser geolocation
    }
  }
  return null;
}

function requestPositionAsync(options: PositionOptions): Promise<GeoCoordinates> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp,
        });
      },
      (err) => reject(err),
      options
    );
  });
}

/**
 * Multi-strategy GPS capture helper:
 * 1) Native Android WebView bridge (if running in wrapper APK)
 * 2) Browser high-accuracy GPS
 * 3) Browser coarse/network fallback if GPS signal times out
 */
export async function captureLiveGpsSmart(): Promise<GpsCaptureResult> {
  const nativeCoords = tryReadNativeAndroidGps();
  if (nativeCoords) {
    return { ok: true, coords: nativeCoords };
  }

  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return {
      ok: false,
      reason: "unsupported",
      message: "Is device ya app me GPS supported nahi hai — 'Map Par Tap Karein' ya Google Maps link use karein.",
    };
  }

  try {
    const coords = await requestPositionAsync({
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 10000,
    });
    return { ok: true, coords };
  } catch (highErr: any) {
    if (isGeolocationPermissionError(highErr)) {
      return {
        ok: false,
        reason: "permission_denied",
        rawMessage: String(highErr?.message || ""),
        message:
          "App ko GPS permission nahi mili hai — phone Settings me Location ON karein ya 'Map Par Tap Karein' / Google Maps link se pin set karein.",
      };
    }

    // High-accuracy GPS can time out indoors; retry using Wi-Fi / cell tower coarse location
    try {
      const coarseCoords = await requestPositionAsync({
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 60000,
      });
      return { ok: true, coords: coarseCoords };
    } catch (coarseErr: any) {
      if (isGeolocationPermissionError(coarseErr)) {
        return {
          ok: false,
          reason: "permission_denied",
          rawMessage: String(coarseErr?.message || ""),
          message:
            "App ko GPS permission nahi mili hai — phone Settings me Location ON karein ya 'Map Par Tap Karein' / Google Maps link se pin set karein.",
        };
      }
      if (coarseErr?.code === 3) {
        return {
          ok: false,
          reason: "timeout",
          rawMessage: String(coarseErr?.message || ""),
          message:
            "GPS signal timeout ho gaya — khule aasman ke paas try karein ya 'Map Par Tap Karein' button use karein.",
        };
      }
      return {
        ok: false,
        reason: "unavailable",
        rawMessage: String(coarseErr?.message || ""),
        message:
          "Device GPS signal nahi mil raha — kripya 'Map Par Tap Karein' ya Google Maps link se location chunein.",
      };
    }
  }
}

/**
 * Approximate IP city lookup strictly for panning an empty interactive map picker near the user.
 * Never auto-saved as a permanent student/school pin.
 */
export async function fetchApproxIpLocation(): Promise<GeoCoordinates | null> {
  const tryFetchJson = async (url: string): Promise<any | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const d1 = await tryFetchJson("https://ipwho.is/");
  if (d1 && d1.success !== false) {
    const lat = Number(d1.latitude);
    const lng = Number(d1.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng) && (Math.abs(lat) > 0.01 || Math.abs(lng) > 0.01)) {
      return { latitude: lat, longitude: lng, accuracy: 5000, timestamp: Date.now() };
    }
  }

  const d2 = await tryFetchJson("https://ipapi.co/json/");
  if (d2) {
    const lat = Number(d2.latitude);
    const lng = Number(d2.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng) && (Math.abs(lat) > 0.01 || Math.abs(lng) > 0.01)) {
      return { latitude: lat, longitude: lng, accuracy: 5000, timestamp: Date.now() };
    }
  }

  return null;
}

/**
 * Browser helper to grab current live GPS position cleanly across WebView & Browser
 */
export async function getLiveBrowserPosition(): Promise<GeoCoordinates> {
  const res = await captureLiveGpsSmart();
  if ("coords" in res) {
    return res.coords;
  }
  throw new Error(res.message);
}

