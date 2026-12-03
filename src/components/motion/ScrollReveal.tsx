import React from 'react';
import { motion, useReducedMotion, type Variants } from 'motion/react';

const CINEMATIC_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const VIEWPORT_CONFIG = {
  once: true,
  amount: 0.08,
} as const;

function canObserveViewport(): boolean {
  return typeof window !== 'undefined' && typeof IntersectionObserver !== 'undefined';
}

interface RevealHeadingProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
  as?: 'h1' | 'h2' | 'h3' | 'h4';
  immediate?: boolean;
  delay?: number;
}

export const RevealHeading: React.FC<RevealHeadingProps> = ({
  children,
  className = '',
  id,
  as = 'h2',
  immediate = false,
  delay = 0,
}) => {
  const prefersReduced = useReducedMotion();
  const MotionTag = motion[as];

  if (prefersReduced || !canObserveViewport()) {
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
      className={className}
      initial={{ opacity: 0, y: 28 }}
      {...(immediate
        ? { animate: { opacity: 1, y: 0 } }
        : { whileInView: { opacity: 1, y: 0 }, viewport: VIEWPORT_CONFIG })}
      transition={{ duration: 0.8, delay, ease: CINEMATIC_EASE }}
    >
      {children}
    </MotionTag>
  );
};

interface RevealTextProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
  as?: 'p' | 'div';
  immediate?: boolean;
  delay?: number;
}

export const RevealText: React.FC<RevealTextProps> = ({
  children,
  className = '',
  id,
  as = 'p',
  immediate = false,
  delay = 0.12,
}) => {
  const prefersReduced = useReducedMotion();
  const MotionTag = motion[as];

  if (prefersReduced || !canObserveViewport()) {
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
      className={className}
      initial={{ opacity: 0, y: 22 }}
      {...(immediate
        ? { animate: { opacity: 1, y: 0 } }
        : { whileInView: { opacity: 1, y: 0 }, viewport: VIEWPORT_CONFIG })}
      transition={{ duration: 0.7, delay, ease: CINEMATIC_EASE }}
    >
      {children}
    </MotionTag>
  );
};

interface RevealMediaProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
  immediate?: boolean;
  delay?: number;
}

export const RevealMedia: React.FC<RevealMediaProps> = ({
  children,
  className = '',
  id,
  immediate = false,
  delay = 0.18,
}) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced || !canObserveViewport()) {
    return (
      <div id={id} className={className}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      id={id}
      className={className}
      initial={{ opacity: 0, y: 24, scale: 0.975 }}
      {...(immediate
        ? { animate: { opacity: 1, y: 0, scale: 1 } }
        : { whileInView: { opacity: 1, y: 0, scale: 1 }, viewport: VIEWPORT_CONFIG })}
      transition={{ duration: 0.78, delay, ease: CINEMATIC_EASE }}
    >
      {children}
    </motion.div>
  );
};

interface RevealStaggerGridProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
  immediate?: boolean;
}

export const RevealStaggerGrid: React.FC<RevealStaggerGridProps> = ({
  children,
  className = '',
  staggerDelay = 0.095,
  immediate = false,
}) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced || !canObserveViewport()) {
    return <div className={className}>{children}</div>;
  }

  const containerVariants: Variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: staggerDelay,
      },
    },
  };

  return (
    <motion.div
      className={className}
      variants={containerVariants}
      initial="hidden"
      {...(immediate
        ? { animate: 'visible' }
        : { whileInView: 'visible', viewport: VIEWPORT_CONFIG })}
    >
      {children}
    </motion.div>
  );
};

interface RevealStaggerItemProps {
  children: React.ReactNode;
  className?: string;
  as?: 'div' | 'article' | 'li';
}

const ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.62,
      ease: CINEMATIC_EASE,
    },
  },
};

export const RevealStaggerItem: React.FC<RevealStaggerItemProps> = ({
  children,
  className = '',
  as = 'div',
}) => {
  const prefersReduced = useReducedMotion();
  const MotionTag = motion[as];

  if (prefersReduced || !canObserveViewport()) {
    const Tag = as;
    return <Tag className={className}>{children}</Tag>;
  }

  return (
    <MotionTag className={className} variants={ITEM_VARIANTS}>
      {children}
    </MotionTag>
  );
};
