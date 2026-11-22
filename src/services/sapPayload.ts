import type { HubState, StagedTransaction } from '@/types/erp';

const S4_DOCUMENT_TYPE: Record<StagedTransaction['object'], string> = {
  invoice: 'DR',
  bill: 'KR',
  payment: 'DZ',
  journal: 'SA',
};

const COMPANY_CODE = 'EI01';

type PostingContext = Pick<HubState, 'sapTarget' | 'businessPartners' | 'accountMappings' | 'taxMappings'>;

/** Builds the body for the active SAP target, using the mappings in force right now. */
export function buildFinancialPayload(tx: StagedTransaction, state: PostingContext): Record<string, unknown> {
  const partner = state.businessPartners.find(
    (bp) => bp.role === tx.partnerRole && bp.quickbooksId === tx.partnerQboId,
  );
  const accounts = new Map(state.accountMappings.map((m) => [m.qboAccountId, m]));
  const taxes = new Map(state.taxMappings.map((m) => [m.qboTaxCodeId, m]));
  const pesos = (value: number) => value / 100;

  const lines = tx.lines.map((line) => ({
    description: line.description,
    gl: accounts.get(line.qboAccountId)?.glAccount ?? null,
    costCenter: accounts.get(line.qboAccountId)?.costCenter ?? null,
    tax: line.qboTaxCodeId ? (taxes.get(line.qboTaxCodeId)?.sapTaxCode ?? null) : null,
    amount: pesos(line.amount),
    side: line.side,
  }));

  if (state.sapTarget === 'S4') {
    return {
      CompanyCode: COMPANY_CODE,
      AccountingDocumentType: S4_DOCUMENT_TYPE[tx.object],
      DocumentReferenceID: tx.docNumber,
      PostingDate: tx.txnDate,
      TransactionCurrency: 'PHP',
      ...(tx.partnerRole === 'customer' && { Customer: partner?.code ?? null }),
      ...(tx.partnerRole === 'vendor' && { Supplier: partner?.code ?? null }),
      Items: lines.map((l) => ({
        GLAccount: l.gl,
        CostCenter: l.costCenter,
        TaxCode: l.tax,
        DebitCreditCode: l.side === 'debit' ? 'S' : 'H',
        AmountInTransactionCurrency: l.amount,
        DocumentItemText: l.description,
      })),
    };
  }

  if (tx.object === 'journal') {
    return {
      ReferenceDate: tx.txnDate,
      Reference: tx.docNumber,
      JournalEntryLines: lines.map((l) => ({
        AccountCode: l.gl,
        Debit: l.side === 'debit' ? l.amount : 0,
        Credit: l.side === 'credit' ? l.amount : 0,
        CostingCode: l.costCenter,
        LineMemo: l.description,
      })),
    };
  }

  if (tx.object === 'payment') {
    return {
      CardCode: partner?.code ?? null,
      DocDate: tx.txnDate,
      CounterReference: tx.docNumber,
      TransferAccount: lines[0]?.gl ?? null,
      TransferSum: pesos(tx.totalAmount),
    };
  }

  return {
    CardCode: partner?.code ?? null,
    DocDate: tx.txnDate,
    NumAtCard: tx.docNumber,
    DocCurrency: 'PHP',
    DocumentLines: lines.map((l) => ({
      ItemDescription: l.description,
      AccountCode: l.gl,
      CostingCode: l.costCenter,
      VatGroup: l.tax,
      LineTotal: l.amount,
    })),
    VatSum: pesos(tx.taxAmount),
    DocTotal: pesos(tx.totalAmount),
  };
}
