import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AuthView } from './components/AuthView';
import { CartView } from './components/CartView';
import { CheckoutView } from './components/CheckoutView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type AppScreen } from './components/Header';
import { MenuSection } from './components/MenuSection';
import { OrdersView } from './components/OrdersView';
import { ProfileView } from './components/ProfileView';
import { OfflineIndicator } from './components/PWAInstallButton';
import {
  MENU_CATEGORIES,
  PRICE_BY_ITEM,
  RESTAURANT_NAME,
  RESTAURANT_SUBTITLE,
  type PromoBanner,
} from './data/menuData';
import {
  clearSensitiveSessionCaches,
  extractLocalPhoneFromUser,
  fetchUserProfile,
  type OrderItemPayload,
  type UserProfile,
} from './services/authService';
import { auth, isPermissionError } from './services/firebase';

function AppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [authModalMode, setAuthModalMode] = useState(false);

  const [activeScreen, setActiveScreen] = useState<AppScreen>('menu');
  const [selectedCategory, setSelectedCategory] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedItem, setHighlightedItem] = useState<string | null>(null);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [itemNotes, setItemNotes] = useState<Record<string, string>>({});

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = window.localStorage.getItem('joker_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('joker_theme', theme);
  }, [theme]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setAuthModalMode(false);
        setGuestMode(false);
        try {
          const profile = await fetchUserProfile(nextUser.uid);
          setUserProfile(profile);
        } catch (err) {
          if (isPermissionError(err)) {
            console.error('Failed to load user profile:', err);
          }
          setUserProfile(null);
        }
      } else {
        clearSensitiveSessionCaches();
        setUserProfile(null);
      }
    });
    return () => unsub();
  }, []);

  const cartCount = Object.values(cart).reduce((sum, q) => sum + q, 0);

  const handleUpdateQty = (itemName: string, delta: number) => {
    setCart((prev) => {
      const nextQty = (prev[itemName] || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[itemName];
        setItemNotes((prevNotes) => {
          const notesCopy = { ...prevNotes };
          delete notesCopy[itemName];
          return notesCopy;
        });
        return copy;
      }
      return { ...prev, [itemName]: Math.min(99, nextQty) };
    });
  };

  const handleUpdateNote = (itemName: string, note: string) => {
    setItemNotes((prev) => ({ ...prev, [itemName]: note }));
  };

  const handleClearCart = () => {
    setCart({});
    setItemNotes({});
  };

  const handleSelectPromo = (promo: PromoBanner) => {
    const catIdx = MENU_CATEGORIES.findIndex((cat) =>
      cat.items.some((item) => item.name === promo.itemName)
    );
    if (catIdx < 0) return;

    setSearchQuery('');
    setSelectedCategory(catIdx);
    setActiveScreen('menu');
    setHighlightedItem(promo.itemName);

    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        const el = document.getElementById(
          `menu-item-${encodeURIComponent(promo.itemName)}`
        );
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 60);
    });

    window.setTimeout(() => {
      setHighlightedItem((curr) => (curr === promo.itemName ? null : curr));
    }, 2300);
  };

  const handleReorder = (items: OrderItemPayload[]) => {
    const nextCart: Record<string, number> = {};
    const nextNotes: Record<string, string> = {};
    items.forEach((item) => {
      if (PRICE_BY_ITEM[item.name] !== undefined) {
        nextCart[item.name] = Math.min(99, Math.max(1, item.qty));
        if (item.note) {
          nextNotes[item.name] = item.note;
        }
      }
    });
    setCart(nextCart);
    setItemNotes(nextNotes);
    setActiveScreen('cart');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (screen: AppScreen) => {
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] dark:bg-[#141416]">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-full border-4 border-[#E31E24] border-t-transparent animate-spin" />
          <p className="text-sm font-bold text-[#6E6D68] dark:text-[#A1A1AA]">
            جاري تحميل {RESTAURANT_NAME}...
          </p>
        </div>
      </div>
    );
  }

  // AuthGate: show AuthView until user logs in or chooses guest mode
  if ((!user && !guestMode) || authModalMode) {
    return (
      <AuthView
        onSuccess={() => {
          setAuthModalMode(false);
          setGuestMode(false);
        }}
        onContinueAsGuest={() => {
          setAuthModalMode(false);
          setGuestMode(true);
        }}
      />
    );
  }

  const fallbackPhone = extractLocalPhoneFromUser(user, userProfile?.phone);
  const fallbackName = userProfile?.name || user?.displayName || '';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] dark:bg-[#141416] text-[#1C1C1E] dark:text-[#F5F3EF]">
      <Header
        activeScreen={activeScreen}
        cartCount={cartCount}
        isAuthenticated={Boolean(user)}
        onNavigate={navigate}
        onOpenAuth={() => setAuthModalMode(true)}
      />
      <OfflineIndicator />

      <main className="flex-1">
        {activeScreen === 'menu' && (
          <MenuSection
            selectedCategory={selectedCategory}
            searchQuery={searchQuery}
            cart={cart}
            highlightedItem={highlightedItem}
            onSelectCategory={setSelectedCategory}
            onSearchChange={setSearchQuery}
            onUpdateQty={handleUpdateQty}
            onSelectPromo={handleSelectPromo}
          />
        )}

        {activeScreen === 'cart' && (
          <CartView
            cart={cart}
            itemNotes={itemNotes}
            onUpdateQty={handleUpdateQty}
            onUpdateNote={handleUpdateNote}
            onClearCart={handleClearCart}
            onBackToMenu={() => navigate('menu')}
            onProceedToCheckout={() => navigate('checkout')}
          />
        )}

        {activeScreen === 'checkout' && (
          <CheckoutView
            cart={cart}
            itemNotes={itemNotes}
            userId={user?.uid ?? null}
            userProfile={userProfile}
            fallbackName={fallbackName}
            fallbackPhone={fallbackPhone}
            onBackToCart={() => navigate('cart')}
            onOrderCompleted={() => {
              handleClearCart();
              navigate(user ? 'orders' : 'menu');
            }}
            onProfileUpdated={(partial) =>
              setUserProfile((prev) =>
                prev
                  ? { ...prev, ...partial }
                  : user
                  ? {
                      uid: user.uid,
                      name: partial.name || fallbackName,
                      phone: partial.phone || '',
                      ...partial,
                    }
                  : null
              )
            }
          />
        )}

        {activeScreen === 'orders' && (
          <OrdersView
            userId={user?.uid ?? null}
            onOpenAuth={() => setAuthModalMode(true)}
            onReorder={handleReorder}
            onBrowseMenu={() => navigate('menu')}
          />
        )}

        {activeScreen === 'profile' && user && (
          <ProfileView
            userId={user.uid}
            userProfile={userProfile}
            fallbackName={fallbackName}
            fallbackPhone={fallbackPhone}
            theme={theme}
            onToggleTheme={() =>
              setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
            }
            onProfileSaved={(updated) => setUserProfile(updated)}
            onSignedOut={() => {
              setGuestMode(false);
              setActiveScreen('menu');
            }}
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] py-4 px-6 text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <span>
            {RESTAURANT_NAME} · {RESTAURANT_SUBTITLE}
          </span>
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className="font-bold hover:text-[#E31E24] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي'}
          </button>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
