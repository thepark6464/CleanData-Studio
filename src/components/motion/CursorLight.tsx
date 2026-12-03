import React, { useEffect, useRef, useState } from 'react';

const OUTER_HALO_RADIUS = 410;
const INNER_CORE_RADIUS = 170;
const LERP_SPEED = 18;
const SETTLE_EPSILON = 0.25;

export const CursorLight: React.FC = () => {
  const outerHaloRef = useRef<HTMLDivElement | null>(null);
  const innerCoreRef = useRef<HTMLDivElement | null>(null);

  const [isLit, setIsLit] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const isLitRef = useRef(false);
  const hasPositionRef = useRef(false);
  const targetPosRef = useRef({ x: 0, y: 0 });
  const currentPosRef = useRef({ x: 0, y: 0 });
  const corePosRef = useRef({ x: 0, y: 0 });
  const rafIdRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('matchMedia' in window)) {
      return;
    }

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReducedMotion(motionQuery.matches);
    syncMotion();

    motionQuery.addEventListener('change', syncMotion);
    return () => {
      motionQuery.removeEventListener('change', syncMotion);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const isCoarsePointer =
      'matchMedia' in window && window.matchMedia('(hover: none) and (pointer: coarse)').matches;

    const applyTransforms = (outerX: number, outerY: number, coreX: number, coreY: number) => {
      if (outerHaloRef.current) {
        outerHaloRef.current.style.transform = `translate3d(${outerX - OUTER_HALO_RADIUS}px, ${
          outerY - OUTER_HALO_RADIUS
        }px, 0)`;
      }
      if (innerCoreRef.current) {
        innerCoreRef.current.style.transform = `translate3d(${coreX - INNER_CORE_RADIUS}px, ${
          coreY - INNER_CORE_RADIUS
        }px, 0)`;
      }
    };

    const stopLoop = () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      lastTimeRef.current = null;
    };

    const tick = (now: number) => {
      const prevTime = lastTimeRef.current ?? now;
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      lastTimeRef.current = now;

      const outerAlpha = 1 - Math.exp(-LERP_SPEED * 0.65 * dt);
      const coreAlpha = 1 - Math.exp(-LERP_SPEED * 1.45 * dt);

      const target = targetPosRef.current;
      const curr = currentPosRef.current;
      const core = corePosRef.current;

      curr.x += (target.x - curr.x) * outerAlpha;
      curr.y += (target.y - curr.y) * outerAlpha;
      core.x += (target.x - core.x) * coreAlpha;
      core.y += (target.y - core.y) * coreAlpha;

      applyTransforms(curr.x, curr.y, core.x, core.y);

      const outerSettled =
        Math.abs(target.x - curr.x) < SETTLE_EPSILON &&
        Math.abs(target.y - curr.y) < SETTLE_EPSILON;
      const coreSettled =
        Math.abs(target.x - core.x) < SETTLE_EPSILON &&
        Math.abs(target.y - core.y) < SETTLE_EPSILON;

      if (outerSettled && coreSettled) {
        curr.x = target.x;
        curr.y = target.y;
        core.x = target.x;
        core.y = target.y;
        applyTransforms(curr.x, curr.y, core.x, core.y);
        stopLoop();
        return;
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    const ensureLoop = () => {
      if (reducedMotion || rafIdRef.current !== null) return;
      lastTimeRef.current = null;
      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    const turnLightsOn = (clientX: number, clientY: number) => {
      targetPosRef.current = { x: clientX, y: clientY };

      if (!hasPositionRef.current || reducedMotion) {
        hasPositionRef.current = true;
        currentPosRef.current = { x: clientX, y: clientY };
        corePosRef.current = { x: clientX, y: clientY };
        applyTransforms(clientX, clientY, clientX, clientY);
      } else {
        ensureLoop();
      }

      if (!isLitRef.current) {
        isLitRef.current = true;
        setIsLit(true);
      }
    };

    const turnLightsOff = () => {
      if (!isLitRef.current) return;
      isLitRef.current = false;
      hasPositionRef.current = false;
      setIsLit(false);
      stopLoop();
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || isCoarsePointer) {
        turnLightsOff();
        return;
      }
      turnLightsOn(e.clientX, e.clientY);
    };

    const handlePointerEnter = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || isCoarsePointer) return;
      turnLightsOn(e.clientX, e.clientY);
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

    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('pointerenter', handlePointerEnter, { passive: true });
    document.documentElement.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('blur', turnLightsOff);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopLoop();
      document.removeEventListener('pointermove', handlePointerMove);
      document.documentElement.removeEventListener('pointerenter', handlePointerEnter);
      document.documentElement.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('blur', turnLightsOff);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [reducedMotion]);

  return (
    <div
      aria-hidden="true"
      data-lights-active={isLit ? 'true' : 'false'}
      className={`pointer-events-none fixed inset-0 z-30 overflow-hidden mix-blend-screen transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isLit ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Ambient site canopy glow that wakes smoothly when cursor enters the site */}
      <div className="cursor-canopy-glow absolute inset-0" />

      {!reducedMotion && (
        <>
          {/* Wide atmospheric aurora halo tracking cursor */}
          <div
            ref={outerHaloRef}
            className="cursor-outer-halo absolute left-0 top-0 h-[820px] w-[820px] rounded-full will-change-transform [transform:translate3d(-9999px,-9999px,0)]"
          />

          {/* Focused soft inner cursor beam */}
          <div
            ref={innerCoreRef}
            className="cursor-inner-core absolute left-0 top-0 h-[340px] w-[340px] rounded-full will-change-transform [transform:translate3d(-9999px,-9999px,0)]"
          />
        </>
      )}
    </div>
  );
};
