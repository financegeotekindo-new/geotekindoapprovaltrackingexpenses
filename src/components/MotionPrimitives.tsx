import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

export const modalBackdropMotion = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: 0.2, ease: 'easeOut' as const }
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.15, ease: 'easeIn' as const }
  }
};

export const modalCardMotion = {
  initial: { opacity: 0, scale: 0.96, y: 8 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 350, damping: 30 }
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    transition: { duration: 0.15, ease: 'easeOut' as const }
  }
};

interface ModalBackdropProps {
  children: React.ReactNode;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  role?: string;
  ariaModal?: boolean | 'true' | 'false';
  ariaLabelledBy?: string;
}

export const AnimatedModalBackdrop: React.FC<ModalBackdropProps> = ({
  children,
  className = 'fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4',
  onClick,
  role = 'dialog',
  ariaModal = true,
  ariaLabelledBy
}) => {
  return (
    <motion.div
      role={role}
      aria-modal={ariaModal}
      aria-labelledby={ariaLabelledBy}
      initial={modalBackdropMotion.initial}
      animate={modalBackdropMotion.animate}
      exit={modalBackdropMotion.exit}
      onClick={onClick}
      className={className}
      style={{ willChange: 'opacity' }}
    >
      {children}
    </motion.div>
  );
};

interface ModalCardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
}

export const AnimatedModalCard: React.FC<ModalCardProps> = ({
  children,
  className = 'bg-white rounded-2xl shadow-2xl border border-slate-200 w-full',
  onClick
}) => {
  return (
    <motion.div
      initial={modalCardMotion.initial}
      animate={modalCardMotion.animate}
      exit={modalCardMotion.exit}
      onClick={onClick}
      className={className}
      style={{ willChange: 'transform, opacity' }}
    >
      {children}
    </motion.div>
  );
};

interface AnimatedModalShellProps {
  isOpen: boolean;
  children: React.ReactNode;
  backdropClassName?: string;
  cardClassName?: string;
  onBackdropClick?: React.MouseEventHandler<HTMLDivElement>;
  role?: string;
  ariaLabelledBy?: string;
  modalKey?: string;
}

export const AnimatedModalShell: React.FC<AnimatedModalShellProps> = ({
  isOpen,
  children,
  backdropClassName,
  cardClassName,
  onBackdropClick,
  role,
  ariaLabelledBy,
  modalKey = 'modal'
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <AnimatedModalBackdrop
          key={modalKey}
          className={backdropClassName}
          onClick={onBackdropClick}
          role={role}
          ariaLabelledBy={ariaLabelledBy}
        >
          <AnimatedModalCard
            className={cardClassName}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </AnimatedModalCard>
        </AnimatedModalBackdrop>
      )}
    </AnimatePresence>
  );
};

interface StaggerCardProps {
  index: number;
  className?: string;
  children: React.ReactNode;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
}

export const StaggerCard: React.FC<StaggerCardProps> = ({
  index,
  className = '',
  children,
  onClick
}) => {
  const prefersReducedMotion = useReducedMotion();
  // 40ms stagger capped at index 6 (240ms) + 220ms duration = 460ms max (< 500ms)
  const delay = prefersReducedMotion ? 0 : Math.min(index, 6) * 0.04;
  const duration = prefersReducedMotion ? 0 : 0.22;

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration,
        delay,
        ease: [0.22, 1, 0.36, 1]
      }}
      onClick={onClick}
      className={className}
      style={prefersReducedMotion ? undefined : { willChange: 'transform, opacity' }}
    >
      {children}
    </motion.div>
  );
};

interface SpringToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  onColorClass?: string;
  offColorClass?: string;
  className?: string;
}

export const SpringToggleSwitch: React.FC<SpringToggleSwitchProps> = ({
  checked,
  onChange,
  ariaLabel,
  title,
  disabled = false,
  size = 'sm',
  onColorClass = 'bg-teal-600',
  offColorClass = 'bg-slate-300',
  className = ''
}) => {
  const [isPressed, setIsPressed] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const isMd = size === 'md';
  // sm: track 36x20px (w-9 h-5), thumb 14px (w-3.5 h-3.5), off x=3, on x=19
  // md: track 44x24px (w-11 h-6), thumb 18px (w-4.5 h-4.5), off x=3, on x=23
  const trackSize = isMd ? 'w-11 h-6' : 'w-9 h-5';
  const thumbSize = isMd ? 'w-4.5 h-4.5' : 'w-3.5 h-3.5';
  const offX = 3;
  const onX = isMd ? 23 : 19;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      onPointerDown={() => {
        if (!disabled) setIsPressed(true);
      }}
      onPointerUp={() => setIsPressed(false)}
      onPointerLeave={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
      onKeyDown={(e) => {
        if (!disabled && (e.key === ' ' || e.key === 'Enter')) {
          setIsPressed(true);
        }
      }}
      onKeyUp={() => setIsPressed(false)}
      className={`relative inline-flex ${trackSize} flex-shrink-0 items-center rounded-full transition-colors duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? onColorClass : offColorClass
      } ${className}`}
    >
      <motion.span
        initial={false}
        animate={{
          x: checked ? onX : offX,
          scaleX: !prefersReducedMotion && isPressed ? 1.15 : 1
        }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { type: 'spring', stiffness: 500, damping: 30 }
        }
        style={{
          originX: checked ? 1 : 0,
          willChange: 'transform'
        }}
        className={`pointer-events-none block ${thumbSize} rounded-full bg-white shadow-xs`}
      />
    </button>
  );
};
