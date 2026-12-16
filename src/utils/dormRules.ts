export type DayKey = 'Pn' | 'Wt' | 'Sr' | 'Cz' | 'Pt' | 'So' | 'Nd';
export type MonthlyCellCode = '' | '6' | '14' | '22' | 'u';
export type BlueprintWeekPattern = Record<DayKey, { '6': string; '14': string; '22': string }>;

export interface MonthlyRosterLike {
  monthKey: string;
  etats: Record<string, number>;
  cells: Record<string, Record<number, MonthlyCellCode>>;
}

export const RESIDENTIAL_WING_BOUNDS: Record<'N' | 'E' | 'S' | 'W', [number, number]> = {
  N: [3, 18],
  E: [4, 21],
  S: [3, 20],
  W: [3, 22]
};

export const TWIN_ROOM_MAP: Record<string, Set<string>> = {
  N: new Set(['06', '09', '10', '11', '14', '15', '17']),
  E: new Set(['10', '11', '14', '15', '16', '17', '19', '20']),
  S: new Set(['05', '06', '07', '10', '11', '17', '18', '19']),
  W: new Set(['06', '10', '11', '14', '15', '17', '19'])
};

export function isStudyRoomId(roomId: string): boolean {
  const [wing, , numStr] = roomId.split('.');
  return (wing === 'N' && numStr === '05') || (wing === 'E' && numStr === '04');
}

export function getDefaultRoomCapacity(roomId: string): number {
  const [wing, , numStr] = roomId.split('.');
  return TWIN_ROOM_MAP[wing]?.has(numStr) ? 2 : 1;
}

export function computeBuildingBedCapacity(overrides: Record<string, number> = {}): {
  totalBeds: number;
  bedsPerFloor: Record<number, number>;
} {
  const bedsPerFloor: Record<number, number> = { 2: 0, 3: 0, 4: 0, 5: 0 };
  let totalBeds = 0;
  for (const fl of [2, 3, 4, 5]) {
    for (const wing of ['N', 'E', 'S', 'W'] as const) {
      const [minR, maxR] = RESIDENTIAL_WING_BOUNDS[wing];
      for (let n = minR; n <= maxR; n++) {
        const roomId = `${wing}.${fl}.${String(n).padStart(2, '0')}`;
        if (isStudyRoomId(roomId)) continue;
        const cap = overrides[roomId] ?? getDefaultRoomCapacity(roomId);
        bedsPerFloor[fl] += cap;
        totalBeds += cap;
      }
    }
  }
  return { totalBeds, bedsPerFloor };
}

export function getShiftWindowHours(code: MonthlyCellCode): [number, number] | null {
  if (code === '6') return [6, 14];
  if (code === '14') return [14, 22];
  if (code === '22') return [22, 30];
  return null;
}

export function hasArt132Violation(prevCode: MonthlyCellCode, nextCode: MonthlyCellCode): boolean {
  const prevWin = getShiftWindowHours(prevCode);
  const nextWin = getShiftWindowHours(nextCode);
  if (!prevWin || !nextWin) return false;
  const restHours = 24 + nextWin[0] - prevWin[1];
  return restHours < 11 || nextWin[0] < prevWin[0];
}

export function getDaysInMonthKey(monthKey: string): number {
  const [yr, mo] = monthKey.split('-').map(Number);
  if (!yr || !mo) return 31;
  return new Date(yr, mo, 0).getDate();
}

