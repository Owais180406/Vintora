import { useRef, useState, type ReactNode } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';

export const VINTORA_EASE = [0.16, 1, 0.3, 1] as const;

export const VINTORA_SPRING = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.75,
};

/**
 * Razor-thin antique gold reading progress rule pinned to the top viewport edge.
 * Uses GPU-only scaleX driven by page scroll position.
 */
export function ScrollProgressBar() {
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  if (prefersReduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX, transformOrigin: '0% 50%' }}
      className="fixed top-0 left-0 right-0 h-[2px] z-[60] pointer-events-none bg-gradient-to-r from-[#8A653A] via-[#E7CE9F] to-[#C9A46B] shadow-[0_0_8px_rgba(223,192,138,0.45)]"
    />
  );
}

interface AtelierRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  as?: 'div' | 'section' | 'article';
  id?: string;
}

/**
 * Choreographed scroll-triggered entrance with zero layout thrash.
 */
export function AtelierReveal({
  children,
  className = '',
  delay = 0,
  y = 22,
  as = 'section',
  id,
}: AtelierRevealProps) {
  const prefersReduced = useReducedMotion();
  const MotionTag =
    as === 'section' ? motion.section : as === 'article' ? motion.article : motion.div;

  if (prefersReduced) {
    const Tag = as;
    return (
      <Tag id={id} className={className}>
        {children}
      </Tag>
    );
  }

  return (
    <MotionTag
      id={id}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.62, delay, ease: VINTORA_EASE }}
      className={className}
    >
      {children}
    </MotionTag>
  );
}

interface EditorialParallaxProps {
  children: ReactNode;
  className?: string;
  offset?: number;
}

/**
 * Subtle vertical scroll parallax for campaign photography frames.
 * Disabled automatically when prefers-reduced-motion is enabled.
 */
export function EditorialParallax({
  children,
  className = '',
  offset = 28,
}: EditorialParallaxProps) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });
  const y = useTransform(scrollYProgress, [0, 1], [-offset, offset]);

  return (
    <div ref={ref} className={`overflow-hidden ${className}`}>
      {prefersReduced ? (
        <div className="w-full h-full">{children}</div>
      ) : (
        <motion.div
          style={{ y, scale: 1.08 }}
          className="w-full h-full will-change-transform"
        >
          {children}
        </motion.div>
      )}
    </div>
  );
}

interface MagneticWrapperProps {
  children: ReactNode;
  className?: string;
  strength?: number;
}

/**
 * Restrained pointer-tracking magnetic drift for primary desktop CTAs.
 * Automatically inert on touch devices and reduced-motion setups.
 */
export function MagneticWrapper({
  children,
  className = '',
  strength = 0.22,
}: MagneticWrapperProps) {
  const ref = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const [pos, setPos] = useState({ x: 0, y: 0 });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReduced || !ref.current) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const max = 8;
    setPos({
      x: Math.max(-max, Math.min(max, dx * strength)),
      y: Math.max(-max, Math.min(max, dy * strength)),
    });
  };

  const handleLeave = () => setPos({ x: 0, y: 0 });

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      animate={{ x: pos.x, y: pos.y }}
      transition={{ type: 'spring', stiffness: 320, damping: 24, mass: 0.4 }}
      className={`inline-flex ${className}`}
    >
      {children}
    </motion.div>
  );
}

interface PageTransitionProps {
  pageKey: string;
  children: ReactNode;
}

/**
 * Smooth entrance choreography when switching between top-level views.
 */
export function PageTransition({ pageKey, children }: PageTransitionProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) return <div key={pageKey}>{children}</div>;

  return (
    <motion.div
      key={pageKey}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.36, ease: VINTORA_EASE }}
      className="w-full"
    >
      {children}
    </motion.div>
  );
}

/**
 * Choreographed container for staggered editorial grids and lists.
 */
export function AtelierStagger({
  children,
  className = '',
  delay = 0.04,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.05 }}
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: delay, delayChildren: 0.04 },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Individual staggered child item inside AtelierStagger.
 */
export function AtelierStaggerItem({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.48, ease: VINTORA_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Warm champagne/espresso luxury shimmer skeleton placeholder.
 */
export function AtelierSkeleton({
  className = 'h-4 w-full rounded-[4px]',
  tone = 'light',
}: {
  className?: string;
  tone?: 'light' | 'dark';
}) {
  return (
    <div
      aria-hidden="true"
      className={`${tone === 'dark' ? 'vintora-skeleton-dark' : 'vintora-skeleton'} ${className}`}
    />
  );
}

/**
 * Calm editorial entrance wrapper for empty states and confirmations.
 */
export function AtelierEmptyState({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.985, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.42, ease: VINTORA_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

