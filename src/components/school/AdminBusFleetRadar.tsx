// @ts-nocheck
import React, { useState, useEffect } from "react";
import {
  Bus, Navigation, MapPin, Gauge, Phone, ExternalLink,
  RefreshCw, Radio, CheckCircle2, Clock, AlertCircle,
  Sliders, Shield, Play, Map as MapIcon, Plus, Copy, Link2, X, Home, Crosshair, QrCode, Edit3, Trash2, LocateFixed, Users, Search,
  ArrowLeft, Maximize2, Minimize2
} from "lucide-react";
import type { School, BusLiveLocation, SchoolStudent, SchoolBusRoute } from "../../school-types";
import { shouldUseDemoForSchool, updateStudent, getStudents, getLocalStudents, updateSchool, isDemoSchoolId } from "../../school-firebase";
import { safeOpenExternalUrl } from "../../utils/safeBrowserActions";
import { rtdb } from "../../firebase";
import { ref as dbRef, onValue, set as rtdbSet } from "firebase/database";
import { sbRtdbSet, sbRtdbSubscribe } from "../../services/supabaseDbAdapter";
import { decryptSchoolCollectionMapClient, encryptSchoolDoc } from "../../utils/schoolEncryption";
import { toast } from "sonner";
import {
  saveVehicleRecord,
  deleteVehicleRecord,
  saveDriverRecord,
  saveRouteRecord,
  deleteRouteRecord,
  loadTransportData,
  buildMergedFleetList,
  getLocalRoutes,
  getDeletedFleetIds,
  updateRouteStopCoordinate,
  saveStudentStopLocationPin,
  getBusLiveShareUrl,
  saveBusLiveShareUrl,
} from "../../utils/schoolTransportStore";
import {
  LiveBusGoogleMap,
  type MapRouteOverlay,
  type MapHomePinOverlay,
} from "./LiveBusGoogleMap";
import { ParentLiveBusMap } from "./ParentLiveBusMap";
import { DriverIdCardModal, type DriverIdCardData } from "./DriverIdCardModal";
import {
  type StudentHomePin,
  resolveGoogleMapsLocationInput,
  extractGoogleMapsUrl,
  haversineMeters,
  computeBearingDeg,
  formatDistanceShort,
  getProximityStatus,
} from "../../utils/busProximity";
import { captureLiveGpsSmart, fetchApproxIpLocation } from "../../utils/geoUtils";

interface Props {
  school: School;
  onOpenDriverConsole?: () => void;
  onClose?: () => void;
  currentStudent?: Partial<SchoolStudent> | null;
  isEmbedded?: boolean;
  initialFullscreen?: boolean;
  studentsProp?: SchoolStudent[];
  initialStartMapRouteBuilder?: boolean;
  onMapRouteBuilderConsumed?: () => void;
}

const ROUTE_LINE_PALETTE = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#06b6d4",
  "#ef4444",
];

