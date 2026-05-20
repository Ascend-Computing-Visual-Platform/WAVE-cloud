<<<<<<< Updated upstream
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-gray-200 ${className}`}
=======
type SkeletonProps = {
  className?: string;
};

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      className={`animate-pulse rounded-md bg-[var(--color-bg-muted)] ${className}`}
>>>>>>> Stashed changes
      aria-hidden
    />
  );
}
