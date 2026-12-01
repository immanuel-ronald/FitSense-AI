export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink text-sm font-bold text-white">
        F
      </span>
      {!compact && (
        <span className="font-semibold tracking-tight text-ink">
          FitSense <span className="font-medium text-accent">AI</span>
        </span>
      )}
    </div>
  );
}
