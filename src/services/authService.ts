import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isOfflineOrTimeoutError,
  isPermissionError,
} from './firebase';
import {
  restCommitDocument,
  restGetDocument,
  restQueryOrdersByUser,
} from './firestoreRest';
import { ADEN_ZONES, PRICE_BY_ITEM } from '../data/menuData';
import { toLatinDigits } from '../utils/digits';

export { toLatinDigits };

export interface UserProfile {
  uid: string;
  name: string;
  phone: string;
  defaultAreaIndex?: number;
  defaultStreet?: string;
  defaultNeighborhood?: string;
  defaultLandmark?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItemPayload {
  name: string;
  price: number;
  qty: number;
  note?: string;
}

export interface OrderRecord {
  id?: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  areaName: string;
  areaIndex: number;
  street: string;
  neighborhood: string;
  landmark: string;
  locationLat?: number;
  locationLng?: number;
  items: OrderItemPayload[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: 'cash' | 'transfer';
  bankAccountName?: string;
  transferRef?: string;
  orderNote?: string;
  status: 'sent_to_whatsapp' | 'confirmed' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

const SDK_FAST_TIMEOUT_MS = 3200;

function withTimeout<T>(promise: Promise<T>, ms = SDK_FAST_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('Firestore client timeout'));
    }, ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function makeTimestampWrapper(ms: number) {
  return {
    toDate: () => new Date(ms),
    toMillis: () => ms,
  };
}

function extractTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null) {
    const withToMillis = val as { toMillis?: () => number; __tsMs?: number };
    if (typeof withToMillis.toMillis === 'function') {
      return withToMillis.toMillis();
    }
    if (typeof withToMillis.__tsMs === 'number') {
      return withToMillis.__tsMs;
    }
  }
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

const profileMemoryCache = new Map<string, UserProfile>();
const ordersMemoryCache = new Map<string, OrderRecord[]>();

function isValidDocumentId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_\-]{1,128}$/.test(id);
}

function purgeLegacyLocalStoragePII(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith('joker_profile_') || k.startsWith('joker_orders_'))) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}

purgeLegacyLocalStoragePII();

export function clearSensitiveSessionCaches(): void {
  profileMemoryCache.clear();
  ordersMemoryCache.clear();
  purgeLegacyLocalStoragePII();
}

function readCachedProfile(uid: string): UserProfile | null {
  return profileMemoryCache.get(uid) ?? null;
}

function writeCachedProfile(uid: string, profile: UserProfile): void {
  profileMemoryCache.set(uid, { ...profile });
}

function readCachedOrders(uid: string): OrderRecord[] {
  return ordersMemoryCache.get(uid) ?? [];
}

function writeCachedOrders(uid: string, orders: OrderRecord[]): void {
  ordersMemoryCache.set(uid, orders.slice(0, 50));
}

function mergeAndSortOrders(primary: OrderRecord[], secondary: OrderRecord[]): OrderRecord[] {
  const byKey = new Map<string, OrderRecord>();
  for (const item of secondary) {
    const key = item.id || item.orderNumber;
    byKey.set(key, item);
  }
  for (const item of primary) {
    const key = item.id || item.orderNumber;
    byKey.set(key, item);
  }
  const merged = Array.from(byKey.values());
  merged.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
  return merged;
}

const orderListenersByUid = new Map<string, Set<(orders: OrderRecord[]) => void>>();

function notifyOrderSubscribers(uid: string, orders: OrderRecord[]) {
  const listeners = orderListenersByUid.get(uid);
  if (!listeners) return;
  for (const cb of listeners) {
    cb(orders);
  }
}

/** Normalizes any Yemeni phone format (+967 77..., 00967..., 077...) to 9 local digits */
export function normalizePhone(input: string): string {
  let d = toLatinDigits(input).replace(/\D/g, '');
  if (d.startsWith('00967')) {
    d = d.slice(5);
  } else if (d.startsWith('967')) {
    d = d.slice(3);
  }
  if (d.length === 10 && d.startsWith('0')) {
    d = d.slice(1);
  }
  return d;
}

/** Valid Yemeni mobile: 9 digits starting with 70, 71, 73, 77, or 78 */
export function isValidYemeniMobile(local: string): boolean {
  return /^(70|71|73|77|78)\d{7}$/.test(local);
}

export function internalEmailForPhone(local: string): string {
  return `${local}@phone.jokercapital.app`;
}

