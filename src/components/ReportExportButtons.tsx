import React, { useState } from 'react';
import { FileDown, FileText } from 'lucide-react';
import {
  downloadStructuredDocx,
  downloadStructuredPdf,
  type StructuredReportSpec,
} from '../services/reportExportEngine';

interface ReportExportButtonsProps {
  buildSpec: () => StructuredReportSpec;
  disabled?: boolean;
  compact?: boolean;
  pdfLabel?: string;
  wordLabel?: string;
}

export const ReportExportButtons: React.FC<ReportExportButtonsProps> = ({
  buildSpec,
  disabled = false,
  compact = false,
  pdfLabel = 'دانلود PDF',
  wordLabel = 'دانلود Word',
}) => {
  const [busyFormat, setBusyFormat] = useState<'pdf' | 'docx' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleExport = async (format: 'pdf' | 'docx') => {
    setBusyFormat(format);
    setErrorMsg(null);
    try {
      const spec = buildSpec();
      if (format === 'pdf') {
        await downloadStructuredPdf(spec);
      } else {
        await downloadStructuredDocx(spec);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : format === 'pdf'
          ? 'خطا در تولید فایل PDF'
          : 'خطا در تولید فایل Word'
      );
    } finally {
      setBusyFormat(null);
    }
  };

  const padCls = compact ? 'px-3 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs';

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void handleExport('pdf')}
        disabled={disabled || busyFormat !== null}
        title="تولید و دانلود گزارش در قالب PDF آماده چاپ A4"
        className={`inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 ${padCls} font-semibold text-white disabled:opacity-55 cursor-pointer whitespace-nowrap shrink-0 transition-colors`}
      >
        <FileDown className={`w-3.5 h-3.5 ${busyFormat === 'pdf' ? 'animate-bounce' : ''}`} />
        <span>{busyFormat === 'pdf' ? 'در حال ساخت PDF...' : pdfLabel}</span>
      </button>

      <button
        type="button"
        onClick={() => void handleExport('docx')}
        disabled={disabled || busyFormat !== null}
        title="تولید و دانلود گزارش قابل ویرایش در قالب Microsoft Word (.docx)"
        className={`inline-flex items-center gap-1.5 rounded-xl bg-[#F4F8FF] hover:bg-blue-100/80 border border-blue-200 ${padCls} font-semibold text-blue-900 disabled:opacity-55 cursor-pointer whitespace-nowrap shrink-0 transition-colors`}
      >
        <FileText className={`w-3.5 h-3.5 text-blue-700 ${busyFormat === 'docx' ? 'animate-bounce' : ''}`} />
        <span>{busyFormat === 'docx' ? 'در حال ساخت Word...' : wordLabel}</span>
      </button>

      {errorMsg && (
        <span className="text-[11px] font-medium text-rose-700">{errorMsg}</span>
      )}
    </div>
  );
};
