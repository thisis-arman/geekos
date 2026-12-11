/** A tiny line for 12 weeks of numbers; gaps where a week was not filled. */
export function Sparkline({
  values,
  color = 'currentColor',
  label,
}: {
  values: (number | null)[];
  color?: string;
  label: string;
}) {
  const max = Math.max(1, ...values.map((value) => value ?? 0));
  const width = 96;
  const height = 24;
  const step = width / Math.max(1, values.length - 1);
  const points = values.map((value, index) =>
    value === null
      ? null
      : `${(index * step).toFixed(1)},${(height - (value / max) * (height - 2) - 1).toFixed(1)}`,
  );
  const segments: string[][] = [[]];
  for (const point of points) {
    if (point) segments[segments.length - 1]?.push(point);
    else segments.push([]);
  }
  return (
    <svg width={width} height={height} role="img" aria-label={label} className="overflow-visible">
      {segments
        .filter((segment) => segment.length > 1)
        .map((segment, index) => (
          <polyline key={index} points={segment.join(' ')} fill="none" stroke={color} strokeWidth={1.5} />
        ))}
    </svg>
  );
}
