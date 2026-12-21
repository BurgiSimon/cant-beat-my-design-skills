// What the painter in the worker and the living layer on the page have to agree on, and nothing of either.

/** The barn's knoll in the foreground, in pixels of the picture. */
export const FORE = { W: 400, H: 212 };

/** Metres to the 16-bit distance the living layer compares with; the sky lies behind everything. */
export const SKY = 65535;
export const NEAR = 800; // whatever is nearer than this code belongs to the foreground
export const code = (d) => Math.min(SKY - 1, d < 200 ? d * 4 : NEAR + (d - 200) * 2.6);
