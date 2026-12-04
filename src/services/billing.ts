// src/services/billing.ts
import { Capacitor } from '@capacitor/core';
import { CafebazaarPoolakey } from '@salarizadi/capacitor-cafebazaar-poolakey';
import { safeFetchJson } from '../utils/apiHelper';

export const BAZAAR_RSA_PUBLIC_KEY =
  'MIHNMA0GCSqGSIb3DQEBAQUAA4G7ADCBtwKBrwC51l6VdldfhH+mDXrMogeYOteb1u64iXvmmEA66skwoVYeaRU2FmNC6gou0ON5laOmoCzBFvHWp+kYQxAJ5AaJX5OSKp+dbTXT4K34fPJJst5tZSX8+aLvyVS5zXQDCCH71ox6tqgLjp3Iie5IaqLkNqQcxWK7ofu6zK6HiF7rHx6+tWdqAnR/mgFazy2JJbb7mTNQPHiml/05VH7RqRBEIJhg+xg/2zi8DIpzuBsCAwEAAQ==';

const BillingPlugin = CafebazaarPoolakey;
let isInitialized = false;

export const ensureBillingConnected = async (): Promise<boolean> => {
  if (!Capacitor.isNativePlatform()) {
    return false;
  }
  try {
    const conn = await BillingPlugin.getConnectionState().catch(() => ({ state: 'NOT_INITIALIZED' }));
    if (conn.state === 'CONNECTED') {
      isInitialized = true;
      return true;
    }
    const res = await BillingPlugin.initialize({ rsaPublicKey: BAZAAR_RSA_PUBLIC_KEY });
    isInitialized = res.connected || res.state === 'CONNECTED';
    return isInitialized;
  } catch (error) {
    console.error('❌ خطا در اتصال به استور کافه‌بازار:', error);
    return false;
  }
};

export const initBilling = async () => {
  if (!Capacitor.isNativePlatform()) {
    console.log('ℹ️ Web environment detected: Native billing plugin skipped.');
    return;
  }
  const connected = await ensureBillingConnected();
  if (connected) {
    console.log('✅ اتصال به استور کافه‌بازار با موفقیت برقرار شد');
  }
};

/**
 * Recover any pending/unconsumed Cafe Bazaar purchases (e.g. if network dropped right after payment)
 */
export const syncPendingBazaarPurchases = async (deviceId: string, fingerprint?: string): Promise<boolean> => {
  if (!Capacitor.isNativePlatform() || !deviceId) {
    return false;
  }
  try {
    const connected = await ensureBillingConnected();
    if (!connected) return false;

    const info = await BillingPlugin.getPurchaseInfo();
    const purchases = info?.purchases || [];
    if (purchases.length === 0) return false;

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (fingerprint) {
      headers['x-device-fingerprint'] = fingerprint;
    }

    let syncedAny = false;
    for (const purchase of purchases) {
      if (!purchase?.purchaseToken || !purchase?.productId) continue;

      if (purchase.productId === 'coin_5_pack' || purchase.productId === 'coin_15_pack') {
        const coinCount = purchase.productId === 'coin_15_pack' ? 15 : 5;
        await safeFetchJson('/api/buy-coins', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            deviceId,
            coinCount,
            productId: purchase.productId,
            purchaseToken: purchase.purchaseToken,
            fingerprint,
          }),
        });
        await BillingPlugin.consumeProduct({ token: purchase.purchaseToken });
        syncedAny = true;
      } else if (purchase.productId === 'premium_1year') {
        await safeFetchJson('/api/activate-premium', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            deviceId,
            purchaseToken: purchase.purchaseToken,
            fingerprint,
          }),
        });
        syncedAny = true;
      }
    }
    return syncedAny;
  } catch (error) {
    console.warn('Pending Bazaar purchase sync skipped:', error);
    return false;
  }
};

export const buyProduct = async (productId: string) => {
  if (!Capacitor.isNativePlatform()) {
    console.log('ℹ️ Web environment: simulating test purchase for product:', productId);
    return true;
  }
  const connected = await ensureBillingConnected();
  if (!connected) {
    throw new Error('اتصال به برنامه کافه‌بازار برقرار نشد. لطفاً مطمئن شوید کافه‌بازار روی گوشی نصب و وارد حساب کاربری است.');
  }
  const result = await BillingPlugin.purchaseProduct({
    productId,
    payload: 'user_' + Date.now(),
  });
  return result;
};
