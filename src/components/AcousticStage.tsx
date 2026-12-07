import { useEffect, useRef } from 'react';
import type { AudioLevels, ConnectionStatus } from '../hooks/useWonnyLive';

interface AcousticStageProps {
  status: ConnectionStatus;
  isMuted: boolean;
  isAssistantSpeaking: boolean;
  audioLevelsRef: React.MutableRefObject<AudioLevels>;
}

export function AcousticStage({
  status,
  isMuted,
  isAssistantSpeaking,
  audioLevelsRef,
}: AcousticStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ status, isMuted, isAssistantSpeaking });

  useEffect(() => {
    stateRef.current = { status, isMuted, isAssistantSpeaking };
  }, [status, isMuted, isAssistantSpeaking]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    let rafId = 0;
    let phase = 0;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const size = 220;
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }

      const {
        status: curStatus,
        isMuted: curMuted,
        isAssistantSpeaking: curSpeaking,
      } = stateRef.current;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const { input, output } = audioLevelsRef.current;
      const activeEnergy =
        curStatus === 'connected'
          ? curSpeaking
            ? Math.max(0.18, output)
            : curMuted
              ? 0.03
              : Math.max(0.06, input)
          : 0;

      if (!prefersReducedMotion) {
        phase += curStatus === 'connected' ? 0.03 + activeEnergy * 0.08 : 0.008;
      }

      // Outer subtle archival reference ring
      ctx.beginPath();
      ctx.arc(cx, cy, 88, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(27, 26, 23, 0.09)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Secondary responsive harmonic ring
      const baseRadius = 56;
      const points = 96;
      ctx.beginPath();
      for (let i = 0; i <= points; i++) {
        const angle = (i / points) * Math.PI * 2;
        const harmonicA = Math.sin(angle * 3 + phase) * (2.5 + activeEnergy * 16);
        const harmonicB = Math.cos(angle * 5 - phase * 1.3) * (1.2 + activeEnergy * 9);
        const idleBreath =
          curStatus === 'connecting'
            ? Math.sin(phase * 2) * 3
            : curStatus === 'idle'
              ? Math.sin(phase) * 1.2
              : 0;
        const r = baseRadius + harmonicA + harmonicB + idleBreath;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle =
        curStatus === 'connected'
          ? curSpeaking
            ? 'rgba(30, 46, 43, 0.85)'
            : 'rgba(140, 98, 57, 0.72)'
          : 'rgba(27, 26, 23, 0.28)';
      ctx.lineWidth = curStatus === 'connected' ? 1.5 : 1;
      ctx.stroke();

      // Inner solid focal core
      const coreRadius = 30 + activeEnergy * 8;
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
      ctx.fillStyle =
        curStatus === 'connected'
          ? curSpeaking
            ? '#1E2E2B'
            : '#2A3F3B'
          : '#EFE8D8';
      ctx.fill();
      ctx.strokeStyle =
        curStatus === 'connected' ? '#1E2E2B' : 'rgba(27, 26, 23, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Minimalist monogram inside core
      ctx.fillStyle = curStatus === 'connected' ? '#FBF8F1' : '#1B1A17';
      ctx.font = 'italic 500 22px "Cormorant Garamond", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('R', cx, cy + 1);

      ctx.restore();

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [audioLevelsRef]);

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="h-[220px] w-[220px] select-none"
      />
    </div>
  );
}
