"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Fades cards in as they enter the viewport; disabled for users who prefer reduced motion.
export function ScrollReveal() {
  const path = usePathname();
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    document.documentElement.classList.add("reveal-on");
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("revealed"); io.unobserve(e.target); }
    }), { rootMargin: "0px 0px -40px 0px", threshold: 0.05 });
    const scan = () => document.querySelectorAll(".card:not(.revealed)").forEach((el) => io.observe(el));
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); document.documentElement.classList.remove("reveal-on"); };
  }, [path]);
  return null;
}