export function extractLocalPhoneFromUser(user: User | null, profilePhone?: string): string {
  if (profilePhone) {
    const norm = normalizePhone(profilePhone);
    if (isValidYemeniMobile(norm)) return norm;
  }
  if (user?.email?.endsWith('@phone.jokercapital.app')) {
    const local = user.email.split('@')[0];
    if (isValidYemeniMobile(local)) return local;
  }
  return '';
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'هذا الرقم مسجّل مسبقاً. سجّل الدخول، أو اضغط «نسيت كلمة المرور؟»';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة، اختر 6 أحرف أو أرقام على الأقل';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'رقم الهاتف أو كلمة المرور غير صحيحة';
    case 'auth/invalid-email':
      return 'رقم الهاتف غير صحيح';
    case 'auth/user-disabled':
      return 'تم إيقاف هذا الحساب، تواصل مع المطعم';
    case 'auth/too-many-requests':
      return 'محاولات كثيرة، انتظر قليلاً ثم أعد المحاولة';
    case 'auth/network-request-failed':
      return 'تعذّر الاتصال بالإنترنت، تحقق من الشبكة';
    case 'auth/operation-not-allowed':
      return 'تسجيل الدخول برقم الهاتف يحتاج تفعيل Email/Password في لوحة Firebase، أو يمكنك الدخول عبر Google أو التصفح كضيف';
    case 'auth/popup-closed-by-user':
      return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية';
    case 'auth/popup-blocked':
      return 'المتصفح منع نافذة تسجيل الدخول، اسمح بالنوافذ المنبثقة ثم حاول مجدداً';
    default:
      return code ? `حدث خطأ غير متوقع (${code})` : 'حدث خطأ غير متوقع، حاول مرة أخرى';
  }
}

async function createProfileDocWithFallback(params: {
  uid: string;
  name: string;
  phone: string;
}): Promise<void> {
  const profilePath = `users/${params.uid}`;
  const baseFields: UserProfile = {
    uid: params.uid,
    name: params.name,
    phone: params.phone,
  };
  writeCachedProfile(params.uid, baseFields);

  try {
    await withTimeout(
      setDoc(doc(db, 'users', params.uid), {
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (fsErr) {
    if (isPermissionError(fsErr)) {
      handleFirestoreError(fsErr, OperationType.CREATE, profilePath);
    }
    try {
      await restCommitDocument({
        docPath: profilePath,
        fields: baseFields as unknown as Record<string, unknown>,
        serverTimestampFields: ['createdAt', 'updatedAt'],
      });
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.CREATE, profilePath);
      }
      // Keep local cached profile if offline
    }
  }
}

export async function signUpWithPhone(params: {
  name: string;
  localPhone: string;
  password: string;
}): Promise<string | null> {
  const cleanName = params.name.trim().slice(0, 80);
  try {
    const cred = await createUserWithEmailAndPassword(
      auth,
      internalEmailForPhone(params.localPhone),
      params.password
    );
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
    await createProfileDocWithFallback({
      uid: cred.user.uid,
      name: cleanName.length >= 2 ? cleanName : 'عميل جوكر العاصمة',
      phone: `+967${params.localPhone}`,
    });
    return null;
  } catch (err) {
    return mapFirebaseAuthError(err);
  }
}

export async function signInWithPhone(params: {
  localPhone: string;
  password: string;
}): Promise<string | null> {
  try {
    await signInWithEmailAndPassword(
      auth,
      internalEmailForPhone(params.localPhone),
      params.password
    );
    return null;
  } catch (err) {
    return mapFirebaseAuthError(err);
  }
}

export async function signInWithGoogle(): Promise<string | null> {
  try {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    const uid = cred.user.uid;
    const profilePath = `users/${uid}`;

    let existing: UserProfile | null = null;
    try {
      const snap = await withTimeout(getDoc(doc(db, 'users', uid)), 2800);
      existing = snap.exists() ? (snap.data() as UserProfile) : null;
    } catch (sdkErr) {
      if (isPermissionError(sdkErr)) {
        handleFirestoreError(sdkErr, OperationType.GET, profilePath);
      }
      try {
        existing = await restGetDocument<UserProfile>(profilePath);
      } catch (restErr) {
        if (isPermissionError(restErr)) {
          handleFirestoreError(restErr, OperationType.GET, profilePath);
        }
        existing = readCachedProfile(uid);
      }
    }

    if (existing) {
      writeCachedProfile(uid, existing);
    } else {
      const displayName = (cred.user.displayName || 'عميل جوكر العاصمة').trim().slice(0, 80);
      await createProfileDocWithFallback({
        uid,
        name: displayName.length >= 2 ? displayName : 'عميل جوكر العاصمة',
        phone: '',
      });
    }
    return null;
  } catch (err) {
    return mapFirebaseAuthError(err);
  }
}

export async function logout(): Promise<void> {
  clearSensitiveSessionCaches();
  await signOut(auth);
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  if (!isValidDocumentId(uid) || auth.currentUser?.uid !== uid) {
    return null;
  }
  const path = `users/${uid}`;
  const cached = readCachedProfile(uid);

  try {
    const snap = await withTimeout(getDoc(doc(db, 'users', uid)), 2800);
    if (snap.exists()) {
      const profile = snap.data() as UserProfile;
      writeCachedProfile(uid, profile);
      return profile;
    }
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.GET, path);
    }
    // Fall through to REST API when Firestore WebChannel is offline or timed out
  }

  try {
    const restProfile = await restGetDocument<UserProfile>(path);
    if (restProfile) {
      writeCachedProfile(uid, restProfile);
      return restProfile;
    }
    return cached;
  } catch (restErr) {
    if (isPermissionError(restErr)) {
      handleFirestoreError(restErr, OperationType.GET, path);
    }
    return cached;
  }
}

