// src/services/paymentRouter.ts
import { Capacitor, registerPlugin } from '@capacitor/core';
import { CafebazaarPoolakey } from '@salarizadi/capacitor-cafebazaar-poolakey';

export type StoreType = 'bazaar' | 'myket' | 'web';

interface MyketPurchaseResult {
  productId?: string;
  purchaseToken?: string;
  orderId?: string;
  payload?: string;
  originalJson?: string;
  signature?: string;
}

interface MyketBillingPluginInterface {
  initialize(options: { rsaPublicKey: string }): Promise<void>;
  purchaseProduct(options: { productId: string; payload?: string }): Promise<MyketPurchaseResult>;
  consumeProduct(options: { token: string }): Promise<void>;
}

const MyketBilling = registerPlugin<MyketBillingPluginInterface>('MyketBilling');

const DEFAULT_BAZAAR_PUBLIC_KEY =
  'MIHNMA0GCSqGSIb3DQEBAQUAA4G7ADCBtwKBrwC51l6VdldfhH+mDXrMogeYOteb1u64iXvmmEA66skwoVYeaRU2FmNC6gou0ON5laOmoCzBFvHWp+kYQxAJ5AaJX5OSKp+dbTXT4K34fPJJst5tZSX8+aLvyVS5zXQDCCH71ox6tqgLjp3Iie5IaqLkNqQcxWK7ofu6zK6HiF7rHx6+tWdqAnR/mgFazy2JJbb7mTNQPHiml/05VH7RqRBEIJhg+xg/2zi8DIpzuBsCAwEAAQ==';

const DEFAULT_MYKET_PUBLIC_KEY =
  'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCiOrLsHwp5r6CeIm/ydDXlCsjlSzMGe+u1tAFuw0lstCgyJy6kJX/zl/Po0vJKpmbsQSc+ua3fE8MmrDpPeBTxUNEbjNjdCQWWCc6SZrMHZvPSz82Fxyhyf/A8GkAPtv9CtVsELNLKr1mcOueD3SJtl5S4eYiNvT6NgXjicAfkswIDAQAB';

const PRODUCT_ID_MAP: Record<'coins_5' | 'coins_15' | 'premium', string> = {
  coins_5: 'coin_5_pack',
  coins_15: 'coin_15_pack',
  premium: 'premium_1year',
};

let myketInitPromise: Promise<void> | null = null;

const getMyketPublicKey = (): string => {
  return String(import.meta.env.VITE_STORE_RSA_KEY || '').trim() || DEFAULT_MYKET_PUBLIC_KEY;
};

const ensureMyketInitialized = async (): Promise<void> => {
  if (!myketInitPromise) {
    myketInitPromise = MyketBilling.initialize({ rsaPublicKey: getMyketPublicKey() }).catch((err) => {
      myketInitPromise = null;
      throw err;
    });
  }
  await myketInitPromise;
};

export const getActiveStore = (): StoreType => {
  if (!Capacitor.isNativePlatform()) {
    return 'web';
  }
  const buildStore = String(import.meta.env.VITE_ACTIVE_STORE || '').trim().toLowerCase();
  if (buildStore === 'myket' || buildStore === 'bazaar') {
    return buildStore;
  }
  try {
    const saved = localStorage.getItem('eblaghyar_active_store');
    if (saved === 'myket' || saved === 'bazaar') {
      return saved;
    }
  } catch {}
  return 'bazaar';
};

export const setActiveStore = (store: StoreType) => {
  try {
    localStorage.setItem('eblaghyar_active_store', store);
  } catch {}
};

export const initDynamicBilling = async () => {
  const store = getActiveStore();
  if (store === 'web') {
    console.log('ℹ️ Web environment: Zarinpal payment gateway active.');
    return;
  }

  const injectedRsaKey = String(import.meta.env.VITE_STORE_RSA_KEY || '').trim();

  if (store === 'myket') {
    try {
      await ensureMyketInitialized();
      console.log('✅ Myket billing initialized successfully');
    } catch (e) {
      console.error('Myket init error:', e);
    }
    return;
  }

  if (store === 'bazaar') {
    try {
      const rsaKey = injectedRsaKey || DEFAULT_BAZAAR_PUBLIC_KEY;
      await (CafebazaarPoolakey.initialize as any)({ rsaPublicKey: rsaKey });
      console.log('✅ Cafe Bazaar billing initialized successfully');
    } catch (e) {
      console.error('Cafe Bazaar init error:', e);
    }
  }
};

export const processDynamicPayment = async (
  productType: 'coins_5' | 'coins_15' | 'premium',
  deviceId: string
): Promise<{ success: boolean; message?: string; purchase?: Record<string, any> }> => {
  const store = getActiveStore();
  console.log(`🛒 Processing payment via [${store.toUpperCase()}] for product: ${productType}`);

  if (store === 'web') {
    try {
      const res = await fetch('/api/payment/zarinpal/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productType, deviceId }),
      });
      const data = await res.json();
      if (data.success && data.paymentUrl) {
        window.location.href = data.paymentUrl;
        return { success: false, message: 'در حال انتقال به درگاه زرین‌پال...' };
      } else {
        throw new Error(data.error || 'خطا در ایجاد تراکنش زرین‌پال');
      }
    } catch (e: any) {
      console.error('Zarinpal payment error:', e);
      throw new Error(e.message || 'خطا در اتصال به درگاه پرداخت زرین‌پال');
    }
  }

  const productId = PRODUCT_ID_MAP[productType];
  const payload = 'user_' + deviceId + '_' + Date.now();

  if (store === 'myket') {
    try {
      await ensureMyketInitialized();
      const result = await MyketBilling.purchaseProduct({ productId, payload });
      return { success: true, purchase: result };
    } catch (e: any) {
      if (e?.message === 'CANCELLED' || e?.code === 'CANCELLED') {
        throw new Error('CANCELLED');
      }
      if (String(e?.message || '').includes('هنوز آماده نشده')) {
        myketInitPromise = null;
      }
      throw e;
    }
  }

  if (store === 'bazaar') {
    try {
      const result = await CafebazaarPoolakey.purchaseProduct({
        productId,
        payload,
      });
      return { success: true, purchase: result };
    } catch (e: any) {
      if (e?.message === 'CANCELLED') {
        throw new Error('CANCELLED');
      }
      throw e;
    }
  }

  return { success: false, message: 'استور نامشخص است.' };
};

export const consumeDynamicPurchase = async (token: string) => {
  const store = getActiveStore();
  if (store === 'myket') {
    await MyketBilling.consumeProduct({ token });
    return;
  }
  if (store === 'bazaar') {
    await CafebazaarPoolakey.consumeProduct({ token });
  }
};

