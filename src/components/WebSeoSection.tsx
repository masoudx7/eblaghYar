import React from "react";
import {
  FileSearch,
  ShieldCheck,
  Clock,
  HelpCircle,
  Scale,
  ChevronDown,
  FileWarning,
  Gavel,
  BookOpenCheck,
  BookOpen,
  ArrowLeft,
  FileSignature,
} from "lucide-react";
import { LEGAL_GUIDES } from "../data/legalGuides";
import { LEGAL_FORMS } from "../data/legalForms";

interface WebSeoSectionProps {
  onNavigateGuide?: (path: string) => void;
}

const NOTICE_TYPES = [
  {
    title: "احضاریه دادسرا و بازپرسی",
    desc: "تشخیص علت احضار (متهم، شاکی یا مطلع)، مهلت حضور و عواقب عدم مراجعه یا صدور قرار جلب.",
  },
  {
    title: "اخطاریه جلسه دادگاه حقوقی و کیفری",
    desc: "استخراج تاریخ و ساعت دقیق رسیدگی، شماره شعبه، مدارک لازم و نکات حضور یا لایحه.",
  },
  {
    title: "ابلاغ رأی بدوی، غیابی و تجدیدنظر",
    desc: "تبیین نتیجه حکم یا قرار صادرشده و محاسبه دقیق مهلت ۲۰ روزه واخواهی یا تجدیدنظرخواهی.",
  },
  {
    title: "اجراییه و قرار تأمین خواسته",
    desc: "شفاف‌سازی بدهی، مهلت ۱۰ روزه اجرای حکم، ریسک توقیف اموال یا مسدودی حساب بانکی.",
  },
  {
    title: "ابلاغیه شورای حل اختلاف",
    desc: "بررسی دعوت به صلح و سازش، موعد جلسه شورا و نحوه پیگیری پرونده‌های مالی و اختلافی.",
  },
  {
    title: "ابلاغیه دیوان عدالت اداری",
    desc: "تحلیل مهلت تبادل لایحه و پاسخ به شکایات اداری و استخدامی در سامانه‌های قضایی.",
  },
];

const FAQ_ITEMS = [
  {
    question: "ابلاغ‌یار چه نوع ابلاغیه‌هایی را تحلیل می‌کند؟",
    answer:
      "ابلاغ‌یار تمامی ابلاغیه‌های قضایی سامانه ثنا و عدل ایران شامل احضاریه دادسرا و بازپرسی، اخطاریه جلسه دادگاه حقوقی و کیفری، ابلاغ رأی بدوی و غیابی، اجراییه، قرار تأمین خواسته، ابلاغیه شورای حل اختلاف و دیوان عدالت اداری را در قالب PDF، تصویر یا متن پیامک تحلیل می‌کند.",
  },
  {
    question: "چگونه فایل ابلاغیه را از سامانه ثنا برای تحلیل آماده کنم؟",
    answer:
      "پس از دریافت پیامک ابلاغیه، وارد سامانه ثنا (adliran.ir) شوید، فایل PDF ابلاغیه را دریافت کرده و مستقیماً در کادر بارگذاری بالای صفحه انتخاب کنید. همچنین می‌توانید از صفحه ابلاغیه اسکرین‌شات یا عکس واضح بگیرید یا متن آن را در تب «کپی و درج متن ابلاغیه» جای‌گذاری نمایید.",
  },
  {
    question: "آیا فایل ابلاغیه و اطلاعات شخصی من روی سرور ذخیره می‌شود؟",
    answer:
      "خیر. فایل‌های PDF و تصاویر آپلودشده بلافاصله پس از پردازش از حافظه سرور آزاد می‌شوند و فایل خام ذخیره نمی‌گردد. همچنین در تب متن، سپر محرمانگی پیش از ارسال، کد ملی و شماره تلفن همراه را به‌صورت خودکار پنهان می‌کند.",
  },
  {
    question: "آیا مهلت‌های قانونی مثل واخواهی و تجدیدنظر به‌صورت دقیق استخراج می‌شوند؟",
    answer:
      "بله. سامانه با بررسی تاریخ ابلاغ، نوع قرار یا رأی و ضوابط قانون آیین دادرسی مدنی و کیفری (از جمله عدم احتساب روز ابلاغ و روز اقدام)، مهلت‌های قانونی حضور، واخواهی یا تجدیدنظرخواهی را استخراج و توضیح می‌دهد.",
  },
  {
    question: "آیا تحلیل ابلاغ‌یار جایگزین وکیل دادگستری است؟",
    answer:
      "خیر. مطابق ماده ۵۵ قانون وکالت، ابلاغ‌یار یک ابزار فناوری حقوقی (LegalTech) جهت ارتقای سواد حقوقی و درک ساده مفاد ابلاغیه‌هاست و برای تصمیم‌گیری نهایی یا دفاع در پرونده‌های مهم، مشورت با وکیل پایه یک دادگستری توصیه می‌شود.",
  },
];

