export type PlanningLayout = { open: boolean; share: number };

export function clampShare(value: number): number {
  return Math.min(55, Math.max(25, Math.round(value)));
}

export function planningLayout(saved: string | null, compact: boolean): PlanningLayout {
  const defaults = { open: !compact, share: 35 };
  if (!saved) return defaults;
  try {
    const data = JSON.parse(saved);
    if (typeof data?.open === 'boolean' && Number.isFinite(data.share)) {
      return { open: data.open, share: clampShare(data.share) };
    }
  } catch {
    // Ignore preferences from another version.
  }
  return defaults;
}
