import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import { LEGAL_GUIDES, type LegalGuideArticle } from "../src/data/legalGuides.ts";
import { LEGAL_FORMS, type LegalFormTemplate } from "../src/data/legalForms.ts";

const SITE_ORIGIN = "https://tahlil-yar.ir";
const SITE_NAME = "ابلاغ‌یار";
const OG_IMAGE = `${SITE_ORIGIN}/og-image.jpg`;
const LOGO_IMAGE = `${SITE_ORIGIN}/icon.png`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

function formatPersianDate(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date(`${isoDate}T12:00:00Z`));
  } catch {
    return isoDate;
  }
}

function countWords(article: LegalGuideArticle): number {
  const textParts = [
    article.title,
    article.summary,
    ...article.keyTakeaways,
    ...article.legalBasis,
    ...article.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.bullets || [])]),
    ...article.faqs.flatMap((f) => [f.question, f.answer]),
  ];
  return textParts
    .join(" ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function countFormWords(form: LegalFormTemplate): number {
  const textParts = [
    form.title,
    form.summary,
    form.competentCourt,
    ...form.requiredAttachments,
    ...form.importantNotes,
    form.templateText,
    ...(form.witnessTemplate ? [form.witnessTemplate] : []),
    ...form.legalBasis,
    ...form.faqs.flatMap((f) => [f.question, f.answer]),
  ];
  return textParts
    .join(" ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function replaceMetaTag(html: string, pattern: RegExp, replacement: string): string {
  return pattern.test(html) ? html.replace(pattern, replacement) : html;
}

function injectBeforeHeadClose(html: string, tags: string): string {
  return html.replace("</head>", `${tags}\n  </head>`);
}

function buildGuidesHubBody(): string {
  const cards = LEGAL_GUIDES.map(
    (g) => `
      <article style="background:#fff;border:1px solid #E5E2D9;border-radius:1.25rem;padding:1.25rem;margin-bottom:1rem;">
        <p style="font-size:0.75rem;color:#1D4ED8;font-weight:700;margin:0 0 0.4rem;">${escapeHtml(g.category)} · ${escapeHtml(g.readingTime)}</p>
        <h2 style="font-size:1.1rem;font-weight:800;margin:0 0 0.5rem;">
          <a href="/guides/${escapeHtml(g.slug)}" style="color:#0F172A;text-decoration:none;">${escapeHtml(g.title)}</a>
        </h2>
        <p style="font-size:0.875rem;color:#5C5A55;line-height:1.8;margin:0 0 0.75rem;">${escapeHtml(g.summary)}</p>
        <a href="/guides/${escapeHtml(g.slug)}" style="font-size:0.8rem;color:#4A6041;font-weight:700;">مطالعه کامل مقاله و مستندات قانونی ←</a>
      </article>`
  ).join("\n");

  return `
    <div dir="rtl" style="max-width:960px;margin:0 auto;padding:1.5rem 1rem;font-family:'Vazirmatn',sans-serif;color:#3D3B38;">
      <nav aria-label="مسیر راهنما" style="font-size:0.75rem;color:#7A7874;margin-bottom:1rem;">
        <a href="/" style="color:#334155;font-weight:700;">خانه</a> / <span>مقالات و راهنمای قوانین حقوقی</span>
      </nav>
      <header style="background:#0F172A;color:#fff;border-radius:1.5rem;padding:1.75rem;margin-bottom:1.5rem;">
        <h1 style="font-size:1.5rem;font-weight:900;margin:0 0 0.5rem;">مقالات آموزشی قوانین آیین دادرسی و خواندن ابلاغیه ثنا</h1>
        <p style="font-size:0.95rem;color:#CBD5E1;line-height:1.8;margin:0;">مرجع کاربردی مهلت‌های واخواهی و تجدیدنظر، احضاریه‌های دادسرا، چک صیادی، رفع مسدودی حساب بانکی و اجاره‌نامه بر اساس قوانین ایران.</p>
      </header>
      <main>
        ${cards}
      </main>
    </div>
  `.trim();
}

function buildArticleBody(article: LegalGuideArticle): string {
  const takeaways = article.keyTakeaways
    .map((point) => `<li style="margin-bottom:0.4rem;">${escapeHtml(point)}</li>`)
    .join("");

  const sections = article.sections
    .map((sec, idx) => {
      const paragraphs = sec.paragraphs
        .map((p) => `<p style="font-size:0.95rem;line-height:2;color:#4A4844;margin:0 0 0.85rem;">${escapeHtml(p)}</p>`)
        .join("");
      const bullets = sec.bullets?.length
        ? `<ul style="padding-right:1.25rem;color:#3D3B38;line-height:1.9;">${sec.bullets
            .map((b) => `<li style="margin-bottom:0.45rem;">${escapeHtml(b)}</li>`)
            .join("")}</ul>`
        : "";
      return `
        <section id="section-${idx + 1}" style="margin-bottom:1.75rem;">
          <h2 style="font-size:1.2rem;font-weight:800;color:#0F172A;margin:0 0 0.65rem;">${escapeHtml(sec.heading)}</h2>
          ${paragraphs}
          ${bullets}
        </section>`;
    })
    .join("\n");

  const laws = article.legalBasis.map((law) => `<li>${escapeHtml(law)}</li>`).join("");

  const faqs = article.faqs
    .map(
      (f) => `
      <details open style="border:1px solid #E5E2D9;border-radius:1rem;padding:0.9rem 1rem;margin-bottom:0.75rem;background:#FAF8F5;">
        <summary style="font-weight:800;color:#0F172A;cursor:pointer;">${escapeHtml(f.question)}</summary>
        <p style="font-size:0.9rem;line-height:1.9;color:#5C5A55;margin:0.5rem 0 0;">${escapeHtml(f.answer)}</p>
      </details>`
    )
    .join("");

  const related = article.relatedSlugs
    .map((slug) => LEGAL_GUIDES.find((item) => item.slug === slug))
    .filter((item): item is LegalGuideArticle => Boolean(item))
    .map(
      (rel) =>
        `<li style="margin-bottom:0.4rem;"><a href="/guides/${escapeHtml(rel.slug)}" style="color:#1D4ED8;font-weight:700;">${escapeHtml(rel.title)}</a></li>`
    )
    .join("");

  return `
    <article dir="rtl" style="max-width:860px;margin:0 auto;padding:1.5rem 1rem;font-family:'Vazirmatn',sans-serif;color:#3D3B38;">
      <nav aria-label="مسیر راهنما" style="font-size:0.75rem;color:#7A7874;margin-bottom:1rem;">
        <a href="/" style="color:#334155;font-weight:700;">خانه</a> /
        <a href="/guides" style="color:#334155;font-weight:700;">مقالات و قوانین حقوقی</a> /
        <span>${escapeHtml(article.title)}</span>
      </nav>
      <header style="background:#fff;border:1px solid #E5E2D9;border-radius:1.5rem;padding:1.75rem;margin-bottom:1.25rem;">
        <p style="font-size:0.8rem;color:#1D4ED8;font-weight:700;margin:0 0 0.5rem;">
          ${escapeHtml(article.category)} · ${escapeHtml(article.readingTime)} · به‌روزرسانی:
          <time datetime="${escapeHtml(article.updatedAt)}">${escapeHtml(formatPersianDate(article.updatedAt))}</time>
        </p>
        <h1 style="font-size:1.5rem;font-weight:900;color:#0F172A;line-height:1.5;margin:0 0 0.75rem;">${escapeHtml(article.title)}</h1>
        <p style="font-size:0.95rem;color:#5C5A55;line-height:1.9;margin:0 0 1rem;">${escapeHtml(article.summary)}</p>
        <div style="background:#FAF8F5;border:1px solid #EBE8E0;border-radius:1rem;padding:1rem;">
          <h2 style="font-size:0.9rem;font-weight:800;margin:0 0 0.5rem;">نکات کلیدی این راهنما</h2>
          <ul style="padding-right:1.25rem;margin:0;line-height:1.8;">${takeaways}</ul>
        </div>
      </header>
      <div style="background:#fff;border:1px solid #E5E2D9;border-radius:1.5rem;padding:1.75rem;margin-bottom:1.25rem;">
        ${sections}
        <section id="legal-basis" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:1rem;padding:1rem;">
          <h2 style="font-size:1rem;font-weight:800;margin:0 0 0.5rem;">مستندات و قوانین مرتبط</h2>
          <ul style="padding-right:1.25rem;margin:0;line-height:1.8;">${laws}</ul>
        </section>
      </div>
      ${article.faqs.length ? `<section id="article-faq" style="background:#fff;border:1px solid #E5E2D9;border-radius:1.5rem;padding:1.75rem;margin-bottom:1.25rem;"><h2 style="font-size:1.1rem;font-weight:800;margin:0 0 1rem;">سوالات پرتکرار درباره ${escapeHtml(article.category)}</h2>${faqs}</section>` : ""}
      ${related ? `<section style="background:#fff;border:1px solid #E5E2D9;border-radius:1.5rem;padding:1.5rem;"><h2 style="font-size:1rem;font-weight:800;margin:0 0 0.75rem;">مقالات مرتبط حقوقی</h2><ul style="padding-right:1.25rem;margin:0;">${related}</ul></section>` : ""}
      <p style="margin-top:1.25rem;"><a href="/" style="color:#0F172A;font-weight:800;">بازگشت به سامانه هوشمند تحلیل ابلاغیه ابلاغ‌یار</a></p>
    </article>
  `.trim();
}

function renderRouteHtml(
  templateHtml: string,
  options: {
    url: string;
    title: string;
    description: string;
    ogType: "website" | "article";
    imageAlt: string;
    keywords?: string;
    articleMeta?: { publishedAt: string; updatedAt: string; section: string };
    ldJson: unknown;
    rootFallbackHtml: string;
    noscriptHtml: string;
    robots?: string;
  }
): string {
  let html = templateHtml;
  const titleEsc = escapeHtml(options.title);
  const descEsc = escapeHtml(options.description);
  const urlEsc = escapeHtml(options.url);
  const altEsc = escapeHtml(options.imageAlt);

  html = replaceMetaTag(html, /<title>[\s\S]*?<\/title>/i, `<title>${titleEsc}</title>`);
  html = replaceMetaTag(
    html,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${descEsc}" />`
  );
  if (options.keywords) {
    html = replaceMetaTag(
      html,
      /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="keywords" content="${escapeHtml(options.keywords)}" />`
    );
  }
  if (options.robots) {
    html = replaceMetaTag(
      html,
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${escapeHtml(options.robots)}" />`
    );
    html = replaceMetaTag(
      html,
      /<meta\s+name="googlebot"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="googlebot" content="${escapeHtml(options.robots)}" />`
    );
  }

  html = replaceMetaTag(
    html,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${urlEsc}" />`
  );
  html = replaceMetaTag(
    html,
    /<link\s+rel="alternate"\s+hreflang="fa-IR"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="alternate" hreflang="fa-IR" href="${urlEsc}" />`
  );
  html = replaceMetaTag(
    html,
    /<link\s+rel="alternate"\s+hreflang="x-default"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="alternate" hreflang="x-default" href="${urlEsc}" />`
  );

  html = replaceMetaTag(
    html,
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${options.ogType}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${urlEsc}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${titleEsc}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${descEsc}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:alt" content="${altEsc}" />`
  );

  html = replaceMetaTag(
    html,
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${titleEsc}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${descEsc}" />`
  );
  html = replaceMetaTag(
    html,
    /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image:alt" content="${altEsc}" />`
  );

  if (options.articleMeta) {
    const extraTags = [
      `    <meta property="article:published_time" content="${escapeHtml(options.articleMeta.publishedAt)}" />`,
      `    <meta property="article:modified_time" content="${escapeHtml(options.articleMeta.updatedAt)}" />`,
      `    <meta property="article:section" content="${escapeHtml(options.articleMeta.section)}" />`,
    ].join("\n");
    html = injectBeforeHeadClose(html, extraTags);
  }

  html = replaceMetaTag(
    html,
    /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
    `<script type="application/ld+json">${escapeJsonLd(options.ldJson)}</script>`
  );

  html = replaceMetaTag(
    html,
    /<div\s+id="root"><\/div>/i,
    `<div id="root">${options.rootFallbackHtml}</div>`
  );

  const minimalNoscript = `<p dir="rtl" style="text-align:center;padding:0.75rem;font-size:0.8rem;color:#64748B;font-family:'Vazirmatn',sans-serif;">برای استفاده از امکانات تعاملی تحلیل هوشمند ابلاغیه، جاوااسکریپت مرورگر را فعال کنید.</p>`;

  html = replaceMetaTag(
    html,
    /<noscript>[\s\S]*?<\/noscript>/i,
    `<noscript>${minimalNoscript}</noscript>`
  );

  return html;
}

function buildFormsHubBody(): string {
  const cards = LEGAL_FORMS.map(
    (f) => `
      <article style="background:#fff;border:1px solid #E5E2D9;border-radius:1.25rem;padding:1.25rem;margin-bottom:1rem;">
        <p style="font-size:0.75rem;color:#4338CA;font-weight:700;margin:0 0 0.4rem;">${escapeHtml(f.formType)} · ${escapeHtml(f.category)}</p>
        <h2 style="font-size:1.1rem;font-weight:800;margin:0 0 0.5rem;">
          <a href="/forms/${escapeHtml(f.slug)}" style="color:#0F172A;text-decoration:none;">${escapeHtml(f.title)}</a>
        </h2>
        <p style="font-size:0.875rem;color:#5C5A55;line-height:1.8;margin:0 0 0.75rem;">${escapeHtml(f.summary)}</p>
        <a href="/forms/${escapeHtml(f.slug)}" style="font-size:0.8rem;color:#4A6041;font-weight:700;">مشاهده، کپی و چاپ فرم ←</a>
      </article>`
  ).join("\n");

  return `
    <div dir="rtl" style="max-width:960px;margin:0 auto;padding:1.5rem 1rem;font-family:'Vazirmatn',sans-serif;color:#3D3B38;">
      <nav aria-label="مسیر راهنما" style="font-size:0.75rem;color:#7A7874;margin-bottom:1rem;">
        <a href="/" style="color:#334155;font-weight:700;">خانه</a> / <span>نمونه فرم‌ها و دادخواست‌های قضایی</span>
      </nav>
      <header style="background:#0F172A;color:#fff;border-radius:1.5rem;padding:1.75rem;margin-bottom:1.5rem;">
        <h1 style="font-size:1.5rem;font-weight:900;margin:0 0 0.5rem;">نمونه فرم‌ها، دادخواست‌ها، قولنامه‌ها و قراردادهای آماده</h1>
        <p style="font-size:0.95rem;color:#CBD5E1;line-height:1.8;margin:0;">نمونه‌های استاندارد و قابل ویرایش دادخواست، لایحه، اظهارنامه و شکواییه به همراه قولنامه خودرو و ملک، اجاره‌نامه، قرارداد کار، شراکت و فریلنسری با مستندات قانونی و سوالات پرتکرار.</p>
      </header>
      <main>
        ${cards}
      </main>
    </div>
  `.trim();
}

function buildFormBody(form: LegalFormTemplate): string {
  const attachments = form.requiredAttachments.map((a) => `<li>${escapeHtml(a)}</li>`).join("");
  const notes = form.importantNotes.map((n) => `<li>${escapeHtml(n)}</li>`).join("");
  const laws = form.legalBasis.map((l) => `<li>${escapeHtml(l)}</li>`).join("");
  const witnessSection = form.witnessTemplate
    ? `<section style="background:#fff;border:1px solid #E5E2D9;border-radius:1.5rem;padding:1.5rem;margin-bottom:1.25rem;"><h2 style="font-size:1.1rem;font-weight:800;margin:0 0 0.75rem;">${escapeHtml(form.witnessTemplateTitle || "نمونه فرم استشهادیه شهود")}</h2><pre style="white-space:pre-wrap;font-family:'Vazirmatn',sans-serif;line-height:2;background:#FAF8F5;padding:1rem;border-radius:1rem;">${escapeHtml(form.witnessTemplate)}</pre></section>`
    : "";
  const faqsSection = form.faqs.length
    ? `<section id="form-faq" style="background:#fff;border:1px solid #E5E2D9;border-radius:1.5rem;padding:1.5rem;margin-bottom:1.25rem;"><h2 style="font-size:1.1rem;font-weight:800;margin:0 0 1rem;">سوالات پرتکرار درباره این فرم</h2>${form.faqs
        .map(
          (f) =>
            `<details open style="border:1px solid #E5E2D9;border-radius:1rem;padding:0.9rem 1rem;margin-bottom:0.75rem;background:#FAF8F5;"><summary style="font-weight:800;color:#0F172A;cursor:pointer;">${escapeHtml(f.question)}</summary><p style="font-size:0.9rem;line-height:1.9;color:#5C5A55;margin:0.5rem 0 0;">${escapeHtml(f.answer)}</p></details>`
        )
        .join("")}</section>`
    : "";
  const keywordsSection = form.keywords.length
    ? `<section style="background:#fff;border:1px solid #E5E2D9;border-radius:1.5rem;padding:1.25rem;margin-bottom:1.25rem;"><h2 style="font-size:0.95rem;font-weight:800;margin:0 0 0.65rem;">کلمات کلیدی و موضوعات مرتبط</h2><div style="display:flex;flex-wrap:wrap;gap:0.5rem;">${form.keywords
        .map(
          (kw) =>
            `<span style="background:#FAF8F5;border:1px solid #EBE8E0;border-radius:0.75rem;padding:0.25rem 0.65rem;font-size:0.78rem;color:#5C5A55;">${escapeHtml(kw)}</span>`
        )
        .join("")}</div></section>`
    : "";

  return `
    <article dir="rtl" style="max-width:860px;margin:0 auto;padding:1.5rem 1rem;font-family:'Vazirmatn',sans-serif;color:#3D3B38;">
      <nav aria-label="مسیر راهنما" style="font-size:0.75rem;color:#7A7874;margin-bottom:1rem;">
        <a href="/" style="color:#334155;font-weight:700;">خانه</a> /
        <a href="/forms" style="color:#334155;font-weight:700;">نمونه فرم‌ها و دادخواست‌ها</a> /
        <span>${escapeHtml(form.title)}</span>
      </nav>
      <header style="background:#fff;border:1px solid #E5E2D9;border-radius:1.5rem;padding:1.75rem;margin-bottom:1.25rem;">
        <p style="font-size:0.8rem;color:#4338CA;font-weight:700;margin:0 0 0.5rem;">
          ${escapeHtml(form.formType)} · ${escapeHtml(form.category)} · به‌روزرسانی:
          <time datetime="${escapeHtml(form.updatedAt)}">${escapeHtml(formatPersianDate(form.updatedAt))}</time>
        </p>
        <h1 style="font-size:1.5rem;font-weight:900;color:#0F172A;line-height:1.5;margin:0 0 0.75rem;">${escapeHtml(form.title)}</h1>
        <p style="font-size:0.95rem;color:#5C5A55;line-height:1.9;margin:0 0 0.75rem;">${escapeHtml(form.summary)}</p>
        <p style="font-size:0.875rem;color:#0F172A;margin:0;"><strong>مرجع صالح:</strong> ${escapeHtml(form.competentCourt)}</p>
      </header>
      <section style="background:#fff;border:1px solid #E5E2D9;border-radius:1.5rem;padding:1.5rem;margin-bottom:1.25rem;">
        <h2 style="font-size:1rem;font-weight:800;margin:0 0 0.5rem;">مدارک و پیوست‌های مورد نیاز</h2>
        <ul style="padding-right:1.25rem;line-height:1.9;">${attachments}</ul>
        <h2 style="font-size:1rem;font-weight:800;margin:1rem 0 0.5rem;">نکات مهم پیش از ثبت</h2>
        <ul style="padding-right:1.25rem;line-height:1.9;">${notes}</ul>
      </section>
      <section style="background:#fff;border:1px solid #E5E2D9;border-radius:1.5rem;padding:1.5rem;margin-bottom:1.25rem;">
        <h2 style="font-size:1.1rem;font-weight:800;margin:0 0 0.75rem;">متن آماده ${escapeHtml(form.formType)}</h2>
        <pre style="white-space:pre-wrap;font-family:'Vazirmatn',sans-serif;line-height:2;background:#FAF8F5;padding:1rem;border-radius:1rem;">${escapeHtml(form.templateText)}</pre>
      </section>
      ${witnessSection}
      <section style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:1rem;padding:1rem;margin-bottom:1.25rem;">
        <h2 style="font-size:1rem;font-weight:800;margin:0 0 0.5rem;">مستندات قانونی</h2>
        <ul style="padding-right:1.25rem;margin:0;line-height:1.8;">${laws}</ul>
      </section>
      ${faqsSection}
      ${keywordsSection}
      <p style="margin-top:1.25rem;"><a href="/forms" style="color:#0F172A;font-weight:800;">بازگشت به فهرست نمونه فرم‌ها و دادخواست‌ها</a></p>
    </article>
  `.trim();
}

function buildSitemapXml(): string {
  const allDates = [...LEGAL_GUIDES.map((g) => g.updatedAt), ...LEGAL_FORMS.map((f) => f.updatedAt)];
  const latestUpdate = allDates.reduce(
    (max, d) => (d > max ? d : max),
    "2026-12-26"
  );

  const guideUrls = LEGAL_GUIDES.map(
    (g) => `  <url>
    <loc>${SITE_ORIGIN}/guides/${escapeHtml(g.slug)}</loc>
    <lastmod>${escapeHtml(g.updatedAt)}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.85</priority>
  </url>`
  ).join("\n");

  const formUrls = LEGAL_FORMS.map(
    (f) => `  <url>
    <loc>${SITE_ORIGIN}/forms/${escapeHtml(f.slug)}</loc>
    <lastmod>${escapeHtml(f.updatedAt)}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.85</priority>
  </url>`
  ).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${SITE_ORIGIN}/</loc>
    <lastmod>${latestUpdate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
    <image:image>
      <image:loc>${OG_IMAGE}</image:loc>
      <image:title>ابلاغ‌یار - سامانه هوشمند تحلیل ابلاغیه قضایی ثنا</image:title>
    </image:image>
  </url>
  <url>
    <loc>${SITE_ORIGIN}/guides</loc>
    <lastmod>${latestUpdate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
${guideUrls}
  <url>
    <loc>${SITE_ORIGIN}/forms</loc>
    <lastmod>${latestUpdate}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
${formUrls}
</urlset>
`;
}

export function seoPrerenderPlugin(): Plugin {
  return {
    name: "eblaghyar-seo-prerender",
    apply: "build",
    closeBundle() {
      const distDir = path.resolve(process.cwd(), "dist");
      const indexPath = path.join(distDir, "index.html");
      if (!fs.existsSync(indexPath)) return;

      const templateHtml = fs.readFileSync(indexPath, "utf8");

      // 1. Auto-generate dist/sitemap.xml from LEGAL_GUIDES (single source of truth)
      fs.writeFileSync(path.join(distDir, "sitemap.xml"), buildSitemapXml(), "utf8");

      // 2. Pre-render /guides hub page (dist/guides/index.html)
      const guidesUrl = `${SITE_ORIGIN}/guides`;
      const guidesTitle = "مقالات حقوقی و آموزش ابلاغیه ثنا | ابلاغ‌یار";
      const guidesDescription =
        "مرجع مقالات کاربردی درباره خواندن ابلاغیه سامانه ثنا، محاسبه مهلت واخواهی و تجدیدنظر، احضاریه دادسرا، چک صیادی، رفع مسدودی حساب بانکی و قوانین ایران.";
      const guidesHubBody = buildGuidesHubBody();
      const guidesLdJson = {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "خانه", item: `${SITE_ORIGIN}/` },
              { "@type": "ListItem", position: 2, name: "مقالات حقوقی", item: guidesUrl },
            ],
          },
          {
            "@type": "CollectionPage",
            "@id": `${guidesUrl}#collection`,
            url: guidesUrl,
            name: guidesTitle,
            description: guidesDescription,
            inLanguage: "fa-IR",
            isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: LEGAL_GUIDES.length,
              itemListElement: LEGAL_GUIDES.map((g, i) => ({
                "@type": "ListItem",
                position: i + 1,
                name: g.title,
                url: `${SITE_ORIGIN}/guides/${g.slug}`,
              })),
            },
          },
        ],
      };

      const guidesOutDir = path.join(distDir, "guides");
      fs.mkdirSync(guidesOutDir, { recursive: true });
      fs.writeFileSync(
        path.join(guidesOutDir, "index.html"),
        renderRouteHtml(templateHtml, {
          url: guidesUrl,
          title: guidesTitle,
          description: guidesDescription,
          ogType: "website",
          imageAlt: "دانشنامه و مقالات حقوقی ابلاغ‌یار",
          ldJson: guidesLdJson,
          rootFallbackHtml: guidesHubBody,
          noscriptHtml: guidesHubBody,
        }),
        "utf8"
      );

      // 3. Pre-render every /guides/:slug article page (dist/guides/<slug>/index.html)
      for (const article of LEGAL_GUIDES) {
        const articleUrl = `${SITE_ORIGIN}/guides/${article.slug}`;
        const articleBody = buildArticleBody(article);
        const graph: Record<string, unknown>[] = [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "خانه", item: `${SITE_ORIGIN}/` },
              { "@type": "ListItem", position: 2, name: "مقالات حقوقی", item: guidesUrl },
              { "@type": "ListItem", position: 3, name: article.title, item: articleUrl },
            ],
          },
          {
            "@type": "Article",
            "@id": `${articleUrl}#article`,
            headline: article.title,
            description: article.metaDescription,
            articleSection: article.category,
            inLanguage: "fa-IR",
            wordCount: countWords(article),
            datePublished: article.publishedAt,
            dateModified: article.updatedAt,
            image: [OG_IMAGE],
            author: { "@type": "Organization", name: SITE_NAME, url: `${SITE_ORIGIN}/` },
            publisher: {
              "@type": "Organization",
              name: SITE_NAME,
              logo: { "@type": "ImageObject", url: LOGO_IMAGE, width: 512, height: 512 },
            },
            mainEntityOfPage: { "@type": "WebPage", "@id": articleUrl },
            citation: article.legalBasis,
          },
        ];

        if (article.faqs.length > 0) {
          graph.push({
            "@type": "FAQPage",
            "@id": `${articleUrl}#faq`,
            mainEntity: article.faqs.map((faq) => ({
              "@type": "Question",
              name: faq.question,
              acceptedAnswer: {
                "@type": "Answer",
                text: faq.answer,
              },
            })),
          });
        }

        const articleOutDir = path.join(guidesOutDir, article.slug);
        fs.mkdirSync(articleOutDir, { recursive: true });
        fs.writeFileSync(
          path.join(articleOutDir, "index.html"),
          renderRouteHtml(templateHtml, {
            url: articleUrl,
            title: article.seoTitle,
            description: article.metaDescription,
            ogType: "article",
            imageAlt: article.title,
            keywords: `${article.category}, ${article.title}, ابلاغیه ثنا, ابلاغ‌یار`,
            articleMeta: {
              publishedAt: article.publishedAt,
              updatedAt: article.updatedAt,
              section: article.category,
            },
            ldJson: { "@context": "https://schema.org", "@graph": graph },
            rootFallbackHtml: articleBody,
            noscriptHtml: articleBody,
          }),
          "utf8"
        );
      }

      // 3.5 Pre-render /forms hub and every /forms/:slug template page
      const formsUrl = `${SITE_ORIGIN}/forms`;
      const formsTitle = "نمونه دادخواست، قولنامه و قرارداد کاری | ابلاغ‌یار";
      const formsDescription =
        "نمونه آماده دادخواست اعسار، واخواهی، چک صیادی، اظهارنامه و شکواییه به همراه قولنامه خودرو و ملک، اجاره‌نامه، قرارداد کار، شراکت و فریلنسری با مستندات قانونی.";
      const formsHubBody = buildFormsHubBody();
      const formsOutDir = path.join(distDir, "forms");
      fs.mkdirSync(formsOutDir, { recursive: true });
      fs.writeFileSync(
        path.join(formsOutDir, "index.html"),
        renderRouteHtml(templateHtml, {
          url: formsUrl,
          title: formsTitle,
          description: formsDescription,
          ogType: "website",
          imageAlt: "بانک نمونه دادخواست‌ها، قولنامه‌ها و قراردادهای کاری ابلاغ‌یار",
          keywords:
            "نمونه دادخواست, نمونه قولنامه خودرو, قولنامه ملک قانون ۱۴۰۳, نمونه اجاره نامه, قرارداد کار مدت موقت, قرارداد مشارکت مدنی, قرارداد فریلنسری, اعسار مهریه, واخواهی, اجراییه چک صیادی, اظهارنامه مطالبه وجه, شکواییه کلاهبرداری اینترنتی, تامین دلیل, ابلاغ‌یار",
          ldJson: {
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "BreadcrumbList",
                itemListElement: [
                  { "@type": "ListItem", position: 1, name: "خانه", item: `${SITE_ORIGIN}/` },
                  { "@type": "ListItem", position: 2, name: "نمونه فرم‌ها و دادخواست‌ها", item: formsUrl },
                ],
              },
              {
                "@type": "CollectionPage",
                "@id": `${formsUrl}#collection`,
                url: formsUrl,
                name: formsTitle,
                description: formsDescription,
                inLanguage: "fa-IR",
                isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
                mainEntity: {
                  "@type": "ItemList",
                  numberOfItems: LEGAL_FORMS.length,
                  itemListElement: LEGAL_FORMS.map((f, i) => ({
                    "@type": "ListItem",
                    position: i + 1,
                    name: f.title,
                    url: `${SITE_ORIGIN}/forms/${f.slug}`,
                  })),
                },
              },
            ],
          },
          rootFallbackHtml: formsHubBody,
          noscriptHtml: formsHubBody,
        }),
        "utf8"
      );

      for (const form of LEGAL_FORMS) {
        const formUrl = `${SITE_ORIGIN}/forms/${form.slug}`;
        const formBody = buildFormBody(form);
        const formGraph: Record<string, unknown>[] = [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "خانه", item: `${SITE_ORIGIN}/` },
              { "@type": "ListItem", position: 2, name: "نمونه فرم‌ها و دادخواست‌ها", item: formsUrl },
              { "@type": "ListItem", position: 3, name: form.title, item: formUrl },
            ],
          },
          {
            "@type": "Article",
            "@id": `${formUrl}#form`,
            headline: form.title,
            description: form.metaDescription,
            articleSection: form.category,
            keywords: form.keywords.join(", "),
            inLanguage: "fa-IR",
            wordCount: countFormWords(form),
            datePublished: form.updatedAt,
            dateModified: form.updatedAt,
            image: [OG_IMAGE],
            author: { "@type": "Organization", name: SITE_NAME, url: `${SITE_ORIGIN}/` },
            publisher: {
              "@type": "Organization",
              name: SITE_NAME,
              logo: { "@type": "ImageObject", url: LOGO_IMAGE, width: 512, height: 512 },
            },
            mainEntityOfPage: { "@type": "WebPage", "@id": formUrl },
            citation: form.legalBasis,
          },
        ];
        if (form.faqs.length > 0) {
          formGraph.push({
            "@type": "FAQPage",
            "@id": `${formUrl}#faq`,
            mainEntity: form.faqs.map((faq) => ({
              "@type": "Question",
              name: faq.question,
              acceptedAnswer: {
                "@type": "Answer",
                text: faq.answer,
              },
            })),
          });
        }
        const formOutDir = path.join(formsOutDir, form.slug);
        fs.mkdirSync(formOutDir, { recursive: true });
        fs.writeFileSync(
          path.join(formOutDir, "index.html"),
          renderRouteHtml(templateHtml, {
            url: formUrl,
            title: form.seoTitle,
            description: form.metaDescription,
            ogType: "article",
            imageAlt: form.title,
            keywords: form.keywords.join(", "),
            articleMeta: {
              publishedAt: form.updatedAt,
              updatedAt: form.updatedAt,
              section: form.category,
            },
            ldJson: { "@context": "https://schema.org", "@graph": formGraph },
            rootFallbackHtml: formBody,
            noscriptHtml: formBody,
          }),
          "utf8"
        );
      }

      // 4. Pre-render dist/404.html with noindex, follow to eliminate Soft-404s on static hosts
      const notFoundBody = `
        <main dir="rtl" style="max-width:640px;margin:4rem auto;padding:2rem;text-align:center;font-family:'Vazirmatn',sans-serif;">
          <h1 style="font-size:1.5rem;font-weight:900;color:#0F172A;">صفحه مورد نظر یافت نشد (۴۰۴)</h1>
          <p style="color:#5C5A55;line-height:1.9;">نشانی واردشده وجود ندارد یا جابه‌جا شده است.</p>
          <p><a href="/" style="color:#1D4ED8;font-weight:700;">صفحه اصلی ابلاغ‌یار</a> · <a href="/guides" style="color:#1D4ED8;font-weight:700;">مقالات حقوقی</a></p>
        </main>`.trim();
      fs.writeFileSync(
        path.join(distDir, "404.html"),
        renderRouteHtml(templateHtml, {
          url: `${SITE_ORIGIN}/`,
          title: "صفحه یافت نشد | ابلاغ‌یار",
          description: "صفحه مورد نظر در سامانه ابلاغ‌یار یافت نشد. می‌توانید از صفحه اصلی یا دانشنامه مقالات حقوقی استفاده کنید.",
          ogType: "website",
          imageAlt: "ابلاغ‌یار",
          robots: "noindex, follow",
          ldJson: { "@context": "https://schema.org", "@type": "WebPage", name: "۴۰۴ - صفحه یافت نشد" },
          rootFallbackHtml: notFoundBody,
          noscriptHtml: notFoundBody,
        }),
        "utf8"
      );
    },
  };
}
