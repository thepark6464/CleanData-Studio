import React from 'react';
import { Check } from 'lucide-react';

export interface StepItem {
  id: number;
  label: string;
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
  return (
    <nav
      aria-label="Cleaning workflow progress"
      className="bg-surface border border-outline rounded-md p-space-100"
    >
      <ol className="grid grid-cols-2 gap-space-100 sm:grid-cols-4">
        {steps.map((step) => {
          const isCurrent = step.id === currentStep;
          const isCompleted = step.id < currentStep;
          const isClickable = step.id <= maxReachableStep;

          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!isClickable}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => isClickable && onSelectStep(step.id)}
                className={`flex min-h-[42px] w-full items-center gap-space-100 rounded border px-space-100 py-space-75 text-left font-label text-label-sm transition-colors duration-200 whitespace-nowrap shrink-0 ${
                  isCurrent
                    ? 'border-primary/60 bg-accent-dark/25 text-accent-light'
                    : isCompleted
                    ? 'border-success/40 bg-success-tint text-on-success-tint hover:border-success/60 cursor-pointer'
                    : isClickable
                    ? 'border-outline bg-surface-elevated text-text-primary hover:bg-surface-interactive cursor-pointer'
                    : 'border-outline-variant bg-background-secondary text-text-disabled cursor-not-allowed'
                } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-[11px] font-semibold tabular-nums ${
                    isCurrent
                      ? 'bg-primary text-on-primary'
                      : isCompleted
                      ? 'bg-success text-on-success'
                      : 'bg-surface-deep text-text-secondary'
                  }`}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : step.id}
                </span>
                <span className="truncate">{step.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
