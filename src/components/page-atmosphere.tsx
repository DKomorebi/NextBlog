"use client";

import { useEffect } from "react";

export function PageAtmosphere() {
  useEffect(() => {
    const root = document.documentElement;
    const glow = document.querySelector<HTMLElement>(".cursor-glow");
    const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let scrollFrame = 0;
    let glowFrame = 0;
    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 2;
    let currentX = targetX;
    let currentY = targetY;

    const updateScroll = () => {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        const scrollable = root.scrollHeight - window.innerHeight;
        const progress = scrollable > 0 ? window.scrollY / scrollable : 0;
        root.style.setProperty("--page-progress", String(Math.min(1, Math.max(0, progress))));
        root.toggleAttribute("data-scrolled", window.scrollY > 36);
        scrollFrame = 0;
      });
    };

    const animateGlow = () => {
      currentX += (targetX - currentX) * 0.14;
      currentY += (targetY - currentY) * 0.14;
      glow?.style.setProperty("transform", `translate3d(${currentX - 150}px, ${currentY - 150}px, 0)`);
      if (Math.abs(targetX - currentX) + Math.abs(targetY - currentY) > 0.5) {
        glowFrame = requestAnimationFrame(animateGlow);
      } else {
        glowFrame = 0;
      }
    };

    const movePointer = (event: PointerEvent) => {
      if (!finePointer.matches || reducedMotion.matches || !glow) return;
      targetX = event.clientX;
      targetY = event.clientY;
      root.setAttribute("data-pointer-active", "");
      if (!glowFrame) glowFrame = requestAnimationFrame(animateGlow);
    };

    const hideGlow = (event: PointerEvent) => {
      if (!event.relatedTarget) root.removeAttribute("data-pointer-active");
    };

    updateScroll();
    const observer = new ResizeObserver(updateScroll);
    observer.observe(document.body);
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll);
    window.addEventListener("pointermove", movePointer, { passive: true });
    document.addEventListener("pointerout", hideGlow);
    return () => {
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("resize", updateScroll);
      window.removeEventListener("pointermove", movePointer);
      document.removeEventListener("pointerout", hideGlow);
      observer.disconnect();
      cancelAnimationFrame(scrollFrame);
      cancelAnimationFrame(glowFrame);
      root.style.removeProperty("--page-progress");
      root.removeAttribute("data-scrolled");
      root.removeAttribute("data-pointer-active");
    };
  }, []);

  return (
    <>
      <div className="page-atmosphere" aria-hidden="true">
        <span className="ink-wash ink-wash-a" />
        <span className="ink-wash ink-wash-b" />
        <span className="ink-wash ink-wash-c" />
        <span className="cursor-glow" />
      </div>
      <div className="reading-progress" aria-hidden="true" />
    </>
  );
}
