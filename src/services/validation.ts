import { formatPeso } from '@/shared/lib/format';
import type { HubState, StagedTransaction, ValidationCheck } from '@/types/erp';
import { stagedTransactionSchema } from '@/types/schemas';

export type MasterData = Pick<
  HubState,
  'businessPartners' | 'accountMappings' | 'taxMappings' | 'glAccounts' | 'postingPeriods'
>;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const unique = (values: string[]) => [...new Set(values)];

/** Every check runs, so the reviewer sees all problems at once. */
export function validateStaged(tx: StagedTransaction, master: MasterData): ValidationCheck[] {
  const checks: ValidationCheck[] = [];
  const add = (id: ValidationCheck['id'], label: string, problem: string | null, ok: string) =>
    checks.push({ id, label, passed: problem === null, detail: problem ?? ok });

  const parsed = stagedTransactionSchema.safeParse(tx);
  add(
    'schema',
    'Payload schema',
    parsed.success ? null : (parsed.error.issues[0]?.message ?? 'Payload is malformed.'),
    'Payload matches the QuickBooks contract.',
  );

  if (tx.partnerRole) {
    const label = tx.partnerRole === 'customer' ? 'Customer master' : 'Vendor master';
    const partner = master.businessPartners.find(
      (bp) => bp.role === tx.partnerRole && bp.quickbooksId === tx.partnerQboId,
    );
    const name = tx.partnerName ?? 'Partner';
    add(
      'partner',
      label,
      !partner
        ? `${name} does not exist in SAP. Create the business partner, then post.`
        : partner.blocked
          ? `${partner.code} is blocked for posting in SAP.`
          : null,
      `Matched to ${partner?.code ?? ''}.`,
    );
  }

  const mappings = new Map(master.accountMappings.map((m) => [m.qboAccountId, m]));
  const accountIds = unique(tx.lines.map((line) => line.qboAccountId));
  const unmapped = accountIds.filter((id) => !mappings.get(id)?.glAccount);
  add(
    'accounts',
    'GL accounts',
    unmapped.length
      ? `No GL account mapped for ${unmapped.map((id) => mappings.get(id)?.qboAccountName ?? id).join(', ')}.`
      : null,
    `${accountIds.length} of ${accountIds.length} accounts mapped.`,
  );

  const glKinds = new Map(master.glAccounts.map((gl) => [gl.code, gl.kind]));
  const missingCostCenter = accountIds.filter((id) => {
    const mapping = mappings.get(id);
    return mapping?.glAccount && glKinds.get(mapping.glAccount) === 'profit-loss' && !mapping.costCenter;
  });
  add(
    'cost-center',
    'Cost centers',
    missingCostCenter.length
      ? `Profit and loss accounts need a cost center: ${missingCostCenter
          .map((id) => mappings.get(id)?.qboAccountName ?? id)
          .join(', ')}.`
      : null,
    'Assigned wherever CO requires one.',
  );

  const taxes = new Map(master.taxMappings.map((m) => [m.qboTaxCodeId, m]));
  const unmappedTax = unique(tx.lines.flatMap((line) => line.qboTaxCodeId ?? [])).filter(
    (id) => !taxes.get(id)?.sapTaxCode,
  );
  add(
    'tax',
    'Tax codes',
    unmappedTax.length
      ? `No SAP tax code mapped for ${unmappedTax.map((id) => taxes.get(id)?.qboTaxName ?? id).join(', ')}.`
      : null,
    'All tax codes mapped.',
  );

  if (tx.object === 'journal') {
    const debit = sum(tx.lines.filter((l) => l.side === 'debit').map((l) => l.amount));
    const credit = sum(tx.lines.filter((l) => l.side === 'credit').map((l) => l.amount));
    add(
      'balance',
      'Debits and credits',
      debit !== credit ? `Out of balance by ${formatPeso(Math.abs(debit - credit))}. Correct it in QuickBooks.` : null,
      `Balanced at ${formatPeso(debit)}.`,
    );
  } else {
    const computed = sum(tx.lines.map((l) => l.amount)) + tx.taxAmount;
    add(
      'balance',
      'Document total',
      computed !== tx.totalAmount
        ? `Lines plus tax come to ${formatPeso(computed)}, but the total is ${formatPeso(tx.totalAmount)}.`
        : null,
      `Lines plus tax equal ${formatPeso(tx.totalAmount)}.`,
    );
  }

  const period = tx.txnDate.slice(0, 7);
  add(
    'period',
    'Posting period',
    master.postingPeriods.find((p) => p.period === period)?.open ? null : `Posting period ${period} is closed in SAP.`,
    `Period ${period} is open.`,
  );

  return checks;
}

export const isValid = (checks: ValidationCheck[]) => checks.every((check) => check.passed);
