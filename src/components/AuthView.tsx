import { isNativeApp } from '../utils/native';
import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, Phone, User as UserIcon, MessageCircle, X } from 'lucide-react';
import { JokerAvatar, type JokerMood } from './JokerAvatar';
import {
  isValidYemeniMobile,
  normalizePhone,
  signInWithGoogle,
  signInWithPhone,
  signUpWithPhone,
  toLatinDigits,
} from '../services/authService';
import { RESTAURANT_NAME, RESTAURANT_SUBTITLE, WHATSAPP_INTL } from '../data/menuData';

interface AuthViewProps {
  onSuccess: () => void;
  onContinueAsGuest: () => void;
}

export function AuthView({ onSuccess, onContinueAsGuest }: AuthViewProps) {
  const [isSignup, setIsSignup] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [obscure, setObscure] = useState(true);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [forgotOpen, setForgotOpen] = useState(false);

  // Joker animation state
  const [focusedField, setFocusedField] = useState<'none' | 'name' | 'phone' | 'pass'>('none');
  const [mood, setMood] = useState<JokerMood>('neutral');
  const [fxKey, setFxKey] = useState(0);

  const lookX = (() => {
    if (focusedField === 'phone') {
      const p = Math.min(1, Math.max(0, phone.length / 9));
      return -1 + 2 * p;
    }
    if (focusedField === 'name') {
      const p = Math.min(1, Math.max(0, name.length / 18));
      return 1 - 2 * p;
    }
    return 0;
  })();

  const handsUp = focusedField === 'pass' && obscure;

  const triggerReaction = (nextMood: JokerMood) => {
    setMood(nextMood);
    setFxKey((k) => k + 1);
    window.setTimeout(() => setMood('neutral'), 1700);
  };

  const switchMode = (signup: boolean) => {
    if (isSignup === signup) return;
    setIsSignup(signup);
    setError(null);
    setFieldErrors({});
    setFocusedField('none');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const nextErrors: Record<string, string> = {};

    const cleanName = name.trim();
    const local = normalizePhone(phone);

    if (isSignup && cleanName.length < 3) {
      nextErrors.name = 'أدخل اسمك الكامل (3 أحرف على الأقل)';
    }
    if (!local) {
      nextErrors.phone = 'أدخل رقم هاتفك';
    } else if (!isValidYemeniMobile(local)) {
      nextErrors.phone = 'رقم غير صحيح: 9 أرقام تبدأ بـ 77 أو 78 أو 73 أو 71 أو 70';
    }
    if (!password) {
      nextErrors.password = 'أدخل كلمة المرور';
    } else if (isSignup && password.length < 6) {
      nextErrors.password = 'كلمة المرور 6 أحرف أو أرقام على الأقل';
    }
    if (isSignup && confirmPassword !== password) {
      nextErrors.confirm = 'كلمتا المرور غير متطابقتين';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      triggerReaction('sad');
      return;
    }

    setFieldErrors({});
    setFocusedField('none');
    setBusy(true);

    const err = isSignup
      ? await signUpWithPhone({ name: cleanName, localPhone: local, password })
      : await signInWithPhone({ localPhone: local, password });

    setBusy(false);

    if (err) {
      setError(err);
      triggerReaction('sad');
    } else {
      triggerReaction('happy');
      window.setTimeout(() => onSuccess(), 380);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setGoogleBusy(true);
    const err = await signInWithGoogle();
    setGoogleBusy(false);
    if (err) {
      setError(err);
      triggerReaction('sad');
    } else {
      triggerReaction('happy');
      window.setTimeout(() => onSuccess(), 380);
    }
  };

  const localPhoneForForgot = normalizePhone(phone);
  const forgotWhatsappText = encodeURIComponent(
    `السلام عليكم، نسيت كلمة مرور حسابي في تطبيق جوكر العاصمة.${
      localPhoneForForgot ? `\nرقم هاتفي: +967${localPhoneForForgot}` : ''
    }`
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] dark:bg-[#141416] px-4 py-8">
      <div className="w-full max-w-[440px] bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-6 sm:p-8 shadow-sm">
        {/* Interactive Joker Character */}
        <JokerAvatar
          lookX={lookX}
          handsUp={handsUp}
          mood={mood}
          fxKey={fxKey}
          height={160}
        />

        <div className="text-center mt-1 mb-5">
          <h1 className="text-2xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
            {RESTAURANT_NAME}
          </h1>
          <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] mt-1">
            {isSignup ? 'أنشئ حسابك واحفظ عنوانك وطلباتك' : 'سجّل دخولك لتطلب وجبتك بسرعة'}
          </p>
          <p className="text-xs text-[#8E8C86] dark:text-[#71717A] mt-0.5">
            {RESTAURANT_SUBTITLE}
          </p>
        </div>

        {/* Mode Segmented Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3F1EC] dark:bg-[#27272B] rounded-2xl mb-5">
          <button
            type="button"
            onClick={() => switchMode(false)}
            className={`py-2.5 rounded-xl text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              !isSignup
                ? 'bg-[#E31E24] text-white shadow-xs'
                : 'text-[#1C1C1E] dark:text-[#E4E4E7] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => switchMode(true)}
            className={`py-2.5 rounded-xl text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              isSignup
                ? 'bg-[#E31E24] text-white shadow-xs'
                : 'text-[#1C1C1E] dark:text-[#E4E4E7] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            حساب جديد
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          {isSignup && (
            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                الاسم الكامل
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={name}
                  onFocus={() => setFocusedField('name')}
                  onBlur={() => setFocusedField('none')}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="الاسم الثلاثي"
                  autoComplete="name"
                  className={`w-full pr-10 pl-3.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm text-[#1C1C1E] dark:text-[#F5F3EF] border transition-colors focus:outline-none focus:border-[#F39200] ${
                    fieldErrors.name
                      ? 'border-[#E31E24]'
                      : 'border-transparent'
                  }`}
                />
              </div>
              {fieldErrors.name && (
                <p className="text-xs text-[#E31E24] font-semibold mt-1">{fieldErrors.name}</p>
              )}
            </div>
          )}

          {/* Yemeni Phone Input (LTR) */}
          <div>
            <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
              رقم الهاتف اليمني
            </label>
            <div dir="ltr" className="relative flex items-center">
              <Phone className="w-4 h-4 text-[#8E8C86] absolute left-3.5 pointer-events-none" />
              <span className="absolute left-9 text-sm font-bold text-[#6E6D68] dark:text-[#A1A1AA] select-none">
                +967
              </span>
              <input
                type="tel"
                inputMode="numeric"
                value={phone}
                onFocus={() => setFocusedField('phone')}
                onBlur={() => setFocusedField('none')}
                onChange={(e) => {
                  const cleaned = toLatinDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 14);
                  setPhone(cleaned);
                }}
                placeholder="7X XXX XXXX"
                autoComplete="tel"
                className={`w-full pl-20 pr-3.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num text-[#1C1C1E] dark:text-[#F5F3EF] border transition-colors focus:outline-none focus:border-[#F39200] ${
                  fieldErrors.phone ? 'border-[#E31E24]' : 'border-transparent'
                }`}
              />
            </div>
            {fieldErrors.phone && (
              <p className="text-xs text-[#E31E24] font-semibold mt-1">{fieldErrors.phone}</p>
            )}
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
              كلمة المرور
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={obscure ? 'password' : 'text'}
                value={password}
                onFocus={() => setFocusedField('pass')}
                onBlur={() => setFocusedField('none')}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                className={`w-full pr-10 pl-11 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm text-[#1C1C1E] dark:text-[#F5F3EF] border transition-colors focus:outline-none focus:border-[#F39200] ${
                  fieldErrors.password ? 'border-[#E31E24]' : 'border-transparent'
                }`}
              />
              <button
                type="button"
                onClick={() => setObscure((v) => !v)}
                aria-label={obscure ? 'إظهار كلمة المرور' : 'إخفاء كلمة المرور'}
                className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-[#6E6D68] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                {obscure ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="text-xs text-[#E31E24] font-semibold mt-1">{fieldErrors.password}</p>
            )}
          </div>

          {isSignup && (
            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                تأكيد كلمة المرور
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={obscure ? 'password' : 'text'}
                  value={confirmPassword}
                  onFocus={() => setFocusedField('pass')}
                  onBlur={() => setFocusedField('none')}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  className={`w-full pr-10 pl-3.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm text-[#1C1C1E] dark:text-[#F5F3EF] border transition-colors focus:outline-none focus:border-[#F39200] ${
                    fieldErrors.confirm ? 'border-[#E31E24]' : 'border-transparent'
                  }`}
                />
              </div>
              {fieldErrors.confirm && (
                <p className="text-xs text-[#E31E24] font-semibold mt-1">{fieldErrors.confirm}</p>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#E31E24]/10 border border-[#E31E24]/30 text-xs font-bold text-[#E31E24] leading-relaxed"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || googleBusy}
            className="w-full py-3.5 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] disabled:opacity-60 text-white font-extrabold text-sm transition-colors cursor-pointer"
          >
            {busy ? 'جاري التحقق...' : isSignup ? 'إنشاء الحساب' : 'تسجيل الدخول'}
          </button>
        </form>

        {!isSignup && (
          <div className="text-center mt-2.5">
            <button
              type="button"
              onClick={() => setForgotOpen(true)}
              className="text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] hover:text-[#E31E24] py-1.5 px-3 cursor-pointer"
            >
              نسيت كلمة المرور؟
            </button>
          </div>
        )}

        <div className="relative my-4 flex items-center justify-center">
          <div className="border-t border-[#E8E5DF] dark:border-[#2E2E34] w-full" />
          <span className="bg-white dark:bg-[#1D1D20] px-3 text-xs text-[#8E8C86] shrink-0">
            أو المتابعة عبر
          </span>
          <div className="border-t border-[#E8E5DF] dark:border-[#2E2E34] w-full" />
        </div>

        <div className="space-y-2.5">
          {!isNativeApp() && (
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={busy || googleBusy}
            className="w-full py-3 px-4 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-[#FAF9F6] dark:bg-[#27272B] hover:bg-[#F1EFEA] dark:hover:bg-[#313137] text-sm font-bold text-[#1C1C1E] dark:text-[#F5F3EF] flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
              />
              <path
                fill="#4285F4"
                d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
              />
              <path
                fill="#FBBC05"
                d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.1-1.7.4-2.5L1.6 7C.6 9 0 10.6 0 12.3s.6 3.4 1.6 5.3l3.7-2.8z"
              />
              <path
                fill="#34A853"
                d="M12 23.6c3.2 0 6-1.1 8-2.9l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.9 7.4 23.6 12 23.6z"
              />
            </svg>
            <span>{googleBusy ? 'جاري الاتصال بـ Google...' : 'المتابعة بحساب Google'}</span>
          </button>
          )}

          <button
            type="button"
            onClick={onContinueAsGuest}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] hover:text-[#1C1C1E] dark:hover:text-white hover:bg-[#F3F1EC] dark:hover:bg-[#27272B] transition-colors cursor-pointer"
          >
            تصفح القائمة والطلب مباشرة كضيف
          </button>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setForgotOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white dark:bg-[#1D1D20] rounded-t-3xl sm:rounded-3xl p-6 border border-[#E8E5DF] dark:border-[#2E2E34]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
                استعادة كلمة المرور
              </h3>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                aria-label="إغلاق"
                className="w-9 h-9 rounded-full bg-[#F3F1EC] dark:bg-[#27272B] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] leading-relaxed mb-5">
              لحماية حسابك، يتحقق المطعم من هويتك أولاً ثم يعيّن لك كلمة مرور جديدة. اضغط الزر أدناه
              لإرسال طلبك مباشرة على واتساب المطعم.
            </p>
            <a
              href={`https://wa.me/${WHATSAPP_INTL}?text=${forgotWhatsappText}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setForgotOpen(false)}
              className="w-full py-3.5 px-4 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] text-[#1C1C1E] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>إرسال الطلب عبر واتساب</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
