import React from 'react';
import { Check } from 'lucide-react';

export interface StepItem {
  id: number;
  label: string;
  subtitle?: string;
}

interface StepperProps {
  steps: StepItem[];
  currentStep: number;
  maxReachableStep: number;
  onSelectStep: (stepId: number) => void;
}

export const Stepper: React.FC<StepperProps> = ({
  steps,
  currentStep,
  maxReachableStep,
  onSelectStep,
}) => {
  const gridColsClass =
    steps.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-4';

  return (
    <nav
      data-testid="cleaner-stepper"
      aria-label="Cleaning workflow progress"
      className="bg-surface border border-outline rounded-lg p-space-100 shadow-xs"
    >
      <ol className={`grid gap-space-100 ${gridColsClass}`}>
        {steps.map((step) => {
          const isCurrent = step.id === currentStep;
          const isCompleted = step.id < currentStep && step.id <= maxReachableStep;
          const isClickable = step.id <= maxReachableStep;

          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!isClickable}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => isClickable && onSelectStep(step.id)}
                className={`flex min-h-[46px] w-full items-center gap-space-100 rounded-md border px-space-100 py-space-75 text-left transition-colors duration-200 ${
                  isCurrent
                    ? 'border-primary/50 bg-accent-dark/55 text-accent-light cursor-pointer'
                    : isCompleted
                    ? 'border-success/35 bg-success-tint text-on-success-tint hover:border-success/55 cursor-pointer'
                    : isClickable
                    ? 'border-outline bg-surface-elevated text-text-primary hover:bg-surface-interactive cursor-pointer'
                    : 'border-outline-variant bg-background-secondary text-text-disabled cursor-not-allowed'
                } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold tabular-nums ${
                    isCurrent
                      ? 'bg-primary text-on-primary'
                      : isCompleted
                      ? 'bg-success text-on-success'
                      : 'bg-surface-deep text-text-secondary'
                  }`}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : step.id}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-label text-label-md truncate">{step.label}</span>
                  {step.subtitle && (
                    <span className="block font-caption text-[11px] opacity-80 truncate">
                      {step.subtitle}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
