import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface RevealSectionProps {
  children: React.ReactNode;
  className?: string;
  id?: string;
  'aria-labelledby'?: string;
  delay?: number;
}

const CINEMATIC_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const RevealSection: React.FC<RevealSectionProps> = ({
  children,
  className = '',
  id,
  'aria-labelledby': ariaLabelledBy,
  delay = 0,
}) => {
  const prefersReduced = useReducedMotion();
  const hasObserver =
    typeof window !== 'undefined' && typeof IntersectionObserver !== 'undefined';

  if (prefersReduced || !hasObserver) {
    return (
      <section id={id} aria-labelledby={ariaLabelledBy} className={className}>
        {children}
      </section>
    );
  }

  return (
    <motion.section
      id={id}
      aria-labelledby={ariaLabelledBy}
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.06 }}
      transition={{ duration: 0.72, delay, ease: CINEMATIC_EASE }}
    >
      {children}
    </motion.section>
  );
};
