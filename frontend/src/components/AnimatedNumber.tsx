import React, { useEffect } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { formatMoney } from "../api/client";

interface AnimatedNumberProps {
  value: number;
  currency?: string;
  format?: "money" | "percent" | "integer";
  className?: string;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  currency = "INR",
  format = "money",
  className = "",
}) => {
  const mv = useMotionValue(value);
  const spring = useSpring(mv, { stiffness: 120, damping: 20, mass: 0.8 });

  useEffect(() => {
    mv.set(value);
  }, [value, mv]);

  const display = useTransform(spring, (latest) => {
    if (format === "percent") return `${Math.round(latest)}%`;
    if (format === "integer") return `${Math.round(latest)}`;
    return formatMoney(latest, currency);
  });

  return <motion.span className={`tabular-nums ${className}`}>{display}</motion.span>;
};
