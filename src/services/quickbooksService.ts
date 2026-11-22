import { toWorkDate } from '@/shared/lib/time';
import type { FinancialObject, HubState, StagedTransaction, SyncStatus } from '@/types/erp';
import { accountMappingInput, stagedTransactionSchema, taxMappingInput } from '@/types/schemas';
import { integrationService } from './integrationService';
import { buildFinancialPayload } from './sapPayload';
import { getConnection, ServiceError, store, wait } from './store';

/** Simulated QuickBooks Online webhook listener and accounting API. */

export const REALM_ID = '9341453908021';

export const FINANCIAL_LABEL: Record<FinancialObject, string> = {
  invoice: 'Invoice',
  bill: 'Vendor bill',
  payment: 'Payment',
  journal: 'Journal entry',
};

/** SyncToken is part of the key: an edited document is a new event, a redelivery is not. */
export const idempotencyKeyFor = (tx: Pick<StagedTransaction, 'object' | 'qboId' | 'syncToken'>) =>
  `qbo:${REALM_ID}:${tx.object}:${tx.qboId}:v${tx.syncToken}`;

function assertReachable() {
  if (getConnection('quickbooks').simulatedOutage) {
    throw new ServiceError('QBO_UNREACHABLE', 'The QuickBooks webhook listener is offline. Nothing was received.');
  }
}

type Template = Pick<
  StagedTransaction,
  'object' | 'partnerQboId' | 'partnerName' | 'partnerRole' | 'lines' | 'taxAmount' | 'totalAmount'
> & { prefix: string };

const TEMPLATES: Template[] = [
  {
    object: 'invoice',
    prefix: 'INV',
    partnerQboId: 'QB-C-12',
    partnerName: 'Northgrid Power Corp.',
    partnerRole: 'customer',
    lines: [
      { description: 'Switchgear commissioning', qboAccountId: '79', qboTaxCodeId: 'TX-12S', amount: 34_500_000, side: 'credit' },
    ],
    taxAmount: 4_140_000,
    totalAmount: 38_640_000,
  },
  {
    object: 'bill',
    prefix: 'BILL',
    partnerQboId: 'QB-V-41',
    partnerName: 'Visayas Cable & Conduit Supply',
    partnerRole: 'vendor',
    lines: [
      { description: 'XLPE cable, 3C x 95 sqmm', qboAccountId: '85', qboTaxCodeId: 'TX-12P', amount: 18_750_000, side: 'debit' },
    ],
    taxAmount: 2_250_000,
    totalAmount: 21_000_000,
  },
  {
    object: 'payment',
    prefix: 'PMT',
    partnerQboId: 'QB-C-14',
    partnerName: 'Calabarzon Cold Storage Inc.',
    partnerRole: 'customer',
    lines: [{ description: 'Progress billing 3', qboAccountId: '35', qboTaxCodeId: null, amount: 12_500_000, side: 'debit' }],
    taxAmount: 0,
    totalAmount: 12_500_000,
  },
];

export type StagingStatus = SyncStatus | 'staged';

export function stagingStatus(stagedId: string, transactions: HubState['transactions']): StagingStatus {
  return transactions.find((tx) => tx.sourceRef === stagedId)?.status ?? 'staged';
}

/** Accepts an event once. A redelivery of a known key changes nothing. */
function ingest(event: StagedTransaction): boolean {
  const key = idempotencyKeyFor(event);
  if (store.get().staged.some((item) => idempotencyKeyFor(item) === key)) return false;
  store.update((s) => ({ staged: [event, ...s.staged] }));
  return true;
}

async function post(stagedId: string): Promise<SyncStatus> {
  const state = store.get();
  const staged = state.staged.find((item) => item.id === stagedId);
  if (!staged) throw new ServiceError('NOT_FOUND', 'That staged transaction no longer exists.');
  const { id } = integrationService.enqueue({
    idempotencyKey: idempotencyKeyFor(staged),
    source: 'quickbooks',
    object: staged.object,
    sourceRef: staged.id,
    summary: `${FINANCIAL_LABEL[staged.object]} ${staged.docNumber}${staged.partnerName ? `, ${staged.partnerName}` : ''}`,
    payload: buildFinancialPayload(staged, state),
  });
  return integrationService.process(id);
}

