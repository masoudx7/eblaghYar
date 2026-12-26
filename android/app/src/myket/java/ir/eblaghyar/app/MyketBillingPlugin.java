package ir.eblaghyar.app;

import android.app.Activity;
import android.content.Intent;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import ir.myket.billingclient.IabHelper;
import ir.myket.billingclient.util.IabResult;
import ir.myket.billingclient.util.Purchase;
import java.lang.ref.WeakReference;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@CapacitorPlugin(name = "MyketBilling")
public class MyketBillingPlugin extends Plugin {
    private static final String TAG = "MyketBillingPlugin";
    private static final int RC_REQUEST = 10001;
    private static WeakReference<MyketBillingPlugin> activeInstance = new WeakReference<>(null);

    private IabHelper helper;
    private boolean isReady = false;
    private boolean purchaseInProgress = false;
    private final Map<String, Purchase> purchaseCache = new ConcurrentHashMap<>();

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    public static boolean dispatchActivityResult(int requestCode, int resultCode, Intent data) {
        MyketBillingPlugin plugin = activeInstance.get();
        if (plugin != null && plugin.helper != null) {
            try {
                return plugin.helper.handleActivityResult(requestCode, resultCode, data);
            } catch (Exception e) {
                Log.e(TAG, "Error handling Myket activity result", e);
            }
        }
        return false;
    }

    @PluginMethod
    public void initialize(PluginCall call) {
        String rsaPublicKey = call.getString("rsaPublicKey", "");
        if (rsaPublicKey == null || rsaPublicKey.trim().isEmpty()) {
            call.reject("کلید عمومی مایکت (RSA) تنظیم نشده است.");
            return;
        }

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                if (helper != null && isReady) {
                    call.resolve();
                    return;
                }
                if (helper != null) {
                    try {
                        helper.dispose();
                    } catch (Exception ignored) {}
                    helper = null;
                    isReady = false;
                }

                helper = new IabHelper(activity, rsaPublicKey.trim());
                helper.startSetup(new IabHelper.OnIabSetupFinishedListener() {
                    @Override
                    public void onIabSetupFinished(IabResult result) {
                        if (!result.isSuccess()) {
                            isReady = false;
                            call.reject("اتصال به مایکت برقرار نشد: " + result.getMessage());
                            return;
                        }
                        isReady = true;
                        call.resolve();
                    }
                });
            } catch (Exception e) {
                isReady = false;
                call.reject("خطا در راه‌اندازی مایکت: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void purchaseProduct(PluginCall call) {
        String productId = call.getString("productId", "");
        String payload = call.getString("payload", "");

        if (productId == null || productId.trim().isEmpty()) {
            call.reject("شناسه محصول نامعتبر است.");
            return;
        }
        if (helper == null || !isReady) {
            call.reject("سرویس پرداخت مایکت هنوز آماده نشده است. لطفاً مطمئن شوید مایکت روی گوشی نصب است.");
            return;
        }
        if (purchaseInProgress) {
            call.reject("یک فرآیند خرید دیگر در حال انجام است.");
            return;
        }

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                purchaseInProgress = true;
                activeInstance = new WeakReference<>(this);
                helper.launchPurchaseFlow(
                    activity,
                    productId.trim(),
                    RC_REQUEST,
                    new IabHelper.OnIabPurchaseFinishedListener() {
                        @Override
                        public void onIabPurchaseFinished(IabResult result, Purchase purchase) {
                            purchaseInProgress = false;
                            if (result == null || result.isFailure()) {
                                int code = result != null ? result.getResponse() : -1;
                                String msg = result != null ? result.getMessage() : "خطای نامشخص";
                                if (code == IabHelper.BILLING_RESPONSE_RESULT_USER_CANCELED
                                        || code == IabHelper.IABHELPER_USER_CANCELLED) {
                                    call.reject("CANCELLED", "CANCELLED");
                                } else {
                                    call.reject("خطا در خرید مایکت: " + msg, String.valueOf(code));
                                }
                                return;
                            }

                            if (purchase == null) {
                                call.reject("اطلاعات رسید خرید از مایکت دریافت نشد.");
                                return;
                            }

                            String token = purchase.getToken();
                            if (token != null && !token.isEmpty()) {
                                purchaseCache.put(token, purchase);
                            }

                            JSObject res = new JSObject();
                            res.put("productId", purchase.getSku());
                            res.put("purchaseToken", token);
                            res.put("orderId", purchase.getOrderId());
                            res.put("payload", purchase.getDeveloperPayload());
                            res.put("originalJson", purchase.getOriginalJson());
                            res.put("signature", purchase.getSignature());
                            call.resolve(res);
                        }
                    },
                    payload != null ? payload : ""
                );
            } catch (Exception e) {
                purchaseInProgress = false;
                call.reject("خطا در شروع خرید مایکت: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void consumeProduct(PluginCall call) {
        String token = call.getString("token", "");
        if (token == null || token.trim().isEmpty()) {
            call.reject("توکن خرید نامعتبر است.");
            return;
        }
        if (helper == null || !isReady) {
            call.reject("سرویس پرداخت مایکت آماده نیست.");
            return;
        }

        Purchase purchase = purchaseCache.get(token.trim());
        if (purchase == null) {
            call.resolve();
            return;
        }

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                helper.consumeAsync(purchase, new IabHelper.OnConsumeFinishedListener() {
                    @Override
                    public void onConsumeFinished(Purchase consumedPurchase, IabResult result) {
                        if (result != null && result.isSuccess()) {
                            purchaseCache.remove(token.trim());
                            call.resolve();
                        } else {
                            String msg = result != null ? result.getMessage() : "خطای نامشخص";
                            call.reject("خطا در مصرف خرید مایکت: " + msg);
                        }
                    }
                });
            } catch (Exception e) {
                call.reject("خطا در مصرف خرید مایکت: " + e.getMessage());
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        if (helper != null) {
            try {
                helper.dispose();
            } catch (Exception ignored) {}
            helper = null;
            isReady = false;
        }
        purchaseCache.clear();
    }
}
