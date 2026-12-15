import { useMemo } from 'react';
import { encode } from 'uqr';
import { qrPath } from './qrPath';

/**
 * A QR code drawn locally (uqr, MIT) — no image service, nothing leaves the
 * device, and it renders under the enforced CSP (plain inline SVG).
 */
export function QrCode({ value, label, className = '' }: { value: string; label: string; className?: string }) {
    const { size, path } = useMemo(() => {
        const qr = encode(value, { ecc: 'M', border: 2 });
        return { size: qr.size, path: qrPath(qr.data) };
    }, [value]);
    return (
        <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className={`bg-white ${className}`} shapeRendering="crispEdges">
            <path d={path} fill="#1b1a2e" />
        </svg>
    );
}
