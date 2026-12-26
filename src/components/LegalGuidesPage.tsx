import React from "react";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  HelpCircle,
  Scale,
  Sparkles,
} from "lucide-react";
import { LEGAL_GUIDES, LegalGuideArticle, getLegalGuideBySlug } from "../data/legalGuides";

interface LegalGuidesPageProps {
  slug?: string | null;
  onNavigate: (path: string) => void;
  onStartAnalyze: () => void;
}

export const LegalGuidesPage: React.FC<LegalGuidesPageProps> = ({
  slug,
  onNavigate,
  onStartAnalyze,
}) => {
  const article: LegalGuideArticle | undefined = slug ? getLegalGuideBySlug(slug) : undefined;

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

  if (slug && !article) {
    return (
      <section className="w-full max-w-2xl mx-auto bg-white rounded-3xl border border-[#E5E2D9] p-8 sm:p-10 text-center space-y-4 shadow-xs" dir="rtl">
        <span className="inline-block px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
          خطای ۴۰۴
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900">
          مقاله مورد نظر یافت نشد
        </h1>
        <p className="text-sm text-[#5C5A55] leading-relaxed">
          نشانی واردشده وجود ندارد یا جابه‌جا شده است. می‌توانید از فهرست کامل مقالات حقوقی یا صفحه اصلی سامانه استفاده کنید.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <a
            href="/guides"
            onClick={(e) => handleLinkClick(e, "/guides")}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold"
          >
            مشاهده همه مقالات حقوقی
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

  if (slug && article) {
    const related = article.relatedSlugs
      .map((s) => getLegalGuideBySlug(s))
      .filter((item): item is LegalGuideArticle => Boolean(item));

    return (
      <article className="w-full max-w-4xl mx-auto space-y-6" dir="rtl">
        {/* Breadcrumb */}
        <nav aria-label="مسیر راهنما" className="flex flex-wrap items-center gap-2 text-xs text-[#7A7874]">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, "/")}
            className="hover:text-slate-900 font-semibold"
          >
            خانه
          </a>
          <span>/</span>
          <a
            href="/guides"
            onClick={(e) => handleLinkClick(e, "/guides")}
            className="hover:text-slate-900 font-semibold"
          >
            مقالات و قوانین حقوقی
          </a>
          <span>/</span>
          <span className="text-[#3D3B38] font-bold">{article.title}</span>
        </nav>

        {/* Article Header */}
        <header className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-3 py-1 rounded-full bg-blue-50 border border-blue-100 text-blue-800 font-bold">
              {article.category}
            </span>
            <span className="inline-flex items-center gap-1 text-[#7A7874]">
              <Clock className="w-3.5 h-3.5" />
              <span>{article.readingTime}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[#7A7874]">
              <Calendar className="w-3.5 h-3.5" />
              <span>
                به‌روزرسانی:{" "}
                <time dateTime={article.updatedAt}>{formatPersianDate(article.updatedAt)}</time>
              </span>
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
            {article.title}
          </h1>

          <p className="text-sm text-[#5C5A55] leading-relaxed">{article.summary}</p>

          {/* Key Takeaways */}
          <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] space-y-2">
            <h2 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>نکات کلیدی این راهنما</span>
            </h2>
            <ul className="space-y-1.5 text-xs text-[#4A4844] leading-relaxed">
              {article.keyTakeaways.map((point) => (
                <li key={point} className="flex items-start gap-2">
                  <span className="text-emerald-600 font-bold mt-0.5">•</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
          {/* Table of Contents (Jump Links for SERP sitelinks) */}
          <nav
            aria-label="فهرست مطالب مقاله"
            className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
          >
            <p className="text-xs font-black text-slate-900">فهرست مطالب این راهنما</p>
            <ol className="space-y-1.5 text-xs text-blue-800 font-semibold list-decimal list-inside">
              {article.sections.map((section, idx) => (
                <li key={section.heading}>
                  <a href={`#section-${idx + 1}`} className="hover:underline">
                    {section.heading}
                  </a>
                </li>
              ))}
              <li>
                <a href="#legal-basis" className="hover:underline">
                  مستندات و قوانین مرتبط
                </a>
              </li>
              {article.faqs.length > 0 && (
                <li>
                  <a href="#article-faq" className="hover:underline">
                    سوالات پرتکرار
                  </a>
                </li>
              )}
            </ol>
          </nav>
        </header>

        {/* Article Sections */}
        <div className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs space-y-7">
          {article.sections.map((section, idx) => (
            <section key={section.heading} id={`section-${idx + 1}`} className="space-y-3 scroll-mt-24">
              <h2 className="text-base sm:text-lg font-black text-slate-900">{section.heading}</h2>
              {section.paragraphs.map((p) => (
                <p key={p} className="text-xs sm:text-sm text-[#4A4844] leading-loose">
                  {p}
                </p>
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul className="space-y-2 pt-1">
                  {section.bullets.map((b) => (
                    <li
                      key={b}
                      className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#EBE8E0] text-xs sm:text-sm text-[#3D3B38] leading-relaxed flex items-start gap-2"
                    >
                      <FileText className="w-4 h-4 text-[#7A8C70] shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          {/* Legal Citations */}
          <section id="legal-basis" className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 scroll-mt-24">
            <h2 className="text-xs sm:text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Scale className="w-4 h-4 text-slate-700" />
              <span>مستندات و قوانین مرتبط</span>
            </h2>
            <ul className="space-y-1 text-xs text-slate-700 leading-relaxed">
              {article.legalBasis.map((law) => (
                <li key={law}>• {law}</li>
              ))}
            </ul>
            <p className="text-[11px] text-slate-500 pt-1">
              توجه حقوقی (ماده ۵۵ قانون وکالت): این مطلب آموزشی بوده و جایگزین مشاوره اختصاصی با وکیل پایه یک دادگستری نیست.
            </p>
          </section>
        </div>

        {/* Article FAQ */}
        {article.faqs.length > 0 && (
          <section id="article-faq" className="bg-white rounded-3xl border border-[#E5E2D9] p-6 sm:p-8 shadow-xs space-y-4 scroll-mt-24">
            <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#7A8C70]" />
              <span>سوالات پرتکرار درباره {article.category}</span>
            </h2>
            <div className="space-y-3">
              {article.faqs.map((faq, idx) => (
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

        {/* Analyzer CTA */}
        <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-black">ابلاغیه مشابهی دریافت کرده‌اید؟</h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              فایل PDF یا عکس ابلاغیه ثنا را در ابلاغ‌یار بارگذاری کنید تا مهلت دقیق و اقدامات لازم را دریافت نمایید.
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
        {related.length > 0 && (
          <section className="bg-white rounded-3xl border border-[#E5E2D9] p-6 shadow-xs space-y-4">
            <h2 className="text-sm sm:text-base font-black text-slate-900">مقالات مرتبط حقوقی</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {related.map((rel) => (
                <a
                  key={rel.slug}
                  href={`/guides/${rel.slug}`}
                  onClick={(e) => handleLinkClick(e, `/guides/${rel.slug}`)}
                  className="p-4 rounded-2xl bg-[#FAF8F5] hover:bg-[#F3F1ED] border border-[#EBE8E0] transition-colors block space-y-1.5"
                >
                  <span className="text-[11px] font-bold text-blue-700">{rel.category}</span>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900">{rel.title}</h3>
                  <p className="text-[11px] text-[#6B6862] line-clamp-2">{rel.summary}</p>
                </a>
              ))}
            </div>
          </section>
        )}

        <div>
          <a
            href="/guides"
            onClick={(e) => handleLinkClick(e, "/guides")}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-900"
          >
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به فهرست مقالات حقوقی</span>
          </a>
        </div>
      </article>
    );
  }

  // Guides Hub Page (/guides)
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
        <span className="text-[#3D3B38] font-bold">مقالات و راهنمای قوانین حقوقی</span>
      </nav>

      <header className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-bold">
          <BookOpen className="w-3.5 h-3.5" />
          <span>دانشنامه حقوقی ابلاغ‌یار</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-black">
          مقالات آموزشی قوانین آیین دادرسی و خواندن ابلاغیه ثنا
        </h1>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
          آشنایی کاربردی با مهلت‌های واخواهی و تجدیدنظر، احضاریه‌های دادسرا، اجراییه و نکات جلسه اول دادگاه بر اساس قوانین ایران.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {LEGAL_GUIDES.map((item) => (
          <a
            key={item.slug}
            href={`/guides/${item.slug}`}
            onClick={(e) => handleLinkClick(e, `/guides/${item.slug}`)}
            className="bg-white rounded-3xl border border-[#E5E2D9] hover:border-[#7A8C70] p-5 sm:p-6 shadow-xs transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 font-bold border border-blue-100">
                  {item.category}
                </span>
                <span className="text-[#7A7874]">{item.readingTime}</span>
              </div>
              <h2 className="text-base font-black text-slate-900 leading-snug">{item.title}</h2>
              <p className="text-xs text-[#6B6862] leading-relaxed">{item.summary}</p>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-[#EBE8E0] text-xs font-bold text-[#5A6D52]">
              <span>مطالعه کامل مقاله</span>
              <span>←</span>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
};
