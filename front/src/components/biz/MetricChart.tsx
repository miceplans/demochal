'use client';

import { useId } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { colors as c, mobileFontSize, shadows } from '@/styles/design';

export type MetricPoint = {
  /** 축에 표시하는 짧은 라벨 */
  label: string;
  /** 툴팁·스크린리더용 전체 라벨 */
  title: string;
  value: number;
};

const compactNumber = new Intl.NumberFormat('ko-KR', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

function MetricTooltip({
  active,
  payload,
  name,
  format,
}: {
  active?: boolean;
  payload?: { payload?: MetricPoint }[];
  name: string;
  format: (value: number) => string;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div
      style={{
        padding: '8px 12px',
        borderRadius: 6,
        background: c.gray900,
        color: c.white,
        fontSize: mobileFontSize(12),
        lineHeight: 1.6,
        boxShadow: shadows.card,
        whiteSpace: 'nowrap',
      }}
    >
      <div>{point.title}</div>
      <strong>
        {name} {format(point.value)}
      </strong>
    </div>
  );
}

/** 단일 지표 차트. 추이는 area, 구간별 크기 비교는 bar를 쓴다. */
export function MetricChart({
  name,
  points,
  variant = 'bar',
  height = 180,
  format = (value) => value.toLocaleString(),
  formatTick = (value) => compactNumber.format(value),
  integer = false,
}: {
  name: string;
  points: MetricPoint[];
  variant?: 'area' | 'bar';
  height?: number;
  format?: (value: number) => string;
  formatTick?: (value: number) => string;
  /** 횟수·금액처럼 소수 눈금이 없는 지표 */
  integer?: boolean;
}) {
  const gradientId = `metric-fill-${useId().replace(/:/g, '')}`;
  // 눈금이 일부 생략되면 tickFormatter의 index가 데이터 순번과 달라지므로 title로 찾는다.
  const labels = new Map(points.map((point) => [point.title, point.label]));
  const empty = points.every((point) => point.value === 0);
  return (
    <div
      role="img"
      aria-label={`${name}: ${points.map((p) => `${p.title} ${format(p.value)}`).join(', ')}`}
      style={{ width: '100%', height }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={points}
          margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
          accessibilityLayer={false}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={c.primary} stopOpacity={0.2} />
              <stop offset="1" stopColor={c.primary} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={c.gray200} />
          <XAxis
            dataKey="title"
            tickFormatter={(title: string) => labels.get(title) ?? title}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={12}
            tick={{ fontSize: 12, fill: c.gray700 }}
          />
          <YAxis
            width={44}
            domain={empty ? [0, 4] : [0, 'auto']}
            allowDecimals={!integer}
            tickFormatter={formatTick}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: c.gray700 }}
          />
          <Tooltip
            content={<MetricTooltip name={name} format={format} />}
            cursor={variant === 'bar' ? { fill: c.gray100 } : { stroke: c.gray300 }}
          />
          {variant === 'bar' ? (
            <Bar
              dataKey="value"
              name={name}
              fill={c.primary}
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            />
          ) : (
            <Area
              type="linear"
              dataKey="value"
              name={name}
              stroke={c.primary}
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              dot={points.length <= 7 ? { r: 4, fill: c.primary, stroke: c.white } : false}
              activeDot={{ r: 5, fill: c.primary, stroke: c.white, strokeWidth: 2 }}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
