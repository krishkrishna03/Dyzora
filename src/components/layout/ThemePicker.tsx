import { Check, Palette } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ColorPaletteId } from '../../types/analytics';
import { COLOR_PALETTES } from '../../utils/formatters';
import { getAppThemeHueRotation, useAppTheme } from '../theme/AppThemeContext';

const PALETTE_IDS = Object.keys(COLOR_PALETTES) as ColorPaletteId[];

export function ThemePicker() {
  const { theme, setTheme } = useAppTheme();
  const [open, setOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const inverseHue = getAppThemeHueRotation(theme);

  useEffect(() => {
    if (!open) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={pickerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Change dashboard theme"
        aria-expanded={open}
        title={`Dashboard theme: ${COLOR_PALETTES[theme].label}`}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-400/20 text-white/85 hover:text-white hover:bg-blue-500/15 hover:border-blue-400/40 transition-colors cursor-pointer shrink-0"
      >
        <Palette className="w-4 h-4" />
      </button>

      {open && (
        <div
          role="group"
          aria-label="Dashboard themes"
          className="absolute right-0 top-full z-50 mt-2 w-48 rounded-xl bg-[#091124] border border-blue-400/25 p-1.5 shadow-2xl"
        >
          {PALETTE_IDS.map((id) => {
            const palette = COLOR_PALETTES[id];
            const isSelected = theme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTheme(id);
                  setOpen(false);
                }}
                aria-pressed={isSelected}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-white/90 hover:bg-blue-500/15 transition-colors cursor-pointer"
              >
                <span
                  aria-hidden="true"
                  className="h-3 w-3 rounded-full shrink-0"
                  style={{
                    backgroundColor: palette.primary,
                    filter: inverseHue === 0 ? undefined : `hue-rotate(-${inverseHue}deg)`,
                  }}
                />
                <span className="flex-1">{palette.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-white" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
