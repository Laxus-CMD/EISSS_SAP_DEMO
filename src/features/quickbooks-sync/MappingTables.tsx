import { ArrowRight, Save } from 'lucide-react';
import { useState } from 'react';
import { quickbooksService } from '@/services/quickbooksService';
import { useHub } from '@/services/store';
import { Button, Card, CardHeader, fieldClass, StatusBadge, Tabs } from '@/shared/components/ui';
import { useServiceAction } from '@/shared/hooks';
import { cx } from '@/shared/lib/format';
import type { AccountMapping, TaxMapping } from '@/types/erp';

const cell = 'px-4 py-2.5 align-middle';
const head = 'px-4 py-2.5 font-semibold whitespace-nowrap';

function RowError({ message }: { message: string | null }) {
  return message ? <p className="mt-1 max-w-64 text-[11px] text-rose-700 dark:text-rose-300">{message}</p> : null;
}

function AccountRow({ mapping }: { mapping: AccountMapping }) {
  const glAccounts = useHub((s) => s.glAccounts);
  const costCenters = useHub((s) => s.costCenters);
  const [gl, setGl] = useState(mapping.glAccount ?? '');
  const [costCenter, setCostCenter] = useState(mapping.costCenter ?? '');

  const needsCostCenter = glAccounts.find((account) => account.code === gl)?.kind === 'profit-loss';
  const dirty = gl !== (mapping.glAccount ?? '') || (needsCostCenter && costCenter !== (mapping.costCenter ?? ''));
  const save = useServiceAction(
    async () => {
      await quickbooksService.saveAccountMapping({
        qboAccountId: mapping.qboAccountId,
        glAccount: gl,
        costCenter: costCenter || null,
      });
      return `${mapping.qboAccountName} now posts to ${gl}.`;
    },
    { toastErrors: false },
  );

  return (
    <tr>
      <td className={cell}>
        <span className="font-medium text-ink">{mapping.qboAccountName}</span>
        <span className="block text-[11px] text-faint">
          ID {mapping.qboAccountId} · {mapping.qboAccountType}
        </span>
      </td>
      <td className={cx(cell, 'text-faint')}>
        <ArrowRight className="size-4" aria-hidden />
      </td>
      <td className={cell}>
        <select
          aria-label={`SAP GL account for ${mapping.qboAccountName}`}
          value={gl}
          onChange={(event) => setGl(event.target.value)}
          className={cx(fieldClass, 'w-60')}
        >
          <option value="">Choose a GL account</option>
          {glAccounts.map((account) => (
            <option key={account.code} value={account.code}>
              {account.code} · {account.name}
            </option>
          ))}
        </select>
        <RowError message={save.error} />
      </td>
      <td className={cell}>
        <select
          aria-label={`Cost center for ${mapping.qboAccountName}`}
          value={needsCostCenter ? costCenter : ''}
          disabled={!needsCostCenter}
          onChange={(event) => setCostCenter(event.target.value)}
          className={cx(fieldClass, 'w-52 disabled:opacity-60')}
        >
          <option value="">{needsCostCenter || !gl ? 'Choose a cost center' : 'Not required'}</option>
          {costCenters.map((center) => (
            <option key={center.code} value={center.code}>
              {center.code} · {center.name}
            </option>
          ))}
        </select>
      </td>
      <td className={cell}>
        <StatusBadge status={mapping.glAccount ? 'synced' : 'blocked'} label={mapping.glAccount ? 'Mapped' : 'Unmapped'} />
      </td>
      <td className={cx(cell, 'text-right')}>
        <Button icon={Save} disabled={!dirty} busy={save.pending} onClick={() => save.run()}>
          Save
        </Button>
      </td>
    </tr>
  );
}

