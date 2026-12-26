import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Copy,
  Download,
  FileSignature,
  HelpCircle,
  Landmark,
  Printer,
  Scale,
  Sparkles,
  Tag,
} from "lucide-react";
import {
  FORM_CATEGORIES,
  LEGAL_FORMS,
  LegalFormTemplate,
  getLegalFormBySlug,
} from "../data/legalForms";
import { getLegalGuideBySlug } from "../data/legalGuides";

interface LegalFormsPageProps {
  slug?: string | null;
  onNavigate: (path: string) => void;
  onStartAnalyze: () => void;
}

export const LegalFormsPage: React.FC<LegalFormsPageProps> = ({
  slug,
  onNavigate,
  onStartAnalyze,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>("همه");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const form: LegalFormTemplate | undefined = slug ? getLegalFormBySlug(slug) : undefined;

  const handleLinkClick = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  const formatPersianDate = (isoDate: string): string => {
    try {
      return new Intl.DateTimeFormat("fa-IR", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }).format(new Date(`${isoDate}T12:00:00Z`));
    } catch {
      return isoDate;
    }
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2500);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        setCopiedKey(key);
        setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2500);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const handleDownloadTxt = (text: string, fileSlug: string) => {
    const blob = new Blob(["\uFEFF" + text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileSlug}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (slug && !form) {
    return (
      <section
        className="w-full max-w-2xl mx-auto bg-white rounded-3xl border border-[#E5E2D9] p-8 sm:p-10 text-center space-y-4 shadow-xs"
        dir="rtl"
      >
        <span className="inline-block px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
          خطای ۴۰۴
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900">
          نمونه فرم مورد نظر یافت نشد
        </h1>
        <p className="text-sm text-[#5C5A55] leading-relaxed">
          نشانی واردشده وجود ندارد یا جابه‌جا شده است. می‌توانید از بانک کامل نمونه دادخواست‌ها و لوایح یا صفحه اصلی سامانه استفاده کنید.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <a
            href="/forms"
            onClick={(e) => handleLinkClick(e, "/forms")}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold"
          >
            مشاهده همه نمونه فرم‌ها
          </a>
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, "/")}
            className="px-5 py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-[#F3F1ED] border border-[#E5E2D9] text-slate-800 text-xs sm:text-sm font-bold"
          >
            بازگشت به صفحه اصلی
          </a>
        </div>
      </section>
    );
  }

  if (slug && form) {
    const relatedGuides = form.relatedGuideSlugs
      .map((s) => getLegalGuideBySlug(s))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
    const otherForms = LEGAL_FORMS.filter((f) => f.slug !== form.slug).slice(0, 4);

    return (
      <article className="w-full max-w-4xl mx-auto space-y-6" dir="rtl">
        {/* Breadcrumb */}
        <nav aria-label="مسیر راهنما" className="flex flex-wrap items-center gap-2 text-xs text-[#7A7874] print:hidden">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, "/")}
            className="hover:text-slate-900 font-semibold"
          >
            خانه
          </a>
          <span>/</span>
          <a
            href="/forms"
            onClick={(e) => handleLinkClick(e, "/forms")}
            className="hover:text-slate-900 font-semibold"
          >
            نمونه فرم‌ها و دادخواست‌ها
          </a>
          <span>/</span>
          <span className="text-[#3D3B38] font-bold">{form.title}</span>
        </nav>

        {/* Form Header */}
        <header className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-800 font-bold">
              {form.formType}
            </span>
            <span className="px-3 py-1 rounded-full bg-blue-50 border border-blue-100 text-blue-800 font-bold">
              {form.category}
            </span>
            <span className="inline-flex items-center gap-1 text-[#7A7874]">
              <Calendar className="w-3.5 h-3.5" />
              <span>
                به‌روزرسانی:{" "}
                <time dateTime={form.updatedAt}>{formatPersianDate(form.updatedAt)}</time>
              </span>
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
            {form.title}
          </h1>

          <p className="text-sm text-[#5C5A55] leading-relaxed">{form.summary}</p>

          <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] flex items-start gap-2.5 text-xs sm:text-sm text-slate-800">
            <Landmark className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-black">مرجع صالح ثبت و رسیدگی: </span>
              <span>{form.competentCourt}</span>
            </div>
          </div>
        </header>

        {/* Required Attachments & Warnings */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 print:hidden">
          <section className="bg-white rounded-3xl border border-[#E5E2D9] p-5 sm:p-6 shadow-xs space-y-3">
            <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-emerald-600" />
              <span>مدارک و پیوست‌های مورد نیاز</span>
            </h2>
            <ul className="space-y-2 text-xs sm:text-sm text-[#4A4844] leading-relaxed">
              {form.requiredAttachments.map((att) => (
                <li key={att} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{att}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="bg-amber-50/70 rounded-3xl border border-amber-200 p-5 sm:p-6 space-y-3">
            <h2 className="text-sm sm:text-base font-black text-amber-950 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              <span>نکات مهم و مهلت‌ها پیش از ثبت</span>
            </h2>
            <ul className="space-y-2 text-xs sm:text-sm text-amber-950/90 leading-relaxed">
              {form.importantNotes.map((note) => (
                <li key={note} className="flex items-start gap-2">
                  <span className="text-amber-700 font-black mt-0.5">•</span>
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Main Copyable Template */}
        <section className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EBE8E0]">
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                <FileSignature className="w-5 h-5 text-blue-700" />
                <span>متن آماده {form.formType}</span>
              </h2>
              <p className="text-xs text-[#7A7874] mt-0.5 print:hidden">
                بخش‌های داخل کروشه <span dir="ltr">[...]</span> را با مشخصات واقعی خود جایگزین کنید.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => handleCopy(form.templateText, "main")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                {copiedKey === "main" ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>کپی شد</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>کپی متن کامل</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTxt(form.templateText, form.slug)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF8F5] hover:bg-[#F3F1ED] border border-[#E5E2D9] text-slate-800 text-xs font-bold cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>دانلود TXT</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF8F5] hover:bg-[#F3F1ED] border border-[#E5E2D9] text-slate-800 text-xs font-bold cursor-pointer transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>چاپ / PDF</span>
              </button>
            </div>
          </div>

          <pre className="whitespace-pre-wrap break-words font-['Vazirmatn',sans-serif] text-xs sm:text-sm text-[#2C2A27] leading-loose bg-[#FAF8F5] border border-[#EBE8E0] rounded-2xl p-5 sm:p-6">
            {form.templateText}
          </pre>
        </section>

        {/* Optional Witness Form (e.g. for Ehsar Mahriyeh) */}
        {form.witnessTemplate && (
          <section className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EBE8E0]">
              <h2 className="text-base sm:text-lg font-black text-slate-900">
                {form.witnessTemplateTitle || "نمونه فرم استشهادیه شهود"}
              </h2>
              <button
                type="button"
                onClick={() => handleCopy(form.witnessTemplate!, "witness")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer self-start sm:self-center print:hidden"
              >
                {copiedKey === "witness" ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>کپی شد</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>کپی استشهادیه</span>
                  </>
                )}
              </button>
            </div>
            <pre className="whitespace-pre-wrap break-words font-['Vazirmatn',sans-serif] text-xs sm:text-sm text-[#2C2A27] leading-loose bg-[#FAF8F5] border border-[#EBE8E0] rounded-2xl p-5 sm:p-6">
              {form.witnessTemplate}
            </pre>
          </section>
        )}

        {/* Legal Basis & Disclaimer */}
        <section className="bg-slate-50 rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-2.5">
          <h2 className="text-xs sm:text-sm font-black text-slate-900 flex items-center gap-1.5">
            <Scale className="w-4 h-4 text-slate-700" />
            <span>مستندات قانونی این نمونه</span>
          </h2>
          <ul className="space-y-1 text-xs text-slate-700 leading-relaxed">
            {form.legalBasis.map((law) => (
              <li key={law}>• {law}</li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-500 pt-1 leading-relaxed">
            توجه حقوقی (ماده ۵۵ قانون وکالت): این نمونه فرم آموزشی بوده و به عنوان نقطه شروع تنظیم اوراق قضایی ارائه می‌شود. پیش از ثبت نهایی در دفاتر خدمات الکترونیک قضایی برای پرونده‌های مهم یا پرریسک، بازبینی آن توسط وکیل پایه یک دادگستری توصیه می‌شود.
          </p>
        </section>

        {/* Form FAQ */}
        {form.faqs.length > 0 && (
          <section
            id="form-faq"
            className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs space-y-4 scroll-mt-24 print:hidden"
          >
            <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#7A8C70]" />
              <span>سوالات پرتکرار درباره این فرم</span>
            </h2>
            <div className="space-y-3">
              {form.faqs.map((faq, idx) => (
                <details
                  key={faq.question}
                  open={idx === 0}
                  className="group rounded-2xl border border-[#E5E2D9] bg-[#FAF8F5] px-4 py-3.5 open:bg-white"
                >
                  <summary className="list-none flex items-center justify-between gap-3 cursor-pointer">
                    <h3 className="text-xs sm:text-sm font-black text-[#3D3B38]">{faq.question}</h3>
                    <ChevronDown className="w-4 h-4 text-[#7A7874] shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-2.5 pt-2.5 border-t border-[#EBE8E0] text-xs sm:text-sm text-[#5C5A55] leading-relaxed">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </section>
        )}

        {/* SEO Topic Tags */}
        {form.keywords.length > 0 && (
          <section className="bg-white rounded-3xl border border-[#E5E2D9] p-5 sm:p-6 shadow-xs space-y-3 print:hidden">
            <h2 className="text-xs sm:text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-[#7A8C70]" />
              <span>کلمات کلیدی و موضوعات مرتبط</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              {form.keywords.map((kw) => (
                <span
                  key={kw}
                  className="px-3 py-1 rounded-xl bg-[#FAF8F5] border border-[#EBE8E0] text-[11px] font-semibold text-[#5C5A55]"
                >
                  {kw}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Analyzer CTA */}
        <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 print:hidden">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-black">ابلاغیه‌ای دریافت کرده‌اید که نمی‌دانید کدام فرم مناسب است؟</h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              فایل PDF یا عکس ابلاغیه ثنا را بارگذاری کنید تا مهلت قانونی و اقدامات لازم در چند ثانیه مشخص شود.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartAnalyze}
            className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>تحلیل هوشمند ابلاغیه</span>
          </button>
        </div>

        {/* Related Guides */}
        {relatedGuides.length > 0 && (
          <section className="bg-white rounded-3xl border border-[#E5E2D9] p-6 shadow-xs space-y-4 print:hidden">
            <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-blue-700" />
              <span>مقالات آموزشی مرتبط</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {relatedGuides.map((guide) => (
                <a
                  key={guide.slug}
                  href={`/guides/${guide.slug}`}
                  onClick={(e) => handleLinkClick(e, `/guides/${guide.slug}`)}
                  className="p-4 rounded-2xl bg-[#FAF8F5] hover:bg-[#F3F1ED] border border-[#EBE8E0] transition-colors block space-y-1"
                >
                  <span className="text-[11px] font-bold text-blue-700">{guide.category}</span>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900">{guide.title}</h3>
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Other Forms */}
        <section className="bg-white rounded-3xl border border-[#E5E2D9] p-6 shadow-xs space-y-4 print:hidden">
          <h2 className="text-sm sm:text-base font-black text-slate-900">سایر نمونه دادخواست‌ها و فرم‌ها</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {otherForms.map((item) => (
              <a
                key={item.slug}
                href={`/forms/${item.slug}`}
                onClick={(e) => handleLinkClick(e, `/forms/${item.slug}`)}
                className="p-4 rounded-2xl bg-[#FAF8F5] hover:bg-[#F3F1ED] border border-[#EBE8E0] transition-colors block space-y-1"
              >
                <span className="text-[11px] font-bold text-indigo-700">{item.formType} · {item.category}</span>
                <h3 className="text-xs sm:text-sm font-black text-slate-900">{item.title}</h3>
              </a>
            ))}
          </div>
        </section>

        <div className="print:hidden">
          <a
            href="/forms"
            onClick={(e) => handleLinkClick(e, "/forms")}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-900"
          >
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به فهرست نمونه فرم‌ها و دادخواست‌ها</span>
          </a>
        </div>
      </article>
    );
  }

  // Forms Hub Page (/forms)
  const filteredForms =
    selectedCategory === "همه"
      ? LEGAL_FORMS
      : LEGAL_FORMS.filter((item) => item.category === selectedCategory);

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6" dir="rtl">
      <nav aria-label="مسیر راهنما" className="flex items-center gap-2 text-xs text-[#7A7874]">
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, "/")}
          className="hover:text-slate-900 font-semibold"
        >
          خانه
        </a>
        <span>/</span>
        <span className="text-[#3D3B38] font-bold">نمونه فرم‌ها و دادخواست‌های قضایی</span>
      </nav>

      <header className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-bold">
          <FileSignature className="w-3.5 h-3.5" />
          <span>بانک اوراق قضایی، قولنامه‌ها و قراردادهای کاری</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-black">
          نمونه فرم‌ها، دادخواست‌ها، قولنامه‌ها و قراردادهای آماده
        </h1>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
          نمونه‌های استاندارد و قابل ویرایش دادخواست، لایحه، اظهارنامه و شکواییه (اعسار مهریه، واخواهی، واریز اشتباهی، مسدودی حساب فتا، چک صیادی، تأمین خواسته و تأمین دلیل) به همراه قولنامه خودرو و ملک، اجاره‌نامه، قرارداد کار، شراکت و فریلنسری با مستندات قانونی و سوالات پرتکرار.
        </p>
      </header>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {["همه", ...FORM_CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
              selectedCategory === cat
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-[#E5E2D9] hover:border-slate-400"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Forms Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredForms.map((item) => (
          <a
            key={item.slug}
            href={`/forms/${item.slug}`}
            onClick={(e) => handleLinkClick(e, `/forms/${item.slug}`)}
            className="bg-white rounded-3xl border border-[#E5E2D9] hover:border-[#7A8C70] p-5 sm:p-6 shadow-xs transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 font-bold border border-indigo-100">
                  {item.formType}
                </span>
                <span className="text-[#7A7874] font-semibold">{item.category}</span>
              </div>
              <h2 className="text-base font-black text-slate-900 leading-snug">{item.title}</h2>
              <p className="text-xs text-[#6B6862] leading-relaxed">{item.summary}</p>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-[#EBE8E0] text-xs font-bold text-[#5A6D52]">
              <span>مشاهده، کپی و چاپ فرم</span>
              <span>←</span>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
};
