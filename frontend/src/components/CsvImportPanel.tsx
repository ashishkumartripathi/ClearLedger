import React, { useRef, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Sparkles, Trash2, UploadCloud } from "lucide-react";
import { api } from "../api/client";
import type { CsvIngestResponse, ImportBatch } from "../types";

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
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const res = await api.ingestCsv(file, "commit");
      setResult(res);
      onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : "CSV upload failed");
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
            <h3 className="text-sm font-bold text-[#111322] dark:text-white">
              Smart CSV Dropzone
            </h3>
            <p className="text-xs text-[#8E8D8A]">
              Auto-detects date, narration, signed amount or split debit/credit columns
            </p>
          </div>
          {batches.length === 0 && (
            <button
              type="button"
              onClick={onSeedDemo}
              disabled={busyDemo}
              className="px-3.5 py-1.5 rounded-full bg-[#111322] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm hover:opacity-90 transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#F06D5B]" />
              Load 90-Day Demo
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
              ? "border-[#E85A4F] bg-[#FCE6E2]/40"
              : "border-[#D8C3A5] dark:border-white/15 bg-white/60 dark:bg-slate-950/30 hover:border-[#E85A4F]"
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
          <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-[#FCE6E2] text-[#E85A4F] flex items-center justify-center">
            <UploadCloud className="w-6 h-6" />
          </div>
          <p className="text-xs font-bold text-[#111322] dark:text-slate-200">
            {uploading ? "Parsing & categorizing CSV..." : "Drop bank CSV here or click to browse"}
          </p>
          <p className="text-[11px] text-[#8E8D8A] mt-1">
            Processed 100% locally · SHA-256 deduplicated
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-2xl bg-[#FCE6E2] text-[#E85A4F] text-xs font-medium">
            {error}
          </div>
        )}

        {result && (
          <div className="p-3.5 rounded-2xl bg-[#10B981]/10 border border-[#10B981]/25 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#047857] dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              Imported {result.filename}
            </div>
            <div className="text-[#047857]/80 dark:text-emerald-400 tabular-nums">
              {result.rows_inserted} inserted · {result.rows_deduped} duplicates skipped ·{" "}
              {result.needs_review_count} needs review · {result.alerts_created} alerts found
            </div>
          </div>
        )}
      </div>

      {/* Import History + Undo Import */}
      <div className="warm-card p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#111322] dark:text-white">
            Import History
          </h3>
          <p className="text-xs text-[#8E8D8A]">
            1-click Undo Import removes the entire batch and its transactions cleanly
          </p>
        </div>

        {batches.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#8E8D8A]">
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
                  <span className="p-2 rounded-xl bg-[#FCE6E2] text-[#E85A4F] shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-[#111322] dark:text-slate-200 truncate">
                      {b.filename}
                    </div>
                    <div className="text-[11px] text-[#8E8D8A] tabular-nums">
                      {b.rows_inserted} inserted · {b.rows_deduped} skipped
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleUndo(b.id)}
                  className="warm-pill px-3 py-1.5 hover:bg-[#FCE6E2] hover:text-[#E85A4F] text-[11px] font-semibold flex items-center gap-1 shrink-0 transition"
                >
                  <Trash2 className="w-3 h-3" />
                  Undo Import
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
