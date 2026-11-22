import { beforeEach, describe, expect, it } from 'vitest';
import { maskId, sanitizeName } from '@/shared/lib/names';
import { normalizePunch, toWorkDate } from '@/shared/lib/time';
import { hubStateSchema } from '@/types/schemas';
import { allowedPunches, blankTimeRecord, currentTimeRecord, czethService, ptRowStatus } from './czethService';
import { integrationService } from './integrationService';
import { quickbooksService } from './quickbooksService';
import { sapService } from './sapService';
import { createSeedState } from './seed';
import { store } from './store';
import { isValid, validateStaged } from './validation';

beforeEach(() => store.reset());

const stagedByDoc = (doc: string) => store.get().staged.find((tx) => tx.docNumber === doc)!;
const failing = (doc: string) =>
  validateStaged(stagedByDoc(doc), store.get()).filter((c) => !c.passed).map((c) => c.id);
const txFor = (ref: string) => store.get().transactions.find((tx) => tx.sourceRef === ref)!;

describe('sanitizeName', () => {
  it.each([
    [['JUAN MIGUEL.', '. SANTOS.', 'DELA CRUZ'], 'Juan Miguel Santos Dela Cruz'],
    [['MA. TERESA', 'R..', 'VILLANUEVA'], 'Ma. Teresa R. Villanueva'],
    [['ANGELA.MARIE', '.', 'BAUTISTA-REYES'], 'Angela Marie Bautista-Reyes'],
    [['PAOLO', 'NAVARRO.', 'OCAMPO JR'], 'Paolo Navarro Ocampo Jr.'],
    [['J.P.', '', 'PEÑA III'], 'J.P. Peña III'],
    [['', '.', ''], ''],
  ])('%j → %s', (parts, expected) => expect(sanitizeName(...parts)).toBe(expected));
});

it('masks all but the last two digits', () => expect(maskId('34-1234567-8')).toBe('••-••••••7-8'));

it('turns Czeth wall-clock values into UTC and placeholders into null', () => {
  expect(normalizePunch('2026-11-22', '08:02')).toBe('2026-11-22T00:02:00.000Z');
  expect(normalizePunch('2026-11-22', '--:--')).toBeNull();
  expect(normalizePunch('2026-11-22', '24:10')).toBeNull();
});

it('produces seed data that satisfies the schema', () => {
  expect(hubStateSchema.safeParse(createSeedState()).error).toBeUndefined();
});

describe('punch workflow', () => {
  const id = 'EISSS-1304-0001';

  it('enforces the order', () => {
    const blank = blankTimeRecord(id, '2026-11-22');
    const t = '2026-11-22T00:00:00.000Z';
    expect(allowedPunches(blank)).toEqual(['punch-in']);
    expect(allowedPunches({ ...blank, timeIn: t })).toEqual(['break-out', 'punch-out']);
    expect(allowedPunches({ ...blank, timeIn: t, lunchOut: t })).toEqual(['break-in']);
    expect(allowedPunches({ ...blank, timeIn: t, timeOut: t })).toEqual([]);
  });

  it('keeps a shift open across midnight', () => {
    const record = { ...blankTimeRecord(id, '2026-11-21'), timeIn: '2026-11-21T14:00:00.000Z' };
    expect(currentTimeRecord([record], id, new Date('2026-11-21T20:00:00Z')).workDate).toBe('2026-11-21');
  });

  it('records a punch, posts it and rejects a repeat', async () => {
    const at = new Date().toISOString();
    const record = await czethService.punch(id, 'punch-in', at);
    expect(record.timeIn).toBe(at);
    expect(record.workDate).toBe(toWorkDate(new Date(at)));
    await expect(czethService.punch(id, 'punch-in', at)).rejects.toThrow(/not available/);
    await expect.poll(() => txFor(record.id).status, { timeout: 4000 }).toBe('synced');
    expect(ptRowStatus(record, store.get().transactions, true)).toBe('active');
  });

  it('loses nothing silently when Czeth is offline', async () => {
    integrationService.setOutage('czeth', true);
    const before = store.get().timeRecords.length;
    await expect(czethService.punch(id, 'punch-in', new Date().toISOString())).rejects.toThrow(/offline/);
    expect(store.get().timeRecords).toHaveLength(before);
  });
});

