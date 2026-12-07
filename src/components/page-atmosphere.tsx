"use client";

import { useEffect, useRef } from "react";

export function PageAtmosphere() {
  const atmosphereRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const atmosphere = atmosphereRef.current;
    const glow = glowRef.current;
    const header = document.querySelector<HTMLElement>("[data-site-header]");
    const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const washes = Array.from(atmosphere?.querySelectorAll<HTMLElement>("[data-ink-wash]") ?? []);
    const drift = [
      { x: "8vw", y: "5vh", scale: 1.13, duration: 28000 },
      { x: "-7vw", y: "-5vh", scale: 1.1, duration: 34000 },
      { x: "5vw", y: "-6vh", scale: 1.15, duration: 32000 },
    ];
    let washAnimations: Animation[] = [];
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
        header?.toggleAttribute("data-scrolled", window.scrollY > 36);
        scrollFrame = 0;
      });
    };

    const syncMotion = () => {
      washAnimations.forEach((animation) => animation.cancel());
      washAnimations = [];
      if (reducedMotion.matches) {
        glow?.removeAttribute("data-active");
        return;
      }
      washAnimations = washes.map((element, index) => {
        const { x, y, scale, duration } = drift[index];
        return element.animate(
          [
            { transform: "translate3d(0, 0, 0) scale(1)" },
            { transform: `translate3d(${x}, ${y}, 0) scale(${scale})` },
          ],
          { duration, direction: "alternate", iterations: Infinity, easing: "ease-in-out" },
        );
      });
    };

    const animateGlow = () => {
      currentX += (targetX - currentX) * 0.14;
      currentY += (targetY - currentY) * 0.14;
      if (glow) glow.style.transform = `translate3d(${currentX - 150}px, ${currentY - 150}px, 0)`;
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
      glow.setAttribute("data-active", "");
      if (!glowFrame) glowFrame = requestAnimationFrame(animateGlow);
    };

    const hideGlow = (event: PointerEvent) => {
      if (!event.relatedTarget) glow?.removeAttribute("data-active");
    };

    updateScroll();
    syncMotion();
    const observer = new ResizeObserver(updateScroll);
    observer.observe(document.body);
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("resize", updateScroll);
    window.addEventListener("pointermove", movePointer, { passive: true });
    document.addEventListener("pointerout", hideGlow);
    reducedMotion.addEventListener("change", syncMotion);
    return () => {
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("resize", updateScroll);
      window.removeEventListener("pointermove", movePointer);
      document.removeEventListener("pointerout", hideGlow);
      reducedMotion.removeEventListener("change", syncMotion);
      observer.disconnect();
      washAnimations.forEach((animation) => animation.cancel());
      cancelAnimationFrame(scrollFrame);
      cancelAnimationFrame(glowFrame);
      root.style.removeProperty("--page-progress");
      header?.removeAttribute("data-scrolled");
      glow?.removeAttribute("data-active");
    };
  }, []);

  const washBase = "absolute aspect-square rounded-full blur-[54px] will-change-transform";

  return (
    <>
      <div ref={atmosphereRef} className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <span
          data-ink-wash
          className={`${washBase} -top-[24vw] -left-[16vw] w-[min(64vw,860px)] bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-primary)_17%,transparent),transparent_70%)] group-data-[theme=fieldnotes-dark]/theme:opacity-55`}
        />
        <span
          data-ink-wash
          className={`${washBase} top-[10vh] -right-[18vw] w-[min(54vw,740px)] bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-info)_12%,transparent),transparent_72%)] group-data-[theme=fieldnotes-dark]/theme:opacity-65`}
        />
        <span
          data-ink-wash
          className={`${washBase} -bottom-[27vw] left-[30vw] w-[min(56vw,720px)] bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-warning)_10%,transparent),transparent_72%)] group-data-[theme=fieldnotes-dark]/theme:opacity-50`}
        />
        <span
          ref={glowRef}
          className="fixed top-0 left-0 size-[300px] rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-primary)_17%,transparent),color-mix(in_srgb,var(--color-info)_7%,transparent)_38%,transparent_72%)] opacity-0 blur-[14px] will-change-transform transition-opacity duration-[360ms] data-active:opacity-100 group-data-[theme=fieldnotes-dark]/theme:data-active:opacity-60 motion-reduce:hidden [@media(hover:none)]:hidden [@media(pointer:coarse)]:hidden"
        />
      </div>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 origin-left scale-x-[var(--page-progress,0)] bg-primary/80" aria-hidden="true" />
    </>
  );
}
