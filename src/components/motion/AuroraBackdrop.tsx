import React from 'react';

export const AuroraBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-background"
    >
      {/* Top Indigo-Cyan Aurora Light Field behind frosted glass panels */}
      <div
        className="absolute -top-40 left-1/2 h-[38rem] w-[68rem] -translate-x-1/2 rounded-full opacity-75 blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse at 50% 45%, rgba(56, 189, 248, 0.22) 0%, rgba(99, 102, 241, 0.18) 38%, rgba(168, 85, 247, 0.09) 62%, rgba(5, 7, 17, 0) 82%)',
        }}
      />

      {/* Mid-Left Electric Violet Glass Refraction Orb */}
      <div
        className="absolute top-[32%] -left-48 h-[34rem] w-[34rem] rounded-full opacity-55 blur-3xl"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(139, 92, 246, 0.22) 0%, rgba(59, 130, 246, 0.1) 52%, rgba(5, 7, 17, 0) 78%)',
        }}
      />

      {/* Lower-Right Cyan-Teal Glass Refraction Orb */}
      <div
        className="absolute -bottom-44 -right-32 h-[36rem] w-[42rem] rounded-full opacity-60 blur-3xl"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(34, 211, 238, 0.18) 0%, rgba(79, 70, 229, 0.12) 48%, rgba(5, 7, 17, 0) 78%)',
        }}
      />
    </div>
  );
};
