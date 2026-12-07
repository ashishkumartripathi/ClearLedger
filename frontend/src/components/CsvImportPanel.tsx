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
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Smart CSV Dropzone */}
      <div className="glass-card p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Smart CSV Dropzone
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Auto-detects date, narration, signed amount or split debit/credit columns
            </p>
          </div>
          {batches.length === 0 && (
            <button
              type="button"
              onClick={onSeedDemo}
              disabled={busyDemo}
              className="px-3 py-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm hover:brightness-105 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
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
              ? "border-indigo-500 bg-indigo-500/10"
              : "border-slate-300/70 dark:border-white/15 bg-white/40 dark:bg-slate-950/30 hover:border-indigo-400/60 hover:bg-white/65"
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
          <div className="w-11 h-11 mx-auto mb-2.5 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-400/20">
            <UploadCloud className="w-5 h-5" />
          </div>
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {uploading ? "Parsing & categorizing CSV..." : "Drop bank CSV here or click to browse"}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Processed 100% locally · SHA-256 deduplicated
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/30 text-rose-700 dark:text-rose-300 text-xs">
            {error}
          </div>
        )}

        {result && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              Imported {result.filename}
            </div>
            <div className="text-emerald-700 dark:text-emerald-400 tabular-nums">
              {result.rows_inserted} inserted · {result.rows_deduped} duplicates skipped ·{" "}
              {result.needs_review_count} needs review · {result.alerts_created} alerts found
            </div>
          </div>
        )}
      </div>

      {/* Import History + Undo Import */}
      <div className="glass-card p-5 space-y-3.5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Import History
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            1-click Undo Import removes the entire batch and its transactions cleanly
          </p>
        </div>

        {batches.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            No CSV batches imported yet.
          </div>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {batches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-white/80 dark:border-white/10 bg-white/55 dark:bg-slate-950/40 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {b.filename}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {b.rows_inserted} inserted · {b.rows_deduped} skipped
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleUndo(b.id)}
                  className="glass-pill px-3 py-1 hover:border-rose-400/50 hover:text-rose-600 text-[11px] font-medium flex items-center gap-1 shrink-0 transition"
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
