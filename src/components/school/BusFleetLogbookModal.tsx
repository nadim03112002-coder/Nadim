// @ts-nocheck
import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Bus,
  Fuel,
  Gauge,
  Calendar,
  AlertTriangle,
  Plus,
  Clock,
  Printer,
  X,
  FileCheck,
  CheckCircle2,
  TrendingUp,
  IndianRupee,
  Phone,
  ShieldAlert,
  Share2,
  QrCode,
  Trash2,
} from "lucide-react";
import type { School, VehicleFuelLog, VehicleFitnessRecord } from "../../school-types";
import { loadSchoolSubcollection, syncSchoolSubcollection } from "../../utils/schoolCloudSync";
import { deleteVehicleRecord, saveVehicleRecord } from "../../utils/schoolTransportStore";
import { rtdb } from "../../firebase";
import { ref as dbRef, set as rtdbSet } from "firebase/database";
import { sbRtdbSet } from "../../services/supabaseDbAdapter";
import { DriverIdCardModal, type DriverIdCardData } from "./DriverIdCardModal";

interface Props {
  school: School;
  onClose?: () => void;
  asPage?: boolean;
}

const DEFAULT_FITNESS_RECORDS: VehicleFitnessRecord[] = [
  {
    id: "fit_bus1",
    schoolId: "demo_school",
    vehicleNumber: "DL 01 AB 1234 (Bus #1)",
    model: "Tata Starbus 42 Seater",
    driverName: "Sanjay Kumar",
    driverPhone: "+91 98765 33001",
    fitnessExpiryDate: "2027-04-15",
    insuranceExpiryDate: "2026-11-28", // Expiring soon in ~18 days!
    pollutionPucExpiryDate: "2026-12-10",
    roadTaxExpiryDate: "2027-03-31",
    permitExpiryDate: "2028-05-20",
  },
  {
    id: "fit_bus2",
    schoolId: "demo_school",
    vehicleNumber: "DL 01 CD 5678 (Bus #2)",
    model: "Ashok Leyland 50 Seater",
    driverName: "Rameshwar Yadav",
    driverPhone: "+91 98765 33002",
    fitnessExpiryDate: "2026-11-05", // EXPIRED 5 days ago!
    insuranceExpiryDate: "2027-02-14",
    pollutionPucExpiryDate: "2027-01-20",
    roadTaxExpiryDate: "2027-03-31",
    permitExpiryDate: "2027-09-15",
  },
  {
    id: "fit_van1",
    schoolId: "demo_school",
    vehicleNumber: "DL 02 EF 9012 (Van #1)",
    model: "Force Traveller 24 Seater",
    driverName: "Kuldeep Sharma",
    driverPhone: "+91 98765 33003",
    fitnessExpiryDate: "2027-06-30",
    insuranceExpiryDate: "2027-08-15",
    pollutionPucExpiryDate: "2026-11-20", // Expiring soon in 10 days!
    roadTaxExpiryDate: "2027-03-31",
    permitExpiryDate: "2028-11-10",
  },
];

const DEFAULT_FUEL_LOGS: VehicleFuelLog[] = [
  {
    id: "fuel_1",
    schoolId: "demo_school",
    vehicleNumber: "DL 01 AB 1234 (Bus #1)",
    date: "2026-11-10",
    fuelType: "DIESEL",
    quantityUnits: 45,
    ratePerUnit: 92.5,
    totalAmount: 4162.5,
    odometerStartKm: 42150,
    odometerEndKm: 42330,
    totalKmDriven: 180,
    mileageKmPerUnit: 4.0,
    driverName: "Sanjay Kumar",
    pumpName: "Indian Oil Petrol Pump, NH-48",
    receiptNumber: "IOC-88421",
  },
  {
    id: "fuel_2",
    schoolId: "demo_school",
    vehicleNumber: "DL 01 CD 5678 (Bus #2)",
    date: "2026-11-09",
    fuelType: "DIESEL",
    quantityUnits: 50,
    ratePerUnit: 92.5,
    totalAmount: 4625.0,
    odometerStartKm: 58200,
    odometerEndKm: 58410,
    totalKmDriven: 210,
    mileageKmPerUnit: 4.2,
    driverName: "Rameshwar Yadav",
    pumpName: "Bharat Petroleum Highway",
    receiptNumber: "BP-9014",
  },
  {
    id: "fuel_3",
    schoolId: "demo_school",
    vehicleNumber: "DL 02 EF 9012 (Van #1)",
    date: "2026-11-08",
    fuelType: "CNG",
    quantityUnits: 18,
    ratePerUnit: 78.0,
    totalAmount: 1404.0,
    odometerStartKm: 31200,
    odometerEndKm: 31340,
    totalKmDriven: 140,
    mileageKmPerUnit: 7.77,
    driverName: "Kuldeep Sharma",
    pumpName: "IGL CNG Station Sector 4",
    receiptNumber: "IGL-332",
  },
];

