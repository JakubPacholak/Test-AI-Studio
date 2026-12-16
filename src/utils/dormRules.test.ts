import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBuildingBedCapacity,
  hasArt132Violation,
  generateMonthlyRosterFromBlueprintRule,
  parsePolishDateSortKeyRule,
  formatPolishDate,
  clearPreviousDayGymSessions,
  applyGymReissueOrder,
  filterWingResidentsFloors2To5,
  LOST_CARD_REPLACEMENT_PRICE_PLN,
  normalizeLostCardStatus,
  isLostCardStillMissing,
  rolloverLostCardsForNewMonth,
  type BlueprintWeekPattern
} from './dormRules';

test('DS Horyzont building capacity equals exactly 400 beds (100 per floor across +2..+5)', () => {
  const { totalBeds, bedsPerFloor } = computeBuildingBedCapacity();
  assert.equal(totalBeds, 400);
  assert.equal(bedsPerFloor[2], 100);
  assert.equal(bedsPerFloor[3], 100);
  assert.equal(bedsPerFloor[4], 100);
  assert.equal(bedsPerFloor[5], 100);
});

test('Polish Labor Law (Art. 132 KP) blocks 22->6, 22->14, and 14->6 transitions', () => {
  assert.equal(hasArt132Violation('22', '6'), true);
  assert.equal(hasArt132Violation('22', '14'), true);
  assert.equal(hasArt132Violation('14', '6'), true);
  assert.equal(hasArt132Violation('6', '6'), false);
  assert.equal(hasArt132Violation('6', '14'), false);
  assert.equal(hasArt132Violation('22', '22'), false);
  assert.equal(hasArt132Violation('22', ''), false);
});

test('ADM Blueprint generator auto-corrects 22->6 conflicts and outputs zero Art. 132 violations', () => {
  // Deliberately create an illegal blueprint where rec1 has 22 on Pn and 6 on Wt
  const badBlueprint: BlueprintWeekPattern = {
    Pn: { '6': 'rec2', '14': 'rec3', '22': 'rec1' },
    Wt: { '6': 'rec1', '14': 'rec4', '22': 'rec5' },
    Sr: { '6': 'rec5', '14': 'rec2', '22': 'rec6' },
    Cz: { '6': 'rec6', '14': 'rec3', '22': 'rec4' },
    Pt: { '6': 'rec4', '14': 'rec1', '22': 'rec2' },
    So: { '6': 'rec2', '14': 'rec5', '22': 'rec3' },
    Nd: { '6': 'rec3', '14': 'rec6', '22': 'rec1' }
  };
  const recIds = ['rec1', 'rec2', 'rec3', 'rec4', 'rec5', 'rec6'];
  const etats = { rec1: 1, rec2: 1, rec3: 0.75, rec4: 0.5, rec5: 0.5, rec6: 0.5 };
  const { roster, adjustedCount } = generateMonthlyRosterFromBlueprintRule('2026-12', etats, badBlueprint, recIds);

  assert.ok(adjustedCount > 0, 'Should auto-correct illegal 22->6 shifts');
  for (const recId of recIds) {
    const map = roster.cells[recId] || {};
    for (let d = 1; d < 31; d++) {
      assert.equal(
        hasArt132Violation(map[d] || '', map[d + 1] || ''),
        false,
        `Violation found for ${recId} between day ${d} (${map[d]}) and ${d + 1} (${map[d + 1]})`
      );
    }
  }
});

test('Gym card re-take keeps exact index on same day and moves to top on different day', () => {
  const initial = [
    { personId: 'p1', takenDate: '15.12.2026', label: 'A' },
    { personId: 'p2', takenDate: '15.12.2026', label: 'B' },
    { personId: 'p3', takenDate: '14.12.2026', label: 'C' }
  ];

  // Same day for p2 -> stays at index 1
  const sameDay = applyGymReissueOrder(initial, 'p2', '15.12.2026', x => ({ ...x, label: 'B2' }));
  assert.deepEqual(
    sameDay.map(x => x.personId),
    ['p1', 'p2', 'p3']
  );
  assert.equal(sameDay[1].label, 'B2');

  // Different day for p3 -> moves to index 0
  const diffDay = applyGymReissueOrder(initial, 'p3', '15.12.2026', x => ({ ...x, takenDate: '15.12.2026', label: 'C2' }));
  assert.deepEqual(
    diffDay.map(x => x.personId),
    ['p3', 'p1', 'p2']
  );
});

