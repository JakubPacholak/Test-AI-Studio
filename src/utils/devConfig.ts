export interface AppThemeColors {
  bgBase: string;
  bgMain: string;
  bgPanel: string;
  border: string;
  accent: string;
  accentText: string;
  activeNav: string;
  textPrimary: string;
  textMuted: string;
  vacantBg: string;
  dangerBg: string;
}

export interface AppButtonLabels {
  reportFault: string;
  logout: string;
  mapViewPlan: string;
  mapViewTable: string;
  commentAction: string;
  addAction: string;
  navMap: string;
  navResidents: string;
  navGuests: string;
  navGym: string;
  navFaults: string;
  navPitch: string;
  navLostCards: string;
  navSpecialKeys: string;
  navShifts: string;
  navPasswords: string;
  navHandover: string;
}

export interface AppCustomizationConfig {
  dormName: string;
  dormAddress: string;
  headerSubtitle: string;
  radioNameOverride: string;
  colors: AppThemeColors;
  buttons: AppButtonLabels;
}

export const DEFAULT_APP_COLORS: AppThemeColors = {
  bgBase: '#171A21',
  bgMain: '#1E2128',
  bgPanel: '#232730',
  border: '#343A48',
  accent: '#66C0F4',
  accentText: '#0B1926',
  activeNav: '#323B76',
  textPrimary: '#E6EDF3',
  textMuted: '#9BA6B8',
  vacantBg: '#143D28',
  dangerBg: '#691B1B'
};

export const DEFAULT_BUTTON_LABELS: AppButtonLabels = {
  reportFault: 'Zgłoś usterkę',
  logout: 'Wyloguj',
  mapViewPlan: 'Plan + Pokoje',
  mapViewTable: 'Tabela pokoi',
  commentAction: 'Komentuj',
  addAction: 'Dodaj',
  navMap: 'mapa-budynku',
  navResidents: 'mieszkańcy',
  navGuests: 'rejestr-gości',
  navGym: 'siłownia',
  navFaults: 'usterki-pokoi',
  navPitch: 'grafik-boiska',
  navLostCards: 'zgubione-karty',
  navSpecialKeys: 'klucze-radio-montażownia',
  navShifts: 'grafik-zmian',
  navPasswords: 'hasła-systemowe',
  navHandover: 'dziennik-zmiany'
};

export const DEFAULT_APP_CONFIG: AppCustomizationConfig = {
  dormName: 'DS Horyzont',
  dormAddress: 'ul. Akademicka 14',
  headerSubtitle: 'Dziennik Operacyjny Recepcji',
  radioNameOverride: '',
  colors: { ...DEFAULT_APP_COLORS },
  buttons: { ...DEFAULT_BUTTON_LABELS }
};

export const THEME_PRESETS: Array<{ id: string; name: string; colors: AppThemeColors }> = [
  {
    id: 'default',
    name: 'Domyślny Granat',
    colors: { ...DEFAULT_APP_COLORS }
  },
  {
    id: 'emerald',
    name: 'Szmaragdowa Noc',
    colors: {
      bgBase: '#0E1715',
      bgMain: '#13201D',
      bgPanel: '#192A26',
      border: '#2A423C',
      accent: '#34D399',
      accentText: '#06281E',
      activeNav: '#1B4332',
      textPrimary: '#ECFDF5',
      textMuted: '#94B8AE',
      vacantBg: '#14532D',
      dangerBg: '#7F1D1D'
    }
  },
  {
    id: 'royal',
    name: 'Królewski Fiolet',
    colors: {
      bgBase: '#141224',
      bgMain: '#1B1830',
      bgPanel: '#242040',
      border: '#3B3463',
      accent: '#A78BFA',
      accentText: '#1A0F36',
      activeNav: '#4C1D95',
      textPrimary: '#F3F0FF',
      textMuted: '#A8A1C7',
      vacantBg: '#143D28',
      dangerBg: '#7C1D3A'
    }
  },
  {
    id: 'amber',
    name: 'Grafit & Bursztyn',
    colors: {
      bgBase: '#161618',
      bgMain: '#1E1E22',
      bgPanel: '#27272C',
      border: '#3E3E47',
      accent: '#F59E0B',
      accentText: '#1A1205',
      activeNav: '#4A3410',
      textPrimary: '#F4F4F5',
      textMuted: '#A1A1AA',
      vacantBg: '#17402A',
      dangerBg: '#7F1D1D'
    }
  },
  {
    id: 'crimson',
    name: 'Obsydian & Rubin',
    colors: {
      bgBase: '#161215',
      bgMain: '#1F191E',
      bgPanel: '#2A2128',
      border: '#453542',
      accent: '#FB7185',
      accentText: '#2A0810',
      activeNav: '#5E1A32',
      textPrimary: '#FFF1F2',
      textMuted: '#BCA4AC',
      vacantBg: '#143D28',
      dangerBg: '#881337'
    }
  }
];

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
}

