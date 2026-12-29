// One SVG string is both what the screen shows and what gets exported.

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
  // A card holds pictures of its own, and load only promises that the file parsed.
  // Not every engine will decode an SVG this way, and it has loaded, so a refusal is
  // ignored.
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
  // iOS keeps canvas memory until the element is collected, and caps the total.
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
  // Revoking at once cancels the download in some browsers.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

/**
 * Must be called straight from the tap, with the file already made: browsers only
 * open the share sheet while the tap is still fresh.
 */
export async function shareOrDownload(file: File): Promise<void> {
  if (!canShareFile(file)) {
    download(file);
    return;
  }
  try {
    // Files only: some targets drop the image when text comes with it.
    await navigator.share({ files: [file] });
  } catch (error) {
    // Closing the sheet is a choice (AbortError), and a second tap while it is still
    // open is refused (InvalidStateError). Neither is a failure to work around.
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'AbortError' || name === 'InvalidStateError') return;
    download(file);
  }
}
