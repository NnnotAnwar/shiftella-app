/**
 * --- SKELETON ---
 * A single placeholder block a soft light passes over (motion.css). Compose several to mimic the shape of
 * content while it loads — calmer than a spinner and avoids layout jump.
 */
export function Skeleton({ className = '' }: { className?: string }) {
    return <span className={`skeleton block rounded-md bg-ink/8 dark:bg-white/8 ${className}`} />;
}
