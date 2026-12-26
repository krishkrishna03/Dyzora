import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { ColorPaletteId } from '../../types/analytics';
import { COLOR_PALETTES } from '../../utils/formatters';

interface AppThemeContextValue {
  theme: ColorPaletteId;
  setTheme: (theme: ColorPaletteId) => void;
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

function isColorPaletteId(value: string | null): value is ColorPaletteId {
  return value !== null && Object.prototype.hasOwnProperty.call(COLOR_PALETTES, value);
}

function getSavedTheme(): ColorPaletteId {
  try {
    const savedTheme = window.localStorage.getItem('dv_app_theme');
    return isColorPaletteId(savedTheme) ? savedTheme : 'cobalt';
  } catch {
    return 'cobalt';
  }
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ColorPaletteId>(getSavedTheme);

  useEffect(() => {
    try {
      window.localStorage.setItem('dv_app_theme', theme);
    } catch {
      // Keep the selected theme for the current session when storage is unavailable.
    }
  }, [theme]);

  return (
    <AppThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </AppThemeContext.Provider>
  );
}

export function useAppTheme() {
  const context = useContext(AppThemeContext);
  if (!context) {
    throw new Error('useAppTheme must be used within an AppThemeProvider');
  }
  return context;
}

function getHue(hex: string): number {
  const red = parseInt(hex.slice(1, 3), 16) / 255;
  const green = parseInt(hex.slice(3, 5), 16) / 255;
  const blue = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;

  if (delta === 0) return 0;

  let hue: number;
  if (max === red) {
    hue = ((green - blue) / delta) % 6;
  } else if (max === green) {
    hue = (blue - red) / delta + 2;
  } else {
    hue = (red - green) / delta + 4;
  }
  return ((hue * 60) % 360 + 360) % 360;
}

export function getAppThemeHueRotation(theme: ColorPaletteId): number {
  return (
    (getHue(COLOR_PALETTES[theme].primary) -
      getHue(COLOR_PALETTES.cobalt.primary) +
      360) %
    360
  );
}

export function getDashboardThemeFilter(theme: ColorPaletteId): string | undefined {
  const rotation = getAppThemeHueRotation(theme);
  return rotation === 0 ? undefined : `hue-rotate(${rotation}deg)`;
}
