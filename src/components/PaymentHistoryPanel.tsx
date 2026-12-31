import React, { useMemo } from 'react';
import { History, ReceiptText } from 'lucide-react';
import type { FinancialPaymentRecord, PaymentInstallment, ServiceRecord } from '../types';
import { formatCurrency } from '../utils/formatters';

interface PaymentHistoryPanelProps {
  services: ServiceRecord[];
  payments?: FinancialPaymentRecord[];
}

interface PaymentHistoryEntry {
  id: string;
  serviceId: string;
  serviceDescription: string;
  storeName: string;
  date: string;
  recordedAt: string;
  amount: number;
  method: string;
  category: string;
  isLegacy?: boolean;
}

const formatPaymentDate = (value: string): string => {
  if (!value) return '—';
  const datePart = value.slice(0, 10);
  const parsed = new Date(`${datePart}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleDateString('pt-BR');
};

export const PaymentHistoryPanel: React.FC<PaymentHistoryPanelProps> = ({ services, payments = [] }) => {
  const entries = useMemo(() => {
    const serviceById = new Map<string, ServiceRecord>(services.map(service => [service.id, service] as const));
    const privateEntries: PaymentHistoryEntry[] = [];
    const privateSignatures = new Set<string>();
    const privateAllocatedByService = new Map<string, number>();

    payments.forEach(payment => {
      const allocations = Array.isArray(payment.allocations) ? payment.allocations : [];
      if (allocations.length === 0) {
        if (!Number.isFinite(payment.amount) || payment.amount <= 0) return;
        privateEntries.push({
          id: payment.id,
          serviceId: '',
          serviceDescription: 'Recebimento sem serviço vinculado',
          storeName: services.find(service => service.storeId === payment.storeId)?.storeName || 'Loja não identificada',
          date: payment.date || '',
          recordedAt: payment.recordedAt || '',
          amount: payment.amount,
          method: payment.method || 'Outro',
          category: 'Não classificado',
        });
        return;
      }

      const grouped = new Map<string, { serviceId: string; amount: number; category: string }>();
      const totalsByService = new Map<string, number>();
      allocations.forEach(allocation => {
        if (!Number.isFinite(allocation.amount) || allocation.amount <= 0) return;
        const category = allocation.sourceType === 'labor'
          ? 'Mão de obra'
          : allocation.sourceType === 'legacy_debit'
            ? 'Débito legado / material'
            : 'Compra de material';
        const key = `${allocation.serviceId}|${category}`;
        const current = grouped.get(key) || { serviceId: allocation.serviceId, amount: 0, category };
        current.amount += allocation.amount;
        grouped.set(key, current);
        totalsByService.set(allocation.serviceId, (totalsByService.get(allocation.serviceId) || 0) + allocation.amount);
      });

      totalsByService.forEach((amount, serviceId) => {
        privateAllocatedByService.set(serviceId, (privateAllocatedByService.get(serviceId) || 0) + amount);
        privateSignatures.add(`${serviceId}|${(payment.date || '').slice(0, 10)}|${payment.method}|${amount.toFixed(2)}`);
      });

      grouped.forEach((item, key) => {
        const service = serviceById.get(item.serviceId);
        privateEntries.push({
          id: `${payment.id}-${key}`,
          serviceId: item.serviceId,
          serviceDescription: service?.serviceTitle || service?.description || 'Serviço não localizado',
          storeName: service?.storeName || services.find(candidate => candidate.storeId === payment.storeId)?.storeName || 'Loja não identificada',
          date: payment.date || '',
          recordedAt: payment.recordedAt || '',
          amount: item.amount,
          method: payment.method || 'Outro',
          category: item.category,
        });
      });
    });

    const legacyEntries: PaymentHistoryEntry[] = [];
    services.forEach(service => {
      const history: PaymentInstallment[] = Array.isArray(service.paymentHistory) ? service.paymentHistory : [];
      if (history.length > 0) {
        history.forEach(payment => {
          if (!payment || !Number.isFinite(payment.amount) || payment.amount <= 0) return;
          const matchingPrivateEntry = privateSignatures.has(
            `${service.id}|${(payment.date || '').slice(0, 10)}|${payment.method}|${payment.amount.toFixed(2)}`
          );
          if (matchingPrivateEntry) return;
          legacyEntries.push({
            id: `${service.id}-${payment.id}`,
            serviceId: service.id,
            serviceDescription: service.serviceTitle || service.description || 'Serviço sem descrição',
            storeName: service.storeName || 'Loja não identificada',
            date: payment.date || '',
            recordedAt: payment.recordedAt || '',
            amount: payment.amount,
            method: payment.method || 'Outro',
            category: 'Histórico anterior sem rateio',
            isLegacy: true,
          });
        });
        return;
      }

      const legacyRemainder = Math.max(0, (service.valuePaid || 0) - (privateAllocatedByService.get(service.id) || 0));
      if (Number.isFinite(legacyRemainder) && legacyRemainder > 0.009) {
        legacyEntries.push({
          id: `${service.id}-legacy-payment`,
          serviceId: service.id,
          serviceDescription: service.serviceTitle || service.description || 'Serviço sem descrição',
          storeName: service.storeName || 'Loja não identificada',
          date: service.paidDate || service.date || '',
          recordedAt: service.updatedAt || service.createdAt || '',
          amount: legacyRemainder,
          method: service.paymentMethod || 'Histórico anterior',
          category: 'Histórico anterior sem rateio',
          isLegacy: true,
        });
      }
    });

    return [...privateEntries, ...legacyEntries].sort((a, b) => {
      const dateDifference = new Date(b.date || b.recordedAt).getTime() -
        new Date(a.date || a.recordedAt).getTime();
      return (Number.isFinite(dateDifference) ? dateDifference : 0) ||
        b.recordedAt.localeCompare(a.recordedAt) ||
        a.id.localeCompare(b.id);
    });
  }, [services, payments]);

  const serviceEntries = entries.filter(entry => entry.isLegacy || entry.category === 'Mão de obra' || entry.category === 'Não classificado');
  const noteEntries = entries.filter(entry => !entry.isLegacy && entry.category !== 'Mão de obra' && entry.category !== 'Não classificado');
  const serviceTotal = serviceEntries.reduce((sum, entry) => sum + entry.amount, 0);
  const noteTotal = noteEntries.reduce((sum, entry) => sum + entry.amount, 0);
  const totalReceived = serviceTotal + noteTotal;
  const legacyTotal = serviceEntries.filter(entry => entry.isLegacy).reduce((sum, entry) => sum + entry.amount, 0);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Histórico de pagamentos</h2>
            <p className="text-xs text-slate-500">Recebimentos separados entre serviços e notas fiscais, mantendo todas as lojas no histórico.</p>
          </div>
        </div>
        <div className="rounded-xl bg-emerald-50 px-3 py-2 text-right">
          <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Total listado</div>
          <div className="text-base font-black tabular-nums text-emerald-800">{formatCurrency(totalReceived)}</div>
        </div>
      </div>

      {legacyTotal > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          {formatCurrency(legacyTotal)} em registros antigos não possui rateio financeiro explícito. Esses valores são identificados separadamente e não são usados como alocações novas.
        </p>
      )}

      <div className="space-y-3">
        <section className="overflow-hidden rounded-xl border border-emerald-200 bg-white">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 bg-emerald-50 px-4 py-3">
            <div><h3 className="text-sm font-extrabold text-emerald-950">Serviços</h3><p className="text-[11px] text-emerald-800">Recebimentos de mão de obra e histórico anterior</p></div>
            <div className="text-right"><div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Total de serviços · {serviceEntries.length} itens</div><div className="text-base font-black tabular-nums text-emerald-900">{formatCurrency(serviceTotal)}</div></div>
          </header>
          {serviceEntries.length === 0 ? <p className="p-5 text-center text-xs text-slate-500">Nenhum recebimento de serviço encontrado.</p> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3 font-bold">Data</th><th className="px-3 py-3 font-bold">Loja</th><th className="px-3 py-3 font-bold">Serviço</th><th className="px-3 py-3 font-bold">Categoria</th><th className="px-3 py-3 font-bold">Forma</th><th className="px-3 py-3 text-right font-bold">Valor recebido</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{serviceEntries.map(entry => <tr key={entry.id} className="hover:bg-slate-50/80"><td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-700">{formatPaymentDate(entry.date)}</td><td className="px-3 py-3 font-semibold text-slate-700">{entry.storeName}</td><td className="max-w-[240px] px-3 py-3 text-slate-600"><div className="truncate font-semibold text-slate-800">{entry.serviceDescription}</div></td><td className="px-3 py-3 text-slate-600">{entry.category}</td><td className="whitespace-nowrap px-3 py-3 text-slate-600">{entry.method}</td><td className="whitespace-nowrap px-3 py-3 text-right font-extrabold tabular-nums text-emerald-700">{formatCurrency(entry.amount)}</td></tr>)}</tbody>
            </table></div>
          )}
        </section>

        <section className="overflow-hidden rounded-xl border border-violet-200 bg-white">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-200 bg-violet-50 px-4 py-3">
            <div><h3 className="text-sm font-extrabold text-violet-950">Notas fiscais / materiais</h3><p className="text-[11px] text-violet-800">Recebimentos destinados a notas fiscais e compras de materiais</p></div>
            <div className="text-right"><div className="text-[10px] font-bold uppercase tracking-wide text-violet-700">Total de notas · {noteEntries.length} itens</div><div className="text-base font-black tabular-nums text-violet-900">{formatCurrency(noteTotal)}</div></div>
          </header>
          {noteEntries.length === 0 ? <p className="p-5 text-center text-xs text-slate-500">Nenhum recebimento de nota fiscal/material encontrado.</p> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-violet-50/50 text-[10px] uppercase tracking-wide text-violet-700"><tr><th className="px-3 py-3 font-bold">Data</th><th className="px-3 py-3 font-bold">Loja</th><th className="px-3 py-3 font-bold">Serviço vinculado</th><th className="px-3 py-3 font-bold">Categoria</th><th className="px-3 py-3 font-bold">Forma</th><th className="px-3 py-3 text-right font-bold">Valor recebido</th></tr></thead>
              <tbody className="divide-y divide-violet-100">{noteEntries.map(entry => <tr key={entry.id} className="bg-violet-50/20 hover:bg-violet-50/60"><td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-700">{formatPaymentDate(entry.date)}</td><td className="px-3 py-3 font-semibold text-slate-700">{entry.storeName}</td><td className="max-w-[240px] px-3 py-3 text-slate-600"><div className="truncate font-semibold text-slate-800">{entry.serviceDescription}</div></td><td className="px-3 py-3 font-semibold text-violet-800">{entry.category}</td><td className="whitespace-nowrap px-3 py-3 text-slate-600">{entry.method}</td><td className="whitespace-nowrap px-3 py-3 text-right font-extrabold tabular-nums text-violet-800">{formatCurrency(entry.amount)}</td></tr>)}</tbody>
            </table></div>
          )}
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3">
        <span className="text-xs font-bold text-slate-700">Total geral recebido · {serviceEntries.length + noteEntries.length} itens</span>
        <span className="text-lg font-black tabular-nums text-slate-900">{formatCurrency(totalReceived)}</span>
      </div>
    </section>
  );
};
