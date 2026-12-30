// The same SVG string is used on screen and for export.

import { HEIGHT, WIDTH } from '../cards/svg.ts';

export const svgDataUrl = (svg: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export async function svgToPng(svg: string): Promise<Blob> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => {
      resolve();
    };
    image.onerror = () => {
      reject(new Error('the card image did not load'));
    };
    image.src = svgDataUrl(svg);
  });
  // The card contains images, and `load` only means the file parsed. Not every engine can decode()
  // an SVG, but it has loaded, so ignore that failure.
  await image.decode().catch(() => undefined);

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no 2d canvas');
  context.drawImage(image, 0, 0, WIDTH, HEIGHT);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png');
  });
  // iOS holds canvas memory until the element is garbage collected, and limits the total.
  canvas.width = 0;
  if (!blob) throw new Error('the canvas could not be encoded');
  return blob;
}

export const pngFile = (blob: Blob, name: string) => new File([blob], name, { type: 'image/png' });

export function canShareFile(file: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoking the URL immediately cancels the download in some browsers.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

/**
 * Call directly from the tap handler with the file ready: browsers only allow sharing during a
 * user gesture.
 */
export async function shareOrDownload(file: File): Promise<void> {
  if (!canShareFile(file)) {
    download(file);
    return;
  }
  try {
    // Share the file only; some apps drop the image if text is included.
    await navigator.share({ files: [file] });
  } catch (error) {
    // AbortError means the user closed the sheet, InvalidStateError means it's already open.
    // Neither needs handling.
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'AbortError' || name === 'InvalidStateError') return;
    download(file);
  }
}
