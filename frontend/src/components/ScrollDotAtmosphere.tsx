import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

interface ScrollDotAtmosphereProps {
  containerRef: React.RefObject<HTMLDivElement>;
}

/**
 * Scroll-driven SVG curve, growing dual-ring crimson dot, and trailing particle motes
 * inspired by the original reference choreography. Purely visual overlay (`aria-hidden`)
 * that adds zero text or layout changes to the warm paper sections.
 */
export const ScrollDotAtmosphere: React.FC<ScrollDotAtmosphereProps> = ({ containerRef }) => {
  const reduce = useReducedMotion();
  const pathRef = useRef<SVGPathElement>(null);
  const trackRef = useRef<SVGPathElement>(null);
  const haloRef = useRef<SVGCircleElement>(null);
  const outerRingRef = useRef<SVGCircleElement>(null);
  const coreRef = useRef<SVGCircleElement>(null);
  const particleRefs = useRef<(SVGCircleElement | null)[]>([]);

  const [dims, setDims] = useState({ width: 1440, height: 1400 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setDims({
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [containerRef]);

  const isMobile = dims.width < 640;
  const baseHaloR = isMobile ? 14 : 24;
  const baseCoreR = isMobile ? 6 : 10;

  const pathD = useMemo(() => {
    const w = dims.width;
    const h = dims.height;
    const xBase = isMobile ? 28 : Math.min(110, w * 0.075);
    const amp = isMobile ? 10 : 28;
    const xLeft = xBase - amp;
    const xRight = xBase + amp;

    const y1 = h * 0.26;
    const y2 = h * 0.54;
    const y3 = h * 0.80;

    return [
      `M ${xBase.toFixed(1)} 20`,
      `C ${(xBase - amp * 0.25).toFixed(1)} ${(y1 * 0.35).toFixed(1)}, ${xLeft.toFixed(1)} ${(y1 * 0.72).toFixed(1)}, ${xLeft.toFixed(1)} ${y1.toFixed(1)}`,
      `C ${xLeft.toFixed(1)} ${(y1 + (y2 - y1) * 0.38).toFixed(1)}, ${xRight.toFixed(1)} ${(y1 + (y2 - y1) * 0.62).toFixed(1)}, ${xRight.toFixed(1)} ${y2.toFixed(1)}`,
      `C ${xRight.toFixed(1)} ${(y2 + (y3 - y2) * 0.38).toFixed(1)}, ${xLeft.toFixed(1)} ${(y2 + (y3 - y2) * 0.62).toFixed(1)}, ${xLeft.toFixed(1)} ${y3.toFixed(1)}`,
      `C ${xLeft.toFixed(1)} ${(y3 + (h - y3) * 0.45).toFixed(1)}, ${(xBase + amp * 0.2).toFixed(1)} ${(h - 40).toFixed(1)}, ${xBase.toFixed(1)} ${(h - 16).toFixed(1)}`,
    ].join(' ');
  }, [dims.width, dims.height, isMobile]);

  useEffect(() => {
    const pathEl = pathRef.current;
    const containerEl = containerRef.current;
    const haloEl = haloRef.current;
    const outerRingEl = outerRingRef.current;
    const coreEl = coreRef.current;
    if (!pathEl || !containerEl || !haloEl || !outerRingEl || !coreEl) return;

    const totalLen = pathEl.getTotalLength();
    pathEl.style.strokeDasharray = `${totalLen}`;

    if (reduce) {
      pathEl.style.strokeDashoffset = '0';
      haloEl.style.opacity = '0';
      outerRingEl.style.opacity = '0';
      coreEl.style.opacity = '0';
      return;
    }

    let raf = 0;

    const syncScroll = () => {
      raf = 0;
      const rect = containerEl.getBoundingClientRect();
      const vh = window.innerHeight;
      const targetY = vh * 0.48 - rect.top;

      let drawLen = 0;
      if (targetY <= 0) {
        drawLen = 0;
      } else if (targetY >= dims.height) {
        drawLen = totalLen;
      } else {
        let lo = 0;
        let hi = totalLen;
        for (let i = 0; i < 14; i++) {
          const mid = (lo + hi) * 0.5;
          const pt = pathEl.getPointAtLength(mid);
          if (pt.y < targetY) lo = mid;
          else hi = mid;
        }
        drawLen = (lo + hi) * 0.5;
      }

      const progress = totalLen > 0 ? Math.min(1, Math.max(0, drawLen / totalLen)) : 0;
      pathEl.style.strokeDashoffset = `${Math.max(0, totalLen - drawLen)}`;

      const pt = pathEl.getPointAtLength(drawLen);
      const growFactor = 0.55 + progress * 1.15;
      const currentHaloR = baseHaloR * growFactor;
      const currentOuterR = baseHaloR * (growFactor * 1.45);
      const currentCoreR = baseCoreR * (0.7 + progress * 0.85);

      haloEl.setAttribute('cx', pt.x.toFixed(1));
      haloEl.setAttribute('cy', pt.y.toFixed(1));
      haloEl.setAttribute('r', currentHaloR.toFixed(1));

      outerRingEl.setAttribute('cx', pt.x.toFixed(1));
      outerRingEl.setAttribute('cy', pt.y.toFixed(1));
      outerRingEl.setAttribute('r', currentOuterR.toFixed(1));

      coreEl.setAttribute('cx', pt.x.toFixed(1));
      coreEl.setAttribute('cy', pt.y.toFixed(1));
      coreEl.setAttribute('r', currentCoreR.toFixed(1));

      const activeDot = targetY > 12 && targetY < dims.height - 12;
      const op = activeDot ? '1' : '0';
      haloEl.style.opacity = op;
      outerRingEl.style.opacity = activeDot ? (0.28 + progress * 0.35).toFixed(2) : '0';
      coreEl.style.opacity = op;

      // Trailing/orbiting particle motes that emerge and expand as the dot travels
      const offsets = [
        { lag: 42, dx: -14, dy: -8, r: 2.2 },
        { lag: 84, dx: 16, dy: -16, r: 3.1 },
        { lag: 132, dx: -10, dy: 12, r: 2.6 },
        { lag: 186, dx: 18, dy: 6, r: 1.9 },
        { lag: 245, dx: -18, dy: -4, r: 2.4 },
      ];
      offsets.forEach((cfg, idx) => {
        const pEl = particleRefs.current[idx];
        if (!pEl) return;
        const pLen = Math.max(0, drawLen - cfg.lag);
        const pPt = pathEl.getPointAtLength(pLen);
        const swirl = Math.sin(progress * Math.PI * 4 + idx * 1.3) * 8;
        pEl.setAttribute('cx', (pPt.x + cfg.dx + swirl).toFixed(1));
        pEl.setAttribute('cy', (pPt.y + cfg.dy).toFixed(1));
        pEl.setAttribute('r', (cfg.r * (0.7 + progress * 0.7)).toFixed(2));
        pEl.style.opacity = activeDot && drawLen > cfg.lag * 0.6 ? (0.35 + progress * 0.4).toFixed(2) : '0';
      });
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(syncScroll);
    };

    syncScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [pathD, dims.height, reduce, containerRef, baseHaloR, baseCoreR]);

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-0"
      viewBox={`0 0 ${dims.width} ${dims.height}`}
      preserveAspectRatio="none"
    >
      <defs>
        <radialGradient id="sentinelScrollDotHalo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FA0E1C" stopOpacity="0.28" />
          <stop offset="65%" stopColor="#FA0E1C" stopOpacity="0.10" />
          <stop offset="100%" stopColor="#FA0E1C" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Subtle warm track */}
      <path
        ref={trackRef}
        d={pathD}
        fill="none"
        stroke="rgba(28, 26, 23, 0.055)"
        strokeWidth={isMobile ? 6 : 10}
        strokeLinecap="round"
      />

      {/* Scroll-drawn progress path */}
      <path
        ref={pathRef}
        d={pathD}
        fill="none"
        stroke="rgba(250, 14, 28, 0.22)"
        strokeWidth={isMobile ? 3 : 4.5}
        strokeLinecap="round"
      />

      {/* Trailing particle motes */}
      {[0, 1, 2, 3, 4].map((idx) => (
        <circle
          key={idx}
          ref={(el) => {
            particleRefs.current[idx] = el;
          }}
          cx={0}
          cy={0}
          r={2.5}
          fill={idx % 2 === 0 ? '#FA0E1C' : '#0B335B'}
          style={{ opacity: 0, transition: 'opacity 180ms ease' }}
        />
      ))}

      {/* Outer expanding pulse ring */}
      <circle
        ref={outerRingRef}
        cx={0}
        cy={0}
        r={baseHaloR * 1.4}
        fill="none"
        stroke="#FA0E1C"
        strokeWidth={1.25}
        strokeOpacity={0.35}
        style={{ opacity: 0, transition: 'opacity 180ms ease' }}
      />

      {/* Soft crimson radial halo */}
      <circle
        ref={haloRef}
        cx={0}
        cy={0}
        r={baseHaloR}
        fill="url(#sentinelScrollDotHalo)"
        style={{ opacity: 0, transition: 'opacity 180ms ease' }}
      />

      {/* Crisp growing crimson core dot */}
      <circle
        ref={coreRef}
        cx={0}
        cy={0}
        r={baseCoreR}
        fill="#FA0E1C"
        style={{
          opacity: 0,
          transition: 'opacity 180ms ease',
          filter: 'drop-shadow(0 0 10px rgba(250, 14, 28, 0.45))',
        }}
      />
    </svg>
  );
};
