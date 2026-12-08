import React, { useRef } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { AnimatedNumber } from "./AnimatedNumber";

interface TiltHeroCardProps {
  month: string;
  currency: string;
  safeToSpendToday: number;
  budgetUsedPct: number;
  daysRemaining: number;
  totalIncome: number;
}

export const TiltHeroCard: React.FC<TiltHeroCardProps> = ({
  month,
  currency,
  safeToSpendToday,
  budgetUsedPct,
  daysRemaining,
  totalIncome,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const rawRotX = useMotionValue(0);
  const rawRotY = useMotionValue(0);
  const rotateX = useSpring(rawRotX, { stiffness: 220, damping: 22 });
  const rotateY = useSpring(rawRotY, { stiffness: 220, damping: 22 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rawRotY.set(px * 10); // ±5 deg
    rawRotX.set(-py * 10);
    el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--my", `${e.clientY - rect.top}px`);
  };

  const handleMouseLeave = () => {
    rawRotX.set(0);
    rawRotY.set(0);
  };

  return (
    <div style={{ perspective: 1000 }}>
      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        className="relative overflow-hidden rounded-[24px] bg-white dark:bg-gradient-to-br dark:from-[#1A1310] dark:via-[#121212] dark:to-[#0B0B0B] border border-[#FF5500]/25 dark:border-[#FF5500]/30 p-6 flex flex-col justify-between min-h-[240px] shadow-[0_14px_38px_-14px_rgba(255,85,0,0.16)] dark:shadow-[0_24px_54px_-18px_rgba(255,85,0,0.22),inset_0_1px_0_rgba(255,140,56,0.16)]"
      >
        {/* Top-right Ember Glow */}
        <div
          className="pointer-events-none absolute -top-14 -right-14 w-48 h-48 rounded-full blur-3xl opacity-60 dark:opacity-100"
          style={{
            background: "radial-gradient(circle, rgba(255, 85, 0, 0.22) 0%, transparent 70%)",
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-500 dark:text-[#9A9A9A]">
            Safe to Spend Today
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-[#FF5500]/10 dark:bg-[#FF5500]/15 border border-[#FF5500]/30 dark:border-[#FF5500]/35 text-[#FF5500] dark:text-[#FF8C38] text-[11px] font-mono">
            {month}
          </span>
        </div>

        <div className="relative z-10 my-2">
          <div className="text-4xl font-bold tracking-tight text-[#0A0A0A] dark:text-white font-mono">
            <AnimatedNumber value={safeToSpendToday} currency={currency} />
          </div>

          <svg viewBox="0 0 280 46" className="w-full h-11 mt-2 overflow-visible" preserveAspectRatio="none">
            <defs>
              <linearGradient id="solarSparkGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FF5500" />
                <stop offset="100%" stopColor="#FF8C38" />
              </linearGradient>
              <filter id="solarGlow" x="-20%" y="-40%" width="140%" height="180%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <path
              d="M0,34 C35,28 55,14 95,22 C135,30 165,10 210,18 C240,24 260,12 280,15"
              fill="none"
              stroke="url(#solarSparkGrad)"
              strokeWidth="2.0"
              strokeLinecap="round"
              filter="url(#solarGlow)"
            />
            <path
              d="M0,38 C45,35 80,26 125,29 C170,32 215,20 280,24"
              fill="none"
              stroke="#525252"
              strokeOpacity="0.55"
              strokeWidth="1.2"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <div className="relative z-10 grid grid-cols-3 pt-3 border-t border-neutral-200 dark:border-[#242424] text-xs">
          <div className="pr-2">
            <div className="text-neutral-500 dark:text-[#737373] font-mono text-[10px] uppercase tracking-wider">
              Budget Used
            </div>
            <div className="font-semibold text-sm font-mono text-[#0A0A0A] dark:text-[#F5F5F5] mt-0.5">
              <AnimatedNumber value={budgetUsedPct} format="percent" />
            </div>
          </div>
          <div className="px-3 border-l border-neutral-200 dark:border-[#242424]">
            <div className="text-neutral-500 dark:text-[#737373] font-mono text-[10px] uppercase tracking-wider">
              Days Left
            </div>
            <div className="font-semibold text-sm font-mono text-[#0A0A0A] dark:text-[#F5F5F5] mt-0.5">
              <AnimatedNumber value={daysRemaining} format="integer" />
            </div>
          </div>
          <div className="pl-3 border-l border-neutral-200 dark:border-[#242424]">
            <div className="text-neutral-500 dark:text-[#737373] font-mono text-[10px] uppercase tracking-wider">
              Income
            </div>
            <div className="font-semibold text-sm font-mono text-[#FF5500] dark:text-[#FF8C38] mt-0.5 truncate">
              <AnimatedNumber value={totalIncome} currency={currency} />
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
