import React, { useEffect, useState } from "react";
import {
  FileCheck2,
  Layers,
  Sparkles,
  Clock,
  MessageSquareText,
  FileSignature,
  ShieldCheck,
  CreditCard,
  Mail,
  CheckCircle2,
  ArrowLeft,
  Loader2,
  LogIn,
  AlertCircle,
} from "lucide-react";
import {
  DEFAULT_WEB_PRODUCTS,
  WebProductKey,
  WebProductsMap,
  WebUserProfile,
  fetchWebProducts,
  getStoredWebSession,
  requestWebPayment,
  saveLastPendingWebOrderId,
} from "../services/webAuth";

interface WebCatalogSectionProps {
  deviceId: string;
  webUser: WebUserProfile | null;
  hasSingleEntitlement: boolean;
  onRequireAuth: (product: WebProductKey) => void;
  onOpenPrivacy: () => void;
}

const toPersianDigits = (value: string | number): string => {
  const persian = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return String(value).replace(/\d/g, (d) => persian[parseInt(d, 10)]);
};

const formatRialsAsToman = (rials: number): string => {
  const toman = Math.round(rials / 10);
  return toPersianDigits(toman.toLocaleString("en-US"));
};

const formatRials = (rials: number): string => {
  return toPersianDigits(rials.toLocaleString("en-US"));
};

