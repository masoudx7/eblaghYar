// src/services/paymentRouter.ts
import { Capacitor } from '@capacitor/core';
import { CafebazaarPoolakey } from '@salarizadi/capacitor-cafebazaar-poolakey';
import { getApiUrl, safeFetchJson } from '../utils/apiHelper';
import { ensureBillingConnected } from './billing';

export type StoreType = 'bazaar' | 'web';

export const getActiveStore = (): StoreType => {
  if (!Capacitor.isNativePlatform()) {
    return 'web';
  }
  try {
    const saved = localStorage.getItem('eblaghyar_active_store');
    if (saved === 'bazaar') {
      return 'bazaar';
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

  if (store === 'bazaar') {
    await ensureBillingConnected();
  }
};

export const processDynamicPayment = async (
  productType: 'coins_5' | 'coins_15' | 'premium',
  deviceId: string,
  fingerprint?: string
): Promise<{
  success: boolean;
  message?: string;
  free_tokens?: number;
  is_premium?: boolean;
}> => {
  const store = getActiveStore();
  console.log(`🛒 Processing payment via [${store.toUpperCase()}] for product: ${productType}`);

  if (store === 'web') {
    try {
      const res = await fetch(getApiUrl('/api/payment/zarinpal/request'), {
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

  if (store === 'bazaar') {
    const productIdMap: Record<string, string> = {
      coins_5: 'coin_5_pack',
      coins_15: 'coin_15_pack',
      premium: 'premium_1year',
    };
    const coinCountMap: Record<string, number> = {
      coins_5: 5,
      coins_15: 15,
    };
    const productId = productIdMap[productType];

    try {
      const connected = await ensureBillingConnected();
      if (!connected) {
        throw new Error('اتصال به سرویس پرداخت کافه‌بازار برقرار نشد. لطفاً برنامه کافه‌بازار را بررسی و دوباره تلاش کنید.');
      }

      const result = await CafebazaarPoolakey.purchaseProduct({
        productId,
        payload: 'user_' + deviceId + '_' + Date.now(),
      });

      if (result?.state === 'CANCELLED') {
        throw new Error('CANCELLED');
      }

      if (!result || result.state !== 'PURCHASED' || !result.purchase?.purchaseToken) {
        throw new Error('خرید در کافه‌بازار تکمیل نشد. در صورت کسر وجه، سکه به صورت خودکار بازیابی می‌شود.');
      }

      const purchaseToken = result.purchase.purchaseToken;

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (fingerprint) {
        headers['x-device-fingerprint'] = fingerprint;
      }

      // 1. Credit the server FIRST so coins/premium are persisted in Supabase & backend
      if (productType === 'premium') {
        const serverRes = await safeFetchJson<{
          success: boolean;
          free_tokens?: number;
          is_premium?: boolean;
          message?: string;
        }>('/api/activate-premium', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            deviceId,
            purchaseToken,
            fingerprint,
          }),
        });

        return {
          success: true,
          free_tokens: serverRes.free_tokens,
          is_premium: true,
          message: serverRes.message,
        };
      } else {
        const coinCount = coinCountMap[productType] || 5;
        const serverRes = await safeFetchJson<{
          success: boolean;
          free_tokens?: number;
          is_premium?: boolean;
          message?: string;
        }>('/api/buy-coins', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            deviceId,
            coinCount,
            productId,
            purchaseToken,
            fingerprint,
          }),
        });

        // 2. Only AFTER server credit succeeds, consume the coin pack in Cafe Bazaar
        try {
          await CafebazaarPoolakey.consumeProduct({ token: purchaseToken });
        } catch (consumeErr) {
          console.warn('Consume after server credit failed (will retry on next launch):', consumeErr);
        }

        return {
          success: true,
          free_tokens: serverRes.free_tokens,
          is_premium: serverRes.is_premium,
          message: serverRes.message,
        };
      }
    } catch (e: any) {
      if (e?.message === 'CANCELLED' || e?.code === 'CANCELLED') {
        throw new Error('CANCELLED');
      }
      throw e;
    }
  }

  return { success: false, message: 'استور نامشخص است.' };
};
