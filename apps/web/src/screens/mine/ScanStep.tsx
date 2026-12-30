import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import type { Dictionary } from '../../i18n/dictionary.ts';
import { useSecondsLeft } from './parts.tsx';

/** Quiet zone around the code, in modules, so scanners can find it. */
const MARGIN = 4;

function QrCode({ text, label }: { text: string; label: string }) {
  const { size, dark } = useMemo(() => {
    // 0 picks the smallest QR version that fits.
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    const size = code.getModuleCount();
    let dark = '';
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (code.isDark(row, col)) dark += `M${String(col)} ${String(row)}h1v1h-1z`;
      }
    }
    return { size, dark };
  }, [text]);
  const side = size + 2 * MARGIN;
  return (
    <svg
      className="qr"
      role="img"
      aria-label={label}
      viewBox={`${String(-MARGIN)} ${String(-MARGIN)} ${String(side)} ${String(side)}`}
      shapeRendering="crispEdges"
    >
      <rect x={-MARGIN} y={-MARGIN} width={side} height={side} fill="#fff" />
      <path d={dark} fill="#000" />
    </svg>
  );
}

export function ScanStep({
  t,
  link,
  scanned,
  failed,
  waitUntil,
  onRetry,
}: {
  t: Dictionary;
  /** What to encode, or null before the first one arrives. */
  link: string | null;
  scanned: boolean;
  failed: boolean;
  /** When a flood wait ends, or 0. */
  waitUntil: number;
  onRetry: () => void;
}) {
  const held = useSecondsLeft(waitUntil) > 0;
  return (
    <>
      <p className="lead">{t.mine.scan.lead}</p>
      <p>{t.mine.scan.how}</p>
      {link && !failed && <QrCode text={link} label={t.mine.scan.code} />}
      {!link && !failed && <p role="status">{t.mine.working}</p>}
      {scanned && !failed && <p role="status">{t.mine.scan.scanned}</p>}
      {failed && (
        <button type="button" className="button primary" disabled={held} onClick={onRetry}>
          {t.mine.scan.again}
        </button>
      )}
      <p className="hint">{t.mine.phone.closeEarly}</p>
    </>
  );
}
