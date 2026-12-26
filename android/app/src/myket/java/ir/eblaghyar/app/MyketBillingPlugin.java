package ir.eblaghyar.app;

import android.app.Activity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import ir.myket.billingclient.IabHelper;
import ir.myket.billingclient.util.IabResult;
import ir.myket.billingclient.util.Purchase;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@CapacitorPlugin(name = "MyketBilling")
public class MyketBillingPlugin extends Plugin {
    private static final String ITEM_TYPE_INAPP = "inapp";
    private static final int BILLING_RESPONSE_RESULT_USER_CANCELED = 1;
    private static final int IABHELPER_USER_CANCELLED = -1005;

    private IabHelper helper;
    private boolean isReady = false;
    private boolean purchaseInProgress = false;
    private final Map<String, Purchase> purchaseCache = new ConcurrentHashMap<>();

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
                helper.enableDebugLogging(true, "MyketBilling");
                helper.startSetup(new IabHelper.OnIabSetupFinishedListener() {
                    @Override
                    public void onIabSetupFinished(IabResult result) {
                        if (!result.isSuccess()) {
                            isReady = false;
                            String detail = result.getMessage() + " (code=" + result.getResponse() + ", pkg=" + activity.getPackageName() + ")";
                            call.reject("اتصال به مایکت برقرار نشد: " + detail, String.valueOf(result.getResponse()));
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

        final String cleanSku = productId.trim();
        final String cleanPayload = payload != null ? payload.trim() : "";
        final String pkgName = activity.getPackageName();

        activity.runOnUiThread(() -> {
            try {
                purchaseInProgress = true;
                helper.launchPurchaseFlow(
                    activity,
                    cleanSku,
                    ITEM_TYPE_INAPP,
                    new IabHelper.OnIabPurchaseFinishedListener() {
                        @Override
                        public void onIabPurchaseFinished(IabResult result, Purchase purchase) {
                            purchaseInProgress = false;
                            if (result == null || result.isFailure()) {
                                int code = result != null ? result.getResponse() : -1;
                                String msg = result != null ? result.getMessage() : "خطای نامشخص";
                                if (code == BILLING_RESPONSE_RESULT_USER_CANCELED
                                        || code == IABHELPER_USER_CANCELLED) {
                                    call.reject("CANCELLED", "CANCELLED");
                                } else if (code == 7) {
                                    call.reject(
                                        "این بسته قبلاً در مایکت خریداری شده و هنوز مصرف نشده است. (code=7, sku=" + cleanSku + ", pkg=" + pkgName + ")",
                                        "ITEM_ALREADY_OWNED"
                                    );
                                } else {
                                    call.reject(
                                        "خطا در خرید مایکت: " + msg + " [code=" + code + ", sku=" + cleanSku + ", pkg=" + pkgName + "]",
                                        String.valueOf(code)
                                    );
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
                    cleanPayload
                );
            } catch (Exception e) {
                purchaseInProgress = false;
                call.reject("خطا در شروع خرید مایکت: " + e.getMessage() + " [sku=" + cleanSku + ", pkg=" + pkgName + "]");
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
