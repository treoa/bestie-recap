import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import type { Dictionary } from '../../i18n/dictionary.ts';
import { useSecondsLeft } from './parts.tsx';

/** White around the code, in modules, which scanners need to find it. */
const MARGIN = 4;

function QrCode({ text, label }: { text: string; label: string }) {
  const { size, dark } = useMemo(() => {
    // 0: the smallest size that holds the text.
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
  /** What to draw, null until the first one comes. */
  link: string | null;
  scanned: boolean;
  failed: boolean;
  /** End of a wait Telegram asked for, 0 when there is none. */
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
