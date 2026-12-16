import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APP_COLORS,
  DEFAULT_APP_CONFIG,
  isCustomThemeActive,
  isValidHexColor,
  sanitizeAppConfig
} from './devConfig';

test('isValidHexColor accepts strict 6-digit hex codes and rejects CSS injection payloads', () => {
  assert.equal(isValidHexColor('#66C0F4'), true);
  assert.equal(isValidHexColor('#1a2b3c'), true);
  assert.equal(isValidHexColor('red; background:url(javascript:alert(1))'), false);
  assert.equal(isValidHexColor('#fff'), false);
  assert.equal(isValidHexColor('#12345G'), false);
  assert.equal(isValidHexColor(null), false);
});

test('sanitizeAppConfig preserves valid developer edits and falls back on malicious/empty values', () => {
  const sanitized = sanitizeAppConfig({
    dormName: '  DS Gwiazda  ',
    dormAddress: 'ul. Kosmiczna 42',
    headerSubtitle: 'Panel Główny',
    radioNameOverride: 'Radio Gwiazda FM',
    colors: {
      accent: '#22d3ee',
      bgBase: 'expression(alert(1))',
      dangerBg: '#991b1b'
    },
    buttons: {
      reportFault: 'Nowe zgłoszenie',
      navMap: '   ',
      logout: 'Zakończ sesję'
    }
  });

  assert.equal(sanitized.dormName, 'DS Gwiazda');
  assert.equal(sanitized.dormAddress, 'ul. Kosmiczna 42');
  assert.equal(sanitized.headerSubtitle, 'Panel Główny');
  assert.equal(sanitized.radioNameOverride, 'Radio Gwiazda FM');
  assert.equal(sanitized.colors.accent, '#22D3EE');
  assert.equal(sanitized.colors.bgBase, DEFAULT_APP_COLORS.bgBase);
  assert.equal(sanitized.colors.dangerBg, '#991B1B');
  assert.equal(sanitized.buttons.reportFault, 'Nowe zgłoszenie');
  assert.equal(sanitized.buttons.navMap, DEFAULT_APP_CONFIG.buttons.navMap);
  assert.equal(sanitized.buttons.logout, 'Zakończ sesję');
});

test('isCustomThemeActive returns false for defaults and true when any color changes', () => {
  assert.equal(isCustomThemeActive({ ...DEFAULT_APP_COLORS }), false);
  assert.equal(isCustomThemeActive({ ...DEFAULT_APP_COLORS, accent: '#34D399' }), true);
});
