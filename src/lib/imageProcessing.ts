/* 
  Image Processing Utils for Forensic Analysis 
*/

export interface PixelData {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface HistogramData {
  index: number;
  r: number;
  g: number;
  b: number;
}

/**
 * Generates histogram data from an ImageData object.
 */
export function getHistogramData(imageData: ImageData): HistogramData[] {
  const r = new Array(256).fill(0);
  const g = new Array(256).fill(0);
  const b = new Array(256).fill(0);

  for (let i = 0; i < imageData.data.length; i += 4) {
    r[imageData.data[i]]++;
    g[imageData.data[i + 1]]++;
    b[imageData.data[i + 2]]++;
  }

  return Array.from({ length: 256 }, (_, i) => ({
    index: i,
    r: r[i],
    g: g[i],
    b: b[i],
  }));
}

/**
 * Sobel Edge Detection
 */
export function applySobel(imageData: ImageData): ImageData {
  const width = imageData.width;
  const height = imageData.height;
  const data = imageData.data;
  const output = new ImageData(width, height);
  const outputData = output.data;

  const grayscale = new Uint8ClampedArray(width * height);
  for (let i = 0; i < data.length; i += 4) {
    grayscale[i / 4] = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
  }

  const vertical = [
    -1, 0, 1,
    -2, 0, 2,
    -1, 0, 1
  ];
  const horizontal = [
    -1, -2, -1,
     0,  0,  0,
     1,  2,  1
  ];

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let pixelX = 0;
      let pixelY = 0;

      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const val = grayscale[(y + ky) * width + (x + kx)];
          pixelX += val * vertical[(ky + 1) * 3 + (kx + 1)];
          pixelY += val * horizontal[(ky + 1) * 3 + (kx + 1)];
        }
      }

      const magnitude = Math.sqrt(pixelX * pixelX + pixelY * pixelY);
      const idx = (y * width + x) * 4;
      outputData[idx] = magnitude;
      outputData[idx + 1] = magnitude;
      outputData[idx + 2] = magnitude;
      outputData[idx + 3] = 255;
    }
  }

  return output;
}

/**
 * Error Level Analysis (ELA)
 * - resave image at 95% quality
 * - compare with original
 * - scale the difference
 */
export async function performELA(canvas: HTMLCanvasElement, quality: number = 0.95, multiplier: number = 20): Promise<ImageData> {
  const originalCtx = canvas.getContext('2d', { willReadFrequently: true });
  if (!originalCtx) throw new Error("Could not get context");

  const width = canvas.width;
  const height = canvas.height;
  const originalData = originalCtx.getImageData(0, 0, width, height).data;

  // Create a temporary link and canvas for compression
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = width;
  tempCanvas.height = height;
  const tempCtx = tempCanvas.getContext('2d')!;

  // Convert to JPEG at specific quality
  const jpegUrl = canvas.toDataURL('image/jpeg', quality);
  
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      tempCtx.drawImage(img, 0, 0);
      const compressedData = tempCtx.getImageData(0, 0, width, height).data;
      const output = new ImageData(width, height);
      const outData = output.data;

      for (let i = 0; i < originalData.length; i += 4) {
        const rDiff = Math.abs(originalData[i] - compressedData[i]);
        const gDiff = Math.abs(originalData[i + 1] - compressedData[i + 1]);
        const bDiff = Math.abs(originalData[i + 2] - compressedData[i + 2]);

        // Scale difference for visibility
        outData[i] = rDiff * multiplier;
        outData[i + 1] = gDiff * multiplier;
        outData[i + 2] = bDiff * multiplier;
        outData[i + 3] = 255;
      }
      resolve(output);
    };
    img.onerror = reject;
    img.src = jpegUrl;
  });
}
