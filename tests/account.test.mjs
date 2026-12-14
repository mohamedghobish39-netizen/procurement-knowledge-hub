import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProfile, normaliseMobile, toCSV, validPassword } from '../js/account.js';

const ok = { full_name: 'Sara Ali', email: 'Sara@Example.com ', mobile_country_code: '+20', mobile_number: '010 1234 5678', privacy: true };

test('valid profile normalises email and Egyptian mobile', () => {
  const r = validateProfile(ok);
  assert.deepEqual(r.errors, {});
  assert.equal(r.value.email, 'sara@example.com');
  assert.equal(r.value.mobile_number, '1012345678');
  assert.equal(r.value.mobile_country_code, '+20');
});

test('mobile with country code typed twice', () => {
  assert.equal(normaliseMobile('966', '00966501234567').number, '501234567');
  assert.equal(normaliseMobile('+966', '966501234567').number, '501234567');
});

test('privacy consent is required; others optional', () => {
  assert.equal(validateProfile({ ...ok, privacy: false }).errors.privacy, 'v_privacy');
});

test('bad fields are flagged', () => {
  const e = validateProfile({ full_name: 'A', email: 'x@', mobile_country_code: '0', mobile_number: '12', years_experience: '70', privacy: true }).errors;
  assert.deepEqual(Object.keys(e).sort(), ['email', 'full_name', 'mobile_country_code', 'mobile_number', 'years_experience']);
});

test('lists split by comma', () => {
  assert.deepEqual(validateProfile({ ...ok, current_certs: 'MCIPS, CPSM ,' }).value.current_certs, ['MCIPS', 'CPSM']);
});

test('password length', () => { assert.ok(!validPassword('short')); assert.ok(validPassword('longenough')); });

test('CSV quotes and blocks formula injection', () => {
  const csv = toCSV([{ a: '=HYPERLINK("x")', b: 'x,y', c: ['p', 'q'] }], ['a', 'b', 'c']);
  assert.ok(csv.startsWith('﻿a,b,c\r\n'));
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.includes('"x,y"'));
  assert.ok(csv.endsWith('p; q'));
});