test('Faults sort chronologically by Polish date string (newest first)', () => {
  const dates = ['05.10.2026', '15.12.2026', '12.12.2026', '14.12.2026'];
  const sorted = [...dates].sort((a, b) => parsePolishDateSortKeyRule(b) - parsePolishDateSortKeyRule(a));
  assert.deepEqual(sorted, ['15.12.2026', '14.12.2026', '12.12.2026', '05.10.2026']);
});

test('Pitch wing room filter lists floors 2-5 from wing letter and narrows dynamically', () => {
  const sample = [
    { room: 'N.2.06', floor: 2 },
    { room: 'N.4.10', floor: 4 },
    { room: 'N.5.03', floor: 5 },
    { room: 'N.1.01', floor: 1 }, // ground floor excluded
    { room: 'E.2.10', floor: 2 }
  ];

  const wingN = filterWingResidentsFloors2To5(sample, 'n');
  assert.deepEqual(
    wingN.map(r => r.room),
    ['N.2.06', 'N.4.10', 'N.5.03']
  );

  const narrowed = filterWingResidentsFloors2To5(sample, 'N.4');
  assert.deepEqual(
    narrowed.map(r => r.room),
    ['N.4.10']
  );

  const compactTyping = filterWingResidentsFloors2To5(sample, 'N2');
  assert.deepEqual(
    compactTyping.map(r => r.room),
    ['N.2.06']
  );
});

test('Daily gym rollover clears all boxes with previous dates and keeps only today', () => {
  assert.equal(formatPolishDate(new Date(2027, 0, 1)), '01.01.2027');

  const mixed = [
    { id: 's1', personId: 'r1', takenDate: '15.12.2026' },
    { id: 's2', personId: 'r2', takenDate: '16.12.2026' },
    { id: 's3', personId: 'r3', takenDate: '14.12.2026' },
    { id: 's4', personId: 'r4', takenDate: '16.12.2026' }
  ];
  const clearedSameMonth = clearPreviousDayGymSessions(mixed, '16.12.2026');
  assert.deepEqual(
    clearedSameMonth.map(s => s.id),
    ['s2', 's4']
  );

  // Year boundary: 31.12.2026 boxes cleared on 01.01.2027
  const yearEnd = [
    { id: 'y1', personId: 'r1', takenDate: '31.12.2026' },
    { id: 'y2', personId: 'r2', takenDate: '01.01.2027' }
  ];
  const clearedNewYear = clearPreviousDayGymSessions(yearEnd, '01.01.2027');
  assert.deepEqual(
    clearedNewYear.map(s => s.id),
    ['y2']
  );
});

test('Lost cards monthly rollover clears resolved previous-month cards and keeps still-missing cards (100 PLN fee)', () => {
  assert.equal(LOST_CARD_REPLACEMENT_PRICE_PLN, 100);
  assert.equal(normalizeLostCardStatus('Karta tymczasowa wydana'), 'Klucz wydany');
  assert.equal(normalizeLostCardStatus('Wymieniona (25 zł opłacono)'), 'Nowa karta wydana (100 zł opłacono)');

  assert.equal(isLostCardStillMissing('Klucz wydany'), true);
  assert.equal(isLostCardStillMissing('Brak karty — do opłaty (100 zł)'), true);
  assert.equal(isLostCardStillMissing('Nowa karta wydana (100 zł opłacono)'), false);
  assert.equal(isLostCardStillMissing('Znaleziona i zwrócona'), false);

  const cards = [
    { id: 'c1', date: '2026-12-15 11:25', status: 'Klucz wydany' },
    { id: 'c2', date: '2026-12-14 09:10', status: 'Brak karty — do opłaty (100 zł)' },
    { id: 'c3', date: '2026-12-13 22:40', status: 'Nowa karta wydana (100 zł opłacono)' },
    { id: 'c4', date: '2026-12-11 14:05', status: 'Znaleziona i zwrócona' },
    { id: 'c5', date: '2027-01-02 08:00', status: 'Znaleziona i zwrócona' }
  ];

  const afterRollover = rolloverLostCardsForNewMonth(cards, '2027-01');
  assert.deepEqual(
    afterRollover.map(c => c.id),
    ['c1', 'c2', 'c5']
  );
});
