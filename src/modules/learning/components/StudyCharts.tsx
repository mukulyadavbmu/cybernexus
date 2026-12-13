import type { DailyStudyPoint } from "@/modules/learning/types/learning.types";
import { formatStudyMinutes } from "@/modules/learning/utilities/learningCalculations";

export interface DailyStudyChartProps {
  points: readonly DailyStudyPoint[];
  timezone: string;
}

/**
 * Accessible SVG bar chart visualizing 14-day study duration in the user's IANA timezone.
 * Shows an honest zero-session state rather than fabricated baseline curves.
 */
export function DailyStudyChart({ points, timezone }: DailyStudyChartProps): React.JSX.Element {
  const totalMinutes = points.reduce((sum, pt) => sum + pt.minutes, 0);

  if (points.length === 0 || totalMinutes === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-border bg-background/40 px-4 py-8 text-center">
        <p className="text-sm font-medium text-foreground">
          No study sessions recorded in the past 14 days
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Log a session to visualize daily study minutes in your configured timezone ({timezone}).
        </p>
      </div>
    );
  }

  const maxMinutes = Math.max(60, ...points.map((p) => p.minutes));
  const chartWidth = 560;
  const chartHeight = 160;
  const barGap = 8;
  const barWidth = Math.floor((chartWidth - barGap * (points.length - 1)) / points.length);

  return (
    <div className="space-y-2">
      <figure
        aria-label={`Daily study time chart over ${String(points.length)} days in ${timezone}`}
      >
        <svg
          viewBox={`0 0 ${String(chartWidth)} ${String(chartHeight + 28)}`}
          className="h-44 w-full overflow-visible"
          role="img"
          aria-label="Daily study minutes bar chart"
        >
          {points.map((point, index) => {
            const height =
              point.minutes > 0
                ? Math.max(6, Math.round((point.minutes / maxMinutes) * chartHeight))
                : 2;
            const x = index * (barWidth + barGap);
            const y = chartHeight - height;
            const shortDay = point.date.slice(5);
            return (
              <g key={point.date}>
                <title>
                  {point.date}: {formatStudyMinutes(point.minutes)}
                </title>
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={height}
                  rx={3}
                  className={point.minutes > 0 ? "fill-primary" : "fill-muted"}
                />
                {index % 2 === 0 || index === points.length - 1 ? (
                  <text
                    x={x + barWidth / 2}
                    y={chartHeight + 18}
                    textAnchor="middle"
                    className="fill-muted-foreground text-[10px]"
                  >
                    {shortDay}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        <figcaption className="flex flex-wrap items-center justify-between text-xs text-muted-foreground">
          <span>
            Past {String(points.length)} days ({timezone})
          </span>
          <span>Peak day: {formatStudyMinutes(Math.max(...points.map((p) => p.minutes)))}</span>
        </figcaption>
      </figure>
    </div>
  );
}

export interface IndependentMetricBarProps {
  label: string;
  percentage: number | null;
  detailText: string;
  emptyLabel?: string;
  accentClass?: string;
}

/**
 * Independent metric progress bar guarding null/zero-denominator percentages explicitly.
 */
export function IndependentMetricBar({
  label,
  percentage,
  detailText,
  emptyLabel = "Not estimated",
  accentClass = "bg-primary",
}: IndependentMetricBarProps): React.JSX.Element {
  const clampedWidth = percentage === null ? 0 : Math.min(100, Math.max(0, percentage));

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="text-muted-foreground">
          {detailText} ·{" "}
          <strong className="text-foreground">
            {percentage === null ? emptyLabel : `${String(percentage)}%`}
          </strong>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage === null ? 0 : Math.min(100, Math.round(percentage))}
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className={`h-full transition-all ${accentClass}`}
          style={{ width: `${String(clampedWidth)}%` }}
        />
      </div>
    </div>
  );
}
