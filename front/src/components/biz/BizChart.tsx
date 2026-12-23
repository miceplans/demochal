'use client';

import { useCallback, useState } from 'react';
import styled from '@emotion/styled';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { EmptyNote } from './BizUi';

export type ChartSeries = {
  label: string;
  values: number[];
  /** 막대(양·건수) 또는 선(비율·추이). 데이터가 적을 때 곡선으로 추세를 꾸며내지 않게 선은 직선이다. */
  kind: 'bar' | 'line';
  /** 단위가 다른 두 계열(노출수와 클릭률 등)은 오른쪽 축을 따로 쓴다. */
  axis?: 'left' | 'right';
  format?: (value: number) => string;
};

/** 폭을 재기 전(SSR·첫 렌더) 기본값. 이후에는 실제 폭을 써서 글자가 확대되지 않는다. */
const DEFAULT_WIDTH = 640;
const PAD_TOP = 16;
const PAD_BOTTOM = 28;
const PAD_SIDE = 44;
const TICKS = 4;
const MAX_BAR_WIDTH = 40;
/** 이 개수 이하의 점은 그래프 대신 숫자로 보여준다. */
export const MIN_CHART_POINTS = 4;

const BAR_COLORS = [c.lightBlue, c.paleBlue];
// 선끼리의 순서로 고른다. 여러 공고를 겹쳐 그릴 때를 위해 5색까지 둔다.
const LINE_COLORS = [c.primaryDark, c.green, c.gray500, c.gray900, c.red];

/** 12px 라벨의 대략적인 폭(한글 12px, 숫자·기호 7px) + 좌우 여백. 좁을 때 겹치는 라벨을 솎는 데 쓴다. */
const labelWidth = (label: string) =>
  [...label].reduce((sum, ch) => sum + (/[가-힣]/.test(ch) ? 12 : 7), 8);

/** 눈금 4칸이 깔끔한 배수로 떨어지는 최소 상한. 정수 데이터는 눈금도 정수로 둔다. */
export function niceMax(value: number) {
  if (value <= 0) return TICKS;
  const raw = value / TICKS;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * magnitude).find((s) => s >= raw) ??
    10 * magnitude;
  const integerStep = Number.isInteger(value) ? Math.max(1, Math.ceil(step)) : step;
  return integerStep * TICKS;
}

export const formatCompact = (value: number) =>
  value >= 10_000
    ? `${Number((value / 10_000).toFixed(1))}만`
    : value >= 1000
      ? `${Number((value / 1000).toFixed(1))}천`
      : String(Number(value.toFixed(2)));

const defaultFormat = (value: number) => value.toLocaleString('ko-KR');

/**
 * biz 콘솔 공용 차트(막대 + 선 조합). 축 글자는 gray700(흰 배경 대비 약 5:1),
 * 맨 위 눈금이 잘리지 않게 위 여백을 두고, 마우스를 올리면 해당 지점의 값을 보여준다.
 */
