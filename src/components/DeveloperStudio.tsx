import React from 'react';
import { Code2, Palette, RotateCcw, Save, Sliders, Type as TypeIcon, Building2 } from 'lucide-react';
import {
  THEME_PRESETS,
  type AppButtonLabels,
  type AppCustomizationConfig,
  type AppThemeColors
} from '../utils/devConfig';

interface DeveloperStudioProps {
  config: AppCustomizationConfig;
  onChange: (next: AppCustomizationConfig) => void;
  onSaveServer: () => Promise<void>;
  onResetDefaults: () => Promise<void>;
  saving: boolean;
  saveNotice: string;
  devUsername: string;
}

const COLOR_FIELDS: Array<{ key: keyof AppThemeColors; label: string; hint: string }> = [
  { key: 'bgBase', label: 'Tło bazowe / Pasek boczny', hint: 'Główna rama i nawigacja' },
  { key: 'bgMain', label: 'Tło obszaru roboczego', hint: 'Główna przestrzeń pod kartami' },
  { key: 'bgPanel', label: 'Tło paneli i nagłówków', hint: 'Nagłówki tabel i karty' },
  { key: 'border', label: 'Obramowania i linie', hint: 'Ramki tabel i przycisków' },
  { key: 'accent', label: 'Akcent / Przyciski główne', hint: 'Badge, główne CTA i linki' },
  { key: 'accentText', label: 'Tekst na przyciskach głównych', hint: 'Kontrast na kolorze akcentu' },
  { key: 'activeNav', label: 'Aktywna zakładka / Przycisk', hint: 'Wybrana sekcja w menu' },
  { key: 'textPrimary', label: 'Tekst główny', hint: 'Nagłówki i treść podstawowa' },
  { key: 'textMuted', label: 'Tekst pomocniczy', hint: 'Opisy, etykiety i daty' },
  { key: 'vacantBg', label: 'Wolne łóżko / Status OK', hint: 'Kafelki wolnych pokoi' },
  { key: 'dangerBg', label: 'Alert / Usterki / Usuń', hint: 'Krytyczne badge i przyciski' }
];

const ACTION_BUTTON_FIELDS: Array<{ key: keyof AppButtonLabels; label: string }> = [
  { key: 'reportFault', label: 'Przycisk w górnym pasku (Zgłoś usterkę)' },
  { key: 'logout', label: 'Przycisk wylogowania' },
  { key: 'mapViewPlan', label: 'Przycisk widoku mapy #1 (Plan + Pokoje)' },
  { key: 'mapViewTable', label: 'Przycisk widoku mapy #2 (Tabela pokoi)' },
  { key: 'commentAction', label: 'Przycisk komentowania (Dziennik zmiany)' },
  { key: 'addAction', label: 'Przycisk dodawania (+ Dodaj)' }
];

const NAV_BUTTON_FIELDS: Array<{ key: keyof AppButtonLabels; label: string }> = [
  { key: 'navMap', label: 'Zakładka: Mapa budynku' },
  { key: 'navResidents', label: 'Zakładka: Mieszkańcy' },
  { key: 'navGuests', label: 'Zakładka: Rejestr gości' },
  { key: 'navGym', label: 'Zakładka: Siłownia' },
  { key: 'navFaults', label: 'Zakładka: Usterki pokoi' },
  { key: 'navPitch', label: 'Zakładka: Grafik boiska' },
  { key: 'navLostCards', label: 'Zakładka: Zgubione karty' },
  { key: 'navSpecialKeys', label: 'Zakładka: Klucze Radio / Montażownia' },
  { key: 'navShifts', label: 'Zakładka: Grafik zmian' },
  { key: 'navPasswords', label: 'Zakładka: Hasła systemowe' },
  { key: 'navHandover', label: 'Zakładka: Dziennik zmiany' }
];

