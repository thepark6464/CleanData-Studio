import React from 'react';

export const AuroraBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-background"
    >
      {/* Subtle Top Indigo-Violet Wash for Light SaaS Depth */}
      <div
        className="absolute -top-48 left-1/2 h-[34rem] w-[72rem] -translate-x-1/2 rounded-full opacity-70 blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse at 50% 40%, rgba(79, 70, 229, 0.08) 0%, rgba(99, 102, 241, 0.05) 45%, rgba(248, 250, 252, 0) 80%)',
        }}
      />

      {/* Soft Upper-Right Violet Highlight */}
      <div
        className="absolute top-[18%] -right-40 h-[28rem] w-[28rem] rounded-full opacity-55 blur-3xl"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(124, 58, 237, 0.06) 0%, rgba(79, 70, 229, 0.03) 50%, rgba(248, 250, 252, 0) 78%)',
        }}
      />
    </div>
  );
};