export function BizChart({
  labels,
  series,
  height = 200,
  ariaLabel,
  emptyText = '아직 집계된 데이터가 없어요.',
}: {
  labels: string[];
  series: ChartSeries[];
  height?: number;
  ariaLabel: string;
  emptyText?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const measureRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const n = labels.length;
  const hasData = series.some((s) => s.values.some((v) => v > 0));
  if (n === 0 || !hasData) return <EmptyNote>{emptyText}</EmptyNote>;
  if (n < MIN_CHART_POINTS) return <ChartNumbers labels={labels} series={series} />;

  const hasRight = series.some((s) => s.axis === 'right');
  const left = PAD_SIDE;
  const right = width - (hasRight ? PAD_SIDE : 12);
  const plotW = right - left;
  const plotH = height - PAD_TOP - PAD_BOTTOM;
  const slot = plotW / n;
  const maxOf = (axis: 'left' | 'right') =>
    niceMax(
      Math.max(0, ...series.filter((s) => (s.axis ?? 'left') === axis).flatMap((s) => s.values)),
    );
  const max = { left: maxOf('left'), right: maxOf('right') };
  const y = (value: number, axis: 'left' | 'right') =>
    PAD_TOP + plotH - (value / max[axis]) * plotH;
  const xCenter = (i: number) => left + slot * (i + 0.5);
  const bars = series.filter((s) => s.kind === 'bar');
  const lines = series.filter((s) => s.kind === 'line');
  const lineColor = (s: ChartSeries) => LINE_COLORS[lines.indexOf(s) % LINE_COLORS.length];
  const barGroupW = Math.min(slot * 0.64, MAX_BAR_WIDTH * Math.max(1, bars.length));
  const barW = barGroupW / Math.max(1, bars.length);
  const labelEvery = Math.max(
    Math.ceil(n / 10),
    Math.ceil(Math.max(...labels.map(labelWidth)) / slot),
  );
  const leftFormat = series.find((s) => (s.axis ?? 'left') === 'left')?.format;
  const rightFormat = series.find((s) => s.axis === 'right')?.format;

  return (
    <Wrap>
      {series.length > 1 && (
        <Legend aria-hidden>
          {series.map((s) => (
            <span key={s.label}>
              <i
                data-kind={s.kind}
                style={{
                  background:
                    s.kind === 'bar' ? (BAR_COLORS[bars.indexOf(s)] ?? c.lightBlue) : lineColor(s),
                }}
              />
              {s.label}
            </span>
          ))}
        </Legend>
      )}
      <div ref={measureRef} style={{ position: 'relative' }} onMouseLeave={() => setHover(null)}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width="100%"
          height={height}
          style={{ display: 'block' }}
          role="img"
          aria-label={ariaLabel}
        >
          {Array.from({ length: TICKS + 1 }, (_, i) => {
            const ratio = i / TICKS;
            const ty = PAD_TOP + plotH * (1 - ratio);
            return (
              <g key={i}>
                <line x1={left} x2={right} y1={ty} y2={ty} stroke={c.gray100} />
                <text x={left - 8} y={ty + 4} fontSize={12} fill={c.gray700} textAnchor="end">
                  {(leftFormat ?? formatCompact)(Number((max.left * ratio).toFixed(2)))}
                </text>
                {hasRight && (
                  <text x={right + 8} y={ty + 4} fontSize={12} fill={c.gray700}>
                    {(rightFormat ?? formatCompact)(Number((max.right * ratio).toFixed(2)))}
                  </text>
                )}
              </g>
            );
          })}
          {hover !== null && (
            <rect
              x={left + slot * hover}
              y={PAD_TOP}
              width={slot}
              height={plotH}
              fill={c.gray50}
              stroke={c.gray100}
            />
          )}
          {bars.map((s, si) =>
            s.values.map((value, i) => {
              const top = y(value, s.axis ?? 'left');
              const h = PAD_TOP + plotH - top;
              return (
                <rect
                  key={`${s.label}-${i}`}
                  x={xCenter(i) - barGroupW / 2 + si * barW}
                  y={top}
                  width={Math.max(1, barW - 2)}
                  height={h}
                  rx={Math.min(4, h / 2)}
                  fill={hover === i ? c.primary : (BAR_COLORS[si] ?? c.lightBlue)}
                />
              );
            }),
          )}
          {series.map((s) => {
            if (s.kind !== 'line') return null;
            const color = lineColor(s);
            const points = s.values.map((v, i) => [xCenter(i), y(v, s.axis ?? 'left')] as const);
            return (
              <g key={s.label}>
                <polyline
                  points={points.map(([px, py]) => `${px},${py}`).join(' ')}
                  fill="none"
                  stroke={color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
                {points.map(([px, py], i) => (
                  <circle
                    key={i}
                    cx={px}
                    cy={py}
                    r={hover === i ? 5 : 3.5}
                    fill={color}
                    stroke={c.white}
                    strokeWidth={1.5}
                  />
                ))}
              </g>
            );
          })}
          {labels.map((label, i) =>
            i === n - 1 || (i % labelEvery === 0 && n - 1 - i >= labelEvery) ? (
              <text
                key={`${label}-${i}`}
                x={xCenter(i)}
                y={height - 8}
                fontSize={12}
                fill={c.gray700}
                textAnchor="middle"
              >
                {label}
              </text>
            ) : null,
          )}
          {labels.map((label, i) => (
            <rect
              key={`hit-${i}`}
              data-testid="chart-hit"
              x={left + slot * i}
              y={0}
              width={slot}
              height={height}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
          ))}
        </svg>
        {hover !== null && (
          <Tooltip
            role="status"
            style={{
              left: `${(xCenter(hover) / width) * 100}%`,
              transform: `translateX(${hover > n / 2 ? '-105%' : '5%'})`,
            }}
          >
            <strong>{labels[hover]}</strong>
            {series.map((s) => (
              <span key={s.label}>
                {s.label} {(s.format ?? defaultFormat)(s.values[hover] ?? 0)}
              </span>
            ))}
          </Tooltip>
        )}
      </div>
    </Wrap>
  );
}

/** 점이 너무 적을 때는 선을 그어 추세처럼 보이게 하지 않고 숫자만 보여준다. */
function ChartNumbers({ labels, series }: { labels: string[]; series: ChartSeries[] }) {
  return (
    <Numbers>
      {labels.map((label, i) => (
        <div key={`${label}-${i}`}>
          <dt>{label}</dt>
          {series.map((s) => (
            <dd key={s.label}>
              {series.length > 1 && <span>{s.label}</span>}
              <strong>{(s.format ?? defaultFormat)(s.values[i] ?? 0)}</strong>
            </dd>
          ))}
        </div>
      ))}
    </Numbers>
  );
}

const Wrap = styled.div({ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 });
const Legend = styled.div({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '4px 12px',
  ...textStyle.finePrint,
  color: c.gray700,
  span: { display: 'inline-flex', alignItems: 'center', gap: 6 },
  i: { display: 'inline-block', width: 10, height: 10, borderRadius: 2 },
  'i[data-kind="line"]': { height: 3, borderRadius: 2 },
});
const Tooltip = styled.div({
  position: 'absolute',
  top: 8,
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  padding: '8px 10px',
  borderRadius: 8,
  background: c.gray900,
  color: c.white,
  pointerEvents: 'none',
  whiteSpace: 'nowrap',
  ...textStyle.finePrint,
  strong: { fontWeight: 600 },
});
const Numbers = styled.dl({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
  gap: 12,
  margin: 0,
  '& > div': {
    padding: 16,
    borderRadius: 8,
    background: c.gray50,
    border: `1px solid ${c.gray100}`,
  },
  dt: { ...textStyle.caption, color: c.gray700 },
  dd: {
    margin: '6px 0 0',
    display: 'flex',
    justifyContent: 'space-between',
    gap: 8,
    ...textStyle.caption,
    color: c.gray700,
  },
  strong: { ...textStyle.h3_2, color: c.gray900 },
});
