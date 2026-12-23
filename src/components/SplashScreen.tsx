import { useEffect, useState } from 'react';

interface SplashScreenProps {
  holdMs?: number;
  fadeMs?: number;
}

export function SplashScreen({ holdMs = 1100, fadeMs = 500 }: SplashScreenProps) {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>('visible');

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setPhase('fading'), holdMs);
    const doneTimer = window.setTimeout(() => setPhase('done'), holdMs + fadeMs);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [holdMs, fadeMs]);

  if (phase === 'done') return null;

  return (
    <div
      role="status"
      aria-label="Between Visits loading"
      onClick={() => setPhase('fading')}
      className={`no-print fixed inset-0 z-[100] flex items-center justify-center bg-[#f9fafa] transition-opacity duration-500 ease-out ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <img
        src="/landing.png"
        alt="Between Visits — Care Between Appointments"
        className="w-[78vw] max-w-[380px] h-auto object-contain select-none"
      />
    </div>
  );
}
