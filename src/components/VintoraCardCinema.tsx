import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Pause, Play, VolumeX } from 'lucide-react';
import { VintoraLogo, VintoraWordmark } from './VintoraLogo.tsx';
import {
  AtelierInsignia,
  ContactlessWave,
  PremiumEngravingOverlay,
  StandardEngravingOverlay,
  VintoraEmvChip,
  type CardEdition,
} from './VintoraCardArtwork.tsx';
import { VINTORA_EASE } from './MotionPrimitives.tsx';

interface SceneMeta {
  id: string;
  label: string;
  caption: string;
  durationMs: number;
}

const SCENES: SceneMeta[] = [
  { id: 'reveal', label: 'Silhouette', caption: 'Brushed metallic light reveal', durationMs: 3600 },
  { id: 'chip', label: 'EMV Chip', caption: 'Six-pad milled contact macro (visual preview)', durationMs: 3800 },
  { id: 'wordmark', label: 'Engraving', caption: 'Connected cursive wordmark & surface grain', durationMs: 3600 },
  { id: 'turn', label: '360° Turn', caption: 'Front to back architectural inspection', durationMs: 4200 },
  { id: 'hero', label: 'Signature', caption: 'Finished edition presentation', durationMs: 3600 },
];

interface VintoraCardCinemaProps {
  edition: CardEdition;
  cardholderName: string;
  cardLast4: string | null;
  issued: boolean;
}

/**
 * Multi-scene, GPU-accelerated cinematic card commercial reel.
 * - Plays muted & loops automatically when visible in viewport via IntersectionObserver.
 * - Pauses automatically offscreen or when browser tab is hidden (zero wasted CPU/battery).
 * - Infinite Retina sharpness with zero large video download blocking.
 */