export async function saveUserProfile(
  uid: string,
  payload: {
    name: string;
    localPhone?: string;
    defaultAreaIndex?: number;
    defaultStreet?: string;
    defaultNeighborhood?: string;
    defaultLandmark?: string;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !isValidDocumentId(uid)) {
    throw new Error('Unauthorized profile update');
  }
  const path = `users/${uid}`;
  const cleanName = payload.name.trim().slice(0, 80);
  const formattedPhone =
    payload.localPhone && isValidYemeniMobile(payload.localPhone)
      ? `+967${payload.localPhone}`
      : '';

  const optionalFields: Record<string, unknown> = {};
  if (
    typeof payload.defaultAreaIndex === 'number' &&
    Number.isFinite(payload.defaultAreaIndex) &&
    payload.defaultAreaIndex >= 0 &&
    payload.defaultAreaIndex <= ADEN_ZONES.length - 1
  ) {
    optionalFields.defaultAreaIndex = Math.trunc(payload.defaultAreaIndex);
  }
  if (payload.defaultStreet !== undefined) {
    optionalFields.defaultStreet = payload.defaultStreet.trim().slice(0, 120);
  }
  if (payload.defaultNeighborhood !== undefined) {
    optionalFields.defaultNeighborhood = payload.defaultNeighborhood.trim().slice(0, 120);
  }
  if (payload.defaultLandmark !== undefined) {
    optionalFields.defaultLandmark = payload.defaultLandmark.trim().slice(0, 250);
  }

  const cached = readCachedProfile(uid);
  const resolvedName =
    cleanName.length >= 2 ? cleanName : cached?.name || 'عميل جوكر العاصمة';
  const resolvedPhone = formattedPhone || cached?.phone || '';

  writeCachedProfile(uid, {
    uid,
    name: resolvedName,
    phone: resolvedPhone,
    ...optionalFields,
  });

  const saveViaRest = async () => {
    const existing = await restGetDocument<UserProfile>(path);
    if (!existing) {
      await restCommitDocument({
        docPath: path,
        fields: {
          uid,
          name: resolvedName,
          phone: formattedPhone,
          ...optionalFields,
        },
        serverTimestampFields: ['createdAt', 'updatedAt'],
      });
    } else {
      const updateFields: Record<string, unknown> = {
        name: cleanName.length >= 2 ? cleanName : existing.name,
        phone: formattedPhone || existing.phone || '',
        ...optionalFields,
      };
      await restCommitDocument({
        docPath: path,
        fields: updateFields,
        serverTimestampFields: ['updatedAt'],
        updateMaskFields: Object.keys(updateFields),
      });
    }
  };

  try {
    const ref = doc(db, 'users', uid);
    const snap = await withTimeout(getDoc(ref), 2800);

    if (!snap.exists()) {
      await withTimeout(
        setDoc(ref, {
          uid,
          name: resolvedName,
          phone: formattedPhone,
          ...optionalFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await withTimeout(
        updateDoc(ref, {
          name: cleanName.length >= 2 ? cleanName : (snap.data().name as string),
          phone: formattedPhone || (snap.data().phone as string) || '',
          ...optionalFields,
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
    try {
      await saveViaRest();
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.WRITE, path);
      }
      if (!isOfflineOrTimeoutError(restErr)) {
        throw restErr;
      }
    }
  }

  if (auth.currentUser && cleanName.length >= 2) {
    await updateProfile(auth.currentUser, { displayName: cleanName }).catch(() => {});
  }
}

export async function saveOrderToFirestore(
  order: Omit<OrderRecord, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== order.userId || !isValidDocumentId(order.userId)) {
    throw new Error('Unauthorized order creation');
  }
  const cleanOrderNumber = order.orderNumber.trim().slice(0, 20);
  if (!/^JC-[0-9]{5,10}$/.test(cleanOrderNumber)) {
    throw new Error('Invalid order number');
  }
  const cleanPhone = order.customerPhone.trim().slice(0, 20);
  if (!/^\+967(70|71|73|77|78)[0-9]{7}$/.test(cleanPhone)) {
    throw new Error('Invalid customer phone');
  }
  if (!Number.isFinite(order.areaIndex)) {
    throw new Error('Invalid delivery zone');
  }
  const cleanAreaIdx = Math.trunc(order.areaIndex);
  const selectedZone = ADEN_ZONES[cleanAreaIdx];
  if (!Number.isInteger(cleanAreaIdx) || !selectedZone) {
    throw new Error('Invalid delivery zone');
  }

  const orderId = `${cleanOrderNumber}_${Date.now()}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  if (!isValidDocumentId(orderId)) {
    throw new Error('Invalid order ID');
  }
  const path = `orders/${orderId}`;

  const cleanItems: OrderItemPayload[] = order.items
    .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 0)
    .slice(0, 60)
    .map((item) => {
      const cleanName = item.name.trim().slice(0, 120);
      const catalogPrice = PRICE_BY_ITEM[cleanName];
      if (catalogPrice === undefined) {
        throw new Error(`Unknown menu item: ${cleanName}`);
      }
      const safeQty = Number.isFinite(item.qty)
        ? Math.min(99, Math.max(1, Math.trunc(item.qty)))
        : 1;
      const clean: OrderItemPayload = {
        name: cleanName,
        price: catalogPrice,
        qty: safeQty,
      };
      if (item.note && item.note.trim()) {
        clean.note = item.note.trim().slice(0, 200);
      }
      return clean;
    });

  if (cleanItems.length === 0) {
    throw new Error('Order must contain at least one item');
  }

  const computedSubtotal = cleanItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  if (!Number.isFinite(computedSubtotal) || computedSubtotal < 100 || computedSubtotal > 5000000) {
    throw new Error('Invalid order subtotal');
  }
  const authoritativeDeliveryFee = Math.min(50000, Math.max(0, selectedZone.fee));

  const baseFields: Record<string, unknown> = {
    orderNumber: cleanOrderNumber,
    userId: order.userId,
    customerName: order.customerName.trim().slice(0, 80),
    customerPhone: cleanPhone,
    areaName: selectedZone.name.slice(0, 80),
    areaIndex: cleanAreaIdx,
    street: order.street.trim().slice(0, 120),
    neighborhood: order.neighborhood.trim().slice(0, 120),
    landmark: order.landmark.trim().slice(0, 300),
    items: cleanItems,
    subtotal: computedSubtotal,
    deliveryFee: authoritativeDeliveryFee,
    total: computedSubtotal + authoritativeDeliveryFee,
    paymentMethod: order.paymentMethod === 'transfer' ? 'transfer' : 'cash',
    status: 'sent_to_whatsapp',
  };

  if (
    typeof order.locationLat === 'number' &&
    typeof order.locationLng === 'number' &&
    Number.isFinite(order.locationLat) &&
    Number.isFinite(order.locationLng) &&
    order.locationLat >= -90 &&
    order.locationLat <= 90 &&
    order.locationLng >= -180 &&
    order.locationLng <= 180
  ) {
    baseFields.locationLat = Number(order.locationLat.toFixed(6));
    baseFields.locationLng = Number(order.locationLng.toFixed(6));
  }
  if (order.bankAccountName?.trim()) {
    baseFields.bankAccountName = order.bankAccountName.trim().slice(0, 80);
  }
  if (order.transferRef?.trim()) {
    baseFields.transferRef = order.transferRef.trim().slice(0, 100);
  }
  if (order.orderNote?.trim()) {
    baseFields.orderNote = order.orderNote.trim().slice(0, 400);
  }

  const nowTs = makeTimestampWrapper(Date.now());
  const localOrder: OrderRecord = {
    id: orderId,
    ...(baseFields as Omit<OrderRecord, 'id' | 'createdAt' | 'updatedAt'>),
    createdAt: nowTs,
    updatedAt: nowTs,
  };
  const updatedLocalList = mergeAndSortOrders([localOrder], readCachedOrders(order.userId));
  writeCachedOrders(order.userId, updatedLocalList);
  notifyOrderSubscribers(order.userId, updatedLocalList);

  try {
    await withTimeout(
      setDoc(doc(db, 'orders', orderId), {
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      3800
    );
    return orderId;
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
    try {
      await restCommitDocument({
        docPath: path,
        fields: baseFields,
        serverTimestampFields: ['createdAt', 'updatedAt'],
      });
      return orderId;
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.CREATE, path);
      }
      throw restErr;
    }
  }
}

export function subscribeToUserOrders(
  uid: string,
  onOrders: (orders: OrderRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isValidDocumentId(uid) || auth.currentUser?.uid !== uid) {
    if (onError) {
      onError(new Error('Unauthorized order subscription'));
    }
    return () => {};
  }
  const path = 'orders';
  let active = true;

  let listeners = orderListenersByUid.get(uid);
  if (!listeners) {
    listeners = new Set();
    orderListenersByUid.set(uid, listeners);
  }
  listeners.add(onOrders);

  const initialCache = readCachedOrders(uid);
  if (initialCache.length > 0) {
    onOrders(initialCache);
  }

  // Query via HTTPS REST immediately so orders load cleanly even if WebChannel is blocked
  void restQueryOrdersByUser<OrderRecord>(uid)
    .then((restOrders) => {
      if (!active) return;
      const merged = mergeAndSortOrders(restOrders, readCachedOrders(uid));
      writeCachedOrders(uid, merged);
      onOrders(merged);
    })
    .catch((restErr) => {
      if (!active) return;
      if (isPermissionError(restErr)) {
        if (onError) onError(restErr);
        try {
          handleFirestoreError(restErr, OperationType.LIST, path);
        } catch {
          // Logged by handleFirestoreError
        }
        return;
      }
      if (initialCache.length === 0 && onError) {
        onError(restErr);
      }
    });

  const q = query(collection(db, path), where('userId', '==', uid));
  const sdkUnsub = onSnapshot(
    q,
    (snapshot) => {
      if (!active) return;
      const sdkList: OrderRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderRecord, 'id'>),
      }));
      const merged = mergeAndSortOrders(sdkList, readCachedOrders(uid));
      writeCachedOrders(uid, merged);
      onOrders(merged);
    },
    (error) => {
      if (!active) return;
      if (isPermissionError(error)) {
        if (onError) onError(error);
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Logged by handleFirestoreError
        }
      }
      // Offline/timeout errors from WebChannel are handled gracefully via REST + local cache
    }
  );

  return () => {
    active = false;
    listeners?.delete(onOrders);
    sdkUnsub();
  };
}

export async function cancelUserOrder(orderId: string): Promise<void> {
  if (!auth.currentUser || !isValidDocumentId(orderId)) {
    throw new Error('Unauthorized or invalid order cancellation');
  }
  const path = `orders/${orderId}`;
  const uid = auth.currentUser.uid;
  const updatedLocal = readCachedOrders(uid).map((o) =>
    o.id === orderId
      ? { ...o, status: 'cancelled' as const, updatedAt: makeTimestampWrapper(Date.now()) }
      : o
  );
  writeCachedOrders(uid, updatedLocal);
  notifyOrderSubscribers(uid, updatedLocal);

  try {
    await withTimeout(
      updateDoc(doc(db, 'orders', orderId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    try {
      await restCommitDocument({
        docPath: path,
        fields: { status: 'cancelled' },
        serverTimestampFields: ['updatedAt'],
        updateMaskFields: ['status'],
      });
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.UPDATE, path);
      }
      if (!isOfflineOrTimeoutError(restErr)) {
        throw restErr;
      }
    }
  }
}