export const quickbooksService = {
  post,

  async postMany(stagedIds: string[]): Promise<Record<SyncStatus, number>> {
    const outcomes = await Promise.all(stagedIds.map(post));
    return {
      synced: outcomes.filter((o) => o === 'synced').length,
      pending: outcomes.filter((o) => o === 'pending').length,
      failed: outcomes.filter((o) => o === 'failed').length,
    };
  },

  /** Delivers the next sample webhook. */
  async receiveWebhook(): Promise<StagedTransaction> {
    await wait();
    assertReachable();
    const count = store.get().staged.length;
    const template = TEMPLATES[count % TEMPLATES.length];
    if (!template) throw new ServiceError('NO_TEMPLATE', 'No sample webhook is configured.');
    const { prefix, ...body } = template;
    const serial = 1100 + count;
    const staged = stagedTransactionSchema.parse({
      ...body,
      id: crypto.randomUUID(),
      qboId: String(serial),
      syncToken: 0,
      docNumber: `${prefix}-${serial}`,
      txnDate: toWorkDate(new Date()),
      receivedAt: new Date().toISOString(),
    });
    ingest(staged);
    return staged;
  },

  /** QuickBooks delivers at least once, so the newest event can arrive again. */
  async redeliverLatest(): Promise<{ docNumber: string; idempotencyKey: string; accepted: boolean }> {
    await wait();
    assertReachable();
    const latest = store.get().staged[0];
    if (!latest) throw new ServiceError('NOTHING_TO_REPLAY', 'No webhook has been received yet.');
    const accepted = ingest({ ...latest, id: crypto.randomUUID(), receivedAt: new Date().toISOString() });
    return { docNumber: latest.docNumber, idempotencyKey: idempotencyKeyFor(latest), accepted };
  },

  async saveAccountMapping(input: { qboAccountId: string; glAccount: string; costCenter: string | null }) {
    const value = accountMappingInput.parse(input);
    const gl = store.get().glAccounts.find((account) => account.code === value.glAccount);
    if (!gl) throw new ServiceError('GL_NOT_FOUND', 'That GL account does not exist in SAP.');
    if (gl.kind === 'profit-loss' && !value.costCenter) {
      throw new ServiceError('COST_CENTER_REQUIRED', `${gl.code} is a profit and loss account, so it needs a cost center.`);
    }
    await wait(200, 400);
    store.update((s) => ({
      accountMappings: s.accountMappings.map((m) =>
        m.qboAccountId === value.qboAccountId
          ? { ...m, glAccount: value.glAccount, costCenter: gl.kind === 'profit-loss' ? value.costCenter : null }
          : m,
      ),
    }));
  },

  async saveTaxMapping(input: { qboTaxCodeId: string; sapTaxCode: string }) {
    const value = taxMappingInput.parse(input);
    const state = store.get();
    const tax = state.sapTaxCodes.find((code) => code.code === value.sapTaxCode);
    const mapping = state.taxMappings.find((m) => m.qboTaxCodeId === value.qboTaxCodeId);
    if (!tax || !mapping) throw new ServiceError('TAX_NOT_FOUND', 'That tax code does not exist in SAP.');
    if (tax.ratePercent !== mapping.ratePercent) {
      throw new ServiceError(
        'TAX_RATE_MISMATCH',
        `${mapping.qboTaxName} is ${mapping.ratePercent}% but ${tax.code} is ${tax.ratePercent}%. Choose a code with the same rate.`,
      );
    }
    await wait(200, 400);
    store.update((s) => ({
      taxMappings: s.taxMappings.map((m) =>
        m.qboTaxCodeId === value.qboTaxCodeId ? { ...m, sapTaxCode: value.sapTaxCode } : m,
      ),
    }));
  },
};
