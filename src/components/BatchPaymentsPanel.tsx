import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, ListChecks, UserRound, Wallet } from 'lucide-react';
import type { PaymentMethod, ServiceRecord } from '../types';
import { formatCurrency } from '../utils/formatters';

export interface BatchPaymentServiceOption {
  service: ServiceRecord;
  laborBalance: number;
  materialBalance: number;
}

interface BatchPaymentsPanelProps {
  services: BatchPaymentServiceOption[];
  onConfirm: (
    serviceIds: string[],
    laborAmount: number,
    materialAmount: number,
    method: PaymentMethod,
    paymentDate: string
  ) => Promise<boolean>;
}

const today = () => {\n  const now = new Date();\n  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);\n};

export const BatchPaymentsPanel: React.FC<BatchPaymentsPanelProps> = ({ services, onConfirm }) => {
  const [selectionMode, setSelectionMode] = useState<'unitaria' | 'multipla'>('multipla');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [laborAmount, setLaborAmount] = useState('');
  const [materialAmount, setMaterialAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('PIX');
  const [paymentDate, setPaymentDate] = useState(today());
  const [saving, setSaving] = useState<'labor' | 'material' | null>(null);
  const [message, setMessage] = useState('');

  const selectedServices = useMemo(
    () => services.filter(item => selectedIds.includes(item.service.id)),
    [services, selectedIds]
  );
  const selectedLaborBalance = selectedServices.reduce((sum, item) => sum + item.laborBalance, 0);
  const selectedMaterialBalance = selectedServices.reduce((sum, item) => sum + item.materialBalance, 0);

  useEffect(() => {
    setSelectedIds(current => current.filter(id => services.some(item => item.service.id === id)));
  }, [services]);

  const toggleService = (id: string) => {
    setSelectedIds(current => {
      if (selectionMode === 'unitaria') return current.includes(id) ? [] : [id];
      return current.includes(id) ? current.filter(item => item !== id) : [...current, id];
    });
    setMessage('');
  };

  const confirm = async (category: 'labor' | 'material') => {
    const amount = Number((category === 'labor' ? laborAmount : materialAmount).replace(',', '.'));
    if (!selectedIds.length) {
      setMessage('Selecione um ou mais serviços antes de confirmar.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage('Informe um valor maior que zero.');
      return;
    }
    const available = category === 'labor' ? selectedLaborBalance : selectedMaterialBalance;
    if (amount > available + 0.009) {
      setMessage(`O valor informado ultrapassa o saldo selecionado de ${formatCurrency(available)}.`);
      return;
    }
    setSaving(category);
    setMessage('');
    try {
      const success = await onConfirm(
        selectedIds,
        category === 'labor' ? amount : 0,
        category === 'material' ? amount : 0,
        method,
        paymentDate
      );
      if (success) {
        if (category === 'labor') setLaborAmount('');
        else setMaterialAmount('');
        setMessage('Pagamento registrado e distribuído entre os serviços selecionados.');
      } else {
        setMessage('Não foi possível confirmar todos os registros. Confira os dados e a conexão antes de tentar novamente.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao registrar o pagamento.');
    } finally {
      setSaving(null);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Registrar recebimentos</h2>
          <p className="text-xs text-slate-500 mt-1">Escolha um serviço ou vários. O rateio começa pelos débitos mais antigos.</p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button type="button" onClick={() => { setSelectionMode('unitaria'); setSelectedIds(ids => ids.slice(0, 1)); }}
            className={`px-3 py-2 rounded-lg text-xs font-bold ${selectionMode === 'unitaria' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-white'}`}>
            <UserRound className="w-3.5 h-3.5 inline mr-1" /> Unitária
          </button>
          <button type="button" onClick={() => setSelectionMode('multipla')}
            className={`px-3 py-2 rounded-lg text-xs font-bold ${selectionMode === 'multipla' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-white'}`}>
            <ListChecks className="w-3.5 h-3.5 inline mr-1" /> Várias
          </button>
        </div>
      </div>

      {services.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
          Não há serviços com saldo em aberto nos filtros atuais.
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {services.map(({ service, laborBalance, materialBalance }) => {
          const selected = selectedIds.includes(service.id);
          return (
            <button key={service.id} type="button" onClick={() => toggleService(service.id)}
              className={`text-left rounded-xl border p-3 transition ${selected ? 'border-sky-400 bg-sky-50' : 'border-slate-200 hover:border-slate-300 bg-white'}`}>
              <div className="flex items-start gap-2">
                {selected ? <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" /> : <Circle className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />}
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm text-slate-900 truncate">{service.description}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{service.storeName} • {service.date}</div>
                  <div className="grid grid-cols-2 gap-2 mt-2 text-[11px]">
                    <span className="text-emerald-700">Serviço: <strong>{formatCurrency(laborBalance)}</strong></span>
                    <span className="text-purple-700">Nota/material: <strong>{formatCurrency(materialBalance)}</strong></span>
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
      )}

      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
        <div className="flex flex-wrap justify-between gap-2 text-xs">
          <span className="font-bold text-slate-700">{selectedServices.length} serviço(s) selecionado(s)</span>
          <span className="text-slate-600">Disponível: Serviço {formatCurrency(selectedLaborBalance)} • NF/material {formatCurrency(selectedMaterialBalance)}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
          <label className="text-xs font-semibold text-slate-700">Forma de pagamento
            <select value={method} onChange={event => setMethod(event.target.value as PaymentMethod)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              {(['PIX', 'Boleto', 'Cartão', 'Transferência', 'Dinheiro', 'Outro'] as PaymentMethod[]).map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">Data do recebimento
            <input type="date" value={paymentDate} max={today()} onChange={event => setPaymentDate(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-800"><Wallet className="w-4 h-4" /> Receber serviço / mão de obra</div>
          <label className="block text-xs font-semibold text-slate-700">Valor recebido (R$)
            <input type="number" min="0.01" step="0.01" value={laborAmount} onChange={event => setLaborAmount(event.target.value)} placeholder="0,00" className="mt-1 w-full rounded-lg border border-emerald-300 bg-white px-3 py-2.5 text-base font-bold" />
          </label>
          <div className="text-[11px] text-emerald-800">Saldo selecionado: {formatCurrency(selectedLaborBalance)}</div>
          <button type="button" disabled={saving !== null || !selectedIds.length} onClick={() => void confirm('labor')}
            className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm py-2.5">
            {saving === 'labor' ? 'Confirmando...' : 'Confirmar recebimento do serviço'}
          </button>
        </div>

        <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-purple-800"><Wallet className="w-4 h-4" /> Receber Nota Fiscal / material</div>
          <label className="block text-xs font-semibold text-slate-700">Valor recebido (R$)
            <input type="number" min="0.01" step="0.01" value={materialAmount} onChange={event => setMaterialAmount(event.target.value)} placeholder="0,00" className="mt-1 w-full rounded-lg border border-purple-300 bg-white px-3 py-2.5 text-base font-bold" />
          </label>
          <div className="text-[11px] text-purple-800">Saldo selecionado: {formatCurrency(selectedMaterialBalance)}</div>
          <button type="button" disabled={saving !== null || !selectedIds.length} onClick={() => void confirm('material')}
            className="w-full rounded-lg bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-sm py-2.5">
            {saving === 'material' ? 'Confirmando...' : 'Confirmar recebimento da NF'}
          </button>
        </div>
      </div>
      {message && <p role="status" className="text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg p-3">{message}</p>}
    </section>
  );
};