describe('QuickBooks validation', () => {
  it('flags exactly the seeded problems', () => {
    expect(failing('INV-1042')).toEqual([]);
    expect(failing('BILL-2208')).toEqual(['accounts']);
    expect(failing('BILL-2207')).toEqual(['tax']);
    expect(failing('INV-1041')).toEqual(['partner']);
    expect(failing('JE-4407')).toEqual(['balance']);
    expect(failing('BILL-2199')).toEqual(['period']);
  });

  it('clears after the mapping and master data are fixed', async () => {
    await quickbooksService.saveAccountMapping({ qboAccountId: '92', glAccount: '510300', costCenter: 'CC-2200' });
    expect(failing('BILL-2208')).toEqual([]);
    await sapService.createBusinessPartner({ name: 'Bataan Process Utilities', role: 'customer', quickbooksId: 'QB-C-19' });
    expect(isValid(validateStaged(stagedByDoc('INV-1041'), store.get()))).toBe(true);
  });

  it('rejects unsafe mappings', async () => {
    await expect(
      quickbooksService.saveAccountMapping({ qboAccountId: '92', glAccount: '510300', costCenter: null }),
    ).rejects.toThrow(/cost center/);
    await expect(quickbooksService.saveTaxMapping({ qboTaxCodeId: 'TX-0P', sapTaxCode: 'IVAT-N' })).rejects.toThrow(/12%/);
  });
});

describe('idempotency and the dead-letter queue', () => {
  it('posts once when the same document is posted concurrently', async () => {
    const before = store.get().sapDocuments.length;
    const { id } = stagedByDoc('INV-1042');
    await Promise.all([quickbooksService.post(id), quickbooksService.post(id)]);
    expect(store.get().sapDocuments).toHaveLength(before + 1);
    expect(await quickbooksService.post(id)).toBe('synced');
    expect(store.get().sapDocuments).toHaveLength(before + 1);
  });

  it('returns the original document for a known key', async () => {
    const request = { idempotencyKey: 'test:key', object: 'invoice' } as const;
    const first = await sapService.post(request);
    expect(await sapService.post(request)).toEqual({ documentNumber: first.documentNumber, replayed: true });
  });

  it('ignores a redelivered webhook', async () => {
    const before = store.get().staged.length;
    expect((await quickbooksService.redeliverLatest()).accepted).toBe(false);
    expect(store.get().staged).toHaveLength(before);
  });

  it('keeps failing until the cause is fixed, then syncs on retry', async () => {
    const tx = txFor('ST-BILL-2206');
    expect(await integrationService.process(tx.id)).toBe('failed');
    expect(integrationService.lastAttempt(tx.id)?.code).toBe('VALIDATION_PARTNER');
    await sapService.createBusinessPartner({ name: 'Kalayaan Scaffolding Rentals', role: 'vendor', quickbooksId: 'QB-V-57' });
    expect(await integrationService.process(tx.id)).toBe('synced');
  });

  it('sends SAP outages to the DLQ and recovers', async () => {
    const tx = txFor('ST-INV-1040');
    integrationService.setOutage('sap', true);
    expect(await integrationService.process(tx.id)).toBe('failed');
    integrationService.setOutage('sap', false);
    expect(await integrationService.process(tx.id)).toBe('synced');
  });

  it('holds records inside the payroll lock and releases them', async () => {
    const held = store.get().transactions.find((tx) => tx.pendingReason === 'payroll-lock')!;
    expect(await integrationService.process(held.id)).toBe('pending');
    integrationService.setPayrollLock(false);
    expect(await integrationService.process(held.id)).toBe('synced');
  });

  it('syncs an employee’s time once the personnel number is linked', async () => {
    const tx = store.get().transactions.find((t) => t.idempotencyKey.includes('EISSS-2602-0058'))!;
    integrationService.setPayrollLock(false);
    expect(await integrationService.process(tx.id)).toBe('failed');
    await expect(czethService.linkPersonnelNumber('EISSS-2602-0058', '12')).rejects.toThrow(/8 digits/);
    await expect(czethService.linkPersonnelNumber('EISSS-2602-0058', '00013041')).rejects.toThrow(/already linked/);
    await czethService.linkPersonnelNumber('EISSS-2602-0058', '00026024');
    expect(await integrationService.process(tx.id)).toBe('synced');
  });
});
