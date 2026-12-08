import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { PRICE_BY_ITEM, formatYER } from '../data/menuData';

interface CartViewProps {
  cart: Record<string, number>;
  itemNotes: Record<string, string>;
  onUpdateQty: (itemName: string, delta: number) => void;
  onUpdateNote: (itemName: string, note: string) => void;
  onClearCart: () => void;
  onBackToMenu: () => void;
  onProceedToCheckout: () => void;
}

export function CartView({
  cart,
  itemNotes,
  onUpdateQty,
  onUpdateNote,
  onClearCart,
  onBackToMenu,
  onProceedToCheckout,
}: CartViewProps) {
  const entries = Object.entries(cart).filter(([, qty]) => qty > 0);
  const totalCount = entries.reduce((sum, [, qty]) => sum + qty, 0);
  const subtotal = entries.reduce(
    (sum, [name, qty]) => sum + (PRICE_BY_ITEM[name] ?? 0) * qty,
    0
  );

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-36 md:pb-12">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToMenu}
            aria-label="الرجوع للقائمة"
            className="w-10 h-10 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] flex items-center justify-center hover:border-[#E31E24] transition-colors cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              سلة الطلبات
            </h1>
            <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] tabular-nums">
              {totalCount > 0 ? `${totalCount} صنف في السلة` : 'السلة فارغة حالياً'}
            </p>
          </div>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearCart}
            className="text-xs font-bold text-[#E31E24] hover:underline py-2 px-3 flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>إفراغ السلة</span>
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-10 text-center max-w-lg mx-auto">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#FFF6D9] dark:bg-[#2A261B] text-[#E31E24] flex items-center justify-center">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mb-1">
            سلتك فارغة
          </h2>
          <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] mb-5">
            تصفح قائمة الطعام وأضف وجباتك المفضلة لبدء الطلب.
          </p>
          <button
            type="button"
            onClick={onBackToMenu}
            className="px-6 py-3 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] text-white text-sm font-extrabold transition-colors cursor-pointer"
          >
            تصفح القائمة
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Item List */}
          <div className="lg:col-span-7 space-y-3">
            {entries.map(([name, qty]) => {
              const unitPrice = PRICE_BY_ITEM[name] ?? 0;
              return (
                <div
                  key={name}
                  className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm sm:text-base font-bold text-[#1C1C1E] dark:text-[#F5F3EF]">
                        {name}
                      </h3>
                      <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] mt-0.5 font-mono-num">
                        {formatYER(unitPrice)} × {qty} ={' '}
                        <strong className="text-[#E31E24]">
                          {formatYER(unitPrice * qty)}
                        </strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(name, -1)}
                        aria-label={`إنقاص ${name}`}
                        className="w-10 h-10 rounded-xl border border-[#E31E24] text-[#E31E24] hover:bg-[#E31E24]/10 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-7 text-center text-sm font-extrabold font-mono-num">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(name, 1)}
                        aria-label={`زيادة ${name}`}
                        className="w-10 h-10 rounded-xl bg-[#E31E24] text-white hover:bg-[#C8191F] flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={itemNotes[name] || ''}
                    onChange={(e) => onUpdateNote(name, e.target.value)}
                    maxLength={200}
                    placeholder="ملاحظة على الصنف (مثال: بدون بصل، حراق، زيادة صوص)"
                    className="mt-3 w-full px-3.5 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs sm:text-sm text-[#1C1C1E] dark:text-[#F5F3EF] placeholder:text-[#8E8C86] border border-transparent focus:outline-none focus:border-[#F39200]"
                  />
                </div>
              );
            })}
          </div>

          {/* Summary Panel (Desktop Sticky) */}
          <aside className="lg:col-span-5 bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-5 lg:sticky lg:top-20">
            <h2 className="text-base font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mb-4">
              ملخص السلة
            </h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-[#6E6D68] dark:text-[#A1A1AA]">
                <span>عدد الأصناف</span>
                <span className="font-mono-num font-bold text-[#1C1C1E] dark:text-[#F5F3EF]">
                  {totalCount}
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-2.5 border-t border-[#E8E5DF] dark:border-[#2E2E34]">
                <span className="font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
                  مجموع الأصناف
                </span>
                <span className="text-lg font-extrabold text-[#E31E24] font-mono-num">
                  {formatYER(subtotal)}
                </span>
              </div>
            </div>
            <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] mt-3 leading-relaxed">
              + رسوم التوصيل حسب منطقتك في عدن، تُضاف تلقائياً في خطوة إتمام الطلب.
            </p>
            <button
              type="button"
              onClick={onProceedToCheckout}
              className="mt-5 w-full py-3.5 px-4 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] text-[#1C1C1E] font-extrabold text-sm transition-colors cursor-pointer"
            >
              متابعة إتمام الطلب
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