export const BusFleetLogbookModal: React.FC<Props> = ({ school, onClose, asPage = true }) => {
  const [activeTab, setActiveTab] = useState<"fitness" | "fuel">("fitness");
  const isDemo = Boolean(school?.id && (school.id === "demo_school" || school.id.startsWith("demo_")));

  const [fitnessRecords, setFitnessRecords] = useState<VehicleFitnessRecord[]>(() => {
    try {
      const saved = localStorage.getItem(`bus_fitness_${school?.id || "demo"}`);
      if (saved) return JSON.parse(saved);
    } catch (err) {
      console.warn("[BusFleetLogbook] Fitness parse warning:", err);
    }
    return isDemo ? DEFAULT_FITNESS_RECORDS : [];
  });

  const [fuelLogs, setFuelLogs] = useState<VehicleFuelLog[]>(() => {
    try {
      const saved = localStorage.getItem(`bus_fuel_${school?.id || "demo"}`);
      if (saved) return JSON.parse(saved);
    } catch (err) {
      console.warn("[BusFleetLogbook] Fuel logs parse warning:", err);
    }
    return isDemo ? DEFAULT_FUEL_LOGS : [];
  });

  // New Fuel Log Form
  const [showAddFuelModal, setShowAddFuelModal] = useState(false);
  const [fuelVehicle, setFuelVehicle] = useState(fitnessRecords[0]?.vehicleNumber || "");
  const [fuelDate, setFuelDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [fuelType, setFuelType] = useState<"DIESEL" | "CNG" | "PETROL">("DIESEL");
  const [fuelQuantity, setFuelQuantity] = useState(isDemo ? 40 : 0);
  const [fuelRate, setFuelRate] = useState(isDemo ? 92.5 : 0);
  const [startKm, setStartKm] = useState(0);
  const [endKm, setEndKm] = useState(0);
  const [driverName, setDriverName] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");

  const [editingBusId, setEditingBusId] = useState<string | null>(null);
  const [showAddBusModal, setShowAddBusModal] = useState<boolean>(false);
  const [newBusNumber, setNewBusNumber] = useState("");
  const [newBusModel, setNewBusModel] = useState("");
  const [newBusRoute, setNewBusRoute] = useState("");
  const [newBusStops, setNewBusStops] = useState("");
  const [newDriverName, setNewDriverName] = useState("");
  const [newDriverPhone, setNewDriverPhone] = useState("");
  const [selectedDriverForIdCard, setSelectedDriverForIdCard] = useState<DriverIdCardData | null>(null);

  useEffect(() => {
    let active = true;
    const sid = school?.id;
    if (!sid) return;
    const suffix = sid || "demo";
    loadSchoolSubcollection<VehicleFitnessRecord>(sid, "bus_fitness", `bus_fitness_${suffix}`, true).then((data) => {
      if (active && data.length > 0) {
        setFitnessRecords(data);
        syncBusFleetToRtdb(data);
      }
    });
    loadSchoolSubcollection<VehicleFuelLog>(sid, "bus_fuel", `bus_fuel_${suffix}`).then((data) => {
      if (active && data.length > 0) setFuelLogs(data);
    });
    return () => { active = false; };
  }, [school?.id]);

  const syncBusFleetToRtdb = (records: VehicleFitnessRecord[]) => {
    if (!school?.id || school.id === "demo_school" || school.id.startsWith("demo_")) return;
    try {
      const fleetObj: Record<string, any> = {};
      records.forEach((r: any) => {
        if (!r?.id) return;
        const item = {
          id: r.id,
          busId: r.id,
          busNumber: r.vehicleNumber || r.busNumber || "",
          vehicleNumber: r.vehicleNumber || r.busNumber || "",
          model: r.model || "",
          route: r.route || r.model || "School Bus Route",
          stops: Array.isArray(r.stops) ? r.stops : [],
          driverName: r.driverName || "",
          driverPhone: r.driverPhone || "",
        };
        fleetObj[r.id] = item;
        void sbRtdbSet(`schools/${school.id}/bus_fleet/${r.id}`, item).catch(() => {});
      });
      if (rtdb) {
        rtdbSet(dbRef(rtdb, `schools/${school.id}/bus_fleet`), fleetObj).catch(() => {});
      }
    } catch {}
  };

  const saveFitnessRecords = (updated: VehicleFitnessRecord[]) => {
    setFitnessRecords(updated);
    try {
      localStorage.setItem(`bus_fitness_${school?.id || "demo"}`, JSON.stringify(updated));
    } catch (err) {
      console.warn("[BusFleetLogbook] Save fitness warning:", err);
    }
    syncSchoolSubcollection(school?.id, "bus_fitness", updated);
    syncBusFleetToRtdb(updated);
    try {
      window.dispatchEvent(new CustomEvent("school-transport-updated", { detail: { schoolId: school?.id } }));
    } catch {}
  };

  const handleAddBus = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBusNumber.trim()) {
      toast.error("Kripya Bus / Vehicle Number enter karein.");
      return;
    }
    const stopsArr = newBusStops
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const created: any = {
      id: `bus_${Date.now()}`,
      schoolId: school?.id || "default",
      vehicleNumber: newBusNumber.trim(),
      model: newBusModel.trim() || "School Bus",
      route: newBusRoute.trim() || "Main School Route",
      stops: stopsArr.length > 0 ? stopsArr : ["Start Point", "Main Chowk", "School Main Gate"],
      driverName: newDriverName.trim() || "Bus Driver",
      driverPhone: newDriverPhone.trim(),
      fitnessExpiryDate: "",
      insuranceExpiryDate: "",
      pollutionPucExpiryDate: "",
      roadTaxExpiryDate: "",
      permitExpiryDate: "",
    };
    const updated = [created, ...fitnessRecords];
    saveFitnessRecords(updated);
    if (school?.id) void saveVehicleRecord(school.id, created);
    if (!fuelVehicle) setFuelVehicle(created.vehicleNumber);
    setNewBusNumber("");
    setNewBusModel("");
    setNewBusRoute("");
    setNewBusStops("");
    setNewDriverName("");
    setNewDriverPhone("");
    setShowAddBusModal(false);
    setSelectedDriverForIdCard({
      busId: created.id,
      busNumber: created.vehicleNumber,
      route: created.route,
      driverName: created.driverName,
      driverPhone: created.driverPhone,
      stops: created.stops,
    });
    toast.success(`Bus "${created.vehicleNumber}" added aur Driver ID Card (QR) ban gaya!`);
  };

  const handleUpdateExpiryField = (busId: string, field: keyof VehicleFitnessRecord, val: string) => {
    const updated = fitnessRecords.map((b) => (b.id === busId ? { ...b, [field]: val } : b));
    saveFitnessRecords(updated);
    toast.success("Renewal expiry date updated.");
  };

  const saveFuelLogs = (updated: VehicleFuelLog[]) => {
    setFuelLogs(updated);
    try {
      localStorage.setItem(`bus_fuel_${school?.id || "demo"}`, JSON.stringify(updated));
    } catch (err) {
      console.warn("[BusFleetLogbook] Save fuel warning:", err);
    }
    syncSchoolSubcollection(school?.id, "bus_fuel", updated);
  };

  const handleAddFuel = (e: React.FormEvent) => {
    e.preventDefault();
    const driven = Math.max(0, endKm - startKm);
    const calculatedMileage = fuelQuantity > 0 ? Number((driven / fuelQuantity).toFixed(2)) : 0;
    const totalCost = Number((fuelQuantity * fuelRate).toFixed(2));

    const newLog: VehicleFuelLog = {
      id: `fuel_${Date.now()}`,
      schoolId: school.id,
      vehicleNumber: fuelVehicle,
      date: fuelDate,
      fuelType,
      quantityUnits: Number(fuelQuantity),
      ratePerUnit: Number(fuelRate),
      totalAmount: totalCost,
      odometerStartKm: Number(startKm),
      odometerEndKm: Number(endKm),
      totalKmDriven: driven,
      mileageKmPerUnit: calculatedMileage,
      driverName,
      receiptNumber: receiptNumber.trim() || `RCP-${Date.now().toString().slice(-4)}`,
    };

    saveFuelLogs([newLog, ...fuelLogs]);
    setShowAddFuelModal(false);
    toast.success(`Fuel entry saved (${driven} KM, ${calculatedMileage} KM/L).`);
  };

  // Helper to compute expiry days
  const getExpiryStatus = (dateStr: string) => {
    if (!dateStr) return { days: 999, label: "Not Set", color: "text-slate-400 bg-slate-800" };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(dateStr);
    target.setHours(0, 0, 0, 0);
    const diffTime = target.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { days: diffDays, label: `🔴 EXPIRED (${Math.abs(diffDays)}d ago)`, color: "text-rose-300 bg-rose-500/20 border-rose-500/40" };
    }
    if (diffDays <= 30) {
      return { days: diffDays, label: `⚠️ ${diffDays} days left`, color: "text-amber-300 bg-amber-500/20 border-amber-500/40 animate-pulse" };
    }
    return { days: diffDays, label: `✓ Valid (${diffDays}d)`, color: "text-emerald-300 bg-emerald-500/20 border-emerald-500/40" };
  };

  const totalFuelCost = fuelLogs.reduce((sum, l) => sum + l.totalAmount, 0);
  const totalKmDriven = fuelLogs.reduce((sum, l) => sum + l.totalKmDriven, 0);
  const avgMileage = totalKmDriven > 0 && fuelLogs.reduce((sum, l) => sum + l.quantityUnits, 0) > 0
    ? (totalKmDriven / fuelLogs.reduce((sum, l) => sum + l.quantityUnits, 0)).toFixed(1)
    : "0.0";

  const handleSendRenewalAlert = async (bus: VehicleFitnessRecord, docName: string, expiryDate: string) => {
    const msg = `🚨 *URGENT TRANSPORT DOCUMENT RENEWAL ALERT*\nSchool: ${school?.name || "School"}\nVehicle: ${bus.vehicleNumber}\nDocument: ${docName}\nExpiry Date: ${expiryDate}\nPlease renew immediately with RTO / Insurance Company to prevent traffic fines or route stoppage.\n- Admin Office`;
    try {
      await navigator.clipboard?.writeText(msg);
      toast.success(`Renewal alert for ${bus.vehicleNumber} copied to clipboard!`);
    } catch {
      toast.info(`Renewal alert ready for ${bus.vehicleNumber} (${docName}).`);
    }
  };

  const innerContent = (
    <div className={asPage ? "w-full min-w-0 max-w-6xl mx-auto space-y-4 sm:space-y-5" : "w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-6 shadow-2xl text-white space-y-5 my-auto max-h-[92vh] overflow-y-auto"}>
      {/* Top Header */}
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 ${
        asPage
          ? "rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 text-white shadow-xs"
          : "pb-4 border-b border-slate-800"
      }`}>
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-amber-500/20 shrink-0">
            <Bus className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-xl font-black text-white leading-snug">
                Bus Fleet Fuel, Mileage &amp; Fitness Logbook
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30 whitespace-nowrap">
                RTO &amp; Fuel Compliance
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              RTO Fitness &amp; Insurance expiry countdown, daily diesel/CNG mileage &amp; fuel costs
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {activeTab === "fitness" && (
            <button
              type="button"
              onClick={() => setShowAddBusModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition cursor-pointer shadow active:scale-95 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.75]" />
              <span>Add Bus / Driver</span>
            </button>
          )}
          {activeTab === "fuel" && (
            <button
              type="button"
              onClick={() => setShowAddFuelModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition cursor-pointer shadow active:scale-95 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.75]" />
              <span>Log Fuel Entry</span>
            </button>
          )}

          {!asPage && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Fleet KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-center tabular-nums">
        <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 min-w-0">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Active Fleet</span>
          <span className="text-lg sm:text-xl font-black text-white mt-0.5 block truncate">{fitnessRecords.length} Buses/Vans</span>
        </div>
        <div className="p-3.5 rounded-2xl bg-emerald-950/60 border border-emerald-500/30 min-w-0">
          <span className="text-[10px] text-emerald-300 uppercase font-bold block">Total Fuel Expense</span>
          <span className="text-lg sm:text-xl font-black text-emerald-300 mt-0.5 block truncate">₹{totalFuelCost.toLocaleString("en-IN")}</span>
        </div>
        <div className="p-3.5 rounded-2xl bg-indigo-950/60 border border-indigo-500/30 min-w-0">
          <span className="text-[10px] text-indigo-300 uppercase font-bold block">Total Distance Run</span>
          <span className="text-lg sm:text-xl font-black text-indigo-300 mt-0.5 block truncate">{totalKmDriven} KM</span>
        </div>
        <div className="p-3.5 rounded-2xl bg-amber-950/60 border border-amber-500/30 min-w-0">
          <span className="text-[10px] text-amber-300 uppercase font-bold block">Average Mileage</span>
          <span className="text-lg sm:text-xl font-black text-amber-300 mt-0.5 block truncate">{avgMileage} KM / L</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-800 no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab("fitness")}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === "fitness"
              ? "bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20"
              : "bg-slate-800/80 text-slate-400 hover:text-white"
          }`}
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>RTO Fitness &amp; Expiry Alarms</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("fuel")}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === "fuel"
              ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
              : "bg-slate-800/80 text-slate-400 hover:text-white"
          }`}
        >
          <Fuel className="w-4 h-4 shrink-0" />
          <span>Daily Fuel &amp; Mileage Logbook ({fuelLogs.length})</span>
        </button>
      </div>

        {/* TAB 1: RTO FITNESS & DOCUMENT EXPIRY */}
        {activeTab === "fitness" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {fitnessRecords.map((bus) => {
                const fitStatus = getExpiryStatus(bus.fitnessExpiryDate);
                const insStatus = getExpiryStatus(bus.insuranceExpiryDate);
                const pucStatus = getExpiryStatus(bus.pollutionPucExpiryDate);
                const taxStatus = getExpiryStatus(bus.roadTaxExpiryDate);

                return (
                  <div key={bus.id} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-black text-sm text-white">{bus.vehicleNumber}</h4>
                        <p className="text-[11px] text-slate-400">{bus.model}</p>
                      </div>
                      <span className="p-2 rounded-xl bg-slate-900 text-amber-400">
                        <Bus className="w-4 h-4" />
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 font-semibold flex items-center gap-1.5 pt-1 border-t border-slate-800">
                      <Phone className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Driver: {bus.driverName} ({bus.driverPhone})</span>
                    </p>

                    <div className="space-y-2 text-xs pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">RTO Fitness:</span>
                        {editingBusId === bus.id ? (
                          <input
                            type="date"
                            value={bus.fitnessExpiryDate || ""}
                            onChange={(e) => handleUpdateExpiryField(bus.id, "fitnessExpiryDate", e.target.value)}
                            className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-white"
                          />
                        ) : (
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${fitStatus.color}`}>
                            {fitStatus.label}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Vehicle Insurance:</span>
                        {editingBusId === bus.id ? (
                          <input
                            type="date"
                            value={bus.insuranceExpiryDate || ""}
                            onChange={(e) => handleUpdateExpiryField(bus.id, "insuranceExpiryDate", e.target.value)}
                            className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-white"
                          />
                        ) : (
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${insStatus.color}`}>
                            {insStatus.label}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Pollution (PUC):</span>
                        {editingBusId === bus.id ? (
                          <input
                            type="date"
                            value={bus.pollutionPucExpiryDate || ""}
                            onChange={(e) => handleUpdateExpiryField(bus.id, "pollutionPucExpiryDate", e.target.value)}
                            className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-white"
                          />
                        ) : (
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${pucStatus.color}`}>
                            {pucStatus.label}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Road Tax Expiry:</span>
                        {editingBusId === bus.id ? (
                          <input
                            type="date"
                            value={bus.roadTaxExpiryDate || ""}
                            onChange={(e) => handleUpdateExpiryField(bus.id, "roadTaxExpiryDate", e.target.value)}
                            className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-white"
                          />
                        ) : (
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${taxStatus.color}`}>
                            {taxStatus.label}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDriverForIdCard({
                            busId: bus.id,
                            busNumber: bus.vehicleNumber,
                            route: (bus as any).route || bus.model || "School Bus Route",
                            driverName: bus.driverName || "Bus Driver",
                            driverPhone: bus.driverPhone || "",
                            stops: (bus as any).stops,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] transition cursor-pointer flex items-center gap-1 shadow"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Driver ID Card</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingBusId(editingBusId === bus.id ? null : bus.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-bold text-[11px] cursor-pointer"
                      >
                        {editingBusId === bus.id ? "Done" : "Edit Dates"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendRenewalAlert(bus, "Fitness / Insurance", bus.insuranceExpiryDate)}
                        className="flex-1 py-1.5 px-2 rounded-xl bg-slate-800 hover:bg-amber-600 text-slate-200 hover:text-slate-950 font-black text-[11px] transition cursor-pointer flex items-center justify-center gap-1 shadow"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Alert</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = fitnessRecords.filter((f) => f.id !== bus.id);
                          saveFitnessRecords(next);
                          if (school?.id) await deleteVehicleRecord(school.id, bus.id);
                          toast.success(`Vehicle "${bus.vehicleNumber}" delete ho gayi.`);
                        }}
                        className="p-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/80 border border-rose-500/30 text-rose-300 cursor-pointer"
                        title="Delete Vehicle"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: FUEL & MILEAGE LOGBOOK */}
        {activeTab === "fuel" && (
          <div className="space-y-4">
            <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-900 text-slate-400 uppercase text-[10px] font-black border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Vehicle</th>
                    <th className="py-2.5 px-3">Fuel Type</th>
                    <th className="py-2.5 px-3 text-right">Quantity</th>
                    <th className="py-2.5 px-3 text-right">Rate</th>
                    <th className="py-2.5 px-3 text-right">Total Cost</th>
                    <th className="py-2.5 px-3 text-center">KM Run</th>
                    <th className="py-2.5 px-3 text-center">Mileage</th>
                    <th className="py-2.5 px-3">Driver</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-medium">
                  {fuelLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-900/40">
                      <td className="py-3 px-3 font-mono font-bold text-slate-300">{log.date}</td>
                      <td className="py-3 px-3 font-bold text-white">{log.vehicleNumber}</td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${log.fuelType === "CNG" ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"}`}>
                          {log.fuelType}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-white">{log.quantityUnits} {log.fuelType === "CNG" ? "Kg" : "L"}</td>
                      <td className="py-3 px-3 text-right text-slate-400">₹{log.ratePerUnit}</td>
                      <td className="py-3 px-3 text-right font-black text-emerald-400">₹{log.totalAmount.toLocaleString("en-IN")}</td>
                      <td className="py-3 px-3 text-center font-bold text-indigo-300">{log.totalKmDriven} KM</td>
                      <td className="py-3 px-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-black text-[11px]">
                          {log.mileageKmPerUnit} KM/L
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-300">{log.driverName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ADD FUEL MODAL */}
        {showAddFuelModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl text-white space-y-4 my-auto max-h-[90dvh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Fuel className="w-5 h-5 text-amber-400" />
                  <span>Log Daily Fuel &amp; Mileage</span>
                </h3>
                <button onClick={() => setShowAddFuelModal(false)} className="text-slate-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddFuel} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1 font-bold">Select Vehicle</label>
                  <select
                    value={fuelVehicle}
                    onChange={(e) => setFuelVehicle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  >
                    {fitnessRecords.map((b) => (
                      <option key={b.id} value={b.vehicleNumber}>{b.vehicleNumber}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-bold">Date</label>
                    <input
                      type="date"
                      value={fuelDate}
                      onChange={(e) => setFuelDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-bold">Fuel Type</label>
                    <select
                      value={fuelType}
                      onChange={(e) => setFuelType(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    >
                      <option value="DIESEL">Diesel</option>
                      <option value="CNG">CNG</option>
                      <option value="PETROL">Petrol</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-bold">Quantity (Liters / Kg)</label>
                    <input
                      type="number"
                      value={fuelQuantity}
                      onChange={(e) => setFuelQuantity(Number(e.target.value))}
                      step={0.5}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-bold">Rate (₹ per Unit)</label>
                    <input
                      type="number"
                      value={fuelRate}
                      onChange={(e) => setFuelRate(Number(e.target.value))}
                      step={0.5}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-bold">Start Odometer KM</label>
                    <input
                      type="number"
                      value={startKm}
                      onChange={(e) => setStartKm(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-bold">End Odometer KM</label>
                    <input
                      type="number"
                      value={endKm}
                      onChange={(e) => setEndKm(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-400 mb-1 font-bold">Driver Name</label>
                    <input
                      type="text"
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-bold">Pump Slip No</label>
                    <input
                      type="text"
                      value={receiptNumber}
                      onChange={(e) => setReceiptNumber(e.target.value)}
                      placeholder="e.g. SLIP-892"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowAddFuelModal(false)} className="px-4 py-2 bg-slate-800 rounded-xl text-slate-300">
                    Cancel
                  </button>
                  <button type="submit" className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl cursor-pointer">
                    Save Fuel Entry
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ADD BUS & DRIVER MODAL */}
        {showAddBusModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl text-white space-y-4 my-auto max-h-[90dvh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Bus className="w-5 h-5 text-emerald-400" />
                  <span>Add School Bus &amp; Driver</span>
                </h3>
                <button type="button" onClick={() => setShowAddBusModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddBus} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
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
                    <label className="block text-slate-400 mb-1 font-bold">Vehicle Model / Type</label>
                    <input
                      type="text"
                      value={newBusModel}
                      onChange={(e) => setNewBusModel(e.target.value)}
                      placeholder="e.g. Tata Starbus / Van"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-bold">Bus Route Name</label>
                  <input
                    type="text"
                    value={newBusRoute}
                    onChange={(e) => setNewBusRoute(e.target.value)}
                    placeholder="e.g. Route 1: Nagra → Affour → Dharaka Market → School"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-bold">Route Stops (Comma separated)</label>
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
                    <label className="block text-slate-400 mb-1 font-bold">Driver Mobile No.</label>
                    <input
                      type="tel"
                      value={newDriverPhone}
                      onChange={(e) => setNewDriverPhone(e.target.value)}
                      placeholder="e.g. 9818023450"
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowAddBusModal(false)} className="px-4 py-2 bg-slate-800 rounded-xl text-slate-300 cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl cursor-pointer">
                    Save Bus &amp; Driver
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <DriverIdCardModal
          isOpen={Boolean(selectedDriverForIdCard)}
          onClose={() => setSelectedDriverForIdCard(null)}
          driver={selectedDriverForIdCard}
          school={school}
        />
    </div>
  );

  if (asPage) {
    return innerContent;
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      {innerContent}
    </div>
  );
};
