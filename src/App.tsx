/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { db } from './firebase';
import {
  Building2,
  Map,
  Users,
  UserPlus,
  Wrench,
  Trophy,
  CreditCard,
  KeyRound,
  Lock,
  FileEdit,
  Plus,
  Radio,
  DoorOpen,
  ArrowRightLeft,
  LogOut,
  RotateCcw,
  X,
  Shield,
  Table,
  Layers,
  Clock,
  Trash2,
  Calendar,
  Check,
  Dumbbell,
  Phone,
  Upload,
  Ban,
  AlertCircle,
  UserCheck,
  Minus,
  Search,
  ArrowUpDown,
  Moon,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
  Bell,
  Code2,
  Eye,
  EyeOff
} from 'lucide-react';
import { DeveloperStudio } from './components/DeveloperStudio';
import {
  DEFAULT_APP_CONFIG,
  isCustomThemeActive,
  isValidHexColor,
  sanitizeAppConfig,
  type AppCustomizationConfig
} from './utils/devConfig';
import {
  clearPreviousDayGymSessions,
  formatPolishDate,
  isLostCardStillMissing,
  LOST_CARD_REPLACEMENT_PRICE_PLN,
  LOST_CARD_STATUS_OPTIONS,
  normalizeLostCardStatus,
  rolloverLostCardsForNewMonth,
  type LostCardStatus
} from './utils/dormRules';

type AccountRole = 'reception' | 'adm' | 'technician' | 'dev';
type ReceptionShiftId = '06-14' | '14-22' | '22-06';
type DayKey = 'Pn' | 'Wt' | 'Sr' | 'Cz' | 'Pt' | 'So' | 'Nd';
type MonthlyCellCode = '' | '6' | '14' | '22' | 'u';

interface ReceptionistProfile {
  id: string;
  name: string;
  shortName: string;
  phone: string;
}

interface TechnicianProfile {
  id: string;
  name: string;
  roleTitle: string;
  phone: string;
}

interface ResidentItem {
  id: string;
  room: string;
  wing: string;
  floor: number;
  type: string;
  name: string;
  ethnicity: string;
  card: string;
  gymCard: string;
  status: string;
  checkedOutAt?: number;
}

interface FaultComment {
  id: string;
  author: string;
  timestamp: string;
  text: string;
}

interface FaultItem {
  id: string;
  date: string;
  room: string;
  wing: string;
  desc: string;
  when: string;
  consent: string;
  staff: string;
  status: 'oczekuje' | 'wykonane';
  comments: FaultComment[];
}

interface GymSessionItem {
  id: string;
  personId: string;
  personName: string;
  roomOrRole: string;
  isExternal?: boolean;
  takenDate: string;
  takenTime: string;
  returnedDate?: string;
  returnedTime?: string;
  monthKey: string;
}

interface GymExternalGuest {
  id: string;
  name: string;
  note: string;
  grantedBy: string;
  grantedDate: string;
}

interface GuestNightStay {
  id: string;
  residentId: string;
  studentName: string;
  room: string;
  roomType: '1-os' | '2-os';
  date: string;
  monthKey: string;
  guestCount: number;
  nightNumberInMonth: number;
  pricePln: number;
  paid: boolean;
}

interface WaitingStudentItem {
  id: string;
  name: string;
  ethnicity: string;
  assignedRoom: string;
  arrivalNote: string;
}

interface PitchReservationItem {
  id: string;
  date: string; // YYYY-MM-DD
  timeSlot: string; // e.g. '18:00–19:30'
  student: string;
  room: string;
  equipment: string;
}

interface MonthlyRosterState {
  monthKey: string; // YYYY-MM
  etats: Record<string, number>;
  cells: Record<string, Record<number, MonthlyCellCode>>;
}

interface ShiftSwapRequest {
  id: string;
  requesterId: string;
  targetId: string;
  requesterDay: number;
  targetDay: number;
  monthKey: string;
  requesterShift: MonthlyCellCode;
  targetShift: MonthlyCellCode;
  reason: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

interface PhotoAssignmentDraft {
  id: string;
  room: string;
  roomType: '1-os' | '2-os';
  students: string[];
  nationality: string;
}

type WeeklyShiftSchedule = Record<DayKey, Record<ReceptionShiftId, string>>;

const DAY_COLUMNS: Array<{ key: DayKey; label: string; short: string }> = [
  { key: 'Pn', label: 'Poniedziałek', short: 'Pn' },
  { key: 'Wt', label: 'Wtorek', short: 'Wt' },
  { key: 'Sr', label: 'Środa', short: 'Śr' },
  { key: 'Cz', label: 'Czwartek', short: 'Cz' },
  { key: 'Pt', label: 'Piątek', short: 'Pt' },
  { key: 'So', label: 'Sobota', short: 'So' },
  { key: 'Nd', label: 'Niedziela', short: 'Nd' }
];

const RECEPTION_SHIFTS: Array<{ id: ReceptionShiftId; label: string; hours: string }> = [
  { id: '06-14', label: 'I zmiana (Poranna)', hours: '06:00–14:00' },
  { id: '14-22', label: 'II zmiana (Popołudniowa)', hours: '14:00–22:00' },
  { id: '22-06', label: 'III zmiana (Nocna)', hours: '22:00–06:00' }
];

const INITIAL_RECEPTIONISTS: ReceptionistProfile[] = [
  { id: 'rec1', name: 'Anna Kowalska', shortName: 'Anna K.', phone: '+48 601 214 101' },
  { id: 'rec2', name: 'Marta Nowak', shortName: 'Marta N.', phone: '+48 601 214 102' },
  { id: 'rec3', name: 'Zuzanna Grabowska', shortName: 'Zuzanna G.', phone: '+48 601 214 103' },
  { id: 'rec4', name: 'Kamil Zieliński', shortName: 'Kamil Z.', phone: '+48 601 214 104' },
  { id: 'rec5', name: 'Piotr Wiśniewski', shortName: 'Piotr W.', phone: '+48 601 214 105' },
  { id: 'rec6', name: 'Karolina Mazur', shortName: 'Karolina M.', phone: '+48 601 214 106' }
];

const TECHNICIAN_PROFILES: TechnicianProfile[] = [
  { id: 'tech1', name: 'Marek Kowalczyk', roleTitle: 'Konserwator · Hydraulika / Ogrzewanie', phone: '+48 605 330 201' },
  { id: 'tech2', name: 'Tomasz Zieliński', roleTitle: 'Technik · Elektryka / Zamki / AGD', phone: '+48 605 330 202' }
];

const ADM_CONTACT_NUMBERS = [
  { label: 'ADM Biuro 1 (Kierownik)', phone: '61 829 59 90' },
  { label: 'ADM Biuro 2 (Kwaterunek)', phone: '61 829 59 91' },
  { label: 'ADM Biuro 3 (Techniczny)', phone: '61 829 59 92' }
];

const RECEPTION_DESK_NUMBERS = [
  { label: 'Recepcja główna #1', phone: '61 829 59 99' },
  { label: 'Recepcja główna #2', phone: '61 829 59 98' }
];

const INITIAL_SHIFT_SCHEDULE: WeeklyShiftSchedule = {
  Pn: { '06-14': 'rec1', '14-22': 'rec2', '22-06': 'rec5' },
  Wt: { '06-14': 'rec3', '14-22': 'rec4', '22-06': 'rec6' },
  Sr: { '06-14': 'rec1', '14-22': 'rec3', '22-06': 'rec5' },
  Cz: { '06-14': 'rec2', '14-22': 'rec4', '22-06': 'rec6' },
  Pt: { '06-14': 'rec1', '14-22': 'rec6', '22-06': 'rec4' },
  So: { '06-14': 'rec2', '14-22': 'rec3', '22-06': 'rec5' },
  Nd: { '06-14': 'rec3', '14-22': 'rec6', '22-06': 'rec4' }
};

const RESIDENTIAL_WING_BOUNDS: Record<'N' | 'E' | 'S' | 'W', [number, number]> = {
  N: [3, 18],
  E: [4, 21],
  S: [3, 20],
  W: [3, 22]
};

const getCurrentMonthKey = (date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const getTodayIsoDate = (date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getDaysInMonth = (monthKey: string): number => {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return 31;
  return new Date(y, m, 0).getDate();
};

const formatMonthShortLabel = (monthKey: string): string => {
  const [y, m] = monthKey.split('-').map(Number);
  const names = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
  const mName = names[(m || 1) - 1] || 'gru';
  return `${mName}.${String(y || 2026).slice(-2)}`;
};

const isWeekendOrHolidayDay = (monthKey: string, day: number): boolean => {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, day);
  const dow = d.getDay();
  if (dow === 0 || dow === 6) return true;
  if (m === 12 && (day === 24 || day === 25 || day === 26)) return true;
  if (m === 1 && (day === 1 || day === 6)) return true;
  if (m === 5 && (day === 1 || day === 3)) return true;
  if (m === 8 && day === 15) return true;
  if (m === 11 && (day === 1 || day === 11)) return true;
  return false;
};

const buildDefaultMonthlyRoster = (monthKey: string): MonthlyRosterState => {
  const rowPatterns: Record<string, Record<number, MonthlyCellCode>> = {
    rec1: {
      1: '22', 2: '22', 3: '22', 6: '14', 7: '14', 8: '14', 10: '6', 11: '6', 12: '6', 13: '6',
      16: '22', 17: '22', 18: '22', 21: '6', 22: '6', 23: '6', 26: '14', 27: '14', 29: '14', 30: '14'
    },
    rec2: {
      1: '14', 3: '6', 4: '6', 5: '6', 6: '6', 8: '22', 9: '22', 10: '22', 13: '22', 14: '22', 15: '22',
      18: '14', 21: '14', 22: '14', 25: '6', 26: '6', 27: '6', 28: '6', 29: '6', 31: 'u'
    },
    rec3: {
      3: '14', 4: '14', 5: '14', 7: '6', 8: '6', 9: '6', 11: '14', 14: '14', 15: '14', 16: '14', 17: '14',
      19: '22', 20: '22', 23: '14', 24: '14', 25: '14', 28: '14', 29: '22', 30: '22', 31: '22'
    },
    rec4: {
      2: '6', 11: '22', 12: '22', 19: '6', 20: '6', 21: '6', 25: '6', 28: 'u', 29: 'u', 30: 'u', 31: 'u'
    },
    rec5: {
      4: '22', 5: '22', 6: '22', 12: '14', 13: '14', 19: '14', 20: '14', 21: '22', 26: '22', 27: '22', 28: '22', 31: '14'
    },
    rec6: {
      1: '6', 2: '14', 4: '22', 9: '14', 10: '14', 14: '6', 15: '6', 16: '6', 17: '6', 22: '22', 23: '22', 24: '22', 25: '22', 30: '6', 31: '6'
    }
  };
  return {
    monthKey,
    etats: { rec1: 1, rec2: 1, rec3: 0.75, rec4: 0.5, rec5: 0.5, rec6: 0.5 },
    cells: rowPatterns
  };
};

// Polish Labor Law (Kodeks Pracy) validator for shift schedules & swaps
const getShiftWindow = (code: MonthlyCellCode): [number, number] | null => {
  if (code === '6') return [6, 14];
  if (code === '14') return [14, 22];
  if (code === '22') return [22, 30]; // 22:00 to 06:00 next day
  return null;
};

const validateEmployeeMonthKodeksPracy = (
  dayMap: Record<number, MonthlyCellCode>,
  monthKey: string
): { valid: boolean; reason?: string } => {
  const daysCount = getDaysInMonth(monthKey);
  // 1. Art. 132 KP (min 11h daily uninterrupted rest) & Art. 128 § 3 KP (doba pracownicza)
  for (let d = 1; d < daysCount; d++) {
    const cur = getShiftWindow(dayMap[d] || '');
    const nxt = getShiftWindow(dayMap[d + 1] || '');
    if (cur && nxt) {
      const restHours = 24 + nxt[0] - cur[1];
      if (restHours < 11) {
        return {
          valid: false,
          reason: `Art. 132 KP: między dniem ${d} (${dayMap[d]}) a ${d + 1} (${dayMap[d + 1]}) tylko ${restHours}h odpoczynku (min. 11h).`
        };
      }
      if (nxt[0] < cur[0]) {
        return {
          valid: false,
          reason: `Art. 128 KP: naruszenie doby pracowniczej między dniem ${d} (${dayMap[d]}) a ${d + 1} (${dayMap[d + 1]}).`
        };
      }
    }
  }

  // 2. Art. 133 KP (min 35h continuous weekly rest in each 7-day week chunk)
  const [y, m] = monthKey.split('-').map(Number);
  let weekBlocks: Array<Array<{ day: number; code: MonthlyCellCode }>> = [[]];
  for (let d = 1; d <= daysCount; d++) {
    const dow = new Date(y, (m || 1) - 1, d).getDay(); // 0=Sun, 1=Mon
    if (dow === 1 && weekBlocks[weekBlocks.length - 1].length > 0) {
      weekBlocks.push([]);
    }
    weekBlocks[weekBlocks.length - 1].push({ day: d, code: dayMap[d] || '' });
  }

  for (const wk of weekBlocks) {
    if (wk.length < 4) continue; // partial edge week < 4 days
    const firstDay = wk[0].day;
    const lastDay = wk[wk.length - 1].day;
    const intervals: Array<[number, number]> = [];
    // Include adjacent day before week start if exists
    if (firstDay > 1) {
      const prevWin = getShiftWindow(dayMap[firstDay - 1] || '');
      if (prevWin) intervals.push([prevWin[0] - 24, prevWin[1] - 24]);
    }
    wk.forEach((item, idx) => {
      const win = getShiftWindow(item.code);
      if (win) intervals.push([idx * 24 + win[0], idx * 24 + win[1]]);
    });
    if (lastDay < daysCount) {
      const nextWin = getShiftWindow(dayMap[lastDay + 1] || '');
      if (nextWin) intervals.push([wk.length * 24 + nextWin[0], wk.length * 24 + nextWin[1]]);
    }

    if (intervals.length === 0) continue;
    intervals.sort((a, b) => a[0] - b[0]);
    let maxRest = Math.max(intervals[0][0] - 0, wk.length * 24 - intervals[intervals.length - 1][1]);
    for (let i = 0; i < intervals.length - 1; i++) {
      maxRest = Math.max(maxRest, intervals[i + 1][0] - intervals[i][1]);
    }
    if (maxRest < 35) {
      return {
        valid: false,
        reason: `Art. 133 KP: brak wymaganych 35h nieprzerwanego odpoczynku tygodniowego (dni ${firstDay}–${lastDay}, maks. przerwa ${maxRest}h).`
      };
    }
  }

  return { valid: true };
};

const evaluateSwapUnderPolishLaw = (
  roster: MonthlyRosterState,
  recAId: string,
  dayA: number,
  recBId: string,
  dayB: number
): { allowed: boolean; reason: string; shiftA: MonthlyCellCode; shiftB: MonthlyCellCode } => {
  const mapA = { ...(roster.cells[recAId] || {}) };
  const mapB = { ...(roster.cells[recBId] || {}) };
  const shiftA = mapA[dayA] || '';
  const shiftB = mapB[dayB] || '';

  if (shiftA === 'u' || shiftB === 'u') {
    return { allowed: false, reason: 'Urlop (u) nie podlega zamianie.', shiftA, shiftB };
  }
  if (!shiftA && !shiftB) {
    return { allowed: false, reason: 'Brak zmiany po obu stronach.', shiftA, shiftB };
  }
  if (dayA === dayB && shiftA === shiftB) {
    return { allowed: false, reason: 'Identyczna zmiana w tym samym dniu.', shiftA, shiftB };
  }
  if (dayA !== dayB && (!shiftA || !shiftB)) {
    return { allowed: false, reason: 'Wybierz dzień, w którym druga osoba ma zmianę (lub zamianę tego samego dnia).', shiftA, shiftB };
  }
  // If cross-day swap, verify neither already has a conflicting shift on the swapped day
  if (dayA !== dayB && (mapA[dayB] || mapB[dayA])) {
    return {
      allowed: false,
      reason: `Kolizja: jedna z osób ma już wpisaną zmianę (${mapA[dayB] || mapB[dayA]}) w tym dniu.`,
      shiftA,
      shiftB
    };
  }

  // Apply swap simulation
  if (dayA === dayB) {
    mapA[dayA] = shiftB;
    mapB[dayB] = shiftA;
  } else {
    mapA[dayA] = '';
    mapA[dayB] = shiftB;
    mapB[dayB] = '';
    mapB[dayA] = shiftA;
  }

  const checkA = validateEmployeeMonthKodeksPracy(mapA, roster.monthKey);
  if (!checkA.valid) {
    return { allowed: false, reason: `Dla Ciebie — ${checkA.reason}`, shiftA, shiftB };
  }
  const checkB = validateEmployeeMonthKodeksPracy(mapB, roster.monthKey);
  if (!checkB.valid) {
    return { allowed: false, reason: `Dla zmiennika — ${checkB.reason}`, shiftA, shiftB };
  }

  return {
    allowed: true,
    reason: 'Zgodne z Kodeksem Pracy (min. 11h odpoczynku dobowego i 35h tygodniowego).',
    shiftA,
    shiftB
  };
};

const MAX_GYM_CARDS = 20;
const GUEST_NIGHT_FIRST_7_PRICE = 40;
const GUEST_NIGHT_DOUBLE_AFTER_7_PRICE = 70;
const GUEST_NIGHT_SINGLE_AFTER_7_PRICE = 100;

const PITCH_HOUR_VALUES = Array.from({ length: 33 }, (_, i) => {
  const totalMins = 6 * 60 + i * 30;
  const h = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const m = String(totalMins % 60).padStart(2, '0');
  return `${h}:${m}`;
}); // 06:00 .. 22:00

const parsePolishDateSortKey = (dateStr: string): number => {
  if (!dateStr) return 0;
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateStr)) {
    const [d, m, y] = dateStr.split('.').map(Number);
    return new Date(y, m - 1, d).getTime();
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
  }
  return 0;
};

type BlueprintWeekPattern = Record<DayKey, { '6': string; '14': string; '22': string }>;

const DEFAULT_ADM_BLUEPRINT: BlueprintWeekPattern = {
  Pn: { '6': 'rec1', '14': 'rec2', '22': 'rec5' },
  Wt: { '6': 'rec3', '14': 'rec4', '22': 'rec6' },
  Sr: { '6': 'rec1', '14': 'rec3', '22': 'rec5' },
  Cz: { '6': 'rec2', '14': 'rec4', '22': 'rec6' },
  Pt: { '6': 'rec1', '14': 'rec6', '22': 'rec4' },
  So: { '6': 'rec2', '14': 'rec3', '22': 'rec5' },
  Nd: { '6': 'rec3', '14': 'rec6', '22': 'rec4' }
};

// Generate a full month roster from ADM's weekly blueprint while strictly preventing 22->6 & <11h rest violations
const generateMonthlyRosterFromBlueprint = (
  monthKey: string,
  etats: Record<string, number>,
  blueprint: BlueprintWeekPattern,
  recIds: string[]
): { roster: MonthlyRosterState; adjustedCount: number } => {
  const daysCount = getDaysInMonth(monthKey);
  const [yr, mo] = monthKey.split('-').map(Number);
  const dayKeyByDow: DayKey[] = ['Nd', 'Pn', 'Wt', 'Sr', 'Cz', 'Pt', 'So'];
  const cells: Record<string, Record<number, MonthlyCellCode>> = {};
  for (const id of recIds) {
    cells[id] = {};
  }

  let adjustedCount = 0;
  const shiftHoursCount: Record<string, number> = {};
  for (const id of recIds) shiftHoursCount[id] = 0;

  const canWorkCodeOnDay = (recId: string, d: number, code: '6' | '14' | '22'): boolean => {
    const map = cells[recId] || {};
    if (map[d]) return false;
    const prevCode = d > 1 ? map[d - 1] || '' : '';
    const prevWin = getShiftWindow(prevCode);
    const curWin = getShiftWindow(code);
    if (prevWin && curWin) {
      const rest = 24 + curWin[0] - prevWin[1];
      if (rest < 11 || curWin[0] < prevWin[0]) return false;
    }
    // Check max 5 consecutive working days to protect 35h weekly rest (Art. 133 KP)
    let streak = 0;
    for (let k = d - 1; k >= Math.max(1, d - 5); k--) {
      if (map[k] && map[k] !== 'u') streak++;
      else break;
    }
    if (streak >= 5) return false;
    return true;
  };

  for (let d = 1; d <= daysCount; d++) {
    const dow = new Date(yr, (mo || 1) - 1, d).getDay();
    const dayKey = dayKeyByDow[dow] || 'Pn';
    const dayBlueprint = blueprint[dayKey];

    for (const shiftCode of ['6', '14', '22'] as const) {
      const preferredId = dayBlueprint?.[shiftCode] || '';
      if (preferredId && cells[preferredId] && canWorkCodeOnDay(preferredId, d, shiftCode)) {
        cells[preferredId][d] = shiftCode;
        shiftHoursCount[preferredId] = (shiftHoursCount[preferredId] || 0) + 8;
      } else {
        // Pick most eligible receptionist respecting Polish Law & lowest hours relative to etat
        const candidates = recIds
          .filter(id => canWorkCodeOnDay(id, d, shiftCode))
          .sort((a, b) => {
            const ratioA = (shiftHoursCount[a] || 0) / Math.max(0.25, etats[a] ?? 1);
            const ratioB = (shiftHoursCount[b] || 0) / Math.max(0.25, etats[b] ?? 1);
            return ratioA - ratioB;
          });
        if (candidates.length > 0) {
          const chosen = candidates[0];
          cells[chosen][d] = shiftCode;
          shiftHoursCount[chosen] = (shiftHoursCount[chosen] || 0) + 8;
          if (preferredId) adjustedCount++;
        }
      }
    }
  }

  return {
    roster: { monthKey, etats: { ...etats }, cells },
    adjustedCount
  };
};

const PITCH_EQUIPMENT_OPTIONS = [
  'Piłka do koszykówki',
  'Piłka nożna',
  'Piłka do siatkówki',
  'Zestaw do badmintona / tenisa',
  'Brak wypożyczonego sprzętu'
];

const FAULT_ISSUE_OPTIONS = [
  'Wyciek wody / problem z hydrauliką (kran, spłuczka, zlew)',
  'Awaria grzejnika / brak ogrzewania',
  'Brak prądu / gniazdko / migająca lampa',
  'Zamek / klamka / drzwi wejściowe lub łazienkowe',
  'Uszkodzone okno / roleta / klamka okienna',
  'Awaria AGD (lodówka, zamrażalnik, płyta grzewcza)',
  'Brak internetu / uszkodzone gniazdo Ethernet',
  'Uszkodzenie mebli (łóżko, krzesło, biurko, szafa)',
  'Inna usterka (opis dodatkowy)'
];

const getCurrentDayKey = (date = new Date()): DayKey => {
  const map: DayKey[] = ['Nd', 'Pn', 'Wt', 'Sr', 'Cz', 'Pt', 'So'];
  return map[date.getDay()] || 'Pn';
};

const getInitialReceptionShift = (date = new Date()): ReceptionShiftId => {
  const h = date.getHours();
  if (h >= 6 && h < 14) return '06-14';
  if (h >= 14 && h < 22) return '14-22';
  return '22-06';
};

// --- Initial Seed Data (clean random fictional names; single rooms omit _1 suffix) ---
const INITIAL_RESIDENTS: ResidentItem[] = [
  { id: 'r1', room: 'N.2.06', wing: 'N', floor: 2, type: 'Pokój 2-osobowy', name: 'Jakub Kwiatkowski', ethnicity: 'Polska', card: 'N.2.06_1', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r2', room: 'N.2.06', wing: 'N', floor: 2, type: 'Pokój 2-osobowy', name: 'Filip Krawczyk', ethnicity: 'Polska', card: 'N.2.06_2', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r3', room: 'N.2.07', wing: 'N', floor: 2, type: 'Pokój 1-osobowy', name: 'Alicja Majewska', ethnicity: 'Polska', card: 'N.2.07', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r4', room: 'N.2.09', wing: 'N', floor: 2, type: 'Pokój 2-osobowy', name: 'Jan Ostrowski', ethnicity: 'Polska', card: 'N.2.09_1', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r5', room: 'E.2.07', wing: 'E', floor: 2, type: 'Pokój 1-os. dostosowany', name: 'Taras Kovalenko', ethnicity: 'Ukraina', card: 'E.2.07', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r6', room: 'E.2.08', wing: 'E', floor: 2, type: 'Pokój 1-osobowy', name: 'Carmen Navarro', ethnicity: 'Hiszpania', card: 'E.2.08', gymCard: 'W pudełku', status: 'Nowe zameldowanie' },
  { id: 'r7', room: 'E.2.12', wing: 'E', floor: 2, type: 'Pokój 1-osobowy', name: 'Nina Jabłońska', ethnicity: 'Polska', card: 'E.2.12', gymCard: 'Wydana karta siłowni', status: 'Zameldowany' },
  { id: 'r8', room: 'W.2.11', wing: 'W', floor: 2, type: 'Pokój 2-osobowy', name: 'Diego Morales', ethnicity: 'Hiszpania', card: 'W.2.11_1', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r9', room: 'W.2.12', wing: 'W', floor: 2, type: 'Pokój 1-osobowy', name: 'Hanna Rutkowska', ethnicity: 'Polska', card: 'W.2.12', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r10', room: 'S.2.14', wing: 'S', floor: 2, type: 'Pokój 1-osobowy', name: 'Artem Baranau', ethnicity: 'Białoruś', card: 'S.2.14', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r11', room: 'S.2.17', wing: 'S', floor: 2, type: 'Pokój 1-osobowy', name: 'Defne Kaya', ethnicity: 'Turcja', card: 'S.2.17', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r12', room: 'E.3.10', wing: 'E', floor: 3, type: 'Pokój 2-osobowy', name: 'Borys Malinowski', ethnicity: 'Polska', card: 'E.3.10_1', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r13', room: 'N.3.03', wing: 'N', floor: 3, type: 'Pokój 1-osobowy', name: 'Murad Aliyev', ethnicity: 'Azerbejdżan', card: 'N.3.03', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r14', room: 'S.3.03', wing: 'S', floor: 3, type: 'Pokój 1-osobowy', name: 'Bartosz Dudek', ethnicity: 'Polska', card: 'S.3.03', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r15', room: 'W.3.03', wing: 'W', floor: 3, type: 'Pokój 1-osobowy', name: 'Olena Bondar', ethnicity: 'Ukraina', card: 'W.3.03', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r16', room: 'N.3.04', wing: 'N', floor: 3, type: 'Pokój 1-osobowy', name: 'Klara Borkowska', ethnicity: 'Polska', card: 'N.3.04', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r17', room: 'S.3.04', wing: 'S', floor: 3, type: 'Pokój 1-osobowy', name: 'Patryk Sikora', ethnicity: 'Polska', card: 'S.3.04', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r18', room: 'W.3.04', wing: 'W', floor: 3, type: 'Pokój 1-osobowy', name: 'Sofiia Tkachenko', ethnicity: 'Ukraina', card: 'W.3.04', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r19', room: 'S.3.05', wing: 'S', floor: 3, type: 'Pokój 2-osobowy', name: 'Oskar Sawicki', ethnicity: 'Polska', card: 'S.3.05_1', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r20', room: 'S.3.05', wing: 'S', floor: 3, type: 'Pokój 2-osobowy', name: 'Igor Adamczyk', ethnicity: 'Polska', card: 'S.3.05_2', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r21', room: 'E.3.06', wing: 'E', floor: 3, type: 'Pokój 1-osobowy', name: 'Alina Novikava', ethnicity: 'Białoruś', card: 'E.3.06', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r22', room: 'S.3.06', wing: 'S', floor: 3, type: 'Pokój 2-osobowy', name: 'Dawid Król', ethnicity: 'Polska', card: 'S.3.06_1', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r23', room: 'S.3.06', wing: 'S', floor: 3, type: 'Pokój 2-osobowy', name: 'Maciej Wieczorek', ethnicity: 'Polska', card: 'S.3.06_2', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r24', room: 'S.3.07', wing: 'S', floor: 3, type: 'Pokój 2-osobowy', name: 'Tariq Rahman', ethnicity: 'Bangladesz', card: 'S.3.07_1', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r25', room: 'S.3.07', wing: 'S', floor: 3, type: 'Pokój 2-osobowy', name: 'Nadia Karim', ethnicity: 'Bangladesz', card: 'S.3.07_2', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r26', room: 'N.3.08', wing: 'N', floor: 3, type: 'Pokój 1-osobowy', name: 'Martyna Walczak', ethnicity: 'Polska', card: 'N.3.08', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r27', room: 'S.3.08', wing: 'S', floor: 3, type: 'Pokój 1-osobowy', name: 'Dawit Bekele', ethnicity: 'Etiopia', card: 'S.3.08', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r28', room: 'E.3.09', wing: 'E', floor: 3, type: 'Pokój 1-osobowy', name: 'Ksenia Zhuk', ethnicity: 'Białoruś', card: 'E.3.09', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r29', room: 'S.3.09', wing: 'S', floor: 3, type: 'Pokój 1-osobowy', name: 'Łukasz Górski', ethnicity: 'Polska', card: 'S.3.09', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r30', room: 'W.3.11', wing: 'W', floor: 3, type: 'Pokój 2-osobowy', name: 'Wiktoria Stępień', ethnicity: 'Polska', card: 'W.3.11_1', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r31', room: 'S.3.13', wing: 'S', floor: 3, type: 'Pokój 1-osobowy', name: 'Youssef Benali', ethnicity: 'Maroko', card: 'S.3.13', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r32', room: 'W.3.13', wing: 'W', floor: 3, type: 'Pokój 1-osobowy', name: 'Tiago Ferreira', ethnicity: 'Portugalia', card: 'W.3.13', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r33', room: 'E.3.15', wing: 'E', floor: 3, type: 'Pokój 2-osobowy', name: 'Ilya Savitski', ethnicity: 'Białoruś', card: 'E.3.15_1', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r34', room: 'S.3.16', wing: 'S', floor: 3, type: 'Pokój 1-osobowy', name: 'Lin Wei', ethnicity: 'Chiny', card: 'S.3.16', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r35', room: 'W.3.17', wing: 'W', floor: 3, type: 'Pokój 2-osobowy', name: 'Emilia Lis', ethnicity: 'Polska', card: 'W.3.17_1', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r36', room: 'W.3.17', wing: 'W', floor: 3, type: 'Pokój 2-osobowy', name: 'Hubert Kubiak', ethnicity: 'Polska', card: 'W.3.17_2', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r37', room: 'E.3.18', wing: 'E', floor: 3, type: 'Pokój 1-osobowy', name: 'Rami Haddad', ethnicity: 'Irak', card: 'E.3.18', gymCard: 'W pudełku', status: 'Zameldowany' },
  { id: 'r38', room: 'W.3.21', wing: 'W', floor: 3, type: 'Pokój 1-osobowy', name: 'Krzysztof Pawlak', ethnicity: 'Polska', card: 'W.3.21', gymCard: 'W pudełku', status: 'Zameldowany' }
];

const INITIAL_FAULTS: FaultItem[] = [
  { id: 'f1', date: '05.10.2026', room: 'E.2.10', wing: 'E', desc: 'Nie da się otworzyć drzwiczek od zamrażalnika', when: 'piątek od 12:45', consent: 'nie', staff: 'Zuzanna G.', status: 'wykonane', comments: [{ id: 'fc1', author: 'Tomasz Zieliński (Technik)', timestamp: '06.10.2026 10:15', text: 'Wymieniono zawias drzwiczek zamrażalnika.' }] },
  { id: 'f2', date: '15.12.2026', room: 'W.2.11', wing: 'W', desc: 'Cieknący zawór grzejnika przy oknie', when: 'codziennie 09:00–14:00', consent: 'tak', staff: 'Marta N.', status: 'oczekuje', comments: [] },
  { id: 'f3', date: '14.12.2026', room: 'E.2.12', wing: 'E', desc: 'Migająca lampa sufitowa w łazience', when: 'poniedziałek–środa po 15:00', consent: 'nie', staff: 'Anna K.', status: 'oczekuje', comments: [{ id: 'fc2', author: 'Tomasz Zieliński (Technik)', timestamp: '14.12.2026 16:20', text: 'Zamówiono nowy statecznik LED, montaż jutro po 15:00.' }] },
  { id: 'f4', date: '13.12.2026', room: 'N.2.09', wing: 'N', desc: 'Uszkodzone kółko w krześle biurowym', when: 'dowolna godzina', consent: 'tak', staff: 'Piotr W.', status: 'oczekuje', comments: [] },
  { id: 'f5', date: '12.12.2026', room: 'S.2.17', wing: 'S', desc: 'Brak sygnału w gniazdku Ethernet', when: 'czwartek 10:00–13:00', consent: 'tak', staff: 'Anna K.', status: 'wykonane', comments: [{ id: 'fc3', author: 'Tomasz Zieliński (Technik)', timestamp: '12.12.2026 11:40', text: 'Zaciśnięto ponownie wtyk RJ45 w puszce.' }] }
];

// Anonymous guest counts per assigned resident (max 2 guests per assigned person)
const INITIAL_RESIDENT_GUESTS: Record<string, number> = {
  r1: 1,
  r6: 1,
  r7: 2,
  r9: 1,
  r10: 2
};

const SEED_MONTH = getCurrentMonthKey();

const INITIAL_GUEST_NIGHTS: GuestNightStay[] = [
  // r7 (E.2.12 - Pokój 1-os): 7 first nights (40 zł) + 8th night at single-room higher rate (100 zł)
  ...[1, 2, 3, 4, 5, 6].map(day => ({
    id: `gn_r7_${day}`,
    residentId: 'r7',
    studentName: 'Nina Jabłońska',
    room: 'E.2.12',
    roomType: '1-os' as const,
    date: `${SEED_MONTH}-${String(day).padStart(2, '0')}`,
    monthKey: SEED_MONTH,
    guestCount: 1,
    nightNumberInMonth: day,
    pricePln: 40,
    paid: true
  })),
  {
    id: 'gn_r7_7',
    residentId: 'r7',
    studentName: 'Nina Jabłońska',
    room: 'E.2.12',
    roomType: '1-os',
    date: `${SEED_MONTH}-12`,
    monthKey: SEED_MONTH,
    guestCount: 1,
    nightNumberInMonth: 7,
    pricePln: 40,
    paid: false
  },
  {
    id: 'gn_r7_8',
    residentId: 'r7',
    studentName: 'Nina Jabłońska',
    room: 'E.2.12',
    roomType: '1-os',
    date: `${SEED_MONTH}-14`,
    monthKey: SEED_MONTH,
    guestCount: 1,
    nightNumberInMonth: 8,
    pricePln: 100,
    paid: false
  },
  // r1 (N.2.06 - Pokój 2-os): 2 nights in current month (40 zł each, 1 paid green, 1 unpaid red)
  {
    id: 'gn_r1_1',
    residentId: 'r1',
    studentName: 'Jakub Kwiatkowski',
    room: 'N.2.06',
    roomType: '2-os',
    date: `${SEED_MONTH}-10`,
    monthKey: SEED_MONTH,
    guestCount: 1,
    nightNumberInMonth: 1,
    pricePln: 40,
    paid: true
  },
  {
    id: 'gn_r1_2',
    residentId: 'r1',
    studentName: 'Jakub Kwiatkowski',
    room: 'N.2.06',
    roomType: '2-os',
    date: `${SEED_MONTH}-14`,
    monthKey: SEED_MONTH,
    guestCount: 1,
    nightNumberInMonth: 2,
    pricePln: 40,
    paid: false
  },
  // r10 (S.2.14 - Pokój 1-os): 2 guest slots consumed on one night (2 guests = 2 days from pool)
  {
    id: 'gn_r10_1',
    residentId: 'r10',
    studentName: 'Artem Baranau',
    room: 'S.2.14',
    roomType: '1-os',
    date: `${SEED_MONTH}-14`,
    monthKey: SEED_MONTH,
    guestCount: 1,
    nightNumberInMonth: 1,
    pricePln: 40,
    paid: false
  },
  {
    id: 'gn_r10_2',
    residentId: 'r10',
    studentName: 'Artem Baranau',
    room: 'S.2.14',
    roomType: '1-os',
    date: `${SEED_MONTH}-14`,
    monthKey: SEED_MONTH,
    guestCount: 1,
    nightNumberInMonth: 2,
    pricePln: 40,
    paid: false
  }
];

const SEED_TODAY = formatPolishDate();

const INITIAL_GYM_SESSIONS: GymSessionItem[] = [
  {
    id: 'gs_1',
    personId: 'r7',
    personName: 'Nina Jabłońska',
    roomOrRole: 'E.2.12',
    isExternal: false,
    takenDate: SEED_TODAY,
    takenTime: '10:12:04',
    monthKey: SEED_MONTH
  },
  {
    id: 'gs_2',
    personId: 'r1',
    personName: 'Jakub Kwiatkowski',
    roomOrRole: 'N.2.06',
    isExternal: false,
    takenDate: SEED_TODAY,
    takenTime: '08:15:20',
    returnedDate: SEED_TODAY,
    returnedTime: '09:42:11',
    monthKey: SEED_MONTH
  },
  {
    id: 'gs_3',
    personId: 'gext_1',
    personName: 'Tomasz Kaczmarek',
    roomOrRole: 'Gość z UAM / zewn.',
    isExternal: true,
    takenDate: SEED_TODAY,
    takenTime: '17:05:33',
    monthKey: SEED_MONTH
  }
];

const INITIAL_GYM_EXTERNAL_GUESTS: GymExternalGuest[] = [
  {
    id: 'gext_1',
    name: 'Tomasz Kaczmarek',
    note: 'Absolwent UAM · zgoda roczna ADM',
    grantedBy: 'ADM',
    grantedDate: '01.12.2026'
  },
  {
    id: 'gext_2',
    name: 'Karol Piotrowski',
    note: 'Trener sekcji AZS UAM · wejście po 17:00',
    grantedBy: 'ADM',
    grantedDate: '04.12.2026'
  }
];

const INITIAL_WAITING_QUEUE: WaitingStudentItem[] = [
  { id: 'wq1', name: 'Mikołaj Czerwiński', ethnicity: 'Polska', assignedRoom: 'N.2.09', arrivalNote: 'Przyjazd dziś · 14:30' },
  { id: 'wq2', name: 'Laura Becker', ethnicity: 'Niemcy', assignedRoom: 'E.2.10', arrivalNote: 'Erasmus · Następna w kolejce' },
  { id: 'wq3', name: 'Szymon Brzeziński', ethnicity: 'Polska', assignedRoom: 'W.3.11', arrivalNote: 'Przydział automatyczny' }
];

const INITIAL_PITCH: PitchReservationItem[] = [
  { id: 'p1', date: `${SEED_MONTH}-15`, timeSlot: '18:00–19:30', student: 'Jakub Kwiatkowski', room: 'N.2.06', equipment: 'Piłka nożna' },
  { id: 'p2', date: `${SEED_MONTH}-15`, timeSlot: '19:30–21:00', student: 'Diego Morales', room: 'W.2.11', equipment: 'Piłka do koszykówki' },
  { id: 'p3', date: `${SEED_MONTH}-17`, timeSlot: '16:30–18:00', student: 'Artem Baranau', room: 'S.2.14', equipment: 'Piłka do siatkówki' },
  { id: 'p4', date: `${SEED_MONTH}-19`, timeSlot: '15:00–16:30', student: 'Jan Ostrowski', room: 'N.2.09', equipment: 'Piłka do koszykówki' }
];

interface LostCardItem {
  id: string;
  date: string;
  student: string;
  room: string;
  cardLabel: string;
  staff: string;
  status: LostCardStatus;
}

const INITIAL_LOST_CARDS: LostCardItem[] = [
  { id: 'lc1', date: `${SEED_MONTH}-15 11:25`, student: 'Jan Ostrowski', room: 'N.2.09', cardLabel: 'N.2.09_1', staff: 'Anna K.', status: 'Klucz wydany' },
  { id: 'lc2', date: `${SEED_MONTH}-15 09:10`, student: 'Alicja Majewska', room: 'N.2.07', cardLabel: 'N.2.07', staff: 'Anna K.', status: 'Brak karty — do opłaty (100 zł)' },
  { id: 'lc3', date: `${SEED_MONTH}-13 22:40`, student: 'Filip Krawczyk', room: 'N.2.06', cardLabel: 'N.2.06_2', staff: 'Piotr W.', status: 'Nowa karta wydana (100 zł opłacono)' },
  { id: 'lc4', date: `${SEED_MONTH}-11 14:05`, student: 'Defne Kaya', room: 'S.2.17', cardLabel: 'S.2.17', staff: 'Marta N.', status: 'Znaleziona i zwrócona' }
];

const INITIAL_RADIO_KEYS = [
  { id: 'rk1', person: 'Borys Malinowski' },
  { id: 'rk2', person: 'Wiktoria Stępień' },
  { id: 'rk3', person: 'Jakub Kwiatkowski' }
];

const INITIAL_ASSEMBLY_KEYS = [
  { id: 'ak1', person: 'Borys Malinowski' },
  { id: 'ak2', person: 'Artem Baranau' },
  { id: 'ak3', person: 'Filip Krawczyk' }
];

const DEFAULT_DORM_NAME = 'DS Horyzont';
const DEFAULT_DORM_ADDRESS = 'ul. Akademicka 14';

const INITIAL_PASSWORDS = [
  { id: 'pw1', sys: 'Salto Key Programmer', user: 'recepcja_horyzont', pass: 'Horyzont#2026!', note: 'Ikona na pulpicie PC #1 w recepcji' },
  { id: 'pw2', sys: 'CCTV Cameras (NVR)', user: 'admin_view', pass: 'Horyzont_Cam994', note: 'Monitor 2 (Wszystkie wejścia i dziedziniec)' },
  { id: 'pw3', sys: 'Staff Wi-Fi', user: 'Horyzont_Staff', pass: 'Akademicka*14', note: 'Wyłącznie recepcja i administracja' },
  { id: 'pw4', sys: 'Main Gate & Bike Room', user: 'Override PIN', pass: '*4820#', note: 'Klawiatura od ul. Akademickiej' }
];

interface HandoverItem {
  id: string;
  date: string;
  time: string;
  desc: string;
  author: string;
  remarks: string;
  role?: string;
  auto?: boolean;
  comments?: Array<{ author: string; time?: string; text: string }>;
}

const INITIAL_HANDOVER: HandoverItem[] = [
  { id: 'h1', date: '15.12.2026', time: '11:45', desc: '[AUTO] Zmiana pokoju: Jakub Kwiatkowski przeniesiony z N.2.08 do N.2.06', author: 'System (Auto)', remarks: 'Auto: Zmiana pokoju', role: 'auto', auto: true },
  { id: 'h2', date: '15.12.2026', time: '10:30', desc: 'Przypomnienie: jutro 09:00–12:00 przegląd hydrantów na piętrze +2', author: 'ADM (Kierownik)', remarks: 'Ważne · ADM', role: 'adm' },
  { id: 'h3', date: '15.12.2026', time: '10:12', desc: 'Automatyczna wiadomość (15.12.2026 10:12:04): Student Nina Jabłońska (E.2.12) pobrał kartę na siłownię.', author: 'System (Auto)', remarks: 'Auto: Siłownia', role: 'auto', auto: true },
  { id: 'h4', date: '15.12.2026', time: '08:40', desc: 'E.2.08 zameldowana (Carmen Navarro), wydano kartę E.2.08', author: 'Anna K.', remarks: 'Erasmus', role: 'reception' },
  { id: 'h5', date: '15.12.2026', time: '06:50', desc: 'W.2.12 zgłoszono gościa (1/2) dla pokoju 1-os.', author: 'Marta N.', remarks: 'Gość', role: 'reception' },
  { id: 'h6', date: '14.12.2026', time: '23:15', desc: 'W.2.11 zgłoszony wyciek z grzejnika, wpisano do usterek', author: 'Piotr W.', remarks: 'Pilne', role: 'reception', comments: [{ author: 'Anna K.', time: '07:15', text: 'Przekazano do konserwatora, zawór zakręcony.' }] },
  { id: 'h7', date: '14.12.2026', time: '21:30', desc: 'Paczka kurierska (DPD) dla N.3.12 — odebrana i wpisana w rejestr', author: 'Piotr W.', remarks: 'Do odbioru w portierni', role: 'reception' },
  { id: 'h8', date: '14.12.2026', time: '19:05', desc: 'Przekazanie zmiany: wszystkie klucze zapasowe w szafce, kasa 240 zł', author: 'Anna K.', remarks: 'Stan kasy zgodny', role: 'reception' }
];

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export default function App() {
  const [activeTab, setActiveTab] = useState<'map' | 'residents' | 'guests' | 'gym' | 'faults' | 'pitch' | 'lost-cards' | 'special-keys' | 'passwords' | 'handover' | 'shifts' | 'dev-studio'>('map');
  
  // States
  const [residents, setResidents] = useState<ResidentItem[]>(INITIAL_RESIDENTS);
  const [faults, setFaults] = useState<FaultItem[]>(INITIAL_FAULTS);
  const [residentGuests, setResidentGuests] = useState<Record<string, number>>(INITIAL_RESIDENT_GUESTS);
  const [guestNights, setGuestNights] = useState<GuestNightStay[]>(INITIAL_GUEST_NIGHTS);
  const [gymSessions, setGymSessions] = useState<GymSessionItem[]>(() => {
    const todayPolish = formatPolishDate();
    try {
      const savedRaw = window.localStorage.getItem('dorm_gym_sessions_v1');
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (Array.isArray(parsed)) {
          return clearPreviousDayGymSessions(parsed as GymSessionItem[], todayPolish);
        }
      }
    } catch {
      // ignore storage errors
    }
    return clearPreviousDayGymSessions(INITIAL_GYM_SESSIONS, todayPolish);
  });
  const [gymExternalGuests, setGymExternalGuests] = useState<GymExternalGuest[]>(INITIAL_GYM_EXTERNAL_GUESTS);
  const [waitingQueue, setWaitingQueue] = useState<WaitingStudentItem[]>(INITIAL_WAITING_QUEUE);
  const [disabledRooms, setDisabledRooms] = useState<Record<string, boolean>>({});
  const [pitch, setPitch] = useState<PitchReservationItem[]>(INITIAL_PITCH);
  const [lostCards, setLostCards] = useState<LostCardItem[]>(() => {
    const currentMonth = getCurrentMonthKey();
    try {
      const savedRaw = window.localStorage.getItem('dorm_lost_cards_v1');
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (Array.isArray(parsed)) {
          const normalized = (parsed as LostCardItem[]).map(item => ({
            ...item,
            status: normalizeLostCardStatus(item.status)
          }));
          return rolloverLostCardsForNewMonth(normalized, currentMonth);
        }
      }
    } catch {
      // ignore storage errors
    }
    return rolloverLostCardsForNewMonth(INITIAL_LOST_CARDS, currentMonth);
  });
  const [radioKeys, setRadioKeys] = useState(INITIAL_RADIO_KEYS);
  const [assemblyKeys, setAssemblyKeys] = useState(INITIAL_ASSEMBLY_KEYS);
  const [passwords, setPasswords] = useState(INITIAL_PASSWORDS);
  const [handover, setHandover] = useState<HandoverItem[]>(INITIAL_HANDOVER);

  // Configurable Student House Identity, Buttons & Theme Colors (managed in Developer Studio & synced with server)
  const [appConfig, setAppConfig] = useState<AppCustomizationConfig>(() => {
    try {
      const savedRaw = window.localStorage.getItem('dorm_app_config_v1');
      if (savedRaw) {
        return sanitizeAppConfig(JSON.parse(savedRaw));
      }
      const legacyName = window.localStorage.getItem('dorm_house_name_v1');
      const legacyAddr = window.localStorage.getItem('dorm_house_address_v1');
      if (legacyName || legacyAddr) {
        return sanitizeAppConfig({
          ...DEFAULT_APP_CONFIG,
          dormName: legacyName || DEFAULT_DORM_NAME,
          dormAddress: legacyAddr || DEFAULT_DORM_ADDRESS
        });
      }
    } catch {
      // ignore storage errors
    }
    return sanitizeAppConfig(DEFAULT_APP_CONFIG);
  });

  const dormName = appConfig.dormName;
  const dormAddress = appConfig.dormAddress;
  const setDormName = (nextName: string) => setAppConfig(prev => ({ ...prev, dormName: nextName }));
  const setDormAddress = (nextAddress: string) => setAppConfig(prev => ({ ...prev, dormAddress: nextAddress }));

  useEffect(() => {
    const cleanName = appConfig.dormName.trim() || DEFAULT_DORM_NAME;
    const cleanAddr = appConfig.dormAddress.trim() || DEFAULT_DORM_ADDRESS;
    try {
      window.localStorage.setItem('dorm_app_config_v1', JSON.stringify(appConfig));
    } catch {
      // ignore storage errors
    }
    document.title = `Panel Recepcji ${cleanName} — ${cleanAddr}`;

    // Apply validated #RRGGBB theme colors to CSS custom properties safely
    const rootEl = document.documentElement;
    const c = appConfig.colors;
    const varMap: Array<[string, string]> = [
      ['--dev-bg-base', c.bgBase],
      ['--dev-bg-main', c.bgMain],
      ['--dev-bg-panel', c.bgPanel],
      ['--dev-border', c.border],
      ['--dev-accent', c.accent],
      ['--dev-accent-text', c.accentText],
      ['--dev-active-nav', c.activeNav],
      ['--dev-text-primary', c.textPrimary],
      ['--dev-text-muted', c.textMuted],
      ['--dev-vacant-bg', c.vacantBg],
      ['--dev-danger-bg', c.dangerBg]
    ];
    for (const [cssVar, hex] of varMap) {
      if (isValidHexColor(hex)) {
        rootEl.style.setProperty(cssVar, hex);
      }
    }
    if (isCustomThemeActive(c)) {
      rootEl.setAttribute('data-custom-theme', 'true');
    } else {
      rootEl.removeAttribute('data-custom-theme');
    }
  }, [appConfig]);

  const effectiveDormName = appConfig.dormName.trim() || DEFAULT_DORM_NAME;
  const effectiveDormAddress = appConfig.dormAddress.trim() || DEFAULT_DORM_ADDRESS;
  const effectiveHeaderSubtitle = appConfig.headerSubtitle.trim() || DEFAULT_APP_CONFIG.headerSubtitle;
  const dormBadge = effectiveDormName.toUpperCase();
  const dormStreetOnly = effectiveDormAddress.replace(/\s+\d+[a-zA-Z0-9/-]*$/, '').trim() || effectiveDormAddress;
  const dormShortTitle = effectiveDormName.replace(/^DS\s+/i, '').trim();
  const dormRadioName = appConfig.radioNameOverride.trim() || (dormShortTitle ? `Radio ${dormShortTitle}` : 'Radio Studenckie');
  const btnLabels = appConfig.buttons;

  // Map States (selectedRoom = null hides the popup modal until a room is clicked)
  const [activeFloor, setActiveFloor] = useState<number>(2);
  const [mapViewMode, setMapViewMode] = useState<'matrix' | 'plan'>('matrix');
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const [isBossMode, setIsBossMode] = useState<boolean>(true);
  const [roomCapacityOverrides, setRoomCapacityOverrides] = useState<Record<string, number>>({});

  // Residents, Search/Sort, Guest Nights, Gym, Photo Import, Faults & Pitch Calendar States
  const [activeWingFilter, setActiveWingFilter] = useState<string>('ALL');
  const [residentSearchQuery, setResidentSearchQuery] = useState<string>('');
  const [residentSortBy, setResidentSortBy] = useState<'room-asc' | 'room-desc' | 'name-asc' | 'name-desc' | 'status'>('room-asc');
  const [selectedResidentId, setSelectedResidentId] = useState<string | null>(null);
  const [residentActionNotice, setResidentActionNotice] = useState<string>('');
  const [moveTargetModal, setMoveTargetModal] = useState<{
    residentId: string;
    mode: 'room' | 'swap';
    targetRoom: string;
    swapWithId: string;
  } | null>(null);
  const [newQueueName, setNewQueueName] = useState<string>('');
  const [newQueueEthnicity, setNewQueueEthnicity] = useState<string>('Polska');
  const [newQueueAssignedRoom, setNewQueueAssignedRoom] = useState<string>('');
  const [photoUploadLoading, setPhotoUploadLoading] = useState<boolean>(false);
  const [photoUploadError, setPhotoUploadError] = useState<string>('');
  const [photoImportDrafts, setPhotoImportDrafts] = useState<PhotoAssignmentDraft[] | null>(null);
  const [gymSearchQuery, setGymSearchQuery] = useState<string>('');
  const [newExternalGymName, setNewExternalGymName] = useState<string>('');
  const [newExternalGymNote, setNewExternalGymNote] = useState<string>('');
  const [guestNightDateInput, setGuestNightDateInput] = useState<string>(() => getTodayIsoDate());
  const [guestNightGuestCountInput, setGuestNightGuestCountInput] = useState<1 | 2>(1);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [activeMonthKey, setActiveMonthKey] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('meteor_active_month_v1');
      if (saved) return saved;
    } catch {
      // ignore storage errors
    }
    return getCurrentMonthKey();
  });
  const [activeDateKey, setActiveDateKey] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('dorm_active_day_v1');
      if (saved) return saved;
    } catch {
      // ignore storage errors
    }
    return formatPolishDate();
  });

  // Faults Filter & Popup States
  const [faultWingFilter, setFaultWingFilter] = useState<string>('ALL');
  const [selectedFaultId, setSelectedFaultId] = useState<string | null>(null);
  const [faultCommentDraft, setFaultCommentDraft] = useState<string>('');
  const [isEditingFaultDesc, setIsEditingFaultDesc] = useState<boolean>(false);
  const [faultDescDraft, setFaultDescDraft] = useState<string>('');
  const [handoverCommentTargetId, setHandoverCommentTargetId] = useState<string | null>(null);
  const [handoverCommentDraft, setHandoverCommentDraft] = useState<string>('');

  // Pitch Calendar States (06:00–22:00)
  const [pitchCalendarMonth, setPitchCalendarMonth] = useState<string>(() => getCurrentMonthKey());
  const [pitchSelectedDate, setPitchSelectedDate] = useState<string>(() => getTodayIsoDate());
  const [pitchSlotModal, setPitchSlotModal] = useState<{
    date: string;
    startTime: string;
    endTime: string;
    room: string;
    studentId: string;
    equipment: string;
    editId?: string;
  } | null>(null);

  // Authentication: 6 Receptionists, Technicians (Konserwatorzy) & Shared ADM Account + Monthly Roster + Blueprint + Swaps
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [accountRole, setAccountRole] = useState<AccountRole>('reception');
  const [loggedInReceptionistId, setLoggedInReceptionistId] = useState<string>('rec1');
  const [loggedInTechnicianId, setLoggedInTechnicianId] = useState<string>('tech1');
  const [receptionists, setReceptionists] = useState<ReceptionistProfile[]>(INITIAL_RECEPTIONISTS);
  const [shiftSchedule, setShiftSchedule] = useState<WeeklyShiftSchedule>(INITIAL_SHIFT_SCHEDULE);
  const [monthlyRoster, setMonthlyRoster] = useState<MonthlyRosterState>(() => buildDefaultMonthlyRoster(getCurrentMonthKey()));
  const [isBlueprintModalOpen, setIsBlueprintModalOpen] = useState<boolean>(false);
  const [admBlueprint, setAdmBlueprint] = useState<BlueprintWeekPattern>(DEFAULT_ADM_BLUEPRINT);
  const [admSwapViewIndex, setAdmSwapViewIndex] = useState<number>(0);
  const [shiftSwapRequests, setShiftSwapRequests] = useState<ShiftSwapRequest[]>([]);
  const [isSwapModalOpen, setIsSwapModalOpen] = useState<boolean>(false);
  const [swapDayA, setSwapDayA] = useState<number>(() => new Date().getDate());
  const [swapTargetRecId, setSwapTargetRecId] = useState<string>('rec2');
  const [swapDayB, setSwapDayB] = useState<number | null>(null);
  const [swapReason, setSwapReason] = useState<string>('');
  const [admToken, setAdmToken] = useState<string | null>(null);
  const [admAuthStatus, setAdmAuthStatus] = useState<{ configured: boolean; mode: 'env' | 'claimed' | 'unclaimed' } | null>(null);
  const [admPasswordInput, setAdmPasswordInput] = useState<string>('');
  const [admConfirmInput, setAdmConfirmInput] = useState<string>('');
  const [admAuthError, setAdmAuthError] = useState<string>('');
  const [admAuthLoading, setAdmAuthLoading] = useState<boolean>(false);
  const [admOperatorLabel, setAdmOperatorLabel] = useState<string>('ADM · Konto współdzielone (3 osoby)');
  const [scheduleSaveNotice, setScheduleSaveNotice] = useState<string>('');
  const [isAccountModalOpen, setIsAccountModalOpen] = useState<boolean>(false);

  // Special Developer Authentication & Customization States (token held strictly in React memory)
  const [devToken, setDevToken] = useState<string | null>(null);
  const [devUsername, setDevUsername] = useState<string>('developer');
  const [devAuthStatus, setDevAuthStatus] = useState<{ configured: boolean; mode: 'env' | 'claimed' | 'unclaimed'; hasCustomUsername?: boolean } | null>(null);
  const [isDevLoginOpen, setIsDevLoginOpen] = useState<boolean>(false);
  const [devLoginUsername, setDevLoginUsername] = useState<string>('');
  const [devLoginPassword, setDevLoginPassword] = useState<string>('');
  const [devLoginConfirm, setDevLoginConfirm] = useState<string>('');
  const [showDevPassword, setShowDevPassword] = useState<boolean>(false);
  const [devAuthError, setDevAuthError] = useState<string>('');
  const [devAuthLoading, setDevAuthLoading] = useState<boolean>(false);
  const [devConfigSaving, setDevConfigSaving] = useState<boolean>(false);
  const [devConfigNotice, setDevConfigNotice] = useState<string>('');

  const fetchAdmStatusAndRoster = async () => {
    try {
      const [statusRes, devStatusRes, configRes, rosterRes, monthlyRes] = await Promise.all([
        fetch('/api/auth/adm-status'),
        fetch('/api/auth/dev-status'),
        fetch('/api/config/theme'),
        fetch('/api/shifts/schedule'),
        fetch('/api/shifts/monthly')
      ]);
      if (statusRes.ok) {
        const statusData = await statusRes.json();
        setAdmAuthStatus(statusData);
      }
      if (devStatusRes.ok) {
        const devStatusData = await devStatusRes.json();
        setDevAuthStatus(devStatusData);
      }
      if (configRes.ok) {
        const cfgData = await configRes.json();
        if (cfgData.config) {
          setAppConfig(sanitizeAppConfig(cfgData.config));
        }
      }
      if (rosterRes.ok) {
        const rosterData = await rosterRes.json();
        if (Array.isArray(rosterData.receptionists) && rosterData.receptionists.length === 6) {
          setReceptionists(rosterData.receptionists);
        }
        if (rosterData.schedule) {
          setShiftSchedule(rosterData.schedule);
        }
      }
      if (monthlyRes.ok) {
        const monthlyData = await monthlyRes.json();
        if (monthlyData.monthlyRoster && monthlyData.monthlyRoster.monthKey) {
          setMonthlyRoster(monthlyData.monthlyRoster);
        }
        if (Array.isArray(monthlyData.swapRequests)) {
          setShiftSwapRequests(monthlyData.swapRequests);
        }
      }
    } catch {
      // Keep local defaults if server unreachable
    }
  };

  useEffect(() => {
    void fetchAdmStatusAndRoster();
  }, []);

  // Persist daily gym card sessions and keep resident gymCard statuses synchronized
  useEffect(() => {
    try {
      window.localStorage.setItem('dorm_gym_sessions_v1', JSON.stringify(gymSessions));
    } catch {
      // ignore storage errors
    }
    const activeResidentIds = new Set(
      gymSessions.filter(s => !s.isExternal && !s.returnedDate).map(s => s.personId)
    );
    setResidents(prev => {
      let changed = false;
      const next = prev.map(r => {
        const expected = activeResidentIds.has(r.id) ? 'Wydana karta siłowni' : 'W pudełku';
        if (r.gymCard !== expected) {
          changed = true;
          return { ...r, gymCard: expected };
        }
        return r;
      });
      return changed ? next : prev;
    });
  }, [gymSessions]);

  // Clear gym card boxes from any previous date when a new day starts
  const performDayRollover = (nextDate: string) => {
    setActiveDateKey(nextDate);
    try {
      window.localStorage.setItem('dorm_active_day_v1', nextDate);
    } catch {
      // ignore storage errors
    }
    setGymSessions(prev => clearPreviousDayGymSessions(prev, nextDate));
  };

  // Persist lost cards register to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem('dorm_lost_cards_v1', JSON.stringify(lostCards));
    } catch {
      // ignore storage errors
    }
  }, [lostCards]);

  // Auto-remove checked-out students after 24h AND handle start-of-month / start-of-day resets
  const performMonthRollover = (nextMonth: string) => {
    setActiveMonthKey(nextMonth);
    try {
      window.localStorage.setItem('meteor_active_month_v1', nextMonth);
    } catch {
      // ignore storage errors
    }
    setGuestNights(prev => prev.filter(n => !n.paid));
    setLostCards(prev => rolloverLostCardsForNewMonth(prev, nextMonth));
    setGymSessions([]);
    setResidents(prev => prev.map(r => (r.gymCard === 'Wydana karta siłowni' ? { ...r, gymCard: 'W pudełku' } : r)));
  };

  useEffect(() => {
    const checkRollovers = () => {
      const nowDate = new Date();
      const nowMs = nowDate.getTime();
      setNowTick(nowMs);
      setResidents(prev =>
        prev.filter(r => !(r.status === 'Wymeldowany' && r.checkedOutAt && nowMs - r.checkedOutAt >= ONE_DAY_MS))
      );

      const liveDate = formatPolishDate(nowDate);
      if (activeDateKey !== liveDate) {
        performDayRollover(liveDate);
      } else {
        setGymSessions(prev => {
          const filtered = clearPreviousDayGymSessions(prev, liveDate);
          return filtered.length === prev.length ? prev : filtered;
        });
        try {
          window.localStorage.setItem('dorm_active_day_v1', liveDate);
        } catch {
          // ignore storage errors
        }
      }

      const liveMonth = getCurrentMonthKey(nowDate);
      if (liveMonth !== activeMonthKey) {
        performMonthRollover(liveMonth);
      } else {
        try {
          window.localStorage.setItem('meteor_active_month_v1', liveMonth);
        } catch {
          // ignore storage errors
        }
      }
    };

    checkRollovers();
    const timer = window.setInterval(checkRollovers, 15000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkRollovers();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [activeMonthKey, activeDateKey]);

  const todayKey = getCurrentDayKey();
  const liveShiftId = getInitialReceptionShift();
  const liveShiftInfo = RECEPTION_SHIFTS.find(s => s.id === liveShiftId) || RECEPTION_SHIFTS[0];
  const scheduledNowRecId = shiftSchedule[todayKey]?.[liveShiftId];
  const loggedInRec = receptionists.find(r => r.id === loggedInReceptionistId) || receptionists[0];
  const loggedInTech = TECHNICIAN_PROFILES.find(t => t.id === loggedInTechnicianId) || TECHNICIAN_PROFILES[0];

  // Automatic shift lookup for the logged-in receptionist from ADM's schedule (no manual switching)
  const myAssignedShiftToday = RECEPTION_SHIFTS.find(
    s => shiftSchedule[todayKey]?.[s.id] === loggedInRec.id
  );
  const isOnLiveShiftNow = scheduledNowRecId === loggedInRec.id;

  const isDeveloper = accountRole === 'dev' && Boolean(devToken);
  const isAdmin = (accountRole === 'adm' && Boolean(admToken)) || isDeveloper;
  const isTechnician = accountRole === 'technician' || isDeveloper;
  const activeAuthToken = isDeveloper ? devToken : admToken;
  const activeUserName = isDeveloper
    ? `DEV · ${devUsername}`
    : isAdmin
    ? admOperatorLabel
    : isTechnician
    ? `${loggedInTech.name} (Technik)`
    : loggedInRec.name;
  const activeShiftHours = isDeveloper
    ? 'Full Access'
    : isAdmin
    ? '07:00–15:00'
    : isTechnician
    ? 'Serwis 07:00–15:00'
    : (myAssignedShiftToday ? myAssignedShiftToday.hours : liveShiftInfo.hours);
  const activeScheduleSummary = isDeveloper
    ? 'Developer Studio · Pełna edycja'
    : isAdmin
    ? 'Pn–Pt · 07:00–15:00'
    : isTechnician
    ? 'Serwis techniczny'
    : isOnLiveShiftNow
    ? `Aktywna zmiana · ${liveShiftInfo.hours}`
    : myAssignedShiftToday
    ? `Dziś: ${myAssignedShiftToday.hours} (Teraz: ${liveShiftInfo.hours})`
    : `Teraz: ${liveShiftInfo.hours}`;

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState<'guest' | 'fault' | 'lost' | 'pitch' | 'key' | 'handover' | 'resident' | 'password'>('guest');

  // Modal form inputs
  const [formRoom, setFormRoom] = useState('N.2.06');
  const [formDetail, setFormDetail] = useState('');
  const [formExtra, setFormExtra] = useState('');
  const [formExtra2, setFormExtra2] = useState('');
  const [formFaultIssue, setFormFaultIssue] = useState<string>(FAULT_ISSUE_OPTIONS[0]);
  const [formFaultConsent, setFormFaultConsent] = useState<'tak' | 'nie'>('tak');
  const [formKeyTarget, setFormKeyTarget] = useState('radio');
  const [modalError, setModalError] = useState('');

  // Passwords revealed state
  const [revealedPw, setRevealedPw] = useState<Record<number, boolean>>({});

  const postAutoHandover = (desc: string, remarks: string) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const newItem: HandoverItem = {
      id: 'h_' + Math.random().toString(36).substring(2, 9),
      date,
      time,
      desc,
      author: 'System (Auto)',
      remarks,
      role: 'auto',
      auto: true
    };
    setHandover(prev => [newItem, ...prev]);
  };

  // Exact 400-bed building capacity (30 double + 40 single rooms per floor = 100 beds/floor across +2..+5)
  const getRoomCap = (roomId: string) => {
    if (roomCapacityOverrides[roomId]) return roomCapacityOverrides[roomId];
    const [wing, , numStr] = roomId.split('.');
    const twinMap: Record<string, Set<string>> = {
      N: new Set(['06', '09', '10', '11', '14', '15', '17']),
      E: new Set(['10', '11', '14', '15', '16', '17', '19', '20']),
      S: new Set(['05', '06', '07', '10', '11', '17', '18', '19']),
      W: new Set(['06', '10', '11', '14', '15', '17', '19'])
    };
    return twinMap[wing]?.has(numStr) ? 2 : 1;
  };

  const isStudyRoom = (roomId: string) => {
    const [wing, , numStr] = roomId.split('.');
    return (wing === 'N' && numStr === '05') || (wing === 'E' && numStr === '04');
  };

  const isValidResidentialRoom = (roomId: string) => {
    const parts = roomId.split('.');
    if (parts.length !== 3) return false;
    const [wing, flStr, numStr] = parts;
    if (wing !== 'N' && wing !== 'E' && wing !== 'S' && wing !== 'W') return false;
    const fl = Number(flStr);
    const num = Number(numStr);
    if (![2, 3, 4, 5].includes(fl) || Number.isNaN(num)) return false;
    const [minR, maxR] = RESIDENTIAL_WING_BOUNDS[wing];
    return num >= minR && num <= maxR && !isStudyRoom(roomId);
  };

  const formatResidentCard = (roomId: string, cap: number, existingInRoom: ResidentItem[]) => {
    if (cap === 1) return roomId;
    const usedCards = new Set(existingInRoom.map(r => r.card));
    return usedCards.has(`${roomId}_1`) ? `${roomId}_2` : `${roomId}_1`;
  };

  const activeResidents = useMemo(
    () => residents.filter(r => r.status !== 'Wymeldowany'),
    [residents]
  );

  const canAssignToRoom = (roomId: string, extraCount = 1, excludeResidentId?: string): { ok: boolean; reason?: string } => {
    const clean = roomId.trim().toUpperCase();
    if (!isValidResidentialRoom(clean)) {
      return { ok: false, reason: `Pokój ${clean} nie jest pokojem mieszkalnym (lub to pokój nauki).` };
    }
    if (disabledRooms[clean]) {
      return { ok: false, reason: `Pokój ${clean} jest wyłączony z użytkowania (czerwony).` };
    }
    const cap = getRoomCap(clean);
    const currentOcc = activeResidents.filter(r => r.room === clean && r.id !== excludeResidentId).length;
    if (currentOcc + extraCount > cap) {
      return {
        ok: false,
        reason: `Blokada pojemności: pokój ${clean} jest ${cap}-osobowy (zajęte: ${currentOcc}/${cap}).`
      };
    }
    return { ok: true };
  };

  const allAvailableRooms = useMemo(() => {
    const list: Array<{ room: string; cap: number; occ: number }> = [];
    for (const fl of [2, 3, 4, 5]) {
      for (const wing of ['N', 'E', 'S', 'W'] as const) {
        const [minR, maxR] = RESIDENTIAL_WING_BOUNDS[wing];
        for (let n = minR; n <= maxR; n++) {
          const numStr = String(n).padStart(2, '0');
          const roomId = `${wing}.${fl}.${numStr}`;
          if (isStudyRoom(roomId) || disabledRooms[roomId]) continue;
          const cap = getRoomCap(roomId);
          const occ = activeResidents.filter(r => r.room === roomId).length;
          if (occ < cap) {
            list.push({ room: roomId, cap, occ });
          }
        }
      }
    }
    return list;
  }, [activeResidents, disabledRooms, roomCapacityOverrides]);

  // Anonymous guest count aggregated per room (max 2 guests per assigned resident in the room)
  const guestsByRoom = useMemo(() => {
    const map: Record<string, { total: number; max: number; residents: Array<{ id: string; name: string; count: number }> }> = {};
    for (const r of activeResidents) {
      const roomKey = r.room.trim().toUpperCase();
      const count = Math.min(2, Math.max(0, residentGuests[r.id] || 0));
      if (!map[roomKey]) {
        map[roomKey] = { total: 0, max: 0, residents: [] };
      }
      map[roomKey].total += count;
      map[roomKey].max += 2;
      map[roomKey].residents.push({ id: r.id, name: r.name, count });
    }
    return map;
  }, [activeResidents, residentGuests]);

  const totalGuestsInBuilding = useMemo(
    () => activeResidents.reduce((sum, r) => sum + Math.min(2, Math.max(0, residentGuests[r.id] || 0)), 0),
    [activeResidents, residentGuests]
  );

  const adjustResidentGuestCount = (residentId: string, delta: number) => {
    setResidentGuests(prev => {
      const current = prev[residentId] || 0;
      const next = Math.max(0, Math.min(2, current + delta));
      return { ...prev, [residentId]: next };
    });
  };

  const issuedGymCardsCount = useMemo(
    () => gymSessions.filter(s => !s.returnedDate).length,
    [gymSessions]
  );

  const getGuestNightPriceForResident = (residentId: string, roomId: string, monthKey: string, offset = 0) => {
    const existingCountInMonth = guestNights.filter(
      n => n.residentId === residentId && n.monthKey === monthKey
    ).length;
    const nextNightNumber = existingCountInMonth + 1 + offset;
    const cap = getRoomCap(roomId);
    const pricePln =
      nextNightNumber <= 7
        ? GUEST_NIGHT_FIRST_7_PRICE
        : cap === 2
        ? GUEST_NIGHT_DOUBLE_AFTER_7_PRICE
        : GUEST_NIGHT_SINGLE_AFTER_7_PRICE;
    return { nextNightNumber, pricePln, cap };
  };

  // If student takes 2 guests for a night, it consumes 2 days from the 7-day cheap allowance & above
  const addGuestNightStay = (resident: ResidentItem, dateStr: string, guestCount = 1) => {
    const cleanDate = dateStr || getTodayIsoDate();
    const monthKey = cleanDate.slice(0, 7);
    const slots = Math.max(1, Math.min(2, guestCount));
    const newEntries: GuestNightStay[] = [];
    for (let i = 0; i < slots; i++) {
      const { nextNightNumber, pricePln, cap } = getGuestNightPriceForResident(resident.id, resident.room, monthKey, i);
      newEntries.push({
        id: 'gn_' + Math.random().toString(36).substring(2, 9),
        residentId: resident.id,
        studentName: resident.name,
        room: resident.room,
        roomType: cap === 2 ? '2-os' : '1-os',
        date: cleanDate,
        monthKey,
        guestCount: 1,
        nightNumberInMonth: nextNightNumber,
        pricePln,
        paid: false
      });
    }
    const totalPrice = newEntries.reduce((sum, e) => sum + e.pricePln, 0);
    setGuestNights(prev => [...newEntries.reverse(), ...prev]);
    postAutoHandover(
      `[AUTO] Nocleg gości (23:00–06:00): ${resident.name} (${resident.room}) · ${cleanDate} · ${slots} os. (${slots} dni z puli) · ${totalPrice} zł`,
      'Auto: Gość nocleg'
    );
  };

  // Always keep faults sorted chronologically (newest date first)
  const sortedFaults = useMemo(
    () =>
      [...faults].sort(
        (a, b) => parsePolishDateSortKey(b.date) - parsePolishDateSortKey(a.date)
      ),
    [faults]
  );

  // One-way payment: once paid (green), a guest night CANNOT be clicked back to unpaid
  const markGuestNightsPaid = (nightIds: string[]) => {
    const idSet = new Set(nightIds);
    setGuestNights(prev =>
      prev.map(item => (idSet.has(item.id) && !item.paid ? { ...item, paid: true } : item))
    );
  };

  // Condense guest night boxes to save space:
  // - Paid nights collapse into single green locked summary boxes (cannot be clicked back)
  // - Whenever a student has >7 nights (or multiple #8+ nights), #8+ nights collapse into a single container box
  const renderCondensedGuestNights = (nights: GuestNightStay[], compact = false) => {
    if (nights.length === 0) return null;
    const isOverSeven = nights.length > 7;
    const paidFirst7 = nights.filter(n => n.paid && n.nightNumberInMonth <= 7);
    const paidOver7 = nights.filter(n => n.paid && n.nightNumberInMonth > 7);
    const unpaidFirst7 = nights.filter(n => !n.paid && n.nightNumberInMonth <= 7);
    const unpaidOver7 = nights.filter(n => !n.paid && n.nightNumberInMonth > 7);

    const formatDatesRange = (list: GuestNightStay[]) => {
      const unique = Array.from(new Set(list.map(x => x.date.slice(5)))); // MM-DD
      return unique.length <= 4 ? unique.join(', ') : `${unique[unique.length - 1]} … ${unique[0]}`;
    };

    const sumPln = (list: GuestNightStay[]) => list.reduce((s, n) => s + n.pricePln, 0);

    return (
      <div className="flex flex-wrap gap-1.5">
        {/* Unpaid #1-7: condense into 1 box when >7 nights total, otherwise individual clickable buttons */}
        {unpaidFirst7.length > 0 && (isOverSeven || unpaidFirst7.length >= 4) ? (
          <button
            type="button"
            onClick={() => markGuestNightsPaid(unpaidFirst7.map(n => n.id))}
            title="Kliknij, aby oznaczyć wszystkie jako opłacone (operacja jednokierunkowa)"
            className="px-2.5 py-1.5 rounded border bg-[#691B1B] border-[#EF4444] text-[#FECACA] text-xs font-mono flex items-center gap-2 cursor-pointer hover:opacity-90"
          >
            <span className="w-2 h-2 rounded-full bg-[#EF4444] shrink-0" />
            <span className="font-bold">Nieopłacone #1–7 ({unpaidFirst7.length} nocy):</span>
            <span>{sumPln(unpaidFirst7)} zł</span>
            <span className="text-[10px] opacity-80">({formatDatesRange(unpaidFirst7)})</span>
          </button>
        ) : (
          unpaidFirst7.map(n => (
            <button
              key={n.id}
              type="button"
              onClick={() => markGuestNightsPaid([n.id])}
              title="Kliknij, aby oznaczyć jako opłacone (nie można cofnąć)"
              className={`${compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'} rounded border bg-[#691B1B] border-[#EF4444] text-[#FECACA] font-mono flex items-center gap-1.5 cursor-pointer hover:opacity-90`}
            >
              <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
              <span>{n.date}</span>
              <span className="font-bold">{n.pricePln} zł</span>
              <span className="px-1 rounded text-[10px] font-bold bg-[#323B76] text-[#E0E4FF]">
                #{n.nightNumberInMonth}
              </span>
            </button>
          ))
        )}

        {/* Unpaid #8+: ALWAYS condensed into ONE box when >1 or when >7 nights */}
        {unpaidOver7.length > 0 && (
          unpaidOver7.length > 1 || isOverSeven ? (
            <button
              type="button"
              onClick={() => markGuestNightsPaid(unpaidOver7.map(n => n.id))}
              title="Kliknij, aby oznaczyć noclegi #8+ jako opłacone (operacja jednokierunkowa)"
              className="px-2.5 py-1.5 rounded border bg-[#691B1B] border-[#F59E0B] text-[#FECACA] text-xs font-mono flex items-center gap-2 cursor-pointer hover:opacity-90"
            >
              <span className="w-2 h-2 rounded-full bg-[#EF4444] shrink-0" />
              <span className="px-1 rounded bg-[#422B08] text-[#FDE68A] text-[10px] font-bold">#8+</span>
              <span className="font-bold">{unpaidOver7.length} nocy · {sumPln(unpaidOver7)} zł</span>
              <span className="text-[10px] opacity-80">({formatDatesRange(unpaidOver7)})</span>
            </button>
          ) : (
            <button
              key={unpaidOver7[0].id}
              type="button"
              onClick={() => markGuestNightsPaid([unpaidOver7[0].id])}
              title="Kliknij, aby oznaczyć jako opłacone (nie można cofnąć)"
              className={`${compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'} rounded border bg-[#691B1B] border-[#EF4444] text-[#FECACA] font-mono flex items-center gap-1.5 cursor-pointer hover:opacity-90`}
            >
              <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
              <span>{unpaidOver7[0].date}</span>
              <span className="font-bold">{unpaidOver7[0].pricePln} zł</span>
              <span className="px-1 rounded text-[10px] font-bold bg-[#422B08] text-[#FDE68A]">
                #{unpaidOver7[0].nightNumberInMonth}
              </span>
            </button>
          )
        )}

        {/* Paid #1-7: condensed locked green box (NOT clickable back) */}
        {paidFirst7.length > 0 && (
          <div
            title="Opłacone — zablokowane przed cofnięciem"
            className="px-2.5 py-1 rounded border bg-[#143D28] border-[#22C55E] text-[#86EFAC] text-[11px] font-mono flex items-center gap-1.5 cursor-default select-none"
          >
            <Check className="w-3 h-3 text-[#22C55E] shrink-0" />
            <span className="font-bold">Opłacone #1–7 ({paidFirst7.length} nocy · {sumPln(paidFirst7)} zł)</span>
            <span className="text-[10px] opacity-80">({formatDatesRange(paidFirst7)})</span>
          </div>
        )}

        {/* Paid #8+: condensed locked green box (NOT clickable back) */}
        {paidOver7.length > 0 && (
          <div
            title="Opłacone — zablokowane przed cofnięciem"
            className="px-2.5 py-1 rounded border bg-[#143D28] border-[#22C55E] text-[#86EFAC] text-[11px] font-mono flex items-center gap-1.5 cursor-default select-none"
          >
            <Check className="w-3 h-3 text-[#22C55E] shrink-0" />
            <span className="px-1 rounded bg-[#422B08] text-[#FDE68A] text-[10px] font-bold">#8+</span>
            <span className="font-bold">Opłacone ({paidOver7.length} nocy · {sumPln(paidOver7)} zł)</span>
            <span className="text-[10px] opacity-80">({formatDatesRange(paidOver7)})</span>
          </div>
        )}
      </div>
    );
  };

  // Single record per person: same-day re-take keeps their exact position; different-day moves to top
  const handleToggleGymCard = (
    person: { id: string; name: string; roomOrRole: string; isExternal?: boolean },
    action: 'issue' | 'return'
  ) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const monthKey = getCurrentMonthKey(now);

    if (action === 'issue') {
      if (issuedGymCardsCount >= MAX_GYM_CARDS) {
        setResidentActionNotice(`Limit osiągnięty: wszystkie ${MAX_GYM_CARDS} kart na siłownię są aktualnie wydane.`);
        return;
      }
      const alreadyHasCard = gymSessions.some(s => s.personId === person.id && !s.returnedDate);
      if (alreadyHasCard) return;

      setGymSessions(prev => {
        const existingIdx = prev.findIndex(s => s.personId === person.id);
        if (existingIdx !== -1) {
          const existing = prev[existingIdx];
          const isSameDay = existing.takenDate === date;
          const updated: GymSessionItem = {
            ...existing,
            personName: person.name,
            roomOrRole: person.roomOrRole,
            isExternal: person.isExternal,
            takenDate: date,
            takenTime: time,
            returnedDate: undefined,
            returnedTime: undefined,
            monthKey
          };
          if (isSameDay) {
            // Keep exact position in the list on the same day
            return prev.map((item, idx) => (idx === existingIdx ? updated : item));
          }
          // Different day: move to the top
          return [updated, ...prev.filter((_, i) => i !== existingIdx)];
        }
        const nextSession: GymSessionItem = {
          id: 'gs_' + Math.random().toString(36).substring(2, 9),
          personId: person.id,
          personName: person.name,
          roomOrRole: person.roomOrRole,
          isExternal: person.isExternal,
          takenDate: date,
          takenTime: time,
          monthKey
        };
        return [nextSession, ...prev];
      });
      if (!person.isExternal) {
        setResidents(prev =>
          prev.map(item => (item.id === person.id ? { ...item, gymCard: 'Wydana karta siłowni' } : item))
        );
      }
    } else {
      setGymSessions(prev =>
        prev.map(s =>
          s.personId === person.id && !s.returnedDate
            ? { ...s, returnedDate: date, returnedTime: time }
            : s
        )
      );
      if (!person.isExternal) {
        setResidents(prev =>
          prev.map(item => (item.id === person.id ? { ...item, gymCard: 'W pudełku' } : item))
        );
      }
    }
  };

  const handleCheckoutResident = (resident: ResidentItem) => {
    const now = Date.now();
    setResidents(prev =>
      prev.map(item =>
        item.id === resident.id ? { ...item, status: 'Wymeldowany', checkedOutAt: now } : item
      )
    );
    setResidentGuests(prev => {
      const next = { ...prev };
      delete next[resident.id];
      return next;
    });
    setResidentActionNotice(
      `Wymeldowano ${resident.name} z pokoju ${resident.room}. Łóżko zostało zwolnione — wpis można przywrócić w ciągu 24 godz.`
    );
    postAutoHandover(
      `[AUTO] Wymeldowanie: ${resident.name} (${resident.room}) — pokój zwolniony, możliwość przywrócenia przez 24h.`,
      'Auto: Wymeldowanie'
    );
  };

  const handleRestoreResident = (resident: ResidentItem) => {
    const check = canAssignToRoom(resident.room, 1, resident.id);
    if (!check.ok) {
      setResidentActionNotice(
        `${check.reason} Aby przywrócić ${resident.name}, ADM może zmienić pokój.`
      );
      return;
    }
    const cap = getRoomCap(resident.room);
    const existingInRoom = activeResidents.filter(r => r.room === resident.room && r.id !== resident.id);
    const card = formatResidentCard(resident.room, cap, existingInRoom);
    setResidents(prev =>
      prev.map(item =>
        item.id === resident.id
          ? { ...item, status: 'Zameldowany', checkedOutAt: undefined, card, type: cap === 2 ? 'Pokój 2-osobowy' : 'Pokój 1-osobowy' }
          : item
      )
    );
    setResidentActionNotice(`Przywrócono meldunek studenta ${resident.name} w pokoju ${resident.room}.`);
    postAutoHandover(`[AUTO] Przywrócono meldunek: ${resident.name} (${resident.room})`, 'Auto: Przywrócenie');
  };

  const handleAssignFromQueue = (queueItem: WaitingStudentItem) => {
    const targetRoom = queueItem.assignedRoom.trim().toUpperCase();
    if (!targetRoom) {
      setResidentActionNotice('Brak przypisanego pokoju dla oczekującego studenta.');
      return;
    }
    const check = canAssignToRoom(targetRoom, 1);
    if (!check.ok) {
      setResidentActionNotice(check.reason || 'Nie można zameldować do przypisanego pokoju.');
      return;
    }
    const cap = getRoomCap(targetRoom);
    const existingInRoom = activeResidents.filter(r => r.room === targetRoom);
    const card = formatResidentCard(targetRoom, cap, existingInRoom);
    const parts = targetRoom.split('.');
    const newResident: ResidentItem = {
      id: 'r_' + Math.random().toString(36).substring(2, 9),
      room: targetRoom,
      wing: parts[0] || 'N',
      floor: Number(parts[1]) || 2,
      type: cap === 2 ? 'Pokój 2-osobowy' : 'Pokój 1-osobowy',
      name: queueItem.name,
      ethnicity: queueItem.ethnicity || 'Polska',
      card,
      gymCard: 'W pudełku',
      status: 'Nowe zameldowanie'
    };
    setResidents(prev => [newResident, ...prev]);
    setWaitingQueue(prev => prev.filter(q => q.id !== queueItem.id));
    setSelectedResidentId(null);
    setResidentActionNotice(`Zameldowano oczekującego studenta ${queueItem.name} do przypisanego pokoju ${targetRoom} (${card}).`);
    postAutoHandover(`[AUTO] Przydział przyjazdu: ${queueItem.name} -> ${targetRoom} (${card})`, 'Auto: Kwaterunek');
  };

  // Count beds strictly by rooms (1-os = 1 bed, 2-os double room = 2 beds; disabled rooms = 0 beds; never counting guests)
  const bedStats = useMemo(() => {
    let totalBeds = 0;
    let occupiedBeds = 0;
    let floorTotalBeds = 0;
    let floorOccupiedBeds = 0;

    const occMap: Record<string, number> = {};
    for (const r of activeResidents) {
      const key = r.room.trim().toUpperCase();
      occMap[key] = (occMap[key] || 0) + 1;
    }

    for (const fl of [2, 3, 4, 5]) {
      for (const wing of ['N', 'E', 'S', 'W'] as const) {
        const [minR, maxR] = RESIDENTIAL_WING_BOUNDS[wing];
        for (let n = minR; n <= maxR; n++) {
          const numStr = String(n).padStart(2, '0');
          const roomId = `${wing}.${fl}.${numStr}`;
          if (isStudyRoom(roomId) || disabledRooms[roomId]) {
            continue;
          }
          const cap = getRoomCap(roomId);
          const peopleInRoom = occMap[roomId] || 0;
          totalBeds += cap;
          occupiedBeds += peopleInRoom;
          if (fl === activeFloor) {
            floorTotalBeds += cap;
            floorOccupiedBeds += peopleInRoom;
          }
        }
      }
    }

    return { totalBeds, occupiedBeds, floorTotalBeds, floorOccupiedBeds };
  }, [activeResidents, roomCapacityOverrides, disabledRooms, activeFloor]);

  const handleSelectRoom = (roomId: string) => {
    setSelectedRoom(prev => (prev === roomId ? null : roomId));
  };

  const handleAdmLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdmAuthError('');
    setAdmAuthLoading(true);
    try {
      const endpoint = admAuthStatus?.configured === false ? '/api/auth/adm-claim' : '/api/auth/adm-login';
      if (admAuthStatus?.configured === false && admPasswordInput !== admConfirmInput) {
        setAdmAuthError('Hasła nie są identyczne.');
        setAdmAuthLoading(false);
        return;
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: admPasswordInput })
      });
      const data = await res.json();
      if (!res.ok) {
        setAdmAuthError(data.error || 'Błąd logowania do konta ADM.');
        setAdmAuthLoading(false);
        return;
      }
      setAdmToken(data.token);
      setAccountRole('adm');
      setIsBossMode(true);
      setIsAuthenticated(true);
      setIsAccountModalOpen(false);
      setAdmPasswordInput('');
      setAdmConfirmInput('');
      setAdmAuthStatus({ configured: true, mode: data.mode || admAuthStatus?.mode || 'claimed' });
    } catch {
      setAdmAuthError('Nie udało się połączyć z serwerem uwierzytelniania.');
    } finally {
      setAdmAuthLoading(false);
    }
  };

  const handleDevLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDevAuthError('');
    setDevAuthLoading(true);
    try {
      const isClaim = devAuthStatus?.configured === false;
      const endpoint = isClaim ? '/api/auth/dev-claim' : '/api/auth/dev-login';
      if (isClaim && devLoginPassword !== devLoginConfirm) {
        setDevAuthError('Hasła nie są identyczne.');
        setDevAuthLoading(false);
        return;
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: devLoginUsername.trim(), password: devLoginPassword })
      });
      const data = await res.json();
      if (!res.ok) {
        setDevAuthError(data.error || 'Błąd logowania do konta Developer.');
        setDevAuthLoading(false);
        return;
      }
      setDevToken(data.token);
      setDevUsername(data.username || devLoginUsername.trim() || 'developer');
      setAdmToken(null);
      setAccountRole('dev');
      setIsBossMode(true);
      setIsAuthenticated(true);
      setIsDevLoginOpen(false);
      setIsAccountModalOpen(false);
      setDevLoginPassword('');
      setDevLoginConfirm('');
      setDevAuthStatus({ configured: true, mode: data.mode || devAuthStatus?.mode || 'claimed' });
      setActiveTab('dev-studio');
    } catch {
      setDevAuthError('Nie udało się połączyć z serwerem uwierzytelniania.');
    } finally {
      setDevAuthLoading(false);
    }
  };

  const handleSaveDevConfig = async () => {
    if (!isDeveloper || !devToken) return;
    setDevConfigSaving(true);
    setDevConfigNotice('');
    try {
      const sanitized = sanitizeAppConfig(appConfig);
      const res = await fetch('/api/config/theme', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${devToken}`
        },
        body: JSON.stringify({ config: sanitized })
      });
      const data = await res.json();
      if (!res.ok) {
        setDevConfigNotice(data.error || 'Błąd zapisu konfiguracji Developer.');
        return;
      }
      if (data.config) {
        setAppConfig(sanitizeAppConfig(data.config));
      }
      setDevConfigNotice('Zapisano konfigurację na serwerze — nazwa, adres, przyciski i kolory są aktywne dla wszystkich użytkowników.');
    } catch {
      setDevConfigNotice('Zapisano lokalnie (brak połączenia z serwerem).');
    } finally {
      setDevConfigSaving(false);
    }
  };

  const handleResetDevConfig = async () => {
    if (!isDeveloper || !devToken) return;
    setDevConfigSaving(true);
    setDevConfigNotice('');
    try {
      const res = await fetch('/api/config/theme/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${devToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAppConfig(sanitizeAppConfig(data.config || DEFAULT_APP_CONFIG));
      } else {
        setAppConfig(sanitizeAppConfig(DEFAULT_APP_CONFIG));
      }
      setDevConfigNotice('Przywrócono domyślne ustawienia aplikacji (DS Horyzont · ul. Akademicka 14).');
    } catch {
      setAppConfig(sanitizeAppConfig(DEFAULT_APP_CONFIG));
      setDevConfigNotice('Przywrócono domyślne ustawienia lokalnie.');
    } finally {
      setDevConfigSaving(false);
    }
  };

  const handleReceptionistLogin = (recId: string) => {
    setLoggedInReceptionistId(recId);
    setAccountRole('reception');
    setAdmToken(null);
    setDevToken(null);
    setIsBossMode(false);
    setIsAuthenticated(true);
    setIsAccountModalOpen(false);
    setAdmPasswordInput('');
    setAdmAuthError('');
    if (activeTab === 'dev-studio') setActiveTab('map');
  };

  const handleTechnicianLogin = (techId: string) => {
    setLoggedInTechnicianId(techId);
    setAccountRole('technician');
    setAdmToken(null);
    setDevToken(null);
    setIsBossMode(false);
    setIsAuthenticated(true);
    setIsAccountModalOpen(false);
    setAdmPasswordInput('');
    setAdmAuthError('');
    setActiveTab('faults');
  };

  const handleLogout = () => {
    setAdmToken(null);
    setDevToken(null);
    setIsBossMode(false);
    setAccountRole('reception');
    setIsAuthenticated(false);
    setIsAccountModalOpen(false);
    setAdmPasswordInput('');
    setAdmConfirmInput('');
    setAdmAuthError('');
    setDevLoginPassword('');
    setDevLoginConfirm('');
    setDevAuthError('');
    if (activeTab === 'dev-studio') setActiveTab('map');
  };

  const handleSaveMonthlyRoster = async (rosterToSave: MonthlyRosterState = monthlyRoster) => {
    if (!isAdmin || !activeAuthToken) return;
    setScheduleSaveNotice('');
    try {
      const [weeklyRes, monthlyRes] = await Promise.all([
        fetch('/api/shifts/schedule', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeAuthToken}`
          },
          body: JSON.stringify({ receptionists, schedule: shiftSchedule })
        }),
        fetch('/api/shifts/monthly', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeAuthToken}`
          },
          body: JSON.stringify({ monthlyRoster: rosterToSave })
        })
      ]);
      if (!weeklyRes.ok || !monthlyRes.ok) {
        const errData = await (!monthlyRes.ok ? monthlyRes.json() : weeklyRes.json());
        setScheduleSaveNotice(errData.error || 'Błąd zapisu grafiku.');
        return;
      }
      setScheduleSaveNotice(`Zapisano miesięczny grafik zmian (${formatMonthShortLabel(rosterToSave.monthKey)}) i dane zespołu.`);
    } catch {
      setScheduleSaveNotice('Błąd połączenia z serwerem podczas zapisu grafiku.');
    }
  };

  const handleSubmitSwapRequest = async () => {
    if (accountRole !== 'reception' || swapDayB === null) return;
    const evaluation = evaluateSwapUnderPolishLaw(
      monthlyRoster,
      loggedInRec.id,
      swapDayA,
      swapTargetRecId,
      swapDayB
    );
    if (!evaluation.allowed) {
      setScheduleSaveNotice(evaluation.reason);
      return;
    }
    try {
      const res = await fetch('/api/shifts/swap-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requesterId: loggedInRec.id,
          targetId: swapTargetRecId,
          requesterDay: swapDayA,
          targetDay: swapDayB,
          monthKey: monthlyRoster.monthKey,
          requesterShift: evaluation.shiftA,
          targetShift: evaluation.shiftB,
          reason: swapReason.trim()
        })
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.swapRequests)) {
        setShiftSwapRequests(data.swapRequests);
      } else {
        setShiftSwapRequests(prev => [
          {
            id: 'swap_' + Math.random().toString(36).substring(2, 8),
            requesterId: loggedInRec.id,
            targetId: swapTargetRecId,
            requesterDay: swapDayA,
            targetDay: swapDayB,
            monthKey: monthlyRoster.monthKey,
            requesterShift: evaluation.shiftA,
            targetShift: evaluation.shiftB,
            reason: swapReason.trim(),
            status: 'pending',
            createdAt: new Date().toISOString()
          },
          ...prev
        ]);
      }
      setIsSwapModalOpen(false);
      setSwapDayB(null);
      setSwapReason('');
      setScheduleSaveNotice('Wysłano prośbę o zamianę zmiany do akceptacji ADM (zgodną z Kodeksem Pracy).');
    } catch {
      setScheduleSaveNotice('Wysłano lokalnie prośbę o zamianę zmiany do ADM.');
      setIsSwapModalOpen(false);
    }
  };

  const handleDecideSwapRequest = async (reqItem: ShiftSwapRequest, decision: 'accepted' | 'rejected') => {
    if (!isAdmin || !activeAuthToken) return;
    let nextRoster = monthlyRoster;
    if (decision === 'accepted' && monthlyRoster.monthKey === reqItem.monthKey) {
      const cellsCopy: Record<string, Record<number, MonthlyCellCode>> = {
        ...monthlyRoster.cells,
        [reqItem.requesterId]: { ...(monthlyRoster.cells[reqItem.requesterId] || {}) },
        [reqItem.targetId]: { ...(monthlyRoster.cells[reqItem.targetId] || {}) }
      };
      if (reqItem.requesterDay === reqItem.targetDay) {
        cellsCopy[reqItem.requesterId][reqItem.requesterDay] = reqItem.targetShift;
        cellsCopy[reqItem.targetId][reqItem.targetDay] = reqItem.requesterShift;
      } else {
        cellsCopy[reqItem.requesterId][reqItem.requesterDay] = '';
        cellsCopy[reqItem.requesterId][reqItem.targetDay] = reqItem.targetShift;
        cellsCopy[reqItem.targetId][reqItem.targetDay] = '';
        cellsCopy[reqItem.targetId][reqItem.requesterDay] = reqItem.requesterShift;
      }
      nextRoster = { ...monthlyRoster, cells: cellsCopy };
      setMonthlyRoster(nextRoster);
    }

    setShiftSwapRequests(prev => prev.map(r => (r.id === reqItem.id ? { ...r, status: decision } : r)));
    const reqRec = receptionists.find(r => r.id === reqItem.requesterId)?.shortName || reqItem.requesterId;
    const tgtRec = receptionists.find(r => r.id === reqItem.targetId)?.shortName || reqItem.targetId;

    if (decision === 'accepted') {
      postAutoHandover(
        `[AUTO] Akceptacja zamiany zmian (ADM): ${reqRec} (dzień ${reqItem.requesterDay}) ⇄ ${tgtRec} (dzień ${reqItem.targetDay})`,
        'Auto: Grafik KP'
      );
    }

    try {
      const res = await fetch(`/api/shifts/swap-requests/${reqItem.id}/decide`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeAuthToken}`
        },
        body: JSON.stringify({
          decision,
          updatedMonthlyRoster: decision === 'accepted' ? nextRoster : undefined
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.swapRequests)) setShiftSwapRequests(data.swapRequests);
      }
    } catch {
      // Local state already updated
    }
    setScheduleSaveNotice(
      decision === 'accepted'
        ? `Zaakceptowano zamianę między ${reqRec} i ${tgtRec} — grafik zaktualizowany.`
        : `Odrzucono prośbę o zamianę między ${reqRec} i ${tgtRec}.`
    );
  };

  const pendingSwapsCount = shiftSwapRequests.filter(r => r.status === 'pending').length;

  if (!isAuthenticated) {
    const activeShiftRec = receptionists.find(r => r.id === scheduledNowRecId);
    return (
      <div className="bg-[#171A21] text-[#E6EDF3] font-sans h-screen overflow-y-auto flex flex-col justify-center items-center p-4 select-none">
        <div className="w-full max-w-6xl bg-[#1E2128] border border-[#343A48] rounded-xl shadow-2xl overflow-hidden">
          <div className="px-5 py-3 bg-[#232730] border-b border-[#343A48] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 bg-[#66C0F4] text-[#0B1926] px-3 py-1 rounded font-bold text-sm tracking-wide">
                <Building2 className="w-4 h-4" />
                <span>{dormBadge}</span>
              </div>
              <div>
                <h1 className="font-bold text-base text-[#E6EDF3]">Logowanie do Systemu Operacyjnego {effectiveDormName}</h1>
                <p className="text-xs text-[#9BA6B8]">{effectiveDormAddress} · Wybierz konto Recepcji, Technika / Konserwatora, ADM lub Developer</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-1 rounded bg-[#171A21] border border-[#343A48] text-xs font-mono">
                <Clock className="w-3.5 h-3.5 text-[#66C0F4]" />
                <span className="text-[#9BA6B8]">Teraz:</span>
                <span className="text-[#86EFAC] font-bold">{todayKey} · {liveShiftInfo.hours}</span>
                {activeShiftRec && (
                  <span className="text-[#9BA6B8]">({activeShiftRec.shortName})</span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-4 p-5">
            {/* 6 Receptionist Accounts */}
            <section className="col-span-12 lg:col-span-5 flex flex-col gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#E6EDF3] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#66C0F4]" />
                  <span>Recepcja (6 operatorów)</span>
                </h2>
                <p className="text-[11px] text-[#9BA6B8] mt-0.5">
                  Zmiana przydzielana automatycznie według miesięcznego grafiku ADM.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {receptionists.map(rec => {
                  const recTodayShift = RECEPTION_SHIFTS.find(s => shiftSchedule[todayKey]?.[s.id] === rec.id);
                  const isLiveNow = scheduledNowRecId === rec.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => handleReceptionistLogin(rec.id)}
                      className={`p-3 rounded-lg border text-left transition-colors flex flex-col justify-between gap-1.5 cursor-pointer ${
                        isLiveNow
                          ? 'bg-[#143D28]/50 border-[#66C0F4] hover:bg-[#143D28]/80'
                          : 'bg-[#171A21] border-[#343A48] hover:border-[#66C0F4]/60 hover:bg-[#232730]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-xs text-[#E6EDF3]">{rec.name}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase whitespace-nowrap ${
                          isLiveNow ? 'bg-[#143D28] text-[#86EFAC] border border-[#22C55E]/40' : 'bg-[#232730] text-[#66C0F4]'
                        }`}>
                          {isLiveNow ? 'Teraz' : 'Standard'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#9BA6B8] font-mono">
                        <span>{recTodayShift ? recTodayShift.hours : 'Wolne'}</span>
                        <span className="text-[#66C0F4] font-sans font-semibold">Zaloguj →</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Technicians / Konserwatorzy */}
            <section className="col-span-12 lg:col-span-3 bg-[#171A21] border border-[#343A48] rounded-lg p-4 flex flex-col gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#86EFAC] flex items-center gap-2">
                  <Wrench className="w-4 h-4" />
                  <span>Technicy / Konserwacja</span>
                </h2>
                <p className="text-[11px] text-[#9BA6B8] mt-0.5 leading-relaxed">
                  Wyłączny dostęp do zmiany statusu usterek oraz dodawania komentarzy serwisowych.
                </p>
              </div>
              <div className="flex flex-col gap-2.5 flex-1">
                {TECHNICIAN_PROFILES.map(tech => (
                  <button
                    key={tech.id}
                    type="button"
                    onClick={() => handleTechnicianLogin(tech.id)}
                    className="p-3 rounded-lg border border-[#343A48] bg-[#232730]/60 hover:border-[#22C55E]/70 hover:bg-[#143D28]/35 text-left transition-colors flex flex-col gap-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-[#E6EDF3]">{tech.name}</span>
                      <span className="text-[10px] font-bold uppercase text-[#86EFAC]">Technik</span>
                    </div>
                    <span className="text-[11px] text-[#9BA6B8]">{tech.roleTitle}</span>
                    <span className="text-[11px] text-[#86EFAC] font-semibold mt-1">Zaloguj jako serwis →</span>
                  </button>
                ))}
              </div>
            </section>

            {/* Shared ADM Account with Password */}
            <section className="col-span-12 lg:col-span-4 bg-[#171A21] border border-[#343A48] rounded-lg p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <h2 className="text-sm font-bold text-[#FDE68A] flex items-center gap-2">
                    <Shield className="w-4 h-4" />
                    <span>ADM — Administrator</span>
                  </h2>
                  <span className="px-2 py-0.5 rounded bg-[#422B08] text-[#FDE68A] text-[10px] font-bold uppercase">
                    3 osoby · Wspólne
                  </span>
                </div>
                <p className="text-[11px] text-[#9BA6B8] leading-relaxed">
                  Konto administracji (Pn–Pt · 07:00–15:00): dodawanie nowych studentów i gości z UAM, akceptacja zamian w grafiku oraz konfiguracja pokoi.
                </p>
              </div>

              <form onSubmit={handleAdmLoginSubmit} className="flex flex-col gap-2.5">
                {admAuthStatus?.configured === false && (
                  <div className="p-2 rounded bg-[#422B08]/60 border border-[#F59E0B]/50 text-[11px] text-[#FDE68A]">
                    Pierwsza konfiguracja: utwórz hasło konta ADM (min. 6 znaków).
                  </div>
                )}

                <div>
                  <label className="block text-[11px] text-[#9BA6B8] mb-1">
                    {admAuthStatus?.configured === false ? 'Nowe hasło ADM' : 'Hasło konta ADM'}
                  </label>
                  <input
                    type="password"
                    required
                    value={admPasswordInput}
                    onChange={e => setAdmPasswordInput(e.target.value)}
                    placeholder="Wpisz hasło ADM..."
                    className="w-full bg-[#232730] border border-[#343A48] focus:border-[#F59E0B] outline-none rounded px-3 py-1.5 text-xs text-[#E6EDF3]"
                  />
                </div>

                {admAuthStatus?.configured === false && (
                  <div>
                    <label className="block text-[11px] text-[#9BA6B8] mb-1">Powtórz hasło ADM</label>
                    <input
                      type="password"
                      required
                      value={admConfirmInput}
                      onChange={e => setAdmConfirmInput(e.target.value)}
                      placeholder="Powtórz hasło ADM..."
                      className="w-full bg-[#232730] border border-[#343A48] focus:border-[#F59E0B] outline-none rounded px-3 py-1.5 text-xs text-[#E6EDF3]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] text-[#9BA6B8] mb-1">Podpis stanowiska</label>
                  <input
                    type="text"
                    value={admOperatorLabel}
                    onChange={e => setAdmOperatorLabel(e.target.value)}
                    className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-1.5 text-xs text-[#E6EDF3]"
                  />
                </div>

                {admAuthError && (
                  <p className="text-xs text-[#F87171] bg-[#691B1B]/40 border border-[#F87171]/40 rounded px-2.5 py-1">
                    {admAuthError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={admAuthLoading}
                  className="w-full py-2 rounded bg-[#F59E0B] text-[#111827] font-bold text-xs hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {admAuthLoading
                    ? 'Weryfikacja...'
                    : admAuthStatus?.configured === false
                    ? 'Ustaw hasło i zaloguj jako ADM'
                    : 'Zaloguj do konta ADM'}
                </button>
              </form>
            </section>

            {/* Dedicated Developer Login Card directly on the Login Screen */}
            <section className="col-span-12 bg-[#171A21] border border-[#A855F7]/50 rounded-lg p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#581C87] text-[#F3E8FF] text-[11px] font-mono font-bold uppercase">
                    <Code2 className="w-3.5 h-3.5" />
                    <span>Developer</span>
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-[#E9D5FF]">
                      {devAuthStatus?.configured === false
                        ? 'Developer — Pierwsza konfiguracja konta'
                        : 'Developer — Specjalny panel konfiguracji'}
                    </h2>
                    <p className="text-[11px] text-[#9BA6B8]">
                      {devAuthStatus?.configured === false
                        ? 'Utwórz jednorazowo login i hasło (min. 6 znaków), aby edytować nazwę i adres akademika, przyciski oraz kolory.'
                        : devAuthStatus?.mode === 'env' && devAuthStatus?.hasCustomUsername === false
                        ? 'Hasło ustawione w Secrets (DEV_PASSCODE). Wpisz dowolny login (np. developer) i hasło Developer.'
                        : 'Edycja nazwy i adresu akademika, etykiet przycisków oraz kolorów całej aplikacji.'}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-[#C084FC] px-2 py-0.5 rounded bg-[#291742] border border-[#A855F7]/40">
                  Pełny dostęp · Developer Studio
                </span>
              </div>

              <form onSubmit={handleDevLoginSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                <div className={devAuthStatus?.configured === false ? 'md:col-span-3' : 'md:col-span-4'}>
                  <label htmlFor="inline-dev-username" className="block text-[11px] text-[#9BA6B8] mb-1">
                    Login Developer
                  </label>
                  <input
                    id="inline-dev-username"
                    type="text"
                    required={devAuthStatus?.mode !== 'env' || devAuthStatus?.hasCustomUsername !== false}
                    value={devLoginUsername}
                    onChange={e => setDevLoginUsername(e.target.value)}
                    placeholder="np. developer"
                    className="w-full bg-[#232730] border border-[#343A48] focus:border-[#A855F7] outline-none rounded px-3 py-1.5 text-xs text-[#E6EDF3]"
                  />
                </div>

                <div className={devAuthStatus?.configured === false ? 'md:col-span-3' : 'md:col-span-5'}>
                  <label htmlFor="inline-dev-password" className="block text-[11px] text-[#9BA6B8] mb-1">
                    {devAuthStatus?.configured === false ? 'Nowe hasło Developer' : 'Hasło Developer'}
                  </label>
                  <div className="relative">
                    <input
                      id="inline-dev-password"
                      type={showDevPassword ? 'text' : 'password'}
                      required
                      value={devLoginPassword}
                      onChange={e => setDevLoginPassword(e.target.value)}
                      placeholder="Wpisz hasło Developer..."
                      className="w-full bg-[#232730] border border-[#343A48] focus:border-[#A855F7] outline-none rounded pl-3 pr-9 py-1.5 text-xs text-[#E6EDF3]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowDevPassword(prev => !prev)}
                      aria-label={showDevPassword ? 'Ukryj hasło Developer' : 'Pokaż hasło Developer'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                    >
                      {showDevPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {devAuthStatus?.configured === false && (
                  <div className="md:col-span-3">
                    <label htmlFor="inline-dev-confirm" className="block text-[11px] text-[#9BA6B8] mb-1">
                      Powtórz hasło Developer
                    </label>
                    <input
                      id="inline-dev-confirm"
                      type={showDevPassword ? 'text' : 'password'}
                      required
                      value={devLoginConfirm}
                      onChange={e => setDevLoginConfirm(e.target.value)}
                      placeholder="Powtórz hasło..."
                      className="w-full bg-[#232730] border border-[#343A48] focus:border-[#A855F7] outline-none rounded px-3 py-1.5 text-xs text-[#E6EDF3]"
                    />
                  </div>
                )}

                <div className="md:col-span-3">
                  <button
                    type="submit"
                    disabled={devAuthLoading}
                    className="w-full py-2 px-3 rounded bg-[#9333EA] hover:bg-[#7E22CE] text-white font-bold text-xs disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>
                      {devAuthLoading
                        ? 'Weryfikacja...'
                        : devAuthStatus?.configured === false
                        ? 'Utwórz i zaloguj (DEV)'
                        : 'Zaloguj jako Developer'}
                    </span>
                  </button>
                </div>
              </form>

              {devAuthError && !isDevLoginOpen && (
                <p className="text-xs text-[#F87171] bg-[#691B1B]/40 border border-[#F87171]/40 rounded px-3 py-1.5">
                  {devAuthError}
                </p>
              )}
            </section>
          </div>
        </div>

        {/* Special Developer Login Modal */}
        {isDevLoginOpen && (
          <div
            onClick={() => setIsDevLoginOpen(false)}
            className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="w-full max-w-md bg-[#171A21] border border-[#A855F7]/60 rounded-xl shadow-2xl p-6 flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#343A48]">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#581C87] text-[#F3E8FF] text-[10px] font-mono font-bold uppercase">
                    <Code2 className="w-3 h-3" />
                    <span>Developer Access</span>
                  </span>
                  <h2 className="text-base font-bold text-[#E6EDF3] mt-1">
                    {devAuthStatus?.configured === false
                      ? 'Pierwsza konfiguracja konta Developer'
                      : 'Logowanie Developer'}
                  </h2>
                  <p className="text-xs text-[#9BA6B8] mt-0.5">
                    Specjalny widok do edycji nazwy i adresu akademika, nazw przycisków oraz kolorów aplikacji.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDevLoginOpen(false)}
                  aria-label="Zamknij okno logowania Developer"
                  className="text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleDevLoginSubmit} className="flex flex-col gap-3">
                {devAuthStatus?.configured === false && (
                  <div className="p-2.5 rounded bg-[#291742] border border-[#A855F7]/50 text-xs text-[#E9D5FF]">
                    Ustaw jednorazowo login i hasło Developer (min. 6 znaków) lub zdefiniuj <code className="font-mono">DEV_USERNAME</code> i <code className="font-mono">DEV_PASSCODE</code> w Secrets.
                  </div>
                )}

                <div>
                  <label htmlFor="dev-login-username" className="block text-xs text-[#9BA6B8] mb-1">
                    Login Developer
                  </label>
                  <input
                    id="dev-login-username"
                    type="text"
                    required
                    autoFocus
                    value={devLoginUsername}
                    onChange={e => setDevLoginUsername(e.target.value)}
                    placeholder="np. developer"
                    className="w-full bg-[#232730] border border-[#343A48] focus:border-[#A855F7] outline-none rounded px-3 py-2 text-xs text-[#E6EDF3]"
                  />
                </div>

                <div>
                  <label htmlFor="dev-login-password" className="block text-xs text-[#9BA6B8] mb-1">
                    {devAuthStatus?.configured === false ? 'Nowe hasło Developer' : 'Hasło Developer'}
                  </label>
                  <input
                    id="dev-login-password"
                    type="password"
                    required
                    value={devLoginPassword}
                    onChange={e => setDevLoginPassword(e.target.value)}
                    placeholder="Wpisz hasło Developer..."
                    className="w-full bg-[#232730] border border-[#343A48] focus:border-[#A855F7] outline-none rounded px-3 py-2 text-xs text-[#E6EDF3]"
                  />
                </div>

                {devAuthStatus?.configured === false && (
                  <div>
                    <label htmlFor="dev-login-confirm" className="block text-xs text-[#9BA6B8] mb-1">
                      Powtórz hasło Developer
                    </label>
                    <input
                      id="dev-login-confirm"
                      type="password"
                      required
                      value={devLoginConfirm}
                      onChange={e => setDevLoginConfirm(e.target.value)}
                      placeholder="Powtórz hasło Developer..."
                      className="w-full bg-[#232730] border border-[#343A48] focus:border-[#A855F7] outline-none rounded px-3 py-2 text-xs text-[#E6EDF3]"
                    />
                  </div>
                )}

                {devAuthError && (
                  <p className="text-xs text-[#F87171] bg-[#691B1B]/40 border border-[#F87171]/40 rounded px-3 py-1.5">
                    {devAuthError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsDevLoginOpen(false)}
                    className="px-3 py-2 rounded bg-[#232730] border border-[#343A48] text-xs text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                  >
                    Anuluj
                  </button>
                  <button
                    type="submit"
                    disabled={devAuthLoading}
                    className="px-4 py-2 rounded bg-[#9333EA] hover:bg-[#7E22CE] text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
                  >
                    {devAuthLoading
                      ? 'Weryfikacja...'
                      : devAuthStatus?.configured === false
                      ? 'Utwórz konto Developer i zaloguj'
                      : 'Zaloguj jako Developer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-[#171A21] text-[#E6EDF3] font-sans h-screen overflow-hidden flex flex-col select-none">
      
      {/* Compact Top Ribbon fitted to monitor */}
      <header className="bg-[#171A21] border-b border-[#343A48] shrink-0 z-30">
        <div className="flex items-center justify-between px-4 py-2 border-b border-[#343A48] bg-[#232730]">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-[#66C0F4] text-[#0B1926] px-2.5 py-1 rounded font-bold text-sm tracking-wide">
              <Building2 className="w-4 h-4" />
              <span>{dormBadge}</span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <h1 className="font-bold text-sm sm:text-base text-[#E6EDF3]">{effectiveHeaderSubtitle}</h1>
              <span className="hidden md:inline text-xs text-[#9BA6B8]">· {effectiveDormAddress} · 24/7</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {isAdmin && pendingSwapsCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('shifts')}
                className="px-2.5 py-1 rounded bg-[#422B08] border border-[#F59E0B]/60 text-[#FDE68A] text-xs font-bold cursor-pointer animate-pulse"
              >
                Prośby o zamianę: {pendingSwapsCount}
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsAccountModalOpen(true)}
              className={`flex items-center gap-2 border rounded px-3 py-1.5 text-xs sm:text-sm transition-colors cursor-pointer ${
                isDeveloper
                  ? 'bg-[#291742] border-[#A855F7] hover:bg-[#3B1F63]'
                  : isAdmin
                  ? 'bg-[#323B76]/40 border-[#7986F7] hover:bg-[#323B76]/60'
                  : isTechnician
                  ? 'bg-[#143D28]/40 border-[#22C55E]/60 hover:bg-[#143D28]/60'
                  : 'bg-[#171A21] border-[#343A48] hover:border-[#66C0F4]/60'
              }`}
              title="Informacje o koncie i zmiana operatora"
            >
              {isDeveloper ? (
                <Code2 className="w-4 h-4 text-[#D8B4FE] shrink-0" />
              ) : isAdmin ? (
                <Shield className="w-4 h-4 text-[#FDE68A] shrink-0" />
              ) : isTechnician ? (
                <Wrench className="w-4 h-4 text-[#86EFAC] shrink-0" />
              ) : (
                <Users className="w-4 h-4 text-[#66C0F4] shrink-0" />
              )}
              <span className="font-semibold text-[#E6EDF3] whitespace-nowrap">{activeUserName}</span>
              <span className="hidden sm:inline text-[#9BA6B8] whitespace-nowrap">·</span>
              <span className="hidden sm:inline font-mono text-xs text-[#9BA6B8] tabular-nums whitespace-nowrap">{activeScheduleSummary}</span>
              <span className={`px-1.5 py-0.5 rounded text-[11px] font-bold uppercase whitespace-nowrap ${
                isDeveloper
                  ? 'bg-[#581C87] text-[#F3E8FF]'
                  : isAdmin
                  ? 'bg-[#422B08] text-[#FDE68A]'
                  : isTechnician
                  ? 'bg-[#143D28] text-[#86EFAC]'
                  : 'bg-[#232730] text-[#66C0F4]'
              }`}>
                {isDeveloper ? 'Developer' : isAdmin ? 'Admin' : isTechnician ? 'Technik' : 'Standard'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#232730] border border-[#343A48] text-[#9BA6B8] hover:text-[#E6EDF3] hover:border-[#66C0F4]/60 text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Wyloguj do ekranu wyboru konta"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{btnLabels.logout}</span>
            </button>

            <button
              onClick={() => {
                setModalType('fault');
                setModalError('');
                setFormRoom('N.2.06');
                setFormFaultIssue(FAULT_ISSUE_OPTIONS[0]);
                setFormFaultConsent('tak');
                setFormDetail('');
                setIsModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#66C0F4] text-[#0B1926] hover:opacity-90 font-bold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{btnLabels.reportFault}</span>
            </button>
          </div>
        </div>

        {/* Slim Status Ribbon */}
        <div className="flex items-center justify-between px-4 py-1 bg-[#171A21] text-xs font-mono">
          <span className="text-[#9BA6B8]">Miesiąc operacyjny: {formatMonthShortLabel(activeMonthKey)} · Pojemność: 400 miejsc</span>
          <div className="flex items-center gap-2.5">
            <span className="px-2 py-0.5 rounded bg-[#143D28] text-[#86EFAC] tabular-nums">{activeResidents.length} Mieszkańców</span>
            <span className="px-2 py-0.5 rounded bg-[#422B08] text-[#FDE68A] tabular-nums">{faults.filter(f => f.status !== 'wykonane').length} Aktywnych usterek</span>
          </div>
        </div>
      </header>

      {/* Main Layout: Left Channel Rail + Right Workspace (monitor-fitted) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        
        {/* Left Discord-Style Channel Rail */}
        <aside className="w-60 xl:w-64 2xl:w-72 shrink-0 bg-[#232730] border-r border-[#343A48] flex flex-col justify-between p-3 overflow-y-auto select-none">
          <nav aria-label="Kanały recepcji" className="flex flex-col gap-4">
            {isDeveloper && (
              <div>
                <p className="text-[11px] font-bold text-[#D8B4FE] uppercase px-2 mb-1">Developer</p>
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('dev-studio')}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors cursor-pointer ${
                      activeTab === 'dev-studio'
                        ? 'bg-[#581C87] text-[#F3E8FF] border border-[#A855F7] font-semibold'
                        : 'bg-[#291742]/60 text-[#E9D5FF] border border-[#A855F7]/30 hover:bg-[#3B1F63]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Code2 className="w-4 h-4 shrink-0 text-[#C084FC]" />
                      <span className="truncate">developer-studio</span>
                    </span>
                    <span className="text-[10px] bg-[#9333EA] text-white px-1.5 py-0.5 rounded font-mono font-bold">DEV</span>
                  </button>
                </div>
              </div>
            )}

            {/* Group 1 */}
            <div>
              <p className="text-[11px] font-bold text-[#9BA6B8] uppercase px-2 mb-1">Operacje i Mapa</p>
              <div className="flex flex-col gap-1">
                <button
                  onClick={() => setActiveTab('map')}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors ${activeTab === 'map' ? 'bg-[#323B76] text-[#E0E4FF] font-semibold' : 'text-[#9BA6B8] hover:bg-[#2B2F3A] hover:text-[#E6EDF3]'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Map className="w-4 h-4 shrink-0" />
                    <span className="truncate">{btnLabels.navMap}</span>
                  </span>
                  <span className="text-[11px] bg-[#171A21] px-1.5 py-0.5 rounded text-[#E6EDF3]">5P</span>
                </button>

                <button
                  onClick={() => setActiveTab('residents')}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors ${activeTab === 'residents' ? 'bg-[#323B76] text-[#E0E4FF] font-semibold' : 'text-[#9BA6B8] hover:bg-[#2B2F3A] hover:text-[#E6EDF3]'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Users className="w-4 h-4 shrink-0" />
                    <span className="truncate">{btnLabels.navResidents}</span>
                  </span>
                  <span className="font-mono text-xs tabular-nums">{residents.length}</span>
                </button>

                <button
                  onClick={() => setActiveTab('guests')}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors ${activeTab === 'guests' ? 'bg-[#323B76] text-[#E0E4FF] font-semibold' : 'text-[#9BA6B8] hover:bg-[#2B2F3A] hover:text-[#E6EDF3]'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span className="truncate">{btnLabels.navGuests}</span>
                  </span>
                  <span className="font-mono text-xs tabular-nums">{totalGuestsInBuilding}</span>
                </button>

                <button
                  onClick={() => setActiveTab('gym')}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors ${activeTab === 'gym' ? 'bg-[#323B76] text-[#E0E4FF] font-semibold' : 'text-[#9BA6B8] hover:bg-[#2B2F3A] hover:text-[#E6EDF3]'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Dumbbell className="w-4 h-4 shrink-0" />
                    <span className="truncate">{btnLabels.navGym}</span>
                  </span>
                  <span className="font-mono text-xs tabular-nums">
                    {issuedGymCardsCount}/{MAX_GYM_CARDS}
                  </span>
                </button>
              </div>
            </div>

            {/* Group 2 */}
            <div>
              <p className="text-[11px] font-bold text-[#9BA6B8] uppercase px-2 mb-1">Obiekt i Klucze</p>
              <div className="flex flex-col gap-1">
                <button
                  onClick={() => setActiveTab('faults')}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors ${activeTab === 'faults' ? 'bg-[#323B76] text-[#E0E4FF] font-semibold' : 'text-[#9BA6B8] hover:bg-[#2B2F3A] hover:text-[#E6EDF3]'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Wrench className="w-4 h-4 shrink-0" />
                    <span className="truncate">{btnLabels.navFaults}</span>
                  </span>
                  <span className="text-[11px] bg-[#691B1B] text-[#FECACA] px-1.5 py-0.5 rounded font-mono tabular-nums">{faults.filter(f => f.status !== 'wykonane').length}</span>
                </button>

                <button
                  onClick={() => setActiveTab('pitch')}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors ${activeTab === 'pitch' ? 'bg-[#323B76] text-[#E0E4FF] font-semibold' : 'text-[#9BA6B8] hover:bg-[#2B2F3A] hover:text-[#E6EDF3]'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Trophy className="w-4 h-4 shrink-0" />
                    <span className="truncate">{btnLabels.navPitch}</span>
                  </span>
                </button>

                <button
                  onClick={() => setActiveTab('lost-cards')}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors ${activeTab === 'lost-cards' ? 'bg-[#323B76] text-[#E0E4FF] font-semibold' : 'text-[#9BA6B8] hover:bg-[#2B2F3A] hover:text-[#E6EDF3]'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <CreditCard className="w-4 h-4 shrink-0" />
                    <span className="truncate">{btnLabels.navLostCards}</span>
                  </span>
                  <span className="font-mono text-xs tabular-nums">{lostCards.length}</span>
                </button>

                <button
                  onClick={() => setActiveTab('special-keys')}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors ${activeTab === 'special-keys' ? 'bg-[#323B76] text-[#E0E4FF] font-semibold' : 'text-[#9BA6B8] hover:bg-[#2B2F3A] hover:text-[#E6EDF3]'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span className="truncate">{btnLabels.navSpecialKeys}</span>
                  </span>
                </button>
              </div>
            </div>

            {/* Group 3 */}
            <div>
              <p className="text-[11px] font-bold text-[#9BA6B8] uppercase px-2 mb-1">Recepcja</p>
              <div className="flex flex-col gap-1">
                <button
                  onClick={() => setActiveTab('shifts')}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors ${activeTab === 'shifts' ? 'bg-[#323B76] text-[#E0E4FF] font-semibold' : 'text-[#9BA6B8] hover:bg-[#2B2F3A] hover:text-[#E6EDF3]'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Calendar className="w-4 h-4 shrink-0" />
                    <span className="truncate">{btnLabels.navShifts}</span>
                  </span>
                  {isAdmin && pendingSwapsCount > 0 ? (
                    <span className="text-[11px] bg-[#F59E0B] text-[#111827] px-1.5 py-0.5 rounded font-bold">{pendingSwapsCount}</span>
                  ) : isAdmin ? (
                    <span className="text-[11px] bg-[#422B08] text-[#FDE68A] px-1.5 py-0.5 rounded font-bold">ADM</span>
                  ) : null}
                </button>

                <button
                  onClick={() => setActiveTab('passwords')}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors ${activeTab === 'passwords' ? 'bg-[#323B76] text-[#E0E4FF] font-semibold' : 'text-[#9BA6B8] hover:bg-[#2B2F3A] hover:text-[#E6EDF3]'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span className="truncate">{btnLabels.navPasswords}</span>
                  </span>
                </button>

                <button
                  onClick={() => setActiveTab('handover')}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded text-left text-xs xl:text-sm transition-colors ${activeTab === 'handover' ? 'bg-[#323B76] text-[#E0E4FF] font-semibold' : 'text-[#9BA6B8] hover:bg-[#2B2F3A] hover:text-[#E6EDF3]'}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FileEdit className="w-4 h-4 shrink-0" />
                    <span className="truncate">{btnLabels.navHandover}</span>
                  </span>
                  <span className="text-[11px] bg-[#7986F7] text-[#0E1338] px-1.5 py-0.5 rounded font-bold">NOWE</span>
                </button>
              </div>
            </div>

          </nav>

          {/* Bottom Role-Aware Contact Phone Numbers Card */}
          <div className="mt-3 p-2.5 bg-[#171A21] border border-[#343A48] rounded text-xs flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 font-bold text-[#66C0F4] uppercase text-[11px]">
              <Phone className="w-3.5 h-3.5" />
              <span>{isAdmin ? 'Telefony: Recepcja' : 'Telefony: ADM i Zespół'}</span>
            </div>

            {isAdmin ? (
              <>
                <div className="border-b border-[#343A48] pb-1.5 flex flex-col gap-0.5">
                  {RECEPTION_DESK_NUMBERS.map(item => (
                    <div key={item.phone} className="flex items-center justify-between gap-1">
                      <span className="text-[#9BA6B8] truncate">{item.label.replace('Recepcja główna ', 'Stan. ')}</span>
                      <span className="font-mono text-[#E6EDF3] tabular-nums">{item.phone}</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col gap-0.5">
                  {receptionists.map(rec => (
                    <div key={rec.id} className="flex items-center justify-between gap-1">
                      <span className="text-[#E6EDF3] truncate">{rec.shortName}</span>
                      <span className="font-mono text-[#66C0F4] tabular-nums">{rec.phone.replace('+48 ', '')}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="border-b border-[#343A48] pb-1.5 flex flex-col gap-0.5">
                  {ADM_CONTACT_NUMBERS.map(item => (
                    <div key={item.phone} className="flex items-center justify-between gap-1">
                      <span className="text-[#9BA6B8] truncate">{item.label.replace('ADM ', '')}</span>
                      <span className="font-mono text-[#FDE68A] tabular-nums">{item.phone}</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col gap-0.5">
                  {receptionists
                    .filter(r => r.id !== loggedInRec.id)
                    .map(rec => (
                      <div key={rec.id} className="flex items-center justify-between gap-1">
                        <span className="text-[#E6EDF3] truncate">{rec.shortName}</span>
                        <span className="font-mono text-[#66C0F4] tabular-nums">{rec.phone.replace('+48 ', '')}</span>
                      </div>
                    ))}
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Main Workspace (full-height monitor-fitted) */}
        <main className="flex-1 min-h-0 p-4 xl:p-5 overflow-y-auto bg-[#1E2128] flex flex-col">

          {/* DEVELOPER STUDIO (Exclusive Special View for Developer Login) */}
          {activeTab === 'dev-studio' && isDeveloper && (
            <DeveloperStudio
              config={appConfig}
              onChange={setAppConfig}
              onSaveServer={handleSaveDevConfig}
              onResetDefaults={handleResetDevConfig}
              saving={devConfigSaving}
              saveNotice={devConfigNotice}
              devUsername={devUsername}
            />
          )}

          {/* TAB 1: BUILDING MAP (sized to fill ultrawide & standard monitors with zero void below) */}
          {activeTab === 'map' && (
            <div className="flex flex-col gap-3 flex-1 min-h-0 h-full">
              <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div>
                  <h2 className="text-lg xl:text-xl font-bold text-[#E6EDF3]">Interaktywna Mapa Budynku — {effectiveDormName}</h2>
                  <p className="text-xs xl:text-sm text-[#9BA6B8]">Kliknij dowolny pokój, aby sprawdzić mieszkańców, obłożenie (max 400 miejsc) i usterki.</p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1 bg-[#232730] p-1 rounded border border-[#343A48]">
                    <button
                      onClick={() => setMapViewMode('matrix')}
                      className={`px-3 py-1.5 rounded text-xs xl:text-sm font-semibold flex items-center gap-1.5 cursor-pointer ${mapViewMode === 'matrix' ? 'bg-[#323B76] text-[#E0E4FF] border border-[#7986F7]' : 'text-[#9BA6B8] hover:text-[#E6EDF3]'}`}
                    >
                      <Table className="w-4 h-4" />
                      <span>{btnLabels.mapViewPlan}</span>
                    </button>
                    <button
                      onClick={() => setMapViewMode('plan')}
                      className={`px-3 py-1.5 rounded text-xs xl:text-sm font-semibold flex items-center gap-1.5 cursor-pointer ${mapViewMode === 'plan' ? 'bg-[#323B76] text-[#E0E4FF] border border-[#7986F7]' : 'text-[#9BA6B8] hover:text-[#E6EDF3]'}`}
                    >
                      <Layers className="w-4 h-4" />
                      <span>{btnLabels.mapViewTable}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 bg-[#232730] p-1 rounded border border-[#343A48]">
                    {[1, 2, 3, 4, 5].map(fl => (
                      <button
                        key={fl}
                        onClick={() => {
                          setActiveFloor(fl);
                          setSelectedRoom(null);
                        }}
                        className={`px-2.5 py-1.5 rounded text-xs xl:text-sm font-semibold whitespace-nowrap cursor-pointer ${activeFloor === fl ? 'bg-[#323B76] text-[#E0E4FF] border border-[#7986F7]' : 'text-[#9BA6B8] hover:text-[#E6EDF3]'}`}
                      >
                        {fl === 1 ? 'Piętro +1 (Parter)' : `Piętro +${fl}`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-3 gap-3 shrink-0">
                <article className="bg-[#171A21] border border-[#343A48] rounded px-4 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#9BA6B8] uppercase">Obłożenie łóżek (bez gości)</p>
                    <p className="text-base xl:text-xl font-bold text-[#66C0F4] font-mono tabular-nums">
                      {bedStats.occupiedBeds} / {bedStats.totalBeds}
                    </p>
                  </div>
                  {activeFloor >= 2 && (
                    <span className="text-xs xl:text-sm text-[#9BA6B8] font-mono tabular-nums">
                      +{activeFloor}: {bedStats.floorOccupiedBeds}/{bedStats.floorTotalBeds}
                    </span>
                  )}
                </article>
                <article className="bg-[#171A21] border border-[#343A48] rounded px-4 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#9BA6B8] uppercase">Goście w budynku</p>
                    <p className="text-base xl:text-xl font-bold text-[#38BDF8] font-mono tabular-nums">{totalGuestsInBuilding} zgłoszonych</p>
                  </div>
                  <span className="text-xs text-[#9BA6B8]">Max 2/os.</span>
                </article>
                <article className="bg-[#171A21] border border-[#343A48] rounded px-4 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#9BA6B8] uppercase">Otwarte usterki</p>
                    <p className="text-base xl:text-xl font-bold text-[#F87171] font-mono tabular-nums">{faults.filter(f => f.status !== 'wykonane').length} aktywne</p>
                  </div>
                  <span className="text-xs text-[#9BA6B8]">Serwis</span>
                </article>
              </div>

              {/* Full-Height Monitor-Fitted Map Container */}
              <div className="flex-1 min-h-0 flex flex-col bg-[#171A21] border border-[#343A48] rounded-lg p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 pb-2 border-b border-[#343A48] shrink-0">
                    <span className="font-bold text-sm text-[#E6EDF3]">
                      {activeFloor === 1
                        ? 'Kondygnacja +1 — Parter / Ground floor'
                        : mapViewMode === 'matrix'
                        ? `Kondygnacja +${activeFloor} — Plan Przestrzenny + Pokoje (N · W · E · S)`
                        : `Kondygnacja +${activeFloor} — Tabela Pokoi Piętra (N · E · S · W)`}
                    </span>

                    {activeFloor === 1 ? (
                      <div className="flex flex-wrap items-center gap-4 text-xs text-[#9BA6B8]">
                        <span className="flex items-center gap-1.5">
                          <span className="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-b-[8px] border-b-[#EF4444] inline-block" />
                          Wejście / Entrance
                        </span>
                        <span>Kliknij strefę, aby otworzyć opis</span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#9BA6B8]">
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-[#232730] border border-[#343A48] inline-block"></span> Zajęty</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-[#143D28] border border-[#66C0F4]/60 inline-block"></span> Wolne łóżko</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-[#422B08] border border-[#F59E0B]/70 inline-block"></span> Nauka</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-[#DC2626] border border-[#EF4444] inline-block"></span> Wyłączony</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] inline-block"></span> Gość</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#EF4444] inline-block"></span> Usterka</span>
                      </div>
                    )}
                  </div>

                  {activeFloor === 1 ? (
                    <div className="flex-1 min-h-0 flex items-center justify-center bg-[#232730] border border-[#343A48] rounded-md p-3 overflow-hidden">
                      <svg
                        viewBox="0 0 820 530"
                        onClick={() => setSelectedRoom(null)}
                        className="w-full h-full max-w-full max-h-full select-none cursor-pointer"
                        role="img"
                        aria-label={`Kondygnacja +1 / Ground floor — ${effectiveDormName}`}
                      >
                        {/* Street label */}
                        <text x="455" y="28" textAnchor="middle" fill="#9BA6B8" fontSize="14" fontWeight="500">
                          {dormStreetOnly}
                        </text>

                        {/* Building Wing Labels */}
                        <text x="72" y="108" fill="#F87171" fontSize="14" fontWeight="700" letterSpacing="0.5">BUDYNEK N</text>
                        <text x="645" y="108" fill="#F87171" fontSize="14" fontWeight="700" letterSpacing="0.5">BUDYNEK E</text>
                        <text x="72" y="492" fill="#F87171" fontSize="14" fontWeight="700" letterSpacing="0.5">BUDYNEK W</text>
                        <text x="645" y="492" fill="#F87171" fontSize="14" fontWeight="700" letterSpacing="0.5">BUDYNEK S</text>

                        {/* Main Entrance label & arrows */}
                        <text x="462" y="54" textAnchor="middle" fill="#E6EDF3" fontSize="11" fontWeight="700">Wejście główne/</text>
                        <text x="462" y="68" textAnchor="middle" fill="#9BA6B8" fontSize="11">Main entrance</text>
                        <polygon points="454,78 470,78 462,92" fill="#EF4444" />
                        <polygon points="454,198 470,198 462,184" fill="#EF4444" />

                        {/* Shop top entrance arrow */}
                        <polygon points="574,56 590,56 582,70" fill="#EF4444" />

                        {/* Top Complex Architectural Outline (Budynek N + Main Hall + Budynek E) */}
                        <g stroke="#CBD5E1" strokeWidth="2" fill="#171A21">
                          <path d="M 192,86 L 236,86 L 236,92 L 268,92 L 268,86 L 344,86 L 344,92 L 412,92 L 412,175 L 296,175 L 296,282 L 192,282 Z" />
                          <line x1="234" y1="86" x2="234" y2="215" stroke="#475569" strokeWidth="1.5" />
                          <line x1="274" y1="142" x2="274" y2="215" stroke="#475569" strokeWidth="1.5" />
                          <line x1="234" y1="142" x2="296" y2="142" stroke="#475569" strokeWidth="1.5" />
                          <line x1="234" y1="184" x2="296" y2="184" stroke="#475569" strokeWidth="1.5" />
                          <line x1="192" y1="215" x2="296" y2="215" stroke="#475569" strokeWidth="1.5" />

                          <rect x="412" y="114" width="102" height="54" fill="#171A21" />

                          <rect x="514" y="86" width="96" height="196" fill="#171A21" />
                          <line x1="514" y1="138" x2="610" y2="138" stroke="#475569" strokeWidth="1.5" />
                          <line x1="566" y1="226" x2="610" y2="226" stroke="#475569" strokeWidth="1.5" />
                          <line x1="566" y1="254" x2="610" y2="254" stroke="#475569" strokeWidth="1.5" />
                          <line x1="566" y1="226" x2="566" y2="282" stroke="#475569" strokeWidth="1.5" />
                        </g>

                        {/* Interactive Zone: Śmietnik / Dumpster */}
                        <g
                          onClick={e => { e.stopPropagation(); handleSelectRoom('Śmietnik'); }}
                          className="cursor-pointer hover:opacity-90 transition-opacity"
                        >
                          <rect
                            x="196"
                            y="222"
                            width="46"
                            height="56"
                            fill="#525866"
                            stroke={selectedRoom === 'Śmietnik' ? '#7986F7' : '#CBD5E1'}
                            strokeWidth={selectedRoom === 'Śmietnik' ? 3 : 1.5}
                          />
                          <polygon points="211,304 227,304 219,290" fill="#EF4444" />
                          <text x="184" y="248" textAnchor="end" fill="#E6EDF3" fontSize="11" fontWeight="700">Śmietnik/</text>
                          <text x="184" y="262" textAnchor="end" fill="#9BA6B8" fontSize="11">Dumpster</text>
                        </g>

                        {/* Interactive Zone: Rowerownia / Bike room */}
                        <g
                          onClick={e => { e.stopPropagation(); handleSelectRoom('Rowerownia'); }}
                          className="cursor-pointer hover:opacity-90 transition-opacity"
                        >
                          <rect
                            x="246"
                            y="222"
                            width="46"
                            height="56"
                            fill="#0891B2"
                            stroke={selectedRoom === 'Rowerownia' ? '#7986F7' : '#CBD5E1'}
                            strokeWidth={selectedRoom === 'Rowerownia' ? 3 : 1.5}
                          />
                          <polygon points="261,304 277,304 269,290" fill="#EF4444" />
                          <text x="304" y="248" textAnchor="start" fill="#38BDF8" fontSize="11" fontWeight="700">Rowerownia/</text>
                          <text x="304" y="262" textAnchor="start" fill="#67E8F9" fontSize="11">Bike room</text>
                        </g>

                        {/* Interactive Zone: Administracja / Administration */}
                        <g
                          onClick={e => { e.stopPropagation(); handleSelectRoom('Administracja'); }}
                          className="cursor-pointer hover:opacity-90 transition-opacity"
                        >
                          <rect
                            x="298"
                            y="142"
                            width="110"
                            height="29"
                            fill="#1E3A8A"
                            stroke={selectedRoom === 'Administracja' ? '#7986F7' : '#60A5FA'}
                            strokeWidth={selectedRoom === 'Administracja' ? 3 : 1}
                          />
                          <text x="353" y="155" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">Administracja/</text>
                          <text x="353" y="166" textAnchor="middle" fill="#DBEAFE" fontSize="9.5">Administration</text>
                        </g>

                        {/* Interactive Zone: hol główny / main hall */}
                        <g
                          onClick={e => { e.stopPropagation(); handleSelectRoom('Hol główny'); }}
                          className="cursor-pointer hover:opacity-90 transition-opacity"
                        >
                          <rect
                            x="418"
                            y="122"
                            width="90"
                            height="38"
                            fill="#0284C7"
                            stroke={selectedRoom === 'Hol główny' || selectedRoom === 'Recepcja' ? '#7986F7' : '#7DD3FC'}
                            strokeWidth={selectedRoom === 'Hol główny' || selectedRoom === 'Recepcja' ? 3 : 1}
                          />
                          <text x="463" y="139" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">hol główny/</text>
                          <text x="463" y="152" textAnchor="middle" fill="#E0F2FE" fontSize="10">main hall</text>
                        </g>

                        {/* Interactive Zone: Sklep / shop */}
                        <g
                          onClick={e => { e.stopPropagation(); handleSelectRoom('Sklep'); }}
                          className="cursor-pointer hover:opacity-90 transition-opacity"
                        >
                          <rect
                            x="518"
                            y="90"
                            width="88"
                            height="45"
                            fill="#16A34A"
                            stroke={selectedRoom === 'Sklep' ? '#7986F7' : '#86EFAC'}
                            strokeWidth={selectedRoom === 'Sklep' ? 3 : 1}
                          />
                          <text x="562" y="115" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">
                            Sklep<tspan fontWeight="400">/shop</tspan>
                          </text>
                        </g>

                        {/* Interactive Zone: Windy & Klatka schodowa główna E */}
                        <g
                          onClick={e => { e.stopPropagation(); handleSelectRoom('Windy / Klatka E'); }}
                          className="cursor-pointer hover:opacity-90 transition-opacity"
                        >
                          <path
                            d="M 518,142 L 534,142 L 534,158 L 558,158 L 558,172 L 518,172 Z"
                            fill="#64748B"
                            stroke={selectedRoom === 'Windy / Klatka E' ? '#7986F7' : '#94A3B8'}
                            strokeWidth={selectedRoom === 'Windy / Klatka E' ? 2.5 : 1}
                          />
                          <rect x="536" y="143" width="18" height="12" fill="#DC2626" stroke="#FCA5A5" strokeWidth="1" />
                          <line x1="554" y1="149" x2="640" y2="149" stroke="#E6EDF3" strokeWidth="1.5" />
                          <line x1="558" y1="164" x2="640" y2="164" stroke="#E6EDF3" strokeWidth="1.5" />
                          <text x="646" y="152" fill="#F87171" fontSize="11" fontWeight="700">
                            Windy/<tspan fill="#FCA5A5" fontWeight="400">Elevators</tspan>
                          </text>
                          <text x="646" y="169" fill="#E6EDF3" fontSize="10.5" fontWeight="700">Klatka schodowa główna /</text>
                          <text x="646" y="182" fill="#E6EDF3" fontSize="10.5" fontWeight="700">ewakuacyjna budynku E</text>
                          <text x="646" y="195" fill="#9BA6B8" fontSize="10">building&apos;s emergency staircase</text>
                        </g>

                        {/* Interactive Zone: Budynek W — Siłownia / Gym */}
                        <g
                          onClick={e => { e.stopPropagation(); handleSelectRoom('Siłownia'); }}
                          className="cursor-pointer hover:opacity-90 transition-opacity"
                        >
                          <polygon points="210,352 226,352 218,366" fill="#EF4444" />
                          <rect
                            x="192"
                            y="376"
                            width="82"
                            height="116"
                            fill="#171A21"
                            stroke={selectedRoom === 'Siłownia' ? '#7986F7' : '#CBD5E1'}
                            strokeWidth={selectedRoom === 'Siłownia' ? 3 : 2}
                          />
                          <path
                            d="M 196,380 L 236,380 L 236,404 L 270,404 L 270,488 L 196,488 Z"
                            fill="#7E57C2"
                          />
                          <rect x="236" y="380" width="34" height="24" fill="#1E2128" stroke="#475569" strokeWidth="1" />
                          <text x="233" y="438" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">Siłownia/</text>
                          <text x="233" y="452" textAnchor="middle" fill="#EDE9FE" fontSize="11">Gym</text>
                        </g>

                        {/* Budynek S Outer Outline + Stairs */}
                        <g stroke="#CBD5E1" strokeWidth="2" fill="#171A21">
                          <path d="M 378,402 L 514,402 L 514,328 L 610,328 L 610,492 L 378,492 Z" />
                          <line x1="514" y1="364" x2="610" y2="364" stroke="#475569" strokeWidth="1.5" />
                          <line x1="546" y1="328" x2="546" y2="364" stroke="#475569" strokeWidth="1.5" />
                          <line x1="572" y1="328" x2="572" y2="364" stroke="#475569" strokeWidth="1.5" />
                          <line x1="590" y1="328" x2="590" y2="364" stroke="#475569" strokeWidth="1.5" />
                        </g>

                        {/* Interactive Zone: Radio Studio */}
                        <g
                          onClick={e => { e.stopPropagation(); handleSelectRoom(dormRadioName); }}
                          className="cursor-pointer hover:opacity-90 transition-opacity"
                        >
                          <polygon points="354,442 354,458 368,450" fill="#EF4444" />
                          <rect
                            x="382"
                            y="406"
                            width="112"
                            height="82"
                            fill="#D97706"
                            stroke={selectedRoom === dormRadioName ? '#7986F7' : '#FCD34D'}
                            strokeWidth={selectedRoom === dormRadioName ? 3 : 1}
                          />
                          <text x="438" y="432" textAnchor="middle" fill="#111827" fontSize="11.5" fontWeight="700">{dormRadioName}</text>
                        </g>

                        {/* Interactive Zone: Przedszkole / Kindergarten */}
                        <g
                          onClick={e => { e.stopPropagation(); handleSelectRoom('Przedszkole'); }}
                          className="cursor-pointer hover:opacity-90 transition-opacity"
                        >
                          <polygon points="634,442 634,458 620,450" fill="#EF4444" />
                          <path
                            d="M 518,368 L 606,368 L 606,488 L 444,488 L 444,444 L 518,444 Z"
                            fill="#FEF08A"
                            stroke={selectedRoom === 'Przedszkole' ? '#7986F7' : '#EAB308'}
                            strokeWidth={selectedRoom === 'Przedszkole' ? 3 : 1}
                          />
                          <rect x="494" y="406" width="38" height="32" fill="#171A21" stroke="#CBD5E1" strokeWidth="1.5" />
                          <text x="530" y="465" textAnchor="middle" fill="#111827" fontSize="11.5" fontWeight="700">Przedszkole/</text>
                          <text x="530" y="479" textAnchor="middle" fill="#374151" fontSize="11">Kindergarten</text>
                        </g>
                      </svg>
                    </div>
                  ) : mapViewMode === 'plan' ? (
                    (() => {
                      const wingBounds: Record<string, [number, number]> = {
                        N: [3, 18],
                        E: [4, 21],
                        S: [3, 20],
                        W: [3, 22]
                      };
                      const rowNums = ['03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22'];
                      const blueHighlightRooms = new Set(['S.3.03', 'S.3.04', 'S.3.05', 'S.3.06', 'S.3.09', 'S.3.13']);

                      return (
                        <div className="flex-1 min-h-0 overflow-auto bg-[#232730] border border-[#343A48] rounded-md flex flex-col">
                          <table className="w-full h-full border-collapse table-fixed text-xs xl:text-[13px] font-sans text-[#E6EDF3]">
                            <thead className="sticky top-0 z-10">
                              <tr className="bg-[#232730] border-b border-[#343A48] text-[#66C0F4]">
                                <th className="w-10 bg-[#171A21] border-r border-[#343A48] py-2 font-mono text-xs text-[#9BA6B8]">P</th>
                                <th className="w-14 bg-[#171A21] border-r border-[#343A48] py-2 font-mono text-xs text-[#9BA6B8]">Nr</th>
                                <th className="py-2 border-r border-[#343A48] text-center font-bold text-xs xl:text-sm uppercase">N (Północ)</th>
                                <th className="py-2 border-r border-[#343A48] text-center font-bold text-xs xl:text-sm uppercase">E (Wschód)</th>
                                <th className="py-2 border-r border-[#343A48] text-center font-bold text-xs xl:text-sm uppercase">S (Południe)</th>
                                <th className="py-2 text-center font-bold text-xs xl:text-sm uppercase">W (Zachód)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {rowNums.map((num, idx) => (
                                <tr key={num} className="border-b border-[#343A48]">
                                  {idx === 0 && (
                                    <td
                                      rowSpan={rowNums.length}
                                      onClick={() => setSelectedRoom(null)}
                                      className="w-10 bg-[#422B08]/70 border-r border-[#343A48] text-center font-bold text-sm text-[#FDE68A] align-middle select-none font-mono tabular-nums cursor-pointer"
                                    >
                                      {activeFloor}
                                    </td>
                                  )}
                                  <td
                                    onClick={() => setSelectedRoom(null)}
                                    className="w-14 px-1.5 py-0.5 bg-[#1E2128] border-r border-[#343A48] text-center font-mono text-xs font-semibold text-[#9BA6B8] tabular-nums cursor-pointer"
                                  >
                                    {activeFloor}.{num}
                                  </td>
                                  {(['N', 'E', 'S', 'W'] as const).map((wing, wIdx) => {
                                    const nNum = Number(num);
                                    const [minR, maxR] = wingBounds[wing];
                                    const borderR = wIdx < 3 ? 'border-r border-[#343A48]' : '';

                                    if (nNum < minR || nNum > maxR) {
                                      return (
                                        <td
                                          key={wing}
                                          onClick={() => setSelectedRoom(null)}
                                          className={`bg-[#14171D] ${borderR} p-0 cursor-pointer`}
                                        ></td>
                                      );
                                    }

                                    const roomId = `${wing}.${activeFloor}.${num}`;
                                    const occ = activeResidents.filter(r => r.room === roomId);
                                    const roomGuestInfo = guestsByRoom[roomId];
                                    const guestCount = roomGuestInfo?.total || 0;
                                    const hasFault = faults.some(f => f.room === roomId && f.status !== 'wykonane');
                                    const isDisabled = Boolean(disabledRooms[roomId]);
                                    const isSel = selectedRoom === roomId;
                                    const cap = getRoomCap(roomId);

                                    if (isDisabled) {
                                      return (
                                        <td
                                          key={wing}
                                          onClick={() => handleSelectRoom(roomId)}
                                          title={`${roomId} — Pokój wyłączony z użytkowania`}
                                          className={`bg-[#DC2626] ${borderR} px-1 py-0 cursor-pointer hover:brightness-110 ${isSel ? 'ring-2 ring-inset ring-white' : ''}`}
                                        >
                                          <div className="min-h-[24px]" aria-label={`${roomId} wyłączony`} />
                                        </td>
                                      );
                                    }

                                    const guestTitle = guestCount > 0
                                      ? `Goście w pokoju (${guestCount}/${roomGuestInfo?.max || cap * 2}): ${roomGuestInfo?.residents.map(res => `${res.name}: ${res.count}/2`).join(', ')}`
                                      : '';
                                    const statusDots = (guestCount > 0 || hasFault) ? (
                                      <span
                                        title={[guestTitle, hasFault ? 'Zgłoszona usterka' : ''].filter(Boolean).join(' · ')}
                                        className="absolute top-1 left-1 flex items-center gap-1 pointer-events-none z-10"
                                      >
                                        {guestCount > 0 && (
                                          <span className="w-2 h-2 rounded-full bg-[#38BDF8] shadow-[0_0_5px_#38BDF8]" />
                                        )}
                                        {hasFault && (
                                          <span className="w-2 h-2 rounded-full bg-[#EF4444] shadow-[0_0_5px_#EF4444]" />
                                        )}
                                      </span>
                                    ) : null;

                                    if ((wing === 'N' && num === '05') || (wing === 'E' && num === '04')) {
                                      return (
                                        <td
                                          key={wing}
                                          onClick={() => handleSelectRoom(roomId)}
                                          className={`relative ${borderR} bg-[#422B08] text-[#FDE68A] text-center px-2 py-1 cursor-pointer hover:opacity-90 ${isSel ? 'ring-2 ring-inset ring-[#7986F7]' : ''}`}
                                        >
                                          {statusDots}
                                          <span className="font-bold text-xs tracking-wide">POKÓJ NAUKI</span>
                                        </td>
                                      );
                                    }

                                    if (wing === 'E' && num === '07' && occ.length === 0 && !roomCapacityOverrides[roomId]) {
                                      return (
                                        <td
                                          key={wing}
                                          onClick={() => handleSelectRoom(roomId)}
                                          className={`relative ${borderR} bg-[#323B76]/80 text-[#E0E4FF] text-center px-2 py-1 cursor-pointer hover:opacity-90 ${isSel ? 'ring-2 ring-inset ring-[#7986F7]' : ''}`}
                                        >
                                          {statusDots}
                                          <span className="font-semibold text-xs">rezerwa gościnne (1-os.)</span>
                                        </td>
                                      );
                                    }

                                    if (activeFloor === 3 && wing === 'S' && (num === '14' || num === '15') && occ.length === 0) {
                                      return (
                                        <td
                                          key={wing}
                                          onClick={() => handleSelectRoom(roomId)}
                                          className={`relative ${borderR} bg-[#232730] text-[#E6EDF3] text-center px-2 py-1 cursor-pointer hover:bg-[#2B2F3A] ${isSel ? 'ring-2 ring-inset ring-[#7986F7]' : ''}`}
                                        >
                                          {statusDots}
                                          <span className="font-bold text-xs">kanclerz (1-os.)</span>
                                        </td>
                                      );
                                    }

                                    const isReserved = blueHighlightRooms.has(roomId);

                                    if (cap === 2) {
                                      const bed1Name = occ[0]?.name || '';
                                      const bed2Name = occ[1]?.name || '';

                                      const bed1Style = occ[0]
                                        ? isReserved
                                          ? 'bg-[#323B76]/75 text-[#E0E4FF] font-semibold'
                                          : 'bg-[#171A21] text-[#E6EDF3] font-semibold'
                                        : 'bg-[#143D28]/70 text-[#86EFAC]';

                                      let bed2Style = occ[1]
                                        ? isReserved
                                          ? 'bg-[#323B76]/75 text-[#E0E4FF] font-semibold'
                                          : 'bg-[#171A21] text-[#E6EDF3] font-semibold'
                                        : 'bg-[#143D28]/70 text-[#86EFAC]';

                                      if (roomId === 'W.3.11' && !occ[1]) bed2Style = 'bg-[#3B2866] text-[#EDE9FE]';
                                      if (roomId === 'E.3.15' && !occ[1]) bed2Style = 'bg-[#323B76]/85 text-[#E0E4FF]';

                                      return (
                                        <td
                                          key={wing}
                                          onClick={() => handleSelectRoom(roomId)}
                                          className={`relative p-0 ${borderR} cursor-pointer align-middle h-full ${isSel ? 'ring-2 ring-inset ring-[#7986F7]' : ''}`}
                                        >
                                          {statusDots}
                                          <div className="flex flex-col h-full">
                                            <div className={`flex-1 flex items-center px-2 py-0.5 text-[11px] xl:text-xs leading-tight truncate ${(guestCount > 0 || hasFault) ? 'pl-5' : ''} ${bed1Style}`}>
                                              {bed1Name || 'Wolne łóżko 1'}
                                            </div>
                                            <div className={`flex-1 flex items-center px-2 py-0.5 text-[11px] xl:text-xs leading-tight border-t border-[#343A48] truncate ${bed2Style}`}>
                                              {bed2Name || 'Wolne łóżko 2'}
                                            </div>
                                          </div>
                                        </td>
                                      );
                                    }

                                    const singleStyle = occ[0]
                                      ? isReserved
                                        ? 'bg-[#323B76]/75 text-[#E0E4FF] font-semibold'
                                        : 'bg-[#171A21] text-[#E6EDF3] font-semibold'
                                      : 'bg-[#143D28]/70 text-[#86EFAC]';

                                    return (
                                      <td
                                        key={wing}
                                        onClick={() => handleSelectRoom(roomId)}
                                        className={`relative px-2 py-1 ${borderR} text-center cursor-pointer hover:opacity-90 ${singleStyle} ${isSel ? 'ring-2 ring-inset ring-[#7986F7]' : ''}`}
                                      >
                                        {statusDots}
                                        <div className={`text-xs xl:text-[13px] leading-tight truncate ${(guestCount > 0 || hasFault) ? 'pl-4' : ''}`}>
                                          {occ[0]?.name || 'Wolny (1-os.)'}
                                        </div>
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()
                  ) : (
                    (() => {
                      const renderPlanTile = (wing: string, numStr: string, extraLabel = '', inline = false) => {
                        const roomId = `${wing}.${activeFloor}.${numStr}`;
                        const occ = activeResidents.filter(r => r.room === roomId);
                        const roomGuestInfo = guestsByRoom[roomId];
                        const guestCount = roomGuestInfo?.total || 0;
                        const cap = getRoomCap(roomId);
                        const isSel = roomId === selectedRoom;
                        const hasFault = faults.some(f => f.room === roomId && f.status !== 'wykonane');
                        const isDisabled = Boolean(disabledRooms[roomId]);

                        if (isDisabled) {
                          return (
                            <button
                              key={roomId}
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleSelectRoom(roomId);
                              }}
                              title={`${roomId} — Pokój wyłączony z użytkowania`}
                              className={`relative px-1.5 py-0.5 rounded border bg-[#DC2626] border-[#EF4444] min-w-0 overflow-hidden cursor-pointer hover:brightness-110 h-full ${inline ? 'min-h-[24px]' : 'min-h-[34px]'} ${isSel ? 'ring-2 ring-white' : ''}`}
                              aria-label={`${roomId} wyłączony`}
                            />
                          );
                        }

                        let cls = 'bg-[#143D28]/75 border-[#66C0F4]/50 text-[#86EFAC]';
                        if ((wing === 'N' && numStr === '05') || (wing === 'E' && numStr === '04')) {
                          cls = 'bg-[#422B08] text-[#FDE68A] border-[#F59E0B]/60';
                        } else if (occ.length >= cap) {
                          cls = 'bg-[#232730] text-[#E6EDF3] border-[#343A48]';
                        } else if (occ.length > 0) {
                          cls = 'bg-[#323B76]/75 text-[#E0E4FF] border-[#7986F7]';
                        }

                        const occNames = occ.map(o => {
                          const parts = o.name.split(' ');
                          return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : o.name;
                        });
                        const sub = extraLabel
                          ? extraLabel
                          : occNames.length > 0
                          ? occNames.join(', ')
                          : `${cap}-os · wolny`;
                        const tooltipParts = [roomId, `${occ.length}/${cap}`];
                        if (occ.length > 0) tooltipParts.push(occ.map(o => o.name).join(', '));
                        if (guestCount > 0) tooltipParts.push(`Goście: ${guestCount}/${roomGuestInfo?.max || cap * 2}`);
                        if (hasFault) tooltipParts.push('Usterka');

                        const inlineDots = (guestCount > 0 || hasFault) ? (
                          <span className="inline-flex items-center gap-1 shrink-0">
                            {guestCount > 0 && (
                              <span className="w-2 h-2 rounded-full bg-[#38BDF8] shadow-[0_0_4px_#38BDF8]" />
                            )}
                            {hasFault && (
                              <span className="w-2 h-2 rounded-full bg-[#EF4444] shadow-[0_0_4px_#EF4444]" />
                            )}
                          </span>
                        ) : null;

                        if (inline) {
                          return (
                            <button
                              key={roomId}
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleSelectRoom(roomId);
                              }}
                              title={tooltipParts.join(' · ')}
                              className={`px-2 py-0.5 rounded border text-left flex items-center justify-between gap-2 hover:opacity-90 transition-opacity min-w-0 min-h-0 h-full overflow-hidden cursor-pointer ${cls} ${isSel ? 'ring-2 ring-[#7986F7]' : ''}`}
                            >
                              <span className="flex items-center gap-2 min-w-0 flex-1">
                                <span className="font-mono text-[11px] xl:text-xs font-bold tabular-nums shrink-0">{roomId}</span>
                                <span className="text-[11px] xl:text-xs font-medium opacity-95 truncate">{sub}</span>
                              </span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                {inlineDots}
                                <span className="font-mono text-[10px] xl:text-[11px] opacity-80 tabular-nums">{occ.length}/{cap}</span>
                              </span>
                            </button>
                          );
                        }

                        return (
                          <button
                            key={roomId}
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              handleSelectRoom(roomId);
                            }}
                            title={tooltipParts.join(' · ')}
                            className={`px-2 py-1 rounded border text-left flex flex-col justify-center gap-0.5 hover:opacity-90 transition-opacity min-w-0 overflow-hidden cursor-pointer ${cls} ${isSel ? 'ring-2 ring-[#7986F7]' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-mono text-[11px] xl:text-xs font-bold tabular-nums tracking-tight truncate">{roomId}</span>
                              <span className="flex items-center gap-1 shrink-0">
                                {inlineDots}
                                <span className="font-mono text-[10px] opacity-80 tabular-nums">{occ.length}/{cap}</span>
                              </span>
                            </div>
                            <div className="text-[10px] xl:text-[11px] font-medium opacity-95 truncate leading-tight">
                              {sub}
                            </div>
                          </button>
                        );
                      };

                      const facilityBox = (label: string, spanCls = '') => (
                        <div
                          onClick={e => {
                            e.stopPropagation();
                            setSelectedRoom(null);
                          }}
                          className={`px-2 py-1 rounded border border-[#343A48] bg-[#2B2F3A] text-center text-[11px] xl:text-xs font-semibold leading-tight text-[#9BA6B8] flex items-center justify-center min-w-0 cursor-pointer ${spanCls}`}
                        >
                          {label}
                        </div>
                      );

                      return (
                        <div
                          onClick={() => setSelectedRoom(null)}
                          className="flex-1 min-h-0 overflow-auto bg-[#232730] border border-[#343A48] rounded-md p-2 flex flex-col"
                        >
                          <div className="grid grid-cols-12 grid-rows-[auto_minmax(320px,1fr)_auto] gap-2 flex-1 min-h-[560px]">
                            {/* Top-Left: BUDYNEK N (Horizontal) */}
                            <div className="col-span-8 bg-[#171A21] border border-[#343A48] rounded p-2 min-w-0 flex flex-col justify-center">
                              <p className="text-xs font-bold text-[#66C0F4] uppercase mb-1">Budynek N (Północ)</p>
                              <div className="grid grid-cols-9 gap-1 mb-1">
                                {renderPlanTile('N', '05', 'Nauka')}
                                {['06', '07', '08', '09', '10', '11', '12', '13'].map(n => renderPlanTile('N', n))}
                              </div>
                              <div className="grid grid-cols-9 gap-1">
                                {renderPlanTile('N', '04')}
                                {renderPlanTile('N', '03')}
                                {facilityBox('Schody', 'col-span-2')}
                                {['18', '17', '16', '15', '14'].map(n => renderPlanTile('N', n))}
                              </div>
                            </div>

                            {/* Top-Right: Budynek E · Pralnia */}
                            <div className="col-span-4 bg-[#171A21] border border-[#343A48] rounded p-2 min-w-0 flex flex-col justify-center">
                              <p className="text-xs font-bold text-[#66C0F4] uppercase mb-1 truncate">Budynek E · Pralnia</p>
                              <div className="grid grid-cols-2 gap-1 mb-1">
                                {facilityBox('Pralnia')}
                                {renderPlanTile('E', '04', 'Nauka', true)}
                              </div>
                              <div className="grid grid-cols-2 gap-1">
                                <div className="flex flex-col gap-1 justify-between">
                                  {facilityBox('Winda', 'flex-1')}
                                  {facilityBox('Schody', 'flex-1')}
                                </div>
                                <div className="flex flex-col gap-1">
                                  {renderPlanTile('E', '05', '', true)}
                                  {renderPlanTile('E', '06', '', true)}
                                  {renderPlanTile('E', '07', activeFloor === 2 ? '' : 'Gośc.', true)}
                                </div>
                              </div>
                            </div>

                            {/* Middle-Left: BUDYNEK W (Vertical — single-row inline tiles so 11 rows fit cleanly with zero overlap) */}
                            <div className="col-span-4 bg-[#171A21] border border-[#343A48] rounded p-2 flex flex-col gap-1 min-w-0 min-h-0 overflow-hidden">
                              <p className="text-xs font-bold text-[#66C0F4] uppercase shrink-0">Budynek W (Zachód)</p>
                              {facilityBox('Kuchnia', 'shrink-0')}
                              <div className="grid grid-cols-2 gap-1 flex-1 min-h-0">
                                <div className="grid grid-rows-11 gap-0.5 min-h-0 h-full">
                                  {['15', '14', '13', '12', '11', '10', '09', '08', '07', '06', '05'].map(n => renderPlanTile('W', n, '', true))}
                                </div>
                                <div className="grid grid-rows-10 gap-0.5 min-h-0 h-full">
                                  {['16', '17', '18', '19', '20', '21', '22'].map(n => renderPlanTile('W', n, '', true))}
                                  {facilityBox('Schody')}
                                  {renderPlanTile('W', '04', '', true)}
                                  {renderPlanTile('W', '03', '', true)}
                                </div>
                              </div>
                            </div>

                            {/* Middle Courtyard */}
                            <div
                              onClick={e => {
                                e.stopPropagation();
                                setSelectedRoom(null);
                              }}
                              className="col-span-4 flex flex-col items-center justify-center rounded border border-dashed border-[#343A48] hover:border-[#66C0F4]/50 bg-[#2B2F3A]/30 p-4 text-center min-w-0 cursor-pointer transition-colors"
                            >
                              <RotateCcw className="w-6 h-6 text-[#9BA6B8] mb-2" />
                              <p className="text-sm xl:text-base font-bold text-[#E6EDF3]">Dziedziniec {effectiveDormName}</p>
                              <p className="text-xs xl:text-sm text-[#9BA6B8] mt-1">
                                Piętro +{activeFloor} · {bedStats.floorOccupiedBeds}/{bedStats.floorTotalBeds} łóżek
                              </p>
                              <p className="text-xs text-[#66C0F4] mt-1">
                                {selectedRoom ? 'Kliknij tutaj, aby zamknąć okno' : 'Kliknij dowolny pokój, aby otworzyć szczegóły'}
                              </p>
                            </div>

                            {/* Middle-Right: BUDYNEK E (Vertical — inline single-row tiles) */}
                            <div className="col-span-4 bg-[#171A21] border border-[#343A48] rounded p-2 flex flex-col gap-1 min-w-0 min-h-0 overflow-hidden">
                              <p className="text-xs font-bold text-[#66C0F4] uppercase shrink-0">Budynek E (Wschód)</p>
                              <div className="grid grid-cols-2 gap-1 flex-1 min-h-0">
                                <div className="grid grid-rows-7 gap-1 min-h-0 h-full">
                                  {['21', '20', '19', '18', '17', '16', '15'].map(n => renderPlanTile('E', n, '', true))}
                                </div>
                                <div className="grid grid-rows-7 gap-1 min-h-0 h-full">
                                  {['08', '09', '10', '11', '12', '13', '14'].map(n => renderPlanTile('E', n, '', true))}
                                </div>
                              </div>
                              {facilityBox('Kuchnia', 'shrink-0')}
                            </div>

                            {/* Bottom: BUDYNEK S (Horizontal) */}
                            <div className="col-span-12 bg-[#171A21] border border-[#343A48] rounded p-2 min-w-0 flex flex-col justify-center">
                              <p className="text-xs font-bold text-[#66C0F4] uppercase mb-1">Budynek S (Południe)</p>
                              <div className="grid grid-cols-10 gap-1 mb-1">
                                {['15', '16', '17', '18', '19', '20'].map(n => renderPlanTile('S', n))}
                                {facilityBox('Schody', 'col-span-2')}
                                {renderPlanTile('S', '03')}
                                {renderPlanTile('S', '04')}
                              </div>
                              <div className="grid grid-cols-10 gap-1">
                                {['14', '13', '12', '11', '10', '09', '08', '07', '06', '05'].map(n => renderPlanTile('S', n))}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()
                  )}
                </div>

                {/* Room / Zone Popup Modal (map stays full width) */}
                {selectedRoom && (
                  <div
                    onClick={() => setSelectedRoom(null)}
                    className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
                  >
                    <article
                      onClick={e => e.stopPropagation()}
                      className="bg-[#171A21] border border-[#343A48] rounded-xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto p-6"
                    >
                      {(() => {
                        const roomOcc = activeResidents.filter(r => r.room === selectedRoom);
                        const roomGuestInfo = guestsByRoom[selectedRoom.toUpperCase()];
                        const cap = selectedRoom.includes('.') ? getRoomCap(selectedRoom) : 1;
                        const parts = selectedRoom.split('.');
                        const bCode = parts[0] || selectedRoom;
                        const isGroundZone = !selectedRoom.includes('.') || activeFloor === 1;
                        const isStudy = !isGroundZone && isStudyRoom(selectedRoom);
                        const isDisabled = !isGroundZone && Boolean(disabledRooms[selectedRoom]);
                        const typeDesc = isGroundZone
                          ? 'Strefa wspólna (Parter)'
                          : isDisabled
                          ? 'Pokój wyłączony z użytkowania (ADM)'
                          : isStudy
                          ? 'Pokój nauki (strefa cicha)'
                          : selectedRoom.endsWith('.07') && bCode === 'E'
                          ? (activeFloor === 2 && cap === 1 ? 'Pokój 1-os. dostosowany (1 łóżko)' : cap === 2 ? 'Pokój 2-osobowy (2 łóżka)' : 'Rezerwa gościnna')
                          : cap === 2
                          ? 'Pokój 2-osobowy (2 łóżka)'
                          : 'Pokój 1-osobowy (1 łóżko)';

                        const groundZoneDetails: Record<string, { wing: string; subtitle: string; note: string }> = {
                          'Śmietnik': { wing: 'Budynek N · Parter', subtitle: 'Śmietnik / Dumpster', note: 'Dostęp od strony południowo-zachodniej (brama zewnętrzna).' },
                          'Rowerownia': { wing: 'Budynek N · Parter', subtitle: 'Rowerownia / Bike room', note: `Otwierana kartą mieszkańca ${effectiveDormName} (zakodowaną w Salto).` },
                          'Administracja': { wing: 'Budynek N · Parter', subtitle: 'Administracja / Administration', note: 'Godziny przyjęć: Pn–Pt 07:00–15:00 · Kierownik i obsługa kwaterunku.' },
                          'Hol główny': { wing: 'Budynek N/E · Parter', subtitle: 'Hol główny / Main hall & Recepcja 24/7', note: `Wejście główne od ${dormStreetOnly} · Dyżur recepcji całodobowy.` },
                          'Recepcja': { wing: 'Budynek N/E · Parter', subtitle: 'Hol główny / Main hall & Recepcja 24/7', note: `Wejście główne od ${dormStreetOnly} · Dyżur recepcji całodobowy.` },
                          'Sklep': { wing: 'Budynek E · Parter', subtitle: 'Sklep / Shop', note: 'Osobne wejście od strony północno-wschodniej.' },
                          'Windy / Klatka E': { wing: 'Budynek E · Parter', subtitle: 'Windy / Elevators & Klatka ewakuacyjna', note: 'Główny pion komunikacyjny budynku E (windy i klatka ewakuacyjna).' },
                          'Siłownia': { wing: 'Budynek W · Parter', subtitle: `Siłownia / Gym ${effectiveDormName}`, note: 'Klucz/karta siłowni wydawana w recepcji na podstawie listy mieszkańców.' },
                          [dormRadioName]: { wing: 'Budynek S · Parter', subtitle: `Studio ${dormRadioName}`, note: 'Wejście od strony zachodniej · Klucze w ewidencji specjalnej recepcji.' },
                          'Przedszkole': { wing: 'Budynek S · Parter', subtitle: 'Przedszkole / Kindergarten', note: 'Osobne wejście od wschodu · Strefa wydzielona z ruchu akademika.' }
                        };
                        const groundMeta = groundZoneDetails[selectedRoom];

                        return (
                          <>
                            <header className="pb-4 mb-4 border-b border-[#343A48] flex items-start justify-between gap-2">
                              <div>
                                <p className="text-xs text-[#66C0F4] font-bold uppercase">
                                  {groundMeta ? groundMeta.wing : isGroundZone ? 'Strefa parteru' : `Budynek ${bCode} · Piętro +${parts[1] || activeFloor}`}
                                </p>
                                <h3 className="text-xl font-bold font-mono text-[#E6EDF3] tabular-nums">{selectedRoom}</h3>
                                <p className="text-xs text-[#9BA6B8]">{groundMeta ? groundMeta.subtitle : typeDesc}</p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2 py-1 rounded text-xs font-semibold tabular-nums whitespace-nowrap ${
                                    isDisabled
                                      ? 'bg-[#DC2626] text-white'
                                      : roomOcc.length > 0
                                      ? 'bg-[#143D28] text-[#86EFAC]'
                                      : 'bg-[#232730] text-[#9BA6B8]'
                                  }`}
                                >
                                  {isGroundZone
                                    ? 'Strefa +1'
                                    : isDisabled
                                    ? 'Wyłączony'
                                    : `${roomOcc.length}/${cap} ${roomOcc.length > 0 ? 'Zajęte' : 'Wolne'}`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSelectedRoom(null)}
                                  className="p-1.5 rounded text-[#9BA6B8] hover:text-[#E6EDF3] hover:bg-[#232730] cursor-pointer"
                                  title="Zamknij okno"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            </header>

                            <div className="flex flex-col gap-4">
                              {isGroundZone ? (
                                <div>
                                  <h4 className="text-xs font-bold text-[#9BA6B8] uppercase mb-1">Informacje o strefie</h4>
                                  <div className="p-2.5 rounded bg-[#232730] border border-[#343A48] text-xs text-[#E6EDF3]">
                                    {groundMeta?.note || 'Pomieszczenie lub strefa wspólna na kondygnacji +1.'}
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div className="flex items-center justify-between mb-1.5">
                                    <h4 className="text-xs font-bold text-[#9BA6B8] uppercase">
                                      Mieszkańcy i goście (max 2 gości / osobę)
                                    </h4>
                                    {isAdmin && !isDisabled && !isStudy && roomOcc.length < cap && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const rTarget = selectedRoom;
                                          setSelectedRoom(null);
                                          setModalType('resident');
                                          setModalError('');
                                          setFormRoom(rTarget);
                                          setFormDetail('');
                                          setFormExtra('Polska');
                                          setIsModalOpen(true);
                                        }}
                                        className="px-2.5 py-1 rounded bg-[#66C0F4] text-[#0B1926] font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                                      >
                                        <UserPlus className="w-3 h-3" />
                                        <span>Zamelduj tutaj (ADM)</span>
                                      </button>
                                    )}
                                  </div>
                                  <div className="flex flex-col gap-2.5">
                                    {roomOcc.length > 0 ? (
                                      roomOcc.map(m => {
                                        const gCount = residentGuests[m.id] || 0;
                                        const mNights = guestNights.filter(n => n.residentId === m.id);
                                        const mMonthNightsCount = mNights.filter(n => n.monthKey === activeMonthKey).length;
                                        const nextNightPrice = getGuestNightPriceForResident(m.id, m.room, activeMonthKey).pricePln;
                                        const mHasGymCard = gymSessions.some(s => s.personId === m.id && !s.returnedDate);
                                        return (
                                          <div key={m.id} className="p-3 rounded bg-[#232730] border border-[#343A48] flex flex-col gap-2.5">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <div>
                                                <p className="font-bold text-sm text-[#E6EDF3]">{m.name}</p>
                                                <p className="text-xs text-[#9BA6B8]">
                                                  {m.ethnicity} · Karta: <span className="font-mono text-[#66C0F4]">{m.card}</span> · {mHasGymCard ? 'Wydana karta siłowni' : 'W pudełku'}
                                                </p>
                                              </div>
                                              <div className="flex items-center gap-2">
                                                <div className="flex items-center gap-1 bg-[#171A21] border border-[#343A48] rounded px-2 py-1">
                                                  <span className="w-2 h-2 rounded-full bg-[#38BDF8]" />
                                                  <span className="text-[11px] text-[#9BA6B8] mr-1">Goście:</span>
                                                  <button
                                                    type="button"
                                                    onClick={() => adjustResidentGuestCount(m.id, -1)}
                                                    disabled={gCount <= 0}
                                                    className="p-0.5 rounded bg-[#232730] text-[#E6EDF3] disabled:opacity-30 cursor-pointer"
                                                  >
                                                    <Minus className="w-3 h-3" />
                                                  </button>
                                                  <span className="font-mono text-xs font-bold text-[#38BDF8] w-7 text-center tabular-nums">
                                                    {gCount}/2
                                                  </span>
                                                  <button
                                                    type="button"
                                                    onClick={() => adjustResidentGuestCount(m.id, 1)}
                                                    disabled={gCount >= 2}
                                                    className="p-0.5 rounded bg-[#232730] text-[#E6EDF3] disabled:opacity-30 cursor-pointer"
                                                  >
                                                    <Plus className="w-3 h-3" />
                                                  </button>
                                                </div>
                                                <button
                                                  type="button"
                                                  disabled={!mHasGymCard && issuedGymCardsCount >= MAX_GYM_CARDS}
                                                  onClick={() =>
                                                    handleToggleGymCard(
                                                      { id: m.id, name: m.name, roomOrRole: m.room },
                                                      mHasGymCard ? 'return' : 'issue'
                                                    )
                                                  }
                                                  className="px-2 py-1 rounded bg-[#323B76] text-[#E0E4FF] text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                                                  title="Wydaj lub zwróć kartę siłowni"
                                                >
                                                  {mHasGymCard ? 'Zwrot siłowni' : 'Wydaj siłownię'}
                                                </button>
                                              </div>
                                            </div>

                                            {/* Overnight Stays (23:00–06:00): Red unpaid -> click to Green paid */}
                                            <div className="pt-2 border-t border-[#343A48]/80 flex flex-col gap-1.5">
                                              <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="text-[11px] text-[#9BA6B8] flex items-center gap-1">
                                                  <Moon className="w-3 h-3 text-[#66C0F4]" />
                                                  <span>
                                                    Noclegi (23:00–06:00) · dni w mies.: {mMonthNightsCount}/7 (kolejny: <strong className="text-[#E6EDF3]">{nextNightPrice} zł</strong>)
                                                  </span>
                                                </span>
                                                <div className="flex items-center gap-1">
                                                  <select
                                                    value={guestNightGuestCountInput}
                                                    onChange={e => setGuestNightGuestCountInput(e.target.value === '2' ? 2 : 1)}
                                                    className="bg-[#171A21] border border-[#343A48] rounded px-1.5 py-0.5 text-[11px] text-[#E6EDF3]"
                                                    title="2 gości = pobiera 2 dni z puli 7 tańszych noclegów"
                                                  >
                                                    <option value={1}>1 gość (1 dzień)</option>
                                                    <option value={2}>2 gości (2 dni)</option>
                                                  </select>
                                                  <input
                                                    type="date"
                                                    value={guestNightDateInput}
                                                    onChange={e => setGuestNightDateInput(e.target.value)}
                                                    className="bg-[#171A21] border border-[#343A48] rounded px-1.5 py-0.5 text-[11px] font-mono text-[#E6EDF3]"
                                                  />
                                                  <button
                                                    type="button"
                                                    onClick={() => addGuestNightStay(m, guestNightDateInput, guestNightGuestCountInput)}
                                                    className="px-2 py-0.5 rounded bg-[#323B76] text-[#E0E4FF] border border-[#7986F7] text-[11px] font-semibold cursor-pointer"
                                                  >
                                                    + Nocleg
                                                  </button>
                                                </div>
                                              </div>

                                              {mNights.length > 0 ? (
                                                renderCondensedGuestNights(mNights, true)
                                              ) : (
                                                <p className="text-[11px] text-[#9BA6B8]">Brak zarejestrowanych noclegów gości (23:00–06:00).</p>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      })
                                    ) : (
                                      <p className="text-xs text-[#9BA6B8]">
                                        {isDisabled ? 'Pokój wyłączony z użytkowania (brak możliwości meldunku).' : 'Brak przypisanych mieszkańców (pokój wolny).'}
                                      </p>
                                    )}
                                  </div>
                                  {roomOcc.length > 0 && (
                                    <p className="text-[11px] text-[#38BDF8] mt-1.5 font-mono">
                                      Łącznie gości w pokoju: {roomGuestInfo?.total || 0} / {roomGuestInfo?.max || cap * 2} max
                                    </p>
                                  )}
                                </div>
                              )}

                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <h4 className="text-xs font-bold text-[#9BA6B8] uppercase">Usterki i notatki</h4>
                                  {!isGroundZone && !isDisabled && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const rTarget = selectedRoom;
                                        setSelectedRoom(null);
                                        setModalType('fault');
                                        setModalError('');
                                        setFormRoom(rTarget);
                                        setFormFaultIssue(FAULT_ISSUE_OPTIONS[0]);
                                        setFormFaultConsent('tak');
                                        setFormDetail('');
                                        setIsModalOpen(true);
                                      }}
                                      className="text-[11px] text-[#66C0F4] hover:underline cursor-pointer"
                                    >
                                      + Zgłoś usterkę tutaj
                                    </button>
                                  )}
                                </div>
                                <div className="p-2.5 rounded bg-[#232730] border border-[#343A48] text-xs text-[#9BA6B8] flex flex-col gap-1">
                                  {sortedFaults.filter(f => f.room === selectedRoom && f.status !== 'wykonane').length > 0 ? (
                                    sortedFaults.filter(f => f.room === selectedRoom && f.status !== 'wykonane').map(f => (
                                      <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => {
                                          setSelectedRoom(null);
                                          setActiveTab('faults');
                                          setSelectedFaultId(f.id);
                                          setFaultCommentDraft('');
                                          setIsEditingFaultDesc(false);
                                          setFaultDescDraft(f.desc);
                                        }}
                                        className="text-left text-[#F87171] hover:underline cursor-pointer"
                                      >
                                        [{f.date}] {f.desc} (Zgoda: {f.consent})
                                      </button>
                                    ))
                                  ) : (
                                    <p>Brak aktywnych usterek dla tego miejsca.</p>
                                  )}
                                </div>
                              </div>

                              {/* Room Configuration — visible ONLY to ADM (hidden from Receptionists) */}
                              {isAdmin && !isGroundZone && !isStudy && (
                                <div className="pt-4 border-t border-[#343A48] flex flex-col gap-3">
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-[#E6EDF3] flex items-center gap-1.5">
                                      <Shield className="w-4 h-4 text-[#FDE68A]" />
                                      <span>Konfiguracja pokoju (ADM)</span>
                                    </span>
                                    <button
                                      onClick={() => setIsBossMode(!isBossMode)}
                                      className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${isBossMode ? 'bg-[#7986F7] text-[#0E1338]' : 'bg-[#232730] text-[#7986F7] border border-[#343A48]'}`}
                                    >
                                      {isBossMode ? 'Zablokuj' : 'Odblokuj edycję'}
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <button
                                      disabled={!isBossMode || roomOcc.length > 1}
                                      onClick={() => {
                                        setRoomCapacityOverrides(prev => ({ ...prev, [selectedRoom]: 1 }));
                                        setResidents(prev =>
                                          prev.map(r =>
                                            r.room === selectedRoom && r.status !== 'Wymeldowany'
                                              ? { ...r, card: selectedRoom, type: 'Pokój 1-osobowy' }
                                              : r
                                          )
                                        );
                                      }}
                                      className={`p-1.5 rounded text-xs font-semibold border ${cap === 1 ? 'bg-[#323B76] text-[#E0E4FF] border-[#7986F7]' : 'bg-[#232730] text-[#9BA6B8] border-[#343A48]'} ${!isBossMode || roomOcc.length > 1 ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                      title={roomOcc.length > 1 ? 'Najpierw wymelduj lub przenieś drugiego lokatora' : 'Ustaw jako 1-os.'}
                                    >
                                      1-osobowy (1 łóżko)
                                    </button>
                                    <button
                                      disabled={!isBossMode}
                                      onClick={() => {
                                        setRoomCapacityOverrides(prev => ({ ...prev, [selectedRoom]: 2 }));
                                        setResidents(prev =>
                                          prev.map(r =>
                                            r.room === selectedRoom && r.status !== 'Wymeldowany'
                                              ? { ...r, card: `${selectedRoom}_1`, type: 'Pokój 2-osobowy' }
                                              : r
                                          )
                                        );
                                      }}
                                      className={`p-1.5 rounded text-xs font-semibold border ${cap === 2 ? 'bg-[#323B76] text-[#E0E4FF] border-[#7986F7]' : 'bg-[#232730] text-[#9BA6B8] border-[#343A48]'} ${!isBossMode ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                                    >
                                      2-osobowy (2 łóżka)
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={!isBossMode}
                                    onClick={() =>
                                      setDisabledRooms(prev => ({
                                        ...prev,
                                        [selectedRoom]: !prev[selectedRoom]
                                      }))
                                    }
                                    className={`w-full py-2 rounded text-xs font-bold flex items-center justify-center gap-1.5 border cursor-pointer disabled:opacity-50 ${
                                      isDisabled
                                        ? 'bg-[#143D28] text-[#86EFAC] border-[#22C55E]/40'
                                        : 'bg-[#DC2626] text-white border-[#EF4444]'
                                    }`}
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>
                                      {isDisabled
                                        ? 'Przywróć pokój do użytkowania'
                                        : 'Wyłącz pokój z użytkowania (czerwony)'}
                                    </span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </>
                        );
                      })()}
                    </article>
                  </div>
                )}
            </div>
          )}

          {/* TAB 2: RESIDENTS ROSTER */}
          {activeTab === 'residents' && (() => {
            const q = residentSearchQuery.trim().toLowerCase();
            const filteredSortedResidents = residents
              .filter(r => activeWingFilter === 'ALL' || r.wing === activeWingFilter)
              .filter(r => {
                if (!q) return true;
                return (
                  r.name.toLowerCase().includes(q) ||
                  r.room.toLowerCase().includes(q) ||
                  r.card.toLowerCase().includes(q) ||
                  r.ethnicity.toLowerCase().includes(q)
                );
              })
              .slice()
              .sort((a, b) => {
                if (residentSortBy === 'room-asc') return a.room.localeCompare(b.room);
                if (residentSortBy === 'room-desc') return b.room.localeCompare(a.room);
                if (residentSortBy === 'name-asc') return a.name.localeCompare(b.name, 'pl');
                if (residentSortBy === 'name-desc') return b.name.localeCompare(a.name, 'pl');
                return a.status.localeCompare(b.status, 'pl');
              });

            const clickedResident = selectedResidentId
              ? residents.find(r => r.id === selectedResidentId) || null
              : null;

            return (
              <div className="flex flex-col gap-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-[#E6EDF3]">Lista Mieszkańców, Kolejka Przyjazdów i Zamelduj</h2>
                    <p className="text-sm text-[#9BA6B8]">
                      Kliknij wybranego studenta, aby otworzyć okno szczegółów. Wysyłanie pełnej listy studentów i zamiana pokoi dostępne są wyłącznie dla ADM.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {isAdmin && (
                      <label className="px-3 py-1.5 rounded bg-[#323B76] text-[#E0E4FF] border border-[#7986F7] font-semibold text-xs flex items-center gap-1.5 hover:opacity-90 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{photoUploadLoading ? 'Analizuję zdjęcie...' : 'Wyślij listę ze zdjęcia (ADM)'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          disabled={photoUploadLoading}
                          onChange={e => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file || !isAdmin || !admToken) return;
                            setPhotoUploadError('');
                            setPhotoUploadLoading(true);
                            const reader = new FileReader();
                            reader.onload = async () => {
                              try {
                                const resultStr = typeof reader.result === 'string' ? reader.result : '';
                                const base64 = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
                                const res = await fetch('/api/residents/parse-photo', {
                                  method: 'POST',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    Authorization: `Bearer ${admToken}`
                                  },
                                  body: JSON.stringify({ imageBase64: base64, mimeType: file.type || 'image/jpeg' })
                                });
                                const data = await res.json();
                                if (!res.ok) {
                                  setPhotoUploadError(data.error || 'Nie udało się odczytać listy ze zdjęcia.');
                                  return;
                                }
                                const drafts: PhotoAssignmentDraft[] = (data.assignments || []).map((a: { room?: string; roomType?: string; students?: string[]; nationality?: string }, idx: number) => ({
                                  id: `draft_${Date.now()}_${idx}`,
                                  room: String(a.room || '').trim().toUpperCase(),
                                  roomType: a.roomType === '2-os' ? '2-os' : '1-os',
                                  students: Array.isArray(a.students) ? a.students.map(s => String(s).trim()).filter(Boolean) : [],
                                  nationality: String(a.nationality || 'Polska').trim() || 'Polska'
                                }));
                                if (drafts.length === 0) {
                                  setPhotoUploadError('Nie znaleziono przypisań pokoi na przesłanym zdjęciu.');
                                } else {
                                  setPhotoImportDrafts(drafts);
                                }
                              } catch {
                                setPhotoUploadError('Błąd połączenia z serwerem podczas analizy zdjęcia.');
                              } finally {
                                setPhotoUploadLoading(false);
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                    )}

                    {isAdmin && (
                      <button
                        onClick={() => {
                          const firstFree = allAvailableRooms[0]?.room || 'N.2.09';
                          setModalType('resident');
                          setModalError('');
                          setFormRoom(firstFree);
                          setFormDetail('');
                          setFormExtra('Polska');
                          setIsModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded bg-[#66C0F4] text-[#0B1926] font-semibold text-xs flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Zamelduj mieszkańca (ADM)</span>
                      </button>
                    )}
                  </div>
                </div>

                {(residentActionNotice || photoUploadError) && (
                  <div className={`px-4 py-2.5 rounded border text-xs flex items-center justify-between gap-2 ${
                    photoUploadError
                      ? 'bg-[#691B1B]/40 border-[#EF4444]/50 text-[#FECACA]'
                      : 'bg-[#171A21] border-[#66C0F4]/60 text-[#E6EDF3]'
                  }`}>
                    <span className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-[#66C0F4] shrink-0" />
                      <span>{photoUploadError || residentActionNotice}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => { setResidentActionNotice(''); setPhotoUploadError(''); }}
                      className="text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Arrivals Queue — Only ADM adds new students; Reception only accepts/confirms arrival */}
                <div className="bg-[#171A21] border border-[#343A48] rounded-lg p-4 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#E6EDF3] flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-[#86EFAC]" />
                        <span>Przyjazdy — Automatycznie przydzielone pokoje ({waitingQueue.length})</span>
                      </h3>
                      <p className="text-xs text-[#9BA6B8]">
                        {isAdmin
                          ? 'ADM dodaje nowych studentów z przypisanym pokojem. Recepcja potwierdza przybycie przyciskiem „Zamelduj”.'
                          : 'Nowych studentów dodaje wyłącznie ADM. Recepcja potwierdza przybycie i melduje studenta.'}
                      </p>
                    </div>

                    {isAdmin && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={newQueueName}
                          onChange={e => setNewQueueName(e.target.value)}
                          placeholder="Imię i nazwisko przyjeżdżającego..."
                          className="bg-[#232730] border border-[#343A48] rounded px-2.5 py-1 text-xs text-[#E6EDF3] w-52"
                        />
                        <input
                          type="text"
                          value={newQueueEthnicity}
                          onChange={e => setNewQueueEthnicity(e.target.value)}
                          placeholder="Kraj"
                          className="bg-[#232730] border border-[#343A48] rounded px-2 py-1 text-xs text-[#E6EDF3] w-24"
                        />
                        <select
                          value={newQueueAssignedRoom || allAvailableRooms[0]?.room || ''}
                          onChange={e => setNewQueueAssignedRoom(e.target.value)}
                          className="bg-[#232730] border border-[#343A48] rounded px-2 py-1 text-xs font-mono text-[#66C0F4]"
                          title="Automatycznie przydzielony pokój"
                        >
                          {allAvailableRooms.map(opt => (
                            <option key={opt.room} value={opt.room}>
                              {opt.room} ({opt.cap === 1 ? '1-os.' : '2-os.'})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (!newQueueName.trim()) return;
                            const autoRoom = (newQueueAssignedRoom || allAvailableRooms[0]?.room || '').trim().toUpperCase();
                            if (!autoRoom) return;
                            setWaitingQueue(prev => [
                              ...prev,
                              {
                                id: 'wq_' + Math.random().toString(36).substring(2, 8),
                                name: newQueueName.trim(),
                                ethnicity: newQueueEthnicity.trim() || 'Polska',
                                assignedRoom: autoRoom,
                                arrivalNote: 'Przydział automatyczny (ADM)'
                              }
                            ]);
                            setNewQueueName('');
                          }}
                          className="px-2.5 py-1 rounded bg-[#323B76] border border-[#7986F7] text-xs font-semibold text-[#E0E4FF] cursor-pointer"
                        >
                          + Dodaj do przyjazdów (ADM)
                        </button>
                      </div>
                    )}
                  </div>

                  {waitingQueue.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {waitingQueue.map((wq, qIdx) => {
                        const roomCheck = canAssignToRoom(wq.assignedRoom, 1);
                        return (
                          <div key={wq.id} className="p-2.5 rounded bg-[#232730] border border-[#343A48] flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-[#E6EDF3]">
                                #{qIdx + 1} · {wq.name}
                              </p>
                              <p className="text-[11px] text-[#9BA6B8]">
                                Pokój: <span className="font-mono font-bold text-[#66C0F4]">{wq.assignedRoom}</span> · {wq.ethnicity} · {wq.arrivalNote}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={!roomCheck.ok}
                              onClick={() => handleAssignFromQueue(wq)}
                              title={roomCheck.ok ? `Zamelduj do ${wq.assignedRoom}` : roomCheck.reason}
                              className="px-2.5 py-1 rounded bg-[#143D28] border border-[#22C55E]/40 text-[#86EFAC] text-xs font-bold hover:opacity-90 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                            >
                              Zamelduj
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Search, Sort & Wing Filter Bar at Top of Student List */}
                <div className="bg-[#171A21] border border-[#343A48] rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
                    <div className="relative flex-1 max-w-sm min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-[#9BA6B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={residentSearchQuery}
                        onChange={e => setResidentSearchQuery(e.target.value)}
                        placeholder="Szukaj studenta, pokoju, karty lub kraju..."
                        className="w-full bg-[#232730] border border-[#343A48] rounded pl-8 pr-7 py-1.5 text-xs text-[#E6EDF3] placeholder-[#9BA6B8]"
                      />
                      {residentSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setResidentSearchQuery('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 bg-[#232730] border border-[#343A48] rounded px-2.5 py-1">
                      <ArrowUpDown className="w-3.5 h-3.5 text-[#66C0F4]" />
                      <span className="text-[11px] text-[#9BA6B8]">Sortuj:</span>
                      <select
                        value={residentSortBy}
                        onChange={e => setResidentSortBy(e.target.value as typeof residentSortBy)}
                        className="bg-transparent text-xs text-[#E6EDF3] focus:outline-none cursor-pointer"
                      >
                        <option value="room-asc" className="bg-[#232730]">Pokój (A–Z)</option>
                        <option value="room-desc" className="bg-[#232730]">Pokój (Z–A)</option>
                        <option value="name-asc" className="bg-[#232730]">Nazwisko / Imię (A–Z)</option>
                        <option value="name-desc" className="bg-[#232730]">Nazwisko / Imię (Z–A)</option>
                        <option value="status" className="bg-[#232730]">Status</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 bg-[#232730] p-1 rounded border border-[#343A48]">
                    {['ALL', 'N', 'E', 'W', 'S'].map(wing => (
                      <button
                        key={wing}
                        onClick={() => setActiveWingFilter(wing)}
                        className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${activeWingFilter === wing ? 'bg-[#323B76] text-[#E0E4FF] border border-[#7986F7]' : 'text-[#9BA6B8] hover:text-[#E6EDF3]'}`}
                      >
                        {wing === 'ALL' ? 'Wszystkie' : `Skrzydło ${wing}`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Roster Table (full width; student details appear ONLY as a pop-up when clicked) */}
                <div className="bg-[#171A21] border border-[#343A48] rounded-lg overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-[#232730] border-b border-[#343A48] text-[#9BA6B8]">
                        <th className="w-12 px-3 py-2.5 border-r border-[#343A48] text-center font-mono">#</th>
                        <th className="px-4 py-2.5 border-r border-[#343A48] font-mono">Pokój</th>
                        <th className="px-4 py-2.5 border-r border-[#343A48]">Student</th>
                        <th className="px-4 py-2.5 border-r border-[#343A48]">Narodowość</th>
                        <th className="px-4 py-2.5 border-r border-[#343A48]">Karta pokoju</th>
                        <th className="px-4 py-2.5 border-r border-[#343A48]">Goście / Noclegi</th>
                        <th className="px-4 py-2.5 border-r border-[#343A48]">Karta siłowni</th>
                        <th className="px-4 py-2.5">Status / Przywrócenie (24h)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#343A48]">
                      {filteredSortedResidents.map((r, i) => {
                        const isSelected = r.id === selectedResidentId;
                        const gCount = residentGuests[r.id] || 0;
                        const unpaidNights = guestNights.filter(n => n.residentId === r.id && !n.paid).length;
                        const hasGym = gymSessions.some(s => s.personId === r.id && !s.returnedDate);
                        const remainingMs = r.checkedOutAt ? Math.max(0, ONE_DAY_MS - (nowTick - r.checkedOutAt)) : 0;
                        const remHours = Math.floor(remainingMs / 3600000);
                        const remMins = Math.floor((remainingMs % 3600000) / 60000);
                        return (
                          <tr
                            key={r.id}
                            onClick={() => setSelectedResidentId(r.id)}
                            className={`cursor-pointer transition-colors ${isSelected ? 'bg-[#323B76]/40' : 'hover:bg-[#232730]'}`}
                          >
                            <td className="px-3 py-2 border-r border-[#343A48] text-center font-mono text-[#9BA6B8] tabular-nums">{i + 1}</td>
                            <td className="px-4 py-2 border-r border-[#343A48] font-mono text-[#66C0F4] font-semibold tabular-nums">{r.room}</td>
                            <td className="px-4 py-2 border-r border-[#343A48] font-medium text-[#E6EDF3]">{r.name}</td>
                            <td className="px-4 py-2 border-r border-[#343A48] text-[#9BA6B8]">{r.ethnicity}</td>
                            <td className="px-4 py-2 border-r border-[#343A48] font-mono text-xs">{r.card}</td>
                            <td className="px-4 py-2 border-r border-[#343A48] font-mono text-xs">
                              {r.status !== 'Wymeldowany' ? (
                                <div className="flex items-center gap-2">
                                  <span className={gCount > 0 ? 'text-[#38BDF8] font-bold' : 'text-[#9BA6B8]'}>{gCount}/2</span>
                                  {unpaidNights > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-[#691B1B] text-[#FECACA] text-[10px] font-bold">
                                      {unpaidNights} nieopł.
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[#9BA6B8]">—</span>
                              )}
                            </td>
                            <td className="px-4 py-2 border-r border-[#343A48] text-xs text-[#9BA6B8]">
                              {hasGym ? 'Wydana karta siłowni' : 'W pudełku'}
                            </td>
                            <td className="px-4 py-2">
                              {r.status === 'Wymeldowany' ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#691B1B] text-[#FECACA]">
                                    Wymeldowany · {remHours}h {remMins}m
                                  </span>
                                  <button
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation();
                                      handleRestoreResident(r);
                                    }}
                                    className="px-2 py-0.5 rounded bg-[#143D28] text-[#86EFAC] border border-[#22C55E]/40 text-[11px] font-semibold hover:opacity-90 cursor-pointer"
                                  >
                                    Przywróć
                                  </button>
                                </div>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#143D28] text-[#86EFAC]">
                                  {r.status}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredSortedResidents.length === 0 && (
                        <tr>
                          <td colSpan={8} className="px-4 py-8 text-center text-xs text-[#9BA6B8]">
                            Brak studentów spełniających kryteria wyszukiwania.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Student Detail Popup Modal (hidden until a specific student is clicked) */}
                {clickedResident && (() => {
                  const resNights = guestNights.filter(n => n.residentId === clickedResident.id);
                  const monthCount = resNights.filter(n => n.monthKey === activeMonthKey).length;
                  const nextPrice = getGuestNightPriceForResident(clickedResident.id, clickedResident.room, activeMonthKey).pricePln;
                  const hasGym = gymSessions.some(s => s.personId === clickedResident.id && !s.returnedDate);
                  const gCount = residentGuests[clickedResident.id] || 0;
                  return (
                    <div
                      onClick={() => setSelectedResidentId(null)}
                      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
                    >
                      <article
                        onClick={e => e.stopPropagation()}
                        className="bg-[#171A21] border border-[#343A48] rounded-xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto p-6 flex flex-col gap-4"
                      >
                        <header className="pb-4 border-b border-[#343A48] flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="px-3 py-1.5 bg-[#323B76] text-[#E0E4FF] font-mono font-bold rounded text-sm tabular-nums">
                              {clickedResident.room}
                            </span>
                            <div>
                              <h3 className="font-bold text-lg text-[#E6EDF3]">{clickedResident.name}</h3>
                              <p className="text-xs text-[#9BA6B8]">
                                {clickedResident.type} · {clickedResident.ethnicity} · Karta: <span className="font-mono text-[#66C0F4]">{clickedResident.card}</span>
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedResidentId(null)}
                            className="p-1.5 rounded text-[#9BA6B8] hover:text-[#E6EDF3] hover:bg-[#232730] cursor-pointer"
                            title="Zamknij okno"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </header>

                        {clickedResident.status !== 'Wymeldowany' ? (
                          <>
                            {/* Guest Counter & Gym Action */}
                            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded bg-[#232730] border border-[#343A48]">
                              <div className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-[#38BDF8]" />
                                <span className="text-xs text-[#9BA6B8] mr-1">Goście w pokoju:</span>
                                <button
                                  type="button"
                                  onClick={() => adjustResidentGuestCount(clickedResident.id, -1)}
                                  disabled={gCount <= 0}
                                  className="p-1 rounded bg-[#171A21] text-[#E6EDF3] disabled:opacity-30 cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="font-mono text-xs font-bold text-[#38BDF8] w-8 text-center tabular-nums">
                                  {gCount}/2
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustResidentGuestCount(clickedResident.id, 1)}
                                  disabled={gCount >= 2}
                                  className="p-1 rounded bg-[#171A21] text-[#E6EDF3] disabled:opacity-30 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>

                              <button
                                type="button"
                                disabled={!hasGym && issuedGymCardsCount >= MAX_GYM_CARDS}
                                onClick={() =>
                                  handleToggleGymCard(
                                    { id: clickedResident.id, name: clickedResident.name, roomOrRole: clickedResident.room },
                                    hasGym ? 'return' : 'issue'
                                  )
                                }
                                className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                                  hasGym
                                    ? 'bg-[#143D28] text-[#86EFAC] border border-[#22C55E]/40'
                                    : 'bg-[#323B76] text-[#E0E4FF] border border-[#7986F7]'
                                }`}
                              >
                                <Dumbbell className="w-3.5 h-3.5" />
                                <span>{hasGym ? 'Zwróć kartę siłowni' : 'Wydaj kartę siłowni'}</span>
                              </button>
                            </div>

                            {/* Overnight Stays (23:00–06:00) */}
                            <div className="p-3 rounded bg-[#232730] border border-[#343A48] flex flex-col gap-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="text-xs font-bold text-[#E6EDF3] flex items-center gap-1.5">
                                    <Moon className="w-3.5 h-3.5 text-[#66C0F4]" />
                                    <span>Noclegi gości (23:00–06:00)</span>
                                  </p>
                                  <p className="text-[11px] text-[#9BA6B8]">
                                    Wykorzystano dni w mies.: {monthCount}/7 · Kolejny nocleg: <strong className="text-[#E6EDF3]">{nextPrice} zł</strong> (1–7: 40 zł · 8+: 70 zł 2-os. / 100 zł 1-os.)
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <select
                                    value={guestNightGuestCountInput}
                                    onChange={e => setGuestNightGuestCountInput(e.target.value === '2' ? 2 : 1)}
                                    className="bg-[#171A21] border border-[#343A48] rounded px-2 py-1 text-xs text-[#E6EDF3]"
                                    title="2 gości zabiera 2 dni z puli 7 tańszych noclegów"
                                  >
                                    <option value={1}>1 gość (1 dzień)</option>
                                    <option value={2}>2 gości (2 dni z puli)</option>
                                  </select>
                                  <input
                                    type="date"
                                    value={guestNightDateInput}
                                    onChange={e => setGuestNightDateInput(e.target.value)}
                                    className="bg-[#171A21] border border-[#343A48] rounded px-2 py-1 text-xs font-mono text-[#E6EDF3]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => addGuestNightStay(clickedResident, guestNightDateInput, guestNightGuestCountInput)}
                                    className="px-2.5 py-1 rounded bg-[#323B76] text-[#E0E4FF] border border-[#7986F7] text-xs font-semibold cursor-pointer"
                                  >
                                    + Nocleg
                                  </button>
                                </div>
                              </div>

                              {resNights.length > 0 ? (
                                renderCondensedGuestNights(resNights, false)
                              ) : (
                                <p className="text-xs text-[#9BA6B8]">Brak zarejestrowanych noclegów gości.</p>
                              )}
                            </div>

                            {/* Actions Footer */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#343A48]">
                              {isAdmin ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const otherStudent = activeResidents.find(x => x.id !== clickedResident.id);
                                    setModalError('');
                                    setMoveTargetModal({
                                      residentId: clickedResident.id,
                                      mode: 'swap',
                                      targetRoom: allAvailableRooms[0]?.room || clickedResident.room,
                                      swapWithId: otherStudent?.id || ''
                                    });
                                    setSelectedResidentId(null);
                                  }}
                                  className="px-3 py-1.5 rounded bg-[#323B76] border border-[#7986F7] text-[#E0E4FF] font-semibold text-xs flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5" />
                                  <span>Zmień / Zamień pokój (ADM)</span>
                                </button>
                              ) : (
                                <span className="text-[11px] text-[#9BA6B8]">Zamiana pokoju dostępna tylko dla ADM</span>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  handleCheckoutResident(clickedResident);
                                  setSelectedResidentId(null);
                                }}
                                className="px-3 py-1.5 rounded bg-[#691B1B] text-[#FECACA] font-semibold text-xs flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>Wymeldowanie</span>
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="flex items-center justify-between gap-3 p-3 rounded bg-[#232730] border border-[#343A48]">
                            <span className="text-xs text-[#FECACA]">Student jest tymczasowo wymeldowany (okno przywrócenia 24h).</span>
                            <button
                              type="button"
                              onClick={() => {
                                handleRestoreResident(clickedResident);
                                setSelectedResidentId(null);
                              }}
                              className="px-3 py-1.5 rounded bg-[#143D28] text-[#86EFAC] border border-[#22C55E]/40 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Przywróć meldunek</span>
                            </button>
                          </div>
                        )}
                      </article>
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* TAB 3: ANONYMOUS GUEST LOG (Only students with guests + Unpaid overnight stays list) */}
          {activeTab === 'guests' && (() => {
            const residentsWithGuestsNow = activeResidents.filter(r => (residentGuests[r.id] || 0) > 0);
            const unpaidByResidentMap: Record<string, { residentId: string; studentName: string; room: string; roomType: '1-os' | '2-os'; nights: GuestNightStay[]; totalPln: number }> = {};
            for (const n of guestNights) {
              if (n.paid) continue;
              if (!unpaidByResidentMap[n.residentId]) {
                unpaidByResidentMap[n.residentId] = {
                  residentId: n.residentId,
                  studentName: n.studentName,
                  room: n.room,
                  roomType: n.roomType,
                  nights: [],
                  totalPln: 0
                };
              }
              unpaidByResidentMap[n.residentId].nights.push(n);
              unpaidByResidentMap[n.residentId].totalPln += n.pricePln;
            }
            const unpaidDebtors = Object.values(unpaidByResidentMap);
            const totalUnpaidPln = unpaidDebtors.reduce((sum, d) => sum + d.totalPln, 0);
            const paidNightsThisMonth = guestNights.filter(n => n.paid);

            return (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#E6EDF3]">Rejestr Gości i Noclegi (23:00–06:00)</h2>
                    <p className="text-xs text-[#9BA6B8]">
                      Widoczni tylko studenci z gośćmi (max 2/os.). Zielone noclegi czyszczą się 1. dnia kolejnego miesiąca, czerwone pozostają do zapłaty.
                    </p>
                  </div>
                </div>

                {/* Clear Visual Tariff & Status Legend */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <article className="bg-[#171A21] border border-[#343A48] rounded p-3">
                    <p className="text-[11px] text-[#9BA6B8] uppercase mb-0.5">Goście w pokojach</p>
                    <p className="text-base font-bold text-[#38BDF8] font-mono tabular-nums">
                      {totalGuestsInBuilding} os. ({residentsWithGuestsNow.length} gosp.)
                    </p>
                  </article>
                  <article className="bg-[#171A21] border border-[#343A48] rounded p-3">
                    <p className="text-[11px] text-[#9BA6B8] uppercase mb-0.5">Nieopłacone (Czerwone)</p>
                    <p className="text-base font-bold text-[#F87171] font-mono tabular-nums">
                      {totalUnpaidPln} zł ({unpaidDebtors.length} stud.)
                    </p>
                  </article>
                  <article className="bg-[#171A21] border border-[#7986F7]/50 rounded p-3">
                    <p className="text-[11px] text-[#E0E4FF] font-bold uppercase mb-0.5">Dni 1–7 w miesiącu</p>
                    <p className="text-base font-bold text-[#86EFAC] font-mono tabular-nums">40 zł / noc / gość</p>
                    <p className="text-[10px] text-[#9BA6B8]">2 gości = 2 dni z puli 7 nocy</p>
                  </article>
                  <article className="bg-[#171A21] border border-[#F59E0B]/50 rounded p-3">
                    <p className="text-[11px] text-[#FDE68A] font-bold uppercase mb-0.5">Od 8. dnia w miesiącu</p>
                    <p className="text-sm font-bold text-[#FDE68A] font-mono tabular-nums">70 zł (2-os.) · 100 zł (1-os.)</p>
                    <p className="text-[10px] text-[#9BA6B8]">Oznaczenie #8+ na kafelku daty</p>
                  </article>
                </div>

                {/* Section 1: ONLY students who currently have guests */}
                <div className="bg-[#171A21] border border-[#343A48] rounded-lg overflow-x-auto">
                  <div className="px-4 py-2.5 bg-[#232730] border-b border-[#343A48] flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase text-[#E6EDF3]">
                      Studenci z aktualnie zgłoszonymi gośćmi ({residentsWithGuestsNow.length})
                    </h3>
                    <span className="text-[11px] text-[#9BA6B8]">Aby zgłosić nowego gościa, kliknij pokój na mapie lub studenta na liście.</span>
                  </div>
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-[#323B76] text-[#E0E4FF] border-b border-[#343A48]">
                        <th className="px-4 py-2 border-r border-[#343A48]">Pokój</th>
                        <th className="px-4 py-2 border-r border-[#343A48]">Typ pokoju</th>
                        <th className="px-4 py-2 border-r border-[#343A48]">Gospodarz</th>
                        <th className="px-4 py-2 border-r border-[#343A48] text-center">Goście tej osoby (max 2)</th>
                        <th className="px-4 py-2 text-center">Suma gości w pokoju</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#343A48]">
                      {residentsWithGuestsNow.length > 0 ? (
                        residentsWithGuestsNow.map(r => {
                          const gCount = residentGuests[r.id] || 0;
                          const roomTotal = guestsByRoom[r.room]?.total || 0;
                          const roomMax = guestsByRoom[r.room]?.max || 2;
                          return (
                            <tr key={r.id} className="hover:bg-[#232730]">
                              <td className="px-4 py-2 border-r border-[#343A48] font-mono text-[#66C0F4] font-semibold tabular-nums">{r.room}</td>
                              <td className="px-4 py-2 border-r border-[#343A48] text-[#9BA6B8]">{r.type}</td>
                              <td className="px-4 py-2 border-r border-[#343A48] font-medium text-[#E6EDF3]">{r.name}</td>
                              <td className="px-4 py-2 border-r border-[#343A48] text-center">
                                <div className="inline-flex items-center gap-2 bg-[#171A21] border border-[#343A48] rounded px-2 py-1">
                                  <button
                                    type="button"
                                    onClick={() => adjustResidentGuestCount(r.id, -1)}
                                    disabled={gCount <= 0}
                                    className="p-0.5 rounded bg-[#232730] text-[#E6EDF3] disabled:opacity-30 cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="font-mono font-bold tabular-nums w-7 text-center text-[#38BDF8]">
                                    {gCount}/2
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => adjustResidentGuestCount(r.id, 1)}
                                    disabled={gCount >= 2}
                                    className="p-0.5 rounded bg-[#232730] text-[#E6EDF3] disabled:opacity-30 cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              </td>
                              <td className="px-4 py-2 text-center font-mono tabular-nums">
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#0F2433] border border-[#38BDF8]/40 text-[#38BDF8] font-bold">
                                  <span className="w-2 h-2 rounded-full bg-[#38BDF8]" />
                                  {roomTotal}/{roomMax}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={5} className="px-4 py-5 text-center text-xs text-[#9BA6B8]">
                            Brak studentów z aktualnie zgłoszonymi gośćmi.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Section 2: List of students who need to pay for overnight guest stays (23:00–06:00) */}
                <div className="bg-[#171A21] border border-[#343A48] rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#232730] border-b border-[#343A48] flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase text-[#FECACA] flex items-center gap-2">
                      <Moon className="w-3.5 h-3.5 text-[#EF4444]" />
                      <span>Studenci do zapłaty za noclegi gości ({unpaidDebtors.length})</span>
                    </h3>
                    <span className="text-[11px] text-[#9BA6B8]">
                      Kliknij czerwony kafelek, aby oznaczyć jako opłacone (zielone — brak możliwości cofnięcia). Powyżej 7 noclegów wpisy łączą się w jeden zbiorczy kafelek.
                    </span>
                  </div>

                  <div className="divide-y divide-[#343A48]">
                    {unpaidDebtors.length > 0 ? (
                      unpaidDebtors.map(debtor => (
                        <div key={debtor.residentId} className="p-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#232730]/40">
                          <div>
                            <p className="text-sm font-bold text-[#E6EDF3]">
                              <span className="font-mono text-[#66C0F4] mr-2">{debtor.room}</span>
                              {debtor.studentName}
                              <span className="ml-2 text-xs font-normal text-[#9BA6B8]">({debtor.roomType})</span>
                            </p>
                            <div className="mt-2">
                              {renderCondensedGuestNights(debtor.nights, false)}
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-[11px] text-[#9BA6B8] uppercase">Do zapłaty łącznie</p>
                            <p className="text-lg font-bold font-mono text-[#F87171] tabular-nums">{debtor.totalPln} zł</p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="px-4 py-5 text-center text-xs text-[#86EFAC]">
                        Wszyscy studenci mają opłacone noclegi gości!
                      </p>
                    )}
                  </div>
                </div>

                {/* Paid Nights in Current Month (Green locked summary boxes — cannot be clicked back, auto-cleared on next month start) */}
                {paidNightsThisMonth.length > 0 && (() => {
                  const paidByResident: Record<string, { residentId: string; room: string; studentName: string; nights: GuestNightStay[] }> = {};
                  for (const n of paidNightsThisMonth) {
                    if (!paidByResident[n.residentId]) {
                      paidByResident[n.residentId] = {
                        residentId: n.residentId,
                        room: n.room,
                        studentName: n.studentName,
                        nights: []
                      };
                    }
                    paidByResident[n.residentId].nights.push(n);
                  }
                  return (
                    <div className="bg-[#171A21] border border-[#343A48] rounded-lg p-3.5 flex flex-col gap-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase text-[#86EFAC]">
                          Opłacone noclegi w bieżącym miesiącu ({paidNightsThisMonth.length}) — zablokowane
                        </h3>
                        <span className="text-[11px] text-[#9BA6B8]">Opłaconych noclegów nie można cofnąć · czyszczenie 1. dnia kolejnego miesiąca ({activeMonthKey})</span>
                      </div>
                      <div className="flex flex-col gap-2">
                        {Object.values(paidByResident).map(group => (
                          <div key={group.residentId} className="flex flex-wrap items-center gap-2 p-2 rounded bg-[#232730]/60 border border-[#343A48]">
                            <span className="text-xs font-bold text-[#E6EDF3] min-w-[170px]">
                              <span className="font-mono text-[#66C0F4] mr-1.5">{group.room}</span>
                              {group.studentName}
                            </span>
                            {renderCondensedGuestNights(group.nights, true)}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* TAB: SIŁOWNIA (Compact single box per person, color-coded Resident vs External/UAM, NO quick giver box) */}
          {activeTab === 'gym' && (() => {
            const q = gymSearchQuery.trim().toLowerCase();
            const groupedByPerson: Record<string, { personId: string; personName: string; roomOrRole: string; isExternal?: boolean; sessions: GymSessionItem[]; hasActiveCard: boolean }> = {};
            for (const s of gymSessions) {
              if (!groupedByPerson[s.personId]) {
                groupedByPerson[s.personId] = {
                  personId: s.personId,
                  personName: s.personName,
                  roomOrRole: s.roomOrRole,
                  isExternal: s.isExternal,
                  sessions: [],
                  hasActiveCard: false
                };
              }
              groupedByPerson[s.personId].sessions.push(s);
              if (!s.returnedDate) {
                groupedByPerson[s.personId].hasActiveCard = true;
              }
            }
            const gymPersonBoxes = Object.values(groupedByPerson).filter(
              box => !q || box.personName.toLowerCase().includes(q) || box.roomOrRole.toLowerCase().includes(q)
            );

            return (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg xl:text-xl font-bold text-[#E6EDF3]">Siłownia {effectiveDormName} — Karty (06:00–22:00)</h2>
                    <div className="flex flex-wrap items-center gap-3 text-xs xl:text-sm text-[#9BA6B8] mt-0.5">
                      <span>Godziny otwarcia: <strong className="text-[#E6EDF3]">06:00–22:00</strong> · o 00:00 boksy z poprzednich dni są automatycznie czyszczone (dziś: <strong className="text-[#E6EDF3]">{activeDateKey}</strong>) · ponowne pobranie zachowuje pozycję</span>
                      <span className="inline-flex items-center gap-1.5 text-[#38BDF8]">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#0F2433] border border-[#38BDF8] inline-block" />
                        Mieszkaniec DS
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[#D8B4FE]">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#291742] border border-[#A855F7] inline-block" />
                        Osoba z zewnątrz / UAM
                      </span>
                    </div>
                  </div>

                  {/* Card count info (max 20 cards) + Search */}
                  <div className="flex items-center gap-2.5">
                    <div className={`px-3 py-1.5 rounded border font-mono text-xs font-bold tabular-nums ${
                      issuedGymCardsCount >= MAX_GYM_CARDS
                        ? 'bg-[#691B1B] border-[#EF4444] text-[#FECACA]'
                        : 'bg-[#171A21] border-[#343A48] text-[#66C0F4]'
                    }`}>
                      Wydane karty: {issuedGymCardsCount} / {MAX_GYM_CARDS}
                    </div>
                    <input
                      type="text"
                      value={gymSearchQuery}
                      onChange={e => setGymSearchQuery(e.target.value)}
                      placeholder="Szukaj osoby lub pokoju..."
                      className="bg-[#171A21] border border-[#343A48] rounded px-3 py-1.5 text-xs text-[#E6EDF3] w-48"
                    />
                  </div>
                </div>

                {/* Compact Single Box Per Person — color-coded by Resident (Blue) vs External/UAM (Purple) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
                  {gymPersonBoxes.length > 0 ? (
                    gymPersonBoxes.map(box => {
                      const latest = box.sessions[0];
                      const isExt = Boolean(box.isExternal);
                      return (
                        <article
                          key={box.personId}
                          className={`border rounded-md p-2.5 flex flex-col gap-2 transition-colors ${
                            isExt
                              ? box.hasActiveCard
                                ? 'bg-[#291742] border-[#A855F7]'
                                : 'bg-[#1D152B] border-[#7E22CE]/60'
                              : box.hasActiveCard
                              ? 'bg-[#0F2433] border-[#38BDF8]'
                              : 'bg-[#171A21] border-[#343A48]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1.5 pb-1.5 border-b border-white/10">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#E6EDF3] truncate">{box.personName}</p>
                              <p className={`text-[10px] font-mono truncate ${isExt ? 'text-[#D8B4FE]' : 'text-[#38BDF8]'}`}>
                                {box.roomOrRole}
                              </p>
                            </div>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                              isExt ? 'bg-[#581C87] text-[#F3E8FF]' : 'bg-[#1E3A8A] text-[#DBEAFE]'
                            }`}>
                              {isExt ? 'UAM' : 'DS'}
                            </span>
                          </div>

                          {latest && (
                            <div className="text-[10px] font-mono leading-tight flex flex-col gap-0.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[#9BA6B8]">Pobr.:</span>
                                <span className="text-[#E6EDF3] font-semibold tabular-nums">{latest.takenDate.slice(0, 5)} {latest.takenTime.slice(0, 5)}</span>
                              </div>
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[#9BA6B8]">Zwrot:</span>
                                {latest.returnedDate ? (
                                  <span className="text-[#86EFAC] font-semibold tabular-nums">{latest.returnedDate.slice(0, 5)} {latest.returnedTime?.slice(0, 5)}</span>
                                ) : (
                                  <span className="text-[#FDE68A] font-semibold">Wydana</span>
                                )}
                              </div>
                            </div>
                          )}

                          {box.hasActiveCard ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleGymCard(
                                  { id: box.personId, name: box.personName, roomOrRole: box.roomOrRole, isExternal: box.isExternal },
                                  'return'
                                )
                              }
                              className="w-full py-1 rounded bg-[#143D28] text-[#86EFAC] border border-[#22C55E]/40 text-[11px] font-bold cursor-pointer hover:opacity-90"
                            >
                              Zwróć kartę
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={issuedGymCardsCount >= MAX_GYM_CARDS}
                              onClick={() =>
                                handleToggleGymCard(
                                  { id: box.personId, name: box.personName, roomOrRole: box.roomOrRole, isExternal: box.isExternal },
                                  'issue'
                                )
                              }
                              className={`w-full py-1 rounded text-[11px] font-bold disabled:opacity-40 cursor-pointer border ${
                                isExt
                                  ? 'bg-[#581C87]/70 text-[#F3E8FF] border-[#A855F7]/60'
                                  : 'bg-[#323B76] text-[#E0E4FF] border-[#7986F7]'
                              }`}
                            >
                              Wydaj ponownie
                            </button>
                          )}
                        </article>
                      );
                    })
                  ) : (
                    <div className="col-span-full bg-[#171A21] border border-[#343A48] rounded-lg p-6 text-center text-xs text-[#9BA6B8]">
                      Brak pobrań kart siłowni w dniu dzisiejszym ({activeDateKey}).
                    </div>
                  )}
                </div>

                {/* Bottom Section: Non-resident / UAM guests with gym access (Added ONLY by ADM) */}
                <div className="bg-[#171A21] border border-[#7E22CE]/40 rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#232730] border-b border-[#343A48] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-bold uppercase text-[#E9D5FF] flex items-center gap-2">
                        <Shield className="w-3.5 h-3.5 text-[#A855F7]" />
                        <span>Goście z UAM / spoza akademika z dostępem do siłowni (dodaje tylko ADM)</span>
                      </h3>
                      <p className="text-[11px] text-[#9BA6B8]">Osoby zewnętrzne uprawnione przez administrację ADM. Recepcja może wydać/odebrać im kartę.</p>
                    </div>

                    {isAdmin && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={newExternalGymName}
                          onChange={e => setNewExternalGymName(e.target.value)}
                          placeholder="Imię i nazwisko gościa UAM..."
                          className="bg-[#171A21] border border-[#343A48] rounded px-2.5 py-1 text-xs text-[#E6EDF3] w-44"
                        />
                        <input
                          type="text"
                          value={newExternalGymNote}
                          onChange={e => setNewExternalGymNote(e.target.value)}
                          placeholder="Uwaga / wydział UAM..."
                          className="bg-[#171A21] border border-[#343A48] rounded px-2.5 py-1 text-xs text-[#E6EDF3] w-40"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newExternalGymName.trim()) return;
                            const now = new Date();
                            const pad = (n: number) => String(n).padStart(2, '0');
                            const grantedDate = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
                            setGymExternalGuests(prev => [
                              ...prev,
                              {
                                id: 'gext_' + Math.random().toString(36).substring(2, 8),
                                name: newExternalGymName.trim(),
                                note: newExternalGymNote.trim() || 'Gość z UAM · zgoda ADM',
                                grantedBy: 'ADM',
                                grantedDate
                              }
                            ]);
                            setNewExternalGymName('');
                            setNewExternalGymNote('');
                          }}
                          className="px-3 py-1 rounded bg-[#581C87] border border-[#A855F7] text-[#F3E8FF] text-xs font-bold cursor-pointer"
                        >
                          + Dodaj gościa UAM (ADM)
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="divide-y divide-[#343A48]">
                    {gymExternalGuests.length > 0 ? (
                      gymExternalGuests.map(guest => {
                        const hasCard = gymSessions.some(s => s.personId === guest.id && !s.returnedDate);
                        return (
                          <div key={guest.id} className="px-4 py-2 flex flex-wrap items-center justify-between gap-3 hover:bg-[#232730]/50">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-[#A855F7]" />
                              <div>
                                <p className="text-xs font-bold text-[#E6EDF3]">{guest.name}</p>
                                <p className="text-[11px] text-[#9BA6B8]">
                                  {guest.note} · Nadane: {guest.grantedDate} ({guest.grantedBy})
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={!hasCard && issuedGymCardsCount >= MAX_GYM_CARDS}
                                onClick={() =>
                                  handleToggleGymCard(
                                    { id: guest.id, name: guest.name, roomOrRole: 'Gość z UAM / zewn.', isExternal: true },
                                    hasCard ? 'return' : 'issue'
                                  )
                                }
                                className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                                  hasCard
                                    ? 'bg-[#143D28] text-[#86EFAC] border border-[#22C55E]/40'
                                    : 'bg-[#581C87]/70 text-[#F3E8FF] border border-[#A855F7]/60'
                                }`}
                              >
                                {hasCard ? 'Zwróć kartę' : 'Wydaj kartę'}
                              </button>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setGymExternalGuests(prev => prev.filter(g => g.id !== guest.id))}
                                  className="p-1 rounded text-[#F87171] hover:bg-[#691B1B]/40 cursor-pointer"
                                  title="Odbierz dostęp (ADM)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <p className="px-4 py-4 text-xs text-[#9BA6B8]">Brak zewnętrznych gości z dostępem do siłowni.</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 4: ROOM FAULTS (Clickable rows -> Popup with technician-only comments & status change) */}
          {activeTab === 'faults' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#E6EDF3]">Rejestr Usterek Pokoi</h2>
                  <p className="text-xs text-[#9BA6B8]">
                    Kliknij wybrane zgłoszenie, aby otworzyć szczegóły i komentarze. Zmiana statusu i komentarze techniczne dostępne są wyłącznie dla techników.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-1 bg-[#232730] p-1 rounded border border-[#343A48]">
                    {['ALL', 'N', 'E', 'W', 'S'].map(wing => (
                      <button
                        key={wing}
                        onClick={() => setFaultWingFilter(wing)}
                        className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${faultWingFilter === wing ? 'bg-[#323B76] text-[#E0E4FF]' : 'text-[#9BA6B8]'}`}
                      >
                        {wing === 'ALL' ? 'Wszystkie' : wing}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      setModalType('fault');
                      setModalError('');
                      setFormRoom('N.2.06');
                      setFormFaultIssue(FAULT_ISSUE_OPTIONS[0]);
                      setFormFaultConsent('tak');
                      setFormDetail('');
                      setIsModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded bg-[#66C0F4] text-[#0B1926] font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Zgłoś usterkę</span>
                  </button>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-3 gap-3">
                <article className="bg-[#171A21] border border-[#343A48] rounded p-3">
                  <p className="text-xs text-[#9BA6B8] uppercase mb-0.5">Oczekuje na naprawę</p>
                  <p className="text-lg font-bold text-[#F87171] font-mono tabular-nums">
                    {faults.filter(f => f.status !== 'wykonane').length} aktywne
                  </p>
                </article>
                <article className="bg-[#171A21] border border-[#343A48] rounded p-3">
                  <p className="text-xs text-[#9BA6B8] uppercase mb-0.5">Zgoda na wejście (Tak)</p>
                  <p className="text-lg font-bold text-[#F59E0B] font-mono tabular-nums">
                    {faults.filter(f => f.consent === 'tak').length} Tak
                  </p>
                </article>
                <article className="bg-[#171A21] border border-[#343A48] rounded p-3">
                  <p className="text-xs text-[#9BA6B8] uppercase mb-0.5">Wykonane</p>
                  <p className="text-lg font-bold text-[#66C0F4] font-mono tabular-nums">
                    {faults.filter(f => f.status === 'wykonane').length} wykonane
                  </p>
                </article>
              </div>

              <div className="bg-[#171A21] border border-[#343A48] rounded-lg overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs xl:text-sm">
                  <thead>
                    <tr className="bg-[#232730] border-b border-[#343A48] text-[#9BA6B8] text-center">
                      <th className="w-10 px-3 py-2.5 border-r border-[#343A48] font-mono">LP</th>
                      <th className="px-3 py-2.5 border-r border-[#343A48]">Data (od najnowszych)</th>
                      <th className="px-3 py-2.5 border-r border-[#343A48]">Pokój</th>
                      <th className="px-4 py-2.5 border-r border-[#343A48] text-left">Nazwa / Opis usterki</th>
                      <th className="px-3 py-2.5 border-r border-[#343A48]">Zgoda</th>
                      <th className="px-3 py-2.5 border-r border-[#343A48]">Komentarze</th>
                      <th className="px-3 py-2.5">Status</th>
                      {isAdmin && <th className="w-14 px-2 py-2.5">ADM</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#343A48]">
                    {sortedFaults
                      .filter(f => faultWingFilter === 'ALL' || f.room.startsWith(faultWingFilter + '.'))
                      .map((f, i) => {
                        const cCount = f.comments?.length || 0;
                        return (
                          <tr
                            key={f.id}
                            onClick={() => {
                              setSelectedFaultId(f.id);
                              setFaultCommentDraft('');
                              setIsEditingFaultDesc(false);
                              setFaultDescDraft(f.desc);
                            }}
                            className="hover:bg-[#232730] cursor-pointer transition-colors"
                          >
                            <td className="px-3 py-2.5 border-r border-[#343A48] text-center font-mono text-[#9BA6B8] tabular-nums">{i + 1}.</td>
                            <td className="px-3 py-2.5 border-r border-[#343A48] text-center font-mono tabular-nums">{f.date}</td>
                            <td className="px-3 py-2.5 border-r border-[#343A48] text-center font-mono text-[#66C0F4] font-semibold tabular-nums">{f.room}</td>
                            <td className="px-4 py-2.5 border-r border-[#343A48]">
                              <div className="font-medium text-[#E6EDF3]">{f.desc}</div>
                              <div className="text-xs text-[#9BA6B8]">{f.when} · przyjął: {f.staff}</div>
                            </td>
                            <td className="px-3 py-2.5 border-r border-[#343A48] text-center">
                              <span className={`px-2 py-0.5 rounded text-xs ${f.consent === 'tak' ? 'bg-[#143D28] text-[#86EFAC]' : 'bg-[#2B2F3A] text-[#9BA6B8]'}`}>
                                {f.consent}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 border-r border-[#343A48] text-center">
                              <span className="inline-flex items-center gap-1 text-xs font-mono text-[#9BA6B8]">
                                <MessageSquare className="w-3.5 h-3.5 text-[#66C0F4]" />
                                {cCount}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span
                                className={`px-2.5 py-1 rounded text-xs font-semibold inline-block ${
                                  f.status === 'wykonane'
                                    ? 'bg-[#143D28] text-[#86EFAC]'
                                    : 'bg-[#691B1B] text-[#FECACA]'
                                }`}
                              >
                                {f.status}
                              </span>
                            </td>
                            {isAdmin && (
                              <td className="px-2 py-2 border-l border-[#343A48] text-center">
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation();
                                    setFaults(prev => prev.filter(item => item.id !== f.id));
                                  }}
                                  className="p-1 rounded text-[#F87171] hover:bg-[#691B1B]/50 cursor-pointer"
                                  title="Usuń usterkę (ADM)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: PITCH SCHEDULE (Clean Calendar without hour slots -> Click Date Box -> Popup 06:00–22:00 + Wing Autocomplete Floors 2–5) */}
          {activeTab === 'pitch' && (() => {
            const [yr, mo] = pitchCalendarMonth.split('-').map(Number);
            const daysInCal = getDaysInMonth(pitchCalendarMonth);
            const firstDow = new Date(yr, (mo || 1) - 1, 1).getDay(); // 0=Sun..6=Sat
            const leadingBlanks = (firstDow + 6) % 7; // Mon-first offset
            const monthNamesFull = [
              'Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec',
              'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'
            ];
            const monthTitle = `${monthNamesFull[(mo || 1) - 1] || ''} ${yr}`;

            const shiftCalMonth = (delta: number) => {
              const d = new Date(yr, (mo || 1) - 1 + delta, 1);
              setPitchCalendarMonth(getCurrentMonthKey(d));
            };

            const dayBookings = pitch
              .filter(p => p.date === pitchSelectedDate)
              .slice()
              .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

            const openNewPitchBookingForDate = (isoDate: string) => {
              setPitchSelectedDate(isoDate);
              setPitchSlotModal({
                date: isoDate,
                startTime: '16:00',
                endTime: '17:30',
                room: '',
                studentId: '',
                equipment: PITCH_EQUIPMENT_OPTIONS[0]
              });
            };

            return (
              <div className="flex flex-col gap-4 flex-1 min-h-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg xl:text-xl font-bold text-[#E6EDF3]">Grafik Boiska Studenckiego (06:00–22:00)</h2>
                    <p className="text-xs xl:text-sm text-[#9BA6B8]">
                      Godziny otwarcia boiska i siłowni: <strong className="text-[#E6EDF3]">06:00–22:00</strong>. Kliknij dowolny dzień w kalendarzu, aby wybrać godzinę i dodać rezerwację.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 bg-[#171A21] border border-[#343A48] rounded px-2 py-1">
                    <button
                      type="button"
                      aria-label="Poprzedni miesiąc"
                      onClick={() => shiftCalMonth(-1)}
                      className="p-1 rounded hover:bg-[#232730] text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-xs xl:text-sm font-bold text-[#E6EDF3] px-2 min-w-[125px] text-center">{monthTitle}</span>
                    <button
                      type="button"
                      aria-label="Następny miesiąc"
                      onClick={() => shiftCalMonth(1)}
                      className="p-1 rounded hover:bg-[#232730] text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Monthly Pitch Calendar — Clean Date Boxes (NO hours inside calendar cells) */}
                <div className="bg-[#171A21] border border-[#343A48] rounded-lg p-3.5">
                  <div className="grid grid-cols-7 gap-1.5 mb-2 text-center text-xs font-bold text-[#9BA6B8] uppercase">
                    <div>Pn</div><div>Wt</div><div>Śr</div><div>Cz</div><div>Pt</div><div className="text-[#F87171]">So</div><div className="text-[#F87171]">Nd</div>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {Array.from({ length: leadingBlanks }).map((_, i) => (
                      <div key={`blank_${i}`} className="min-h-[72px] rounded bg-[#14171D]/60 border border-[#343A48]/30" />
                    ))}
                    {Array.from({ length: daysInCal }).map((_, idx) => {
                      const dayNum = idx + 1;
                      const isoDate = `${pitchCalendarMonth}-${String(dayNum).padStart(2, '0')}`;
                      const isSelDay = isoDate === pitchSelectedDate;
                      const isToday = isoDate === getTodayIsoDate();
                      const slotsForDay = pitch.filter(p => p.date === isoDate);

                      return (
                        <button
                          key={isoDate}
                          type="button"
                          onClick={() => openNewPitchBookingForDate(isoDate)}
                          aria-label={`Dzień ${dayNum} (${isoDate}) — kliknij, aby dodać rezerwację`}
                          className={`min-h-[72px] rounded border p-2 flex flex-col justify-between text-left cursor-pointer transition-colors ${
                            isSelDay
                              ? 'bg-[#232730] border-[#66C0F4] ring-1 ring-[#66C0F4]/50'
                              : isToday
                              ? 'bg-[#143D28]/25 border-[#22C55E]/50 hover:border-[#66C0F4]'
                              : 'bg-[#1E2128] border-[#343A48] hover:border-[#66C0F4]/70 hover:bg-[#232730]'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className={`font-mono text-sm font-bold tabular-nums ${isSelDay ? 'text-[#66C0F4]' : 'text-[#E6EDF3]'}`}>
                              {dayNum}
                            </span>
                            {slotsForDay.length > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-[#323B76] text-[#E0E4FF] font-mono text-[10px] font-bold">
                                {slotsForDay.length} rez.
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#9BA6B8]/60">+</span>
                            )}
                          </div>
                          {slotsForDay.length > 0 ? (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {slotsForDay.slice(0, 2).map(s => (
                                <span key={s.id} className="px-1.5 py-0.5 rounded bg-[#171A21] border border-[#343A48] text-[10px] font-mono text-[#66C0F4] truncate max-w-full">
                                  {s.room}
                                </span>
                              ))}
                              {slotsForDay.length > 2 && (
                                <span className="text-[10px] font-mono text-[#9BA6B8]">+{slotsForDay.length - 2}</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[10px] text-[#9BA6B8]/70">Kliknij, aby dodać</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom List: Reservations in the Selected Specific Day */}
                <div className="bg-[#171A21] border border-[#343A48] rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#232730] border-b border-[#343A48] flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs xl:text-sm font-bold uppercase text-[#E6EDF3]">
                      Rezerwacje w dniu <span className="font-mono text-[#66C0F4]">{pitchSelectedDate}</span> ({dayBookings.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => openNewPitchBookingForDate(pitchSelectedDate)}
                      className="px-3 py-1 rounded bg-[#66C0F4] text-[#0B1926] text-xs font-bold flex items-center gap-1 cursor-pointer hover:opacity-90"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Dodaj rezerwację ({pitchSelectedDate})</span>
                    </button>
                  </div>
                  <table className="w-full border-collapse text-left text-xs xl:text-sm">
                    <thead>
                      <tr className="bg-[#232730]/60 border-b border-[#343A48] text-[#9BA6B8]">
                        <th className="w-10 px-3 py-2 border-r border-[#343A48] text-center font-mono">#</th>
                        <th className="px-4 py-2 border-r border-[#343A48] font-mono">Godzina (06:00–22:00)</th>
                        <th className="px-4 py-2 border-r border-[#343A48] font-mono">Pokój</th>
                        <th className="px-4 py-2 border-r border-[#343A48]">Student</th>
                        <th className="px-4 py-2 border-r border-[#343A48]">Wypożyczony sprzęt</th>
                        <th className="w-24 px-3 py-2 text-center">Akcja</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#343A48]">
                      {dayBookings.length > 0 ? (
                        dayBookings.map((p, i) => (
                          <tr key={p.id} className="hover:bg-[#232730]">
                            <td className="px-3 py-2 border-r border-[#343A48] text-center font-mono text-[#9BA6B8] tabular-nums">{i + 1}</td>
                            <td className="px-4 py-2 border-r border-[#343A48] font-mono tabular-nums">{p.timeSlot}</td>
                            <td className="px-4 py-2 border-r border-[#343A48] font-mono text-[#66C0F4] font-bold tabular-nums">{p.room}</td>
                            <td className="px-4 py-2 border-r border-[#343A48] font-medium text-[#E6EDF3]">{p.student}</td>
                            <td className="px-4 py-2 border-r border-[#343A48] text-[#86EFAC]">{p.equipment}</td>
                            <td className="px-3 py-2 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const [st, en] = p.timeSlot.split(/[–-]/);
                                    const matchedHost = activeResidents.find(r => r.room === p.room && r.name === p.student)
                                      || activeResidents.find(r => r.room === p.room);
                                    setPitchSlotModal({
                                      date: p.date,
                                      startTime: (st || '16:00').trim(),
                                      endTime: (en || '17:30').trim(),
                                      room: p.room,
                                      studentId: matchedHost?.id || '',
                                      equipment: p.equipment,
                                      editId: p.id
                                    });
                                  }}
                                  className="px-2 py-1 rounded bg-[#232730] border border-[#343A48] text-[#66C0F4] text-[11px] font-semibold cursor-pointer hover:bg-[#323B76]"
                                >
                                  Edytuj
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Usuń rezerwację ${p.room}`}
                                  onClick={() => setPitch(prev => prev.filter(item => item.id !== p.id))}
                                  className="p-1 rounded text-[#F87171] hover:bg-[#691B1B]/40 cursor-pointer"
                                  title="Usuń rezerwację"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="px-4 py-5 text-center text-xs text-[#9BA6B8]">
                            Brak rezerwacji boiska na dzień {pitchSelectedDate}. Kliknij dzień w kalendarzu, aby wybrać godzinę (06:00–22:00) i dodać rezerwację.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* TAB 6: LOST CARDS */}
          {activeTab === 'lost-cards' && (() => {
            const canManageLostCards = isAdmin || accountRole === 'reception';
            const missingCount = lostCards.filter(lc => isLostCardStillMissing(lc.status)).length;
            const resolvedCount = lostCards.length - missingCount;

            const getLostCardBadgeClass = (status: LostCardStatus) => {
              if (status === 'Klucz wydany') return 'bg-[#422B08] text-[#FDE68A] border border-[#F59E0B]/40';
              if (status === 'Brak karty — do opłaty (100 zł)') return 'bg-[#4A1414] text-[#FECACA] border border-[#EF4444]/50';
              if (status === 'Nowa karta wydana (100 zł opłacono)') return 'bg-[#143D28] text-[#86EFAC] border border-[#22C55E]/40';
              return 'bg-[#0F2C38] text-[#7DD3FC] border border-[#38BDF8]/40';
            };

            return (
              <div className="flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-[#E6EDF3]">Rejestr Zgubionych Kart</h2>
                    <p className="text-sm text-[#9BA6B8]">
                      Wydane klucze zastępcze oraz opłaty za wyrobienie nowej karty (<strong className="text-[#E6EDF3]">{LOST_CARD_REPLACEMENT_PRICE_PLN} zł</strong>). Rejestr czyści się na początek nowego miesiąca ({activeMonthKey}) — nadal brakujące karty pozostają na liście.
                    </p>
                  </div>
                  {canManageLostCards && (
                    <button
                      type="button"
                      onClick={() => { setModalType('lost'); setIsModalOpen(true); }}
                      className="px-3 py-1.5 rounded bg-[#66C0F4] text-[#0B1926] font-semibold text-xs flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Zgłoś zgubioną kartę</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-12 gap-5 items-start">
                  <div className="col-span-12 xl:col-span-9 bg-[#171A21] border border-[#343A48] rounded-lg overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="bg-[#232730] border-b border-[#343A48] text-[#9BA6B8] text-center">
                          <th className="w-10 px-2 py-2.5 border-r border-[#343A48] font-mono">#</th>
                          <th className="px-3 py-2.5 border-r border-[#343A48]">Data</th>
                          <th className="px-4 py-2.5 border-r border-[#343A48] text-left">Student</th>
                          <th className="px-3 py-2.5 border-r border-[#343A48]">Pokój</th>
                          <th className="px-3 py-2.5 border-r border-[#343A48]">Oznaczenie</th>
                          <th className="px-3 py-2.5">Status {canManageLostCards ? '(ADM / Recepcja)' : ''}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#343A48]">
                        {lostCards.length > 0 ? (
                          lostCards.map((lc, i) => (
                            <tr key={lc.id} className="hover:bg-[#232730]">
                              <td className="px-2 py-2.5 border-r border-[#343A48] text-center font-mono text-[#9BA6B8] tabular-nums">{i + 1}</td>
                              <td className="px-3 py-2.5 border-r border-[#343A48] font-mono text-center tabular-nums whitespace-nowrap">{lc.date}</td>
                              <td className="px-4 py-2.5 border-r border-[#343A48] font-medium whitespace-nowrap">{lc.student}</td>
                              <td className="px-3 py-2.5 border-r border-[#343A48] text-center font-mono text-[#66C0F4] tabular-nums whitespace-nowrap">{lc.room}</td>
                              <td className="px-3 py-2.5 border-r border-[#343A48] text-center font-mono whitespace-nowrap">{lc.cardLabel}</td>
                              <td className="px-3 py-2 text-center">
                                {canManageLostCards ? (
                                  <select
                                    aria-label={`Zmień status karty ${lc.student}`}
                                    value={lc.status}
                                    onChange={e => {
                                      const nextStatus = normalizeLostCardStatus(e.target.value);
                                      setLostCards(prev =>
                                        prev.map(item => (item.id === lc.id ? { ...item, status: nextStatus } : item))
                                      );
                                    }}
                                    className={`rounded px-2.5 py-1 text-[11px] font-semibold cursor-pointer outline-none focus:ring-1 focus:ring-[#66C0F4] ${getLostCardBadgeClass(lc.status)}`}
                                  >
                                    {LOST_CARD_STATUS_OPTIONS.map(opt => (
                                      <option key={opt} value={opt} className="bg-[#1E2128] text-[#E6EDF3]">
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className={`inline-block px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap ${getLostCardBadgeClass(lc.status)}`}>
                                    {lc.status}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={6} className="px-4 py-6 text-center text-[#9BA6B8]">
                              Brak zgłoszonych zgubionych kart w rejestrze.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="col-span-12 xl:col-span-3 flex flex-col gap-4">
                    <div className="bg-[#171A21] border border-[#343A48] rounded-lg p-4">
                      <h3 className="font-bold text-sm text-[#E6EDF3] mb-2">Opłata za nową kartę i zasady</h3>
                      <div className="p-3 bg-[#4A1414]/60 border border-[#EF4444]/50 rounded text-center mb-3">
                        <p className="text-[11px] uppercase tracking-wide text-[#FECACA]">Wyrobienie nowej karty</p>
                        <p className="text-xl font-bold font-mono text-[#FEF2F2] tabular-nums">{LOST_CARD_REPLACEMENT_PRICE_PLN} zł</p>
                      </div>
                      <p className="text-xs text-[#9BA6B8] leading-relaxed mb-3">
                        Jeśli student zgubił kartę i nie może jej znaleźć, koszt nowej karty wynosi <strong className="text-[#E6EDF3]">{LOST_CARD_REPLACEMENT_PRICE_PLN} zł</strong>. Status może zmieniać <strong className="text-[#E6EDF3]">ADM</strong> oraz <strong className="text-[#E6EDF3]">Recepcja</strong>.
                      </p>
                      <div className="pt-2.5 border-t border-[#343A48] flex flex-col gap-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[#FDE68A]">Nadal brakujące (zostają po miesiącu):</span>
                          <span className="font-mono font-bold text-[#FDE68A] tabular-nums">{missingCount}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#86EFAC]">Rozliczone (czyszczone co miesiąc):</span>
                          <span className="font-mono font-bold text-[#86EFAC] tabular-nums">{resolvedCount}</span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#171A21] border border-[#343A48] rounded-lg p-4">
                      <h3 className="font-bold text-sm text-[#E6EDF3] mb-2">Jak odczytać kod karty</h3>
                      <div className="p-3 bg-[#232730] border border-[#66C0F4] rounded font-mono text-[#66C0F4] font-bold text-center text-sm mb-3">
                        N.2.18_2
                      </div>
                      <p className="text-xs text-[#9BA6B8] leading-relaxed">
                        <b>N</b> — Skrzydło (N, E, W, S)<br />
                        <b>2</b> — Piętro<br />
                        <b>18</b> — Numer pokoju<br />
                        <b>_2</b> — Druga karta w pokoju dwuosobowym.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 7: SPECIAL KEYS */}
          {activeTab === 'special-keys' && (
            <div className="flex flex-col gap-6">
              <div>
                <h2 className="text-xl font-bold text-[#E6EDF3]">Dostęp do Kluczy: {dormRadioName} i Montażownia</h2>
                <p className="text-sm text-[#9BA6B8]">Upoważnieni studenci do klucza studia radiowego oraz Montażowni.</p>
              </div>

              <div className="grid grid-cols-2 gap-6">
                {/* Radio Key */}
                <div className="bg-[#171A21] border border-[#343A48] rounded-lg p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <Radio className="w-5 h-5 text-[#66C0F4]" />
                      <h3 className="font-bold text-sm text-[#E6EDF3]">Klucz {dormRadioName}</h3>
                    </div>
                    <button
                      onClick={() => { setFormKeyTarget('radio'); setModalType('key'); setIsModalOpen(true); }}
                      className="px-2.5 py-1 rounded bg-[#66C0F4] text-[#0B1926] font-semibold text-xs flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{btnLabels.addAction}</span>
                    </button>
                  </div>
                  <div className="border border-[#343A48] rounded overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-[#232730] text-[#9BA6B8]">
                        <tr>
                          <th className="w-10 px-2 py-2 border-r border-[#343A48] text-center font-mono">#</th>
                          <th className="px-3 py-2 text-left font-mono">Imię i nazwisko</th>
                          {isAdmin && <th className="w-20 py-2 text-center font-mono">Akcja</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#343A48]">
                        {radioKeys.map((k, i) => (
                          <tr key={k.id} className="hover:bg-[#232730]">
                            <td className="px-2 py-2 border-r border-[#343A48] text-center font-mono text-[#9BA6B8]">{i + 1}</td>
                            <td className="px-3 py-2 font-medium">{k.person}</td>
                            {isAdmin && (
                              <td className="py-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => setRadioKeys(prev => prev.filter(item => item.id !== k.id))}
                                  className="px-2 py-0.5 rounded bg-[#691B1B] text-[#FECACA] text-[11px] cursor-pointer hover:bg-[#7F1D1D]"
                                >
                                  Usuń
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Assembly Room Key */}
                <div className="bg-[#171A21] border border-[#343A48] rounded-lg p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <DoorOpen className="w-5 h-5 text-[#7986F7]" />
                      <h3 className="font-bold text-sm text-[#E6EDF3]">Klucz Montażownia</h3>
                    </div>
                    <button
                      onClick={() => { setFormKeyTarget('assembly'); setModalType('key'); setIsModalOpen(true); }}
                      className="px-2.5 py-1 rounded bg-[#66C0F4] text-[#0B1926] font-semibold text-xs flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{btnLabels.addAction}</span>
                    </button>
                  </div>
                  <div className="border border-[#343A48] rounded overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-[#232730] text-[#9BA6B8]">
                        <tr>
                          <th className="w-10 px-2 py-2 border-r border-[#343A48] text-center font-mono">#</th>
                          <th className="px-3 py-2 text-left font-mono">Imię i nazwisko</th>
                          {isAdmin && <th className="w-20 py-2 text-center font-mono">Akcja</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#343A48]">
                        {assemblyKeys.map((k, i) => (
                          <tr key={k.id} className="hover:bg-[#232730]">
                            <td className="px-2 py-2 border-r border-[#343A48] text-center font-mono text-[#9BA6B8]">{i + 1}</td>
                            <td className="px-3 py-2 font-medium">{k.person}</td>
                            {isAdmin && (
                              <td className="py-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => setAssemblyKeys(prev => prev.filter(item => item.id !== k.id))}
                                  className="px-2 py-0.5 rounded bg-[#691B1B] text-[#FECACA] text-[11px] cursor-pointer hover:bg-[#7F1D1D]"
                                >
                                  Usuń
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: PASSWORDS */}
          {activeTab === 'passwords' && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-[#E6EDF3]">Hasła Systemowe Recepcji</h2>
                  <p className="text-sm text-[#9BA6B8]">
                    {isAdmin
                      ? 'Pełny dostęp administratora ADM: przeglądanie, dodawanie i usuwanie poświadczeń systemowych.'
                      : 'Dostęp standardowy: wgląd w hasła operacyjne recepcji. Edycja i dodawanie wymagają konta ADM.'}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => { setModalType('password'); setFormRoom(''); setFormDetail(''); setFormExtra(''); setFormExtra2(''); setIsModalOpen(true); }}
                    className="px-3 py-1.5 rounded bg-[#66C0F4] text-[#0B1926] font-semibold text-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Dodaj hasło (ADM)</span>
                  </button>
                )}
              </div>

              <div className="bg-[#171A21] border border-[#343A48] rounded-lg overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-[#232730] border-b border-[#343A48] text-[#9BA6B8]">
                      <th className="px-4 py-3 border-r border-[#343A48]">System / Urządzenie</th>
                      <th className="px-4 py-3 border-r border-[#343A48] font-mono">Login</th>
                      <th className="px-4 py-3 border-r border-[#343A48] font-mono">Hasło</th>
                      <th className="px-4 py-3 border-r border-[#343A48]">Uwagi</th>
                      <th className="w-36 px-4 py-3 text-center">Akcja</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#343A48]">
                    {passwords.map((pw, i) => (
                      <tr key={pw.id} className="hover:bg-[#232730]">
                        <td className="px-4 py-3 border-r border-[#343A48] font-bold text-[#E6EDF3]">{pw.sys}</td>
                        <td className="px-4 py-3 border-r border-[#343A48] font-mono text-[#66C0F4]">{pw.user}</td>
                        <td className="px-4 py-3 border-r border-[#343A48] font-mono">
                          {revealedPw[i] ? <span className="text-[#86EFAC] font-bold">{pw.pass}</span> : '••••••••••••'}
                        </td>
                        <td className="px-4 py-3 border-r border-[#343A48] text-[#9BA6B8]">{pw.note}</td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => setRevealedPw(prev => ({ ...prev, [i]: !prev[i] }))}
                              className="px-2.5 py-1 rounded bg-[#232730] border border-[#343A48] text-[#E6EDF3] hover:bg-[#323B76]"
                            >
                              {revealedPw[i] ? 'Ukryj' : 'Pokaż'}
                            </button>
                            {isAdmin && (
                              <button
                                onClick={() => setPasswords(prev => prev.filter(item => item.id !== pw.id))}
                                className="p-1 rounded bg-[#691B1B]/60 text-[#FECACA] hover:bg-[#691B1B]"
                                title="Usuń hasło (ADM)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 9: STAFF HANDOVER */}
          {activeTab === 'handover' && (
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-[#E6EDF3]">Dziennik Przekazania Zmiany</h2>
                  <p className="text-sm text-[#9BA6B8]">Wpisy zmianowe, automatyczne raporty wymeldowań oraz uwagi dla kolejnej zmiany.</p>
                </div>
              </div>

              {/* Composer */}
              <div className="bg-[#171A21] border border-[#343A48] rounded-lg p-4">
                <div className="grid grid-cols-12 gap-3 items-end">
                  <div className="col-span-6">
                    <label className="block text-xs text-[#9BA6B8] mb-1">Opis wpisu (Data i godzina automatyczna)</label>
                    <input
                      type="text"
                      value={formDetail}
                      onChange={e => setFormDetail(e.target.value)}
                      placeholder="np. S2.14 i S2.15 zameldowani..."
                      className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-1.5 text-xs text-[#E6EDF3]"
                    />
                  </div>
                  <div className="col-span-4">
                    <label className="block text-xs text-[#9BA6B8] mb-1">Autor i zmiana</label>
                    <div className={`px-3 py-1.5 bg-[#232730] border border-[#343A48] rounded text-xs font-bold flex items-center justify-between ${isAdmin ? 'text-[#FDE68A]' : 'text-[#66C0F4]'}`}>
                      <span className="truncate">{activeUserName}</span>
                      <span className="font-mono text-[11px] text-[#9BA6B8]">{activeShiftHours}</span>
                    </div>
                  </div>
                  <div className="col-span-2">
                    <button
                      onClick={() => {
                        if (!formDetail.trim()) return;
                        const now = new Date();
                        const pad = (n: number) => String(n).padStart(2, '0');
                        const date = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
                        const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
                        const newItem: HandoverItem = {
                          id: 'h_' + Math.random().toString(36).substring(2, 9),
                          date,
                          time,
                          desc: formDetail.trim(),
                          author: activeUserName,
                          remarks: isAdmin ? 'Ważne · ADM' : `Zmiana ${activeShiftHours}`,
                          role: isAdmin ? 'adm' : 'reception',
                          auto: false
                        };
                        setHandover(prev => [newItem, ...prev]);
                        setFormDetail('');
                      }}
                      className="w-full py-1.5 bg-[#66C0F4] text-[#0B1926] rounded font-semibold text-xs flex items-center justify-center gap-1"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{btnLabels.addAction}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Handover Log Table */}
              <div className="bg-[#171A21] border border-[#343A48] rounded-lg overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-[#232730] border-b border-[#343A48] text-[#9BA6B8]">
                      <th className="w-28 px-4 py-2.5 border-r border-[#343A48] text-center font-mono">Data</th>
                      <th className="w-20 px-3 py-2.5 border-r border-[#343A48] text-right font-mono">Godzina</th>
                      <th className="px-4 py-2.5 border-r border-[#343A48]">Opis</th>
                      <th className="w-36 px-4 py-2.5 border-r border-[#343A48]">Wpisujący</th>
                      <th className="w-36 px-4 py-2.5 border-r border-[#343A48]">Uwagi</th>
                      <th className="w-32 px-4 py-2.5 text-center">Akcja</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#343A48]">
                    {handover.map(h => (
                      <tr key={h.id} className={`hover:bg-[#232730] ${h.auto ? 'bg-[#323B76]/15' : ''}`}>
                        <td className="px-4 py-2.5 border-r border-[#343A48] font-mono text-center tabular-nums">{h.date}</td>
                        <td className="px-3 py-2.5 border-r border-[#343A48] font-mono text-right tabular-nums">{h.time}</td>
                        <td className="px-4 py-2.5 border-r border-[#343A48] text-[#E6EDF3]">
                          <div>{h.desc}</div>
                          {h.comments && h.comments.map((c, ci) => (
                            <div key={ci} className="text-[#F87171] text-[11px] mt-1">
                              ↳ [Kom. {c.author}{c.time ? ` · ${c.time}` : ''}]: {c.text}
                            </div>
                          ))}
                          {handoverCommentTargetId === h.id && (
                            <form
                              onSubmit={e => {
                                e.preventDefault();
                                const trimmed = handoverCommentDraft.trim();
                                if (!trimmed) return;
                                const now = new Date();
                                const pad = (n: number) => String(n).padStart(2, '0');
                                const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
                                setHandover(prev =>
                                  prev.map(item =>
                                    item.id === h.id
                                      ? { ...item, comments: [...(item.comments || []), { author: activeUserName, time, text: trimmed }] }
                                      : item
                                  )
                                );
                                setHandoverCommentDraft('');
                                setHandoverCommentTargetId(null);
                              }}
                              className="mt-2 flex flex-wrap items-center gap-1.5"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={handoverCommentDraft}
                                onChange={e => setHandoverCommentDraft(e.target.value)}
                                placeholder="Wpisz komentarz do wpisu..."
                                aria-label="Treść komentarza do wpisu"
                                className="flex-1 min-w-[200px] bg-[#171A21] border border-[#F87171]/60 focus:border-[#F87171] outline-none rounded px-2.5 py-1 text-xs text-[#E6EDF3]"
                              />
                              <button
                                type="submit"
                                disabled={!handoverCommentDraft.trim()}
                                className="px-2.5 py-1 rounded bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-[11px] disabled:opacity-40 cursor-pointer"
                              >
                                Dodaj komentarz
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setHandoverCommentTargetId(null);
                                  setHandoverCommentDraft('');
                                }}
                                className="px-2 py-1 rounded bg-[#232730] border border-[#343A48] text-[#9BA6B8] hover:text-[#E6EDF3] text-[11px] cursor-pointer"
                              >
                                Anuluj
                              </button>
                            </form>
                          )}
                        </td>
                        <td className="px-4 py-2.5 border-r border-[#343A48]">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${h.auto ? 'bg-[#323B76] text-[#E0E4FF]' : (h.role === 'adm' ? 'bg-[#422B08] text-[#FDE68A]' : 'bg-[#143D28] text-[#86EFAC]')}`}>
                            {h.author}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 border-r border-[#343A48] text-[#9BA6B8]">{h.remarks}</td>
                        <td className="px-4 py-2.5 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (handoverCommentTargetId === h.id) {
                                  setHandoverCommentTargetId(null);
                                  setHandoverCommentDraft('');
                                } else {
                                  setHandoverCommentTargetId(h.id);
                                  setHandoverCommentDraft('');
                                }
                              }}
                              className={`px-2 py-1 border rounded text-[11px] cursor-pointer transition-colors ${
                                handoverCommentTargetId === h.id
                                  ? 'bg-[#691B1B] border-[#F87171] text-[#FECACA]'
                                  : 'bg-[#232730] border-[#343A48] hover:bg-[#691B1B] text-[#F87171]'
                              }`}
                            >
                              {btnLabels.commentAction}
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setHandover(prev => prev.filter(item => item.id !== h.id))}
                                className="p-1 bg-[#232730] border border-[#343A48] hover:bg-[#691B1B] text-[#F87171] rounded cursor-pointer"
                                title="Usuń wpis (ADM)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 10: MONTHLY RECEPTION SHIFT ROSTER (Matches reference table + Polish Labor Law Swaps + ADM Approval) */}
          {activeTab === 'shifts' && (() => {
            const daysCount = getDaysInMonth(monthlyRoster.monthKey);
            const monthShort = formatMonthShortLabel(monthlyRoster.monthKey);
            const [rYr, rMo] = monthlyRoster.monthKey.split('-').map(Number);
            const nowObj = new Date();
            const isCurrentRosterMonth =
              nowObj.getFullYear() === rYr && nowObj.getMonth() + 1 === rMo;
            const highlightDay = isCurrentRosterMonth ? nowObj.getDate() : 23;

            let weekdaysCount = 0;
            for (let d = 1; d <= daysCount; d++) {
              if (!isWeekendOrHolidayDay(monthlyRoster.monthKey, d)) weekdaysCount++;
            }
            const fullTimeNormaHours =
              monthlyRoster.monthKey === '2026-12' ? 160 : weekdaysCount * 8;

            const switchRosterMonth = (delta: number) => {
              const d = new Date(rYr, (rMo || 1) - 1 + delta, 1);
              const nextKey = getCurrentMonthKey(d);
              setMonthlyRoster(buildDefaultMonthlyRoster(nextKey));
            };

            const cycleMonthlyCell = (recId: string, day: number) => {
              if (!isAdmin) return;
              const order: MonthlyCellCode[] = ['', '6', '14', '22', 'u'];
              const rowMap = monthlyRoster.cells[recId] || {};
              const cur = rowMap[day] || '';
              const startIdx = order.indexOf(cur);
              let chosen: MonthlyCellCode = '';
              let skippedLaw = false;

              const isLegalHere = (candidate: MonthlyCellCode): boolean => {
                const win = getShiftWindow(candidate);
                if (!win) return true;
                const prevWin = day > 1 ? getShiftWindow(rowMap[day - 1] || '') : null;
                if (prevWin && (24 + win[0] - prevWin[1] < 11 || win[0] < prevWin[0])) return false;
                const nextWin = day < daysCount ? getShiftWindow(rowMap[day + 1] || '') : null;
                if (nextWin && (24 + nextWin[0] - win[1] < 11 || nextWin[0] < win[0])) return false;
                return true;
              };

              for (let step = 1; step <= order.length; step++) {
                const candidate = order[(startIdx + step) % order.length];
                if (isLegalHere(candidate)) {
                  chosen = candidate;
                  break;
                } else {
                  skippedLaw = true;
                }
              }

              if (skippedLaw) {
                setScheduleSaveNotice('Kodeks Pracy (Art. 132 KP): pominięto niedozwolone przejście zmian (np. 22→6 lub <11h odpoczynku).');
              }

              setMonthlyRoster(prev => ({
                ...prev,
                cells: {
                  ...prev.cells,
                  [recId]: {
                    ...(prev.cells[recId] || {}),
                    [day]: chosen
                  }
                }
              }));
            };

            const pendingSwaps = shiftSwapRequests.filter(sr => sr.status === 'pending');
            const currentAdmSwap = pendingSwaps.length > 0
              ? pendingSwaps[admSwapViewIndex % pendingSwaps.length]
              : null;
            const myRecSwaps = shiftSwapRequests.filter(
              sr => sr.requesterId === loggedInRec.id || sr.targetId === loggedInRec.id
            );

            const describeShiftCode = (c: MonthlyCellCode) =>
              c === '6' ? '06:00–14:00 (6)' : c === '14' ? '14:00–22:00 (14)' : c === '22' ? '22:00–06:00 (22)' : c === 'u' ? 'Urlop (u)' : 'Wolne';

            return (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg xl:text-xl font-bold text-[#E6EDF3]">Grafik Zmian Recepcji — Miesięczny</h2>
                    <p className="text-xs xl:text-sm text-[#9BA6B8]">
                      {isAdmin
                        ? 'ADM układa grafik szablonem lub ręcznie (z blokadą Kodeksu Pracy: zakaz 22→6 i <11h odpoczynku) oraz zatwierdza zamiany.'
                        : 'Grafik miesięczny przygotowany przez ADM. Możesz zgłosić zamianę zmiany zgodnie z polskim Kodeksem Pracy.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 bg-[#171A21] border border-[#343A48] rounded px-1.5 py-1">
                      <button
                        type="button"
                        aria-label="Poprzedni miesiąc grafiku"
                        onClick={() => switchRosterMonth(-1)}
                        className="p-1 rounded hover:bg-[#232730] text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono text-xs font-bold text-[#E6EDF3] px-2">{monthShort}</span>
                      <button
                        type="button"
                        aria-label="Następny miesiąc grafiku"
                        onClick={() => switchRosterMonth(1)}
                        className="p-1 rounded hover:bg-[#232730] text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {accountRole === 'reception' && (
                      <button
                        type="button"
                        onClick={() => {
                          const otherRec = receptionists.find(r => r.id !== loggedInRec.id) || receptionists[0];
                          setSwapDayA(highlightDay);
                          setSwapTargetRecId(otherRec.id);
                          setSwapDayB(null);
                          setSwapReason('');
                          setIsSwapModalOpen(true);
                        }}
                        className="px-3 py-1.5 rounded bg-[#323B76] border border-[#7986F7] text-[#E0E4FF] font-bold text-xs flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>Zamiana zmiany (Kodeks Pracy)</span>
                      </button>
                    )}

                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => setIsBlueprintModalOpen(true)}
                          className="px-3 py-1.5 rounded bg-[#323B76] border border-[#7986F7] text-[#E0E4FF] font-bold text-xs flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Szablon grafiku (ADM)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveMonthlyRoster()}
                          className="px-3 py-1.5 rounded bg-[#66C0F4] text-[#0B1926] font-bold text-xs flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Zapisz grafik (ADM)</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {scheduleSaveNotice && (
                  <div className="px-3.5 py-2 rounded bg-[#143D28] border border-[#22C55E]/40 text-xs text-[#86EFAC] font-semibold flex items-center justify-between gap-2">
                    <span>{scheduleSaveNotice}</span>
                    <button type="button" onClick={() => setScheduleSaveNotice('')} className="text-[#86EFAC] hover:text-white cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* ADM: ONLY ONE Clear Decision Box for Pending Shift Swap */}
                {isAdmin && currentAdmSwap && (() => {
                  const reqRec = receptionists.find(r => r.id === currentAdmSwap.requesterId);
                  const tgtRec = receptionists.find(r => r.id === currentAdmSwap.targetId);
                  const reqName = reqRec?.name || currentAdmSwap.requesterId;
                  const tgtName = tgtRec?.name || currentAdmSwap.targetId;
                  const safePos = (admSwapViewIndex % pendingSwaps.length) + 1;

                  return (
                    <div className="bg-[#171A21] border-2 border-[#F59E0B]/70 rounded-xl p-4 flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#343A48]">
                        <div className="flex items-center gap-2">
                          <Bell className="w-4 h-4 text-[#FDE68A]" />
                          <h3 className="text-sm font-bold text-[#FDE68A]">
                            Prośba o zamianę dyżuru — Decyzja ADM
                          </h3>
                          <span className="px-2 py-0.5 rounded bg-[#143D28] text-[#86EFAC] text-[11px] font-semibold">
                            Zgodne z Kodeksem Pracy (brak 22→6)
                          </span>
                        </div>
                        {pendingSwaps.length > 1 && (
                          <div className="flex items-center gap-1.5 text-xs font-mono text-[#9BA6B8]">
                            <button
                              type="button"
                              aria-label="Poprzedni wniosek"
                              onClick={() => setAdmSwapViewIndex(prev => (prev - 1 + pendingSwaps.length) % pendingSwaps.length)}
                              className="p-1 rounded bg-[#232730] hover:bg-[#323B76] text-[#E6EDF3] cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <span>Wniosek {safePos} z {pendingSwaps.length}</span>
                            <button
                              type="button"
                              aria-label="Następny wniosek"
                              onClick={() => setAdmSwapViewIndex(prev => (prev + 1) % pendingSwaps.length)}
                              className="p-1 rounded bg-[#232730] hover:bg-[#323B76] text-[#E6EDF3] cursor-pointer"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-center">
                        <div className="p-3 rounded-lg bg-[#232730] border border-[#343A48]">
                          <p className="text-[11px] uppercase text-[#9BA6B8] font-bold">Zgłaszający (oddaje zmianę)</p>
                          <p className="text-sm font-bold text-[#E6EDF3] mt-0.5">{reqName}</p>
                          <p className="text-xs font-mono text-[#66C0F4] mt-1">
                            Dzień {currentAdmSwap.requesterDay} · {describeShiftCode(currentAdmSwap.requesterShift)}
                          </p>
                        </div>

                        <div className="flex items-center justify-center">
                          <span className="w-9 h-9 rounded-full bg-[#323B76] border border-[#7986F7] text-[#E0E4FF] flex items-center justify-center">
                            <ArrowRightLeft className="w-4 h-4" />
                          </span>
                        </div>

                        <div className="p-3 rounded-lg bg-[#232730] border border-[#343A48]">
                          <p className="text-[11px] uppercase text-[#9BA6B8] font-bold">Osoba do zamiany (w zamian)</p>
                          <p className="text-sm font-bold text-[#E6EDF3] mt-0.5">{tgtName}</p>
                          <p className="text-xs font-mono text-[#86EFAC] mt-1">
                            Dzień {currentAdmSwap.targetDay} · {describeShiftCode(currentAdmSwap.targetShift)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <p className="text-xs text-[#9BA6B8]">
                          {currentAdmSwap.reason ? (
                            <>Uwaga: <span className="text-[#E6EDF3] font-medium">„{currentAdmSwap.reason}”</span></>
                          ) : (
                            'Po akceptacji grafik obu osób zostanie zaktualizowany automatycznie.'
                          )}
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDecideSwapRequest(currentAdmSwap, 'rejected')}
                            className="px-4 py-2 rounded bg-[#691B1B] border border-[#EF4444]/60 text-[#FECACA] text-xs font-bold hover:opacity-90 cursor-pointer"
                          >
                            Odrzuć
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDecideSwapRequest(currentAdmSwap, 'accepted')}
                            className="px-4 py-2 rounded bg-[#143D28] border border-[#22C55E] text-[#86EFAC] text-xs font-bold hover:opacity-90 cursor-pointer"
                          >
                            Zaakceptuj zamianę
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Receptionists: Compact status of their own swap requests */}
                {!isAdmin && myRecSwaps.length > 0 && (
                  <div className="bg-[#171A21] border border-[#343A48] rounded-lg p-3 flex flex-col gap-2">
                    <h3 className="text-xs font-bold uppercase text-[#66C0F4]">Twoje wnioski o zamianę zmian</h3>
                    <div className="flex flex-wrap gap-2">
                      {myRecSwaps.slice(0, 4).map(sr => {
                        const reqName = receptionists.find(r => r.id === sr.requesterId)?.shortName || sr.requesterId;
                        const tgtName = receptionists.find(r => r.id === sr.targetId)?.shortName || sr.targetId;
                        return (
                          <div key={sr.id} className="px-3 py-2 rounded bg-[#232730] border border-[#343A48] flex items-center gap-2 text-xs">
                            <span className="font-semibold text-[#E6EDF3]">
                              {reqName} (dz. {sr.requesterDay}: {sr.requesterShift || 'wolne'}) ⇄ {tgtName} (dz. {sr.targetDay}: {sr.targetShift || 'wolne'})
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              sr.status === 'accepted'
                                ? 'bg-[#143D28] text-[#86EFAC]'
                                : sr.status === 'rejected'
                                ? 'bg-[#691B1B] text-[#FECACA]'
                                : 'bg-[#422B08] text-[#FDE68A]'
                            }`}>
                              {sr.status === 'accepted' ? 'Zaakceptowano' : sr.status === 'rejected' ? 'Odrzucono' : 'Oczekuje ADM'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Full Monthly Roster Matrix (Styled after gru.26 screenshot) */}
                <div className="bg-[#181A1F] border border-[#343A48] rounded-lg overflow-x-auto">
                  <table className="w-full border-collapse text-[11px] font-mono select-none">
                    <thead>
                      <tr className="border-b border-[#343A48]">
                        <th className="px-2 py-1.5 bg-[#111317] text-[#E6EDF3] text-left font-bold border-r border-[#343A48] min-w-[105px]">
                          {monthShort}
                        </th>
                        <th className="px-1.5 py-1.5 bg-[#44472B] text-[#E6EDF3] text-center font-bold border-r border-[#343A48] w-12">
                          Etat
                        </th>
                        {Array.from({ length: daysCount }).map((_, idx) => {
                          const d = idx + 1;
                          const isWknd = isWeekendOrHolidayDay(monthlyRoster.monthKey, d);
                          const isHi = d === highlightDay;
                          return (
                            <th
                              key={d}
                              className={`w-7 py-1.5 text-center font-bold border-r border-[#343A48] ${
                                isHi
                                  ? 'bg-[#2D4F3E] text-[#E6EDF3]'
                                  : isWknd
                                  ? 'bg-[#4E3436] text-[#FECACA]'
                                  : 'bg-[#1C1F26] text-[#E6EDF3]'
                              }`}
                            >
                              {d}
                            </th>
                          );
                        })}
                        <th className="px-2 py-1 bg-[#435066] text-[#E6EDF3] text-center font-sans text-[10px] leading-tight border-r border-[#343A48] min-w-[74px]">
                          Prze-<br />pracowane
                        </th>
                        <th className="px-2 py-1 bg-[#44472B] text-[#FECACA] text-center font-sans text-[10px] border-r border-[#343A48] min-w-[52px]">
                          norma
                        </th>
                        <th className="px-2 py-1 bg-[#262932] text-[#F9A8D4] text-center font-sans text-[10px] leading-tight min-w-[82px]">
                          Nadgodziny/<br />Ponad wymiar
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#343A48]">
                      {receptionists.map(rec => {
                        const rowCells = monthlyRoster.cells[rec.id] || {};
                        const etat = monthlyRoster.etats[rec.id] ?? 1;
                        let workedHours = 0;
                        for (let d = 1; d <= daysCount; d++) {
                          const c = rowCells[d];
                          if (c === '6' || c === '14' || c === '22' || c === 'u') {
                            workedHours += 8;
                          }
                        }
                        const normaHours = Math.round(fullTimeNormaHours * etat);
                        const overtime = workedHours - normaHours;
                        const isMe = !isAdmin && accountRole === 'reception' && rec.id === loggedInRec.id;

                        return (
                          <tr key={rec.id} className={isMe ? 'ring-1 ring-inset ring-[#66C0F4]/60' : ''}>
                            <td className={`px-2 py-1.5 font-sans font-semibold border-r border-[#343A48] truncate ${isMe ? 'bg-[#1B2A38] text-[#66C0F4]' : 'bg-[#1C1F26] text-[#E6EDF3]'}`}>
                              {rec.shortName}
                            </td>
                            <td className="px-1 py-1 bg-[#44472B] text-[#E6EDF3] text-right font-bold border-r border-[#343A48]">
                              {isAdmin ? (
                                <select
                                  value={etat}
                                  onChange={e => {
                                    const val = Number(e.target.value);
                                    setMonthlyRoster(prev => ({
                                      ...prev,
                                      etats: { ...prev.etats, [rec.id]: val }
                                    }));
                                  }}
                                  className="bg-transparent text-right w-full text-[#E6EDF3] cursor-pointer focus:outline-none"
                                >
                                  <option value={1} className="bg-[#232730]">1</option>
                                  <option value={0.75} className="bg-[#232730]">0,75</option>
                                  <option value={0.5} className="bg-[#232730]">0,5</option>
                                </select>
                              ) : (
                                <span>{String(etat).replace('.', ',')}</span>
                              )}
                            </td>

                            {Array.from({ length: daysCount }).map((_, idx) => {
                              const d = idx + 1;
                              const code = rowCells[d] || '';
                              const isWknd = isWeekendOrHolidayDay(monthlyRoster.monthKey, d);
                              const isHi = d === highlightDay;

                              let cellBg = 'bg-[#22252D]';
                              if (code === 'u') cellBg = 'bg-[#435066] text-[#E0E7FF] font-bold';
                              else if (isHi) cellBg = 'bg-[#2D4F3E] text-[#E6EDF3]';
                              else if (isWknd) cellBg = 'bg-[#4E3436] text-[#E6EDF3]';

                              return (
                                <td
                                  key={d}
                                  onClick={() => cycleMonthlyCell(rec.id, d)}
                                  title={
                                    isAdmin
                                      ? `Kliknij, aby zmienić dyżur (${rec.shortName}, dz. ${d})`
                                      : `${rec.shortName} · dzień ${d}: ${code ? (code === 'u' ? 'Urlop' : `Zmiana ${code}`) : 'Wolne'}`
                                  }
                                  className={`py-1.5 text-center border-r border-[#343A48] ${cellBg} ${isAdmin ? 'cursor-pointer hover:brightness-125' : ''}`}
                                >
                                  {code}
                                </td>
                              );
                            })}

                            <td className="px-2 py-1.5 bg-[#435066] text-[#E6EDF3] text-right font-bold border-r border-[#343A48] tabular-nums">
                              {workedHours}
                            </td>
                            <td className="px-2 py-1.5 bg-[#44472B] text-[#E6EDF3] text-right font-bold border-r border-[#343A48] tabular-nums">
                              {normaHours}
                            </td>
                            <td className={`px-2 py-1.5 bg-[#22252D] text-right font-bold tabular-nums ${overtime > 0 ? 'text-[#F9A8D4]' : overtime < 0 ? 'text-[#9BA6B8]' : 'text-[#E6EDF3]'}`}>
                              {overtime}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Legend + 6 Receptionists Roster Management */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9BA6B8]">
                  <div className="flex flex-wrap items-center gap-3">
                    <span><strong className="text-[#E6EDF3]">6</strong> = 06:00–14:00 (8h)</span>
                    <span><strong className="text-[#E6EDF3]">14</strong> = 14:00–22:00 (8h)</span>
                    <span><strong className="text-[#E6EDF3]">22</strong> = 22:00–06:00 (8h)</span>
                    <span className="inline-flex items-center gap-1"><span className="px-1.5 bg-[#435066] text-[#E0E7FF] font-mono rounded-xs">u</span> Urlop</span>
                    <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 bg-[#4E3436] rounded-xs inline-block" /> Weekend / Święto</span>
                    <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 bg-[#2D4F3E] rounded-xs inline-block" /> Bieżący dzień</span>
                  </div>
                  <span>Zgodność z Kodeksem Pracy (min. 11h odpoczynku dobowego i 35h tygodniowego)</span>
                </div>

                <div className="bg-[#171A21] border border-[#343A48] rounded-lg p-3">
                  <h3 className="text-xs font-bold text-[#9BA6B8] uppercase mb-2">
                    Zespół Recepcji (6 kont operatorów)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {receptionists.map((rec, idx) => (
                      <div key={rec.id} className="p-2.5 rounded bg-[#232730] border border-[#343A48] flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-mono text-[#9BA6B8]">Recepcjonista #{idx + 1}</span>
                          <span className="font-mono text-[#66C0F4]">Etat: {String(monthlyRoster.etats[rec.id] ?? 1).replace('.', ',')}</span>
                        </div>
                        {isAdmin ? (
                          <div className="grid grid-cols-3 gap-1.5">
                            <input
                              type="text"
                              value={rec.name}
                              onChange={e => {
                                const val = e.target.value;
                                setReceptionists(prev => prev.map(item => item.id === rec.id ? { ...item, name: val } : item));
                              }}
                              className="bg-[#171A21] border border-[#343A48] rounded px-2 py-1 text-xs text-[#E6EDF3]"
                              placeholder="Imię i nazwisko"
                            />
                            <input
                              type="text"
                              value={rec.shortName}
                              onChange={e => {
                                const val = e.target.value;
                                setReceptionists(prev => prev.map(item => item.id === rec.id ? { ...item, shortName: val } : item));
                              }}
                              className="bg-[#171A21] border border-[#343A48] rounded px-2 py-1 text-xs text-[#E6EDF3]"
                              placeholder="Skrót"
                            />
                            <input
                              type="text"
                              value={rec.phone}
                              onChange={e => {
                                const val = e.target.value;
                                setReceptionists(prev => prev.map(item => item.id === rec.id ? { ...item, phone: val } : item));
                              }}
                              className="bg-[#171A21] border border-[#343A48] rounded px-2 py-1 text-xs font-mono text-[#66C0F4]"
                              placeholder="Telefon"
                            />
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-xs text-[#E6EDF3]">{rec.name}</p>
                            <p className="text-xs font-mono text-[#66C0F4]">{rec.phone}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

        </main>
      </div>

      {/* Account Info & Quick Operator Switch Modal */}
      {isAccountModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="bg-[#171A21] border border-[#343A48] rounded-lg shadow-xl w-full max-w-xl p-6">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#343A48]">
              <div>
                <h3 className="font-bold text-base text-[#E6EDF3]">Konto i Dyżur — {effectiveDormName}</h3>
                <p className="text-xs text-[#9BA6B8]">
                  {isDeveloper
                    ? `Zalogowano na specjalne konto Developer (${devUsername}) z dostępem do Developer Studio.`
                    : isAdmin
                    ? 'Zalogowano na współdzielone konto ADM (3 pracowników administracji).'
                    : isTechnician
                    ? 'Konto Technika / Konserwatora (zarządzanie statusami i komentarzami usterek).'
                    : 'Aktywna zmiana przypisana automatycznie według grafiku ADM.'}
                </p>
              </div>
              <button onClick={() => setIsAccountModalOpen(false)} className="text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {isDeveloper ? (
              <div className="flex flex-col gap-4 bg-[#291742]/60 border border-[#A855F7]/60 rounded-md p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs text-[#E9D5FF] font-bold">
                    <Code2 className="w-4 h-4 text-[#C084FC]" />
                    <span>Developer · {devUsername} (Pełny dostęp)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAccountModalOpen(false);
                      setActiveTab('dev-studio');
                    }}
                    className="px-3 py-1.5 rounded bg-[#9333EA] hover:bg-[#7E22CE] text-white text-xs font-bold cursor-pointer"
                  >
                    Otwórz Developer Studio
                  </button>
                </div>
                <p className="text-xs text-[#E9D5FF]/80">
                  Masz pełne uprawnienia do edycji nazwy i adresu domu studenckiego, etykiet przycisków, kolorów aplikacji, a także funkcji ADM i Serwisu.
                </p>
              </div>
            ) : isAdmin ? (
              <div className="flex flex-col gap-4 bg-[#232730] border border-[#343A48] rounded-md p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs text-[#FDE68A] font-semibold">
                    <Shield className="w-4 h-4" />
                    <span>ADM · Konto współdzielone (3 osoby jednocześnie)</span>
                  </span>
                  <span className="font-mono text-xs text-[#9BA6B8]">Pn–Pt · 07:00–15:00</span>
                </div>
                <div>
                  <label htmlFor="adm-operator-label" className="block text-xs text-[#9BA6B8] mb-1">Podpis w dzienniku</label>
                  <input
                    id="adm-operator-label"
                    type="text"
                    value={admOperatorLabel}
                    onChange={e => setAdmOperatorLabel(e.target.value)}
                    className="w-full bg-[#171A21] border border-[#343A48] rounded px-3 py-1.5 text-xs text-[#E6EDF3]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#343A48]">
                  <div>
                    <label htmlFor="dorm-name-input" className="block text-xs text-[#9BA6B8] mb-1">Nazwa domu studenckiego</label>
                    <input
                      id="dorm-name-input"
                      type="text"
                      value={dormName}
                      onChange={e => setDormName(e.target.value)}
                      placeholder={DEFAULT_DORM_NAME}
                      className="w-full bg-[#171A21] border border-[#343A48] focus:border-[#66C0F4] outline-none rounded px-3 py-1.5 text-xs text-[#E6EDF3]"
                    />
                  </div>
                  <div>
                    <label htmlFor="dorm-address-input" className="block text-xs text-[#9BA6B8] mb-1">Adres domu studenckiego</label>
                    <input
                      id="dorm-address-input"
                      type="text"
                      value={dormAddress}
                      onChange={e => setDormAddress(e.target.value)}
                      placeholder={DEFAULT_DORM_ADDRESS}
                      className="w-full bg-[#171A21] border border-[#343A48] focus:border-[#66C0F4] outline-none rounded px-3 py-1.5 text-xs text-[#E6EDF3]"
                    />
                  </div>
                </div>
                <div className="pt-2 border-t border-[#343A48] text-xs text-[#9BA6B8]">
                  <span className="font-semibold text-[#FDE68A]">Uprawnienia ADM:</span> miesięczny grafik zmian + akceptacja zamian KP, dodawanie studentów i gości UAM, konfiguracja pokoi, nazwa i adres obiektu, hasła systemowe.
                </div>
              </div>
            ) : isTechnician ? (
              <div className="flex flex-col gap-4 bg-[#232730] border border-[#343A48] rounded-md p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-[#E6EDF3]">{loggedInTech.name}</p>
                    <p className="text-xs text-[#9BA6B8]">{loggedInTech.roleTitle}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-[#422B08] text-[#FDE68A] font-mono text-xs font-bold">
                    {loggedInTech.phone}
                  </span>
                </div>
                <p className="text-xs text-[#9BA6B8]">
                  Wyłącznie konto technika ma uprawnienia do zmiany statusów usterek i dodawania komentarzy serwisowych w zakładce <button type="button" onClick={() => { setIsAccountModalOpen(false); setActiveTab('faults'); }} className="text-[#66C0F4] underline cursor-pointer">Usterki</button>.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-4 bg-[#232730] border border-[#343A48] rounded-md p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-[#E6EDF3]">{loggedInRec.name}</p>
                    <p className="text-xs text-[#9BA6B8]">Recepcjonista · Dostęp standardowy</p>
                  </div>
                  <span className="px-2.5 py-1 rounded bg-[#143D28] text-[#86EFAC] font-mono text-xs font-bold">
                    {activeScheduleSummary}
                  </span>
                </div>
                <p className="text-xs text-[#9BA6B8]">
                  Grafik miesięczny ustala ADM. W zakładce <button type="button" onClick={() => { setIsAccountModalOpen(false); setActiveTab('shifts'); }} className="text-[#66C0F4] underline cursor-pointer">grafik-zmian</button> możesz złożyć wniosek o zamianę zgodnie z Kodeksem Pracy.
                </p>
              </div>
            )}

            {/* Direct Developer Login from inside the app */}
            {!isDeveloper && (
              <form
                onSubmit={handleDevLoginSubmit}
                className="mt-4 p-4 rounded-md bg-[#291742]/45 border border-[#A855F7]/50 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#E9D5FF]">
                    <Code2 className="w-4 h-4 text-[#C084FC]" />
                    <span>
                      {devAuthStatus?.configured === false
                        ? 'Utwórz i zaloguj konto Developer'
                        : 'Przełącz na konto Developer (Developer Studio)'}
                    </span>
                  </span>
                  <span className="text-[10px] font-mono text-[#C084FC]">DEV</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required={devAuthStatus?.mode !== 'env' || devAuthStatus?.hasCustomUsername !== false}
                    value={devLoginUsername}
                    onChange={e => setDevLoginUsername(e.target.value)}
                    placeholder="Login Developer (np. developer)"
                    aria-label="Login Developer"
                    className="bg-[#171A21] border border-[#343A48] focus:border-[#A855F7] outline-none rounded px-2.5 py-1.5 text-xs text-[#E6EDF3]"
                  />
                  <input
                    type={showDevPassword ? 'text' : 'password'}
                    required
                    value={devLoginPassword}
                    onChange={e => setDevLoginPassword(e.target.value)}
                    placeholder="Hasło Developer"
                    aria-label="Hasło Developer"
                    className="bg-[#171A21] border border-[#343A48] focus:border-[#A855F7] outline-none rounded px-2.5 py-1.5 text-xs text-[#E6EDF3]"
                  />
                </div>
                {devAuthStatus?.configured === false && (
                  <input
                    type={showDevPassword ? 'text' : 'password'}
                    required
                    value={devLoginConfirm}
                    onChange={e => setDevLoginConfirm(e.target.value)}
                    placeholder="Powtórz hasło Developer"
                    aria-label="Powtórz hasło Developer"
                    className="bg-[#171A21] border border-[#343A48] focus:border-[#A855F7] outline-none rounded px-2.5 py-1.5 text-xs text-[#E6EDF3]"
                  />
                )}
                {devAuthError && (
                  <p className="text-xs text-[#F87171]">{devAuthError}</p>
                )}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDevPassword(prev => !prev)}
                    className="text-[11px] text-[#C084FC] hover:underline cursor-pointer"
                  >
                    {showDevPassword ? 'Ukryj hasło' : 'Pokaż hasło'}
                  </button>
                  <button
                    type="submit"
                    disabled={devAuthLoading}
                    className="px-3 py-1.5 rounded bg-[#9333EA] hover:bg-[#7E22CE] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {devAuthLoading
                      ? 'Weryfikacja...'
                      : devAuthStatus?.configured === false
                      ? 'Utwórz i zaloguj jako Developer'
                      : 'Zaloguj jako Developer'}
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 mt-5">
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2 rounded bg-[#691B1B] text-[#FECACA] text-xs font-bold flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Wyloguj / Zmień konto (Recepcja ↔ Technik ↔ ADM ↔ Developer)</span>
              </button>
              <button
                type="button"
                onClick={() => setIsAccountModalOpen(false)}
                className="px-4 py-2 rounded bg-[#66C0F4] text-[#0B1926] text-xs font-bold hover:opacity-90 cursor-pointer"
              >
                Zamknij
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fault Detail Popup (Technician ONLY comments & status change) */}
      {selectedFaultId && (() => {
        const fault = faults.find(f => f.id === selectedFaultId);
        if (!fault) return null;
        return (
          <div
            onClick={() => setSelectedFaultId(null)}
            className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          >
            <article
              onClick={e => e.stopPropagation()}
              className="bg-[#171A21] border border-[#343A48] rounded-xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto p-6 flex flex-col gap-4"
            >
              <header className="pb-3 border-b border-[#343A48] flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded bg-[#323B76] text-[#E0E4FF] font-mono text-xs font-bold">
                      {fault.room}
                    </span>
                    <span className="text-xs font-mono text-[#9BA6B8]">{fault.date}</span>
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                      fault.status === 'wykonane'
                        ? 'bg-[#143D28] text-[#86EFAC]'
                        : 'bg-[#691B1B] text-[#FECACA]'
                    }`}>
                      {fault.status}
                    </span>
                  </div>

                  {/* Editable Fault Name — available to Technicians, ADM and Reception */}
                  {isEditingFaultDesc ? (
                    <div className="mt-2 flex flex-col gap-2">
                      <input
                        type="text"
                        value={faultDescDraft}
                        onChange={e => setFaultDescDraft(e.target.value)}
                        aria-label="Nowa nazwa usterki"
                        className="w-full bg-[#232730] border border-[#66C0F4] rounded px-3 py-1.5 text-sm text-[#E6EDF3]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!faultDescDraft.trim()}
                          onClick={() => {
                            if (!faultDescDraft.trim()) return;
                            setFaults(prev =>
                              prev.map(item =>
                                item.id === fault.id ? { ...item, desc: faultDescDraft.trim() } : item
                              )
                            );
                            setIsEditingFaultDesc(false);
                          }}
                          className="px-3 py-1 rounded bg-[#66C0F4] text-[#0B1926] text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Zapisz nazwę
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingFaultDesc(false);
                            setFaultDescDraft(fault.desc);
                          }}
                          className="px-3 py-1 rounded bg-[#232730] border border-[#343A48] text-xs text-[#9BA6B8] cursor-pointer"
                        >
                          Anuluj
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-start justify-between gap-2">
                      <h3 className="font-bold text-base text-[#E6EDF3]">{fault.desc}</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setFaultDescDraft(fault.desc);
                          setIsEditingFaultDesc(true);
                        }}
                        className="px-2 py-1 rounded bg-[#232730] border border-[#343A48] hover:border-[#66C0F4] text-[11px] text-[#66C0F4] font-semibold shrink-0 cursor-pointer"
                      >
                        Zmień nazwę
                      </button>
                    </div>
                  )}

                  <p className="text-xs text-[#9BA6B8] mt-1">
                    Zgłoszone przez: {fault.staff} · Wejście bez studenta: <strong className="text-[#E6EDF3]">{fault.consent}</strong> ({fault.when})
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Zamknij okno usterki"
                  onClick={() => {
                    setSelectedFaultId(null);
                    setIsEditingFaultDesc(false);
                  }}
                  className="p-1.5 rounded text-[#9BA6B8] hover:text-[#E6EDF3] hover:bg-[#232730] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </header>

              {/* Status Control — ONLY Technicians ('oczekuje' or 'wykonane') */}
              <div className="p-3 rounded bg-[#232730] border border-[#343A48] flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-[#9BA6B8] flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-[#FDE68A]" />
                    <span>Status naprawy</span>
                  </span>
                  {!isTechnician && (
                    <span className="text-[11px] text-[#9BA6B8]">Zmiana dostępna tylko dla Technika</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(['oczekuje', 'wykonane'] as const).map(st => (
                    <button
                      key={st}
                      type="button"
                      disabled={!isTechnician}
                      onClick={() => {
                        if (!isTechnician) return;
                        setFaults(prev => prev.map(item => item.id === fault.id ? { ...item, status: st } : item));
                      }}
                      className={`py-2 px-3 rounded text-xs font-bold border transition-colors ${
                        fault.status === st
                          ? st === 'wykonane'
                            ? 'bg-[#143D28] border-[#22C55E] text-[#86EFAC]'
                            : 'bg-[#691B1B] border-[#EF4444] text-[#FECACA]'
                          : 'bg-[#171A21] border-[#343A48] text-[#9BA6B8]'
                      } ${isTechnician ? 'cursor-pointer hover:opacity-90' : 'opacity-60 cursor-not-allowed'}`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Technician Comments */}
              <div className="flex flex-col gap-2">
                <h4 className="text-xs font-bold uppercase text-[#9BA6B8] flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[#66C0F4]" />
                  <span>Komentarze serwisu ({fault.comments?.length || 0})</span>
                </h4>

                <div className="flex flex-col gap-2 max-h-48 overflow-y-auto">
                  {fault.comments && fault.comments.length > 0 ? (
                    fault.comments.map(c => (
                      <div key={c.id} className="p-2.5 rounded bg-[#232730] border border-[#343A48] text-xs">
                        <div className="flex items-center justify-between text-[11px] text-[#9BA6B8] mb-1">
                          <span className="font-bold text-[#FDE68A]">{c.author}</span>
                          <span className="font-mono">{c.timestamp}</span>
                        </div>
                        <p className="text-[#E6EDF3]">{c.text}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-[#9BA6B8] p-2.5 rounded bg-[#232730]/60 border border-[#343A48]">
                      Brak komentarzy technika dla tego zgłoszenia.
                    </p>
                  )}
                </div>

                {isTechnician ? (
                  <div className="flex flex-col gap-2 pt-2 border-t border-[#343A48]">
                    <textarea
                      rows={2}
                      value={faultCommentDraft}
                      onChange={e => setFaultCommentDraft(e.target.value)}
                      placeholder="Dodaj komentarz techniczny (np. wymieniono uszczelkę, zamówiono część)..."
                      className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs text-[#E6EDF3]"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={!faultCommentDraft.trim()}
                        onClick={() => {
                          if (!faultCommentDraft.trim()) return;
                          const now = new Date();
                          const pad = (n: number) => String(n).padStart(2, '0');
                          const ts = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
                          const newComment: FaultComment = {
                            id: 'fc_' + Math.random().toString(36).substring(2, 8),
                            author: activeUserName,
                            timestamp: ts,
                            text: faultCommentDraft.trim()
                          };
                          setFaults(prev =>
                            prev.map(item =>
                              item.id === fault.id
                                ? { ...item, comments: [...(item.comments || []), newComment] }
                                : item
                            )
                          );
                          setFaultCommentDraft('');
                        }}
                        className="px-3 py-1.5 rounded bg-[#F59E0B] text-[#111827] text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Dodaj komentarz technika
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#9BA6B8] pt-1">
                    Dodawanie komentarzy technicznych i zmiana statusu dostępne wyłącznie po zalogowaniu jako Technik / Konserwator.
                  </p>
                )}
              </div>
            </article>
          </div>
        );
      })()}

      {/* Pitch Calendar Date Popup (06:00–22:00 Hours + Live Wing/Room Autocomplete Floors 2–5) */}
      {pitchSlotModal && (() => {
        const rawInput = pitchSlotModal.room.trim().toUpperCase();
        // Support typing "N", "N.", "N.2", "N2", "N.2.06"
        const normalizedPrefix = rawInput.length >= 2 && /^[NESW]\d/.test(rawInput)
          ? `${rawInput[0]}.${rawInput.slice(1)}`
          : rawInput;
        const firstWingLetter = normalizedPrefix.charAt(0);
        const hasWingFilter = ['N', 'E', 'S', 'W'].includes(firstWingLetter);

        const wingFilteredStudents = hasWingFilter
          ? activeResidents
              .filter(r => r.floor >= 2 && r.floor <= 5)
              .filter(r => r.room.toUpperCase().startsWith(normalizedPrefix))
              .slice()
              .sort((a, b) => a.floor - b.floor || a.room.localeCompare(b.room))
          : [];

        const exactHosts = activeResidents.filter(r => r.room.toUpperCase() === normalizedPrefix);
        const chosenStudent =
          activeResidents.find(h => h.id === pitchSlotModal.studentId) ||
          exactHosts[0] ||
          (wingFilteredStudents.length === 1 ? wingFilteredStudents[0] : null);

        const validEndOptions = PITCH_HOUR_VALUES.filter(h => h > pitchSlotModal.startTime);
        const timeValid = pitchSlotModal.startTime < pitchSlotModal.endTime;

        return (
          <div
            onClick={() => setPitchSlotModal(null)}
            className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-[#171A21] border border-[#343A48] rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#343A48]">
                <div>
                  <h3 className="font-bold text-base text-[#E6EDF3]">
                    {pitchSlotModal.editId ? 'Edytuj rezerwację boiska' : 'Nowa rezerwacja boiska'}
                  </h3>
                  <p className="text-xs font-mono text-[#66C0F4]">
                    Data: {pitchSlotModal.date} · Otwarte 06:00–22:00
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Zamknij okno rezerwacji"
                  onClick={() => setPitchSlotModal(null)}
                  className="text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-col gap-3">
                {/* Hour selection (06:00–22:00) */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pitch-start-time" className="block text-xs text-[#9BA6B8] mb-1">
                      Godzina od (06:00–21:30)
                    </label>
                    <select
                      id="pitch-start-time"
                      value={pitchSlotModal.startTime}
                      onChange={e => {
                        const nextStart = e.target.value;
                        const nextEnds = PITCH_HOUR_VALUES.filter(h => h > nextStart);
                        const nextEnd = pitchSlotModal.endTime > nextStart ? pitchSlotModal.endTime : (nextEnds[0] || '22:00');
                        setPitchSlotModal({ ...pitchSlotModal, startTime: nextStart, endTime: nextEnd });
                      }}
                      className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs font-mono text-[#E6EDF3]"
                    >
                      {PITCH_HOUR_VALUES.slice(0, -1).map(h => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pitch-end-time" className="block text-xs text-[#9BA6B8] mb-1">
                      Godzina do (max 22:00)
                    </label>
                    <select
                      id="pitch-end-time"
                      value={pitchSlotModal.endTime}
                      onChange={e => setPitchSlotModal({ ...pitchSlotModal, endTime: e.target.value })}
                      className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs font-mono text-[#E6EDF3]"
                    >
                      {validEndOptions.map(h => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Room input + Dynamic Wing Student List (Floors 2–5) */}
                <div>
                  <label htmlFor="pitch-room-input" className="block text-xs text-[#9BA6B8] mb-1">
                    Numer pokoju (wpisz literę skrzydła: N, E, S lub W, np. N lub N.2.06)
                  </label>
                  <input
                    id="pitch-room-input"
                    type="text"
                    value={pitchSlotModal.room}
                    onChange={e => {
                      const nextRoom = e.target.value.toUpperCase();
                      const norm = nextRoom.length >= 2 && /^[NESW]\d/.test(nextRoom)
                        ? `${nextRoom[0]}.${nextRoom.slice(1)}`
                        : nextRoom;
                      const firstExact = activeResidents.find(r => r.room.toUpperCase() === norm.trim());
                      setPitchSlotModal({
                        ...pitchSlotModal,
                        room: nextRoom,
                        studentId: firstExact?.id || ''
                      });
                    }}
                    placeholder="Wpisz N, E, S lub W..."
                    className="w-full bg-[#232730] border border-[#343A48] focus:border-[#66C0F4] rounded px-3 py-2 text-sm font-mono text-[#E6EDF3]"
                  />

                  {hasWingFilter && (
                    <div className="mt-2 bg-[#14171D] border border-[#343A48] rounded-md overflow-hidden">
                      <div className="px-3 py-1.5 bg-[#232730] border-b border-[#343A48] flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#66C0F4]">
                          Studenci skrzydła {firstWingLetter} (piętra 2–5)
                        </span>
                        <span className="font-mono text-[#9BA6B8]">
                          {wingFilteredStudents.length} pasujących
                        </span>
                      </div>
                      <div className="max-h-40 overflow-y-auto divide-y divide-[#343A48]/70">
                        {wingFilteredStudents.length > 0 ? (
                          wingFilteredStudents.map(st => {
                            const isPicked = chosenStudent?.id === st.id;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() =>
                                  setPitchSlotModal({
                                    ...pitchSlotModal,
                                    room: st.room,
                                    studentId: st.id
                                  })
                                }
                                className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  isPicked
                                    ? 'bg-[#323B76] text-[#E0E4FF]'
                                    : 'hover:bg-[#232730] text-[#E6EDF3]'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span className="font-mono font-bold text-[#66C0F4] shrink-0">{st.room}</span>
                                  <span className="font-medium truncate">{st.name}</span>
                                </span>
                                <span className="font-mono text-[10px] text-[#9BA6B8] shrink-0">Piętro +{st.floor}</span>
                              </button>
                            );
                          })
                        ) : (
                          <p className="px-3 py-2.5 text-xs text-[#9BA6B8]">
                            Brak zameldowanych studentów pasujących do „{normalizedPrefix}” na piętrach 2–5.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs text-[#9BA6B8] mb-1">Wybrany student</label>
                  <div className={`px-3 py-2 rounded border text-xs font-semibold ${
                    chosenStudent
                      ? 'bg-[#143D28]/50 border-[#22C55E]/40 text-[#86EFAC]'
                      : 'bg-[#232730] border-[#343A48] text-[#9BA6B8]'
                  }`}>
                    {chosenStudent
                      ? `${chosenStudent.name} (${chosenStudent.room})`
                      : 'Wpisz literę skrzydła (N, E, S, W) i wybierz studenta z listy powyżej.'}
                  </div>
                </div>

                <div>
                  <label htmlFor="pitch-equipment-select" className="block text-xs text-[#9BA6B8] mb-1">Wypożyczony sprzęt</label>
                  <select
                    id="pitch-equipment-select"
                    value={pitchSlotModal.equipment}
                    onChange={e => setPitchSlotModal({ ...pitchSlotModal, equipment: e.target.value })}
                    className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs text-[#E6EDF3]"
                  >
                    {PITCH_EQUIPMENT_OPTIONS.map(eq => (
                      <option key={eq} value={eq}>
                        {eq}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#343A48]">
                {pitchSlotModal.editId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPitch(prev => prev.filter(item => item.id !== pitchSlotModal.editId));
                      setPitchSlotModal(null);
                    }}
                    className="px-3 py-2 rounded bg-[#691B1B] text-[#FECACA] text-xs font-bold cursor-pointer"
                  >
                    Usuń rezerwację
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPitchSlotModal(null)}
                    className="px-4 py-2 rounded border border-[#343A48] bg-[#232730] text-xs font-semibold cursor-pointer"
                  >
                    Anuluj
                  </button>
                  <button
                    type="button"
                    disabled={!chosenStudent || !timeValid}
                    onClick={() => {
                      if (!chosenStudent || !timeValid) return;
                      const entry: PitchReservationItem = {
                        id: pitchSlotModal.editId || 'p_' + Math.random().toString(36).substring(2, 8),
                        date: pitchSlotModal.date,
                        timeSlot: `${pitchSlotModal.startTime}–${pitchSlotModal.endTime}`,
                        student: chosenStudent.name,
                        room: chosenStudent.room,
                        equipment: pitchSlotModal.equipment
                      };
                      setPitch(prev => [
                        entry,
                        ...prev.filter(item => item.id !== entry.id)
                      ]);
                      setPitchSlotModal(null);
                    }}
                    className="px-4 py-2 rounded bg-[#66C0F4] text-[#0B1926] text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Zapisz rezerwację
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ADM Shift Blueprint Modal (Weekly Template -> Generates Full Month under Polish Labor Law, blocking 22->6) */}
      {isAdmin && isBlueprintModalOpen && (() => {
        const dayOrder: DayKey[] = ['Pn', 'Wt', 'Sr', 'Cz', 'Pt', 'So', 'Nd'];
        const blueprintWarnings: string[] = [];
        for (let i = 0; i < dayOrder.length; i++) {
          const curDay = dayOrder[i];
          const nextDay = dayOrder[(i + 1) % dayOrder.length];
          const nightPerson = admBlueprint[curDay]['22'];
          const nextMorning = admBlueprint[nextDay]['6'];
          const nextAfternoon = admBlueprint[nextDay]['14'];
          const nightRecName = receptionists.find(r => r.id === nightPerson)?.shortName || nightPerson;
          if (nightPerson && nightPerson === nextMorning) {
            blueprintWarnings.push(`${nightRecName}: zabronione przejście 22 (${curDay}) → 6 (${nextDay}) — zostanie skorygowane wg Art. 132 KP.`);
          } else if (nightPerson && nightPerson === nextAfternoon) {
            blueprintWarnings.push(`${nightRecName}: za krótki odpoczynek 22 (${curDay}) → 14 (${nextDay}, 8h < 11h) — zostanie skorygowane.`);
          }
        }

        return (
          <div
            onClick={() => setIsBlueprintModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-[#171A21] border border-[#343A48] rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#343A48]">
                <div>
                  <h3 className="font-bold text-base text-[#E6EDF3]">
                    Szablon grafiku zmian (ADM) — {formatMonthShortLabel(monthlyRoster.monthKey)}
                  </h3>
                  <p className="text-xs text-[#9BA6B8]">
                    Ustaw wzorzec zmian (6 / 14 / 22) dla każdego dnia tygodnia. Generator automatycznie pilnuje polskiego Kodeksu Pracy (zakaz 22:00 → 06:00, min. 11h odpoczynku i max 5 dni z rzędu).
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Zamknij szablon grafiku"
                  onClick={() => setIsBlueprintModalOpen(false)}
                  className="text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="overflow-x-auto border border-[#343A48] rounded-lg">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#232730] border-b border-[#343A48] text-[#9BA6B8]">
                      <th className="px-3 py-2 text-left border-r border-[#343A48]">Dzień tygodnia</th>
                      <th className="px-3 py-2 text-left border-r border-[#343A48] font-mono text-[#66C0F4]">Zmiana 6 (06:00–14:00)</th>
                      <th className="px-3 py-2 text-left border-r border-[#343A48] font-mono text-[#86EFAC]">Zmiana 14 (14:00–22:00)</th>
                      <th className="px-3 py-2 text-left font-mono text-[#FDE68A]">Zmiana 22 (22:00–06:00)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#343A48]">
                    {DAY_COLUMNS.map(dayObj => {
                      const row = admBlueprint[dayObj.key];
                      return (
                        <tr key={dayObj.key} className="hover:bg-[#232730]/50">
                          <td className="px-3 py-2 font-bold text-[#E6EDF3] border-r border-[#343A48] whitespace-nowrap">
                            {dayObj.label}
                          </td>
                          {(['6', '14', '22'] as const).map(code => (
                            <td key={code} className="px-2.5 py-1.5 border-r last:border-r-0 border-[#343A48]">
                              <select
                                value={row[code]}
                                onChange={e => {
                                  const nextRecId = e.target.value;
                                  setAdmBlueprint(prev => ({
                                    ...prev,
                                    [dayObj.key]: {
                                      ...prev[dayObj.key],
                                      [code]: nextRecId
                                    }
                                  }));
                                }}
                                className="w-full bg-[#232730] border border-[#343A48] rounded px-2 py-1 text-xs text-[#E6EDF3]"
                              >
                                {receptionists.map(r => (
                                  <option key={r.id} value={r.id}>
                                    {r.shortName} (Etat {String(monthlyRoster.etats[r.id] ?? 1).replace('.', ',')})
                                  </option>
                                ))}
                              </select>
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {blueprintWarnings.length > 0 ? (
                <div className="p-3 rounded bg-[#422B08]/70 border border-[#F59E0B]/60 text-xs text-[#FDE68A] flex flex-col gap-1">
                  <p className="font-bold">Wykryto potencjalne kolizje Kodeksu Pracy w szablonie (zostaną automatycznie naprawione):</p>
                  {blueprintWarnings.map((w, idx) => (
                    <p key={idx} className="text-[11px]">• {w}</p>
                  ))}
                </div>
              ) : (
                <div className="p-2.5 rounded bg-[#143D28]/60 border border-[#22C55E]/40 text-xs text-[#86EFAC]">
                  Szablon tygodnia jest w 100% zgodny z Kodeksem Pracy (brak przejść 22:00 → 06:00 i zachowany odpoczynek dobowy).
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#343A48]">
                <button
                  type="button"
                  onClick={() => setAdmBlueprint(DEFAULT_ADM_BLUEPRINT)}
                  className="px-3 py-2 rounded border border-[#343A48] bg-[#232730] text-xs text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer"
                >
                  Przywróć domyślny szablon
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsBlueprintModalOpen(false)}
                    className="px-4 py-2 rounded border border-[#343A48] bg-[#232730] text-xs font-semibold cursor-pointer"
                  >
                    Anuluj
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const recIds = receptionists.map(r => r.id);
                      const { roster, adjustedCount } = generateMonthlyRosterFromBlueprint(
                        monthlyRoster.monthKey,
                        monthlyRoster.etats,
                        admBlueprint,
                        recIds
                      );
                      setMonthlyRoster(roster);
                      setIsBlueprintModalOpen(false);
                      setScheduleSaveNotice(
                        adjustedCount > 0
                          ? `Wygenerowano grafik z szablonu (Kodeks Pracy: automatycznie skorygowano ${adjustedCount} kolizji 22→6 / odpoczynku). Kliknij „Zapisz grafik (ADM)”, aby utrwalić.`
                          : `Wygenerowano pełny grafik miesiąca (${formatMonthShortLabel(roster.monthKey)}) z szablonu ADM (100% zgodny z Kodeksem Pracy).`
                      );
                    }}
                    className="px-4 py-2 rounded bg-[#66C0F4] text-[#0B1926] text-xs font-bold hover:opacity-90 cursor-pointer"
                  >
                    Wygeneruj grafik miesiąca (Kodeks Pracy)
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Receptionist Shift Swap Popup (Polish Labor Law / Kodeks Pracy Validator -> Sent to ADM) */}
      {isSwapModalOpen && accountRole === 'reception' && (() => {
        const daysCount = getDaysInMonth(monthlyRoster.monthKey);
        const myCells = monthlyRoster.cells[loggedInRec.id] || {};
        const targetRec = receptionists.find(r => r.id === swapTargetRecId) || receptionists.find(r => r.id !== loggedInRec.id) || receptionists[0];
        const targetCells = monthlyRoster.cells[targetRec.id] || {};
        const selectedEval = swapDayB !== null
          ? evaluateSwapUnderPolishLaw(monthlyRoster, loggedInRec.id, swapDayA, targetRec.id, swapDayB)
          : null;

        return (
          <div
            onClick={() => setIsSwapModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-[#171A21] border border-[#343A48] rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#343A48]">
                <div>
                  <h3 className="font-bold text-base text-[#E6EDF3]">Zamiana Zmiany — Weryfikacja Kodeksu Pracy</h3>
                  <p className="text-xs text-[#9BA6B8]">
                    Wybierz swoją datę z kalendarza oraz osobę do zamiany. System podświetli na zielono wyłącznie dni dozwolone przez polskie prawo pracy (Art. 128, 132 i 133 KP).
                  </p>
                </div>
                <button onClick={() => setIsSwapModalOpen(false)} className="text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Step 1: Pick YOUR day */}
              <div>
                <p className="text-xs font-bold text-[#66C0F4] uppercase mb-1.5">
                  1. Wybierz swój dzień w miesiącu {formatMonthShortLabel(monthlyRoster.monthKey)} ({loggedInRec.shortName})
                </p>
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: daysCount }).map((_, idx) => {
                    const d = idx + 1;
                    const code = myCells[d] || '';
                    const isSel = d === swapDayA;
                    const isLeave = code === 'u';
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={isLeave}
                        onClick={() => {
                          setSwapDayA(d);
                          setSwapDayB(null);
                        }}
                        className={`p-1.5 rounded border text-center font-mono text-[11px] cursor-pointer disabled:opacity-35 ${
                          isSel
                            ? 'bg-[#323B76] border-[#66C0F4] text-[#E0E4FF]'
                            : 'bg-[#232730] border-[#343A48] text-[#E6EDF3] hover:border-[#66C0F4]/50'
                        }`}
                      >
                        <div className="text-[10px] text-[#9BA6B8]">{d}</div>
                        <div className="font-bold">{code || '—'}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Pick Colleague */}
              <div>
                <label className="block text-xs font-bold text-[#66C0F4] uppercase mb-1.5">
                  2. Wybierz osobę do zamiany
                </label>
                <select
                  value={targetRec.id}
                  onChange={e => {
                    setSwapTargetRecId(e.target.value);
                    setSwapDayB(null);
                  }}
                  className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs text-[#E6EDF3]"
                >
                  {receptionists
                    .filter(r => r.id !== loggedInRec.id)
                    .map(r => (
                      <option key={r.id} value={r.id}>
                        {r.name} (Etat {String(monthlyRoster.etats[r.id] ?? 1).replace('.', ',')})
                      </option>
                    ))}
                </select>
              </div>

              {/* Step 3: Colleague Calendar showing Polish Labor Law Allowed Days */}
              <div>
                <p className="text-xs font-bold text-[#66C0F4] uppercase mb-1.5">
                  3. Dozwolone dni zamiany u {targetRec.shortName} (zielony = zgodne z Kodeksem Pracy)
                </p>
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: daysCount }).map((_, idx) => {
                    const d = idx + 1;
                    const code = targetCells[d] || '';
                    const check = evaluateSwapUnderPolishLaw(monthlyRoster, loggedInRec.id, swapDayA, targetRec.id, d);
                    const isChosen = swapDayB === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={!check.allowed}
                        title={check.reason}
                        onClick={() => setSwapDayB(d)}
                        className={`p-1.5 rounded border text-center font-mono text-[11px] transition-colors ${
                          isChosen
                            ? 'bg-[#22C55E] border-white text-[#0B1926] font-bold cursor-pointer'
                            : check.allowed
                            ? 'bg-[#143D28] border-[#22C55E]/70 text-[#86EFAC] hover:brightness-110 cursor-pointer'
                            : 'bg-[#1E2128] border-[#343A48] text-[#9BA6B8]/40 cursor-not-allowed'
                        }`}
                      >
                        <div className="text-[10px]">{d}</div>
                        <div className="font-bold">{code || '—'}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedEval && (
                <div className={`p-2.5 rounded border text-xs ${
                  selectedEval.allowed
                    ? 'bg-[#143D28]/60 border-[#22C55E]/50 text-[#86EFAC]'
                    : 'bg-[#691B1B]/50 border-[#EF4444]/50 text-[#FECACA]'
                }`}>
                  <strong>Podsumowanie:</strong> {loggedInRec.shortName} (dz. {swapDayA}: zm. {selectedEval.shiftA || 'wolne'}) ⇄ {targetRec.shortName} (dz. {swapDayB}: zm. {selectedEval.shiftB || 'wolne'}) — {selectedEval.reason}
                </div>
              )}

              <div>
                <label className="block text-xs text-[#9BA6B8] mb-1">Powód / uwaga dla ADM (opcjonalnie)</label>
                <input
                  type="text"
                  value={swapReason}
                  onChange={e => setSwapReason(e.target.value)}
                  placeholder="np. wizyta lekarska / zamiana koleżeńska"
                  className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs text-[#E6EDF3]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#343A48]">
                <button
                  type="button"
                  onClick={() => setIsSwapModalOpen(false)}
                  className="px-4 py-2 rounded border border-[#343A48] bg-[#232730] text-xs font-semibold cursor-pointer"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  disabled={!selectedEval?.allowed}
                  onClick={() => void handleSubmitSwapRequest()}
                  className="px-4 py-2 rounded bg-[#66C0F4] text-[#0B1926] text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  Wyślij prośbę do ADM
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Universal Quick Add Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[#171A21] border border-[#343A48] rounded-lg shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#343A48]">
              <h3 className="font-bold text-base text-[#E6EDF3]">
                {modalType === 'guest'
                  ? 'Goście w pokoju (max 2 / osobę)'
                  : modalType === 'fault'
                  ? 'Zgłoś usterkę'
                  : modalType === 'lost'
                  ? 'Zgłoś zgubioną kartę'
                  : modalType === 'resident'
                  ? 'Zamelduj nowego mieszkańca (ADM)'
                  : modalType === 'password'
                  ? 'Dodaj hasło systemowe (ADM)'
                  : 'Uprawnienie do klucza'}
              </h3>
              <button onClick={() => { setIsModalOpen(false); setModalError(''); }} className="text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-4">
              {modalType === 'guest' && (() => {
                const cleanRoom = formRoom.trim().toUpperCase();
                const roomHosts = activeResidents.filter(r => r.room === cleanRoom);
                return (
                  <>
                    <div>
                      <label className="block text-xs text-[#9BA6B8] mb-1">Pokój gospodarza</label>
                      <input
                        type="text"
                        value={formRoom}
                        onChange={e => setFormRoom(e.target.value.toUpperCase())}
                        placeholder="np. N.2.06"
                        className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs font-mono text-[#E6EDF3]"
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <p className="text-xs text-[#9BA6B8]">
                        Ustaw liczbę gości przypisaną do każdego mieszkańca pokoju (bez nazwisk, max 2/os.):
                      </p>
                      {roomHosts.length > 0 ? (
                        roomHosts.map(host => {
                          const gCount = residentGuests[host.id] || 0;
                          return (
                            <div key={host.id} className="p-2.5 rounded bg-[#232730] border border-[#343A48] flex items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-bold text-[#E6EDF3]">{host.name}</p>
                                <p className="text-[11px] text-[#9BA6B8]">{host.type}</p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => adjustResidentGuestCount(host.id, -1)}
                                  disabled={gCount <= 0}
                                  className="p-1 rounded bg-[#171A21] text-[#E6EDF3] disabled:opacity-30 cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="font-mono text-xs font-bold text-[#38BDF8] w-8 text-center">{gCount}/2</span>
                                <button
                                  type="button"
                                  onClick={() => adjustResidentGuestCount(host.id, 1)}
                                  disabled={gCount >= 2}
                                  className="p-1 rounded bg-[#171A21] text-[#E6EDF3] disabled:opacity-30 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <p className="text-xs text-[#F87171]">Brak zameldowanego studenta w pokoju {cleanRoom || '—'}.</p>
                      )}
                    </div>
                  </>
                );
              })()}

              {modalType === 'fault' && (() => {
                const allFaultRooms: string[] = [];
                for (const fl of [2, 3, 4, 5]) {
                  for (const wing of ['N', 'E', 'S', 'W'] as const) {
                    const [minR, maxR] = RESIDENTIAL_WING_BOUNDS[wing];
                    for (let n = minR; n <= maxR; n++) {
                      const rId = `${wing}.${fl}.${String(n).padStart(2, '0')}`;
                      allFaultRooms.push(rId);
                    }
                  }
                }
                if (formRoom && !allFaultRooms.includes(formRoom)) {
                  allFaultRooms.unshift(formRoom);
                }
                return (
                  <>
                    <div>
                      <label className="block text-xs text-[#9BA6B8] mb-1">Który pokój?</label>
                      <select
                        value={formRoom}
                        onChange={e => setFormRoom(e.target.value)}
                        className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs font-mono text-[#E6EDF3]"
                      >
                        {allFaultRooms.map(rId => (
                          <option key={rId} value={rId}>
                            {rId}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#9BA6B8] mb-1">Co się stało?</label>
                      <select
                        value={formFaultIssue}
                        onChange={e => setFormFaultIssue(e.target.value)}
                        className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs text-[#E6EDF3]"
                      >
                        {FAULT_ISSUE_OPTIONS.map(opt => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#9BA6B8] mb-1">Czy serwis może wejść bez obecności studenta?</label>
                      <select
                        value={formFaultConsent}
                        onChange={e => setFormFaultConsent(e.target.value === 'nie' ? 'nie' : 'tak')}
                        className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs text-[#E6EDF3]"
                      >
                        <option value="tak">Tak — serwis może wejść bez obecności studenta</option>
                        <option value="nie">Nie — wejście tylko w obecności studenta</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#9BA6B8] mb-1">Dodatkowe szczegóły (opcjonalnie)</label>
                      <input
                        type="text"
                        value={formDetail}
                        onChange={e => setFormDetail(e.target.value)}
                        placeholder="np. cieknie spod umywalki..."
                        className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs text-[#E6EDF3]"
                      />
                    </div>
                  </>
                );
              })()}

              {modalType === 'lost' && (
                <>
                  <div>
                    <label className="block text-xs text-[#9BA6B8] mb-1">Numer pokoju</label>
                    <input type="text" value={formRoom} onChange={e => setFormRoom(e.target.value)} className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs text-[#9BA6B8] mb-1">Imię i nazwisko studenta</label>
                    <input type="text" value={formDetail} onChange={e => setFormDetail(e.target.value)} placeholder="np. Jakub Kowalski" className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs" />
                  </div>
                  <p className="text-[11px] text-[#9BA6B8] bg-[#232730] border border-[#343A48] rounded px-3 py-2">
                    Status początkowy: <strong className="text-[#FDE68A]">Klucz wydany</strong>. Koszt wyrobienia nowej karty w przypadku nieodnalezienia: <strong className="text-[#E6EDF3]">{LOST_CARD_REPLACEMENT_PRICE_PLN} zł</strong>.
                  </p>
                </>
              )}

              {modalType === 'resident' && isAdmin && (() => {
                const cleanRoom = formRoom.trim().toUpperCase();
                const roomCheck = canAssignToRoom(cleanRoom, 1);
                const cap = getRoomCap(cleanRoom);
                const occ = activeResidents.filter(r => r.room === cleanRoom).length;
                return (
                  <>
                    <div>
                      <label className="block text-xs text-[#9BA6B8] mb-1">Pokój (np. N.2.08 lub N.2.09)</label>
                      <input
                        type="text"
                        value={formRoom}
                        onChange={e => { setFormRoom(e.target.value.toUpperCase()); setModalError(''); }}
                        className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs font-mono"
                      />
                      <p className={`text-[11px] mt-1 font-mono ${roomCheck.ok ? 'text-[#86EFAC]' : 'text-[#F87171]'}`}>
                        {roomCheck.ok
                          ? `Dostępny (${cap === 1 ? '1-os · karta ' + cleanRoom : '2-os'} · zajęte ${occ}/${cap})`
                          : roomCheck.reason}
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs text-[#9BA6B8] mb-1">Imię i nazwisko mieszkańca</label>
                      <input type="text" value={formDetail} onChange={e => { setFormDetail(e.target.value); setModalError(''); }} placeholder="np. Adam Wiśniewski" className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs" />
                    </div>
                    <div>
                      <label className="block text-xs text-[#9BA6B8] mb-1">Narodowość</label>
                      <input type="text" value={formExtra} onChange={e => setFormExtra(e.target.value)} placeholder="Polska" className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs" />
                    </div>
                  </>
                );
              })()}

              {modalType === 'password' && (
                <>
                  <div>
                    <label className="block text-xs text-[#9BA6B8] mb-1">System / Urządzenie</label>
                    <input type="text" value={formRoom} onChange={e => setFormRoom(e.target.value)} placeholder="np. System Alarmowy" className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs text-[#9BA6B8] mb-1">Login</label>
                    <input type="text" value={formDetail} onChange={e => setFormDetail(e.target.value)} placeholder="admin" className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs text-[#9BA6B8] mb-1">Hasło</label>
                    <input type="text" value={formExtra} onChange={e => setFormExtra(e.target.value)} placeholder="••••••" className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs text-[#9BA6B8] mb-1">Uwagi</label>
                    <input type="text" value={formExtra2} onChange={e => setFormExtra2(e.target.value)} placeholder="Gdzie używane" className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs" />
                  </div>
                </>
              )}

              {modalType === 'key' && (
                <>
                  <div>
                    <label className="block text-xs text-[#9BA6B8] mb-1">Imię i nazwisko studenta</label>
                    <input type="text" value={formDetail} onChange={e => setFormDetail(e.target.value)} placeholder="np. Jan Ostrowski" className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs" />
                  </div>
                </>
              )}

              {modalError && (
                <p className="text-xs text-[#F87171] bg-[#691B1B]/40 border border-[#F87171]/40 rounded px-2.5 py-1.5">
                  {modalError}
                </p>
              )}

              <div className="flex justify-end gap-2 mt-4">
                <button onClick={() => { setIsModalOpen(false); setModalError(''); }} className="px-4 py-2 rounded border border-[#343A48] bg-[#232730] text-xs font-semibold cursor-pointer">
                  {modalType === 'guest' ? 'Zamknij' : 'Anuluj'}
                </button>
                {modalType !== 'guest' && (
                  <button
                    onClick={() => {
                      const now = new Date();
                      const pad = (n: number) => String(n).padStart(2, '0');
                      const today = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
                      const nowTs = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

                      if (modalType === 'fault') {
                        const cleanRoom = formRoom.trim().toUpperCase();
                        const faultDesc = formDetail.trim()
                          ? `${formFaultIssue} — ${formDetail.trim()}`
                          : formFaultIssue;
                        setFaults(prev => [
                          {
                            id: 'f_' + Math.random(),
                            date: today,
                            room: cleanRoom,
                            wing: cleanRoom.charAt(0),
                            desc: faultDesc,
                            when: formFaultConsent === 'tak' ? 'zgoda bez studenta' : 'tylko w obecności studenta',
                            consent: formFaultConsent,
                            staff: activeUserName,
                            status: 'oczekuje',
                            comments: []
                          },
                          ...prev
                        ]);
                        postAutoHandover(
                          `[AUTO] Usterka ${cleanRoom}: ${faultDesc} (wejście bez studenta: ${formFaultConsent})`,
                          'Auto: Usterka'
                        );
                      } else if (modalType === 'lost' && formDetail.trim()) {
                        const cleanRoom = formRoom.trim().toUpperCase();
                        const cap = getRoomCap(cleanRoom);
                        setLostCards(prev => [{ id: 'lc_' + Math.random(), date: nowTs, student: formDetail.trim(), room: cleanRoom, cardLabel: cap === 1 ? cleanRoom : `${cleanRoom}_1`, staff: activeUserName, status: 'Klucz wydany' }, ...prev]);
                      } else if (modalType === 'resident' && isAdmin) {
                        const cleanRoom = formRoom.trim().toUpperCase();
                        if (!formDetail.trim()) {
                          setModalError('Podaj imię i nazwisko studenta.');
                          return;
                        }
                        const check = canAssignToRoom(cleanRoom, 1);
                        if (!check.ok) {
                          setModalError(check.reason || 'Nie można przypisać do tego pokoju.');
                          return;
                        }
                        const cap = getRoomCap(cleanRoom);
                        const existingInRoom = activeResidents.filter(r => r.room === cleanRoom);
                        const card = formatResidentCard(cleanRoom, cap, existingInRoom);
                        const parts = cleanRoom.split('.');
                        setResidents(prev => [{ id: 'r_' + Math.random(), room: cleanRoom, wing: parts[0] || 'N', floor: Number(parts[1]) || 2, type: cap === 2 ? 'Pokój 2-osobowy' : 'Pokój 1-osobowy', name: formDetail.trim(), ethnicity: formExtra.trim() || 'Polska', card, gymCard: 'W pudełku', status: 'Zameldowany' }, ...prev]);
                        postAutoHandover(`[AUTO] Zameldowano (ADM): ${formDetail.trim()} do pokoju ${cleanRoom} (karta ${card})`, 'Auto: Meldunek');
                      } else if (modalType === 'password' && isAdmin && formRoom.trim() && formExtra.trim()) {
                        setPasswords(prev => [...prev, { id: 'pw_' + Math.random(), sys: formRoom.trim(), user: formDetail.trim() || 'admin', pass: formExtra.trim(), note: formExtra2.trim() || 'Dodane przez ADM' }]);
                      } else if (modalType === 'key' && formDetail.trim()) {
                        if (formKeyTarget === 'radio') setRadioKeys(prev => [{ id: 'rk_' + Math.random(), person: formDetail.trim() }, ...prev]);
                        else setAssemblyKeys(prev => [{ id: 'ak_' + Math.random(), person: formDetail.trim() }, ...prev]);
                      }
                      setIsModalOpen(false);
                      setModalError('');
                      setFormDetail('');
                      setFormExtra('');
                      setFormExtra2('');
                    }}
                    className="px-4 py-2 rounded bg-[#66C0F4] text-[#0B1926] text-xs font-bold hover:opacity-90 cursor-pointer"
                  >
                    Zapisz
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Room Move / Swap Modal (ADM ONLY, enforces strict capacity locks) */}
      {isAdmin && moveTargetModal && (() => {
        const movingRes = residents.find(r => r.id === moveTargetModal.residentId);
        if (!movingRes) return null;
        const target = moveTargetModal.targetRoom.trim().toUpperCase();
        const swapCandidates = activeResidents.filter(r => r.id !== movingRes.id && r.room !== movingRes.room);
        const swapPartner = swapCandidates.find(r => r.id === moveTargetModal.swapWithId) || swapCandidates[0] || null;
        const roomCheck = canAssignToRoom(target, 1, movingRes.id);
        const canSubmit = moveTargetModal.mode === 'swap' ? Boolean(swapPartner) : roomCheck.ok;

        return (
          <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
            <div className="bg-[#171A21] border border-[#343A48] rounded-lg shadow-xl w-full max-w-md p-6">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#343A48]">
                <h3 className="font-bold text-base text-[#E6EDF3]">Zmiana / Zamiana pokoju (ADM) — {movingRes.name}</h3>
                <button onClick={() => setMoveTargetModal(null)} className="text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex flex-col gap-3">
                <p className="text-xs text-[#9BA6B8]">
                  Obecny pokój: <span className="font-mono text-[#66C0F4] font-bold">{movingRes.room}</span>
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMoveTargetModal({ ...moveTargetModal, mode: 'swap' })}
                    className={`py-1.5 px-2 rounded text-xs font-semibold border cursor-pointer ${
                      moveTargetModal.mode === 'swap'
                        ? 'bg-[#323B76] text-[#E0E4FF] border-[#7986F7]'
                        : 'bg-[#232730] text-[#9BA6B8] border-[#343A48]'
                    }`}
                  >
                    Zamień z innym studentem
                  </button>
                  <button
                    type="button"
                    onClick={() => setMoveTargetModal({ ...moveTargetModal, mode: 'room' })}
                    className={`py-1.5 px-2 rounded text-xs font-semibold border cursor-pointer ${
                      moveTargetModal.mode === 'room'
                        ? 'bg-[#323B76] text-[#E0E4FF] border-[#7986F7]'
                        : 'bg-[#232730] text-[#9BA6B8] border-[#343A48]'
                    }`}
                  >
                    Przenieś do wolnego pokoju
                  </button>
                </div>

                {moveTargetModal.mode === 'swap' ? (
                  <div>
                    <label className="block text-xs text-[#9BA6B8] mb-1">Wybierz studenta do zamiany pokoi</label>
                    <select
                      value={swapPartner?.id || ''}
                      onChange={e => setMoveTargetModal({ ...moveTargetModal, swapWithId: e.target.value })}
                      className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs text-[#E6EDF3]"
                    >
                      {swapCandidates.map(cand => (
                        <option key={cand.id} value={cand.id}>
                          {cand.room} — {cand.name} ({cand.type})
                        </option>
                      ))}
                    </select>
                    {swapPartner && (
                      <p className="text-[11px] text-[#86EFAC] mt-2 font-mono">
                        {movingRes.name} ({movingRes.room}) ⇄ {swapPartner.name} ({swapPartner.room})
                      </p>
                    )}
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs text-[#9BA6B8] mb-1">Wybierz nowy wolny pokój (z blokadą pojemności)</label>
                    <select
                      value={target}
                      onChange={e => setMoveTargetModal({ ...moveTargetModal, targetRoom: e.target.value })}
                      className="w-full bg-[#232730] border border-[#343A48] rounded px-3 py-2 text-xs font-mono text-[#E6EDF3]"
                    >
                      {allAvailableRooms.map(opt => (
                        <option key={opt.room} value={opt.room}>
                          {opt.room} ({opt.cap === 1 ? '1-os.' : '2-os.'} · zajęte {opt.occ}/{opt.cap})
                        </option>
                      ))}
                    </select>
                    {!roomCheck.ok && (
                      <p className="text-xs text-[#F87171] bg-[#691B1B]/40 border border-[#F87171]/40 rounded px-2.5 py-1.5 mt-2">
                        {roomCheck.reason}
                      </p>
                    )}
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 mt-5">
                <button onClick={() => setMoveTargetModal(null)} className="px-4 py-2 rounded border border-[#343A48] bg-[#232730] text-xs font-semibold cursor-pointer">
                  Anuluj
                </button>
                <button
                  disabled={!canSubmit}
                  onClick={() => {
                    if (!canSubmit) return;
                    if (moveTargetModal.mode === 'swap' && swapPartner) {
                      const roomA = movingRes.room;
                      const roomB = swapPartner.room;
                      const capA = getRoomCap(roomA);
                      const capB = getRoomCap(roomB);
                      const othersInA = activeResidents.filter(r => r.room === roomA && r.id !== movingRes.id);
                      const othersInB = activeResidents.filter(r => r.room === roomB && r.id !== swapPartner.id);
                      const cardForMovingInB = formatResidentCard(roomB, capB, othersInB);
                      const cardForPartnerInA = formatResidentCard(roomA, capA, othersInA);
                      const partsA = roomA.split('.');
                      const partsB = roomB.split('.');

                      setResidents(prev =>
                        prev.map(item => {
                          if (item.id === movingRes.id) {
                            return {
                              ...item,
                              room: roomB,
                              wing: partsB[0] || 'N',
                              floor: Number(partsB[1]) || 2,
                              type: capB === 2 ? 'Pokój 2-osobowy' : 'Pokój 1-osobowy',
                              card: cardForMovingInB
                            };
                          }
                          if (item.id === swapPartner.id) {
                            return {
                              ...item,
                              room: roomA,
                              wing: partsA[0] || 'N',
                              floor: Number(partsA[1]) || 2,
                              type: capA === 2 ? 'Pokój 2-osobowy' : 'Pokój 1-osobowy',
                              card: cardForPartnerInA
                            };
                          }
                          return item;
                        })
                      );
                      postAutoHandover(
                        `[AUTO] Zamiana pokoi (ADM): ${movingRes.name} (${roomA}→${roomB}) ⇄ ${swapPartner.name} (${roomB}→${roomA})`,
                        'Auto: Zamiana pokoi'
                      );
                      setResidentActionNotice(
                        `Zamieniono pokoje: ${movingRes.name} → ${roomB} (${cardForMovingInB}), ${swapPartner.name} → ${roomA} (${cardForPartnerInA}).`
                      );
                      setMoveTargetModal(null);
                      return;
                    }

                    if (!roomCheck.ok) return;
                    const cap = getRoomCap(target);
                    const existingInRoom = activeResidents.filter(r => r.room === target && r.id !== movingRes.id);
                    const nextCard = formatResidentCard(target, cap, existingInRoom);
                    const parts = target.split('.');
                    setResidents(prev =>
                      prev.map(item =>
                        item.id === movingRes.id
                          ? {
                              ...item,
                              room: target,
                              wing: parts[0] || 'N',
                              floor: Number(parts[1]) || 2,
                              type: cap === 2 ? 'Pokój 2-osobowy' : 'Pokój 1-osobowy',
                              card: nextCard,
                              status: 'Zameldowany',
                              checkedOutAt: undefined
                            }
                          : item
                      )
                    );
                    postAutoHandover(
                      `[AUTO] Zmiana pokoju (ADM): ${movingRes.name} przeniesiony z ${movingRes.room} do ${target} (karta ${nextCard})`,
                      'Auto: Zmiana pokoju'
                    );
                    setResidentActionNotice(`Przeniesiono ${movingRes.name} do pokoju ${target} (${nextCard}).`);
                    setMoveTargetModal(null);
                  }}
                  className="px-4 py-2 rounded bg-[#66C0F4] text-[#0B1926] text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  {moveTargetModal.mode === 'swap' ? 'Zamień pokoje' : 'Przenieś'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Photo Upload AI Assignment Review Modal (ADM ONLY) */}
      {isAdmin && photoImportDrafts && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[#171A21] border border-[#343A48] rounded-xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-[#232730] border-b border-[#343A48] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-[#E6EDF3]">Podgląd przypisań odczytanych ze zdjęcia</h3>
                <p className="text-xs text-[#9BA6B8]">
                  Sprawdź pokoje (1-os. bez sufiksu _1, 2-os. z _1/_2) przed zatwierdzeniem. Pokoje są zablokowane pojemnością.
                </p>
              </div>
              <button onClick={() => setPhotoImportDrafts(null)} className="text-[#9BA6B8] hover:text-[#E6EDF3] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex flex-col gap-3">
              {photoImportDrafts.map(draft => {
                const check = canAssignToRoom(draft.room, draft.students.length);
                const maxAllowed = draft.roomType === '1-os' ? 1 : 2;
                const lockConflict = draft.students.length > maxAllowed
                  ? `Zablokowano: do pokoju ${draft.roomType} można przypisać max ${maxAllowed} os.`
                  : !check.ok
                  ? check.reason
                  : '';

                return (
                  <div key={draft.id} className={`p-3 rounded border flex flex-col gap-2 ${lockConflict ? 'bg-[#691B1B]/25 border-[#EF4444]/60' : 'bg-[#232730] border-[#343A48]'}`}>
                    <div className="flex flex-wrap items-center gap-2 justify-between">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={draft.room}
                          onChange={e => {
                            const val = e.target.value.toUpperCase();
                            setPhotoImportDrafts(prev => prev ? prev.map(d => d.id === draft.id ? { ...d, room: val } : d) : null);
                          }}
                          className="w-24 bg-[#171A21] border border-[#343A48] rounded px-2 py-1 text-xs font-mono text-[#66C0F4]"
                        />
                        <select
                          value={draft.roomType}
                          onChange={e => {
                            const rt = e.target.value === '2-os' ? '2-os' : '1-os';
                            setPhotoImportDrafts(prev => prev ? prev.map(d => d.id === draft.id ? { ...d, roomType: rt } : d) : null);
                          }}
                          className="bg-[#171A21] border border-[#343A48] rounded px-2 py-1 text-xs text-[#E6EDF3]"
                        >
                          <option value="1-os">1-os (max 1)</option>
                          <option value="2-os">2-os (max 2)</option>
                        </select>
                        <input
                          type="text"
                          value={draft.students.join(', ')}
                          onChange={e => {
                            const list = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
                            setPhotoImportDrafts(prev => prev ? prev.map(d => d.id === draft.id ? { ...d, students: list } : d) : null);
                          }}
                          placeholder="Imię Nazwisko (rozdziel przecinkiem dla 2-os.)"
                          className="w-64 bg-[#171A21] border border-[#343A48] rounded px-2 py-1 text-xs text-[#E6EDF3]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setPhotoImportDrafts(prev => prev ? prev.filter(d => d.id !== draft.id) : null)}
                        className="p-1 rounded text-[#F87171] hover:bg-[#691B1B]/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {lockConflict && (
                      <p className="text-[11px] text-[#FCA5A5]">{lockConflict}</p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="px-6 py-4 bg-[#232730] border-t border-[#343A48] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPhotoImportDrafts(null)}
                className="px-4 py-2 rounded border border-[#343A48] bg-[#171A21] text-xs font-semibold cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextResidents: ResidentItem[] = [];
                  const skipped: string[] = [];
                  const simulatedActive = [...activeResidents];

                  for (const d of photoImportDrafts) {
                    const cleanRoom = d.room.trim().toUpperCase();
                    if (!isValidResidentialRoom(cleanRoom) || disabledRooms[cleanRoom]) {
                      skipped.push(cleanRoom || 'Nieznany');
                      continue;
                    }
                    const cap = getRoomCap(cleanRoom);
                    const allowedInRoom = d.roomType === '1-os' ? 1 : cap;
                    const effectiveCap = Math.min(cap, allowedInRoom);
                    const currentInRoom = simulatedActive.filter(r => r.room === cleanRoom);
                    if (currentInRoom.length + d.students.length > effectiveCap) {
                      skipped.push(`${cleanRoom} (limit ${effectiveCap} os.)`);
                      continue;
                    }
                    for (const studentName of d.students) {
                      const roomListNow = simulatedActive.filter(r => r.room === cleanRoom);
                      const card = formatResidentCard(cleanRoom, cap, roomListNow);
                      const parts = cleanRoom.split('.');
                      const item: ResidentItem = {
                        id: 'r_' + Math.random().toString(36).substring(2, 9),
                        room: cleanRoom,
                        wing: parts[0] || 'N',
                        floor: Number(parts[1]) || 2,
                        type: cap === 2 ? 'Pokój 2-osobowy' : 'Pokój 1-osobowy',
                        name: studentName,
                        ethnicity: d.nationality || 'Polska',
                        card,
                        gymCard: 'W pudełku',
                        status: 'Nowe zameldowanie'
                      };
                      nextResidents.push(item);
                      simulatedActive.push(item);
                    }
                  }

                  if (nextResidents.length > 0) {
                    setResidents(prev => [...nextResidents, ...prev]);
                    postAutoHandover(
                      `[AUTO] Zaimportowano ze zdjęcia ${nextResidents.length} przypisań pokoi`,
                      'Auto: Import listy'
                    );
                  }
                  setResidentActionNotice(
                    skipped.length > 0
                      ? `Zaimportowano ${nextResidents.length} osób. Pominięto z powodu blokady pokoi: ${skipped.join(', ')}.`
                      : `Pomyślnie zameldowano ${nextResidents.length} studentów ze zdjęcia.`
                  );
                  setPhotoImportDrafts(null);
                }}
                className="px-4 py-2 rounded bg-[#66C0F4] text-[#0B1926] text-xs font-bold hover:opacity-90 cursor-pointer"
              >
                Zatwierdź i zamelduj pasujące
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
