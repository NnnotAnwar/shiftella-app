/** Side + offsets of the centred square crop of a w×h picture. */
export function squareCrop(w: number, h: number): { side: number; sx: number; sy: number } {
    const side = Math.min(w, h);
    return { side, sx: Math.round((w - side) / 2), sy: Math.round((h - side) / 2) };
}