export const WebCatalogSection: React.FC<WebCatalogSectionProps> = ({
  deviceId,
  webUser,
  hasSingleEntitlement,
  onRequireAuth,
  onOpenPrivacy,
}) => {
  const [products, setProducts] = useState<WebProductsMap>(DEFAULT_WEB_PRODUCTS);
  const [loadingProduct, setLoadingProduct] = useState<WebProductKey | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchWebProducts().then((fetched) => {
      if (!cancelled && fetched) {
        setProducts(fetched);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleBuy = async (product: WebProductKey) => {
    setErrorMsg(null);

    if (product === "pack_5" || product === "pack_10" || product === "annual") {
      const session = getStoredWebSession();
      if (!webUser || !session?.access_token) {
        onRequireAuth(product);
        return;
      }
    }

    if (product === "single" && !deviceId) {
      setErrorMsg("شناسه مرورگر هنوز آماده نیست. لطفاً چند لحظه صبر کنید یا صفحه را نوسازی نمایید.");
      return;
    }

    setLoadingProduct(product);
    try {
      const res = await requestWebPayment(product, deviceId);
      if (res.order_id) {
        saveLastPendingWebOrderId(res.order_id);
      }
      window.location.href = res.paymentUrl;
    } catch (err: any) {
      if (err?.code === "AUTH_REQUIRED") {
        setLoadingProduct(null);
        onRequireAuth(product);
        return;
      }
      setErrorMsg(err?.message || "خطا در اتصال به درگاه پرداخت زرین‌پال. لطفاً دوباره تلاش کنید.");
      setLoadingProduct(null);
    }
  };

  return (
    <section
      id="services-pricing"
      aria-labelledby="services-pricing-heading"
      className="w-full max-w-4xl mx-auto mt-10 space-y-8"
      dir="rtl"
    >
      {/* بخش ۱: معرفی خدمات قابل ارائه */}
      <div className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs">
        <div className="mb-6 text-right">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-100 text-blue-800 text-xs font-bold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>خدمات آنلاین سامانه ابلاغ‌یار</span>
          </span>
          <h2 id="services-pricing-heading" className="text-lg sm:text-xl font-black text-[#3D3B38]">
            خدمات هوشمند تحلیل ابلاغیه قضایی ثنا
          </h2>
          <p className="text-xs sm:text-sm text-[#7A7874] mt-1 leading-relaxed">
            تمامی خدمات به صورت برخط (آنلاین) و آنی پس از بارگذاری فایل PDF، تصویر یا متن ابلاغیه در اختیار شما قرار می‌گیرد.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-900 text-blue-300 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#3D3B38]">ساده‌سازی و ترجمه حقوقی ابلاغیه</h3>
              <p className="text-xs text-[#6B6862] mt-1 leading-relaxed">
                تشخیص نقش دقیق شما (شاکی، متهم، خواهان یا خوانده)، موضوع پرونده و مرجع صادرکننده به زبان ساده و قابل فهم.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#3D3B38]">استخراج مواعد قانونی و تاریخ حضور</h3>
              <p className="text-xs text-[#6B6862] mt-1 leading-relaxed">
                محاسبه دقیق مهلت‌های قانونی اعتراض، واخواهی، تجدیدنظر و زمان حضور در جلسه دادگاه یا اجرای احکام.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <MessageSquareText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#3D3B38]">پرسش‌وپاسخ اختصاصی پرونده (۲۴ ساعته)</h3>
              <p className="text-xs text-[#6B6862] mt-1 leading-relaxed">
                پس از هر تحلیل، تا ۲۴ ساعت می‌توانید سوالات تکمیلی خود را درباره همان ابلاغیه در بخش گفتگو مطرح کنید.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <FileSignature className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#3D3B38]">تنظیم پیش‌نویس لایحه دفاعیه</h3>
              <p className="text-xs text-[#6B6862] mt-1 leading-relaxed">
                آماده‌سازی پیش‌نویس ساختاریافته لایحه متناسب با مفاد ابلاغیه جهت بررسی، تکمیل و استفاده در پرونده.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* بخش ۲: تعرفه‌ها و بسته‌های خدمات با قیمت شفاف */}
      <div className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-[#3D3B38]">
              تعرفه‌ها و بسته‌های خرید تحلیل ابلاغیه
            </h2>
            <p className="text-xs sm:text-sm text-[#7A7874] mt-1">
              قیمت‌های مصوب سرویس برحسب تومان (و معادل ریالی در درگاه پرداخت) — بدون هزینه پنهان
            </p>
          </div>
          {hasSingleEntitlement && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold shrink-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>۱ تحلیل تکی آماده استفاده دارید</span>
            </span>
          )}
        </div>

        {errorMsg && (
          <div className="mb-5 p-3.5 bg-[#FAF0ED] border border-[#E9C8BC] rounded-2xl text-[#8B4513] text-xs sm:text-sm font-bold flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#8B4513]" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* طرح ۱: تحلیل تکی */}
          <div className="p-5 rounded-2xl border border-[#E5E2D9] bg-[#FAF8F5] flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2.5 mb-3">
                <div className="w-9 h-9 rounded-xl bg-slate-900 text-blue-300 flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-[#3D3B38] text-sm">
                    تحلیل تکی ابلاغیه
                  </h3>
                  <p className="text-[11px] text-[#7A7874]">
                    بدون نیاز به ثبت‌نام · ۱ نوبت تحلیل کامل
                  </p>
                </div>
              </div>

              <ul className="space-y-1.5 text-xs text-[#5E5B55] mb-4">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>۱ تحلیل کامل فایل PDF، تصویر یا متن</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>استخراج مواعد قانونی و اقدامات فوری</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>پرسش‌وپاسخ و پیش‌نویس لایحه (۲۴ ساعت)</span>
                </li>
              </ul>

              <div className="mb-4 pt-3 border-t border-[#E5E2D9] flex items-baseline justify-between">
                <span className="text-lg font-black text-slate-900 tabular-nums">
                  {formatRialsAsToman(products.single.amountRials)}{" "}
                  <span className="text-xs font-bold text-[#7A7874]">تومان</span>
                </span>
                <span className="text-[11px] text-[#7A7874] tabular-nums">
                  ({formatRials(products.single.amountRials)} ریال)
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={loadingProduct !== null}
              onClick={() => handleBuy("single")}
              className="w-full py-2.5 px-3 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {loadingProduct === "single" ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>در حال اتصال به درگاه...</span>
                </>
              ) : (
                <>
                  <span>خرید تحلیل تکی</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>

          {/* طرح ۲: بسته ۵ عددی */}
          <div className="p-5 rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/75 to-blue-50/60 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-black text-indigo-950 text-sm">
                      بسته ۵ عددی تحلیل
                    </h3>
                    <p className="text-[11px] text-indigo-800/80">
                      {toPersianDigits(products.pack_5.credits)} اعتبار تحلیل · بدون انقضا
                    </p>
                  </div>
                </div>
              </div>

              <ul className="space-y-1.5 text-xs text-indigo-950/85 mb-4">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>۵ اعتبار تحلیل کامل + ابزار لایحه و گفتگو</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>ذخیره همیشگی در حساب کاربری و همگام بین دستگاه‌ها</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>هر تحلیل حدود ۴۷,۸۰۰ تومان (به‌صرفه‌تر از تکی)</span>
                </li>
              </ul>

              <div className="mb-4 pt-3 border-t border-indigo-200/80 flex items-baseline justify-between">
                <span className="text-lg font-black text-indigo-950 tabular-nums">
                  {formatRialsAsToman(products.pack_5.amountRials)}{" "}
                  <span className="text-xs font-bold text-indigo-800">تومان</span>
                </span>
                <span className="text-[11px] text-indigo-800/80 tabular-nums">
                  ({formatRials(products.pack_5.amountRials)} ریال)
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={loadingProduct !== null}
              onClick={() => handleBuy("pack_5")}
              className="w-full py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {loadingProduct === "pack_5" ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>در حال اتصال به درگاه...</span>
                </>
              ) : !webUser ? (
                <>
                  <LogIn className="w-3.5 h-3.5" />
                  <span>ورود و خرید بسته ۵ تایی</span>
                </>
              ) : (
                <>
                  <span>خرید بسته ۵ عددی</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>

          {/* طرح ۳: بسته ۱۰ عددی */}
          <div className="p-5 rounded-2xl border border-amber-300 bg-gradient-to-br from-amber-50/80 to-yellow-50/60 flex flex-col justify-between relative">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-black text-amber-950 text-sm">
                      بسته ۱۰ عددی تحلیل
                    </h3>
                    <p className="text-[11px] text-amber-800/80">
                      {toPersianDigits(products.pack_10.credits)} اعتبار تحلیل · اقتصادی‌ترین
                    </p>
                  </div>
                </div>
              </div>

              <ul className="space-y-1.5 text-xs text-amber-950/85 mb-4">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>۱۰ اعتبار تحلیل کامل بدون تاریخ انقضا</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>مناسب پیگیری چند پرونده و نگهداری تاریخچه ابلاغیه‌ها</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>هر تحلیل حدود ۳۶,۹۰۰ تومان (۴۶٪ تخفیف)</span>
                </li>
              </ul>

              <div className="mb-4 pt-3 border-t border-amber-200/80 flex items-baseline justify-between">
                <span className="text-lg font-black text-amber-950 tabular-nums">
                  {formatRialsAsToman(products.pack_10.amountRials)}{" "}
                  <span className="text-xs font-bold text-amber-800">تومان</span>
                </span>
                <span className="text-[11px] text-amber-800/80 tabular-nums">
                  ({formatRials(products.pack_10.amountRials)} ریال)
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={loadingProduct !== null}
              onClick={() => handleBuy("pack_10")}
              className="w-full py-2.5 px-3 bg-amber-600 hover:bg-amber-700 disabled:bg-amber-300 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {loadingProduct === "pack_10" ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>در حال اتصال به درگاه...</span>
                </>
              ) : !webUser ? (
                <>
                  <LogIn className="w-3.5 h-3.5" />
                  <span>ورود و خرید بسته ۱۰ تایی</span>
                </>
              ) : (
                <>
                  <span>خرید بسته ۱۰ عددی</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>

        {/* بخش ۳: نحوه تحویل خدمات، ضمانت بازگشت اعتبار و پشتیبانی */}
        <div className="mt-6 pt-5 border-t border-[#EBE8E0] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] flex items-start gap-2.5">
            <CreditCard className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#3D3B38]">تحویل آنی و خودکار سرویس</p>
              <p className="text-[11px] text-[#6B6862] mt-0.5 leading-relaxed">
                بلافاصله پس از پرداخت موفق در درگاه زرین‌پال، اعتبار یا مجوز تحلیل شما به صورت آنی فعال می‌شود.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#3D3B38]">ضمانت بازگشت اعتبار</p>
              <p className="text-[11px] text-[#6B6862] mt-0.5 leading-relaxed">
                در صورت خطای فنی پردازش یا نامرتبط بودن سند، اعتبار تحلیل به‌صورت خودکار به حساب شما برمی‌گردد.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] flex items-start gap-2.5">
            <Mail className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#3D3B38]">پشتیبانی و قوانین خرید</p>
              <p className="text-[11px] text-[#6B6862] mt-0.5 leading-relaxed">
                ایمیل پشتیبانی:{" "}
                <a href="mailto:info@tahlil-yar.ir" dir="ltr" className="font-bold text-blue-700 hover:underline">
                  info@tahlil-yar.ir
                </a>
                {" · "}
                <button
                  type="button"
                  onClick={onOpenPrivacy}
                  className="font-bold text-[#5A6D52] hover:underline cursor-pointer"
                >
                  مشاهده قوانین و مقررات
                </button>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
