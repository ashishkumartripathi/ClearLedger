import React, { useState } from "react";
import { api } from "../api/client";
import { MonochromeFieldCanvas } from "../components/MonochromeFieldCanvas";

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const [modeName, setModeName] = useState("INTERFERENCE");
  const [seedHex, setSeedHex] = useState("0x4A9F2C");
  const [mutateTrigger, setMutateTrigger] = useState(0);
  const [seeding, setSeeding] = useState(false);

  const handleLaunchDemo = async () => {
    if (seeding) return;
    setSeeding(true);
    try {
      await api.seedDemo();
      onNavigate("/app");
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#030303] text-white overflow-hidden select-none">
      {/* Infinite-Horizon Full-Screen 3D Kinetic Architectural Monolith Field */}
      <MonochromeFieldCanvas
        mutateTrigger={mutateTrigger}
        onTelemetryChange={({ modeName: m, seedHex: s }) => {
          setModeName(m);
          setSeedHex(s);
        }}
      />

      {/* Editorial Monochrome Overlay */}
      <div className="pointer-events-none relative z-10 min-h-screen flex flex-col justify-between px-6 sm:px-10 py-6 max-w-7xl mx-auto">
        {/* Top Minimal Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="pointer-events-auto flex items-center gap-3">
            <span className="h-8 w-8 rounded-lg bg-white text-black font-extrabold text-xs flex items-center justify-center tracking-tight">
              CL
            </span>
            <span className="font-mono text-xs tracking-[0.22em] text-neutral-200 uppercase">
              CL / CLEARLEDGER
            </span>
          </div>

          <div className="hidden md:flex items-center gap-3 font-mono text-[11px] text-neutral-400 tracking-wider">
            <span>
              MODE // <strong className="text-neutral-200">{modeName}</strong>
            </span>
            <span className="text-neutral-700">·</span>
            <span>
              SEED <strong className="text-neutral-200">{seedHex}</strong>
            </span>
            <span className="text-neutral-700">·</span>
            <span className="text-neutral-300">CLICK TO IMPULSE</span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("/app")}
            className="pointer-events-auto px-4 py-2 rounded-full border border-white/25 bg-[#030303]/70 backdrop-blur-xl text-xs font-mono tracking-wider text-white hover:bg-white hover:text-black transition"
          >
            [ ENTER APP → ]
          </button>
        </header>

        {/* Center-Left Hero with subtle dark radial scrim over full-screen 3D */}
        <main className="relative my-auto py-12 max-w-2xl space-y-6">
          <div className="pointer-events-none absolute -inset-x-10 -inset-y-8 -z-10 bg-[radial-gradient(ellipse_at_center,rgba(3,3,3,0.72)_0%,transparent_72%)]" />
          <p className="font-mono text-[11px] sm:text-xs tracking-[0.25em] text-neutral-400 uppercase">
            ZERO-LOGIN · GLASS-BOX EXPENSE INTELLIGENCE
          </p>

          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight leading-[1.03] text-white">
            See every rupee.
            <br />
            <span className="text-[#A3A3A3]">Own every byte.</span>
          </h1>

          <p className="text-sm sm:text-base text-[#A3A3A3] max-w-xl leading-relaxed">
            Deterministic rules, calibrated ML, and personal anomaly notices—running locally with
            zero bank logins.
          </p>

          <div className="pointer-events-auto flex flex-wrap items-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={() => onNavigate("/app")}
              className="px-6 py-3 rounded-full bg-white text-black hover:bg-neutral-200 text-xs sm:text-sm font-bold tracking-tight transition shadow-[0_0_30px_rgba(255,255,255,0.2)]"
            >
              Enter ClearLedger →
            </button>

            <button
              type="button"
              onClick={handleLaunchDemo}
              disabled={seeding}
              className="px-6 py-3 rounded-full bg-white/10 backdrop-blur-md border border-white/25 text-white hover:bg-white/20 text-xs sm:text-sm font-semibold tracking-tight transition disabled:opacity-50"
            >
              {seeding ? "Seeding 6-Month Demo..." : "Launch 6-Month Demo →"}
            </button>
          </div>
        </main>

        {/* Bottom 3-Pillar Monochrome Strip + Mutate Pattern Pill */}
        <footer className="pb-2 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="pointer-events-auto grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 max-w-4xl">
            <div className="rounded-2xl bg-[#050505]/70 backdrop-blur-xl border border-white/15 px-4 py-3.5">
              <div className="font-mono text-[10px] tracking-widest text-neutral-400 uppercase">
                01 / 3-Tier Glass-Box ML
              </div>
              <div className="mt-1 text-xs font-medium text-neutral-200">
                User Rules → Transparent Heuristics → Calibrated LinearSVC
              </div>
            </div>

            <div className="rounded-2xl bg-[#050505]/70 backdrop-blur-xl border border-white/15 px-4 py-3.5">
              <div className="font-mono text-[10px] tracking-widest text-neutral-400 uppercase">
                02 / Personal MAD + IsolationForest
              </div>
              <div className="mt-1 text-xs font-medium text-neutral-200">
                Neutral informational notices computed strictly on your own history
              </div>
            </div>

            <div className="rounded-2xl bg-[#050505]/70 backdrop-blur-xl border border-white/15 px-4 py-3.5">
              <div className="font-mono text-[10px] tracking-widest text-neutral-400 uppercase">
                03 / Local CSV + Instant Reports
              </div>
              <div className="mt-1 text-xs font-medium text-neutral-200">
                SHA-256 deduplicated imports and 1-click XLSX, CSV, & PDF exports
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMutateTrigger((n) => n + 1)}
            className="pointer-events-auto mb-2 self-start lg:self-end px-4 py-2.5 rounded-full bg-[#050505]/75 backdrop-blur-xl border border-white/20 text-xs font-mono text-neutral-200 hover:bg-white hover:text-black transition shrink-0"
          >
            Mutate Pattern
          </button>
        </footer>
      </div>
    </div>
  );
};
