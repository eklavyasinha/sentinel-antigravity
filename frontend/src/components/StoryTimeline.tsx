import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { EditorialReveal } from '../motion/primitives';

interface StoryTimelineProps {
  timelineFocus: 'v1' | 'v2';
  onChangeTimelineFocus: (focus: 'v1' | 'v2') => void;
}

/**
 * Full-section scroll-driven SVG story progression inspired by Marble's `.how` choreography.
 * The SVG path spans the full height of the section (`position: absolute; inset: 0`),
 * draws progressively as the user scrolls, and syncs a dual-ring SVG marker (`getPointAtLength`)
 * pinned near viewport center alongside the active Sentinel story step.
 */
export const StoryTimeline: React.FC<StoryTimelineProps> = ({
  timelineFocus,
  onChangeTimelineFocus,
}) => {
  const reduce = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const haloRef = useRef<SVGCircleElement>(null);
  const coreRef = useRef<SVGCircleElement>(null);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);

  const [dims, setDims] = useState({ width: 1440, height: 3100 });
  const [activeStep, setActiveStep] = useState(0);

  // Measure section dimensions responsively so the SVG path spans 100% of `.how` height
  useEffect(() => {
    const el = sectionRef.current;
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
  }, []);

  const isMobile = dims.width < 560;
  const isTablet = dims.width >= 560 && dims.width < 768;
  const strokeWidth = isMobile ? 22 : isTablet ? 38 : 58;
  const haloR = isMobile ? 15 : isTablet ? 24 : 34;
  const coreR = isMobile ? 9.5 : isTablet ? 16 : 24;

  // Build sweeping 5-segment cubic Bézier S-curve matching Marble's proportions along left rail
  const pathD = useMemo(() => {
    const w = dims.width;
    const h = dims.height;
    const xBase = isMobile ? 32 : isTablet ? w * 0.14 : w * 0.2;
    const amp = isMobile ? 9 : isTablet ? w * 0.032 : w * 0.044;

    const xLeft = xBase - amp;
    const xRight = xBase + amp;

    const y1 = h * 0.23;
    const y2 = h * 0.45;
    const y3 = h * 0.67;
    const y4 = h * 0.89;

    return [
      `M ${xBase.toFixed(1)} 0`,
      `C ${(xBase - amp * 0.18).toFixed(1)} ${(y1 * 0.18).toFixed(1)}, ${xLeft.toFixed(1)} ${(y1 * 0.68).toFixed(1)}, ${(xLeft + amp * 0.12).toFixed(1)} ${y1.toFixed(1)}`,
      `C ${(xLeft + amp * 0.35).toFixed(1)} ${(y1 + (y2 - y1) * 0.36).toFixed(1)}, ${xRight.toFixed(1)} ${(y1 + (y2 - y1) * 0.64).toFixed(1)}, ${xRight.toFixed(1)} ${y2.toFixed(1)}`,
      `C ${xRight.toFixed(1)} ${(y2 + (y3 - y2) * 0.36).toFixed(1)}, ${xLeft.toFixed(1)} ${(y2 + (y3 - y2) * 0.64).toFixed(1)}, ${xLeft.toFixed(1)} ${y3.toFixed(1)}`,
      `C ${xLeft.toFixed(1)} ${(y3 + (y4 - y3) * 0.38).toFixed(1)}, ${(xRight - amp * 0.15).toFixed(1)} ${(y3 + (y4 - y3) * 0.72).toFixed(1)}, ${xRight.toFixed(1)} ${y4.toFixed(1)}`,
      `C ${(xRight + amp * 0.16).toFixed(1)} ${(y4 + (h - y4) * 0.48).toFixed(1)}, ${(xBase + amp * 0.2).toFixed(1)} ${(y4 + (h - y4) * 0.82).toFixed(1)}, ${xBase.toFixed(1)} ${h.toFixed(1)}`,
    ].join(' ');
  }, [dims.width, dims.height, isMobile, isTablet]);

  // Scroll-synchronized path drawing + getPointAtLength dual-dot tracking + active step detection
  useEffect(() => {
    const pathEl = pathRef.current;
    const sectionEl = sectionRef.current;
    const haloEl = haloRef.current;
    const coreEl = coreRef.current;
    if (!pathEl || !sectionEl || !haloEl || !coreEl) return;

    const totalLen = pathEl.getTotalLength();
    pathEl.style.strokeDasharray = `${totalLen}`;

    if (reduce) {
      pathEl.style.strokeDashoffset = '0';
      haloEl.style.opacity = '0';
      coreEl.style.opacity = '0';
      return;
    }

    let raf = 0;

    const syncScroll = () => {
      raf = 0;
      const rect = sectionEl.getBoundingClientRect();
      const vh = window.innerHeight;
      // Pin leading tip near ~43% of viewport height
      const targetY = vh * 0.43 - rect.top;

      let drawLen = 0;
      if (targetY <= 0) {
        drawLen = 0;
      } else if (targetY >= dims.height) {
        drawLen = totalLen;
      } else {
        // Binary search monotonic Y along curve to match scroll height accurately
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

      pathEl.style.strokeDashoffset = `${Math.max(0, totalLen - drawLen)}`;

      const pt = pathEl.getPointAtLength(drawLen);
      haloEl.setAttribute('cx', pt.x.toFixed(1));
      haloEl.setAttribute('cy', pt.y.toFixed(1));
      coreEl.setAttribute('cx', pt.x.toFixed(1));
      coreEl.setAttribute('cy', pt.y.toFixed(1));

      const activeDot = targetY > 24 && targetY < dims.height - 24;
      haloEl.style.opacity = activeDot ? '1' : '0';
      coreEl.style.opacity = activeDot ? '1' : '0';

      // Determine which step is closest to the viewport focal band
      let bestIdx = 0;
      let bestDist = Infinity;
      const focalY = vh * 0.45;
      stepRefs.current.forEach((li, idx) => {
        if (!li) return;
        const r = li.getBoundingClientRect();
        const center = r.top + r.height * 0.5;
        const dist = Math.abs(center - focalY);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      });
      setActiveStep((prev) => (prev !== bestIdx ? bestIdx : prev));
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
  }, [pathD, dims.height, reduce]);

  const stepClass = (idx: number) =>
    `min-h-[60vh] md:min-h-[78vh] flex flex-col justify-center py-8 ml-[52px] md:ml-[38%] md:w-[56%] transition-opacity duration-500 ${
      activeStep === idx || reduce ? 'opacity-100' : 'opacity-60'
    }`;

  return (
    <section
      ref={sectionRef}
      aria-label="Welcome to Sentinel"
      className="relative px-4 sm:px-6 pt-24 sm:pt-28 pb-10 overflow-visible"
    >
      {/* Marble-style crimson architectural tab on upper edge of cream sheet */}
      <div
        className="hidden sm:block absolute -top-[14px] right-[17%] w-[92px] h-[28px] bg-[#FA0E1C]/90 rotate-[5deg] rounded-[3px] pointer-events-none"
        aria-hidden="true"
      />

      {/* Full-Section Absolute Scroll-Driven SVG Line */}
      <svg
        viewBox={`0 0 ${dims.width} ${dims.height}`}
        className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-0"
        aria-hidden="true"
      >
        <path
          d={pathD}
          fill="none"
          stroke="rgba(250, 14, 28, 0.12)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          ref={pathRef}
          d={pathD}
          fill="none"
          stroke="#FA0E1C"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          ref={haloRef}
          r={haloR}
          fill="rgba(250, 14, 28, 0.18)"
          style={{ opacity: 0, transition: 'opacity 0.35s ease' }}
        />
        <circle
          ref={coreRef}
          r={coreR}
          fill="#FFFFFF"
          style={{ opacity: 0, transition: 'opacity 0.35s ease' }}
        />
      </svg>

      {/* Content Layer above SVG Line */}
      <div className="max-w-[1080px] mx-auto relative z-10">
        <EditorialReveal>
          <h2 className="font-serif font-normal text-center text-[clamp(48px,10vw,144px)] leading-[1.02] tracking-[-0.04em] text-[#1C1A17] mb-6 sm:mb-10">
            Welcome to Sentinel<span className="text-[#FA0E1C]">.</span>
          </h2>
        </EditorialReveal>

        <ol className="list-none m-0 p-0 relative z-10">
          {/* STEP 01 */}
          <li
            ref={(el) => {
              stepRefs.current[0] = el;
            }}
            data-step="1"
            className={stepClass(0)}
          >
            <EditorialReveal className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="font-sans font-bold text-[13px] tracking-[0.14em] text-[#FA0E1C]">01</span>
                {activeStep === 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FA0E1C]/10 text-[#B8000C] font-mono text-[10px] font-semibold">
                    BASELINE DIAGNOSIS
                  </span>
                )}
              </div>
              <h3 className="font-sans font-semibold text-2xl sm:text-[28px] leading-[1.2] text-[#1C1A17] max-w-[440px]">
                Naive planning breaks when constraints collide
              </h3>
              <p className="text-[16px] sm:text-[17px] leading-[1.6] text-[#46423A] max-w-[460px]">
                In Nova City, a FIFO greedy planner sends scarce boats to dry extractions, overflows Riverside Shelter past 90 beds, and leaves critical South Quay Marsh uncovered.
              </p>

              <div className="pt-2 inline-flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onChangeTimelineFocus('v1')}
                  className={`px-4 py-2 rounded-full text-xs font-medium border transition ${
                    timelineFocus === 'v1'
                      ? 'bg-[#FA0E1C]/12 border-[#FA0E1C] text-[#B8000C]'
                      : 'bg-[#FBF8F1] border-black/10 text-[#46423A]'
                  }`}
                >
                  Plan v1 Greedy (61.7 / 100)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTimelineFocus('v2')}
                  className={`px-4 py-2 rounded-full text-xs font-medium border transition ${
                    timelineFocus === 'v2'
                      ? 'bg-[#1C1A17] border-[#1C1A17] text-white'
                      : 'bg-[#FBF8F1] border-black/10 text-[#46423A]'
                  }`}
                >
                  Plan v2 Constraint-Aware (100 / 100)
                </button>
              </div>

              <div className="mt-3 p-5 rounded-[22px] bg-[#FBF8F1] border border-black/[0.07] max-w-[440px] text-sm text-[#1C1A17]">
                {timelineFocus === 'v1' ? (
                  <div className="space-y-1.5">
                    <div className="font-mono text-xs text-[#FA0E1C] font-semibold">EVALUATOR VERDICT: NEEDS_REVISION</div>
                    <div>• INC-07 (Critical water_rescue) left UNCOVERED</div>
                    <div>• SH-RIVERSIDE overloaded at 109 / 90 (+19 overflow)</div>
                    <div>• U-AMB-1 tied up on low-acuity screening before St. Jude</div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="font-mono text-xs text-emerald-700 font-semibold">EVALUATOR VERDICT: APPROVED_PROPOSAL</div>
                    <div>• 9 / 9 incidents covered with zero double-booking</div>
                    <div>• Boats reserved for submerged South Quay Marsh via E-SF1</div>
                    <div>• Evacuees balanced across Riverside, Docklands, and Metro</div>
                  </div>
                )}
              </div>
            </EditorialReveal>
          </li>

          {/* STEP 02 */}
          <li
            ref={(el) => {
              stepRefs.current[1] = el;
            }}
            data-step="2"
            className={stepClass(1)}
          >
            <EditorialReveal className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="font-sans font-bold text-[13px] tracking-[0.14em] text-[#FA0E1C]">02</span>
                {activeStep === 1 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FA0E1C]/10 text-[#B8000C] font-mono text-[10px] font-semibold">
                    MULTI-AGENT ORCHESTRATION
                  </span>
                )}
              </div>
              <h3 className="font-sans font-semibold text-2xl sm:text-[28px] leading-[1.2] text-[#1C1A17] max-w-[440px]">
                Six specialized agents share one state
              </h3>
              <p className="text-[16px] sm:text-[17px] leading-[1.6] text-[#46423A] max-w-[460px]">
                The Command Orchestrator decomposes the crisis into a structured DAG—running Triage and BM25 Knowledge retrieval concurrently before invoking Dijkstra Routing, Resource Allocation, and deterministic Evaluation.
              </p>

              <div className="mt-3 p-5 rounded-[22px] bg-[#05192C] text-[#EAF4FB] border border-black/15 max-w-[440px] space-y-3">
                <div className="flex items-center justify-between text-[10px] font-mono text-sky-300">
                  <span>PARALLEL &amp; SEQUENTIAL DAG</span>
                  <span>19 VALIDATED TOOLS</span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="px-3 py-2 rounded-[12px] bg-white/[0.06] border border-white/10">Orchestrator</div>
                  <div className="px-3 py-2 rounded-[12px] bg-white/[0.06] border border-white/10">Incident Triage</div>
                  <div className="px-3 py-2 rounded-[12px] bg-white/[0.06] border border-white/10">Knowledge / BM25</div>
                  <div className="px-3 py-2 rounded-[12px] bg-white/[0.06] border border-white/10">Dijkstra Routing</div>
                  <div className="px-3 py-2 rounded-[12px] bg-white/[0.06] border border-white/10">Resource Allocator</div>
                  <div className="px-3 py-2 rounded-[12px] bg-[#FA0E1C]/20 border border-[#FA0E1C]/45 text-red-200">
                    Evaluator / Critic
                  </div>
                </div>
              </div>
            </EditorialReveal>
          </li>

          {/* STEP 03 */}
          <li
            ref={(el) => {
              stepRefs.current[2] = el;
            }}
            data-step="3"
            className={stepClass(2)}
          >
            <EditorialReveal className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="font-sans font-bold text-[13px] tracking-[0.14em] text-[#FA0E1C]">03</span>
                {activeStep === 2 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FA0E1C]/10 text-[#B8000C] font-mono text-[10px] font-semibold">
                    ADAPTIVE REPLANNING
                  </span>
                )}
              </div>
              <h3 className="font-sans font-semibold text-2xl sm:text-[28px] leading-[1.2] text-[#1C1A17] max-w-[440px]">
                When Bridge B3 falls, only impacted missions replan
              </h3>
              <p className="text-[16px] sm:text-[17px] leading-[1.6] text-[#46423A] max-w-[460px]">
                Mid-crisis events invalidate only affected routes and full shelters while keeping valid assignments ACTIVE—detouring ambulances across Bridge B1 and shifting Harbor evacuations to Harbor-side U-EVAC-3.
              </p>

              <div className="mt-3 p-5 rounded-[22px] bg-[#FBF8F1] border border-black/[0.07] max-w-[440px] font-mono text-xs space-y-2.5">
                <div className="flex justify-between text-[#B8000C] font-semibold">
                  <span>B3 BLOCKED + RIVERSIDE FULL</span>
                  <span>PLAN v3</span>
                </div>
                <div className="pt-2 border-t border-black/[0.07] space-y-1.5 text-[#1C1A17]">
                  <div>→ U-AMB-1 detoured over North Bridge B1</div>
                  <div>→ INC-03 reallocated U-EVAC-1 → U-EVAC-3</div>
                  <div>→ INC-04 diverted to Docklands Shelter</div>
                  <div className="text-emerald-700 font-semibold">✓ 4 unaffected assignments preserved ACTIVE</div>
                </div>
              </div>
            </EditorialReveal>
          </li>

          {/* STEP 04 */}
          <li
            ref={(el) => {
              stepRefs.current[3] = el;
            }}
            data-step="4"
            className={stepClass(3)}
          >
            <EditorialReveal className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="font-sans font-bold text-[13px] tracking-[0.14em] text-[#FA0E1C]">04</span>
                {activeStep === 3 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FA0E1C]/10 text-[#B8000C] font-mono text-[10px] font-semibold">
                    HUMAN APPROVAL GATE
                  </span>
                )}
              </div>
              <h3 className="font-sans font-semibold text-2xl sm:text-[28px] leading-[1.2] text-[#1C1A17] max-w-[440px]">
                No simulated dispatch executes without human approval
              </h3>
              <p className="text-[16px] sm:text-[17px] leading-[1.6] text-[#46423A] max-w-[460px]">
                Every initial or revised plan pauses cleanly in{' '}
                <code className="font-mono text-sm bg-[#EFE9DB] px-1.5 py-0.5 rounded">PROPOSED</code> status until an operator inspects the diff and approves simulated execution.
              </p>

              <div className="mt-3 p-5 rounded-[22px] bg-[#FBF8F1] border border-black/[0.07] max-w-[440px] flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-mono text-[10px] uppercase text-[#6F6A5E]">Execution Guard</div>
                  <div className="text-xs font-semibold text-[#1C1A17]">PROPOSED → Operator Sign-Off → ACTIVE</div>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#1C1A17] text-white font-mono text-[10px] shrink-0">
                  403 If Unapproved
                </span>
              </div>
            </EditorialReveal>
          </li>
        </ol>
      </div>
    </section>
  );
};
