import { useEffect, useRef } from 'react';
import { BRANDING } from '../config/branding';
import { type EmblemKind, loadPureEmblemCanvas } from '../game/logoUtils';

interface OfficialLogoPairProps {
  size?: 'sm' | 'md' | 'lg';
  showLabels?: boolean;
  showUniversityPlaceholder?: boolean;
}

function PureEmblemBadge({ kind, alt }: { kind: EmblemKind; alt: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    void loadPureEmblemCanvas(kind, 256, '#f7f5f0').then((pure) => {
      if (!active || !pure || !canvasRef.current) return;
      const ctx = canvasRef.current.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, 256, 256);
      ctx.drawImage(pure, 0, 0);
    });
    return () => {
      active = false;
    };
  }, [kind]);

  return (
    <canvas
      ref={canvasRef}
      width={256}
      height={256}
      aria-label={alt}
      role="img"
      className="w-full h-full object-contain block"
    />
  );
}

export function OfficialLogoPair({
  size = 'md',
  showUniversityPlaceholder = true,
}: OfficialLogoPairProps) {
  const dim =
    size === 'sm' ? 'w-12 h-12 p-0.5' : size === 'lg' ? 'w-24 h-24 p-1' : 'w-16 h-16 p-1';

  return (
    <div className="flex items-center gap-2.5">
      <div
        className={`${dim} bg-[#f7f5f0] rounded-md border border-[#d6d2c8] flex items-center justify-center shrink-0 overflow-hidden`}
        title={`${BRANDING.organizationFa}، ${BRANDING.universityFa}`}
      >
        <PureEmblemBadge
          kind="assoc"
          alt="نشان انجمن علمی زمین‌شناسی دانشگاه بین‌المللی امام خمینی (ره)"
        />
      </div>

      {showUniversityPlaceholder && BRANDING.universityLogoPath && (
        <div
          className={`${dim} bg-[#f7f5f0] rounded-md border border-[#d6d2c8] flex items-center justify-center shrink-0 overflow-hidden`}
          title={BRANDING.universityFa}
        >
          <PureEmblemBadge
            kind="univ"
            alt="نشان دانشگاه بین‌المللی امام خمینی (ره)"
          />
        </div>
      )}
    </div>
  );
}