function normalizeRouteBucket(raw?: string | null): { key: string; shortLabel: string } {
  const txt = String(raw || "").trim();
  if (!txt) return { key: "__unassigned__", shortLabel: "🏠 Home Locations (No Bus)" };
  const routeNumMatch = txt.match(/route\s*[-#:]?\s*(\d+)/i);
  if (routeNumMatch) {
    const num = Number(routeNumMatch[1]);
    return {
      key: `route_${num}`,
      shortLabel: `Route ${num}`,
    };
  }
  const cleanBeforeDash = txt.split(/[:—–-]/)[0]?.trim() || txt;
  return {
    key: cleanBeforeDash.toLowerCase().replace(/\s+/g, " "),
    shortLabel: cleanBeforeDash,
  };
}

const DEFAULT_BUS_FLEET = [
  {
    busId: "bus-01",
    busNumber: "DL-1PC-4590 (Bus #01)",
    route: "Route 1: City Center → Sector 45 → Campus",
    driverName: "Rameshwar Singh",
    driverPhone: "9818023450",
    latitude: 28.4595,
    longitude: 77.0266,
    speed: 34,
    heading: 45,
    accuracy: 6,
    tripStatus: "started",
    tripType: "morning_pickup",
    lastUpdated: new Date().toISOString(),
    currentStop: "Sector 45 Market",
    totalStops: 5,
    completedStops: ["City Center Metro", "Sector 43 Chowk", "Sector 45 Market"],
  },
  {
    busId: "bus-02",
    busNumber: "DL-1PC-8821 (Bus #02)",
    route: "Route 2: Railway Station → Civil Lines → Campus",
    driverName: "Suraj Pal Yadav",
    driverPhone: "9871109923",
    latitude: 28.4682,
    longitude: 77.0384,
    speed: 0,
    heading: 0,
    accuracy: 10,
    tripStatus: "idle",
    tripType: "morning_pickup",
    lastUpdated: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    currentStop: "Depot Parking",
    totalStops: 5,
    completedStops: [],
  },
  {
    busId: "bus-03",
    busNumber: "DL-1PC-3312 (Bus #03)",
    route: "Route 3: South Extension → DLF Phase 1 → Campus",
    driverName: "Dharmendra Kumar",
    driverPhone: "9823419088",
    latitude: 28.4750,
    longitude: 77.0450,
    speed: 42,
    heading: 120,
    accuracy: 5,
    tripStatus: "started",
    tripType: "morning_pickup",
    lastUpdated: new Date().toISOString(),
    currentStop: "DLF Ph 1 Roundabout",
    totalStops: 4,
    completedStops: ["South Ext Market", "DLF Ph 1 Roundabout"],
  },
];

export const AdminBusFleetRadar: React.FC<Props> = (props) => {
  // Strict privacy isolation: Parents/Students always get the dedicated Read-Only Private Live Map
  if (props.currentStudent?.id && !props.onOpenDriverConsole) {
    return (
      <ParentLiveBusMap
        school={props.school}
        student={props.currentStudent}
        onClose={props.onClose}
      />
    );
  }
  return <AdminBusFleetRadarInner {...props} />;
};

const AdminBusFleetRadarInner: React.FC<Props> = ({
  school,
  onOpenDriverConsole,
  onClose,
  currentStudent,
  isEmbedded = false,
  initialFullscreen = false,
  studentsProp,
  initialStartMapRouteBuilder = false,
  onMapRouteBuilderConsumed,
}) => {
  const isDemo = shouldUseDemoForSchool(school?.id);
  const canManageFleet = Boolean(onOpenDriverConsole);
  const deletedBusIdsRef = React.useRef<Set<string>>(new Set());
  const [buses, setBuses] = useState<BusLiveLocation[]>(() => (isDemo ? DEFAULT_BUS_FLEET : []));
  const [routesList, setRoutesList] = useState<SchoolBusRoute[]>(() => getLocalRoutes(school?.id || ""));
  const [rtdbStopCoordsByBus, setRtdbStopCoordsByBus] = useState<Record<string, any[]>>({});
  const [selectedBusId, setSelectedBusId] = useState<string>(() => (isDemo ? "bus-01" : ""));
  const [filterMode, setFilterMode] = useState<"all" | "active">("all");
  const [visualizerMode, setVisualizerMode] = useState<"map" | "radar">("map");
  const [isFullscreenMap, setIsFullscreenMap] = useState<boolean>(
    Boolean((initialFullscreen || initialStartMapRouteBuilder) && !currentStudent?.id)
  );
  const [areaByBusId, setAreaByBusId] = useState<Record<string, string>>({});
  const [showHomePinsOnMap, setShowHomePinsOnMap] = useState<boolean>(true);
  const [pinningStopName, setPinningStopName] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());
  const [showAddBusModal, setShowAddBusModal] = useState<boolean>(false);
  const [editingBusId, setEditingBusId] = useState<string | null>(null);
  const [newBusNumber, setNewBusNumber] = useState("");
  const [newBusRoute, setNewBusRoute] = useState("");
  const [newBusStops, setNewBusStops] = useState("");
  const [newDriverName, setNewDriverName] = useState("");
  const [newDriverPhone, setNewDriverPhone] = useState("");
  const [newBusLiveShareUrl, setNewBusLiveShareUrl] = useState("");
  const [showMapsApiKeyModal, setShowMapsApiKeyModal] = useState(false);
  const [schoolMapsApiKey, setSchoolMapsApiKey] = useState<string>(() =>
    String(school?.googleMapsApiKey || "").trim()
  );
  const [mapsApiKeyDraft, setMapsApiKeyDraft] = useState<string>(() =>
    String(school?.googleMapsApiKey || "").trim()
  );
  const [savingMapsApiKey, setSavingMapsApiKey] = useState(false);
  const [liveShareByBusId, setLiveShareByBusId] = useState<Record<string, string>>({});
  const [homePins, setHomePins] = useState<StudentHomePin[]>([]);
  const [selfPinInput, setSelfPinInput] = useState<string>("");
  const [showSelfPinBox, setShowSelfPinBox] = useState<boolean>(false);
  const [selectedDriverForIdCard, setSelectedDriverForIdCard] = useState<DriverIdCardData | null>(null);
  const [selectedRouteFilter, setSelectedRouteFilter] = useState<string>("ALL");
  const [mapFocusPoint, setMapFocusPoint] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);
  const [showStopsDrawerInFullscreen, setShowStopsDrawerInFullscreen] = useState<boolean>(false);
  const [stopDirectorySearch, setStopDirectorySearch] = useState<string>("");

  // Map Route Builder & Tap-Anywhere Route/Stop Creator states
  const [mapRouteBuilderActive, setMapRouteBuilderActive] = useState<boolean>(
    Boolean(initialStartMapRouteBuilder && !currentStudent?.id)
  );
  const [builderRouteName, setBuilderRouteName] = useState<string>("");
  const [builderBusNumber, setBuilderBusNumber] = useState<string>("");
  const [builderMonthlyFee, setBuilderMonthlyFee] = useState<number>(900);
  const [builderDriverName, setBuilderDriverName] = useState<string>("");
  const [builderDriverPhone, setBuilderDriverPhone] = useState<string>("");
  const [builderStops, setBuilderStops] = useState<
    Array<{ id: string; stopName: string; lat: number; lng: number; monthlyFeeOverride?: number }>
  >([]);
  const [savingMapRoute, setSavingMapRoute] = useState<boolean>(false);

  const [tappedMapCoord, setTappedMapCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [tapActionTab, setTapActionTab] = useState<"builder_stop" | "existing_stop" | "student_pin">("builder_stop");
  const [tapStopName, setTapStopName] = useState<string>("");
  const [tapStopFee, setTapStopFee] = useState<string>("");
  const [tapTargetRouteId, setTapTargetRouteId] = useState<string>("");
  const [savingTapAction, setSavingTapAction] = useState<boolean>(false);

  useEffect(() => {
    if (initialFullscreen && !currentStudent?.id) {
      setIsFullscreenMap(true);
    }
  }, [initialFullscreen, currentStudent?.id]);

  useEffect(() => {
    if (initialStartMapRouteBuilder && !currentStudent?.id) {
      setVisualizerMode("map");
      setIsFullscreenMap(true);
      setMapRouteBuilderActive(true);
      setShowStopsDrawerInFullscreen(false);
      onMapRouteBuilderConsumed?.();
    }
  }, [initialStartMapRouteBuilder, currentStudent?.id]);

  // Admin Student-Stop Location Picker Modal state
  const [schoolStudents, setSchoolStudents] = useState<SchoolStudent[]>(() =>
    school?.id ? getLocalStudents(school.id) : []
  );
  const [showStudentPinModal, setShowStudentPinModal] = useState<boolean>(false);
  const [studentSearch, setStudentSearch] = useState<string>("");
  const [selectedPinStudentId, setSelectedPinStudentId] = useState<string>("");
  const [customPinStudentName, setCustomPinStudentName] = useState<string>("");
  const [studentStopInput, setStudentStopInput] = useState<string>("");
  const [studentRouteInput, setStudentRouteInput] = useState<string>("");
  const [studentPinLinkInput, setStudentPinLinkInput] = useState<string>("");
  const [savingStudentPin, setSavingStudentPin] = useState<boolean>(false);
  const [capturingStudentGps, setCapturingStudentGps] = useState<boolean>(false);
  const [gpsPermissionHint, setGpsPermissionHint] = useState<string>("");
  const [pinningStudentTarget, setPinningStudentTarget] = useState<{
    studentId: string;
    studentName: string;
    rollNo?: string;
    className?: string;
    busStop: string;
    busRoute: string;
    busNumber: string;
    busId: string;
  } | null>(null);

  useEffect(() => {
    if (!canManageFleet || !school?.id) return;
    let active = true;
    const cached = getLocalStudents(school.id);
    if (cached.length > 0) setSchoolStudents(cached);
    getStudents(school.id)
      .then((list) => {
        if (active && Array.isArray(list) && list.length > 0) {
          setSchoolStudents(list);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [canManageFleet, school?.id]);

  const effectiveStudents = React.useMemo<SchoolStudent[]>(() => {
    const byId = new Map<string, SchoolStudent>();
    (schoolStudents || []).forEach((s) => {
      if (s?.id) byId.set(s.id, s);
    });
    (studentsProp || []).forEach((s) => {
      if (s?.id) byId.set(s.id, { ...(byId.get(s.id) || {}), ...s });
    });
    return Array.from(byId.values());
  }, [schoolStudents, studentsProp]);

  const buildDriverPortalUrl = (bus?: BusLiveLocation | null) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const params = new URLSearchParams();
    params.set("driverConsole", "1");
    if (school?.id) params.set("schoolId", school.id);
    if (school?.code) params.set("schoolCode", school.code);
    if (school?.name) params.set("schoolName", school.name);
    if (bus?.busId) params.set("busId", bus.busId);
    if (bus?.busNumber) params.set("busNumber", bus.busNumber);
    if (bus?.route) params.set("route", bus.route);
    if (bus?.driverName) params.set("driverName", bus.driverName);
    if (bus?.driverPhone) params.set("driverPhone", bus.driverPhone);
    return `${origin}/?${params.toString()}`;
  };

  const handleCopyDriverLink = async (bus?: BusLiveLocation | null) => {
    const url = buildDriverPortalUrl(bus);
    try {
      await navigator.clipboard?.writeText(url);
      toast.success(
        bus
          ? `${bus.busNumber} ka Driver Dashboard Link copy ho gaya! Driver ke WhatsApp par bhej dein.`
          : "Driver Dashboard Link copy ho gaya!"
      );
    } catch {
      toast.info(url);
    }
  };

  const handleAddQuickBus = async (e: React.FormEvent) => {
    e.preventDefault();
    const sid = school?.id || "default";
    if (!newBusNumber.trim()) {
      toast.error("Kripya Bus Number daalein.");
      return;
    }
    const stopsArr = newBusStops
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const resolvedStops = stopsArr.length > 0 ? stopsArr : ["Start Point", "Main Chowk", "School Main Gate"];
    const busId = editingBusId || `bus_${Date.now()}`;
    deletedBusIdsRef.current.delete(busId);
    const newRecord: any = {
      id: busId,
      schoolId: sid,
      vehicleNumber: newBusNumber.trim(),
      model: "School Bus",
      route: newBusRoute.trim() || "Main School Route",
      stops: resolvedStops,
      driverName: newDriverName.trim() || "Driver",
      driverPhone: newDriverPhone.trim(),
      fitnessExpiryDate: "2027-06-30",
      insuranceExpiryDate: "2027-03-31",
      pollutionPucExpiryDate: "2026-12-31",
      roadTaxExpiryDate: "2027-03-31",
      permitExpiryDate: "",
    };

    await saveVehicleRecord(sid, newRecord);
    if (newDriverName.trim()) {
      await saveDriverRecord(sid, {
        id: `drv_${busId}`,
        schoolId: sid,
        name: newDriverName.trim(),
        phone: newDriverPhone.trim(),
        licenseNo: "VERIFIED",
        licenseExpiry: "2028-12-31",
        assignedBusId: busId,
        assignedBusNumber: newRecord.vehicleNumber,
        status: "ACTIVE",
        updatedAt: new Date().toISOString(),
      });
    }
    await saveRouteRecord(sid, {
      id: `route_${busId}`,
      schoolId: sid,
      routeName: newRecord.route,
      busId,
      busNumber: newRecord.vehicleNumber,
      driverName: newRecord.driverName,
      driverPhone: newRecord.driverPhone,
      monthlyFee: 900,
      stops: resolvedStops.map((s, idx) => ({
        id: `stp_${busId}_${idx}`,
        stopName: s,
        pickupTime: `07:${String(10 + idx * 10).padStart(2, "0")}`,
        dropTime: `14:${String(30 - Math.min(25, idx * 8)).padStart(2, "0")}`,
      })),
      active: true,
      updatedAt: new Date().toISOString(),
    });

    const cleanLiveShare = newBusLiveShareUrl.trim()
      ? extractGoogleMapsUrl(newBusLiveShareUrl.trim()) || newBusLiveShareUrl.trim()
      : "";
    await saveBusLiveShareUrl(sid, busId, cleanLiveShare);

    const liveEntry: BusLiveLocation = {
      busId,
      busNumber: newRecord.vehicleNumber,
      route: newRecord.route,
      driverName: newRecord.driverName,
      driverPhone: newRecord.driverPhone,
      latitude: 28.6139,
      longitude: 77.209,
      speed: 0,
      heading: 0,
      accuracy: 0,
      tripStatus: "idle",
      tripType: "morning_pickup",
      lastUpdated: new Date().toISOString(),
      currentStop: resolvedStops[0] || "Depot",
      totalStops: resolvedStops.length,
      completedStops: [],
      liveShareUrl: cleanLiveShare || undefined,
    };
    setBuses((prev) => [liveEntry, ...prev.filter((b) => b.busId !== busId)]);
    setSelectedBusId(busId);
    setEditingBusId(null);
    setNewBusNumber("");
    setNewBusRoute("");
    setNewBusStops("");
    setNewDriverName("");
    setNewDriverPhone("");
    setNewBusLiveShareUrl("");
    setShowAddBusModal(false);
    setSelectedDriverForIdCard({
      busId,
      busNumber: liveEntry.busNumber,
      route: liveEntry.route,
      driverName: liveEntry.driverName,
      driverPhone: liveEntry.driverPhone,
      stops: resolvedStops,
    });
    toast.success(editingBusId ? `Bus "${liveEntry.busNumber}" update ho gayi!` : `Bus "${liveEntry.busNumber}" add ho gayi aur Driver ID Card (QR) ban gaya!`);
  };

  const handleOpenEditBus = (bus: BusLiveLocation) => {
    setEditingBusId(bus.busId);
    setNewBusNumber(bus.busNumber || "");
    setNewBusRoute(bus.route || "");
    setNewDriverName(bus.driverName || "");
    setNewDriverPhone(bus.driverPhone || "");
    setNewBusLiveShareUrl(bus.liveShareUrl || liveShareByBusId[bus.busId] || getBusLiveShareUrl(school?.id || "", bus.busId) || "");
    setNewBusStops("");
    setShowAddBusModal(true);
  };

  const handleDeleteBus = async (busId: string) => {
    const sid = school?.id || "default";
    deletedBusIdsRef.current.add(busId);
    await deleteVehicleRecord(sid, busId);
    setBuses((prev) => {
      const remaining = prev.filter((b) => b.busId !== busId);
      if (selectedBusId === busId) setSelectedBusId(remaining[0]?.busId || "");
      return remaining;
    });
    setRoutesList(getLocalRoutes(sid));
    toast.success("Bus aur uska linked route permanently delete ho gaya.");
  };

  const handleDeleteRouteFromRadar = async (routeId: string, linkedBusId?: string) => {
    const sid = school?.id || "default";
    if (linkedBusId) deletedBusIdsRef.current.add(linkedBusId);
    const nextRoutes = await deleteRouteRecord(sid, routeId);
    setRoutesList(nextRoutes);
    setBuses(buildMergedFleetList(sid));
    setSelectedRouteFilter("ALL");
    toast.success("Bus Route permanently delete ho gaya!");
  };

  // Subscribe to live bus updates
  useEffect(() => {
    const sid = school?.id || "";

    // 1. Unified fleet loader (never clobbers newly added/edited buses in demo OR real schools)
    const loadLocalBuses = () => {
      const delSet = getDeletedFleetIds(sid);
      const merged = buildMergedFleetList(sid).filter(
        (b) => !deletedBusIdsRef.current.has(b.busId) && !delSet.has(b.busId)
      );
      setBuses(merged);
      setRoutesList(getLocalRoutes(sid));
      setLastRefreshed(new Date());
    };

    loadLocalBuses();
    if (sid) {
      void loadTransportData(sid, true).then(() => loadLocalBuses()).catch(() => {});
    }
    window.addEventListener("school-transport-updated", loadLocalBuses);

    // 2. Window event listener for instant local sync
    const handleBusUpdate = (e: any) => {
      const live = e?.detail as BusLiveLocation;
      if (live && live.busId) {
        if (deletedBusIdsRef.current.has(live.busId) || getDeletedFleetIds(sid).has(live.busId)) return;
        setBuses((prev) => {
          const exists = prev.some((b) => b.busId === live.busId);
          if (!exists) return [...prev, live];
          return prev.map((b) => (b.busId === live.busId ? { ...b, ...live } : b));
        });
        setLastRefreshed(new Date());
      }
    };
    window.addEventListener("nst_bus_location_update", handleBusUpdate);

    // 3. Firebase RTDB live GPS + fleet listeners
    let unsubRtdbLoc1: any = null;
    let unsubRtdbLoc2: any = null;
    let unsubRtdbFleet: any = null;
    let unsubSbFleet: any = null;

    const mergeIncomingLocations = (busArr: BusLiveLocation[]) => {
      if (busArr.length === 0) return;
      const delSet = getDeletedFleetIds(sid);
      setBuses((prev) => {
        const map = new Map(prev.map((p) => [p.busId, p]));
        busArr.forEach((b) => {
          if (b?.busId && !deletedBusIdsRef.current.has(b.busId) && !delSet.has(b.busId)) {
            map.set(b.busId, { ...map.get(b.busId), ...b });
          }
        });
        return Array.from(map.values());
      });
      setLastRefreshed(new Date());
    };

    const mergeIncomingFleet = (rawFleet: Record<string, any>) => {
      const delSet = getDeletedFleetIds(sid);
      const fleetArr = (Object.values(rawFleet || {}) as any[]).filter((v: any) => {
        const vid = String(v?.busId || v?.id || "").trim();
        return vid && !deletedBusIdsRef.current.has(vid) && !delSet.has(vid);
      });
      const stopMap: Record<string, any[]> = {};
      fleetArr.forEach((v: any) => {
        const bid = v?.busId || v?.id;
        if (bid && Array.isArray(v?.stopCoords) && v.stopCoords.length > 0) {
          stopMap[bid] = v.stopCoords;
        }
      });
      if (Object.keys(stopMap).length > 0) {
        setRtdbStopCoordsByBus(stopMap);
      }
      if (fleetArr.length > 0) {
        setBuses((prev) => {
          const map = new Map(prev.map((p) => [p.busId, p]));
          fleetArr.forEach((v: any) => {
            if (!v?.id) return;
            const existing = map.get(v.id);
            if (!existing) {
              map.set(v.id, {
                busId: v.id,
                busNumber: v.vehicleNumber || "School Bus",
                route: v.route || "Configured Route",
                driverName: v.driverName || "—",
                driverPhone: v.driverPhone || "",
                latitude: 0,
                longitude: 0,
                speed: 0,
                heading: 0,
                accuracy: 0,
                tripStatus: "idle",
                tripType: "morning_pickup",
                lastUpdated: new Date().toISOString(),
                currentStop: Array.isArray(v.stops) && v.stops[0] ? v.stops[0] : "Depot",
                totalStops: Array.isArray(v.stops) ? v.stops.length : 0,
                completedStops: [],
              });
            }
          });
          return Array.from(map.values());
        });
      }
    };

    const applyLiveShareMap = (val: any) => {
      if (!val || typeof val !== "object") return;
      const next: Record<string, string> = {};
      Object.entries(val).forEach(([bid, entry]: [string, any]) => {
        const u = String(entry?.liveShareUrl || entry || "").trim();
        if (bid && u) next[bid] = u;
      });
      setLiveShareByBusId(next);
    };

    const unsubSbShare = sid ? sbRtdbSubscribe(`schools/${sid}/bus_live_share`, applyLiveShareMap) : () => {};
    const unsubSbMapsKey = sid
      ? sbRtdbSubscribe(`schools/${sid}/maps_config`, (val: any) => {
          if (val && typeof val === "object" && typeof val.googleMapsApiKey === "string") {
            const k = val.googleMapsApiKey.trim();
            setSchoolMapsApiKey(k);
            setMapsApiKeyDraft(k);
          }
        })
      : () => {};

    let unsubRtdbShare: any = null;
    let unsubRtdbMapsKey: any = null;

    if (sid) {
      unsubSbFleet = sbRtdbSubscribe(`schools/${sid}/bus_fleet`, (val) => {
        if (val && typeof val === "object") {
          mergeIncomingFleet(val);
        }
      });
    }

    if (rtdb && sid) {
      try {
        unsubRtdbLoc1 = onValue(dbRef(rtdb, `school_bus_locations/${sid}`), (snap) => {
          if (snap.exists()) {
            mergeIncomingLocations(Object.values(snap.val()) as BusLiveLocation[]);
          }
        });
      } catch (e) {
        console.warn("[AdminBusFleetRadar] RTDB listen notice:", e);
      }

      try {
        unsubRtdbFleet = onValue(dbRef(rtdb, `schools/${sid}/bus_fleet`), (snap) => {
          if (snap.exists()) {
            mergeIncomingFleet(snap.val() || {});
          }
        });
      } catch {}

      try {
        unsubRtdbShare = onValue(dbRef(rtdb, `schools/${sid}/bus_live_share`), (snap) => {
          if (snap.exists()) applyLiveShareMap(snap.val());
        });
      } catch {}

      try {
        unsubRtdbMapsKey = onValue(dbRef(rtdb, `schools/${sid}/maps_config`), (snap) => {
          const val = snap.val();
          if (val && typeof val.googleMapsApiKey === "string") {
            const k = val.googleMapsApiKey.trim();
            setSchoolMapsApiKey(k);
            setMapsApiKeyDraft(k);
          }
        });
      } catch {}
    }

    const interval = setInterval(loadLocalBuses, 4000);

    return () => {
      window.removeEventListener("nst_bus_location_update", handleBusUpdate);
      window.removeEventListener("school-transport-updated", loadLocalBuses);
      clearInterval(interval);
      if (typeof unsubSbFleet === "function") unsubSbFleet();
      if (typeof unsubSbShare === "function") unsubSbShare();
      if (typeof unsubSbMapsKey === "function") unsubSbMapsKey();
      if (typeof unsubRtdbLoc1 === "function") unsubRtdbLoc1();
      if (typeof unsubRtdbLoc2 === "function") unsubRtdbLoc2();
      if (typeof unsubRtdbFleet === "function") unsubRtdbFleet();
      if (typeof unsubRtdbShare === "function") unsubRtdbShare();
      if (typeof unsubRtdbMapsKey === "function") unsubRtdbMapsKey();
    };
  }, [school?.id]);

  // Subscribe to saved Student Home GPS Pins (100% Free Haversine Proximity Tracking)
  useEffect(() => {
    const sid = school?.id || "";
    const loadLocalPins = () => {
      const list: StudentHomePin[] = [];
      if (sid) {
        try {
          const raw = localStorage.getItem(`nst_student_home_pins_${sid}`);
          if (raw) {
            const obj = JSON.parse(raw) || {};
            Object.values(obj).forEach((p: any) => {
              if (Number.isFinite(Number(p?.homeLat)) && Number.isFinite(Number(p?.homeLng))) {
                list.push({
                  ...p,
                  homeLat: Number(p.homeLat),
                  homeLng: Number(p.homeLng),
                });
              }
            });
          }
        } catch {}
      }
      if (isDemo && list.length === 0) {
        list.push(
          {
            studentId: "demo_st_1",
            studentName: "Aarav Sharma",
            className: "Class 5",
            rollNo: "04",
            busRoute: "Route 1",
            homeLat: 28.4604,
            homeLng: 77.0274,
          },
          {
            studentId: "demo_st_2",
            studentName: "Priya Verma",
            className: "Class 3",
            rollNo: "11",
            busRoute: "Route 1",
            homeLat: 28.4632,
            homeLng: 77.0305,
          },
          {
            studentId: "demo_st_3",
            studentName: "Rohan Gupta",
            className: "Class 7",
            rollNo: "18",
            busRoute: "Route 1",
            homeLat: 28.4685,
            homeLng: 77.0358,
          }
        );
      }
      if (list.length > 0) {
        setHomePins((prev) => {
          const map = new Map<string, StudentHomePin>(prev.map((p) => [p.studentId, p]));
          list.forEach((p) => map.set(p.studentId, p));
          return Array.from(map.values());
        });
      }
    };

    loadLocalPins();

    const applyPinsVal = (val: any) => {
      if (!val || typeof val !== "object") return;
      const arr = Object.values(val).filter(
        (p: any) => p?.studentId && Number.isFinite(Number(p?.homeLat)) && Number.isFinite(Number(p?.homeLng))
      ) as StudentHomePin[];
      if (arr.length > 0) {
        setHomePins(
          arr.map((p) => ({
            ...p,
            homeLat: Number(p.homeLat),
            homeLng: Number(p.homeLng),
          }))
        );
      }
    };

    const unsubSbPins = sid ? sbRtdbSubscribe(`schools/${sid}/student_home_pins`, applyPinsVal) : () => {};
    let unsubPins: any = null;
    if (rtdb && sid) {
      try {
        unsubPins = onValue(dbRef(rtdb, `schools/${sid}/student_home_pins`), (snap) => {
          if (!snap.exists()) return;
          void decryptSchoolCollectionMapClient(sid, snap.val())
            .then((dec) => applyPinsVal(dec))
            .catch(() => applyPinsVal(snap.val()));
        });
      } catch {}
    }

    return () => {
      unsubSbPins();
      if (typeof unsubPins === "function") unsubPins();
    };
  }, [school?.id, isDemo]);

  const saveSelfHomePin = async (lat: number, lng: number) => {
    const sid = school?.id;
    const stId = currentStudent?.id;
    if (!sid || !stId) return;
    const pinRecord: StudentHomePin = {
      studentId: stId,
      studentName: currentStudent?.name || "Student",
      rollNo: currentStudent?.rollNo,
      className: currentStudent?.className,
      busRoute: currentStudent?.busRoute || "Route 1",
      homeLat: lat,
      homeLng: lng,
      homeAddress: currentStudent?.address || "",
      updatedAt: new Date().toISOString(),
    };
    setHomePins((prev) => [pinRecord, ...prev.filter((p) => p.studentId !== stId)]);
    try {
      const k = `nst_student_home_pins_${sid}`;
      const existing = JSON.parse(localStorage.getItem(k) || "{}");
      existing[stId] = pinRecord;
      localStorage.setItem(k, JSON.stringify(existing));
      void sbRtdbSet(`schools/${sid}/student_home_pins/${stId}`, pinRecord).catch(() => {});
      if (rtdb) {
        const encPin = await encryptSchoolDoc(sid, pinRecord);
        await rtdbSet(dbRef(rtdb, `schools/${sid}/student_home_pins/${stId}`), encPin);
      }
      await updateStudent(sid, stId, { homeLat: lat, homeLng: lng });
    } catch {}
    setShowSelfPinBox(false);
    setSelfPinInput("");
    toast.success("Aapke ghar ka GPS location save ho gaya! Ab bus door se hi live distance dikhegi.");
  };

  const handleCaptureSelfHomeGps = async () => {
    const res = await captureLiveGpsSmart();
    if (!res.ok) {
      toast.error(res.message);
      return;
    }
    saveSelfHomePin(
      Number(res.coords.latitude.toFixed(6)),
      Number(res.coords.longitude.toFixed(6))
    );
  };

  const handleSaveSelfPinLink = async () => {
    const parsed = await resolveGoogleMapsLocationInput(selfPinInput);
    if (!parsed) {
      toast.error("Valid Google Maps location link ya 'lat, lng' daalein.");
      return;
    }
    saveSelfHomePin(parsed.lat, parsed.lng);
  };

  const activeBuses = buses.filter((b) => b.tripStatus === "started");
  const displayList = filterMode === "active" ? activeBuses : buses;
  const currentSelectedBus = buses.find((b) => b.busId === selectedBusId) || buses[0] || null;

  const schoolPin = React.useMemo(() => {
    const lat = Number(school?.latitude);
    const lng = Number(school?.longitude);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001)
    ) {
      return {
        name: school?.name || "School Campus",
        lat,
        lng,
      };
    }
    return null;
  }, [school?.name, school?.latitude, school?.longitude]);

  // Unified Student Stop Pins: combine RTDB/local homePins + SchoolStudent records with homeLat/homeLng
  const mergedStudentPins = React.useMemo<StudentHomePin[]>(() => {
    const map = new Map<string, StudentHomePin>();
    const studentLookup = new Map<string, SchoolStudent>();
    effectiveStudents.forEach((s) => {
      if (s?.id) studentLookup.set(s.id, s);
    });

    homePins.forEach((pin) => {
      if (!pin?.studentId) return;
      const lat = Number(pin.homeLat);
      const lng = Number(pin.homeLng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (Math.abs(lat) < 0.001 && Math.abs(lng) < 0.001)) {
        return;
      }
      const st = studentLookup.get(pin.studentId);
      map.set(pin.studentId, {
        ...pin,
        studentName: pin.studentName || st?.name || "Student",
        rollNo: pin.rollNo || st?.rollNo,
        className: pin.className || st?.className,
        busRoute: pin.busRoute || st?.busRoute || "",
        busNumber: pin.busNumber || st?.busNumber || "",
        busStop: pin.busStop || st?.busStop || "",
        homeAddress: pin.homeAddress || st?.homeAddress || st?.address || "",
        homeLat: lat,
        homeLng: lng,
      });
    });

    effectiveStudents.forEach((s) => {
      if (!s?.id) return;
      const lat = Number(s.homeLat);
      const lng = Number(s.homeLng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (Math.abs(lat) < 0.001 && Math.abs(lng) < 0.001)) {
        return;
      }
      const existing = map.get(s.id);
      if (!existing) {
        map.set(s.id, {
          studentId: s.id,
          studentName: s.name || "Student",
          rollNo: s.rollNo,
          className: s.className,
          busRoute: s.busRoute || "",
          busNumber: s.busNumber || "",
          busStop: s.busStop || "",
          homeLat: lat,
          homeLng: lng,
          homeAddress: s.homeAddress || s.address || "",
        });
      } else {
        map.set(s.id, {
          ...existing,
          busRoute: existing.busRoute || s.busRoute || "",
          busStop: existing.busStop || s.busStop || "",
          busNumber: existing.busNumber || s.busNumber || "",
        });
      }
    });

    return Array.from(map.values());
  }, [homePins, effectiveStudents]);

  const unpinnedBusStudents = React.useMemo(() => {
    const pinnedIds = new Set(mergedStudentPins.map((p) => p.studentId));
    return effectiveStudents.filter(
      (s) =>
        s?.id &&
        !pinnedIds.has(s.id) &&
        Boolean(s.usesBus || (s.busRoute && s.busRoute.trim()) || (s.busStop && s.busStop.trim()))
    );
  }, [effectiveStudents, mergedStudentPins]);

  const unpinnedNonBusStudents = React.useMemo(() => {
    const pinnedIds = new Set(mergedStudentPins.map((p) => p.studentId));
    const busUnpinnedIds = new Set(unpinnedBusStudents.map((s) => s.id));
    return effectiveStudents.filter(
      (s) => s?.id && !pinnedIds.has(s.id) && !busUnpinnedIds.has(s.id)
    );
  }, [effectiveStudents, mergedStudentPins, unpinnedBusStudents]);

  const busHasValidCoords = Boolean(
    currentSelectedBus &&
      Number.isFinite(Number(currentSelectedBus.latitude)) &&
      Number.isFinite(Number(currentSelectedBus.longitude)) &&
      (Math.abs(Number(currentSelectedBus.latitude)) > 0.001 ||
        Math.abs(Number(currentSelectedBus.longitude)) > 0.001)
  );

  const proximityList = React.useMemo(() => {
    if (!busHasValidCoords || !currentSelectedBus) return [];
    const bLat = Number(currentSelectedBus.latitude);
    const bLng = Number(currentSelectedBus.longitude);
    return mergedStudentPins
      .map((pin) => {
        const distM = haversineMeters(bLat, bLng, pin.homeLat, pin.homeLng);
        const bearingDeg = computeBearingDeg(bLat, bLng, pin.homeLat, pin.homeLng);
        return {
          ...pin,
          distanceMeters: distM,
          bearingDeg,
          status: getProximityStatus(distM),
        };
      })
      .sort((a, b) => a.distanceMeters - b.distanceMeters);
  }, [busHasValidCoords, currentSelectedBus, mergedStudentPins]);

  const mySelfProximity = currentStudent?.id
    ? proximityList.find((p) => p.studentId === currentStudent.id) || null
    : null;
  const mySavedPin = currentStudent?.id
    ? mergedStudentPins.find((p) => p.studentId === currentStudent.id) || null
    : null;

  // Helper to construct Google Maps link
  const getGoogleMapsUrl = (lat: number, lng: number) => {
    return `https://www.google.com/maps?q=${lat},${lng}`;
  };

  // Unified Route Catalog: merges configured routes + buses + student-assigned routes (Route 1, Route 2, ...)
  // Starts every route visually from School Campus so admin can see School -> Route -> Students' Stops
  const routeCatalog = React.useMemo(() => {
    type BucketBuilder = {
      key: string;
      shortLabel: string;
      fullTitle: string;
      color?: string;
      bus?: BusLiveLocation | null;
      routeObj?: SchoolBusRoute | null;
      studentPins: StudentHomePin[];
      unpinnedStudents: SchoolStudent[];
    };

    const buckets = new Map<string, BucketBuilder>();

    const ensureBucket = (rawName?: string | null) => {
      const { key, shortLabel } = normalizeRouteBucket(rawName);
      let existing = buckets.get(key);
      if (!existing) {
        existing = {
          key,
          shortLabel,
          fullTitle: String(rawName || shortLabel).trim() || shortLabel,
          studentPins: [],
          unpinnedStudents: [],
        };
        buckets.set(key, existing);
      }
      return existing;
    };

    routesList.forEach((rt) => {
      const b = ensureBucket(rt.routeName || rt.routeCode);
      if (!b.routeObj) b.routeObj = rt;
      if (rt.routeName && rt.routeName.length > b.fullTitle.length) b.fullTitle = rt.routeName;
      if (rt.routeColor && !b.color) b.color = rt.routeColor;
    });

    buses.forEach((bus) => {
      const matchedRt = routesList.find(
        (r) => r.busId === bus.busId || r.busNumber === bus.busNumber
      );
      const b = ensureBucket(bus.route || matchedRt?.routeName || bus.busNumber);
      if (!b.bus) b.bus = bus;
      if (matchedRt && !b.routeObj) b.routeObj = matchedRt;
      if (bus.route && bus.route.length > b.fullTitle.length) b.fullTitle = bus.route;
      if (matchedRt?.routeColor && !b.color) b.color = matchedRt.routeColor;
    });

    mergedStudentPins.forEach((pin) => {
      const b = ensureBucket(pin.busRoute);
      b.studentPins.push(pin);
    });

    unpinnedBusStudents.forEach((st) => {
      const b = ensureBucket(st.busRoute);
      b.unpinnedStudents.push(st);
    });

    const entries = Array.from(buckets.values()).sort((a, b) => {
      if (a.key === "__unassigned__") return 1;
      if (b.key === "__unassigned__") return -1;
      const ma = a.key.match(/^route_(\d+)$/);
      const mb = b.key.match(/^route_(\d+)$/);
      if (ma && mb) return Number(ma[1]) - Number(mb[1]);
      if (ma) return -1;
      if (mb) return 1;
      return a.shortLabel.localeCompare(b.shortLabel);
    });

    return entries.map((entry, idx) => {
      const color = entry.color || ROUTE_LINE_PALETTE[idx % ROUTE_LINE_PALETTE.length];
      const bus = entry.bus || null;
      const completedSet = new Set(
        (bus?.completedStops || []).map((s) => String(s).trim().toLowerCase())
      );

      const rtdbStops = bus?.busId ? rtdbStopCoordsByBus[bus.busId] : undefined;
      const rawStops =
        entry.routeObj?.stops?.some((s) => Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng)))
          ? entry.routeObj.stops
          : Array.isArray(rtdbStops)
            ? rtdbStops
            : [];

      const configuredStops = rawStops
        .filter((s) => Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng)))
        .map((s) => ({
          id: s.id,
          stopName: s.stopName,
          pickupTime: s.pickupTime,
          dropTime: s.dropTime,
          lat: Number(s.lat),
          lng: Number(s.lng),
          completed: completedSet.has(String(s.stopName || "").trim().toLowerCase()),
        }));

      const combinedStops = [...configuredStops];

      // Add student stop pins on this route if not already near a configured stop (< 80m)
      const sortedPins = [...entry.studentPins].sort((p1, p2) => {
        if (!schoolPin) return 0;
        return (
          haversineMeters(schoolPin.lat, schoolPin.lng, p1.homeLat, p1.homeLng) -
          haversineMeters(schoolPin.lat, schoolPin.lng, p2.homeLat, p2.homeLng)
        );
      });

      sortedPins.forEach((pin) => {
        const duplicate = combinedStops.some(
          (st) => haversineMeters(st.lat, st.lng, pin.homeLat, pin.homeLng) < 80
        );
        if (!duplicate) {
          combinedStops.push({
            id: `stu_${pin.studentId}`,
            stopName: pin.busStop || `${pin.studentName.split(" ")[0]} Stop`,
            lat: pin.homeLat,
            lng: pin.homeLng,
            completed: false,
          });
        }
      });

      // Prepend School Campus anchor so Route 1 / Route 2 visually originate from School
      if (schoolPin && combinedStops.length > 0) {
        const firstNearSchool =
          haversineMeters(schoolPin.lat, schoolPin.lng, combinedStops[0].lat, combinedStops[0].lng) < 90;
        const lastNearSchool =
          haversineMeters(
            schoolPin.lat,
            schoolPin.lng,
            combinedStops[combinedStops.length - 1].lat,
            combinedStops[combinedStops.length - 1].lng
          ) < 90;
        if (!firstNearSchool && !lastNearSchool) {
          combinedStops.unshift({
            id: `school_${entry.key}`,
            stopName: `🏫 ${schoolPin.name}`,
            lat: schoolPin.lat,
            lng: schoolPin.lng,
            completed: true,
          });
        }
      }

      const mapOverlay: MapRouteOverlay | null =
        combinedStops.length >= 1
          ? {
              busId: bus?.busId || entry.routeObj?.id || entry.key,
              busNumber: bus?.busNumber || entry.routeObj?.busNumber || entry.shortLabel,
              routeName: entry.fullTitle,
              color,
              stops: combinedStops,
            }
          : null;

      return {
        ...entry,
        color,
        stops: combinedStops,
        mapOverlay,
      };
    });
  }, [routesList, buses, mergedStudentPins, unpinnedBusStudents, rtdbStopCoordsByBus, schoolPin]);

  const visibleRouteCatalog = React.useMemo(() => {
    if (selectedRouteFilter === "ALL") return routeCatalog;
    return routeCatalog.filter((r) => r.key === selectedRouteFilter);
  }, [routeCatalog, selectedRouteFilter]);

  const mapRouteOverlays = React.useMemo<MapRouteOverlay[]>(() => {
    const base = visibleRouteCatalog
      .map((r) => r.mapOverlay)
      .filter((o): o is MapRouteOverlay => Boolean(o && o.stops.length > 0));
    if (mapRouteBuilderActive && builderStops.length > 0) {
      base.push({
        busId: "__draft_map_route__",
        busNumber: builderBusNumber.trim() || "New Route",
        routeName: builderRouteName.trim() || `New Route (${builderStops.length} Stops)`,
        color: "#f59e0b",
        stops: builderStops.map((s, idx) => ({
          id: s.id,
          stopName: `${idx + 1}. ${s.stopName}`,
          lat: s.lat,
          lng: s.lng,
          completed: false,
        })),
      });
    }
    return base;
  }, [visibleRouteCatalog, mapRouteBuilderActive, builderStops, builderBusNumber, builderRouteName]);

  const visibleBuses = React.useMemo(() => {
    if (selectedRouteFilter === "ALL") return displayList;
    return displayList.filter((b) => normalizeRouteBucket(b.route).key === selectedRouteFilter);
  }, [displayList, selectedRouteFilter]);

  const selectedBusRouteObj = React.useMemo(() => {
    if (!currentSelectedBus) return null;
    return (
      routesList.find(
        (r) =>
          r.busId === currentSelectedBus.busId ||
          r.busNumber === currentSelectedBus.busNumber
      ) || null
    );
  }, [currentSelectedBus, routesList]);

  const mapHomePinOverlays = React.useMemo<MapHomePinOverlay[]>(() => {
    if (!showHomePinsOnMap) return [];
    const distByStudentId = new Map(
      proximityList.map((p) => [p.studentId, formatDistanceShort(p.distanceMeters)])
    );
    return mergedStudentPins
      .filter(
        (item) =>
          selectedRouteFilter === "ALL" ||
          normalizeRouteBucket(item.busRoute).key === selectedRouteFilter
      )
      .map((item) => {
        const schoolDist = schoolPin
          ? formatDistanceShort(haversineMeters(schoolPin.lat, schoolPin.lng, item.homeLat, item.homeLng))
          : "";
        return {
          id: item.studentId,
          label: item.busStop
            ? `${item.studentName.split(" ")[0]} (${item.busStop})`
            : item.studentName.split(" ")[0],
          sublabel: `${item.studentName}${item.className ? ` (${item.className})` : ""}${item.busRoute ? ` • ${item.busRoute}` : ""}${item.busStop ? ` • Stop: ${item.busStop}` : ""}${schoolDist ? ` • School se ${schoolDist}` : ""}`,
          lat: item.homeLat,
          lng: item.homeLng,
          distanceText: distByStudentId.get(item.studentId) || (schoolDist ? `🏫 ${schoolDist}` : undefined),
        };
      });
  }, [showHomePinsOnMap, mergedStudentPins, proximityList, selectedRouteFilter, schoolPin]);

  const focusStudentStopOnMap = (lat: number, lng: number, zoom = 16) => {
    setVisualizerMode("map");
    setShowHomePinsOnMap(true);
    setMapFocusPoint({ lat, lng, zoom, seq: Date.now() });
  };

  const openStudentPinEditor = (st?: Partial<SchoolStudent> | StudentHomePin | null) => {
    setPinningStopName(null);
    setPinningStudentTarget(null);
    setGpsPermissionHint("");
    if (st) {
      const id = (st as any).studentId || (st as any).id || "";
      const name = (st as any).studentName || (st as any).name || "";
      const hasBusRoute = Boolean(st.busRoute && String(st.busRoute).trim());
      setSelectedPinStudentId(id);
      setCustomPinStudentName(id ? "" : name);
      setStudentStopInput(st.busStop || (hasBusRoute && name ? `${name.split(" ")[0]} Stop` : ""));
      setStudentRouteInput(st.busRoute || "");
      const lat = Number((st as any).homeLat);
      const lng = Number((st as any).homeLng);
      setStudentPinLinkInput(
        Number.isFinite(lat) && Number.isFinite(lng) && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001)
          ? `${lat}, ${lng}`
          : ""
      );
    } else {
      setSelectedPinStudentId("");
      setCustomPinStudentName("");
      setStudentStopInput("");
      setStudentRouteInput(
        selectedRouteFilter === "__unassigned__" ? "" : (currentSelectedBus?.route || "")
      );
      setStudentPinLinkInput("");
    }
    setShowStudentPinModal(true);
  };

  const handleSaveStudentStopLocation = async (
    target: {
      studentId: string;
      studentName: string;
      rollNo?: string;
      className?: string;
      busStop: string;
      busRoute: string;
      busNumber: string;
      busId: string;
    },
    lat: number,
    lng: number
  ) => {
    if (!school?.id) return;
    setSavingStudentPin(true);
    try {
      const cleanRoute = target.busRoute.trim();
      const hasRoute = Boolean(cleanRoute);
      const existingStudent = effectiveStudents.find((s) => s.id === target.studentId);
      const stopName = hasRoute
        ? (target.busStop.trim() || `${target.studentName.split(" ")[0]} Stop`)
        : target.busStop.trim();
      const saved = await saveStudentStopLocationPin(
        school.id,
        {
          studentId: target.studentId,
          studentName: target.studentName,
          rollNo: target.rollNo,
          className: target.className,
          busRoute: cleanRoute,
          busNumber: hasRoute ? target.busNumber : "",
          busStop: stopName,
          homeLat: lat,
          homeLng: lng,
          homeAddress: existingStudent?.homeAddress || existingStudent?.address || stopName || undefined,
          updatedAt: new Date().toISOString(),
        },
        hasRoute ? { busId: target.busId, overwriteStopCoord: true } : undefined
      );
      if (saved) {
        setHomePins((prev) => [saved, ...prev.filter((p) => p.studentId !== saved.studentId)]);
      }
      if (!target.studentId.startsWith("custom_stop_")) {
        const keepBus = Boolean(existingStudent?.usesBus || hasRoute);
        // LocalStorage & UI state are updated synchronously inside updateStudent before cloud sync
        void updateStudent(school.id, target.studentId, {
          usesBus: keepBus,
          homeLat: lat,
          homeLng: lng,
          ...(keepBus
            ? {
                busStop: stopName || existingStudent?.busStop,
                busRoute: cleanRoute || existingStudent?.busRoute,
                busNumber: target.busNumber || existingStudent?.busNumber,
              }
            : {}),
        }).catch(() => {});
      }
      setRoutesList(getLocalRoutes(school.id));
      toast.success(
        hasRoute
          ? `📍 ${target.studentName} (${stopName}) ki location save aur Stop Pin link ho gayi!`
          : `🏠 ${target.studentName} ke ghar ki GPS location save ho gayi!`
      );
      setShowStudentPinModal(false);
      setPinningStudentTarget(null);
      setGpsPermissionHint("");
      setStudentPinLinkInput("");
    } finally {
      setSavingStudentPin(false);
    }
  };

  const handlePinStopOnMap = async (lat: number, lng: number) => {
    if (pinningStudentTarget) {
      await handleSaveStudentStopLocation(pinningStudentTarget, lat, lng);
      return;
    }
    if (!pinningStopName || !currentSelectedBus || !school?.id) return;
    const updated = await updateRouteStopCoordinate(
      school.id,
      currentSelectedBus.busId,
      pinningStopName,
      lat,
      lng
    );
    if (updated) {
      setRoutesList(getLocalRoutes(school.id));
      toast.success(`📍 "${pinningStopName}" का पिन मैप पर सेव हो गया (${lat.toFixed(4)}, ${lng.toFixed(4)})!`);
    } else {
      toast.error("Is bus ka route record nahi mila — pehle Edit Bus se stops save karein.");
    }
    setPinningStopName(null);
  };

  const openMapRouteBuilder = () => {
    setPinningStopName(null);
    setPinningStudentTarget(null);
    setTappedMapCoord(null);
    setShowStopsDrawerInFullscreen(false);
    setVisualizerMode("map");
    setMapRouteBuilderActive(true);
    if (!builderRouteName.trim()) {
      setBuilderRouteName(`Route ${routesList.length + 1}`);
    }
    if (!builderBusNumber.trim()) {
      setBuilderBusNumber(`Bus #0${routesList.length + 1}`);
    }
    if (!schoolPin && visibleBuses.length === 0 && mapRouteOverlays.length === 0) {
      void fetchApproxIpLocation().then((loc) => {
        if (loc) {
          setMapFocusPoint({ lat: loc.latitude, lng: loc.longitude, zoom: 13, seq: Date.now() });
        }
      });
    }
    toast.info("Ab map par kahin bhi tap karein — har tap ek Bus Stop / Village ban jayega!");
  };

  const handleAnyMapClick = (lat: number, lng: number) => {
    if (!canManageFleet) return;
    setTappedMapCoord({ lat, lng });
    setTapStopName("");
    setTapStopFee("");
    if (mapRouteBuilderActive) {
      setTapActionTab("builder_stop");
    } else if (routesList.length > 0) {
      setTapActionTab("existing_stop");
      setTapTargetRouteId(selectedBusRouteObj?.id || routesList[0]?.id || "");
    } else {
      setTapActionTab("builder_stop");
    }
  };

  const handleSaveMapRouteBuilder = async () => {
    const sid = school?.id || "default";
    const cleanRoute = builderRouteName.trim() || `Route ${routesList.length + 1}`;
    const cleanBus = builderBusNumber.trim() || `Bus #0${routesList.length + 1}`;
    if (builderStops.length === 0) {
      toast.error("Kam se kam 1 stop map par tap karke add karein.");
      return;
    }
    setSavingMapRoute(true);
    try {
      const busId = `bus_${Date.now()}`;
      const routeId = `route_${Date.now()}`;
      deletedBusIdsRef.current.delete(busId);
      const stopsPayload = builderStops.map((s, idx) => ({
        id: s.id,
        stopName: s.stopName.trim() || `Stop ${idx + 1}`,
        pickupTime: `07:${String(Math.min(55, 10 + idx * 8)).padStart(2, "0")}`,
        dropTime: `14:${String(Math.max(10, 45 - idx * 6)).padStart(2, "0")}`,
        distanceKm: idx * 2,
        lat: s.lat,
        lng: s.lng,
        ...(s.monthlyFeeOverride && s.monthlyFeeOverride > 0
          ? { monthlyFeeOverride: s.monthlyFeeOverride }
          : {}),
      }));

      const routeObj: SchoolBusRoute = {
        id: routeId,
        schoolId: sid,
        routeName: cleanRoute,
        routeCode: `R-0${routesList.length + 1}`,
        busId,
        busNumber: cleanBus,
        driverName: builderDriverName.trim() || "Bus Driver",
        driverPhone: builderDriverPhone.trim(),
        monthlyFee: Number(builderMonthlyFee) || 900,
        stops: stopsPayload,
        active: true,
        updatedAt: new Date().toISOString(),
      };

      const nextRoutes = await saveRouteRecord(sid, routeObj);
      setRoutesList(nextRoutes);
      setBuses(buildMergedFleetList(sid));
      setSelectedBusId(busId);
      setMapRouteBuilderActive(false);
      setBuilderStops([]);
      setBuilderRouteName("");
      setBuilderBusNumber("");
      setBuilderDriverName("");
      setBuilderDriverPhone("");
      toast.success(`🛣️ "${cleanRoute}" (${stopsPayload.length} stops) Map se save & sync ho gaya!`);
    } finally {
      setSavingMapRoute(false);
    }
  };

  const handleConfirmTapAction = async () => {
    if (!tappedMapCoord || !school?.id) return;
    const { lat, lng } = tappedMapCoord;

    if (tapActionTab === "builder_stop") {
      const idx = builderStops.length + 1;
      const stopName = tapStopName.trim() || `Stop ${idx}`;
      const feeNum = Math.max(0, Number(tapStopFee || 0));
      setMapRouteBuilderActive(true);
      if (!builderRouteName.trim()) {
        setBuilderRouteName(`Route ${routesList.length + 1}`);
      }
      if (!builderBusNumber.trim()) {
        setBuilderBusNumber(`Bus #0${routesList.length + 1}`);
      }
      setBuilderStops((prev) => [
        ...prev,
        {
          id: `stp_${Date.now()}_${idx}`,
          stopName,
          lat,
          lng,
          ...(feeNum > 0 ? { monthlyFeeOverride: feeNum } : {}),
        },
      ]);
      setTappedMapCoord(null);
      setTapStopName("");
      setTapStopFee("");
      toast.success(`📍 "${stopName}" route builder me add ho gaya! Aur stops tap karein ya Save Route dabayein.`);
      return;
    }

    if (tapActionTab === "existing_stop") {
      const targetRoute = routesList.find((r) => r.id === tapTargetRouteId) || routesList[0];
      if (!targetRoute) {
        toast.error("Koi existing route nahi mila — Naya Route tab chunein.");
        return;
      }
      const stopName = tapStopName.trim();
      if (!stopName) {
        toast.error("Village / Stop ka naam likhein.");
        return;
      }
      setSavingTapAction(true);
      try {
        const feeNum = Math.max(0, Number(tapStopFee || 0));
        const updated = await updateRouteStopCoordinate(
          school.id,
          targetRoute.busId || targetRoute.id,
          stopName,
          lat,
          lng,
          {
            appendIfMissing: true,
            overwriteExisting: true,
            monthlyFeeOverride: feeNum > 0 ? feeNum : undefined,
          }
        );
        if (updated) {
          setRoutesList(getLocalRoutes(school.id));
          toast.success(`📍 "${stopName}" (${targetRoute.routeName}) me save ho gaya!`);
          setTappedMapCoord(null);
        } else {
          toast.error("Stop save nahi ho saka.");
        }
      } finally {
        setSavingTapAction(false);
      }
      return;
    }

    if (tapActionTab === "student_pin") {
      setTappedMapCoord(null);
      openStudentPinEditor(null);
      setStudentPinLinkInput(`${lat}, ${lng}`);
      toast.info("Student chunein aur Save dabayein — tapped map location fill ho gayi hai!");
    }
  };

  return (
    <div className={isEmbedded ? "space-y-3.5" : "bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 shadow-xl space-y-4"}>
      {/* 95% FULLSCREEN ADMIN LIVE FLEET MAP OVERLAY */}
      {isFullscreenMap && (
        <div className="fixed inset-2 sm:inset-3 z-[90] rounded-2xl bg-slate-950 border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden">
          {/* Compact Top Bar with Prominent Back Button */}
          <div className="px-3 py-2 sm:px-4 sm:py-2.5 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (initialFullscreen && onClose) {
                    onClose();
                  } else {
                    setIsFullscreenMap(false);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
              >
                <ArrowLeft size={14} /> Back
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs sm:text-sm font-black text-white truncate">
                    All Buses Live Map
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black shrink-0">
                    {activeBuses.length}/{buses.length} Live
                  </span>
                </div>
                {currentSelectedBus && (
                  <p className="text-[10px] text-slate-400 truncate">
                    {currentSelectedBus.busNumber}
                    {areaByBusId[currentSelectedBus.busId]
                      ? ` • 📍 ${areaByBusId[currentSelectedBus.busId]}`
                      : currentSelectedBus.currentStop
                        ? ` • ${currentSelectedBus.currentStop}`
                        : ""}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
              {canManageFleet && (
                <button
                  type="button"
                  onClick={() => {
                    if (mapRouteBuilderActive) {
                      setMapRouteBuilderActive(false);
                    } else {
                      openMapRouteBuilder();
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer border transition shadow-xs ${
                    mapRouteBuilderActive
                      ? "bg-amber-500 text-slate-950 border-white"
                      : "bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-400/50"
                  }`}
                >
                  <Plus size={13} />
                  <span>{mapRouteBuilderActive ? `Route Builder (${builderStops.length})` : "Map se Route Add Karein"}</span>
                </button>
              )}
              {(pinningStudentTarget || pinningStopName) && (
                <button
                  type="button"
                  onClick={() => {
                    setPinningStudentTarget(null);
                    setPinningStopName(null);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer border border-rose-400/50 shadow-xs"
                >
                  <X size={13} /> Cancel Pin
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowStopsDrawerInFullscreen((p) => !p)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer border transition ${
                  showStopsDrawerInFullscreen
                    ? "bg-amber-500 text-slate-950 border-amber-300"
                    : "bg-slate-800 hover:bg-slate-700 text-amber-300 border-slate-700"
                }`}
              >
                <Users size={13} />
                <span>Routes &amp; Stops ({mergedStudentPins.length})</span>
              </button>
              <div className="flex items-center bg-slate-950 p-0.5 rounded-xl border border-slate-800 text-[11px]">
                <button
                  type="button"
                  onClick={() => setFilterMode("all")}
                  className={`px-2 py-1 rounded-lg font-bold cursor-pointer transition ${
                    filterMode === "all" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  All ({buses.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode("active")}
                  className={`px-2 py-1 rounded-lg font-bold cursor-pointer transition ${
                    filterMode === "active" ? "bg-emerald-600 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  Live ({activeBuses.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsFullscreenMap(false)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                title="Fleet Setup & Controls"
              >
                <Minimize2 size={13} /> <span className="hidden sm:inline">Manage / Setup</span>
              </button>
            </div>
          </div>

          {/* Route Filter Bar in Fullscreen (All Routes, Route 1, Route 2...) */}
          {routeCatalog.length > 0 && (
            <div className="px-3 py-1.5 bg-slate-950 border-b border-slate-800/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              <button
                type="button"
                onClick={() => setSelectedRouteFilter("ALL")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer shrink-0 border transition ${
                  selectedRouteFilter === "ALL"
                    ? "bg-amber-500 text-slate-950 border-amber-300"
                    : "bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700"
                }`}
              >
                All Routes ({mergedStudentPins.length})
              </button>
              {routeCatalog.map((rt) => {
                const isSel = selectedRouteFilter === rt.key;
                return (
                  <button
                    key={rt.key}
                    type="button"
                    onClick={() => setSelectedRouteFilter(rt.key)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer shrink-0 border flex items-center gap-1.5 transition ${
                      isSel
                        ? "bg-slate-800 text-white border-amber-400"
                        : "bg-slate-900/80 text-slate-300 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: rt.color }}
                    />
                    <span>{rt.shortLabel}</span>
                    <span className="text-[10px] opacity-75">
                      ({rt.studentPins.length})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Main 95% Map Canvas */}
          <div className="flex-1 min-h-0 relative bg-slate-950">
            {visibleBuses.length === 0 && mapRouteOverlays.length === 0 && mapHomePinOverlays.length === 0 && !schoolPin && !(pinningStudentTarget || pinningStopName) && !mapRouteBuilderActive ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 text-amber-400 flex items-center justify-center">
                  <Bus size={24} />
                </div>
                <p className="text-sm font-black text-white">
                  {filterMode === "active"
                    ? "अभी कोई बस लाइव ट्रिप पर नहीं है"
                    : "अभी कोई स्कूल बस, रूट या स्टूडेंट स्टॉप दर्ज नहीं है"}
                </p>
                <div className="flex items-center gap-2 flex-wrap justify-center">
                  {filterMode === "active" && buses.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFilterMode("all")}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      All Buses देखें ({buses.length})
                    </button>
                  )}
                  {canManageFleet && (
                    <>
                      <button
                        type="button"
                        onClick={openMapRouteBuilder}
                        className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                      >
                        <MapIcon size={14} /> Map se Route Banayein
                      </button>
                      <button
                        type="button"
                        onClick={() => openStudentPinEditor(null)}
                        className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                      >
                        <MapPin size={14} /> Add Student Stop
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddBusModal(true)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus size={14} /> Add Bus &amp; Driver
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <LiveBusGoogleMap
                buses={visibleBuses.map((b) => {
                  const share = b.liveShareUrl || liveShareByBusId[b.busId] || "";
                  return share ? { ...b, liveShareUrl: share } : b;
                })}
                selectedBusId={currentSelectedBus?.busId}
                onSelectBus={(bid) => setSelectedBusId(bid)}
                routes={mapRouteOverlays}
                homePins={mapHomePinOverlays}
                schoolPin={schoolPin}
                focusPoint={mapFocusPoint}
                heightClass="h-full"
                schoolId={school?.id}
                schoolCode={school?.code}
                googleMapsApiKey={schoolMapsApiKey || school?.googleMapsApiKey}
                pinPickLabel={
                  pinningStudentTarget
                    ? `${pinningStudentTarget.studentName} (${pinningStudentTarget.busStop || "Stop"})`
                    : pinningStopName
                }
                onPickLocation={handlePinStopOnMap}
                onMapClick={canManageFleet ? handleAnyMapClick : undefined}
                mapClickActiveHint={
                  mapRouteBuilderActive
                    ? `Route Builder Active: Map par kahin bhi tap karein Stop #${builderStops.length + 1} add karne ke liye`
                    : null
                }
                showOpenInMapsButton={true}
                fitAllOnLoad={true}
                onAreaNamesResolved={setAreaByBusId}
              />
            )}

            {/* Floating Map Route Builder Control Bar (Fullscreen) */}
            {canManageFleet && mapRouteBuilderActive && (
              <div className="absolute bottom-3 left-3 right-3 sm:left-4 sm:right-auto sm:w-[440px] z-[95] rounded-2xl bg-slate-900/95 backdrop-blur-md border-2 border-amber-400/70 shadow-2xl p-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-amber-300 font-black">
                    <MapIcon size={14} />
                    <span>Map se Naya Route Banayein ({builderStops.length} Stops)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMapRouteBuilderActive(false);
                      setBuilderStops([]);
                    }}
                    className="p-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                    title="Close Route Builder"
                  >
                    <X size={13} />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    value={builderRouteName}
                    onChange={(e) => setBuilderRouteName(e.target.value)}
                    placeholder="Route Name *"
                    className="col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-bold"
                  />
                  <input
                    type="number"
                    min={0}
                    value={builderMonthlyFee}
                    onChange={(e) => setBuilderMonthlyFee(Number(e.target.value) || 0)}
                    placeholder="₹ Fee"
                    title="Default Route Van Fee ₹/mo"
                    className="px-2 py-1.5 rounded-lg bg-slate-950 border border-emerald-500/40 text-emerald-300 font-black tabular-nums"
                  />
                  <input
                    type="text"
                    value={builderBusNumber}
                    onChange={(e) => setBuilderBusNumber(e.target.value)}
                    placeholder="Bus / Van No *"
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                  <input
                    type="text"
                    value={builderDriverName}
                    onChange={(e) => setBuilderDriverName(e.target.value)}
                    placeholder="Driver Name"
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                  <input
                    type="tel"
                    value={builderDriverPhone}
                    onChange={(e) => setBuilderDriverPhone(e.target.value)}
                    placeholder="Driver Phone"
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                  />
                </div>

                {builderStops.length > 0 ? (
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                    {builderStops.map((st, idx) => (
                      <div key={st.id} className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-slate-950/90 border border-slate-800">
                        <span className="text-[11px] font-bold text-white truncate">
                          {idx + 1}. {st.stopName}
                          {st.monthlyFeeOverride ? (
                            <span className="ml-1.5 text-emerald-300 font-mono">₹{st.monthlyFeeOverride}/mo</span>
                          ) : null}
                        </span>
                        <button
                          type="button"
                          onClick={() => setBuilderStops((prev) => prev.filter((x) => x.id !== st.id))}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer p-0.5"
                          title="Remove stop"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                    👆 Map par kahin bhi click/tap karein — pehla Village/Stop wahan add ho jayega!
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[10px] text-slate-400">
                    Har click = Naya Stop GPS pin
                  </span>
                  <button
                    type="button"
                    disabled={savingMapRoute || builderStops.length === 0}
                    onClick={handleSaveMapRouteBuilder}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 size={13} />
                    <span>{savingMapRoute ? "Saving..." : `Route Save Karein (${builderStops.length})`}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Fullscreen Slide-Over Routes & Student Stops Directory Drawer */}
            {showStopsDrawerInFullscreen && (
              <div className="absolute top-2 right-2 bottom-2 w-80 max-w-[calc(100%-1rem)] z-[100] rounded-2xl bg-slate-900/95 backdrop-blur-md border border-slate-700 shadow-2xl flex flex-col overflow-hidden">
                <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-xs font-black text-white truncate">
                      Routes &amp; Student Stops ({mergedStudentPins.length})
                    </h3>
                    <p className="text-[10px] text-slate-400 truncate">
                      Kisi bhi student par tap karke map par focus karein
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowStopsDrawerInFullscreen(false)}
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
                <div className="p-2 border-b border-slate-800">
                  <input
                    type="text"
                    value={stopDirectorySearch}
                    onChange={(e) => setStopDirectorySearch(e.target.value)}
                    placeholder="Student ya Stop khojein..."
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-2.5">
                  {visibleRouteCatalog.map((rt) => {
                    const q = stopDirectorySearch.trim().toLowerCase();
                    const filteredPins = rt.studentPins.filter(
                      (p) =>
                        !q ||
                        p.studentName.toLowerCase().includes(q) ||
                        (p.busStop || "").toLowerCase().includes(q) ||
                        (p.className || "").toLowerCase().includes(q)
                    );
                    if (filteredPins.length === 0 && q) return null;
                    return (
                      <div key={rt.key} className="rounded-xl bg-slate-950/90 border border-slate-800 p-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-black text-white flex items-center gap-1.5 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: rt.color }}
                            />
                            <span className="truncate">{rt.fullTitle}</span>
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] font-mono text-emerald-300">
                              {filteredPins.length} stops
                            </span>
                            {canManageFleet && rt.routeObj?.id && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRouteFromRadar(rt.routeObj!.id, rt.routeObj?.busId || rt.bus?.busId)}
                                className="p-1 rounded bg-rose-950/70 hover:bg-rose-900 text-rose-300 cursor-pointer"
                                title="Delete Route"
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                          </div>
                        </div>
                        {filteredPins.length === 0 ? (
                          <p className="text-[10px] text-slate-500">Is route par abhi GPS pin nahi hai.</p>
                        ) : (
                          <div className="divide-y divide-slate-800/70">
                            {filteredPins.map((pin) => {
                              const schoolDist = schoolPin
                                ? formatDistanceShort(haversineMeters(schoolPin.lat, schoolPin.lng, pin.homeLat, pin.homeLng))
                                : "";
                              return (
                                <button
                                  key={pin.studentId}
                                  type="button"
                                  onClick={() => focusStudentStopOnMap(pin.homeLat, pin.homeLng, 16)}
                                  className="w-full py-1.5 text-left hover:bg-slate-900 rounded-lg px-1 transition cursor-pointer flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-bold text-white truncate">
                                      {pin.studentName}
                                      {pin.className ? ` (${pin.className})` : ""}
                                    </p>
                                    <p className="text-[10px] text-amber-300 truncate">
                                      📍 {pin.busStop || "Home Stop"}
                                      {schoolDist ? ` • 🏫 ${schoolDist}` : ""}
                                    </p>
                                  </div>
                                  <span className="text-[10px] font-bold text-sky-400 shrink-0">Focus ↗</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Compact Live Fleet Selector & Admin Actions Strip */}
          {buses.length > 0 && (
            <div className="px-2.5 py-2 sm:px-3.5 bg-slate-900/95 border-t border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0">
                {visibleBuses.map((b) => {
                  const isSel = b.busId === currentSelectedBus?.busId;
                  const isLive = b.tripStatus === "started";
                  const areaLabel = areaByBusId[b.busId] || b.currentStop || "Depot";
                  return (
                    <button
                      key={b.busId}
                      type="button"
                      onClick={() => setSelectedBusId(b.busId)}
                      className={`px-2.5 py-1.5 rounded-xl border text-left transition cursor-pointer shrink-0 flex items-center gap-2 ${
                        isSel
                          ? "bg-amber-500/20 border-amber-400 text-white"
                          : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isLive ? "bg-emerald-400 animate-pulse" : "bg-slate-500"
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-black leading-tight whitespace-nowrap">
                          {b.busNumber.split("(")[0].trim()}
                          <span className="ml-1.5 font-mono text-[10px] text-emerald-300">
                            {isLive ? `${b.speed || 0} km/h` : "Idle"}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate max-w-[155px]">
                          📍 {areaLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {currentSelectedBus && (
                <div className="flex items-center gap-1.5 shrink-0">
                  {currentSelectedBus.driverPhone && (
                    <a
                      href={`tel:${currentSelectedBus.driverPhone}`}
                      className="px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center gap-1 shadow-xs"
                    >
                      <Phone size={12} /> <span className="hidden sm:inline">Call</span>
                    </a>
                  )}
                  {(() => {
                    const liveShare =
                      currentSelectedBus.tripStatus === "started" && currentSelectedBus.liveShareActive !== false
                        ? String(currentSelectedBus.liveShareUrl || liveShareByBusId[currentSelectedBus.busId] || "").trim()
                        : "";
                    const hasPin =
                      Number(currentSelectedBus.latitude) !== 0 &&
                      Number(currentSelectedBus.longitude) !== 0;
                    const targetUrl =
                      (hasPin
                        ? getGoogleMapsUrl(currentSelectedBus.latitude, currentSelectedBus.longitude)
                        : "") || liveShare;
                    if (!targetUrl) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => safeOpenExternalUrl(targetUrl)}
                        className="px-2.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-xs"
                        title={!hasPin && liveShare ? "Open Driver's Live Location Share in Google Maps" : "Open selected bus in Google Maps (Free)"}
                      >
                        <ExternalLink size={12} /> <span>{!hasPin && liveShare ? "Live G-Maps" : "Google Maps"}</span>
                      </button>
                    );
                  })()}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 shrink-0">
            <Bus size={20} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-white tracking-wide truncate">
                Live Bus Fleet Radar (लाइव बस ट्रैकर)
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold shrink-0">
                {activeBuses.length} Active On Route
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400">
              Real-time GPS telemetry • Auto-syncing every 3-5 seconds
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageFleet && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMapsApiKeyDraft(schoolMapsApiKey || String(school?.googleMapsApiKey || "").trim());
                  setShowMapsApiKeyModal(true);
                }}
                className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 border transition-all cursor-pointer ${
                  schoolMapsApiKey || school?.googleMapsApiKey
                    ? "bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40"
                    : "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700"
                }`}
                title="Optional Google Maps API Key (Default Free Map)"
              >
                <Sliders size={14} />
                <span>{schoolMapsApiKey || school?.googleMapsApiKey ? "G-Maps API: ON" : "Map API Key"}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddBusModal(true)}
                className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                <Plus size={14} /> Add Bus &amp; Driver
              </button>
            </>
          )}
          {onOpenDriverConsole && (
            <button
              type="button"
              onClick={onOpenDriverConsole}
              className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Navigation size={14} /> Driver Console
            </button>
          )}

          <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => setFilterMode("all")}
              className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                filterMode === "all" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All ({buses.length})
            </button>
            <button
              onClick={() => setFilterMode("active")}
              className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                filterMode === "active" ? "bg-emerald-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Active ({activeBuses.length})
            </button>
          </div>
        </div>
      </div>

      {/* School Admin Quick 3-Step Setup Strip (Hairline-divided, no nested box) */}
      {canManageFleet && (
        <div className="pb-3 border-b border-slate-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="text-slate-300 space-y-0.5">
            <p className="font-black text-amber-300 text-[11px] uppercase tracking-wider">
              School Bus Setup (3 Aasan Steps):
            </p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              1) <strong className="text-white">Add Bus &amp; Driver</strong> dabakar bus jodein (saath hi <strong className="text-amber-300">Driver ID Card + QR</strong> ban jayega) → 2) Driver apne ID Card ka <strong className="text-white">QR Code scan</strong> karke app me login karega → 3) Driver <strong className="text-emerald-300">Start Trip</strong> dabayega aur live tracking chalu ho jayegi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {currentSelectedBus && (
              <button
                type="button"
                onClick={() =>
                  setSelectedDriverForIdCard({
                    busId: currentSelectedBus.busId,
                    busNumber: currentSelectedBus.busNumber,
                    route: currentSelectedBus.route,
                    driverName: currentSelectedBus.driverName || "Bus Driver",
                    driverPhone: currentSelectedBus.driverPhone || "",
                  })
                }
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <QrCode size={14} />
                <span>Driver ID Card (QR)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCopyDriverLink(currentSelectedBus)}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Link2 size={14} />
              <span>{currentSelectedBus ? "Copy Driver Link" : "Copy Driver Portal Link"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Route Filter Tabs (School Campus -> Route 1, Route 2, ...) */}
      {routeCatalog.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSelectedRouteFilter("ALL")}
            className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer shrink-0 border transition ${
              selectedRouteFilter === "ALL"
                ? "bg-amber-500 text-slate-950 border-amber-300 shadow"
                : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
            }`}
          >
            All Routes ({mergedStudentPins.length} Stops)
          </button>
          {routeCatalog.map((rt) => {
            const isSel = selectedRouteFilter === rt.key;
            return (
              <button
                key={rt.key}
                type="button"
                onClick={() => {
                  setSelectedRouteFilter(rt.key);
                  if (rt.bus) setSelectedBusId(rt.bus.busId);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer shrink-0 border flex items-center gap-1.5 transition ${
                  isSel
                    ? "bg-slate-800 text-white border-amber-400 shadow"
                    : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: rt.color }}
                />
                <span>{rt.shortLabel}</span>
                <span className="px-1.5 py-0.5 rounded-md bg-slate-900 text-[10px] font-mono text-emerald-300">
                  {rt.studentPins.length}
                </span>
              </button>
            );
          })}
          {!schoolPin && canManageFleet && (
            <span className="ml-auto text-[10px] text-amber-300 shrink-0 px-2">
              💡 School GPS सेट करें ताकि रूट स्कूल से दिखे
            </span>
          )}
        </div>
      )}

      {/* Grid: Left List + Right Interactive Vector Radar */}
      {!currentSelectedBus && routeCatalog.length === 0 && mergedStudentPins.length === 0 && unpinnedNonBusStudents.length === 0 && !schoolPin && !(pinningStudentTarget || pinningStopName) && !mapRouteBuilderActive ? (
        <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 text-amber-400 flex items-center justify-center mx-auto">
            <Bus size={24} />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-black text-white">अभी कोई लाइव बस, रूट या स्टूडेंट स्टॉप दर्ज नहीं है</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              सीधे मैप पर टैप करके नया रूट बनायें, या अपनी पहली स्कूल बस और ड्राइवर का नाम जोड़ें।
            </p>
          </div>
          {canManageFleet && (
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setIsFullscreenMap(true);
                  openMapRouteBuilder();
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-2 cursor-pointer shadow"
              >
                <MapIcon size={15} /> Map se Route Banayein
              </button>
              <button
                type="button"
                onClick={() => openStudentPinEditor(null)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs inline-flex items-center gap-2 cursor-pointer shadow"
              >
                <MapPin size={15} /> Add Student Stop Pin
              </button>
              <button
                type="button"
                onClick={() => setShowAddBusModal(true)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs inline-flex items-center gap-2 cursor-pointer shadow"
              >
                <Plus size={16} /> Add First School Bus &amp; Driver
              </button>
            </div>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Fleet & Route List (4 cols) */}
        <div className="lg:col-span-4 space-y-2.5">
          {visibleBuses.length > 0 ? visibleBuses.map((bus) => {
            const isSelected = bus.busId === currentSelectedBus?.busId;
            const isLive = bus.tripStatus === "started";

            return (
              <div
                key={bus.busId}
                onClick={() => setSelectedBusId(bus.busId)}
                className={`p-4 rounded-2xl border transition-all cursor-pointer text-left ${
                  isSelected
                    ? "bg-slate-800/90 border-amber-500/60 shadow-lg shadow-amber-500/10 ring-1 ring-amber-500/30"
                    : "bg-slate-950/70 border-slate-800 hover:border-slate-700 hover:bg-slate-900/60"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-white">{bus.busNumber}</span>
                  </div>

                  {isLive ? (
                    <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-black animate-pulse">
                      <Radio size={12} className="animate-spin" /> LIVE • {bus.speed} km/h
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-semibold">
                      Depot Idle
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-300 font-medium mb-2 line-clamp-1">{bus.route}</p>

                {/* Sub details */}
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800/80">
                  <span className="flex items-center gap-1 min-w-0">
                    <MapPin size={12} className="text-indigo-400 shrink-0" />
                    <span className="truncate max-w-[170px]">
                      {areaByBusId[bus.busId] || bus.currentStop || "Depot"}
                    </span>
                  </span>
                  <span className="font-mono text-slate-500 shrink-0">
                    {bus.lastUpdated ? new Date(bus.lastUpdated).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—"}
                  </span>
                </div>
              </div>
            );
          }) : (
            <div className="p-4 rounded-2xl border border-slate-800 bg-slate-950/80 space-y-2.5">
              <div className="flex items-center gap-2 text-amber-300 text-xs font-black">
                <MapPin size={15} /> School Routes &amp; Stops Overview
              </div>
              <p className="text-[11px] text-slate-400">
                Abhi bus GPS live nahi hai, par aap niche ke sabhi routes (Route 1, Route 2...) aur unke students ke stops map par dekh sakte hain.
              </p>
              <div className="space-y-1.5">
                {routeCatalog.map((rt) => (
                  <div
                    key={rt.key}
                    className={`w-full p-2.5 rounded-xl border text-left transition flex items-center justify-between gap-2 ${
                      selectedRouteFilter === rt.key
                        ? "bg-slate-800 border-amber-400 text-white"
                        : "bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedRouteFilter((prev) => (prev === rt.key ? "ALL" : rt.key))}
                      className="min-w-0 flex-1 flex items-center gap-2 text-left cursor-pointer"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: rt.color }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{rt.fullTitle}</p>
                        <p className="text-[10px] text-slate-400">
                          {rt.studentPins.length} Pinned Stops
                          {rt.unpinnedStudents.length > 0 ? ` • ${rt.unpinnedStudents.length} No GPS` : ""}
                        </p>
                      </div>
                    </button>
                    {canManageFleet && rt.routeObj?.id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRouteFromRadar(rt.routeObj!.id, rt.routeObj?.busId || rt.bus?.busId)}
                        className="p-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-500/30 cursor-pointer shrink-0"
                        title="Delete Route"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Live Radar & Vehicle HUD (8 cols — Single Card Surface with Hairline Dividers) */}
        <div className="lg:col-span-8 bg-slate-950 border border-slate-800 rounded-2xl p-3 sm:p-4 flex flex-col justify-between relative overflow-hidden space-y-3">
          {/* Top Info Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 z-10">
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold tracking-widest text-amber-400 block">
                Full Fleet, Routes &amp; Student Stops Map
              </span>
              <h3 className="text-base font-black text-white truncate">
                {currentSelectedBus ? currentSelectedBus.busNumber : `${school?.name || "School"} — Route & Stop Map`}
              </h3>
              <p className="text-xs text-slate-400 truncate">
                {currentSelectedBus
                  ? (areaByBusId[currentSelectedBus.busId]
                      ? `📍 ${areaByBusId[currentSelectedBus.busId]} • ${currentSelectedBus.route}`
                      : currentSelectedBus.route)
                  : `${routeCatalog.length} Routes • ${mergedStudentPins.length} Student Stops`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <div className="flex items-center bg-slate-900 p-0.5 rounded-xl border border-slate-800 text-[11px]">
                <button
                  type="button"
                  onClick={() => setVisualizerMode("map")}
                  className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                    visualizerMode === "map"
                      ? "bg-amber-500 text-slate-950"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <MapIcon size={12} /> Live Map
                </button>
                <button
                  type="button"
                  onClick={() => setVisualizerMode("radar")}
                  className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                    visualizerMode === "radar"
                      ? "bg-emerald-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Radio size={12} /> 2 KM Radar
                </button>
              </div>
              {visualizerMode === "map" && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsFullscreenMap(true)}
                    className="px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black flex items-center gap-1 cursor-pointer shadow-xs transition"
                    title="Open 95% Fullscreen Map for All Buses & Routes"
                  >
                    <Maximize2 size={12} /> 95% Full Map
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHomePinsOnMap((prev) => !prev)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 border cursor-pointer transition ${
                      showHomePinsOnMap
                        ? "bg-emerald-600/20 text-emerald-300 border-emerald-500/40"
                        : "bg-slate-800 text-slate-400 border-slate-700"
                    }`}
                    title="Show/Hide Student Home Pins on Map"
                  >
                    <Home size={12} /> Stops ({mapHomePinOverlays.length})
                  </button>
                </>
              )}
              {currentSelectedBus && (() => {
                const liveShare =
                  currentSelectedBus.tripStatus === "started" && currentSelectedBus.liveShareActive !== false
                    ? String(currentSelectedBus.liveShareUrl || liveShareByBusId[currentSelectedBus.busId] || "").trim()
                    : "";
                const hasPin =
                  Number(currentSelectedBus.latitude) !== 0 &&
                  Number(currentSelectedBus.longitude) !== 0;
                const targetUrl =
                  (hasPin
                    ? getGoogleMapsUrl(currentSelectedBus.latitude, currentSelectedBus.longitude)
                    : "") || liveShare;
                if (!targetUrl) return null;
                return (
                  <button
                    type="button"
                    onClick={() => safeOpenExternalUrl(targetUrl)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 text-xs font-bold flex items-center gap-1 transition-colors border border-slate-700 cursor-pointer"
                  >
                    <ExternalLink size={13} /> {!hasPin && liveShare ? "Live G-Maps" : "Google Maps"}
                  </button>
                );
              })()}
              {canManageFleet && currentSelectedBus && (
                <>
                  <button
                    type="button"
                    onClick={() => handleOpenEditBus(currentSelectedBus)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 border border-slate-700 cursor-pointer"
                    title="Edit Bus & Driver"
                  >
                    <Edit3 size={13} /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteBus(currentSelectedBus.busId)}
                    className="px-2.5 py-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 text-xs font-bold flex items-center gap-1 border border-rose-500/30 cursor-pointer"
                    title="Delete Bus"
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </>
              )}
              {currentSelectedBus?.driverPhone && (
                <a
                  href={`tel:${currentSelectedBus.driverPhone}`}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 transition-colors shadow-xs"
                >
                  <Phone size={13} /> Call Driver
                </a>
              )}
            </div>
          </div>

          {/* Admin 1-Tap Stop Pinning Bar (Hairline-divided strip, no nested card box) */}
          {canManageFleet && visualizerMode === "map" && (
            <div className="pt-2.5 border-t border-slate-800/70 flex flex-wrap items-center gap-1.5 text-[11px]">
              {selectedBusRouteObj && selectedBusRouteObj.stops.length > 0 && (
                <>
                  <span className="font-black text-amber-300 flex items-center gap-1 mr-1">
                    <LocateFixed size={13} /> Pin Route Stops:
                  </span>
                  {selectedBusRouteObj.stops.map((st, idx) => {
                    const hasCoords = Number.isFinite(Number(st.lat)) && Number.isFinite(Number(st.lng));
                    const isPicking = pinningStopName === st.stopName && !pinningStudentTarget;
                    return (
                      <button
                        key={st.id || `${st.stopName}_${idx}`}
                        type="button"
                        onClick={() => {
                          setPinningStudentTarget(null);
                          setPinningStopName((prev) => (prev === st.stopName ? null : st.stopName));
                        }}
                        className={`px-2 py-1 rounded-lg font-bold border flex items-center gap-1 cursor-pointer transition ${
                          isPicking
                            ? "bg-amber-500 text-slate-950 border-white animate-pulse"
                            : hasCoords
                              ? "bg-emerald-950/60 text-emerald-300 border-emerald-500/40 hover:bg-emerald-900/60"
                              : "bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-500/50"
                        }`}
                        title={
                          hasCoords
                            ? `Pinned (${Number(st.lat).toFixed(4)}, ${Number(st.lng).toFixed(4)}) — क्लिक करके लोकेशन बदलें`
                            : "क्लिक करें और फिर मैप पर इस स्टॉप की जगह टैप करें"
                        }
                      >
                        <span>{idx + 1}. {st.stopName}</span>
                        {hasCoords && <CheckCircle2 size={11} className="text-emerald-400" />}
                      </button>
                    );
                  })}
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsFullscreenMap(true);
                  openMapRouteBuilder();
                }}
                className="ml-auto px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black border border-amber-300 flex items-center gap-1 cursor-pointer"
              >
                <MapIcon size={12} /> Map se Route Add Karein
              </button>

              <button
                type="button"
                onClick={() => openStudentPinEditor(null)}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold border border-indigo-400/40 flex items-center gap-1 cursor-pointer"
              >
                <Plus size={12} /> Student Home / Stop Add Karein
              </button>

              {(pinningStopName || pinningStudentTarget) && (
                <button
                  type="button"
                  onClick={() => {
                    setPinningStopName(null);
                    setPinningStudentTarget(null);
                  }}
                  className="px-2 py-1 rounded-lg bg-rose-950/70 text-rose-300 border border-rose-500/30 font-bold cursor-pointer"
                >
                  Cancel Pin
                </button>
              )}
            </div>
          )}

          {/* Big Full-Fleet Interactive Map (Default) OR 2 KM Proximity Radar */}
          {visualizerMode === "map" ? (
            <div>
              <LiveBusGoogleMap
                buses={visibleBuses.map((b) => {
                  const share = b.liveShareUrl || liveShareByBusId[b.busId] || "";
                  return share ? { ...b, liveShareUrl: share } : b;
                })}
                selectedBusId={currentSelectedBus?.busId}
                onSelectBus={(bid) => setSelectedBusId(bid)}
                routes={mapRouteOverlays}
                homePins={mapHomePinOverlays}
                schoolPin={schoolPin}
                focusPoint={mapFocusPoint}
                heightClass="h-[360px] sm:h-[490px]"
                schoolId={school?.id}
                schoolCode={school?.code}
                googleMapsApiKey={schoolMapsApiKey || school?.googleMapsApiKey}
                pinPickLabel={
                  pinningStudentTarget
                    ? `${pinningStudentTarget.studentName} (${pinningStudentTarget.busStop || "Stop"})`
                    : pinningStopName
                }
                onPickLocation={handlePinStopOnMap}
                onMapClick={canManageFleet ? handleAnyMapClick : undefined}
                mapClickActiveHint={
                  mapRouteBuilderActive
                    ? `Route Builder Active: Map par kahin bhi tap karein Stop #${builderStops.length + 1} add karne ke liye`
                    : canManageFleet
                      ? "💡 Map par kahin bhi tap karke naya Route ya Stop add karein"
                      : null
                }
                showOpenInMapsButton={true}
                fitAllOnLoad={true}
                onAreaNamesResolved={setAreaByBusId}
              />

              {canManageFleet && mapRouteBuilderActive && !isFullscreenMap && (
                <div className="mt-2.5 rounded-2xl bg-slate-900 border border-amber-400/60 p-3 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-amber-300 flex items-center gap-1.5">
                      <MapIcon size={14} /> Inline Map Route Builder ({builderStops.length} Stops)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsFullscreenMap(true)}
                        className="px-2 py-1 rounded-lg bg-sky-600 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Full Map
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMapRouteBuilderActive(false);
                          setBuilderStops([]);
                        }}
                        className="p-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <input
                      type="text"
                      value={builderRouteName}
                      onChange={(e) => setBuilderRouteName(e.target.value)}
                      placeholder="Route Name *"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-bold"
                    />
                    <input
                      type="text"
                      value={builderBusNumber}
                      onChange={(e) => setBuilderBusNumber(e.target.value)}
                      placeholder="Bus / Van No *"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      value={builderMonthlyFee}
                      onChange={(e) => setBuilderMonthlyFee(Number(e.target.value) || 0)}
                      placeholder="₹ Fee"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-emerald-500/40 text-emerald-300 font-black tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={savingMapRoute || builderStops.length === 0}
                      onClick={handleSaveMapRouteBuilder}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black cursor-pointer"
                    >
                      {savingMapRoute ? "Saving..." : `Save (${builderStops.length})`}
                    </button>
                  </div>
                  {builderStops.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {builderStops.map((st, idx) => (
                        <span
                          key={st.id}
                          className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-bold text-white flex items-center gap-1"
                        >
                          {idx + 1}. {st.stopName}
                          {st.monthlyFeeOverride ? ` (₹${st.monthlyFeeOverride})` : ""}
                          <button
                            type="button"
                            onClick={() => setBuilderStops((prev) => prev.filter((x) => x.id !== st.id))}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer ml-1"
                          >
                            <X size={11} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="my-4 relative w-full h-64 sm:h-72 rounded-2xl bg-gradient-to-b from-slate-900 to-slate-950 border border-emerald-500/30 flex items-center justify-center overflow-hidden">
              {/* Range Ring Labels (100% Free Haversine Radar) */}
              <span className="absolute top-2 left-3 text-[10px] font-black uppercase tracking-wider text-emerald-300 bg-emerald-950/70 px-2 py-0.5 rounded-full border border-emerald-500/30 z-10">
                100% FREE LIVE GHAR RADAR • 2 KM RANGE
              </span>
              <span className="absolute bottom-2 right-3 text-[10px] text-slate-400 font-mono z-10">
                {mergedStudentPins.length} Ghar Pins Tracked
              </span>

              {/* Concentric Range Circles */}
              <div className="absolute w-60 h-60 rounded-full border border-emerald-500/15"></div>
              <div className="absolute w-44 h-44 rounded-full border border-cyan-500/20"></div>
              <div className="absolute w-24 h-24 rounded-full border border-amber-500/25"></div>
              <div className="absolute inset-x-0 top-1/2 h-px bg-slate-800"></div>
              <div className="absolute inset-y-0 left-1/2 w-px bg-slate-800"></div>

              {/* Plotted Student Houses at True Bearing & Distance */}
              {proximityList.slice(0, 12).map((pin) => {
                const maxRadiusPx = 112;
                const clampedDist = Math.min(pin.distanceMeters, 2200);
                const radiusPx = Math.max(24, (clampedDist / 2200) * maxRadiusPx);
                const rad = ((pin.bearingDeg - 90) * Math.PI) / 180;
                const x = Math.cos(rad) * radiusPx;
                const y = Math.sin(rad) * radiusPx;
                const isNear = pin.distanceMeters <= 500;
                const isArrived = pin.distanceMeters <= 150;

                return (
                  <div
                    key={pin.studentId}
                    style={{
                      transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`,
                    }}
                    className="absolute z-10 flex flex-col items-center pointer-events-auto"
                    title={`${pin.studentName} — ${formatDistanceShort(pin.distanceMeters)}`}
                  >
                    <div
                      className={`px-1.5 py-0.5 rounded-lg text-[9px] font-black border shadow-md whitespace-nowrap flex items-center gap-1 ${
                        isArrived
                          ? "bg-emerald-500 text-slate-950 border-white animate-bounce"
                          : isNear
                            ? "bg-amber-500 text-slate-950 border-amber-200"
                            : "bg-slate-900/95 text-cyan-200 border-cyan-500/40"
                      }`}
                    >
                      <Home size={9} />
                      <span>{pin.studentName.split(" ")[0]}</span>
                      <span className="opacity-80 font-mono">
                        {formatDistanceShort(pin.distanceMeters)}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Center Bus Pin */}
              <div className="relative z-20 flex flex-col items-center">
                <div className="relative">
                  <span className="absolute -inset-2 rounded-full bg-amber-400 opacity-30 animate-pulse"></span>
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-600 to-amber-400 text-slate-950 flex items-center justify-center font-bold shadow-xl shadow-amber-500/30">
                    <Bus size={20} />
                  </div>
                </div>
                <div className="mt-1.5 px-2.5 py-0.5 rounded-full bg-slate-950/90 border border-amber-500/40 text-[10px] font-mono font-bold text-amber-300 shadow-md">
                  {currentSelectedBus ? `${currentSelectedBus.speed} km/h • ${currentSelectedBus.tripStatus === "started" ? "LIVE" : "DEPOT"}` : "NO BUS"}
                </div>
              </div>
            </div>
          )}

          {/* ROUTE-BY-ROUTE ALL STUDENTS & STOPS TRACKER (Route 1, Route 2, ...) */}
          <div className="pt-3 border-t border-slate-800/70 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                  <Users size={14} /> Routes &amp; Sabhi Bachho ke Stops (किस रूट से किस बच्चे के पास जाना है)
                </h4>
                <p className="text-[10px] text-slate-400">
                  {schoolPin
                    ? `🏫 ${schoolPin.name} se har route (Route 1, Route 2...) aur sabhi bachho ke stop locations`
                    : "Sabhi routes (Route 1, Route 2...) aur unke bachho ke stop GPS locations"}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={stopDirectorySearch}
                    onChange={(e) => setStopDirectorySearch(e.target.value)}
                    placeholder="Student ya Stop khojein..."
                    className="pl-7 pr-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white w-44"
                  />
                </div>
                {canManageFleet && (
                  <button
                    type="button"
                    onClick={() => openStudentPinEditor(null)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={12} /> Add Home / Stop Pin
                  </button>
                )}
              </div>
            </div>

            {mergedStudentPins.length === 0 && unpinnedBusStudents.length === 0 && unpinnedNonBusStudents.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                अभी किसी बच्चे/स्टॉप का GPS Pin सेव नहीं है। Admission के समय या ऊपर <strong>+ Add Home / Stop Pin</strong> दबाकर हर बच्चे के घर या स्टॉप की लोकेशन जोड़ें।
              </p>
            ) : (
              <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
                {visibleRouteCatalog.map((rt) => {
                  const q = stopDirectorySearch.trim().toLowerCase();
                  const filteredPins = rt.studentPins.filter(
                    (p) =>
                      !q ||
                      p.studentName.toLowerCase().includes(q) ||
                      (p.busStop || "").toLowerCase().includes(q) ||
                      (p.className || "").toLowerCase().includes(q)
                  );
                  const filteredUnpinned = rt.unpinnedStudents.filter(
                    (s) =>
                      !q ||
                      (s.name || "").toLowerCase().includes(q) ||
                      (s.busStop || "").toLowerCase().includes(q) ||
                      (s.className || "").toLowerCase().includes(q)
                  );
                  if (q && filteredPins.length === 0 && filteredUnpinned.length === 0) return null;
                  if (filteredPins.length === 0 && filteredUnpinned.length === 0 && rt.stops.length === 0) return null;

                  const distLookup = new Map(proximityList.map((p) => [p.studentId, p]));

                  return (
                    <div
                      key={rt.key}
                      className="rounded-xl bg-slate-900/70 border border-slate-800 p-2.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-800/80">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: rt.color }}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-black text-white truncate">
                              {rt.fullTitle}
                            </p>
                            {rt.bus && (
                              <p className="text-[10px] text-slate-400 truncate">
                                🚌 {rt.bus.busNumber}
                                {rt.bus.driverName ? ` • Driver: ${rt.bus.driverName}` : ""}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] shrink-0">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                            {filteredPins.length} Pinned
                          </span>
                          {filteredUnpinned.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                              {filteredUnpinned.length} No GPS
                            </span>
                          )}
                        </div>
                      </div>

                      {rt.stops.length > 0 && (
                        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar text-[10px] text-slate-300 pb-0.5">
                          {rt.stops.map((st, idx) => (
                            <React.Fragment key={st.id || `${rt.key}_${idx}`}>
                              {idx > 0 && <span className="text-slate-600 shrink-0">→</span>}
                              <button
                                type="button"
                                onClick={() => focusStudentStopOnMap(st.lat, st.lng, 16)}
                                className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 hover:border-amber-400 whitespace-nowrap cursor-pointer shrink-0"
                              >
                                {st.stopName}
                              </button>
                            </React.Fragment>
                          ))}
                        </div>
                      )}

                      {filteredPins.length > 0 && (
                        <div className="divide-y divide-slate-800/60">
                          {filteredPins.map((item) => {
                            const prox = distLookup.get(item.studentId);
                            const schoolDistM = schoolPin
                              ? haversineMeters(schoolPin.lat, schoolPin.lng, item.homeLat, item.homeLng)
                              : null;
                            return (
                              <div
                                key={item.studentId}
                                className={`py-2 flex items-center justify-between gap-2 text-xs ${
                                  item.studentId === currentStudent?.id
                                    ? "bg-emerald-950/30 px-2 rounded-lg"
                                    : ""
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-white truncate">
                                    {item.studentName}
                                    {item.className ? (
                                      <span className="text-[10px] text-slate-400 font-normal ml-1.5">
                                        ({item.className}{item.rollNo ? ` • Roll ${item.rollNo}` : ""})
                                      </span>
                                    ) : null}
                                  </p>
                                  <p className="text-[10px] text-amber-300 truncate">
                                    {item.busRoute
                                      ? `📍 Stop: ${item.busStop || "Home Stop"}`
                                      : `🏠 Home GPS${item.busStop ? ` (${item.busStop})` : ""}`}
                                    {schoolDistM !== null ? ` • 🏫 ${formatDistanceShort(schoolDistM)}` : ""}
                                    {prox ? ` • 🚌 Bus: ${formatDistanceShort(prox.distanceMeters)}` : ""}
                                  </p>
                                  {prox && (
                                    <span
                                      className={`inline-block mt-0.5 px-1.5 py-0.5 rounded border text-[10px] font-bold ${prox.status.badgeClass}`}
                                    >
                                      {prox.status.label}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => focusStudentStopOnMap(item.homeLat, item.homeLng, 16)}
                                    className="px-2 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 border border-sky-500/30 text-[10px] font-bold cursor-pointer"
                                  >
                                    📍 Map
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      safeOpenExternalUrl(
                                        `https://www.google.com/maps?q=${item.homeLat},${item.homeLng}`
                                      )
                                    }
                                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 text-[10px] font-bold cursor-pointer"
                                  >
                                    G-Maps ↗
                                  </button>
                                  {canManageFleet && (
                                    <button
                                      type="button"
                                      onClick={() => openStudentPinEditor(item)}
                                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer"
                                      title="Edit Stop GPS Pin"
                                    >
                                      Edit
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {filteredUnpinned.length > 0 && (
                        <div className="pt-1 border-t border-slate-800/60 space-y-1">
                          {filteredUnpinned.map((st) => (
                            <div
                              key={st.id}
                              className="py-1 flex items-center justify-between gap-2 text-[11px] text-amber-200/90"
                            >
                              <div className="min-w-0 truncate">
                                <span className="font-bold">{st.name}</span>
                                {st.className ? ` (${st.className})` : ""}
                                {st.busStop ? ` • Stop: ${st.busStop}` : " • Stop GPS Pending"}
                              </div>
                                  {canManageFleet && (
                                    <button
                                      type="button"
                                      onClick={() => openStudentPinEditor(st)}
                                      className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black cursor-pointer shrink-0"
                                    >
                                      + Set Stop GPS
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* All Other Students (Non-Bus / Home GPS Pending) */}
                    {(selectedRouteFilter === "ALL" || selectedRouteFilter === "__unassigned__") &&
                      (() => {
                        const q = stopDirectorySearch.trim().toLowerCase();
                        const filteredNonBusPending = unpinnedNonBusStudents.filter(
                          (st) =>
                            !q ||
                            (st.name || "").toLowerCase().includes(q) ||
                            (st.className || "").toLowerCase().includes(q) ||
                            (st.address || "").toLowerCase().includes(q)
                        );
                        if (filteredNonBusPending.length === 0) return null;
                        return (
                          <div className="rounded-xl bg-slate-900/70 border border-indigo-500/30 p-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-800/80">
                              <div>
                                <p className="text-xs font-black text-indigo-300">
                                  🏠 Sabhi Bachhon ke Ghar (Home GPS Pending)
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  Bina bus wale bachhe jinke ghar ka live GPS pin abhi add nahi hua hai
                                </p>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[10px] font-bold">
                                {filteredNonBusPending.length} Pending
                              </span>
                            </div>
                            <div className="divide-y divide-slate-800/60">
                              {filteredNonBusPending.slice(0, 60).map((st) => (
                                <div
                                  key={st.id}
                                  className="py-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-200"
                                >
                                  <div className="min-w-0 truncate">
                                    <span className="font-bold text-white">{st.name}</span>
                                    {st.className ? (
                                      <span className="text-slate-400"> ({st.className}{st.rollNo ? ` • Roll ${st.rollNo}` : ""})</span>
                                    ) : null}
                                    {st.address ? (
                                      <span className="text-slate-400"> • {st.address}</span>
                                    ) : null}
                                  </div>
                                  {canManageFleet && (
                                    <button
                                      type="button"
                                      onClick={() => openStudentPinEditor(st)}
                                      className="px-2 py-0.5 rounded bg-indigo-500 hover:bg-indigo-400 text-white text-[10px] font-black cursor-pointer shrink-0"
                                    >
                                      + Set Home GPS
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                  </div>
                )}
          </div>

          {/* Telemetry Metrics Footer (Crisp hairline-divided cells, no nested card borders) */}
          {currentSelectedBus && (
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800/70 text-center pt-3 border-t border-slate-800/70">
              <div className="p-2">
                <span className="text-[10px] text-slate-400 block font-semibold">ड्राइवर का नाम</span>
                <span className="text-xs font-bold text-white truncate block">{currentSelectedBus.driverName || "—"}</span>
              </div>
              <div className="p-2">
                <span className="text-[10px] text-slate-400 block font-semibold">करंट स्टॉप</span>
                <span className="text-xs font-bold text-indigo-400 truncate block">
                  {currentSelectedBus.currentStop || "Depot"}
                </span>
              </div>
              <div className="p-2">
                <span className="text-[10px] text-slate-400 block font-semibold">GPS अक्षांश / देशांतर</span>
                <span className="text-xs font-bold font-mono text-slate-200 block truncate">
                  {Number(currentSelectedBus.latitude || 0).toFixed(4)}, {Number(currentSelectedBus.longitude || 0).toFixed(4)}
                </span>
              </div>
              <div className="p-2">
                <span className="text-[10px] text-slate-400 block font-semibold">स्टॉप्स प्रगति</span>
                <span className="text-xs font-bold font-mono text-emerald-400 block">
                  {currentSelectedBus.completedStops?.length || 0} / {currentSelectedBus.totalStops || 0}
                </span>
              </div>
            </div>
          )}

          {canManageFleet && currentSelectedBus && (
            <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">
                Driver ke login ke liye ID Card QR ya direct link:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedDriverForIdCard({
                      busId: currentSelectedBus.busId,
                      busNumber: currentSelectedBus.busNumber,
                      route: currentSelectedBus.route,
                      driverName: currentSelectedBus.driverName || "Bus Driver",
                      driverPhone: currentSelectedBus.driverPhone || "",
                    })
                  }
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer transition shadow"
                >
                  <QrCode size={13} /> Driver ID Card
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyDriverLink(currentSelectedBus)}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Copy size={13} /> Copy Driver Link
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Quick Add Bus & Driver Modal */}
      {showAddBusModal && (
        <div className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Bus className="w-5 h-5 text-emerald-400" />
                <span>{editingBusId ? "Edit School Bus & Driver" : "Add School Bus & Driver"}</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddBusModal(false);
                  setEditingBusId(null);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddQuickBus} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-bold">Bus / Vehicle Number *</label>
                <input
                  type="text"
                  required
                  value={newBusNumber}
                  onChange={(e) => setNewBusNumber(e.target.value)}
                  placeholder="e.g. DL-1PC-4590 (Bus #1)"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">Route Name</label>
                <input
                  type="text"
                  value={newBusRoute}
                  onChange={(e) => setNewBusRoute(e.target.value)}
                  placeholder="e.g. Route 1: Nagra → Affour → Dharaka Market → School"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">Bus Stops (Comma separated)</label>
                <input
                  type="text"
                  value={newBusStops}
                  onChange={(e) => setNewBusStops(e.target.value)}
                  placeholder="e.g. Nagra Chowk, Affour Bazaar, Dharaka Market, School Gate"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1 font-bold">Driver Name</label>
                  <input
                    type="text"
                    value={newDriverName}
                    onChange={(e) => setNewDriverName(e.target.value)}
                    placeholder="e.g. Rameshwar Singh"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1 font-bold">Driver Phone</label>
                  <input
                    type="tel"
                    value={newDriverPhone}
                    onChange={(e) => setNewDriverPhone(e.target.value)}
                    placeholder="e.g. 9818023450"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">
                  Google Maps Live Share Link (Optional — 1 Time Save)
                </label>
                <input
                  type="text"
                  value={newBusLiveShareUrl}
                  onChange={(e) => setNewBusLiveShareUrl(e.target.value)}
                  placeholder="https://maps.app.goo.gl/... (Start Drive par active hoga)"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddBusModal(false);
                    setEditingBusId(null);
                    setNewBusLiveShareUrl("");
                  }}
                  className="px-4 py-2 bg-slate-800 rounded-xl text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl cursor-pointer"
                >
                  {editingBusId ? "Update Bus & Driver" : "Save Bus & Driver"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Optional School Google Maps API Key Settings Modal */}
      {showMapsApiKeyModal && (
        <div className="fixed inset-0 z-[115] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Sliders className="w-5 h-5 text-amber-400" />
                <span>Google Maps API Key (Optional)</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowMapsApiKeyModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-[11px] text-slate-300 bg-slate-950 border border-slate-800 rounded-xl p-3 leading-relaxed">
                <strong>Default Free Mode:</strong> Bina API Key ke app 100% Free OpenStreetMap + Satellite chalata hai. Agar aapko app ke andar <strong>Asli Google Maps</strong> chahiye, to apne Google Cloud Project ki restricted API Key yahan daalein (HTTP referrer restriction zaroor lagayein).
              </p>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">
                  School Google Maps JS API Key
                </label>
                <input
                  type="text"
                  value={mapsApiKeyDraft}
                  onChange={(e) => setMapsApiKeyDraft(e.target.value)}
                  placeholder="AIzaSy... (khali chhodne par Free Map chalega)"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                {schoolMapsApiKey && (
                  <button
                    type="button"
                    disabled={savingMapsApiKey}
                    onClick={async () => {
                      const sid = school?.id;
                      if (!sid) return;
                      setSavingMapsApiKey(true);
                      try {
                        setSchoolMapsApiKey("");
                        setMapsApiKeyDraft("");
                        if (!isDemoSchoolId(sid)) {
                          void sbRtdbSet(`schools/${sid}/maps_config`, {
                            googleMapsApiKey: "",
                            updatedAt: new Date().toISOString(),
                          }).catch(() => {});
                          if (rtdb) {
                            void rtdbSet(dbRef(rtdb, `schools/${sid}/maps_config`), {
                              googleMapsApiKey: "",
                              updatedAt: new Date().toISOString(),
                            }).catch(() => {});
                          }
                          await updateSchool(sid, { googleMapsApiKey: "" });
                        }
                        setShowMapsApiKeyModal(false);
                        toast.info("API Key hata di gayi — ab Free OpenStreetMap default chalega.");
                      } finally {
                        setSavingMapsApiKey(false);
                      }
                    }}
                    className="mr-auto px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 font-bold cursor-pointer"
                  >
                    Use Free Map
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowMapsApiKeyModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingMapsApiKey}
                  onClick={async () => {
                    const sid = school?.id;
                    if (!sid) return;
                    const cleanKey = mapsApiKeyDraft.trim();
                    setSavingMapsApiKey(true);
                    try {
                      setSchoolMapsApiKey(cleanKey);
                      if (!isDemoSchoolId(sid)) {
                        void sbRtdbSet(`schools/${sid}/maps_config`, {
                          googleMapsApiKey: cleanKey,
                          updatedAt: new Date().toISOString(),
                        }).catch(() => {});
                        if (rtdb) {
                          void rtdbSet(dbRef(rtdb, `schools/${sid}/maps_config`), {
                            googleMapsApiKey: cleanKey,
                            updatedAt: new Date().toISOString(),
                          }).catch(() => {});
                        }
                        await updateSchool(sid, { googleMapsApiKey: cleanKey });
                      }
                      setShowMapsApiKeyModal(false);
                      toast.success(
                        cleanKey
                          ? "Google Maps API Key save ho gayi! Admin, Driver aur Parents ke liye Google Maps active ho gaya."
                          : "Free Map mode active hai."
                      );
                    } finally {
                      setSavingMapsApiKey(false);
                    }
                  }}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black cursor-pointer"
                >
                  {savingMapsApiKey ? "Saving..." : "Save API Key"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Student Home / Stop Location Modal */}
      {showStudentPinModal && (
        <div className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <MapPin className="w-5 h-5 text-emerald-400" />
                <span>Add Student Home / Stop Location</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setGpsPermissionHint("");
                  setShowStudentPinModal(false);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-[11px] text-slate-300 bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-2.5">
                Har student ke <strong>ghar ya bus stop ki live location</strong> add karein — bus wale bachhon ka stop route par aur bina bus wale bachhon ka ghar map par dikhega.
              </p>
              {gpsPermissionHint && (
                <div className="p-2.5 rounded-xl bg-amber-950/50 border border-amber-500/50 text-amber-200 text-[11px] font-medium flex items-start gap-2">
                  <AlertCircle size={14} className="text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p>{gpsPermissionHint}</p>
                    <p className="text-amber-300 font-bold">
                      Aasan Tarika: Niche peele rang ke &ldquo;Map Par Tap Karein&rdquo; button se sidhe map par tap karke location save karein!
                    </p>
                  </div>
                </div>
              )}

              {/* Search & Select Student */}
              <div>
                <label className="block text-slate-400 mb-1 font-bold">Student Chunein</label>
                <div className="relative mb-1.5">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Naam ya Roll No se khojein..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <select
                  value={selectedPinStudentId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedPinStudentId(id);
                    const found = effectiveStudents.find((s) => s.id === id);
                    if (found) {
                      setStudentStopInput(found.busStop || "");
                      setStudentRouteInput(found.busRoute || "");
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="">-- Select Student (ya niche custom naam likhein) --</option>
                  {effectiveStudents
                    .filter((st) => {
                      const q = studentSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        (st.name || "").toLowerCase().includes(q) ||
                        (st.rollNo || "").toLowerCase().includes(q) ||
                        (st.className || "").toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 150)
                    .map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} {st.className ? `(${st.className})` : ""}{" "}
                        {st.busRoute ? `[${st.busRoute}]` : "[Home Only]"}{" "}
                        {st.busStop ? `• ${st.busStop}` : ""}
                      </option>
                    ))}
                </select>
              </div>

              {!selectedPinStudentId && (
                <div>
                  <label className="block text-slate-400 mb-1 font-bold">
                    Ya Direct Student Name Likhein
                  </label>
                  <input
                    type="text"
                    value={customPinStudentName}
                    onChange={(e) => setCustomPinStudentName(e.target.value)}
                    placeholder="e.g. Aarav Kumar (Class 4)"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-slate-400 mb-1 font-bold">
                  Bus Route (Optional — Ghar ke liye khaali chhodein)
                </label>
                <input
                  type="text"
                  value={studentRouteInput}
                  onChange={(e) => setStudentRouteInput(e.target.value)}
                  placeholder="Khaali chhodein agar bus nahi hai, ya Route 1 likhein"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setStudentRouteInput("")}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                      !studentRouteInput.trim()
                        ? "bg-indigo-600 text-white border-indigo-400"
                        : "bg-slate-800 hover:bg-slate-700 text-indigo-300 border-slate-700"
                    }`}
                  >
                    🏠 Home Only (No Bus)
                  </button>
                  {["Route 1", "Route 2", "Route 3", ...routesList.map((r) => r.routeName).filter(Boolean)]
                    .filter((v, i, a) => a.indexOf(v) === i)
                    .slice(0, 6)
                    .map((rName) => (
                      <button
                        key={rName}
                        type="button"
                        onClick={() => setStudentRouteInput(rName)}
                        className={`px-2 py-0.5 rounded text-[10px] cursor-pointer ${
                          studentRouteInput.trim() === rName
                            ? "bg-amber-500 text-slate-950 font-bold"
                            : "bg-slate-800 hover:bg-slate-700 text-amber-300"
                        }`}
                      >
                        {rName}
                      </button>
                    ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">
                  {studentRouteInput.trim()
                    ? "Stop / Chauk ka Naam (Auto-Checkpoint Name)"
                    : "Ghar ka Landmark / Mohalla (Optional)"}
                </label>
                <input
                  type="text"
                  value={studentStopInput}
                  onChange={(e) => setStudentStopInput(e.target.value)}
                  placeholder={
                    studentRouteInput.trim()
                      ? "e.g. Nagra Chowk / Station Road"
                      : "e.g. Shastri Nagar / Ward 4 (Optional)"
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
                {studentRouteInput.trim() && selectedBusRouteObj && selectedBusRouteObj.stops.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {selectedBusRouteObj.stops.slice(0, 6).map((sp) => (
                      <button
                        key={sp.id || sp.stopName}
                        type="button"
                        onClick={() => setStudentStopInput(sp.stopName)}
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 cursor-pointer"
                      >
                        {sp.stopName}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Location Input */}
              <div className="space-y-2 pt-1 border-t border-slate-800">
                <label className="block text-slate-300 font-bold">
                  Location Set Karein (3 Aasan Tarike):
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={studentPinLinkInput}
                    onChange={(e) => setStudentPinLinkInput(e.target.value)}
                    placeholder="Google Maps link paste karein ya lat, lng"
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                  <button
                    type="button"
                    disabled={savingStudentPin}
                    onClick={async () => {
                      const pickedStudent = effectiveStudents.find(
                        (s) => s.id === selectedPinStudentId
                      );
                      const studentName =
                        pickedStudent?.name || customPinStudentName.trim();
                      if (!studentName) {
                        toast.error("Student chunein ya naam likhein.");
                        return;
                      }
                      const parsed = await resolveGoogleMapsLocationInput(studentPinLinkInput);
                      if (!parsed) {
                        toast.error("Valid Google Maps link ya 'lat, lng' daalein.");
                        return;
                      }
                      const cleanRoute = studentRouteInput.trim();
                      const matchedBus = cleanRoute
                        ? buses.find((b) => normalizeRouteBucket(b.route).key === normalizeRouteBucket(cleanRoute).key) || currentSelectedBus
                        : null;
                      await handleSaveStudentStopLocation(
                        {
                          studentId:
                            pickedStudent?.id || `custom_stop_${Date.now()}`,
                          studentName,
                          rollNo: pickedStudent?.rollNo,
                          className: pickedStudent?.className,
                          busStop:
                            studentStopInput.trim() ||
                            (cleanRoute ? (pickedStudent?.busStop || `${studentName.split(" ")[0]} Stop`) : ""),
                          busRoute: cleanRoute,
                          busNumber: cleanRoute ? (matchedBus?.busNumber || pickedStudent?.busNumber || "") : "",
                          busId: cleanRoute ? (matchedBus?.busId || "") : "",
                        },
                        parsed.lat,
                        parsed.lng
                      );
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shrink-0"
                  >
                    Save
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={savingStudentPin || capturingStudentGps}
                    onClick={async () => {
                      const pickedStudent = effectiveStudents.find(
                        (s) => s.id === selectedPinStudentId
                      );
                      const studentName =
                        pickedStudent?.name || customPinStudentName.trim();
                      if (!studentName) {
                        toast.error("Pehle Student chunein ya naam likhein.");
                        return;
                      }
                      setGpsPermissionHint("");
                      setCapturingStudentGps(true);
                      try {
                        const res = await captureLiveGpsSmart();
                        if (!res.ok) {
                          setGpsPermissionHint(res.message);
                          toast.error(res.message);
                          return;
                        }
                        const lat = Number(res.coords.latitude.toFixed(6));
                        const lng = Number(res.coords.longitude.toFixed(6));
                        setStudentPinLinkInput(`${lat}, ${lng}`);
                        const cleanRoute = studentRouteInput.trim();
                        const matchedBus = cleanRoute
                          ? buses.find((b) => normalizeRouteBucket(b.route).key === normalizeRouteBucket(cleanRoute).key) || currentSelectedBus
                          : null;
                        await handleSaveStudentStopLocation(
                          {
                            studentId:
                              pickedStudent?.id || `custom_stop_${Date.now()}`,
                            studentName,
                            rollNo: pickedStudent?.rollNo,
                            className: pickedStudent?.className,
                            busStop:
                              studentStopInput.trim() ||
                              (cleanRoute ? (pickedStudent?.busStop || `${studentName.split(" ")[0]} Stop`) : ""),
                            busRoute: cleanRoute,
                            busNumber: cleanRoute ? (matchedBus?.busNumber || pickedStudent?.busNumber || "") : "",
                            busId: cleanRoute ? (matchedBus?.busId || "") : "",
                          },
                          lat,
                          lng
                        );
                      } finally {
                        setCapturingStudentGps(false);
                      }
                    }}
                    className="py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Crosshair size={13} className={capturingStudentGps ? "animate-spin" : ""} />
                    <span>{capturingStudentGps ? "Capturing..." : "My Current GPS"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const pickedStudent = effectiveStudents.find(
                        (s) => s.id === selectedPinStudentId
                      );
                      const studentName =
                        pickedStudent?.name || customPinStudentName.trim();
                      if (!studentName) {
                        toast.error("Pehle Student chunein ya naam likhein.");
                        return;
                      }
                      const cleanRoute = studentRouteInput.trim();
                      const matchedBus = cleanRoute
                        ? buses.find((b) => normalizeRouteBucket(b.route).key === normalizeRouteBucket(cleanRoute).key) || currentSelectedBus
                        : null;
                      setGpsPermissionHint("");
                      setPinningStudentTarget({
                        studentId:
                          pickedStudent?.id || `custom_stop_${Date.now()}`,
                        studentName,
                        rollNo: pickedStudent?.rollNo,
                        className: pickedStudent?.className,
                        busStop:
                          studentStopInput.trim() ||
                          (cleanRoute ? (pickedStudent?.busStop || `${studentName.split(" ")[0]} Stop`) : ""),
                        busRoute: cleanRoute,
                        busNumber: cleanRoute ? (matchedBus?.busNumber || pickedStudent?.busNumber || "") : "",
                        busId: cleanRoute ? (matchedBus?.busId || "") : "",
                      });
                      setShowStudentPinModal(false);
                      setShowStopsDrawerInFullscreen(false);
                      setVisualizerMode("map");
                      setIsFullscreenMap(true);
                      if (!schoolPin && visibleBuses.length === 0) {
                        void fetchApproxIpLocation().then((loc) => {
                          if (loc) {
                            setMapFocusPoint({
                              lat: loc.latitude,
                              lng: loc.longitude,
                              zoom: 13,
                              seq: Date.now(),
                            });
                          }
                        });
                      }
                      toast.info("Ab Live Map par us jagah tap karein jahan student ka ghar ya stop hai!");
                    }}
                    className="py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LocateFixed size={13} /> Map Par Tap Karein
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tap-Anywhere on Map -> Add Route / Stop Modal */}
      {tappedMapCoord && (
        <div className="fixed inset-0 z-[125] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-amber-400/50 shadow-2xl p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="min-w-0">
                <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                  <MapPin size={15} className="text-amber-400 shrink-0" />
                  <span>Map Point Selected</span>
                </h3>
                <p className="text-[11px] font-mono text-emerald-300">
                  📍 {tappedMapCoord.lat}, {tappedMapCoord.lng}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTappedMapCoord(null)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 font-bold">
              <button
                type="button"
                onClick={() => setTapActionTab("builder_stop")}
                className={`py-1.5 px-2 rounded-lg text-[11px] cursor-pointer transition ${
                  tapActionTab === "builder_stop"
                    ? "bg-amber-500 text-slate-950 font-black"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                🛣️ {mapRouteBuilderActive ? `Stop #${builderStops.length + 1}` : "Naya Route"}
              </button>
              <button
                type="button"
                onClick={() => setTapActionTab("existing_stop")}
                className={`py-1.5 px-2 rounded-lg text-[11px] cursor-pointer transition ${
                  tapActionTab === "existing_stop"
                    ? "bg-indigo-600 text-white font-black"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                📍 Route me Stop
              </button>
              <button
                type="button"
                onClick={() => setTapActionTab("student_pin")}
                className={`py-1.5 px-2 rounded-lg text-[11px] cursor-pointer transition ${
                  tapActionTab === "student_pin"
                    ? "bg-emerald-600 text-white font-black"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                🏠 Student Pin
              </button>
            </div>

            {tapActionTab === "builder_stop" && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-300">
                  {mapRouteBuilderActive
                    ? `Is point ko apne naye route ke Stop #${builderStops.length + 1} ke roop me add karein:`
                    : "Yahan se Naya Bus Route shuru karein (phir aage map par click karke aur stops jodte jayein):"}
                </p>
                {!mapRouteBuilderActive && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={builderRouteName}
                      onChange={(e) => setBuilderRouteName(e.target.value)}
                      placeholder={`Route Name (e.g. Route ${routesList.length + 1})`}
                      className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold"
                    />
                    <input
                      type="text"
                      value={builderBusNumber}
                      onChange={(e) => setBuilderBusNumber(e.target.value)}
                      placeholder={`Bus No (e.g. Bus #0${routesList.length + 1})`}
                      className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={tapStopName}
                    onChange={(e) => setTapStopName(e.target.value)}
                    placeholder="Village / Stop Name (e.g. Affour)"
                    className="col-span-2 px-3 py-2 rounded-xl bg-slate-950 border border-amber-400/50 text-white font-bold"
                  />
                  <input
                    type="number"
                    min={0}
                    value={tapStopFee}
                    onChange={(e) => setTapStopFee(e.target.value)}
                    placeholder="₹/mo Rate"
                    className="px-2.5 py-2 rounded-xl bg-slate-950 border border-emerald-500/40 text-emerald-300 font-bold tabular-nums"
                  />
                </div>
              </div>
            )}

            {tapActionTab === "existing_stop" && (
              <div className="space-y-2.5">
                {routesList.length === 0 ? (
                  <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5">
                    Abhi koi saved route nahi hai — upar <strong>🛣️ Naya Route</strong> tab chunein aur yahin se pehla route banayein!
                  </p>
                ) : (
                  <>
                    <div>
                      <label className="block text-slate-300 font-bold mb-1">Route Chunein</label>
                      <select
                        value={tapTargetRouteId}
                        onChange={(e) => setTapTargetRouteId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold"
                      >
                        {routesList.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.routeName} ({r.busNumber})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={tapStopName}
                        onChange={(e) => setTapStopName(e.target.value)}
                        placeholder="Village / Stop Name *"
                        className="col-span-2 px-3 py-2 rounded-xl bg-slate-950 border border-indigo-400/50 text-white font-bold"
                      />
                      <input
                        type="number"
                        min={0}
                        value={tapStopFee}
                        onChange={(e) => setTapStopFee(e.target.value)}
                        placeholder="₹/mo Rate"
                        className="px-2.5 py-2 rounded-xl bg-slate-950 border border-emerald-500/40 text-emerald-300 font-bold tabular-nums"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            {tapActionTab === "student_pin" && (
              <p className="text-[11px] text-slate-300 bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                Student selector khulega jisme ye GPS location ({tappedMapCoord.lat}, {tappedMapCoord.lng}) pehle se bhari hogi.
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setTappedMapCoord(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingTapAction || (tapActionTab === "existing_stop" && routesList.length === 0)}
                onClick={handleConfirmTapAction}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 size={14} />
                <span>
                  {savingTapAction
                    ? "Saving..."
                    : tapActionTab === "builder_stop"
                      ? `+ Add Stop #${builderStops.length + 1}`
                      : tapActionTab === "existing_stop"
                        ? "Stop Route Me Save Karein"
                        : "Select Student"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Driver Official ID Card & QR Generator Modal */}
      <DriverIdCardModal
        isOpen={Boolean(selectedDriverForIdCard)}
        onClose={() => setSelectedDriverForIdCard(null)}
        driver={selectedDriverForIdCard}
        school={school}
      />
    </div>
  );
};