export function sanitizeText(value: unknown, fallback: string, maxLen = 80, allowEmpty = false): string {
  if (typeof value !== 'string') return fallback;
  // Strip ASCII control characters safely
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
  if (!cleaned && !allowEmpty) return fallback;
  return cleaned;
}

export function sanitizeColor(value: unknown, fallback: string): string {
  if (isValidHexColor(value)) return value.trim().toUpperCase();
  return fallback;
}

export function sanitizeAppConfig(raw: unknown): AppCustomizationConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawColors = obj.colors && typeof obj.colors === 'object' ? (obj.colors as Record<string, unknown>) : {};
  const rawButtons = obj.buttons && typeof obj.buttons === 'object' ? (obj.buttons as Record<string, unknown>) : {};

  const colors: AppThemeColors = {
    bgBase: sanitizeColor(rawColors.bgBase, DEFAULT_APP_COLORS.bgBase),
    bgMain: sanitizeColor(rawColors.bgMain, DEFAULT_APP_COLORS.bgMain),
    bgPanel: sanitizeColor(rawColors.bgPanel, DEFAULT_APP_COLORS.bgPanel),
    border: sanitizeColor(rawColors.border, DEFAULT_APP_COLORS.border),
    accent: sanitizeColor(rawColors.accent, DEFAULT_APP_COLORS.accent),
    accentText: sanitizeColor(rawColors.accentText, DEFAULT_APP_COLORS.accentText),
    activeNav: sanitizeColor(rawColors.activeNav, DEFAULT_APP_COLORS.activeNav),
    textPrimary: sanitizeColor(rawColors.textPrimary, DEFAULT_APP_COLORS.textPrimary),
    textMuted: sanitizeColor(rawColors.textMuted, DEFAULT_APP_COLORS.textMuted),
    vacantBg: sanitizeColor(rawColors.vacantBg, DEFAULT_APP_COLORS.vacantBg),
    dangerBg: sanitizeColor(rawColors.dangerBg, DEFAULT_APP_COLORS.dangerBg)
  };

  const buttons: AppButtonLabels = {
    reportFault: sanitizeText(rawButtons.reportFault, DEFAULT_BUTTON_LABELS.reportFault, 40),
    logout: sanitizeText(rawButtons.logout, DEFAULT_BUTTON_LABELS.logout, 32),
    mapViewPlan: sanitizeText(rawButtons.mapViewPlan, DEFAULT_BUTTON_LABELS.mapViewPlan, 40),
    mapViewTable: sanitizeText(rawButtons.mapViewTable, DEFAULT_BUTTON_LABELS.mapViewTable, 40),
    commentAction: sanitizeText(rawButtons.commentAction, DEFAULT_BUTTON_LABELS.commentAction, 32),
    addAction: sanitizeText(rawButtons.addAction, DEFAULT_BUTTON_LABELS.addAction, 32),
    navMap: sanitizeText(rawButtons.navMap, DEFAULT_BUTTON_LABELS.navMap, 40),
    navResidents: sanitizeText(rawButtons.navResidents, DEFAULT_BUTTON_LABELS.navResidents, 40),
    navGuests: sanitizeText(rawButtons.navGuests, DEFAULT_BUTTON_LABELS.navGuests, 40),
    navGym: sanitizeText(rawButtons.navGym, DEFAULT_BUTTON_LABELS.navGym, 40),
    navFaults: sanitizeText(rawButtons.navFaults, DEFAULT_BUTTON_LABELS.navFaults, 40),
    navPitch: sanitizeText(rawButtons.navPitch, DEFAULT_BUTTON_LABELS.navPitch, 40),
    navLostCards: sanitizeText(rawButtons.navLostCards, DEFAULT_BUTTON_LABELS.navLostCards, 40),
    navSpecialKeys: sanitizeText(rawButtons.navSpecialKeys, DEFAULT_BUTTON_LABELS.navSpecialKeys, 40),
    navShifts: sanitizeText(rawButtons.navShifts, DEFAULT_BUTTON_LABELS.navShifts, 40),
    navPasswords: sanitizeText(rawButtons.navPasswords, DEFAULT_BUTTON_LABELS.navPasswords, 40),
    navHandover: sanitizeText(rawButtons.navHandover, DEFAULT_BUTTON_LABELS.navHandover, 40)
  };

  return {
    dormName: sanitizeText(obj.dormName, DEFAULT_APP_CONFIG.dormName, 60),
    dormAddress: sanitizeText(obj.dormAddress, DEFAULT_APP_CONFIG.dormAddress, 80),
    headerSubtitle: sanitizeText(obj.headerSubtitle, DEFAULT_APP_CONFIG.headerSubtitle, 80),
    radioNameOverride: sanitizeText(obj.radioNameOverride, '', 50, true),
    colors,
    buttons
  };
}

export function isCustomThemeActive(colors: AppThemeColors): boolean {
  return (Object.keys(DEFAULT_APP_COLORS) as Array<keyof AppThemeColors>).some(
    key => colors[key].toUpperCase() !== DEFAULT_APP_COLORS[key].toUpperCase()
  );
}
