import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';

interface HeroAtmosphereProps {
  heroRef: React.RefObject<HTMLElement>;
}

/**
 * Ambient atmospheric depth for Sentinel's Nova City horizon hero.
 * Preserves the exact existing skyline, river, beacon, and floodwater composition while adding
 * layered sky drift, spotlight sweep, water reflections, distant aerial silhouettes, subtle dust motes,
 * and gentle scroll-linked depth parallax.
 */
export const HeroAtmosphere: React.FC<HeroAtmosphereProps> = ({ heroRef }) => {
  const reduce = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  // Restrained layered depth separation on scroll
  const skyY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 72]);
  const hillsY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 42]);
  const skylineY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 20]);

  // Subtle ambient atmospheric particles (restrained dust/mist motes across horizon)
  useEffect(() => {
    if (reduce) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const motes = Array.from({ length: 34 }, (_, i) => ({
      x: ((i * 197) % 100) / 100,
      y: 0.12 + ((i * 83) % 66) / 100,
      r: 0.7 + (i % 3) * 0.55,
      vx: 0.000018 + (i % 4) * 0.000008,
      vy: -0.000006 - (i % 3) * 0.000004,
      alpha: 0.08 + (i % 5) * 0.04,
      phase: i * 0.7,
    }));

    const tick = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      for (const m of motes) {
        m.x = (m.x + m.vx) % 1;
        m.y += m.vy;
        if (m.y < 0.08) m.y = 0.76;
        const px = m.x * width;
        const py = m.y * height + Math.sin(t * 0.0008 + m.phase) * 4;
        ctx.beginPath();
        ctx.arc(px, py, m.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(234, 244, 251, ${m.alpha})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [reduce]);

  return (
    <>
      {/* Subtle 2D Atmospheric Motes */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-[2]"
        aria-hidden="true"
      />

      {/* Layered Atmospheric Sky, Hills, Skyline, Lighthouse Sweep & Living River */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 w-full h-full pointer-events-none z-[1]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="skyMist" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#A6D4F7" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#00254D" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="cloudSoft" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#EAF4FB" stopOpacity="0.22" />
            <stop offset="65%" stopColor="#C2E2FA" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#EAF4FB" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ambientGlow" cx="50%" cy="46%" r="52%">
            <stop offset="0%" stopColor="#5AA1DC" stopOpacity="0.24" />
            <stop offset="55%" stopColor="#1B4D7E" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#00254D" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="lampHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF7D6" stopOpacity="0.95" />
            <stop offset="35%" stopColor="#FA0E1C" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FA0E1C" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="beaconSweep" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#EAF4FB" stopOpacity="0.34" />
            <stop offset="60%" stopColor="#BAE0FC" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#EAF4FB" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="waterRefl" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7CC0EE" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#00254D" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="redRefl" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FA0E1C" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#00254D" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Ambient Horizon Illumination */}
        <ellipse cx="720" cy="400" rx="680" ry="300" fill="url(#ambientGlow)" />

        {/* Layer 1: Distant Sky Clouds & Atmospheric Mist (Slow Drift + Parallax) */}
        <motion.g style={{ y: skyY }}>
          <g className="animate-cloud-back" style={{ animationDelay: '-18s' }}>
            <ellipse cx="0" cy="180" rx="260" ry="44" fill="url(#cloudSoft)" />
            <ellipse cx="90" cy="172" rx="170" ry="34" fill="url(#cloudSoft)" />
          </g>
          <g className="animate-cloud-front" style={{ animationDelay: '-8s' }}>
            <ellipse cx="0" cy="275" rx="220" ry="38" fill="url(#cloudSoft)" />
            <ellipse cx="-80" cy="285" rx="150" ry="28" fill="url(#cloudSoft)" />
          </g>

          <ellipse cx="420" cy="240" rx="480" ry="70" fill="url(#skyMist)" className="animate-drift-slow" />
          <ellipse
            cx="1060"
            cy="290"
            rx="420"
            ry="60"
            fill="url(#skyMist)"
            className="animate-drift-slow"
            style={{ animationDelay: '-5s' }}
          />

          {/* Subtle Distant Silhouetted Gulls in Flight */}
          {!reduce && (
            <>
              <g transform="translate(245, 224) scale(0.85)" opacity="0.55">
                <path d="M12 7 Q6 1 0 5" fill="none" stroke="#082442" strokeWidth="1.6" strokeLinecap="round" className="animate-wing-l" />
                <path d="M14 7 Q20 1 26 5" fill="none" stroke="#082442" strokeWidth="1.6" strokeLinecap="round" className="animate-wing-r" />
              </g>
              <g transform="translate(1150, 198) scale(0.7)" opacity="0.45">
                <path d="M12 7 Q6 1 0 5" fill="none" stroke="#082442" strokeWidth="1.6" strokeLinecap="round" className="animate-wing-l" style={{ animationDelay: '-0.3s' }} />
                <path d="M14 7 Q20 1 26 5" fill="none" stroke="#082442" strokeWidth="1.6" strokeLinecap="round" className="animate-wing-r" style={{ animationDelay: '-0.3s' }} />
              </g>
              <g transform="translate(1090, 232) scale(0.55)" opacity="0.38">
                <path d="M12 7 Q6 1 0 5" fill="none" stroke="#082442" strokeWidth="1.6" strokeLinecap="round" className="animate-wing-l" style={{ animationDelay: '-0.5s' }} />
                <path d="M14 7 Q20 1 26 5" fill="none" stroke="#082442" strokeWidth="1.6" strokeLinecap="round" className="animate-wing-r" style={{ animationDelay: '-0.5s' }} />
              </g>
            </>
          )}
        </motion.g>

        {/* Layer 2: Distant Highland Ridge Silhouette + Horizon Mist */}
        <motion.g style={{ y: hillsY }}>
          <path
            d="M0 540 L120 492 L230 515 L360 465 L475 504 L590 540 L1440 540 L1440 548 L0 548 Z"
            fill="#0A2B4C"
            opacity="0.72"
          />
          <path
            d="M780 540 L910 502 L1040 520 L1190 482 L1340 512 L1440 538 L1440 545 L780 545 Z"
            fill="#0A2D4F"
            opacity="0.52"
          />
          <ellipse cx="520" cy="522" rx="220" ry="26" fill="#EAF4FB" fillOpacity="0.1" className="animate-mist-drift" />
          <ellipse
            cx="930"
            cy="526"
            rx="240"
            ry="24"
            fill="#EAF4FB"
            fillOpacity="0.08"
            className="animate-mist-drift"
            style={{ animationDelay: '-4.2s' }}
          />
        </motion.g>

        {/* Layer 3: Midtown / Harbor Skyline, Bridges B1/B3 & Sweeping Beacon */}
        <motion.g style={{ y: skylineY }}>
          <g fill="#07223E" opacity="0.92">
            <rect x="290" y="452" width="44" height="90" />
            <rect x="342" y="425" width="38" height="117" />
            <rect x="392" y="446" width="52" height="96" />
            <rect x="454" y="470" width="46" height="72" />
            <rect x="940" y="472" width="48" height="70" />
            <rect x="998" y="454" width="60" height="88" />
            <rect x="1070" y="478" width="54" height="64" />
          </g>
          {/* Subtle Architectural Window Pinpoints */}
          <g fill="#BAE0FC" opacity="0.22">
            <rect x="352" y="440" width="4" height="5" />
            <rect x="364" y="440" width="4" height="5" />
            <rect x="352" y="454" width="4" height="5" />
            <rect x="406" y="462" width="5" height="5" />
            <rect x="420" y="462" width="5" height="5" />
            <rect x="1012" y="470" width="5" height="5" />
            <rect x="1028" y="470" width="5" height="5" />
          </g>

          {/* Animated Signal Tower Beacon Sweep */}
          <line x1="361" y1="425" x2="361" y2="395" stroke="#EAF4FB" strokeOpacity="0.55" strokeWidth="2" />
          <g className="animate-beam-sweep">
            <polygon points="361,393 840,322 840,446" fill="url(#beaconSweep)" />
          </g>
          <circle cx="361" cy="393" r="18" fill="url(#lampHalo)" className="animate-lamp-pulse" />
          <circle cx="361" cy="393" r="3.8" fill="#FA0E1C" />

          {/* River Crossing Spans B1 & B3 */}
          <path d="M490 538 Q720 494 955 538" fill="none" stroke="#133D66" strokeWidth="5.5" />
          <path d="M510 538 Q720 508 935 538" fill="none" stroke="#184C7D" strokeWidth="2.5" opacity="0.6" />
          <line x1="590" y1="518" x2="590" y2="544" stroke="#133D66" strokeWidth="3.2" />
          <line x1="850" y1="518" x2="850" y2="544" stroke="#133D66" strokeWidth="3.2" />

          {/* Floodplain Incident Beacon */}
          <circle cx="972" cy="512" r="16" fill="none" stroke="#FA0E1C" strokeOpacity="0.6" strokeWidth="1.4" className="animate-ping-slow" />
          <circle cx="972" cy="512" r="4" fill="#FA0E1C" />
        </motion.g>

        {/* Layer 4: Foreground Living River Surface & Shimmering Reflections */}
        <path d="M0 538 Q360 526 720 538 T1440 535 L1440 900 L0 900 Z" fill="#00254D" />

        {/* Subtle Vertical Water Reflections under Skyline & Incident Beacon */}
        <rect x="342" y="542" width="38" height="70" fill="url(#waterRefl)" className="animate-water-swell" />
        <rect x="965" y="542" width="14" height="58" fill="url(#redRefl)" className="animate-water-swell" style={{ animationDelay: '-2.1s' }} />

        {/* Animated Surface Wave Lines */}
        <path
          d="M-40 554 Q340 542 720 556 T1480 550"
          fill="none"
          stroke="#EAF4FB"
          strokeOpacity="0.22"
          strokeWidth="1.6"
          className="animate-water-swell"
        />
        <path
          d="M40 584 Q420 572 800 586 T1440 580"
          fill="none"
          stroke="#EAF4FB"
          strokeOpacity="0.14"
          strokeWidth="1.3"
          className="animate-water-swell"
          style={{ animationDelay: '-2.6s' }}
        />
        <path
          d="M-20 626 Q380 614 780 628 T1480 622"
          fill="none"
          stroke="#EAF4FB"
          strokeOpacity="0.1"
          strokeWidth="1.2"
          className="animate-water-swell"
          style={{ animationDelay: '-4.4s' }}
        />
        <path
          d="M160 682 Q560 672 960 684 T1400 678"
          fill="none"
          stroke="#EAF4FB"
          strokeOpacity="0.06"
          strokeWidth="1.1"
          className="animate-water-swell"
          style={{ animationDelay: '-1.4s' }}
        />
      </svg>

      {/* Seamless Bottom Dissolve into Deep-Ocean Section 2 */}
      <div
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-[20%] z-[2]"
        style={{
          background: 'linear-gradient(180deg, rgba(0, 37, 77, 0) 0%, #00254D 100%)',
        }}
        aria-hidden="true"
      />
    </>
  );
};
