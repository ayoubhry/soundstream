const FALLBACK_TINT = '#1A1716';

/**
 * Extracts a deep, readable dark background tint from an album cover URL.
 * Scales brightness safely downward so light text remains high-contrast.
 */
export async function extractDominantDarkTint(
  imageUrl?: string | null,
): Promise<string> {
  if (!imageUrl) return FALLBACK_TINT;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(FALLBACK_TINT);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let weightSum = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          // Prefer rich mid-tone colored pixels over pure black/white
          const lum = (r + g + b) / (3 * 255);
          const satWeight = sat * 1.4;
          const lumBoost = lum > 0.12 && lum < 0.85 ? 0.5 : 0;
          const weight = 0.25 + satWeight + lumBoost;
          rSum += r * weight;
          gSum += g * weight;
          bSum += b * weight;
          weightSum += weight;
        }

        if (weightSum === 0) {
          resolve(FALLBACK_TINT);
          return;
        }

        let rAvg = rSum / weightSum;
        let gAvg = gSum / weightSum;
        let bAvg = bSum / weightSum;

        // Clamp luminance cleanly to dark velvety backdrop (~11%–16% luminance)
        const rLum = 0.2126 * rAvg;
        const gLum = 0.7152 * gAvg;
        const bLum = 0.0722 * bAvg;
        const lum = rLum + gLum + bLum;
        const targetLum = 32;
        const factor = lum > 1 ? Math.min(0.42, targetLum / lum) : 0.2;

        // Blend gently toward matte charcoal #141214 so darks stay refined
        const rScaled = rAvg * factor;
        const gScaled = gAvg * factor;
        const bScaled = bAvg * factor;
        rAvg = Math.max(15, Math.min(64, Math.round(rScaled + 8)));
        gAvg = Math.max(14, Math.min(58, Math.round(gScaled + 7)));
        bAvg = Math.max(16, Math.min(64, Math.round(bScaled + 9)));

        resolve(`rgb(${rAvg}, ${gAvg}, ${bAvg})`);
      } catch {
        resolve(FALLBACK_TINT);
      }
    };

    img.onerror = () => resolve(FALLBACK_TINT);
    img.src = imageUrl;
  });
}
