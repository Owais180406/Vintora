import { useId, useState, type MouseEvent } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { RotateCw, Lock } from 'lucide-react';
import { VintoraLogo, VintoraWordmark } from './VintoraLogo.tsx';
import { VINTORA_EASE } from './MotionPrimitives.tsx';

export type CardEdition = 'standard' | 'premium';

/**
 * Precision-engineered ISO/IEC 7816-2 inspired metallic EMV chip module.
 * Visual representation only — actual EMV/contactless functionality requires an approved issuer.
 */
export function VintoraEmvChip({
  edition,
  sheenX = 50,
  sheenY = 30,
  className = 'w-[54px] h-[40px] sm:w-[60px] sm:h-[44px]',
}: {
  edition: CardEdition;
  sheenX?: number;
  sheenY?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const isPremium = edition === 'premium';

  // Unique SVG IDs per rendered chip instance so Standard and Premium never collide
  const idBezel = `emv-bezel-${uid}`;
  const idPlate = `emv-plate-${uid}`;
  const idPad = `emv-pad-${uid}`;
  const idGlint = `emv-glint-${uid}`;
  const idClip = `emv-clip-${uid}`;
  const idGrain = `emv-grain-${uid}`;

  // Dynamic subtle reflection position responding to card pointer tilt
  const gx1 = Math.max(0, Math.min(100, sheenX * 0.8 + 5));
  const gy1 = Math.max(0, Math.min(100, sheenY * 0.7));

  return (
    <svg
      viewBox="0 0 88 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} shrink-0 drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]`}
      aria-hidden="true"
    >
      <defs>
        {/* Outer machined metallic chamfer bezel */}
        <linearGradient id={idBezel} x1="0" y1="0" x2="88" y2="64" gradientUnits="userSpaceOnUse">
          {isPremium ? (
            <>
              <stop offset="0%" stopColor="#FAF0D2" />
              <stop offset="22%" stopColor="#DFBA73" />
              <stop offset="52%" stopColor="#8E682B" />
              <stop offset="78%" stopColor="#C9A055" />
              <stop offset="100%" stopColor="#6B4C1D" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#F1F2F4" />
              <stop offset="24%" stopColor="#C8CCD2" />
              <stop offset="54%" stopColor="#6E7278" />
              <stop offset="80%" stopColor="#AEB2B8" />
              <stop offset="100%" stopColor="#52555A" />
            </>
          )}
        </linearGradient>

        {/* Base brushed metal plate */}
        <linearGradient id={idPlate} x1="0" y1="0" x2="88" y2="64" gradientUnits="userSpaceOnUse">
          {isPremium ? (
            <>
              <stop offset="0%" stopColor="#E6C987" />
              <stop offset="18%" stopColor="#F5E3B3" />
              <stop offset="40%" stopColor="#CAA056" />
              <stop offset="65%" stopColor="#B1843B" />
              <stop offset="84%" stopColor="#E8CB8B" />
              <stop offset="100%" stopColor="#9C712E" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#D8DCDF" />
              <stop offset="20%" stopColor="#ECEEEF" />
              <stop offset="42%" stopColor="#B5BAC0" />
              <stop offset="66%" stopColor="#9DA2A8" />
              <stop offset="86%" stopColor="#D4D7DB" />
              <stop offset="100%" stopColor="#8B9097" />
            </>
          )}
        </linearGradient>

        {/* Individual sculpted contact pad finish */}
        <linearGradient id={idPad} x1="4" y1="4" x2="84" y2="60" gradientUnits="userSpaceOnUse">
          {isPremium ? (
            <>
              <stop offset="0%" stopColor="#F8EAC2" />
              <stop offset="30%" stopColor="#DFBA71" />
              <stop offset="68%" stopColor="#C19448" />
              <stop offset="100%" stopColor="#EBD094" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#F3F4F6" />
              <stop offset="32%" stopColor="#CFD3D8" />
              <stop offset="70%" stopColor="#B0B5BC" />
              <stop offset="100%" stopColor="#DFE2E6" />
            </>
          )}
        </linearGradient>

        {/* Tilt-responsive anisotropic metallic glint */}
        <radialGradient
          id={idGlint}
          cx={`${gx1}%`}
          cy={`${gy1}%`}
          r="62%"
          fx={`${gx1}%`}
          fy={`${gy1}%`}
        >
          <stop offset="0%" stopColor={isPremium ? '#FFF9E6' : '#FFFFFF'} stopOpacity={isPremium ? '0.62' : '0.46'} />
          <stop offset="40%" stopColor={isPremium ? '#F4DA9B' : '#E5E7EB'} stopOpacity="0.16" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.16" />
        </radialGradient>

        {/* Ultra-fine horizontal brushed-metal striations */}
        <pattern id={idGrain} width="88" height="3" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0.5" x2="88" y2="0.5" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="0.6" />
          <line x1="0" y1="1.8" x2="88" y2="1.8" stroke="#000000" strokeOpacity="0.09" strokeWidth="0.6" />
        </pattern>

        <clipPath id={idClip}>
          <rect x="3" y="3" width="82" height="58" rx="9" />
        </clipPath>
      </defs>

      {/* Recessed card-surface pocket shadow */}
      <rect
        x="0.5"
        y="0.5"
        width="87"
        height="63"
        rx="11"
        fill="#050404"
        fillOpacity="0.55"
      />

      {/* Outer machined bevel frame */}
      <rect
        x="1.5"
        y="1.5"
        width="85"
        height="61"
        rx="10.2"
        fill={`url(#${idBezel})`}
      />

      {/* Inner contact plate clipped to rounded corners */}
      <g clipPath={`url(#${idClip})`}>
        <rect x="3" y="3" width="82" height="58" rx="9" fill={`url(#${idPlate})`} />

        {/* Subtle raised pad surfaces */}
        {/* Left column: 3 contact pads */}
        <rect x="4" y="4" width="23" height="17.5" rx="2.5" fill={`url(#${idPad})`} />
        <rect x="4" y="23.2" width="23" height="17.6" rx="1.8" fill={`url(#${idPad})`} />
        <rect x="4" y="42.5" width="23" height="17.5" rx="2.5" fill={`url(#${idPad})`} />

        {/* Center spine bridge + top/bottom sculpted pad */}
        <path
          d="M29 4 H59 V21.5 H51.5 C48 21.5 46.5 23.2 46.5 26 V38 C46.5 40.8 48 42.5 51.5 42.5 H59 V60 H29 V42.5 H36.5 C40 42.5 41.5 40.8 41.5 38 V26 C41.5 23.2 40 21.5 36.5 21.5 H29 Z"
          fill={`url(#${idPad})`}
          opacity="0.92"
        />

        {/* Right column: 3 contact pads */}
        <rect x="61" y="4" width="23" height="17.5" rx="2.5" fill={`url(#${idPad})`} />
        <rect x="61" y="23.2" width="23" height="17.6" rx="1.8" fill={`url(#${idPad})`} />
        <rect x="61" y="42.5" width="23" height="17.5" rx="2.5" fill={`url(#${idPad})`} />

        {/* Brushed metal horizontal texture overlay */}
        <rect x="3" y="3" width="82" height="58" fill={`url(#${idGrain})`} />

        {/* Precision engraved separation grooves (dark recessed trench + light chamfer highlight) */}
        <g strokeLinecap="round" strokeLinejoin="round">
          {/* Deep recessed trench */}
          <g stroke={isPremium ? '#3B280D' : '#2E3136'} strokeWidth="2.1" strokeOpacity="0.88" fill="none">
            {/* Left vertical groove curving softly into center module */}
            <path d="M28 2 V19.5 C28 21.8 29.8 22.8 32 22.8 H35.5 C38.8 22.8 40.5 24.4 40.5 27.6 V36.4 C40.5 39.6 38.8 41.2 35.5 41.2 H32 C29.8 41.2 28 42.2 28 44.5 V62" />
            {/* Right vertical groove mirroring left */}
            <path d="M60 2 V19.5 C60 21.8 58.2 22.8 56 22.8 H52.5 C49.2 22.8 47.5 24.4 47.5 27.6 V36.4 C47.5 39.6 49.2 41.2 52.5 41.2 H56 C58.2 41.2 60 42.2 60 44.5 V62" />
            {/* Left horizontal contact divisions */}
            <line x1="2" y1="22.8" x2="28" y2="22.8" />
            <line x1="2" y1="41.2" x2="28" y2="41.2" />
            {/* Right horizontal contact divisions */}
            <line x1="60" y1="22.8" x2="86" y2="22.8" />
            <line x1="60" y1="41.2" x2="86" y2="41.2" />
            {/* Authentic central vertical bridge seam */}
            <line x1="44" y1="21.5" x2="44" y2="42.5" strokeWidth="1.5" strokeOpacity="0.45" />
          </g>

          {/* Crisp specular highlight lip catching top-left studio light */}
          <g stroke={isPremium ? '#FFF2CC' : '#FFFFFF'} strokeWidth="0.65" strokeOpacity="0.65" fill="none" transform="translate(0.9, 0.9)">
            <path d="M28 2 V19.5 C28 21.8 29.8 22.8 32 22.8 H35.5 C38.8 22.8 40.5 24.4 40.5 27.6 V36.4 C40.5 39.6 38.8 41.2 35.5 41.2 H32 C29.8 41.2 28 42.2 28 44.5 V62" />
            <path d="M60 2 V19.5 C60 21.8 58.2 22.8 56 22.8 H52.5 C49.2 22.8 47.5 24.4 47.5 27.6 V36.4 C47.5 39.6 49.2 41.2 52.5 41.2 H56 C58.2 41.2 60 42.2 60 44.5 V62" />
            <line x1="2" y1="22.8" x2="28" y2="22.8" />
            <line x1="2" y1="41.2" x2="28" y2="41.2" />
            <line x1="60" y1="22.8" x2="86" y2="22.8" />
            <line x1="60" y1="41.2" x2="86" y2="41.2" />
          </g>
        </g>

        {/* Tilt-responsive surface reflection overlay */}
        <rect x="3" y="3" width="82" height="58" fill={`url(#${idGlint})`} />
      </g>

      {/* Crisp inner hairline rim stroke */}
      <rect
        x="3"
        y="3"
        width="82"
        height="58"
        rx="9"
        stroke={isPremium ? '#3B280D' : '#2C2F34'}
        strokeOpacity="0.6"
        strokeWidth="0.9"
      />
      <rect
        x="2"
        y="2"
        width="84"
        height="60"
        rx="9.7"
        stroke={isPremium ? '#FFF3D1' : '#FFFFFF'}
        strokeOpacity={isPremium ? '0.42' : '0.32'}
        strokeWidth="0.65"
      />
    </svg>
  );
}

/**
 * Refined ISO/IEC 14443 4-wave contactless indicator symbol.
 */
export function ContactlessWave({ isPremium }: { isPremium: boolean }) {
  const color = isPremium ? '#EAD19E' : '#C8CCD1';
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-[18px] h-[18px] shrink-0"
      aria-hidden="true"
    >
      <path d="M6.5 15.5a5 5 0 0 0 0-7" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.55" />
      <path d="M9.8 17.5a8.5 8.5 0 0 0 0-11" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.72" />
      <path d="M13.2 19.2a12 12 0 0 0 0-14.4" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.88" />
      <path d="M16.6 20.6a15.5 15.5 0 0 0 0-17.2" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Distinctive VINTORA Premium Atelier geometric crest seal.
 */
export function AtelierInsignia() {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 opacity-85"
      aria-hidden="true"
    >
      <rect
        x="20"
        y="3"
        width="24"
        height="24"
        rx="1.5"
        transform="rotate(45 20 3)"
        stroke="#DFC08A"
        strokeWidth="0.9"
        strokeOpacity="0.65"
      />
      <rect
        x="20"
        y="7.5"
        width="17.6"
        height="17.6"
        rx="1"
        transform="rotate(45 20 7.5)"
        stroke="#F6E4BE"
        strokeWidth="0.6"
        strokeOpacity="0.4"
      />
      <path
        d="M14.5 14.5 L20 26.5 L25.5 14.5"
        stroke="#F4DCA8"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="20" r="18.5" stroke="#C9A46B" strokeWidth="0.6" strokeOpacity="0.35" strokeDasharray="1.5 2.5" />
    </svg>
  );
}

/**
 * Ultra-luxury engraved guilloché pattern for VINTORA Premium.
 */
export function PremiumEngravingOverlay() {
  return (
    <svg
      viewBox="0 0 430 271"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      className="absolute inset-0 w-full h-full pointer-events-none opacity-[0.22]"
      aria-hidden="true"
    >
      {/* Sweeping haute-horlogerie concentric arcs anchored off bottom-right */}
      {[120, 150, 180, 210, 240, 270, 300, 330, 360, 390, 420].map((r, i) => (
        <circle
          key={r}
          cx="390"
          cy="245"
          r={r}
          stroke={i % 2 === 0 ? '#EED39C' : '#B88D48'}
          strokeWidth={i % 3 === 0 ? '0.8' : '0.45'}
          strokeOpacity={0.6 - i * 0.035}
        />
      ))}
      {/* Subtle geometric diagonal cross-lines in upper-left */}
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <line
          key={`d-${n}`}
          x1={-20 + n * 38}
          y1="0"
          x2={95 + n * 38}
          y2="140"
          stroke="#DFC08A"
          strokeWidth="0.4"
          strokeOpacity="0.18"
        />
      ))}
      {/* Fine corner framing ticks */}
      <path d="M22 34 V22 H34" stroke="#F0D8A6" strokeWidth="0.8" strokeOpacity="0.55" />
      <path d="M408 34 V22 H396" stroke="#F0D8A6" strokeWidth="0.8" strokeOpacity="0.55" />
      <path d="M22 237 V249 H34" stroke="#F0D8A6" strokeWidth="0.8" strokeOpacity="0.55" />
      <path d="M408 237 V249 H396" stroke="#F0D8A6" strokeWidth="0.8" strokeOpacity="0.55" />
    </svg>
  );
}

