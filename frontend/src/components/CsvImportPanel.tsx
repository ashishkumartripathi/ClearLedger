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
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Smart CSV Dropzone */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center justify-between">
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
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Load 90-Day Demo Data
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
          className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
            dragging
              ? "border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20"
              : "border-slate-200 dark:border-slate-700 hover:border-slate-400"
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
          <UploadCloud className="w-7 h-7 mx-auto text-slate-400 mb-2" />
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {uploading ? "Parsing & categorizing CSV..." : "Drop bank CSV here or click to browse"}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Processed 100% locally · SHA-256 deduplicated
          </p>
        </div>

        {error && (
          <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs">
            {error}
          </div>
        )}

        {result && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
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
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Import History
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            1-click Undo Import removes the entire batch and its transactions cleanly
          </p>
        </div>

        {batches.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            No CSV batches imported yet.
          </div>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {batches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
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
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-rose-400 hover:text-rose-600 text-[11px] font-medium flex items-center gap-1 shrink-0"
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
