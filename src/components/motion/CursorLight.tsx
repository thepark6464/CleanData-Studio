import React, { useEffect, useRef } from 'react';

const LERP_SPEED = 16;
const SETTLE_EPSILON = 0.25;
const GLASS_CARD_SELECTOR = '.glass-surface, .glass-surface-elevated, .glass-card-pro';

export const CursorLight: React.FC = () => {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const beamRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const overlayEl = overlayRef.current;
    const beamEl = beamRef.current;
    if (!overlayEl || !beamEl) return;

    const motionQuery =
      'matchMedia' in window ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const coarseQuery =
      'matchMedia' in window ? window.matchMedia('(hover: none) and (pointer: coarse)') : null;

    let reducedMotion = motionQuery?.matches ?? false;
    let isCoarse = coarseQuery?.matches ?? false;
    let isLit = false;
    let hasPosition = false;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId: number | null = null;
    let lastTime: number | null = null;
    let activeGlassEl: HTMLElement | null = null;

    const clearGlassReflection = () => {
      if (activeGlassEl) {
        activeGlassEl.style.removeProperty('--glass-mx');
        activeGlassEl.style.removeProperty('--glass-my');
        activeGlassEl = null;
      }
    };

    const updateGlassReflection = (clientX: number, clientY: number, targetEl: EventTarget | null) => {
      const nextCard =
        targetEl instanceof Element
          ? (targetEl.closest(GLASS_CARD_SELECTOR) as HTMLElement | null)
          : null;

      if (activeGlassEl && activeGlassEl !== nextCard) {
        activeGlassEl.style.removeProperty('--glass-mx');
        activeGlassEl.style.removeProperty('--glass-my');
      }

      activeGlassEl = nextCard;
      if (activeGlassEl && !reducedMotion && !isCoarse) {
        const rect = activeGlassEl.getBoundingClientRect();
        activeGlassEl.style.setProperty('--glass-mx', `${clientX - rect.left}px`);
        activeGlassEl.style.setProperty('--glass-my', `${clientY - rect.top}px`);
      }
    };

    const applyBeamVars = (x: number, y: number) => {
      beamEl.style.setProperty('--flashlight-x', `${x}px`);
      beamEl.style.setProperty('--flashlight-y', `${y}px`);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTime = null;
    };

    const tick = (now: number) => {
      const prevTime = lastTime ?? now;
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      lastTime = now;

      const alpha = 1 - Math.exp(-LERP_SPEED * dt);
      currentX += (targetX - currentX) * alpha;
      currentY += (targetY - currentY) * alpha;

      applyBeamVars(currentX, currentY);

      if (
        Math.abs(targetX - currentX) < SETTLE_EPSILON &&
        Math.abs(targetY - currentY) < SETTLE_EPSILON
      ) {
        currentX = targetX;
        currentY = targetY;
        applyBeamVars(currentX, currentY);
        stopLoop();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const turnLightsOn = (clientX: number, clientY: number, targetEl: EventTarget | null) => {
      if (reducedMotion || isCoarse) {
        return;
      }

      targetX = clientX;
      targetY = clientY;

      if (!hasPosition) {
        hasPosition = true;
        currentX = clientX;
        currentY = clientY;
        applyBeamVars(clientX, clientY);
      } else if (rafId === null) {
        lastTime = null;
        rafId = window.requestAnimationFrame(tick);
      }

      updateGlassReflection(clientX, clientY, targetEl);

      if (!isLit) {
        isLit = true;
        overlayEl.style.opacity = '1';
        overlayEl.dataset.lightsActive = 'true';
      }
    };

    const turnLightsOff = () => {
      clearGlassReflection();
      if (!isLit) return;
      isLit = false;
      hasPosition = false;
      overlayEl.style.opacity = '0';
      overlayEl.dataset.lightsActive = 'false';
      stopLoop();
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || isCoarse) {
        turnLightsOff();
        return;
      }
      turnLightsOn(e.clientX, e.clientY, e.target);
    };

    const handlePointerEnter = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || isCoarse) return;
      turnLightsOn(e.clientX, e.clientY, e.target);
    };

    const handleMouseLeave = (e: MouseEvent) => {
      if (!e.relatedTarget) {
        turnLightsOff();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        turnLightsOff();
      }
    };

    const handleMediaChange = () => {
      reducedMotion = motionQuery?.matches ?? false;
      isCoarse = coarseQuery?.matches ?? false;
      if (reducedMotion || isCoarse) {
        turnLightsOff();
      }
    };

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('pointerenter', handlePointerEnter, { passive: true });
    document.documentElement.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('blur', turnLightsOff);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionQuery?.addEventListener('change', handleMediaChange);
    coarseQuery?.addEventListener('change', handleMediaChange);

    return () => {
      stopLoop();
      clearGlassReflection();
      document.removeEventListener('pointermove', handlePointerMove);
      document.documentElement.removeEventListener('pointerenter', handlePointerEnter);
      document.documentElement.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('blur', turnLightsOff);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery?.removeEventListener('change', handleMediaChange);
      coarseQuery?.removeEventListener('change', handleMediaChange);
    };
  }, []);

  return (
    <div
      ref={overlayRef}
      aria-hidden="true"
      data-lights-active="false"
      className="pointer-events-none fixed inset-0 z-[5] overflow-hidden mix-blend-screen opacity-0 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
    >
      <div className="cursor-canopy-glow absolute inset-0" />
      <div ref={beamRef} className="cursor-flashlight-beam absolute inset-0" />
    </div>
  );
};
