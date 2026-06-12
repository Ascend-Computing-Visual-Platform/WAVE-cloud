/** 对齐 @mui/x-charts 系列图数据点 */
export type ChartSeries<T extends Record<string, unknown> = Record<string, unknown>> = {
  dataKey: keyof T & string;
  label?: string;
  color?: string;
};

export type ChartCommonProps<T extends Record<string, unknown>> = {
  dataset: readonly T[];
  xAxisKey: keyof T & string;
  series: readonly ChartSeries<T>[];
  height?: number;
  className?: string;
};
