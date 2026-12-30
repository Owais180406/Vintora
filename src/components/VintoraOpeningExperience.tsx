import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { VintoraLogo, VintoraWordmark } from './VintoraLogo.tsx';
import { VINTORA_EASE } from './MotionPrimitives.tsx';

export const OPENING_SEEN_KEY = 'vintora_opening_seen_v1';

interface VintoraOpeningExperienceProps {
  /** Force display (e.g. from a manual replay button) */
  forceOpen?: boolean;
  onComplete?: () => void;
}

/**
 * Signature VINTORA luxury opening sequence inspired by the iPhone "hello" experience.
 * Step 1: Connected cursive VINTORA wordmark appears with ambient lighting.
 * Step 2: "Welcome" writes across smoothly like a gold fountain pen using Great Vibes
 *         vector glyphs revealed along a continuous calligraphic mask stroke.
 * Step 3: Airy fade-out straight into the live application.
 *
 * Plays once per browser session for returning navigation smoothness and respects
 * prefers-reduced-motion automatically.
 */
export function VintoraOpeningExperience({
  forceOpen = false,
  onComplete,
}: VintoraOpeningExperienceProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [visible, setVisible] = useState<boolean>(() => {
    if (forceOpen) return true;
    try {
      return window.sessionStorage.getItem(OPENING_SEEN_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [phase, setPhase] = useState<'brand' | 'write' | 'settle'>('brand');

  useEffect(() => {
    if (forceOpen) {
      setVisible(true);
      setPhase('brand');
    }
  }, [forceOpen]);

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(OPENING_SEEN_KEY, '1');
    } catch {
      // ignore storage restrictions
    }
    setVisible(false);
    onComplete?.();
  };

  useEffect(() => {
    if (!visible) return;

    if (prefersReduced) {
      setPhase('settle');
      const doneTimer = window.setTimeout(dismiss, 950);
      return () => window.clearTimeout(doneTimer);
    }

    const writeTimer = window.setTimeout(() => setPhase('write'), 620);
    const settleTimer = window.setTimeout(() => setPhase('settle'), 2150);
    const finishTimer = window.setTimeout(dismiss, 3150);

    return () => {
      window.clearTimeout(writeTimer);
      window.clearTimeout(settleTimer);
      window.clearTimeout(finishTimer);
    };
  }, [visible, prefersReduced]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="vintora-opening-stage"
          role="dialog"
          aria-modal="true"
          aria-label="Welcome to VINTORA"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: prefersReduced ? 0.25 : 0.65, ease: VINTORA_EASE }}
          className="fixed inset-0 z-[120] flex flex-col items-center justify-center overflow-hidden select-none px-6"
          style={{
            background:
              'radial-gradient(ellipse 72% 58% at 50% 48%, rgba(201,164,107,0.14), rgba(46,34,24,0.22) 45%, #090706 78%), linear-gradient(180deg, #0E0B09 0%, #090706 50%, #0B0807 100%)',
          }}
        >
          {/* Ambient breathing studio halo */}
          {!prefersReduced && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: [0.15, 0.42, 0.25], scale: [0.92, 1.06, 1.0] }}
              transition={{ duration: 3.1, ease: 'easeInOut' }}
              className="pointer-events-none absolute w-[520px] h-[520px] rounded-full blur-[90px]"
              style={{
                background:
                  'radial-gradient(circle, rgba(223,192,138,0.26) 0%, rgba(138,101,58,0.08) 52%, transparent 72%)',
              }}
            />
          )}

          {/* Subtle champagne edge rule top */}
          <motion.div
            aria-hidden="true"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 0.7 }}
            transition={{ duration: 1.1, ease: VINTORA_EASE }}
            className="absolute top-0 inset-x-0 h-[1px] origin-center bg-gradient-to-r from-transparent via-[#DFC08A]/75 to-transparent"
          />

          <div className="relative z-10 flex flex-col items-center text-center max-w-3xl w-full">
            {/* Step 1: Signature VINTORA Wordmark Appearance */}
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.94, y: 12 }}
              animate={{
                opacity: phase === 'brand' ? 1 : 0.9,
                scale: phase === 'brand' ? 1 : 0.84,
                y: phase === 'brand' ? 0 : -14,
              }}
              transition={{ duration: 0.72, ease: VINTORA_EASE }}
              className="relative"
            >
              <VintoraLogo
                tone="gold"
                size="xl"
                className="text-[54px] sm:text-[72px] md:text-[84px]"
              />
              {/* Soft metallic light sweep across the wordmark */}
              {!prefersReduced && (
                <motion.span
                  aria-hidden="true"
                  initial={{ x: '-110%', opacity: 0 }}
                  animate={{ x: '130%', opacity: [0, 0.75, 0] }}
                  transition={{ duration: 1.15, delay: 0.18, ease: VINTORA_EASE }}
                  className="pointer-events-none absolute inset-y-0 w-24 skew-x-[-20deg] bg-gradient-to-r from-transparent via-[#FFF4D6]/45 to-transparent"
                />
              )}
            </motion.div>

            {/* Hairline Divider Expanding Outward */}
            <motion.div
              aria-hidden="true"
              initial={prefersReduced ? { scaleX: 1, opacity: 0.55 } : { scaleX: 0, opacity: 0 }}
              animate={{
                scaleX: phase === 'brand' ? 0.3 : 1,
                opacity: phase === 'brand' ? 0.35 : 0.65,
              }}
              transition={{ duration: 0.68, ease: VINTORA_EASE }}
              className="w-36 sm:w-48 h-[1px] origin-center bg-gradient-to-r from-transparent via-[#DFC08A] to-transparent my-3 sm:my-4"
            />

            {/* Step 2: Connected Cursive Fountain-Pen "Welcome" Handwriting Reveal */}
            <div className="relative h-[86px] sm:h-[118px] w-full max-w-[520px] flex items-center justify-center">
              <svg
                viewBox="0 0 640 160"
                className="w-full h-full overflow-visible"
                role="img"
                aria-label="Welcome"
              >
                <defs>
                  {/* Warm champagne-gold fountain-pen ink gradient */}
                  <linearGradient id="vintora-ink-gold" x1="0" y1="0" x2="640" y2="160" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#F5E5BF" />
                    <stop offset="32%" stopColor="#DFBA73" />
                    <stop offset="68%" stopColor="#F7EBCC" />
                    <stop offset="100%" stopColor="#C49A52" />
                  </linearGradient>

                  {/* Continuous sweeping brush mask revealing real Great Vibes cursive glyphs left-to-right */}
                  <mask id="vintora-welcome-write-mask" maskUnits="userSpaceOnUse">
                    <rect x="0" y="0" width="640" height="160" fill="black" />
                    <motion.path
                      d="M 46 66 C 74 134, 102 128, 124 54 C 136 90, 154 126, 182 100 C 208 78, 226 112, 256 86 C 284 58, 304 120, 334 82 C 358 52, 378 118, 408 86 C 438 56, 462 118, 492 86 C 520 58, 548 116, 594 80"
                      fill="none"
                      stroke="white"
                      strokeWidth="148"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: prefersReduced ? 1 : 0 }}
                      animate={{ pathLength: phase === 'brand' && !prefersReduced ? 0 : 1 }}
                      transition={{
                        duration: prefersReduced ? 0 : 1.48,
                        ease: [0.32, 0.08, 0.24, 1],
                      }}
                    />
                  </mask>
                </defs>

                {/* Faint engraved calligraphic guide trace that settles as ink flows */}
                <text
                  x="320"
                  y="114"
                  textAnchor="middle"
                  fill="rgba(223,192,138,0.06)"
                  style={{
                    fontFamily: '"Great Vibes", "Playfair Display", Georgia, serif',
                    fontSize: '116px',
                    fontWeight: 400,
                    fontStyle: 'normal',
                  }}
                >
                  Welcome
                </text>

                {/* Real connected-cursive Welcome text revealed stroke-by-stroke */}
                <g mask="url(#vintora-welcome-write-mask)">
                  <text
                    x="320"
                    y="114"
                    textAnchor="middle"
                    fill="url(#vintora-ink-gold)"
                    stroke="rgba(255,248,224,0.35)"
                    strokeWidth="0.65"
                    style={{
                      fontFamily: '"Great Vibes", "Playfair Display", Georgia, serif',
                      fontSize: '116px',
                      fontWeight: 400,
                      fontStyle: 'normal',
                    }}
                  >
                    Welcome
                  </text>
                </g>

                {/* Subtle travelling fountain-pen nib glint along the writing sweep */}
                {!prefersReduced && phase === 'write' && (
                  <motion.circle
                    r="5.5"
                    fill="#FFF7DC"
                    initial={{ cx: 88, cy: 100, opacity: 0 }}
                    animate={{
                      cx: [88, 162, 240, 322, 408, 488, 560],
                      cy: [100, 90, 94, 86, 96, 90, 88],
                      opacity: [0, 0.9, 0.85, 0.95, 0.85, 0.75, 0],
                    }}
                    transition={{ duration: 1.44, ease: [0.32, 0.08, 0.24, 1] }}
                    style={{ filter: 'blur(3px)' }}
                  />
                )}
              </svg>
            </div>

            {/* Subtle subtitle: "to Vintora" */}
            <motion.p
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{
                opacity: phase === 'brand' && !prefersReduced ? 0 : 1,
                y: phase === 'brand' && !prefersReduced ? 8 : 0,
              }}
              transition={{ duration: 0.55, delay: phase === 'write' ? 0.55 : 0, ease: VINTORA_EASE }}
              className="mt-1 text-xs sm:text-sm tracking-[0.26em] uppercase text-[#CBBFAE]"
            >
              to{' '}
              <span className="text-[#F0D9AA] tracking-normal normal-case">
                <VintoraWordmark />
              </span>
            </motion.p>
          </div>

          {/* Discreet bottom skip control (zero crowding, accessible) */}
          <button
            type="button"
            onClick={dismiss}
            className="absolute bottom-7 right-6 sm:right-10 min-h-[40px] px-3 text-[11px] tracking-[0.2em] uppercase text-[#9E9080] hover:text-[#EBD1A0] transition-colors cursor-pointer"
          >
            Skip
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
