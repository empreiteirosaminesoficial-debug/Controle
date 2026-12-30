import React, { useMemo } from 'react';
import { History, ReceiptText } from 'lucide-react';
import type { PaymentInstallment, ServiceRecord } from '../types';
import { formatCurrency } from '../utils/formatters';

interface PaymentHistoryPanelProps {
  services: ServiceRecord[];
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
  isLegacy?: boolean;
}

const formatPaymentDate = (value: string): string => {
  if (!value) return '—';
  const datePart = value.slice(0, 10);
  const parsed = new Date(`${datePart}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleDateString('pt-BR');
};

export const PaymentHistoryPanel: React.FC<PaymentHistoryPanelProps> = ({ services }) => {
  const entries = useMemo(() => {
    const allEntries: PaymentHistoryEntry[] = [];

    services.forEach(service => {
      const history: PaymentInstallment[] = Array.isArray(service.paymentHistory)
        ? service.paymentHistory
        : [];

      if (history.length > 0) {
        history.forEach(payment => {
          if (!payment || !Number.isFinite(payment.amount) || payment.amount <= 0) return;
          allEntries.push({
            id: `${service.id}-${payment.id}`,
            serviceId: service.id,
            serviceDescription: service.description || 'Serviço sem descrição',
            storeName: service.storeName || 'Loja não identificada',
            date: payment.date || '',
            recordedAt: payment.recordedAt || '',
            amount: payment.amount,
            method: payment.method || 'Outro',
          });
        });
        return;
      }

      // Compatibilidade com recebimentos antigos que só possuem valuePaid.
      if (Number.isFinite(service.valuePaid) && service.valuePaid > 0) {
        allEntries.push({
          id: `${service.id}-legacy-payment`,
          serviceId: service.id,
          serviceDescription: service.description || 'Serviço sem descrição',
          storeName: service.storeName || 'Loja não identificada',
          date: service.paidDate || service.date || '',
          recordedAt: service.updatedAt || service.createdAt || '',
          amount: service.valuePaid,
          method: service.paymentMethod || 'Histórico anterior',
          isLegacy: true,
        });
      }
    });

    return allEntries.sort((a, b) => {
      const dateDifference = new Date(b.date || b.recordedAt).getTime() -
        new Date(a.date || a.recordedAt).getTime();
      return (Number.isFinite(dateDifference) ? dateDifference : 0) ||
        b.recordedAt.localeCompare(a.recordedAt) ||
        a.id.localeCompare(b.id);
    });
  }, [services]);

  const totalReceived = entries.reduce((sum, entry) => sum + entry.amount, 0);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
            <History className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Histórico de recebimentos</h2>
            <p className="text-xs text-slate-500">Todos os recebimentos de todas as lojas, sem depender do filtro selecionado.</p>
          </div>
        </div>
        <div className="rounded-xl bg-emerald-50 px-3 py-2 text-right">
          <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Total registrado</div>
          <div className="text-base font-black tabular-nums text-emerald-800">{formatCurrency(totalReceived)}</div>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-7 text-center">
          <ReceiptText className="mx-auto mb-2 h-7 w-7 text-slate-400" />
          <p className="text-sm font-semibold text-slate-600">Nenhum recebimento encontrado.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-3 font-bold">Data</th>
                <th className="px-3 py-3 font-bold">Loja</th>
                <th className="px-3 py-3 font-bold">Serviço</th>
                <th className="px-3 py-3 font-bold">Forma</th>
                <th className="px-3 py-3 text-right font-bold">Valor recebido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map(entry => (
                <tr key={entry.id} className="hover:bg-slate-50/80">
                  <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-700">{formatPaymentDate(entry.date)}</td>
                  <td className="px-3 py-3 font-semibold text-slate-700">{entry.storeName}</td>
                  <td className="max-w-[280px] px-3 py-3 text-slate-600">
                    <div className="truncate font-semibold text-slate-800">{entry.serviceDescription}</div>
                    {entry.isLegacy && <span className="text-[10px] text-amber-700">Registro histórico antigo</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-600">{entry.method}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-extrabold tabular-nums text-emerald-700">{formatCurrency(entry.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50">
              <tr>
                <td colSpan={4} className="px-3 py-3 text-right font-bold text-slate-700">Total de recebimentos ({entries.length})</td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-black tabular-nums text-slate-900">{formatCurrency(totalReceived)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
};
