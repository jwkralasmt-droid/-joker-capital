import { useState, type MouseEvent } from 'react';
import { Crosshair, MapPin, Navigation, X } from 'lucide-react';
import { ADEN_ZONES } from '../data/menuData';

export interface GeoCoords {
  lat: number;
  lng: number;
}

interface MapPickerModalProps {
  initialCoords: GeoCoords | null;
  selectedAreaIndex: number | null;
  onConfirm: (coords: GeoCoords) => void;
  onClose: () => void;
}

// Aden bounding box covering Buraika (west) to Al-Arish (east), Tawahi/Crater (south) to Dar Saad/Al-Rabat (north)
const BOUNDS = {
  minLat: 12.742,
  maxLat: 12.922,
  minLng: 44.865,
  maxLng: 45.075,
};

const RESTAURANT_COORDS: GeoCoords = { lat: 12.8468, lng: 45.0021 };

function coordsToPercent(lat: number, lng: number) {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * 100;
  const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * 100;
  return {
    x: Math.max(4, Math.min(96, x)),
    y: Math.max(6, Math.min(94, y)),
  };
}

function percentToCoords(xPct: number, yPct: number): GeoCoords {
  const lng = BOUNDS.minLng + (xPct / 100) * (BOUNDS.maxLng - BOUNDS.minLng);
  const lat = BOUNDS.maxLat - (yPct / 100) * (BOUNDS.maxLat - BOUNDS.minLat);
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

const KEY_DISTRICTS = [
  'مربع المنصورة',
  'الشيخ عثمان',
  'إنماء',
  'دار سعد',
  'كريتر',
  'المعلا',
  'التواهي',
  'العريش',
  'البريقة',
];

export function MapPickerModal({
  initialCoords,
  selectedAreaIndex,
  onConfirm,
  onClose,
}: MapPickerModalProps) {
  const defaultCenter =
    initialCoords ??
    (selectedAreaIndex !== null && ADEN_ZONES[selectedAreaIndex]
      ? {
          lat: ADEN_ZONES[selectedAreaIndex].lat,
          lng: ADEN_ZONES[selectedAreaIndex].lng,
        }
      : RESTAURANT_COORDS);

  const [pin, setPin] = useState<GeoCoords>(defaultCenter);
  const [pasteInput, setPasteInput] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleCanvasClick = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    setPin(percentToCoords(xPct, yPct));
    setStatusMsg('تم تحديد الموقع على خريطة عدن');
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setStatusMsg('المتصفح لا يدعم تحديد الموقع التلقائي');
      return;
    }
    setGpsLoading(true);
    setStatusMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        setPin({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setStatusMsg('تم التقاط موقعك الحالي بنجاح');
      },
      () => {
        setGpsLoading(false);
        setStatusMsg('تعذّر الوصول لموقعك. فعّل إذن الموقع أو حدد نقطتك على الخريطة');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleParseLink = (val: string) => {
    setPasteInput(val);
    const match = val.match(/(-?\d{1,2}\.\d{3,})\s*[,،\s]\s*(-?\d{1,3}\.\d{3,})/);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        setPin({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
        setStatusMsg('تم استخراج الإحداثيات من الرابط');
      }
    }
  };

  const pinPos = coordsToPercent(pin.lat, pin.lng);
  const restPos = coordsToPercent(RESTAURANT_COORDS.lat, RESTAURANT_COORDS.lng);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-t-3xl sm:rounded-3xl p-5 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-lg font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              تحديد موقع التوصيل في عدن
            </h3>
            <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
              اضغط على الخريطة أو استخدم GPS لوضع دبوس التوصيل
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-full bg-[#F3F1EC] dark:bg-[#27272B] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick GPS & District Chips */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <button
            type="button"
            onClick={handleUseGps}
            disabled={gpsLoading}
            className="px-3.5 py-2 rounded-xl bg-[#E31E24] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>{gpsLoading ? 'جاري التحديد...' : 'موقعي الحالي (GPS)'}</span>
          </button>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {KEY_DISTRICTS.map((dName) => {
              const zone = ADEN_ZONES.find((z) => z.name === dName);
              if (!zone) return null;
              return (
                <button
                  key={dName}
                  type="button"
                  onClick={() => {
                    setPin({ lat: zone.lat, lng: zone.lng });
                    setStatusMsg(`تم توجيه الدبوس إلى ${zone.name}`);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E8E5DF] dark:border-[#2E2E34] text-[11px] font-bold whitespace-nowrap hover:border-[#E31E24] cursor-pointer"
                >
                  {dName}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Aden Coordinate Map Surface */}
        <div
          onClick={handleCanvasClick}
          role="application"
          aria-label="خريطة عدن التفاعلية لاختيار الموقع"
          className="relative w-full h-64 sm:h-72 rounded-2xl overflow-hidden border border-[#E8E5DF] dark:border-[#2E2E34] bg-[#ECE8DF] dark:bg-[#232429] cursor-crosshair select-none"
        >
          {/* Subtle grid & coastline stylization of Aden */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {/* Sea along southern coast */}
            <path
              d="M 0 74 Q 25 68 42 78 Q 58 88 76 80 Q 90 74 100 72 L 100 100 L 0 100 Z"
              className="fill-[#CFE4F2] dark:fill-[#1B2B38]"
            />
            {/* Coordinate Grid Lines */}
            {[20, 40, 60, 80].map((v) => (
              <g key={v}>
                <line
                  x1={v}
                  y1="0"
                  x2={v}
                  y2="100"
                  className="stroke-black/5 dark:stroke-white/5"
                  strokeWidth="0.4"
                />
                <line
                  x1="0"
                  y1={v}
                  x2="100"
                  y2={v}
                  className="stroke-black/5 dark:stroke-white/5"
                  strokeWidth="0.4"
                />
              </g>
            ))}
            {/* Major Aden arterial roads */}
            <path
              d="M 15 88 Q 35 60 65 42 L 85 20"
              fill="none"
              className="stroke-white/70 dark:stroke-white/15"
              strokeWidth="1.2"
            />
            <path
              d="M 50 10 L 65 42 L 82 78"
              fill="none"
              className="stroke-white/70 dark:stroke-white/15"
              strokeWidth="1.2"
            />
          </svg>

          {/* District reference labels */}
          {KEY_DISTRICTS.map((dName) => {
            const zone = ADEN_ZONES.find((z) => z.name === dName);
            if (!zone) return null;
            const pos = coordsToPercent(zone.lat, zone.lng);
            return (
              <div
                key={dName}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none text-[10px] font-bold text-[#4A4945] dark:text-[#A1A1AA] bg-white/75 dark:bg-black/45 px-1.5 py-0.5 rounded"
              >
                {dName}
              </div>
            );
          })}

          {/* Restaurant Pin */}
          <div
            style={{ left: `${restPos.x}%`, top: `${restPos.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
          >
            <span className="px-1.5 py-0.5 rounded bg-[#1C1C1E] text-white text-[9px] font-bold whitespace-nowrap mb-0.5">
              مطعم جوكر العاصمة
            </span>
            <span className="w-3 h-3 rounded-full bg-[#F39200] border-2 border-white shadow" />
          </div>

          {/* Selected Customer Pin */}
          <div
            style={{ left: `${pinPos.x}%`, top: `${pinPos.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-full pointer-events-none transition-all duration-150 flex flex-col items-center"
          >
            <MapPin className="w-8 h-8 text-[#E31E24] fill-[#E31E24] drop-shadow-md" />
          </div>
        </div>

        {/* Paste Google Maps link helper */}
        <div className="mt-3">
          <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
            أو الصق رابط/إحداثيات من خرائط جوجل (اختياري)
          </label>
          <input
            type="text"
            dir="ltr"
            value={pasteInput}
            onChange={(e) => handleParseLink(e.target.value)}
            placeholder="https://maps.google.com/?q=12.8468,45.0021"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs font-mono-num text-[#1C1C1E] dark:text-[#F5F3EF] border border-transparent focus:outline-none focus:border-[#F39200]"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-mono-num text-[#6E6D68] dark:text-[#A1A1AA]">
            الإحداثيات: {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
          </div>
          {statusMsg && (
            <span className="text-[#6F9610] dark:text-[#95C11F] font-bold">
              {statusMsg}
            </span>
          )}
        </div>

        <div className="mt-4 flex gap-2.5">
          <button
            type="button"
            onClick={() => onConfirm(pin)}
            className="flex-1 py-3 px-4 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] text-[#1C1C1E] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Navigation className="w-4 h-4" />
            <span>اعتماد هذا الموقع</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-3 rounded-xl bg-[#F3F1EC] dark:bg-[#27272B] text-sm font-bold cursor-pointer"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
}