export const WebSeoSection: React.FC<WebSeoSectionProps> = ({ onNavigateGuide }) => {
  const handleGuideLink = (e: React.MouseEvent, path: string) => {
    if (onNavigateGuide) {
      e.preventDefault();
      onNavigateGuide(path);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto mt-10 space-y-8" dir="rtl">
      {/* بخش راهنمای ۳ مرحله‌ای تحلیل ابلاغیه ثنا (HowTo) */}
      <section
        id="how-it-works"
        aria-labelledby="how-it-works-heading"
        className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs"
      >
        <div className="mb-6">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold mb-2">
            <BookOpenCheck className="w-3.5 h-3.5 text-emerald-700" />
            <span>راهنمای سریع استفاده</span>
          </span>
          <h2 id="how-it-works-heading" className="text-lg sm:text-xl font-black text-[#3D3B38]">
            چگونه ابلاغیه قضایی ثنا را در ۳ مرحله تحلیل کنیم؟
          </h2>
          <p className="text-xs sm:text-sm text-[#7A7874] mt-1 leading-relaxed">
            بدون نیاز به دانش تخصصی حقوقی، مفاد ابلاغیه‌های عدل ایران را به زبان ساده بخوانید و از زمان قانونی اقدام مطلع شوید.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <article className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0]">
            <div className="flex items-center gap-2.5 mb-2">
              <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-black flex items-center justify-center shrink-0">
                ۱
              </span>
              <h3 className="text-sm font-black text-[#3D3B38]">دریافت ابلاغیه از ثنا</h3>
            </div>
            <p className="text-xs text-[#6B6862] leading-relaxed">
              فایل PDF ابلاغیه را از سامانه ثنا یا عدل ایران دانلود کنید یا از برگه و پیامک ابلاغیه اسکرین‌شات واضح بگیرید.
            </p>
          </article>

          <article className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0]">
            <div className="flex items-center gap-2.5 mb-2">
              <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-black flex items-center justify-center shrink-0">
                ۲
              </span>
              <h3 className="text-sm font-black text-[#3D3B38]">بارگذاری ایمن و محرمانه</h3>
            </div>
            <p className="text-xs text-[#6B6862] leading-relaxed">
              فایل یا متن را در کادر بالا قرار دهید. سپر محرمانگی به‌طور خودکار کدملی و شماره تماس را پیش از ارسال فیلتر می‌کند.
            </p>
          </article>

          <article className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0]">
            <div className="flex items-center gap-2.5 mb-2">
              <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-black flex items-center justify-center shrink-0">
                ۳
              </span>
              <h3 className="text-sm font-black text-[#3D3B38]">دریافت تحلیل و مهلت اقدام</h3>
            </div>
            <p className="text-xs text-[#6B6862] leading-relaxed">
              در چند ثانیه نقش شما در پرونده، آخرین مهلت واخواهی یا حضور، مرجع مراجعه و گام‌های اجرایی نمایش داده می‌شود.
            </p>
          </article>
        </div>
      </section>

      {/* بخش انواع ابلاغیه‌های پشتیبانی‌شده */}
      <section
        id="supported-notices"
        aria-labelledby="supported-notices-heading"
        className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs"
      >
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-1.5">
            <Gavel className="w-5 h-5 text-slate-800 shrink-0" />
            <h2 id="supported-notices-heading" className="text-lg sm:text-xl font-black text-[#3D3B38]">
              پشتیبانی از انواع ابلاغیه‌های دادگستری و سامانه ثنا
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#7A7874] leading-relaxed">
            سامانه ابلاغ‌یار بر پایه قوانین آیین دادرسی مدنی، آیین دادرسی کیفری و مقررات ابلاغ الکترونیک قضایی طراحی شده است.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {NOTICE_TYPES.map((item) => (
            <article
              key={item.title}
              className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] space-y-1.5"
            >
              <h3 className="text-sm font-black text-[#3D3B38] flex items-center gap-1.5">
                <FileSearch className="w-4 h-4 text-[#7A8C70] shrink-0" />
                <span>{item.title}</span>
              </h3>
              <p className="text-xs text-[#6B6862] leading-relaxed">{item.desc}</p>
            </article>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-2 text-slate-700">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>عدم ذخیره دائم فایل PDF و تصویر</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-2 text-slate-700">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>استخراج دقیق مواعد و تاریخ حضور</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-2 text-slate-700">
            <FileWarning className="w-4 h-4 text-blue-600 shrink-0" />
            <span>توضیح ریسک‌ها و پیش‌نویس لایحه</span>
          </div>
        </div>
      </section>

      {/* بخش سوالات متداول (FAQ) منطبق با FAQPage Schema */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs"
      >
        <div className="mb-5">
          <div className="flex items-center gap-2 mb-1">
            <HelpCircle className="w-5 h-5 text-[#7A8C70] shrink-0" />
            <h2 id="faq-heading" className="text-lg sm:text-xl font-black text-[#3D3B38]">
              سوالات متداول درباره تحلیل ابلاغیه قضایی
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#7A7874]">
            پاسخ پرسش‌های رایج کاربران درباره سامانه تحلیل‌یار / ابلاغ‌یار، امنیت اسناد و محاسبه مهلت‌های قانونی
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((faq, idx) => (
            <details
              key={faq.question}
              open={idx === 0}
              className="group rounded-2xl border border-[#E5E2D9] bg-[#FAF8F5] px-4 py-3.5 open:bg-white transition-colors"
            >
              <summary className="list-none flex items-center justify-between gap-3 cursor-pointer select-none">
                <h3 className="text-xs sm:text-sm font-black text-[#3D3B38] leading-snug">
                  {faq.question}
                </h3>
                <ChevronDown className="w-4 h-4 text-[#7A7874] shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2.5 pt-2.5 border-t border-[#EBE8E0] text-xs sm:text-sm text-[#5C5A55] leading-relaxed">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>

        <div className="mt-5 pt-4 border-t border-[#EBE8E0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7A7874]">
          <span className="flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5 text-[#7A8C70]" />
            <span>پلتفرم فناوری حقوقی ابلاغ‌یار — منطبق بر آیین دادرسی ایران</span>
          </span>
          <a href="#services-pricing" className="font-bold text-slate-700 hover:text-slate-900 underline underline-offset-4">
            مشاهده تعرفه‌ها و بسته‌ها
          </a>
        </div>
      </section>

      {/* بخش مقالات و دانشنامه قوانین حقوقی */}
      <section
        id="legal-guides"
        aria-labelledby="legal-guides-heading"
        className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-800 text-xs font-bold mb-2">
              <BookOpen className="w-3.5 h-3.5 text-indigo-700" />
              <span>دانشنامه و مقالات حقوقی</span>
            </span>
            <h2 id="legal-guides-heading" className="text-lg sm:text-xl font-black text-[#3D3B38]">
              راهنمای تخصصی قوانین آیین دادرسی و ابلاغیه ثنا
            </h2>
            <p className="text-xs sm:text-sm text-[#7A7874] mt-1">
              آشنایی دقیق با مواعد واخواهی، تجدیدنظر، احضاریه‌های دادسرا و اجرای احکام مدنی
            </p>
          </div>
          <a
            href="/guides"
            onClick={(e) => handleGuideLink(e, "/guides")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 self-start sm:self-center"
          >
            <span>همه مقالات حقوقی</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {LEGAL_GUIDES.map((guide) => (
            <a
              key={guide.slug}
              href={`/guides/${guide.slug}`}
              onClick={(e) => handleGuideLink(e, `/guides/${guide.slug}`)}
              className="p-4 rounded-2xl bg-[#FAF8F5] hover:bg-[#F3F1ED] border border-[#EBE8E0] hover:border-[#7A8C70] transition-all flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-blue-700">{guide.category}</span>
                  <span className="text-[#7A7874]">{guide.readingTime}</span>
                </div>
                <h3 className="text-sm font-black text-[#3D3B38] leading-snug">
                  {guide.title}
                </h3>
                <p className="text-xs text-[#6B6862] leading-relaxed line-clamp-2">
                  {guide.summary}
                </p>
              </div>
              <span className="text-[11px] font-bold text-[#5A6D52] inline-flex items-center gap-1">
                <span>مطالعه مقاله و مستندات قانونی</span>
                <ArrowLeft className="w-3 h-3" />
              </span>
            </a>
          ))}
        </div>
      </section>

      {/* بخش بانک نمونه فرم‌ها و دادخواست‌های آماده */}
      <section
        id="legal-forms"
        aria-labelledby="legal-forms-heading"
        className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold mb-2">
              <FileSignature className="w-3.5 h-3.5 text-amber-700" />
              <span>نمونه اوراق قضایی آماده</span>
            </span>
            <h2 id="legal-forms-heading" className="text-lg sm:text-xl font-black text-[#3D3B38]">
              بانک نمونه دادخواست، قولنامه و قراردادهای کاری
            </h2>
            <p className="text-xs sm:text-sm text-[#7A7874] mt-1">
              اعسار مهریه، واخواهی، واریز اشتباهی، رفع مسدودی فتا، چک صیادی، قولنامه خودرو و ملک، اجاره‌نامه، قرارداد کار، شراکت و فریلنسری
            </p>
          </div>
          <a
            href="/forms"
            onClick={(e) => handleGuideLink(e, "/forms")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shrink-0 self-start sm:self-center"
          >
            <span>همه نمونه فرم‌ها</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {LEGAL_FORMS.map((item) => (
            <a
              key={item.slug}
              href={`/forms/${item.slug}`}
              onClick={(e) => handleGuideLink(e, `/forms/${item.slug}`)}
              className="p-4 rounded-2xl bg-[#FAF8F5] hover:bg-[#F3F1ED] border border-[#EBE8E0] hover:border-[#7A8C70] transition-all flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-indigo-700">{item.formType}</span>
                  <span className="text-[#7A7874]">{item.category}</span>
                </div>
                <h3 className="text-sm font-black text-[#3D3B38] leading-snug">
                  {item.title}
                </h3>
                <p className="text-xs text-[#6B6862] leading-relaxed line-clamp-2">
                  {item.summary}
                </p>
              </div>
              <span className="text-[11px] font-bold text-[#5A6D52] inline-flex items-center gap-1">
                <span>مشاهده، کپی و چاپ فرم</span>
                <ArrowLeft className="w-3 h-3" />
              </span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
};
