import React, { useRef, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Sparkles, Trash2, UploadCloud, X } from "lucide-react";
import { api } from "../api/client";
import type { CsvIngestResponse, CsvPreviewResponse, ImportBatch } from "../types";

interface CsvImportPanelProps {
  batches: ImportBatch[];
  onImported: () => void;
  onSeedDemo: () => void;
  busyDemo: boolean;
}

export const CsvImportPanel: React.FC<CsvImportPanelProps> = ({
  batches,
  onImported,
  onSeedDemo,
  busyDemo,
}) => {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<CsvIngestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewData, setPreviewData] = useState<CsvPreviewResponse | null>(null);
  const [colMap, setColMap] = useState<{
    date_col: string;
    description_col: string;
    amount_col: string;
    debit_col: string;
    credit_col: string;
  }>({
    date_col: "",
    description_col: "",
    amount_col: "",
    debit_col: "",
    credit_col: "",
  });

  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const prev = await api.previewCsv(file);
      setPendingFile(file);
      setPreviewData(prev);
      setColMap({
        date_col: prev.detected_columns.date ?? "",
        description_col: prev.detected_columns.description ?? "",
        amount_col: prev.detected_columns.amount ?? "",
        debit_col: prev.detected_columns.debit ?? "",
        credit_col: prev.detected_columns.credit ?? "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV preview failed");
    } finally {
      setUploading(false);
    }
  };

  const handleRemapPreview = async (nextMap: typeof colMap) => {
    setColMap(nextMap);
    if (!pendingFile) return;
    try {
      const prev = await api.previewCsv(pendingFile, {
        date_col: nextMap.date_col || undefined,
        description_col: nextMap.description_col || undefined,
        amount_col: nextMap.amount_col || undefined,
        debit_col: nextMap.debit_col || undefined,
        credit_col: nextMap.credit_col || undefined,
      });
      setPreviewData(prev);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Column mapping failed");
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingFile) return;
    setUploading(true);
    setError(null);
    try {
      const res = await api.ingestCsv(pendingFile, "commit", {
        date_col: colMap.date_col || undefined,
        description_col: colMap.description_col || undefined,
        amount_col: colMap.amount_col || undefined,
        debit_col: colMap.debit_col || undefined,
        credit_col: colMap.credit_col || undefined,
      });
      setResult(res);
      setPendingFile(null);
      setPreviewData(null);
      onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV import failed");
    } finally {
      setUploading(false);
    }
  };

  const handleUndo = async (batchId: number) => {
    await api.deleteBatch(batchId);
    onImported();
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Smart CSV Dropzone */}
      <div className="warm-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white">
              Smart CSV Dropzone
            </h3>
            <p className="text-xs text-[#5C6F68]">
              Preview & verify column mappings before committing locally
            </p>
          </div>
          {batches.length === 0 && (
            <button
              type="button"
              onClick={onSeedDemo}
              disabled={busyDemo}
              className="px-3.5 py-1.5 rounded-full bg-[#0C1B18] hover:bg-[#152C27] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
              Load 6-Month Demo
            </button>
          )}
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFile(f);
          }}
          onClick={() => fileRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl p-7 text-center cursor-pointer transition-all ${
            dragging
              ? "border-[#0D9488] bg-[#DFF3EC]/45"
              : "border-[#9EB5AA] dark:border-white/15 bg-white/60 dark:bg-slate-950/30 hover:border-[#0D9488]"
          }`}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              e.target.value = "";
            }}
          />
          <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-[#DFF3EC] text-[#0F766E] flex items-center justify-center">
            <UploadCloud className="w-6 h-6" />
          </div>
          <p className="text-xs font-bold text-[#0C1B18] dark:text-slate-200">
            {uploading ? "Analyzing CSV columns..." : "Drop bank CSV here or click to browse"}
          </p>
          <p className="text-[11px] text-[#5C6F68] mt-1">
            Processed 100% locally · SHA-256 deduplicated
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-2xl bg-[#FEF0D8] text-[#B45309] text-xs font-medium">
            {error}
          </div>
        )}

        {result && (
          <div className="p-3.5 rounded-2xl bg-[#DFF3EC] text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#0F766E]">
              <CheckCircle2 className="w-4 h-4" />
              Imported {result.filename}
            </div>
            <div className="text-[#0F766E]/85 tabular-nums">
              {result.rows_inserted} inserted · {result.rows_deduped} duplicates skipped ·{" "}
              {result.needs_review_count} needs review · {result.alerts_created} alerts found
            </div>
          </div>
        )}
      </div>

      {/* Import History + Undo Import */}
      <div className="warm-card p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white">
            Import History
          </h3>
          <p className="text-xs text-[#5C6F68]">
            1-click Undo Import removes the entire batch and its transactions cleanly
          </p>
        </div>

        {batches.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#5C6F68]">
            No CSV batches imported yet.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
            {batches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/85 dark:bg-slate-950/40 shadow-sm text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="p-2 rounded-xl bg-[#DFF3EC] text-[#0F766E] shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-[#0C1B18] dark:text-slate-200 truncate">
                      {b.filename}
                    </div>
                    <div className="text-[11px] text-[#5C6F68] tabular-nums">
                      {b.rows_inserted} inserted · {b.rows_deduped} skipped
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleUndo(b.id)}
                  className="warm-pill px-3 py-1.5 hover:bg-[#FEF0D8] hover:text-[#B45309] text-[11px] font-semibold flex items-center gap-1 shrink-0 transition"
                >
                  <Trash2 className="w-3 h-3" />
                  Undo Import
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CSV Column-Mapper Preview Modal */}
      {previewData && pendingFile && (
        <div className="fixed inset-0 z-50 bg-[#0C1B18]/45 backdrop-blur-md flex items-center justify-center p-4">
          <div className="warm-card w-full max-w-3xl p-6 space-y-4 bg-[#FBFCFB]/95 dark:bg-slate-900/95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0C1B18] dark:text-white">
                  Verify CSV Column Mapping — {previewData.filename}
                </h3>
                <p className="text-xs text-[#5C6F68]">
                  {previewData.rows_total} rows detected · Previewing first {previewData.preview_rows.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingFile(null);
                  setPreviewData(null);
                }}
                className="warm-pill p-1.5 text-[#5C6F68] hover:text-[#0C1B18]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
              {(
                [
                  ["date_col", "Date"],
                  ["description_col", "Description"],
                  ["amount_col", "Amount"],
                  ["debit_col", "Debit"],
                  ["credit_col", "Credit"],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <label className="font-semibold text-[#5C6F68]">{label}</label>
                  <select
                    value={colMap[key]}
                    onChange={(e) =>
                      void handleRemapPreview({ ...colMap, [key]: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-[#C7D3CC] bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="">(Auto / None)</option>
                    {previewData.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#C7D3CC]/60">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#E8EFEA] text-[#5C6F68] uppercase">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Merchant</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#C7D3CC]/40 bg-white/80">
                  {previewData.preview_rows.map((r, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 tabular-nums text-[#5C6F68]">{r.tx_date}</td>
                      <td className="px-3 py-2 font-semibold text-[#0C1B18]">{r.clean_merchant}</td>
                      <td className="px-3 py-2">{r.category_name}</td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums">
                        {r.direction === "credit" ? "+" : "-"}
                        {r.amount.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#C7D3CC]/50">
              <button
                type="button"
                onClick={() => {
                  setPendingFile(null);
                  setPreviewData(null);
                }}
                className="warm-pill px-4 py-1.5 text-xs font-semibold text-[#0C1B18]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmImport()}
                disabled={uploading}
                className="px-4 py-1.5 rounded-full bg-[#0C1B18] hover:bg-[#152C27] text-white text-xs font-semibold"
              >
                {uploading ? "Importing..." : `Confirm Import (${previewData.rows_total} rows)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
