import React, { useState, useRef } from "react";
import {
  UploadCloud,
  FileText,
  Image as ImageIcon,
  Type,
  ArrowLeft,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  EyeOff,
  Sliders,
  Scale,
  SunMedium,
  Camera,
} from "lucide-react";
import type { SampleNotice } from "../sampleData";

interface UploadZoneProps {
  onAnalyze: (fileBase64: string | null, mimeType: string | null, rawText: string | null, fileName: string) => void;
  onSelectSample?: (sample: SampleNotice) => void;
  isLoading: boolean;
}

export const UploadZone: React.FC<UploadZoneProps> = ({
  onAnalyze,
  isLoading,
}) => {
  const [activeTab, setActiveTab] = useState<"file" | "text">("file");
  const [textInput, setTextInput] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [selectedFileBase64, setSelectedFileBase64] = useState<string | null>(null);
  const [selectedMimeType, setSelectedMimeType] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isEnhancingImage, setIsEnhancingImage] = useState(false);
  const [isImageEnhanced, setIsImageEnhanced] = useState(false);
  const [isPrivacyShieldActive, setIsPrivacyShieldActive] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Helper to mask sensitive information (National ID, Phone numbers, case party names)
  const maskSensitiveText = (text: string): string => {
    // Mask 10-digit National IDs (Persian and English digits)
    let masked = text.replace(/(?:\b|\s)[0-9]{10}(?:\b|\s)/g, " [کد ملی محفوظ] ");
    masked = masked.replace(/(?:\b|\s)[۰-۹]{10}(?:\b|\s)/g, " [کد ملی محفوظ] ");
    // Mask mobile numbers
    masked = masked.replace(/(?:09|۰۹)[0-9۰-۹]{9}/g, " [شماره همراه محفوظ] ");
    return masked;
  };

  const VERCEL_SAFE_PAYLOAD_BYTES = Math.floor(4.5 * 1024 * 1024);

  // Helper to resize & compress image dataUrl to stay within Vercel payload limit
  const compressImageDataUrl = (
    dataUrl: string,
    maxDim: number,
    quality: number
  ): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  };

  // Transparent client-side image compressor for high-res camera photos to stay safely within Vercel 4.5MB payload limit
  const compressImageIfNeeded = async (dataUrl: string, mimeType: string): Promise<string> => {
    if (!mimeType.startsWith("image/") || dataUrl.length < 3.2 * 1024 * 1024) {
      return dataUrl;
    }
    const firstPass = await compressImageDataUrl(dataUrl, 2048, 0.85);
    if (firstPass.length <= 4.1 * 1024 * 1024) {
      return firstPass;
    }
    return compressImageDataUrl(firstPass, 1600, 0.72);
  };

  // Enhance image contrast via canvas for blurry or faint scanner prints
  const enhanceImageContrast = (base64Str: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(base64Str);
          return;
        }

        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        try {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const d = imgData.data;

          // Increase contrast and binarize faint text
          for (let i = 0; i < d.length; i += 4) {
            const avg = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            // Stretch contrast
            const contrast = 1.35;
            const factor = (259 * (contrast * 100 + 255)) / (255 * (259 - contrast * 100));
            const newVal = Math.min(255, Math.max(0, factor * (avg - 128) + 128));

            d[i] = newVal;     // R
            d[i + 1] = newVal; // G
            d[i + 2] = newVal; // B
          }
          ctx.putImageData(imgData, 0, 0);
          resolve(canvas.toDataURL("image/jpeg", 0.88));
        } catch {
          resolve(base64Str);
        }
      };
      img.onerror = () => resolve(base64Str);
      img.src = base64Str;
    });
  };

  const handleApplyImageEnhancement = async () => {
    if (!selectedFileBase64 || !selectedMimeType?.startsWith("image/")) return;
    setIsEnhancingImage(true);
    setFileError(null);
    try {
      let enhanced = await enhanceImageContrast(selectedFileBase64);
      if (enhanced.length > 4.1 * 1024 * 1024) {
        enhanced = await compressImageDataUrl(enhanced, 1600, 0.72);
      }
      if (enhanced.length + 64 * 1024 > VERCEL_SAFE_PAYLOAD_BYTES) {
        setFileError(
          "حجم تصویر پس از شفاف‌سازی از سقف ۴.۵ مگابایت بیشتر شد. لطفاً تصویر با وضوح کمتر انتخاب کنید یا از متن آن استفاده نمایید."
        );
        return;
      }
      setSelectedFileBase64(enhanced);
      setIsImageEnhanced(true);
    } finally {
      setIsEnhancingImage(false);
    }
  };

  const handleFileProcess = (file: File) => {
    setFileError(null);
    setIsImageEnhanced(false);

    const validTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/jpg",
    ];

    if (!validTypes.includes(file.type) && !file.name.endsWith(".pdf")) {
      setSelectedFileName(null);
      setSelectedFileBase64(null);
      setSelectedMimeType(null);
      setFileError("لطفاً یک فایل PDF یا تصویر (JPG/PNG) بارگذاری کنید.");
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setSelectedFileName(null);
      setSelectedFileBase64(null);
      setSelectedMimeType(null);
      setFileError("حجم فایل نباید بیشتر از ۲۰ مگابایت باشد.");
      return;
    }

    const mime = file.type || (file.name.endsWith(".pdf") ? "application/pdf" : "image/jpeg");

    // Pre-check PDF base64-encoded JSON body overhead (file.size * 4/3 + 64KB JSON wrapper must stay < 4.5MB)
    if (mime === "application/pdf") {
      const estimatedJsonPayloadBytes = Math.ceil((file.size * 4) / 3) + 64 * 1024;
      if (estimatedJsonPayloadBytes > VERCEL_SAFE_PAYLOAD_BYTES) {
        setSelectedFileName(null);
        setSelectedFileBase64(null);
        setSelectedMimeType(null);
        setFileError(
          "حجم فایل PDF پس از کدگذاری بیش از حد مجاز سرور (۴.۵ مگابایت، معادل حدود ۳.۲ مگابایت فایل خام) است. لطفاً فایل سبک‌تر یا اسکرین‌شات ابلاغیه را بارگذاری کنید یا متن آن را کپی نمایید."
        );
        return;
      }
    }

    setSelectedFileName(file.name);
    setSelectedMimeType(mime);

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      if (mime.startsWith("image/")) {
        try {
          const optimized = await compressImageIfNeeded(base64, mime);
          if (optimized.length + 64 * 1024 > VERCEL_SAFE_PAYLOAD_BYTES) {
            setSelectedFileName(null);
            setSelectedFileBase64(null);
            setSelectedMimeType(null);
            setFileError(
              "حجم تصویر حتی پس از فشرده‌سازی بیش از ۴.۵ مگابایت است. لطفاً تصویر با حجم کمتر انتخاب کنید."
            );
            return;
          }
          setSelectedFileBase64(optimized);
        } catch {
          setSelectedFileBase64(base64);
        }
      } else {
        if (base64.length + 64 * 1024 > VERCEL_SAFE_PAYLOAD_BYTES) {
          setSelectedFileName(null);
          setSelectedFileBase64(null);
          setSelectedMimeType(null);
          setFileError(
            "حجم فایل PDF پس از آماده‌سازی بیش از ۴.۵ مگابایت است. لطفاً فایل با حجم کمتر یا تصویر صفحه اصلی ابلاغیه را بارگذاری کنید."
          );
          return;
        }
        setSelectedFileBase64(base64);
      }
    };
    reader.onerror = () => {
      setSelectedFileName(null);
      setSelectedFileBase64(null);
      setSelectedMimeType(null);
      setFileError("خطا در خواندن فایل. لطفاً مجدداً تلاش کنید.");
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileProcess(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFileProcess(e.target.files[0]);
    }
  };

  const handleStartAnalysis = () => {
    if (activeTab === "file") {
      if (!selectedFileBase64 || !selectedMimeType) {
        setFileError("لطفاً ابتدا فایل ابلاغیه را انتخاب کنید.");
        return;
      }
      onAnalyze(
        selectedFileBase64,
        selectedMimeType,
        null,
        selectedFileName || "ابلاغیه قضایی"
      );
    } else {
      if (!textInput.trim()) {
        setFileError("لطفاً متن ابلاغیه را وارد کنید.");
        return;
      }
      const textToAnalyze = isPrivacyShieldActive
        ? maskSensitiveText(textInput.trim())
        : textInput.trim();

      onAnalyze(null, null, textToAnalyze, "متن ابلاغیه قضایی");
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Introduction Card */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-md border border-slate-800 relative overflow-hidden">
        <div className="absolute -left-12 -bottom-12 w-48 h-48 bg-blue-600/15 rounded-full blur-2xl pointer-events-none"></div>
        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-blue-300" />
              <span>ابلاغ‌یار • دستیار هوشمند ابلاغیه‌های ثنا</span>
            </div>
          </div>
          <h1 className="text-xl sm:text-2xl font-black mb-2 text-white">
            تحلیل هوشمند ابلاغیه قضایی ثنا به زبان ساده
          </h1>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl">
            فایل PDF، عکس یا متن ابلاغیه ثنا را ارسال کنید تا در چند ثانیه متوجه شوید شاکی هستید یا متهم، چند روز مهلت قانونی دارید و برای دفاع چه باید بکنید.
          </p>
        </div>
      </div>

      {/* Main Upload Box */}
      <div className="bg-white rounded-3xl border border-[#E5E2D9] shadow-sm overflow-hidden">
        {/* Tab switch */}
        <div className="flex border-b border-[#E5E2D9] bg-[#FAF8F5] p-1 sm:p-1.5 gap-1">
          <button
            id="tab-file-upload"
            onClick={() => {
              setActiveTab("file");
              setFileError(null);
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 sm:py-2.5 px-2 sm:px-4 text-xs sm:text-sm font-bold rounded-xl sm:rounded-2xl transition-all cursor-pointer ${
              activeTab === "file"
                ? "bg-white text-[#3D3B38] shadow-xs border border-[#E5E2D9]"
                : "text-[#7A7874] hover:text-[#3D3B38] hover:bg-[#F3F1ED]"
            }`}
          >
            <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7A8C70]" />
            <span className="truncate">بارگذاری PDF یا تصویر</span>
          </button>

          <button
            id="tab-text-paste"
            onClick={() => {
              setActiveTab("text");
              setFileError(null);
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 sm:py-2.5 px-2 sm:px-4 text-xs sm:text-sm font-bold rounded-xl sm:rounded-2xl transition-all cursor-pointer ${
              activeTab === "text"
                ? "bg-white text-[#3D3B38] shadow-xs border border-[#E5E2D9]"
                : "text-[#7A7874] hover:text-[#3D3B38] hover:bg-[#F3F1ED]"
            }`}
          >
            <Type className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7A8C70]" />
            <span className="truncate">کپی و درج متن ابلاغیه</span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-4 sm:p-8">
          {activeTab === "file" ? (
            <div className="space-y-4">
              <div
                id="file-dropzone"
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-5 sm:p-10 text-center cursor-pointer transition-all ${
                  dragOver
                    ? "border-[#7A8C70] bg-[#F0F4EF]"
                    : selectedFileName
                    ? "border-[#7A8C70] bg-[#F0F4EF]/60"
                    : "border-[#D1CEC4] hover:border-[#7A8C70] bg-[#FBFAF7] hover:bg-[#F3F1ED]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp,image/jpg"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleFileChange}
                />

                {selectedFileName ? (
                  <div className="flex flex-col items-center gap-2.5">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#E2EBE0] text-[#5A6D52] flex items-center justify-center shadow-xs">
                      <CheckCircle2 className="w-7 h-7 sm:w-8 sm:h-8" />
                    </div>
                    <div>
                      <p className="font-bold text-[#3D3B38] text-sm sm:text-base break-all px-2">{selectedFileName}</p>
                      <p className="text-xs text-[#5A6D52] mt-0.5">فایل با موفقیت آماده تحلیل شد</p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      className="text-xs text-[#7A7874] hover:text-[#3D3B38] underline mt-1 cursor-pointer"
                    >
                      تغییر فایل انتخابی
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3 py-2">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center transition-transform hover:scale-105 shadow-xs">
                      <UploadCloud className="w-7 h-7 sm:w-8 sm:h-8" />
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 text-base sm:text-lg">
                        تصویر یا فایل PDF ابلاغیه را اینجا رها کنید
                      </p>
                      <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                        پشتیبانی از اسکرین‌شات ثنا، فایل‌های PDF و عکاسی مستقیم
                      </p>
                    </div>
                    
                    {/* Dual Action Buttons: File Picker & Direct Camera Capture */}
                    <div className="flex flex-wrap items-center justify-center gap-2.5 mt-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl text-xs sm:text-sm font-bold text-blue-700 transition-all cursor-pointer shadow-2xs"
                      >
                        <FileText className="w-4 h-4 text-blue-600" />
                        <span>انتخاب فایل یا گالری</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-xs"
                      >
                        <Camera className="w-4 h-4 text-blue-400" />
                        <span>📸 عکس‌برداری با دوربین</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* OCR Image Enhancer Helper (If image uploaded) */}
              {selectedFileName && selectedMimeType?.startsWith("image/") && (
                <div className="p-4 bg-[#FAF8F5] border border-[#EBE8E0] rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[#E2EBE0] text-[#5A6D52] flex items-center justify-center shrink-0">
                      <SunMedium className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#3D3B38]">
                        بهبود هوشمند کنتراست تصویر (OCR Boost)
                      </p>
                      <p className="text-[11px] text-[#7A7874]">
                        مناسب برای برگه‌های کم‌نور، پرینت‌های کم‌رنگ یا عکس‌های تار موبایل
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyImageEnhancement}
                    disabled={isEnhancingImage || isImageEnhanced}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      isImageEnhanced
                        ? "bg-[#E2EBE0] text-[#5A6D52] border border-[#D5DFD0]"
                        : "bg-[#7A8C70] hover:bg-[#68795F] text-white shadow-2xs"
                    }`}
                  >
                    {isEnhancingImage ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>در حال شفاف‌سازی...</span>
                      </>
                    ) : isImageEnhanced ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>کنتراست تقویت شد</span>
                      </>
                    ) : (
                      <>
                        <Sliders className="w-3.5 h-3.5" />
                        <span>شفاف‌سازی و پررنگ کردن خطوط</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor="notice-text-input" className="block text-sm font-semibold text-[#4A4844]">
                  متن کامل ابلاغیه یا پیامک قضایی را در کادر زیر جای‌گذاری کنید:
                </label>

                {/* Privacy Shield Toggle */}
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isPrivacyShieldActive}
                    onChange={(e) => setIsPrivacyShieldActive(e.target.checked)}
                    className="w-4 h-4 text-[#7A8C70] rounded-md border-gray-300 focus:ring-[#7A8C70]"
                  />
                  <span className="text-xs font-bold text-[#5A6D52] flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#7A8C70]" />
                    <span>سپر محرمانگی کدملی و شماره تماس</span>
                  </span>
                </label>
              </div>

              <textarea
                id="notice-text-input"
                rows={7}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="مثال: پیرو ابلاغیه شماره ... در پرونده کلاسه ... مقرر است ظرف مهلت ۵ روز جهت اخذ توضیح در شعبه ... حاضر شوید ..."
                className="w-full rounded-2xl border border-[#D1CEC4] bg-[#FBFAF7] p-4 text-sm text-[#3D3B38] placeholder:text-[#A8A59D] focus:outline-hidden focus:ring-2 focus:ring-[#7A8C70]/30 focus:border-[#7A8C70] font-sans leading-relaxed"
              />
              <div className="flex items-center justify-between text-xs text-[#7A7874]">
                <span>می‌توانید متن را مستقیماً از پیامک ثنا یا سامانه عدل‌ایران کپی کنید.</span>
                {isPrivacyShieldActive && textInput.length > 0 && (
                  <span className="text-[#5A6D52] font-semibold flex items-center gap-1">
                    <EyeOff className="w-3 h-3" />
                    <span>کدملی و شماره‌ها خودکار فیلتر می‌شوند</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {fileError && (
            <div className="mt-4 p-3.5 bg-[#FAF0ED] border border-[#E9C8BC] rounded-2xl text-[#8B4513] text-xs sm:text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#8B4513]" />
              <span>{fileError}</span>
            </div>
          )}

          {/* Streamlined Privacy & Security reassurance (One clean line) */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-slate-500">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>🔒 محرمانه و رمزنگاری‌شده — روی سرور ذخیره نمی‌شود</span>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Scale className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span>ماده ۵۵: ابزار کمکی تحلیل</span>
            </div>
          </div>

          {/* Dominant Primary Submit Button */}
          <div className="mt-4">
            <button
              id="start-analysis-btn"
              onClick={handleStartAnalysis}
              disabled={isLoading || (activeTab === "file" && !selectedFileBase64) || (activeTab === "text" && !textInput.trim())}
              className="w-full py-4 sm:py-5 px-8 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 hover:from-slate-800 hover:via-blue-900 hover:to-slate-800 active:bg-slate-950 disabled:bg-slate-200 disabled:text-slate-400 text-white font-black text-lg sm:text-xl rounded-2xl shadow-2xl shadow-slate-900/40 border border-blue-500/30 transition-all disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-3 transform hover:-translate-y-0.5"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin text-blue-300" />
                  <span>در حال استخراج متن و تحلیل مواعد قانونی...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-6 h-6 text-blue-400 animate-pulse" />
                  <span>شروع تحلیل هوشمند ابلاغیه</span>
                  <ArrowLeft className="w-5 h-5 text-blue-300" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

