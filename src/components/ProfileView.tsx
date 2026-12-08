import { useState, type FormEvent } from 'react';
import { Check, LogOut, Moon, Phone, Sun, User as UserIcon } from 'lucide-react';
import {
  ADEN_ZONES,
  RESTAURANT_NAME,
  RESTAURANT_SUBTITLE,
  WHATSAPP_LOCAL,
  formatYER,
} from '../data/menuData';
import {
  isValidYemeniMobile,
  logout,
  normalizePhone,
  saveUserProfile,
  toLatinDigits,
  type UserProfile,
} from '../services/authService';

interface ProfileViewProps {
  userId: string;
  userProfile: UserProfile | null;
  fallbackName: string;
  fallbackPhone: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onProfileSaved: (profile: UserProfile) => void;
  onSignedOut: () => void;
}

export function ProfileView({
  userId,
  userProfile,
  fallbackName,
  fallbackPhone,
  theme,
  onToggleTheme,
  onProfileSaved,
  onSignedOut,
}: ProfileViewProps) {
  const [name, setName] = useState(userProfile?.name || fallbackName || '');
  const [phone, setPhone] = useState(
    normalizePhone(userProfile?.phone || fallbackPhone || '')
  );
  const [areaIndex, setAreaIndex] = useState<number>(
    typeof userProfile?.defaultAreaIndex === 'number'
      ? userProfile.defaultAreaIndex
      : 45
  );
  const [street, setStreet] = useState(userProfile?.defaultStreet || '');
  const [neighborhood, setNeighborhood] = useState(
    userProfile?.defaultNeighborhood || ''
  );
  const [landmark, setLandmark] = useState(userProfile?.defaultLandmark || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    const cleanName = name.trim();
    const localPhone = normalizePhone(phone);

    if (cleanName.length < 2) {
      setError('أدخل اسمك الكامل (حرفين على الأقل)');
      return;
    }
    if (localPhone && !isValidYemeniMobile(localPhone)) {
      setError('رقم الهاتف اليمني يجب أن يكون 9 أرقام تبدأ بـ 70 أو 71 أو 73 أو 77 أو 78');
      return;
    }

    setSaving(true);
    try {
      await saveUserProfile(userId, {
        name: cleanName,
        localPhone,
        defaultAreaIndex: areaIndex,
        defaultStreet: street.trim(),
        defaultNeighborhood: neighborhood.trim(),
        defaultLandmark: landmark.trim(),
      });
      onProfileSaved({
        uid: userId,
        name: cleanName,
        phone: localPhone ? `+967${localPhone}` : '',
        defaultAreaIndex: areaIndex,
        defaultStreet: street.trim(),
        defaultNeighborhood: neighborhood.trim(),
        defaultLandmark: landmark.trim(),
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } catch {
      setError('تعذّر حفظ البيانات، تحقق من الاتصال وحاول مرة أخرى');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    onSignedOut();
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
            حسابي وعنواني
          </h1>
          <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
            تُعبّأ هذه البيانات تلقائياً عند إتمام أي طلب
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="px-3.5 py-2 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] text-xs font-bold flex items-center gap-2 cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4 text-[#F39200]" />
              <span>الوضع النهاري</span>
            </>
          ) : (
            <>
              <Moon className="w-4 h-4" />
              <span>الوضع الليلي</span>
            </>
          )}
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
              الاسم الكامل
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full pr-10 pl-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
              رقم الهاتف اليمني
            </label>
            <div dir="ltr" className="relative flex items-center">
              <Phone className="w-4 h-4 text-[#8E8C86] absolute left-3 pointer-events-none" />
              <span className="absolute left-8 text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA]">
                +967
              </span>
              <input
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={(e) =>
                  setPhone(
                    toLatinDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 14)
                  )
                }
                placeholder="7X XXX XXXX"
                className="w-full pl-18 pr-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num border border-transparent focus:outline-none focus:border-[#F39200]"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
            المنطقة الافتراضية للتوصيل
          </label>
          <select
            value={areaIndex}
            onChange={(e) => setAreaIndex(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
          >
            {ADEN_ZONES.map((z, idx) => (
              <option key={z.name} value={idx}>
                {z.name} {z.fee > 0 ? `(${formatYER(z.fee)})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
              الشارع
            </label>
            <input
              type="text"
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              placeholder="اسم الشارع"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
              الحارة
            </label>
            <input
              type="text"
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              placeholder="اسم الحارة"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
            أقرب معلم ووصف العنوان
          </label>
          <textarea
            rows={2}
            value={landmark}
            onChange={(e) => setLandmark(e.target.value)}
            placeholder="وصف دقيق للعنوان..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
          />
        </div>

        {error && (
          <p className="text-xs font-bold text-[#E31E24]">{error}</p>
        )}

        {savedNotice && (
          <p className="text-xs font-bold text-[#6F9610] dark:text-[#95C11F] flex items-center gap-1.5">
            <Check className="w-4 h-4" />
            <span>تم حفظ بياناتك بنجاح</span>
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="px-4 py-3 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] text-xs font-bold text-[#E31E24] flex items-center gap-1.5 hover:bg-[#E31E24]/5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </form>

      <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 text-xs text-[#6E6D68] dark:text-[#A1A1AA] flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="text-[#1C1C1E] dark:text-[#F5F3EF]">{RESTAURANT_NAME}</strong> ·{' '}
          {RESTAURANT_SUBTITLE}
        </span>
        <span className="font-mono-num">واتساب الطلبات: {WHATSAPP_LOCAL}</span>
      </div>
    </div>
  );
}