/**
 * Minimal architectural satin contour engraving for VINTORA Standard.
 */
export function StandardEngravingOverlay() {
  return (
    <svg
      viewBox="0 0 430 271"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      className="absolute inset-0 w-full h-full pointer-events-none opacity-[0.14]"
      aria-hidden="true"
    >
      {[160, 210, 260, 310].map((r, i) => (
        <circle
          key={r}
          cx="410"
          cy="260"
          r={r}
          stroke="#D7DBE0"
          strokeWidth="0.6"
          strokeOpacity={0.55 - i * 0.1}
        />
      ))}
      <line x1="24" y1="204" x2="406" y2="204" stroke="#D7DBE0" strokeWidth="0.5" strokeOpacity="0.35" />
    </svg>
  );
}

export function CardArtwork({
  edition,
  cardholderName,
  cardLast4,
  issued,
  cardStateLabel,
}: {
  edition: CardEdition;
  cardholderName: string;
  cardLast4: string | null;
  issued: boolean;
  cardStateLabel?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, sx: 58, sy: 24 });
  const [flipped, setFlipped] = useState(false);

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 9,
      ry: (px - 0.5) * 11,
      sx: px * 100,
      sy: py * 100,
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, sx: 58, sy: 24 });

  const isPremium = edition === 'premium';
  const displayName = (cardholderName || 'CARDHOLDER').toUpperCase().slice(0, 26);

  const frontSurfaceStyle = isPremium
    ? {
        background:
          'radial-gradient(ellipse 95% 75% at 86% 8%, rgba(236,204,142,0.22), transparent 56%), radial-gradient(ellipse 68% 72% at 6% 96%, rgba(88,36,42,0.34), transparent 60%), linear-gradient(142deg, #161412 0%, #0C0B0A 44%, #070606 72%, #191511 100%)',
      }
    : {
        background:
          'radial-gradient(ellipse 85% 70% at 84% 12%, rgba(210,214,220,0.16), transparent 56%), linear-gradient(140deg, #323438 0%, #202226 48%, #16171A 100%)',
      };

  const backSurfaceStyle = isPremium
    ? {
        background:
          'radial-gradient(ellipse 75% 65% at 15% 15%, rgba(223,192,138,0.16), transparent 58%), linear-gradient(145deg, #141210 0%, #0A0908 55%, #16120E 100%)',
      }
    : {
        background:
          'radial-gradient(ellipse 75% 65% at 15% 15%, rgba(210,214,220,0.12), transparent 58%), linear-gradient(145deg, #2D2F33 0%, #1B1D20 55%, #141518 100%)',
      };

  const brushedGrainStyle = {
    backgroundImage: isPremium
      ? 'repeating-linear-gradient(0deg, rgba(255,244,214,0.025) 0px, rgba(255,244,214,0.025) 1px, transparent 1px, transparent 3px)'
      : 'repeating-linear-gradient(0deg, rgba(255,255,255,0.028) 0px, rgba(255,255,255,0.028) 1px, transparent 1px, transparent 2.5px)',
  };

  return (
    <div className="w-full max-w-[440px] mx-auto space-y-3.5 select-none">
      {/* 3D Interactive Card Stage */}
      <div
        className="relative w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DFC08A] rounded-[18px]"
        style={{ perspective: '1300px' }}
        onMouseMove={handleMove}
        onMouseLeave={resetTilt}
        onClick={() => setFlipped((f) => !f)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setFlipped((f) => !f);
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={`Flip ${isPremium ? 'VINTORA Premium' : 'VINTORA Standard'} card preview to ${flipped ? 'front' : 'back'}`}
      >
        {/* Soft calibrated studio floor shadow beneath floating metal card */}
        <div
          aria-hidden="true"
          className={`absolute -inset-x-3 -bottom-5 top-8 rounded-[32px] blur-2xl pointer-events-none transition-all duration-500 ${
            isPremium
              ? 'bg-[radial-gradient(ellipse_at_center,rgba(218,182,112,0.28),rgba(10,8,7,0.55)_65%,transparent_80%)]'
              : 'bg-[radial-gradient(ellipse_at_center,rgba(190,196,204,0.16),rgba(10,10,12,0.48)_65%,transparent_80%)]'
          }`}
        />

        <motion.div
          animate={
            prefersReduced
              ? { rotateY: flipped ? 180 : 0 }
              : {
                  rotateX: flipped ? -tilt.rx : tilt.rx,
                  rotateY: (flipped ? 180 : 0) + tilt.ry,
                }
          }
          transition={{ type: 'spring', stiffness: 220, damping: 24, mass: 0.7 }}
          className="relative aspect-[1.586/1] w-full"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* ================= FRONT FACE ================= */}
          <div
            className={`absolute inset-0 rounded-[16px] p-4 sm:p-6 flex flex-col justify-between overflow-hidden ${
              isPremium
                ? 'border border-[#E7CA94]/75 shadow-[0_28px_60px_-10px_rgba(0,0,0,0.72),0_0_0_1px_rgba(201,164,107,0.24),inset_0_1.5px_0_rgba(255,246,220,0.5),inset_0_-1.5px_0_rgba(120,86,36,0.55)]'
                : 'border border-[#C9CDD3]/42 shadow-[0_24px_50px_-12px_rgba(0,0,0,0.6),0_0_0_1px_rgba(255,255,255,0.08),inset_0_1px_0_rgba(255,255,255,0.34),inset_0_-1.5px_0_rgba(0,0,0,0.48)]'
            }`}
            style={{
              ...frontSurfaceStyle,
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          >
            {/* Brushed metal micro-grain */}
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={brushedGrainStyle} />

            {/* Precision engraved surface geometry */}
            {isPremium ? <PremiumEngravingOverlay /> : <StandardEngravingOverlay />}

            {/* Subtle inner machined gold/silver hairline bevel */}
            <div
              aria-hidden="true"
              className={`absolute inset-[7px] rounded-[10px] pointer-events-none border ${
                isPremium ? 'border-[#E7CA94]/28' : 'border-[#D5D9DE]/14'
              }`}
            />

            {/* Directional metallic specular sheen responding to cursor */}
            {!prefersReduced && (
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none transition-opacity duration-300"
                style={{
                  background: isPremium
                    ? `radial-gradient(circle 250px at ${tilt.sx}% ${tilt.sy}%, rgba(255,245,214,0.22), rgba(215,175,105,0.08) 40%, transparent 72%)`
                    : `radial-gradient(circle 240px at ${tilt.sx}% ${tilt.sy}%, rgba(240,244,248,0.16), transparent 68%)`,
                }}
              />
            )}

            {/* Top Row: Connected cursive VINTORA wordmark + Edition + Contactless */}
            <div className="relative z-10 flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <VintoraLogo
                  tone={isPremium ? 'gold' : 'light'}
                  size="sm"
                  alignLeft
                  className="drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]"
                />
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <span
                  className={`text-[8.5px] sm:text-[10px] font-semibold tracking-[0.18em] sm:tracking-[0.26em] uppercase whitespace-nowrap ${
                    isPremium ? 'text-[#F0D9A8]' : 'text-[#D3D7DC]'
                  }`}
                >
                  {isPremium ? 'Premium' : 'Standard'}
                </span>
                <ContactlessWave isPremium={isPremium} />
              </div>
            </div>

            {/* Middle Row: Realistic Precision EMV Chip + Subtle Atelier Crest (Premium only) */}
            <div className="relative z-10 flex items-center justify-between gap-3 my-auto py-1">
              <div className="flex items-center gap-3">
                <div
                  className={`p-[2px] rounded-[9px] ${
                    isPremium
                      ? 'bg-gradient-to-br from-[#F2DBA6]/35 via-transparent to-[#7A5620]/45'
                      : 'bg-gradient-to-br from-[#E2E6EB]/25 via-transparent to-[#2D3035]/40'
                  }`}
                >
                  <VintoraEmvChip
                    edition={edition}
                    sheenX={tilt.sx}
                    sheenY={tilt.sy}
                  />
                </div>
              </div>

              {isPremium ? (
                <div className="flex flex-col items-end gap-1">
                  <AtelierInsignia />
                  <span className="text-[8px] tracking-[0.28em] uppercase text-[#DFC08A]/75 font-medium">
                    Private Edition
                  </span>
                </div>
              ) : (
                <span className="text-[8px] tracking-[0.24em] uppercase text-[#AEB3BA]/70 font-medium">
                  Debit
                </span>
              )}
            </div>

            {/* Masked Card Number (honest placeholder until issuer provides last 4) */}
            <div className="relative z-10 space-y-2.5">
              <p
                className={`font-mono-tabular text-[15px] sm:text-[17px] tracking-[0.22em] font-medium ${
                  isPremium
                    ? 'text-[#F7EBCE] drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]'
                    : 'text-[#EFF1F4] drop-shadow-[0_1px_1px_rgba(0,0,0,0.55)]'
                }`}
              >
                {issued && cardLast4
                  ? `••••  ••••  ••••  ${cardLast4}`
                  : '••••  ••••  ••••  ••••'}
              </p>

              {/* Bottom Row: Cardholder, Expiry placeholder, Status */}
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[7.5px] sm:text-[8px] uppercase tracking-[0.2em] text-[#A9A29A]">
                    Cardholder
                  </p>
                  <p className="text-[11px] sm:text-[12.5px] font-medium tracking-[0.14em] text-[#F7F3EC] truncate mt-0.5">
                    {displayName}
                  </p>
                </div>

                <div className="flex items-end gap-4 sm:gap-5 shrink-0">
                  <div className="text-right">
                    <p className="text-[7.5px] sm:text-[8px] uppercase tracking-[0.18em] text-[#A9A29A]">
                      Valid Thru
                    </p>
                    <p className="font-mono-tabular text-[10.5px] sm:text-[11.5px] tracking-[0.1em] text-[#E6E0D6] mt-0.5">
                      {issued ? 'Issuer' : '--/--'}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-[7.5px] sm:text-[8px] uppercase tracking-[0.18em] text-[#A9A29A]">
                      Status
                    </p>
                    <p
                      className={`text-[9.5px] sm:text-[10.5px] font-semibold tracking-[0.14em] uppercase mt-0.5 ${
                        issued ? 'text-[#8FD1AE]' : isPremium ? 'text-[#EED39C]' : 'text-[#D6DAE0]'
                      }`}
                    >
                      {issued ? cardStateLabel || 'Issued' : 'Preview'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ================= BACK FACE ================= */}
          <div
            className={`absolute inset-0 rounded-[16px] flex flex-col justify-between overflow-hidden ${
              isPremium
                ? 'border border-[#E7CA94]/65 shadow-[0_28px_60px_-10px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,244,218,0.38)]'
                : 'border border-[#C9CDD3]/38 shadow-[0_24px_50px_-12px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.28)]'
            }`}
            style={{
              ...backSurfaceStyle,
              transform: 'rotateY(180deg)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          >
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={brushedGrainStyle} />

            {/* Magnetic stripe */}
            <div
              className={`w-full h-10 sm:h-11 mt-5 sm:mt-6 relative ${
                isPremium
                  ? 'bg-gradient-to-r from-[#060606] via-[#1B1815] to-[#060606] border-y border-[#C9A46B]/30'
                  : 'bg-gradient-to-r from-[#090A0B] via-[#1C1E22] to-[#090A0B] border-y border-white/10'
              }`}
            />

            {/* Authorized signature + protected CVV strip */}
            <div className="px-5 sm:px-6 space-y-3 my-auto">
              <div className="flex items-center gap-3">
                <div
                  className="flex-1 h-8 rounded-[3px] flex items-center px-3 justify-between"
                  style={{
                    background:
                      'repeating-linear-gradient(-45deg, #272320, #272320 4px, #312B26 4px, #312B26 8px)',
                  }}
                >
                  <span className="text-[8px] uppercase tracking-[0.18em] text-[#B5A99B]">
                    Authorized Signature
                  </span>
                </div>
                <div className="w-16 h-8 rounded-[3px] bg-[#EFECE6] text-[#1A1614] flex flex-col items-center justify-center shrink-0">
                  <span className="text-[7px] uppercase tracking-[0.14em] text-[#706256] leading-none">
                    CVV
                  </span>
                  <span className="font-mono-tabular text-xs font-semibold leading-tight">
                    •••
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2 text-[9px] leading-relaxed text-[#A89E93]">
                <Lock className="w-3 h-3 shrink-0 mt-0.5 text-[#DFC08A]" />
                <span>
                  Sensitive PAN, expiry, and security codes are never stored by{' '}
                  <VintoraWordmark />. Revealed exclusively through an approved issuing partner session once issued.
                </span>
              </div>
            </div>

            {/* Footer line */}
            <div className="px-4 sm:px-6 pb-3.5 sm:pb-5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[9px] text-[#B8AFA4]">
              <span className="inline-flex items-center gap-1.5">
                <VintoraLogo tone={isPremium ? 'gold' : 'light'} size="xs" alignLeft />
              </span>
              <span className="uppercase tracking-[0.16em] text-[8px] sm:text-[8.5px] whitespace-nowrap">
                {isPremium ? 'Premium Edition' : 'Standard Edition'} · Issuer Pending
              </span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Subtle interactive hint bar directly below card */}
      <div className="flex items-center justify-center gap-3 text-[11px] text-[#CBBFAE]">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="inline-flex items-center gap-1.5 hover:text-[#F7F3EC] transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCw className="w-3 h-3" />
          {flipped ? 'Show Front Face' : 'Flip to Inspect Back'}
        </button>
        <span aria-hidden="true" className="text-[#5C4A3B]">·</span>
        <span className="text-[#A89A8A]">
          {isPremium ? '18K Brushed-Gold EMV Module' : 'Brushed-Silver EMV Module'}
        </span>
      </div>
    </div>
  );
}
