// src/services/billing.ts
import { Capacitor } from '@capacitor/core';
import { CafebazaarPoolakey } from '@salarizadi/capacitor-cafebazaar-poolakey';
import { consumeDynamicPurchase, getActiveStore, initDynamicBilling, processDynamicPayment } from './paymentRouter';

export const initBilling = async () => {
  if (!Capacitor.isNativePlatform()) {
    console.log('ℹ️ Web environment detected: Native billing plugin skipped.');
    return;
  }
  await initDynamicBilling();

  if (getActiveStore() === 'bazaar') {
    try {
      CafebazaarPoolakey.addListener('purchaseStateChanged', (event: any) => {
        console.log('وضعیت خرید تغییر کرد:', event.state);
        if (event.state === 'PURCHASED' && event.purchase) {
          void handleSuccessfulPurchase(event.purchase);
        } else if (event.state === 'CANCELLED') {
          console.log('کاربر از خرید انصراف داد');
        } else if (event.state === 'FAILED') {
          console.error('خرید ناموفق بود');
        }
      });
    } catch (error) {
      console.error('❌ خطا در ثبت شنونده وضعیت خرید بازار:', error);
    }
  }
};

export const buyProduct = async (productId: string) => {
  if (!Capacitor.isNativePlatform()) {
    console.log('ℹ️ Web environment: simulating test purchase for product:', productId);
    return true;
  }
  if (getActiveStore() === 'myket') {
    const mapped =
      productId === 'coin_15_pack'
        ? 'coins_15'
        : productId === 'premium_1year'
        ? 'premium'
        : 'coins_5';
    return processDynamicPayment(mapped, 'legacy');
  }
  try {
    return await CafebazaarPoolakey.purchaseProduct({
      productId,
      payload: 'user_' + Date.now(),
    });
  } catch (error) {
    console.error('❌ خطا در شروع فرآیند خرید:', error);
    throw error;
  }
};

const handleSuccessfulPurchase = async (purchase: any) => {
  try {
    if (!purchase?.purchaseToken) return;
    await consumeDynamicPurchase(purchase.purchaseToken);
    console.log('✅ محصول با موفقیت تحویل و مصرف شد:', purchase.productId);
  } catch (error) {
    console.error('❌ خطا در مصرف (Consume) محصول:', error);
  }
};