export function generateMonthlyRosterFromBlueprintRule(
  monthKey: string,
  etats: Record<string, number>,
  blueprint: BlueprintWeekPattern,
  recIds: string[]
): { roster: MonthlyRosterLike; adjustedCount: number } {
  const daysCount = getDaysInMonthKey(monthKey);
  const [yr, mo] = monthKey.split('-').map(Number);
  const dayKeyByDow: DayKey[] = ['Nd', 'Pn', 'Wt', 'Sr', 'Cz', 'Pt', 'So'];
  const cells: Record<string, Record<number, MonthlyCellCode>> = {};
  const shiftHoursCount: Record<string, number> = {};
  for (const id of recIds) {
    cells[id] = {};
    shiftHoursCount[id] = 0;
  }

  let adjustedCount = 0;

  const canWorkCodeOnDay = (recId: string, d: number, code: '6' | '14' | '22'): boolean => {
    const map = cells[recId] || {};
    if (map[d]) return false;
    const prevCode = d > 1 ? map[d - 1] || '' : '';
    if (hasArt132Violation(prevCode, code)) return false;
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
}

export function parsePolishDateSortKeyRule(dateStr: string): number {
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
}

export function formatPolishDate(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

export function clearPreviousDayGymSessions<T extends { takenDate: string }>(
  sessions: T[],
  todayPolishDate: string
): T[] {
  const todayKey = parsePolishDateSortKeyRule(todayPolishDate);
  if (!todayKey) return sessions;
  return sessions.filter(session => {
    const sessionKey = parsePolishDateSortKeyRule(session.takenDate);
    return sessionKey >= todayKey;
  });
}

export function applyGymReissueOrder<T extends { personId: string; takenDate: string }>(
  list: T[],
  personId: string,
  newDate: string,
  updater: (existing: T) => T
): T[] {
  const existingIdx = list.findIndex(item => item.personId === personId);
  if (existingIdx === -1) return list;
  const existing = list[existingIdx];
  const updated = updater(existing);
  if (existing.takenDate === newDate) {
    return list.map((item, idx) => (idx === existingIdx ? updated : item));
  }
  return [updated, ...list.filter((_, idx) => idx !== existingIdx)];
}

export function filterWingResidentsFloors2To5<T extends { room: string; floor: number }>(
  residents: T[],
  rawInput: string
): T[] {
  const clean = rawInput.trim().toUpperCase();
  if (!clean) return [];
  const normalizedPrefix =
    clean.length >= 2 && /^[NESW]\d/.test(clean) ? `${clean[0]}.${clean.slice(1)}` : clean;
  const wingLetter = normalizedPrefix.charAt(0);
  if (!['N', 'E', 'S', 'W'].includes(wingLetter)) return [];
  return residents
    .filter(r => r.floor >= 2 && r.floor <= 5 && r.room.toUpperCase().startsWith(normalizedPrefix))
    .slice()
    .sort((a, b) => a.floor - b.floor || a.room.localeCompare(b.room));
}

export type LostCardStatus =
  | 'Klucz wydany'
  | 'Brak karty — do opłaty (100 zł)'
  | 'Nowa karta wydana (100 zł opłacono)'
  | 'Znaleziona i zwrócona';

export const LOST_CARD_REPLACEMENT_PRICE_PLN = 100;

export const LOST_CARD_STATUS_OPTIONS: LostCardStatus[] = [
  'Klucz wydany',
  'Brak karty — do opłaty (100 zł)',
  'Nowa karta wydana (100 zł opłacono)',
  'Znaleziona i zwrócona'
];

export function normalizeLostCardStatus(status: string): LostCardStatus {
  if (status === 'Karta tymczasowa wydana' || status === 'Klucz wydany') {
    return 'Klucz wydany';
  }
  if (status === 'Brak karty — do opłaty (100 zł)') {
    return 'Brak karty — do opłaty (100 zł)';
  }
  if (status.includes('Wymieniona') || status === 'Nowa karta wydana (100 zł opłacono)') {
    return 'Nowa karta wydana (100 zł opłacono)';
  }
  if (status === 'Znaleziona i zwrócona') {
    return 'Znaleziona i zwrócona';
  }
  return 'Klucz wydany';
}

export function isLostCardStillMissing(status: string): boolean {
  const normalized = normalizeLostCardStatus(status);
  return (
    normalized === 'Klucz wydany' ||
    normalized === 'Brak karty — do opłaty (100 zł)'
  );
}

export function rolloverLostCardsForNewMonth<T extends { status: string; date?: string }>(
  cards: T[],
  nextMonthKey: string
): T[] {
  return cards.filter(card => {
    const cardMonth = card.date ? card.date.slice(0, 7) : '';
    if (cardMonth === nextMonthKey) return true;
    return isLostCardStillMissing(card.status);
  });
}