export function VintoraCardCinema({
  edition,
  cardholderName,
  cardLast4,
  issued,
}: VintoraCardCinemaProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const containerRef = useRef<HTMLDivElement>(null);

  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [userPaused, setUserPaused] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [elapsedPct, setElapsedPct] = useState(0);

  const isPremium = edition === 'premium';
  const displayName = (cardholderName || 'VINTORA MEMBER').toUpperCase().slice(0, 26);
  const isPlaying = !prefersReduced && !userPaused && inView && tabVisible;

  // Reset cleanly when switching Standard <-> Premium
  useEffect(() => {
    setSceneIndex(0);
    setElapsedPct(0);
  }, [edition]);

  // Pause automatically when scrolled outside viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.25 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Pause automatically when browser tab is hidden
  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Smooth RAF-driven progress scrubber synced to scene duration
  useEffect(() => {
    if (!isPlaying) return;
    const duration = SCENES[sceneIndex]!.durationMs;
    const startTime = performance.now() - (elapsedPct / 100) * duration;
    let rafId = 0;

    const tick = (now: number) => {
      const pct = ((now - startTime) / duration) * 100;
      if (pct >= 100) {
        setElapsedPct(0);
        setSceneIndex((prev) => (prev + 1) % SCENES.length);
        return;
      }
      setElapsedPct(pct);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, sceneIndex, edition]);

  const activeScene = SCENES[sceneIndex]!;

  const cardSurface = isPremium
    ? 'radial-gradient(ellipse 95% 75% at 86% 8%, rgba(236,204,142,0.24), transparent 56%), radial-gradient(ellipse 68% 72% at 6% 96%, rgba(88,36,42,0.36), transparent 60%), linear-gradient(142deg, #161412 0%, #0C0B0A 44%, #070606 72%, #191511 100%)'
    : 'radial-gradient(ellipse 85% 70% at 84% 12%, rgba(210,214,220,0.18), transparent 56%), linear-gradient(140deg, #323438 0%, #202226 48%, #16171A 100%)';

  const cardBorder = isPremium
    ? 'border-[#E7CA94]/70 shadow-[0_32px_70px_rgba(0,0,0,0.68),0_0_0_1px_rgba(201,164,107,0.3),inset_0_1px_0_rgba(255,244,218,0.42)]'
    : 'border-[#CFD4DA]/45 shadow-[0_26px_58px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.26)]';

  const chipGlintX = isPlaying ? 20 + elapsedPct * 0.65 : 52;
  const chipGlintY = isPlaying ? 22 + Math.sin((elapsedPct / 100) * Math.PI) * 32 : 28;

  return (
    <div ref={containerRef} className="w-full max-w-[490px] mx-auto space-y-3 select-none">
      {/* Cinematic Stage Viewport */}
      <div
        className="relative aspect-[16/10] w-full rounded-[14px] overflow-hidden border border-white/12 flex items-center justify-center"
        style={{
          perspective: '1300px',
          background: isPremium
            ? 'radial-gradient(ellipse 75% 65% at 50% 44%, rgba(223,192,138,0.18), rgba(74,31,36,0.16) 45%, #070605 82%)'
            : 'radial-gradient(ellipse 75% 65% at 50% 44%, rgba(210,214,220,0.15), rgba(40,45,52,0.2) 48%, #0B0C0F 82%)',
        }}
      >
        {/* Subtle studio horizon floor light */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3"
          style={{
            background: isPremium
              ? 'linear-gradient(to top, rgba(223,192,138,0.08), transparent)'
              : 'linear-gradient(to top, rgba(210,214,220,0.06), transparent)',
          }}
        />

        {/* Animated Multi-Scene Director Reel */}
        <AnimatePresence mode="wait">
          {/* SCENE 0: Silhouette Awakening */}
          {activeScene.id === 'reveal' && (
            <motion.div
              key={`${edition}-reveal`}
              initial={prefersReduced ? false : { opacity: 0, scale: 0.88, rotateX: 18, rotateY: -22 }}
              animate={{ opacity: 1, scale: 1, rotateX: 4, rotateY: 6 }}
              exit={{ opacity: 0, scale: 1.04, rotateY: 16 }}
              transition={{ duration: 1.15, ease: VINTORA_EASE }}
              className={`relative w-[86%] sm:w-[80%] aspect-[1.586/1] rounded-[15px] p-3.5 sm:p-5 flex flex-col justify-between overflow-hidden border ${cardBorder}`}
              style={{ background: cardSurface }}
            >
              {isPremium ? <PremiumEngravingOverlay /> : <StandardEngravingOverlay />}
              <motion.div
                aria-hidden="true"
                initial={{ x: '-120%' }}
                animate={{ x: '150%' }}
                transition={{ duration: 2.3, ease: [0.22, 1, 0.36, 1], repeat: isPlaying ? 1 : 0 }}
                className="pointer-events-none absolute inset-y-0 w-1/2 skew-x-[-22deg]"
                style={{
                  background: isPremium
                    ? 'linear-gradient(90deg, transparent, rgba(255,244,208,0.28), transparent)'
                    : 'linear-gradient(90deg, transparent, rgba(255,255,255,0.22), transparent)',
                }}
              />
              <div className="relative z-10 flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <VintoraLogo tone={isPremium ? 'gold' : 'light'} size="xs" alignLeft />
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <ContactlessWave isPremium={isPremium} />
                  <span className={`text-[8px] sm:text-[8.5px] tracking-[0.18em] sm:tracking-[0.22em] uppercase font-semibold whitespace-nowrap ${isPremium ? 'text-[#F0D9AA]' : 'text-[#D6DAE0]'}`}>
                    {isPremium ? 'PREMIUM' : 'STANDARD'}
                  </span>
                </div>
              </div>
              <div className="relative z-10 my-auto flex items-center justify-between">
                <VintoraEmvChip edition={edition} sheenX={chipGlintX} sheenY={chipGlintY} className="w-11 h-8 sm:w-12 sm:h-9" />
                {isPremium && <AtelierInsignia />}
              </div>
              <div className="relative z-10 flex items-end justify-between text-[9px] text-[#B8AFA4]">
                <span className="tracking-[0.14em] font-medium text-[#F7F3EC]">{displayName}</span>
                <span className={`uppercase tracking-[0.16em] ${isPremium ? 'text-[#DFC08A]' : 'text-[#CFD4DA]'}`}>
                  {issued && cardLast4 ? `•••• ${cardLast4}` : 'Preview'}
                </span>
              </div>
            </motion.div>
          )}

          {/* SCENE 1: EMV Chip Macro Close-Up (zero geometry distortion) */}
          {activeScene.id === 'chip' && (
            <motion.div
              key={`${edition}-chip`}
              initial={prefersReduced ? false : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.06 }}
              transition={{ duration: 0.85, ease: VINTORA_EASE }}
              className="relative w-full h-full flex items-center justify-center overflow-hidden"
            >
              {/* Macro card substrate filling the frame */}
              <div
                className="relative w-[92%] h-[82%] rounded-[18px] border border-white/15 overflow-hidden flex items-center justify-center"
                style={{ background: cardSurface }}
              >
                {isPremium ? <PremiumEngravingOverlay /> : <StandardEngravingOverlay />}
                <motion.div
                  animate={prefersReduced ? undefined : { scale: [1, 1.045, 1.02] }}
                  transition={{ duration: 3.4, ease: 'easeInOut' }}
                  className="relative z-10 flex flex-col items-center gap-3"
                >
                  <div className="relative p-3 rounded-[14px] bg-black/20 border border-white/10 shadow-[0_18px_45px_rgba(0,0,0,0.6)]">
                    <VintoraEmvChip
                      edition={edition}
                      sheenX={chipGlintX}
                      sheenY={chipGlintY}
                      className="w-[168px] h-[122px] sm:w-[205px] sm:h-[149px]"
                    />
                  </div>
                  <p className={`text-[10px] tracking-[0.22em] uppercase font-medium ${isPremium ? 'text-[#E7CA94]' : 'text-[#D6DAE0]'}`}>
                    {isPremium ? '18K Brushed-Gold Contact Module' : 'Brushed Titanium-Silver Contact Module'}
                  </p>
                </motion.div>
              </div>
            </motion.div>
          )}

          {/* SCENE 2: Wordmark & Surface Engraving Pan */}
          {activeScene.id === 'wordmark' && (
            <motion.div
              key={`${edition}-wordmark`}
              initial={prefersReduced ? false : { opacity: 0, x: -18, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 18 }}
              transition={{ duration: 0.95, ease: VINTORA_EASE }}
              className="relative w-[90%] h-[80%] rounded-[16px] border border-white/15 overflow-hidden flex flex-col items-center justify-center px-6 text-center"
              style={{ background: cardSurface }}
            >
              {isPremium ? <PremiumEngravingOverlay /> : <StandardEngravingOverlay />}
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease: VINTORA_EASE }}
                className="relative z-10 flex flex-col items-center gap-2"
              >
                {isPremium && <AtelierInsignia />}
                <VintoraLogo
                  tone={isPremium ? 'gold' : 'light'}
                  size="lg"
                />
                <div
                  className={`h-[1px] w-32 bg-gradient-to-r from-transparent ${
                    isPremium ? 'via-[#E7CA94]' : 'via-[#CFD4DA]'
                  } to-transparent`}
                />
                <p className={`text-[10px] tracking-[0.26em] uppercase ${isPremium ? 'text-[#DFC08A]' : 'text-[#C8CDD3]'}`}>
                  {isPremium ? 'Piano Obsidian · Atelier Guilloché' : 'Satin Titanium · Architectural Contour'}
                </p>
              </motion.div>
            </motion.div>
          )}

          {/* SCENE 3: Smooth 360° Front-to-Back Turn */}
          {activeScene.id === 'turn' && (
            <motion.div
              key={`${edition}-turn`}
              initial={prefersReduced ? false : { opacity: 0, rotateY: 0, scale: 0.92 }}
              animate={{ opacity: 1, rotateY: 180, scale: 0.98 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 1.5, ease: VINTORA_EASE }}
              className={`relative w-[80%] aspect-[1.586/1] rounded-[15px] border ${cardBorder}`}
              style={{ transformStyle: 'preserve-3d' }}
            >
              {/* Front Face */}
              <div
                className="absolute inset-0 rounded-[14px] p-3.5 sm:p-5 flex flex-col justify-between overflow-hidden"
                style={{
                  background: cardSurface,
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                }}
              >
                {isPremium ? <PremiumEngravingOverlay /> : <StandardEngravingOverlay />}
                <div className="relative z-10 min-w-0">
                  <VintoraLogo tone={isPremium ? 'gold' : 'light'} size="xs" alignLeft />
                </div>
                <div className="relative z-10 my-auto">
                  <VintoraEmvChip edition={edition} className="w-11 h-8" />
                </div>
                <p className="relative z-10 text-[9px] tracking-[0.16em] text-[#F7F3EC] uppercase">{displayName}</p>
              </div>

              {/* Back Face */}
              <div
                className="absolute inset-0 rounded-[14px] flex flex-col justify-between overflow-hidden"
                style={{
                  background: isPremium
                    ? 'linear-gradient(145deg, #141210 0%, #0A0908 55%, #16120E 100%)'
                    : 'linear-gradient(145deg, #2D2F33 0%, #1B1D20 55%, #141518 100%)',
                  transform: 'rotateY(180deg)',
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                }}
              >
                <div
                  className={`w-full h-9 mt-5 ${
                    isPremium
                      ? 'bg-gradient-to-r from-[#060606] via-[#1B1815] to-[#060606] border-y border-[#C9A46B]/30'
                      : 'bg-gradient-to-r from-[#090A0B] via-[#1C1E22] to-[#090A0B] border-y border-white/10'
                  }`}
                />
                <div className="px-5 flex items-center gap-2.5 my-auto">
                  <div
                    className="flex-1 h-7 rounded-[2px] flex items-center px-2.5"
                    style={{
                      background:
                        'repeating-linear-gradient(-45deg, #272320, #272320 4px, #312B26 4px, #312B26 8px)',
                    }}
                  >
                    <span className="text-[7.5px] uppercase tracking-[0.16em] text-[#B5A99B]">
                      Authorized Signature
                    </span>
                  </div>
                  <div className="w-12 h-7 rounded-[2px] bg-[#EFECE6] text-[#1A1614] flex flex-col items-center justify-center shrink-0">
                    <span className="text-[6.5px] uppercase tracking-[0.12em] text-[#706256] leading-none">CVV</span>
                    <span className="font-mono-tabular text-[11px] font-semibold leading-none">•••</span>
                  </div>
                </div>
                <div className="px-3.5 sm:px-5 pb-3 sm:pb-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[8px] text-[#B5A99B]">
                  <span>
                    <VintoraLogo tone={isPremium ? 'gold' : 'light'} size="2xs" alignLeft />
                  </span>
                  <span className="uppercase tracking-[0.14em] whitespace-nowrap">Protected · Issuer Pending</span>
                </div>
              </div>
            </motion.div>
          )}

          {/* SCENE 4: Finished Hero Composition */}
          {activeScene.id === 'hero' && (
            <motion.div
              key={`${edition}-hero`}
              initial={prefersReduced ? false : { opacity: 0, y: 14, rotateX: 8, rotateY: -8, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, rotateX: 2, rotateY: -3, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.95, ease: VINTORA_EASE }}
              className={`relative w-[86%] sm:w-[82%] aspect-[1.586/1] rounded-[15px] p-3.5 sm:p-5 flex flex-col justify-between overflow-hidden border ${cardBorder}`}
              style={{ background: cardSurface }}
            >
              {isPremium ? <PremiumEngravingOverlay /> : <StandardEngravingOverlay />}
              <div className="relative z-10 flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <VintoraLogo tone={isPremium ? 'gold' : 'light'} size="xs" alignLeft />
                </div>
                <span className={`text-[8px] sm:text-[9px] tracking-[0.18em] sm:tracking-[0.22em] uppercase font-semibold whitespace-nowrap shrink-0 ${isPremium ? 'text-[#F0D9AA]' : 'text-[#D6DAE0]'}`}>
                  {isPremium ? 'PREMIUM' : 'STANDARD'}
                </span>
              </div>
              <div className="relative z-10 my-auto space-y-2.5">
                <div className="flex items-center justify-between">
                  <VintoraEmvChip edition={edition} sheenX={56} sheenY={26} className="w-11 h-8 sm:w-12 sm:h-9" />
                  <ContactlessWave isPremium={isPremium} />
                </div>
                <p className="font-mono-tabular text-xs sm:text-sm tracking-[0.2em] text-[#F4EDE2]">
                  {issued && cardLast4 ? `••••  ••••  ••••  ${cardLast4}` : '••••  ••••  ••••  ····'}
                </p>
              </div>
              <div className="relative z-10 flex items-end justify-between text-[9px]">
                <span className="tracking-[0.14em] text-[#F7F3EC] font-medium">{displayName}</span>
                <span className="text-[#BEB3A4]">
                  <VintoraWordmark />
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Discreet corner reel label */}
        <div className="absolute top-3 left-3.5 right-3.5 flex items-center justify-between text-[10px] tracking-[0.16em] uppercase text-[#CBBFAE]/85 pointer-events-none">
          <span>{activeScene.label}</span>
          <span className="inline-flex items-center gap-1 opacity-75">
            <VolumeX className="w-3 h-3" aria-hidden="true" />
            Silent
          </span>
        </div>
      </div>

      {/* Accessible Scene Scrubber & Playback Controls */}
      <div className="space-y-2 px-1">
        <div className="grid grid-cols-5 gap-1.5" role="tablist" aria-label="Presentation scenes">
          {SCENES.map((scene, idx) => {
            const isPast = idx < sceneIndex;
            const isCurrent = idx === sceneIndex;
            const fillWidth = isPast ? '100%' : isCurrent ? `${Math.min(100, elapsedPct)}%` : '0%';
            return (
              <button
                key={scene.id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                aria-label={`Jump to scene ${idx + 1}: ${scene.label}`}
                onClick={() => {
                  setSceneIndex(idx);
                  setElapsedPct(0);
                }}
                className="group py-2 cursor-pointer"
              >
                <span className="block h-[2px] w-full rounded-full bg-white/18 overflow-hidden">
                  <span
                    className={`block h-full transition-none ${
                      isPremium ? 'bg-[#E7CA94]' : 'bg-[#D6DAE0]'
                    }`}
                    style={{ width: fillWidth }}
                  />
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3 text-[11px] text-[#BFB4A5]">
          <button
            type="button"
            onClick={() => setUserPaused((p) => !p)}
            disabled={prefersReduced}
            className="inline-flex items-center gap-1.5 hover:text-[#F7F3EC] transition-colors cursor-pointer disabled:opacity-50 min-h-[32px]"
            aria-label={isPlaying ? 'Pause card presentation' : 'Play card presentation'}
          >
            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{prefersReduced ? 'Reduced Motion' : isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <span className="text-right text-[#A89A8A] truncate">{activeScene.caption}</span>
        </div>
      </div>
    </div>
  );
}
