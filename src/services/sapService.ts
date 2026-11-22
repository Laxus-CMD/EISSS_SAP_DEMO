import type { BusinessPartner, IntegrationTransaction, SapTarget, TransactionObject } from '@/types/erp';
import { getConnection, ServiceError, store, wait } from './store';

/** Simulated SAP Business One Service Layer / S/4HANA OData client. */

const ENDPOINTS: Record<SapTarget, Record<TransactionObject, string>> = {
  B1: {
    invoice: '/b1s/v2/Invoices',
    bill: '/b1s/v2/PurchaseInvoices',
    payment: '/b1s/v2/IncomingPayments',
    journal: '/b1s/v2/JournalEntries',
    'time-event': '/b1s/v2/ProjectManagementTimeSheet',
    overtime: '/b1s/v2/ProjectManagementTimeSheet',
    leave: '/b1s/v2/EmployeesInfo/Absence',
  },
  S4: {
    invoice: '/sap/bc/srt/scs_ext/sap/journalentrycreaterequestconfi',
    bill: '/sap/opu/odata/sap/API_SUPPLIERINVOICE_PROCESS_SRV/A_SupplierInvoice',
    payment: '/sap/bc/srt/scs_ext/sap/journalentrycreaterequestconfi',
    journal: '/sap/bc/srt/scs_ext/sap/journalentrycreaterequestconfi',
    'time-event': '/sap/opu/odata/sap/API_MANAGE_WORKFORCE_TIMESHEET/TimeSheetEntryCollection',
    overtime: '/sap/opu/odata/sap/API_MANAGE_WORKFORCE_TIMESHEET/TimeSheetEntryCollection',
    leave: '/sap/opu/odata/sap/API_MANAGE_WORKFORCE_TIMESHEET/TimeSheetEntryCollection',
  },
};

export const SAP_TARGET_LABEL: Record<SapTarget, string> = {
  B1: 'SAP Business One',
  S4: 'SAP S/4HANA',
};

function assertReachable() {
  if (getConnection('sap').simulatedOutage) {
    throw new ServiceError('SAP_UNREACHABLE', 'SAP did not respond (503 Service Unavailable).');
  }
}

export const sapService = {
  endpointFor: (target: SapTarget, object: TransactionObject) => ENDPOINTS[target][object],

  /**
   * Posts once per idempotency key. A repeat call with a known key returns the
   * original document instead of creating another.
   */
  async post(
    tx: Pick<IntegrationTransaction, 'idempotencyKey' | 'object'>,
  ): Promise<{ documentNumber: string; replayed: boolean }> {
    await wait();
    assertReachable();

    const state = store.get();
    const existing = state.sapDocuments.find((doc) => doc.idempotencyKey === tx.idempotencyKey);
    if (existing) return { documentNumber: existing.documentNumber, replayed: true };

    const documentNumber = String(state.nextSapDocument);
    store.update((s) => ({
      nextSapDocument: s.nextSapDocument + 1,
      sapDocuments: [
        ...s.sapDocuments,
        {
          documentNumber,
          idempotencyKey: tx.idempotencyKey,
          endpoint: ENDPOINTS[s.sapTarget][tx.object],
          postedAt: new Date().toISOString(),
        },
      ],
    }));
    return { documentNumber, replayed: false };
  },

  async createBusinessPartner(
    input: Pick<BusinessPartner, 'name' | 'role' | 'quickbooksId'>,
  ): Promise<BusinessPartner> {
    await wait();
    assertReachable();
    const partners = store.get().businessPartners;
    const existing = partners.find((bp) => bp.role === input.role && bp.quickbooksId === input.quickbooksId);
    if (existing) return existing;

    const prefix = input.role === 'customer' ? 'C' : 'V';
    const highest = Math.max(
      0,
      ...partners.filter((bp) => bp.role === input.role).map((bp) => Number(bp.code.slice(1))),
    );
    const created: BusinessPartner = {
      ...input,
      code: `${prefix}${String(highest + 1).padStart(5, '0')}`,
      blocked: false,
    };
    store.update((s) => ({ businessPartners: [...s.businessPartners, created] }));
    return created;
  },

  setTarget(target: SapTarget) {
    store.update(() => ({ sapTarget: target }));
  },
};
