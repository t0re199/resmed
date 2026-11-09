import { type ChartPalette, chartPalette } from '../charts/palette';
import { useColorScheme } from './useColorScheme';

export function useChartPalette(): ChartPalette {
  return chartPalette(useColorScheme());
}