function TaxRow({ mapping }: { mapping: TaxMapping }) {
  const codes = useHub((s) => s.sapTaxCodes);
  const [code, setCode] = useState(mapping.sapTaxCode ?? '');
  const save = useServiceAction(
    async () => {
      await quickbooksService.saveTaxMapping({ qboTaxCodeId: mapping.qboTaxCodeId, sapTaxCode: code });
      return `${mapping.qboTaxName} now uses ${code}.`;
    },
    { toastErrors: false },
  );
  return (
    <tr>
      <td className={cell}>
        <span className="font-medium text-ink">{mapping.qboTaxName}</span>
        <span className="block text-[11px] text-faint">ID {mapping.qboTaxCodeId}</span>
      </td>
      <td className={cx(cell, 'tabular-nums')}>{mapping.ratePercent}%</td>
      <td className={cell}>
        <select
          aria-label={`SAP tax code for ${mapping.qboTaxName}`}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          className={cx(fieldClass, 'w-64')}
        >
          <option value="">Choose a tax code</option>
          {codes.map((item) => (
            <option key={item.code} value={item.code}>
              {item.code} · {item.name} ({item.ratePercent}%)
            </option>
          ))}
        </select>
        <RowError message={save.error} />
      </td>
      <td className={cell}>
        <StatusBadge status={mapping.sapTaxCode ? 'synced' : 'blocked'} label={mapping.sapTaxCode ? 'Mapped' : 'Unmapped'} />
      </td>
      <td className={cx(cell, 'text-right')}>
        <Button icon={Save} disabled={code === (mapping.sapTaxCode ?? '')} busy={save.pending} onClick={() => save.run()}>
          Save
        </Button>
      </td>
    </tr>
  );
}

export function MappingTables() {
  const accounts = useHub((s) => s.accountMappings);
  const taxes = useHub((s) => s.taxMappings);
  const [filter, setFilter] = useState<'all' | 'unmapped'>('all');
  const unmapped = accounts.filter((m) => !m.glAccount).length;
  const visible = filter === 'all' ? accounts : accounts.filter((m) => !m.glAccount);

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden">
        <div className="p-5 pb-4">
          <CardHeader
            title="Chart of accounts mapping"
            subtitle="QuickBooks account to SAP GL account and cost center. Staged transactions revalidate as soon as you save."
            actions={
              <Tabs
                label="Filter accounts"
                value={filter}
                onChange={setFilter}
                items={[
                  { key: 'all', label: 'All', count: accounts.length },
                  { key: 'unmapped', label: 'Unmapped', count: unmapped },
                ]}
              />
            }
          />
        </div>
        <div className="scroll-slim relative overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">QuickBooks account mappings</caption>
            <thead>
              <tr className="border-y border-line bg-inset text-faint">
                <th scope="col" className={head}>QuickBooks account</th>
                <th scope="col" className={head}><span className="sr-only">Maps to</span></th>
                <th scope="col" className={head}>SAP GL account</th>
                <th scope="col" className={head}>Cost center</th>
                <th scope="col" className={head}>Status</th>
                <th scope="col" className={head}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-body">
              {visible.map((mapping) => (
                <AccountRow key={mapping.qboAccountId} mapping={mapping} />
              ))}
            </tbody>
          </table>
          {visible.length === 0 && <p className="px-4 py-8 text-center text-xs text-muted">Every account is mapped.</p>}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="p-5 pb-4">
          <CardHeader title="Tax code mapping" subtitle="Rates must match, so VAT posts at the rate QuickBooks charged." />
        </div>
        <div className="scroll-slim relative overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Tax code mappings</caption>
            <thead>
              <tr className="border-y border-line bg-inset text-faint">
                <th scope="col" className={head}>QuickBooks tax code</th>
                <th scope="col" className={head}>Rate</th>
                <th scope="col" className={head}>SAP tax code</th>
                <th scope="col" className={head}>Status</th>
                <th scope="col" className={head}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-body">
              {taxes.map((mapping) => (
                <TaxRow key={mapping.qboTaxCodeId} mapping={mapping} />
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
