import React from 'react';

export const AuroraBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background"
    >
      {/* Subtle deep charcoal-olive wash matching the dark theme */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -10%, rgba(163, 167, 122, 0.08) 0%, rgba(19, 18, 9, 0.4) 45%, rgba(0, 0, 0, 0) 100%)',
        }}
      />
      <div
        className="absolute bottom-[-18rem] right-[-10rem] h-[28rem] w-[36rem] rounded-full opacity-30 blur-3xl"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(85, 91, 55, 0.25) 0%, rgba(19, 18, 9, 0.1) 55%, rgba(0, 0, 0, 0) 80%)',
        }}
      />
    </div>
  );
};
