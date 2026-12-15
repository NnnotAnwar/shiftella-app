/** Dark modules of a QR matrix as one SVG path (one 1×1 square per module). */
export function qrPath(data: boolean[][]): string {
    let d = '';
    data.forEach((row, y) =>
        row.forEach((on, x) => {
            if (on) d += `M${x} ${y}h1v1h-1z`;
        }),
    );
    return d;
}
