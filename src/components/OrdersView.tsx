import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  MessageCircle,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { WHATSAPP_INTL, formatYER } from '../data/menuData';
import {
  cancelUserOrder,
  subscribeToUserOrders,
  type OrderItemPayload,
  type OrderRecord,
} from '../services/authService';

interface OrdersViewProps {
  userId: string | null;
  onOpenAuth: () => void;
  onReorder: (items: OrderItemPayload[]) => void;
  onBrowseMenu: () => void;
}

function formatOrderDate(createdAt: unknown): string {
  const ts = createdAt as { toDate?: () => Date } | undefined;
  const date = ts?.toDate?.();
  if (!date) return 'الآن';
  return new Intl.DateTimeFormat('ar-YE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getStatusInfo(status: OrderRecord['status']) {
  switch (status) {
    case 'confirmed':
      return {
        label: 'مؤكد',
        icon: CheckCircle2,
        textClass: 'text-[#6F9610] dark:text-[#95C11F]',
      };
    case 'cancelled':
      return {
        label: 'ملغي',
        icon: XCircle,
        textClass: 'text-[#E31E24]',
      };
    default:
      return {
        label: 'مرسل عبر واتساب',
        icon: Clock,
        textClass: 'text-[#D97706] dark:text-[#F59E0B]',
      };
  }
}

export function OrdersView({
  userId,
  onOpenAuth,
  onReorder,
  onBrowseMenu,
}: OrdersViewProps) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(Boolean(userId));
  const [loadError, setLoadError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      setOrders([]);
      setLoading(false);
      setLoadError(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    const unsub = subscribeToUserOrders(
      userId,
      (data) => {
        setOrders(data);
        setLoading(false);
        setLoadError(false);
      },
      () => {
        setLoading(false);
        setLoadError(true);
      }
    );
    return () => unsub();
  }, [userId, retryTick]);

  const handleCancel = async (orderId?: string) => {
    if (!orderId) return;
    setCancellingId(orderId);
    try {
      await cancelUserOrder(orderId);
    } finally {
      setCancellingId(null);
    }
  };

  if (!userId) {
    return (
      <div className="max-w-lg mx-auto px-4 pt-10 pb-28">
        <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-8 text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#FFF6D9] dark:bg-[#2A261B] text-[#E31E24] flex items-center justify-center">
            <ClipboardList className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mb-2">
            سجل طلباتك
          </h1>
          <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] leading-relaxed mb-6">
            سجّل دخولك لحفظ طلباتك تلقائياً وإعادة طلب وجباتك المفضلة بضغطة زر.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full py-3 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] text-white font-extrabold text-sm cursor-pointer"
          >
            تسجيل الدخول أو إنشاء حساب
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12">
      <div className="mb-5">
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
          طلباتي السابقة
        </h1>
        <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] mt-0.5">
          تتبع طلباتك أو أعد طلب أي وجبة بضغطة واحدة
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-36 rounded-2xl bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] animate-pulse"
            />
          ))}
        </div>
      ) : loadError ? (
        <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-8 text-center">
          <p className="text-base font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mb-1">
            تعذّر تحميل سجل الطلبات حالياً
          </p>
          <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] mb-5">
            تحقق من اتصال الإنترنت ثم أعد المحاولة.
          </p>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="px-6 py-3 rounded-xl bg-[#E31E24] text-white text-sm font-extrabold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-10 text-center">
          <p className="text-base font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mb-1">
            لا توجد طلبات مسجلة بعد
          </p>
          <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] mb-5">
            عند إرسال أي طلب سيظهر هنا مع تفاصيله الكاملة.
          </p>
          <button
            type="button"
            onClick={onBrowseMenu}
            className="px-6 py-3 rounded-xl bg-[#E31E24] text-white text-sm font-extrabold cursor-pointer"
          >
            تصفح القائمة
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const statusInfo = getStatusInfo(order.status);
            const StatusIcon = statusInfo.icon;
            const waText = encodeURIComponent(
              `استفسار عن الطلب ${order.orderNumber} (${order.customerName}) بقيمة ${formatYER(
                order.total
              )}`
            );

            return (
              <article
                key={order.id || order.orderNumber}
                className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E8E5DF] dark:border-[#2E2E34]">
                  <div>
                    <span className="font-mono-num font-extrabold text-sm sm:text-base text-[#1C1C1E] dark:text-[#F5F3EF]">
                      {order.orderNumber}
                    </span>
                    <span className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] mr-2">
                      · {formatOrderDate(order.createdAt)}
                    </span>
                  </div>
                  <div
                    className={`flex items-center gap-1.5 text-xs font-extrabold ${statusInfo.textClass}`}
                  >
                    <StatusIcon className="w-4 h-4" />
                    <span>{statusInfo.label}</span>
                  </div>
                </div>

                <div className="py-3 space-y-1.5 text-xs sm:text-sm">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between gap-2">
                      <span>
                        <strong className="font-mono-num">{item.qty}×</strong>{' '}
                        {item.name}
                        {item.note && (
                          <span className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
                            {' '}
                            ({item.note})
                          </span>
                        )}
                      </span>
                      <span className="font-mono-num font-bold shrink-0">
                        {formatYER(item.price * item.qty)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#E8E5DF] dark:border-[#2E2E34] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
                    <span>{order.areaName}</span> ·{' '}
                    <span>
                      {order.paymentMethod === 'cash' ? 'كاش عند الاستلام' : 'تحويل بنكي'}
                    </span>{' '}
                    ·{' '}
                    <strong className="text-sm text-[#E31E24] font-mono-num">
                      {formatYER(order.total)}
                    </strong>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onReorder(order.items)}
                      className="px-3.5 py-2 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] text-[#1C1C1E] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>إعادة الطلب</span>
                    </button>

                    <a
                      href={`https://wa.me/${WHATSAPP_INTL}?text=${waText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] text-xs font-bold flex items-center gap-1.5 hover:border-[#95C11F]"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#6F9610]" />
                      <span>متابعة واتساب</span>
                    </a>

                    {order.status === 'sent_to_whatsapp' && order.id && (
                      <button
                        type="button"
                        disabled={cancellingId === order.id}
                        onClick={() => handleCancel(order.id)}
                        className="px-3 py-2 rounded-xl text-xs font-bold text-[#E31E24] hover:bg-[#E31E24]/10 cursor-pointer disabled:opacity-50"
                      >
                        {cancellingId === order.id ? 'جاري الإلغاء...' : 'إلغاء'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
