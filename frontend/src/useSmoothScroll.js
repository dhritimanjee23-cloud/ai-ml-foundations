import { useEffect } from "react";

const clamp = (val, min, max) => Math.min(Math.max(val, min), max);

// Lower = heavier, longer delay (try 0.065 for dreamy, 0.12 for crisp)
const WHEEL_EASE = 0.085;
const LAG_EASE = 0.1;

function canScrollInside(target, deltaY) {
  let node = target;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight
    ) {
      const atTop = node.scrollTop <= 0;
      const atBottom =
        node.scrollTop + node.clientHeight >= node.scrollHeight - 1;
      if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) return true;
    }
    node = node.parentElement;
  }
  return false;
}

export function useSmoothScroll() {
  useEffect(() => {
    const root = document.documentElement;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const finePointer = window.matchMedia("(pointer: fine)").matches;

    // Reveal elements immediately if reduced motion is enabled
    const revealEls = document.querySelectorAll("[data-reveal]");
    if (reducedMotion) {
      revealEls.forEach((el) => el.classList.add("is-visible"));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -24px 0px" },
    );
    revealEls.forEach((el) => observer.observe(el));

    // Smooth inertia + parallax state
    let currentY = window.scrollY;
    let targetY = window.scrollY;
    let lastWrittenY = window.scrollY;
    let isWheelDriving = false;
    let rafId = null;

    const writeVars = (y, velocity) => {
      const maxScroll = Math.max(0, root.scrollHeight - window.innerHeight);
      const progress = maxScroll > 0 ? clamp(y / maxScroll, 0, 1) : 0;

      root.style.setProperty("--scroll-aura", `${(-y * 0.14).toFixed(2)}px`);
      root.style.setProperty("--scroll-grid", `${(-y * 0.26).toFixed(2)}px`);
      root.style.setProperty(
        "--scroll-hero",
        `${Math.min(36, y * 0.14).toFixed(2)}px`,
      );
      root.style.setProperty(
        "--scroll-hero-opacity",
        `${clamp(1 - y / 520, 0.28, 1).toFixed(3)}`,
      );
      root.style.setProperty(
        "--scroll-lag-soft",
        `${clamp(velocity * 0.045, -16, 16).toFixed(2)}px`,
      );
      root.style.setProperty(
        "--scroll-lag-deep",
        `${clamp(velocity * 0.085, -26, 26).toFixed(2)}px`,
      );
      root.style.setProperty("--scroll-progress", progress.toFixed(4));
    };

    const tick = () => {
      const ease = isWheelDriving ? WHEEL_EASE : LAG_EASE;
      const delta = targetY - currentY;
      currentY += delta * ease;

      if (isWheelDriving) {
        lastWrittenY = currentY;
        window.scrollTo({ top: currentY, behavior: "instant" });
      }

      if (Math.abs(delta) < 0.35) {
        currentY = targetY;
        if (isWheelDriving) {
          lastWrittenY = currentY;
          window.scrollTo({ top: currentY, behavior: "instant" });
          isWheelDriving = false;
        }
        writeVars(currentY, 0);
        rafId = null;
        return;
      }

      writeVars(currentY, delta);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onWheel = (e) => {
      if (!finePointer || e.ctrlKey) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (canScrollInside(e.target, e.deltaY)) return;

      const maxScroll = Math.max(0, root.scrollHeight - window.innerHeight);
      if (maxScroll <= 0) return;

      const unitScale =
        e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      const deltaY = e.deltaY * unitScale;

      if (!isWheelDriving) {
        targetY = window.scrollY;
        currentY = window.scrollY;
        lastWrittenY = window.scrollY;
        isWheelDriving = true;
      }

      targetY = clamp(targetY + deltaY * 0.92, 0, maxScroll);
      e.preventDefault();
      startLoop();
    };

    const onScroll = () => {
      const actualY = window.scrollY;
      // If user drags scrollbar or jumps via anchor/keyboard, yield immediately
      if (isWheelDriving && Math.abs(actualY - lastWrittenY) > 12) {
        isWheelDriving = false;
      }
      if (!isWheelDriving) {
        targetY = actualY;
        startLoop();
      }
    };

    const releaseWheelControl = (e) => {
      if (e.type === "pointerdown" && e.clientX < root.clientWidth - 20) return;
      if (
        e.type === "keydown" &&
        ![
          "ArrowDown",
          "ArrowUp",
          "PageDown",
          "PageUp",
          "Home",
          "End",
          " ",
        ].includes(e.key)
      ) {
        return;
      }
      isWheelDriving = false;
      targetY = window.scrollY;
    };

    const onResize = () => {
      const maxScroll = Math.max(0, root.scrollHeight - window.innerHeight);
      targetY = clamp(targetY, 0, maxScroll);
      writeVars(currentY, 0);
    };

    writeVars(currentY, 0);

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerdown", releaseWheelControl, {
      passive: true,
    });
    window.addEventListener("keydown", releaseWheelControl, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerdown", releaseWheelControl);
      window.removeEventListener("keydown", releaseWheelControl);
      window.removeEventListener("resize", onResize);
      [
        "--scroll-aura",
        "--scroll-grid",
        "--scroll-hero",
        "--scroll-hero-opacity",
        "--scroll-lag-soft",
        "--scroll-lag-deep",
        "--scroll-progress",
      ].forEach((prop) => root.style.removeProperty(prop));
    };
  }, []);
}