export const DeveloperStudio: React.FC<DeveloperStudioProps> = ({
  config,
  onChange,
  onSaveServer,
  onResetDefaults,
  saving,
  saveNotice,
  devUsername
}) => {
  const updateColor = (key: keyof AppThemeColors, val: string) => {
    onChange({
      ...config,
      colors: {
        ...config.colors,
        [key]: val
      }
    });
  };

  const updateButton = (key: keyof AppButtonLabels, val: string) => {
    onChange({
      ...config,
      buttons: {
        ...config.buttons,
        [key]: val
      }
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#343A48]">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#581C87] border border-[#A855F7]/60 text-[#F3E8FF] text-xs font-mono font-bold">
              <Code2 className="w-3.5 h-3.5" />
              <span>DEVELOPER STUDIO · {devUsername}</span>
            </span>
          </div>
          <h2 className="text-xl font-bold text-[#E6EDF3] mt-1.5">
            Konfiguracja Obiektu, Przycisków i Kolorów
          </h2>
          <p className="text-xs xl:text-sm text-[#9BA6B8]">
            Wszystkie zmiany działają na żywo w całej aplikacji (nazwa i adres akademika, etykiety przycisków oraz motyw kolorystyczny).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void onResetDefaults()}
            className="px-3 py-2 rounded bg-[#232730] border border-[#343A48] hover:border-[#F87171]/60 text-[#E6EDF3] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Przywróć domyślne</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void onSaveServer()}
            className="px-4 py-2 rounded bg-[#66C0F4] text-[#0B1926] text-xs font-bold flex items-center gap-1.5 hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Zapisywanie...' : 'Zapisz konfigurację'}</span>
          </button>
        </div>
      </div>

      {saveNotice && (
        <div className="px-4 py-2.5 rounded-lg bg-[#143D28]/60 border border-[#22C55E]/60 text-xs text-[#86EFAC] font-medium">
          {saveNotice}
        </div>
      )}

      {/* Top Row: Identity + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-[#171A21] border border-[#343A48] rounded-lg p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2 border-b border-[#343A48] pb-2.5">
            <Building2 className="w-4 h-4 text-[#66C0F4]" />
            <h3 className="text-sm font-bold text-[#E6EDF3]">Nazwa i adres domu studenckiego</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="dev-dorm-name" className="block text-xs text-[#9BA6B8] mb-1">
                Nazwa domu studenckiego
              </label>
              <input
                id="dev-dorm-name"
                type="text"
                maxLength={60}
                value={config.dormName}
                onChange={e => onChange({ ...config, dormName: e.target.value })}
                className="w-full bg-[#232730] border border-[#343A48] focus:border-[#66C0F4] outline-none rounded px-3 py-2 text-xs text-[#E6EDF3]"
              />
            </div>

            <div>
              <label htmlFor="dev-dorm-address" className="block text-xs text-[#9BA6B8] mb-1">
                Adres budynku
              </label>
              <input
                id="dev-dorm-address"
                type="text"
                maxLength={80}
                value={config.dormAddress}
                onChange={e => onChange({ ...config, dormAddress: e.target.value })}
                className="w-full bg-[#232730] border border-[#343A48] focus:border-[#66C0F4] outline-none rounded px-3 py-2 text-xs text-[#E6EDF3]"
              />
            </div>

            <div>
              <label htmlFor="dev-header-subtitle" className="block text-xs text-[#9BA6B8] mb-1">
                Tytuł aplikacji w nagłówku
              </label>
              <input
                id="dev-header-subtitle"
                type="text"
                maxLength={80}
                value={config.headerSubtitle}
                onChange={e => onChange({ ...config, headerSubtitle: e.target.value })}
                className="w-full bg-[#232730] border border-[#343A48] focus:border-[#66C0F4] outline-none rounded px-3 py-2 text-xs text-[#E6EDF3]"
              />
            </div>

            <div>
              <label htmlFor="dev-radio-override" className="block text-xs text-[#9BA6B8] mb-1">
                Nazwa studia radiowego (puste = auto)
              </label>
              <input
                id="dev-radio-override"
                type="text"
                maxLength={50}
                value={config.radioNameOverride}
                onChange={e => onChange({ ...config, radioNameOverride: e.target.value })}
                placeholder="np. Radio Horyzont"
                className="w-full bg-[#232730] border border-[#343A48] focus:border-[#66C0F4] outline-none rounded px-3 py-2 text-xs text-[#E6EDF3]"
              />
            </div>
          </div>
        </section>

        {/* Live Preview Card */}
        <section className="lg:col-span-5 bg-[#171A21] border border-[#343A48] rounded-lg p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center gap-2 border-b border-[#343A48] pb-2.5">
            <Sliders className="w-4 h-4 text-[#66C0F4]" />
            <h3 className="text-sm font-bold text-[#E6EDF3]">Podgląd zmian na żywo</h3>
          </div>

          <div className="rounded-lg border border-[#343A48] bg-[#232730] p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded bg-[#66C0F4] text-[#0B1926] font-bold text-xs tracking-wide">
                  {(config.dormName.trim() || 'DS Horyzont').toUpperCase()}
                </span>
                <span className="text-xs font-bold text-[#E6EDF3]">{config.headerSubtitle || 'Dziennik Operacyjny Recepcji'}</span>
              </div>
              <span className="text-[11px] text-[#9BA6B8]">{config.dormAddress || 'ul. Akademicka 14'}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#343A48]">
              <span className="px-2.5 py-1 rounded bg-[#323B76] text-[#E0E4FF] text-xs font-semibold">
                {config.buttons.navMap}
              </span>
              <span className="px-2.5 py-1 rounded bg-[#66C0F4] text-[#0B1926] text-xs font-bold">
                + {config.buttons.reportFault}
              </span>
              <span className="px-2.5 py-1 rounded bg-[#143D28] text-[#86EFAC] text-xs font-semibold">
                Wolne łóżko
              </span>
              <span className="px-2.5 py-1 rounded bg-[#691B1B] text-[#FECACA] text-xs font-semibold">
                {config.buttons.commentAction}
              </span>
            </div>
          </div>

          <p className="text-[11px] text-[#9BA6B8]">
            Konto Developer ma również pełny dostęp do wszystkich zakładek (ADM + Serwis Techniczny), dzięki czemu możesz od razu sprawdzić wygląd każdej podstrony.
          </p>
        </section>
      </div>

      {/* Colors & Theme Presets */}
      <section className="bg-[#171A21] border border-[#343A48] rounded-lg p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#343A48] pb-3">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#66C0F4]" />
            <h3 className="text-sm font-bold text-[#E6EDF3]">Kolory aplikacji i gotowe motywy</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {THEME_PRESETS.map(preset => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange({ ...config, colors: { ...preset.colors } })}
                className="px-2.5 py-1.5 rounded bg-[#232730] border border-[#343A48] hover:border-[#66C0F4] text-xs text-[#E6EDF3] flex items-center gap-1.5 cursor-pointer"
              >
                <span
                  className="w-3 h-3 rounded-full border border-white/30 inline-block"
                  style={{ backgroundColor: preset.colors.accent }}
                />
                <span>{preset.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {COLOR_FIELDS.map(field => {
            const val = config.colors[field.key];
            return (
              <div
                key={field.key}
                className="p-3 rounded-lg bg-[#232730] border border-[#343A48] flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <label htmlFor={`dev-color-${field.key}`} className="block text-xs font-semibold text-[#E6EDF3] truncate">
                    {field.label}
                  </label>
                  <p className="text-[11px] text-[#9BA6B8] truncate">{field.hint}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    id={`dev-color-${field.key}`}
                    type="color"
                    value={/^#[0-9A-Fa-f]{6}$/.test(val) ? val : '#66C0F4'}
                    onChange={e => updateColor(field.key, e.target.value.toUpperCase())}
                    aria-label={field.label}
                    className="w-8 h-8 rounded cursor-pointer bg-transparent border border-[#343A48] p-0.5"
                  />
                  <input
                    type="text"
                    value={val}
                    maxLength={7}
                    onChange={e => updateColor(field.key, e.target.value.toUpperCase())}
                    aria-label={`${field.label} kod HEX`}
                    className="w-20 bg-[#171A21] border border-[#343A48] rounded px-2 py-1 text-[11px] font-mono text-[#E6EDF3]"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Buttons & Navigation Labels */}
      <section className="bg-[#171A21] border border-[#343A48] rounded-lg p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2 border-b border-[#343A48] pb-2.5">
          <TypeIcon className="w-4 h-4 text-[#66C0F4]" />
          <h3 className="text-sm font-bold text-[#E6EDF3]">Przyciski akcji i etykiety menu</h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="flex flex-col gap-3">
            <p className="text-xs font-bold uppercase text-[#9BA6B8]">Przyciski akcji</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ACTION_BUTTON_FIELDS.map(field => (
                <div key={field.key}>
                  <label htmlFor={`dev-btn-${field.key}`} className="block text-[11px] text-[#9BA6B8] mb-1">
                    {field.label}
                  </label>
                  <input
                    id={`dev-btn-${field.key}`}
                    type="text"
                    maxLength={40}
                    value={config.buttons[field.key]}
                    onChange={e => updateButton(field.key, e.target.value)}
                    className="w-full bg-[#232730] border border-[#343A48] focus:border-[#66C0F4] outline-none rounded px-2.5 py-1.5 text-xs text-[#E6EDF3]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <p className="text-xs font-bold uppercase text-[#9BA6B8]">Zakładki paska bocznego</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {NAV_BUTTON_FIELDS.map(field => (
                <div key={field.key}>
                  <label htmlFor={`dev-btn-${field.key}`} className="block text-[11px] text-[#9BA6B8] mb-1">
                    {field.label}
                  </label>
                  <input
                    id={`dev-btn-${field.key}`}
                    type="text"
                    maxLength={40}
                    value={config.buttons[field.key]}
                    onChange={e => updateButton(field.key, e.target.value)}
                    className="w-full bg-[#232730] border border-[#343A48] focus:border-[#66C0F4] outline-none rounded px-2.5 py-1.5 text-xs text-[#E6EDF3]"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
