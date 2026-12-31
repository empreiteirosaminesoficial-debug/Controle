import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, ListChecks, Search, UserRound, Wallet } from 'lucide-react';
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

const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const BatchPaymentsPanel: React.FC<BatchPaymentsPanelProps> = ({ services, onConfirm }) => {
  const [selectionMode, setSelectionMode] = useState<'unitaria' | 'multipla'>('unitaria');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [laborAmount, setLaborAmount] = useState('');
  const [materialAmount, setMaterialAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('PIX');
  const [paymentDate, setPaymentDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const visibleServices = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR');
    if (!query) return services;
    return services.filter(({ service }) =>
      [service.storeName, service.description, service.serviceTitle || '', service.date]
        .some(value => value.toLocaleLowerCase('pt-BR').includes(query))
    );
  }, [services, search]);

  const selectedServices = useMemo(
    () => services.filter(item => selectedIds.includes(item.service.id)),
    [services, selectedIds]
  );
  const selectedLaborBalance = selectedServices.reduce((sum, item) => sum + item.laborBalance, 0);
  const selectedMaterialBalance = selectedServices.reduce((sum, item) => sum + item.materialBalance, 0);
  const parsedLaborAmount = Number(laborAmount.replace(',', '.')) || 0;
  const parsedMaterialAmount = Number(materialAmount.replace(',', '.')) || 0;
  const totalPayment = parsedLaborAmount + parsedMaterialAmount;

  useEffect(() => {
    setSelectedIds(current => current.filter(id => services.some(item => item.service.id === id)));
  }, [services]);

  const changeSelectionMode = (mode: 'unitaria' | 'multipla') => {
    setSelectionMode(mode);
    if (mode === 'unitaria') {
      setSelectedIds(current => current.length > 1 ? [current[current.length - 1]] : current);
    }
    setMessage('');
  };

  const toggleService = (id: string) => {
    setSelectedIds(current => {
      if (selectionMode === 'unitaria') {
        // Unitária: selecionar outro serviço substitui automaticamente o anterior.
        return current.length === 1 && current[0] === id ? [] : [id];
      }
      // Várias: cada serviço pode ser marcado ou desmarcado independentemente.
      return current.includes(id) ? current.filter(item => item !== id) : [...current, id];
    });
    setMessage('');
  };

  const confirm = async () => {
    if (!selectedIds.length) {
      setMessage('Selecione um ou mais serviços antes de confirmar.');
      return;
    }
    if (!Number.isFinite(parsedLaborAmount) || !Number.isFinite(parsedMaterialAmount) ||
      parsedLaborAmount < 0 || parsedMaterialAmount < 0 || totalPayment <= 0) {
      setMessage('Informe um valor maior que zero em pelo menos uma categoria.');
      return;
    }
    if (parsedLaborAmount > selectedLaborBalance + 0.009) {
      setMessage(`O valor de mão de obra ultrapassa o saldo selecionado de ${formatCurrency(selectedLaborBalance)}.`);
      return;
    }
    if (parsedMaterialAmount > selectedMaterialBalance + 0.009) {
      setMessage(`O valor de materiais ultrapassa o saldo selecionado de ${formatCurrency(selectedMaterialBalance)}.`);
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const success = await onConfirm(selectedIds, parsedLaborAmount, parsedMaterialAmount, method, paymentDate);
      if (success) {
        setLaborAmount('');
        setMaterialAmount('');
        setSelectedIds([]);
        setMessage('Recebimento registrado em um único lançamento, com valores separados por categoria.');
      } else {
        setMessage('Não foi possível confirmar todos os registros. Confira os dados e a conexão antes de tentar novamente.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Falha ao registrar o recebimento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Registrar recebimento</h2>
          <p className="text-xs text-slate-500 mt-1">Registre serviço e materiais juntos ou separadamente. O rateio respeita os débitos mais antigos.</p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button type="button" aria-pressed={selectionMode === 'unitaria'} onClick={() => changeSelectionMode('unitaria')}
            className={`px-3 py-2 rounded-lg text-xs font-bold ${selectionMode === 'unitaria' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-white'}`}>
            <UserRound className="w-3.5 h-3.5 inline mr-1" /> Unitária
          </button>
          <button type="button" aria-pressed={selectionMode === 'multipla'} onClick={() => changeSelectionMode('multipla')}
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
        <>
          <p className="text-[11px] text-slate-500">
            {selectionMode === 'unitaria'
              ? 'Modo Unitária: ao selecionar outro serviço, o anterior será desmarcado automaticamente.'
              : 'Modo Várias: você pode selecionar ou desmarcar vários serviços.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <label className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input value={search} onChange={event => setSearch(event.target.value)}
                placeholder="Buscar cliente, serviço ou data..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm" />
            </label>
            {selectionMode === 'multipla' && (
              <button type="button"
                onClick={() => {
                  const visibleIds = visibleServices.map(item => item.service.id);
                  setSelectedIds(current => Array.from(new Set([...current, ...visibleIds])));
                  setMessage('');
                }}
                disabled={visibleServices.length === 0 || visibleServices.every(item => selectedIds.includes(item.service.id))}
                className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50">
                Marcar todos exibidos
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {visibleServices.map(({ service, laborBalance, materialBalance }) => {
              const selected = selectedIds.includes(service.id);
              return (
                <button key={service.id} type="button" onClick={() => toggleService(service.id)}
                  className={`text-left rounded-xl border p-3 transition ${selected ? 'border-sky-400 bg-sky-50' : 'border-slate-200 hover:border-slate-300 bg-white'}`}>
                  <div className="flex items-start gap-2">
                    {selected ? <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" /> : <Circle className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />}
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm text-slate-900 truncate">{service.serviceTitle || service.description}</div>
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
            {visibleServices.length === 0 && <p className="col-span-full py-6 text-center text-sm text-slate-500">Nenhum serviço corresponde à busca.</p>}
          </div>
        </>
      )}

      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-3">
        <div className="flex flex-wrap justify-between gap-2 text-xs">
          <span className="font-bold text-slate-700">{selectedServices.length} serviço(s) selecionado(s)</span>
          <span className="text-slate-600">Disponível: Serviço {formatCurrency(selectedLaborBalance)} • NF/material {formatCurrency(selectedMaterialBalance)}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs font-semibold text-slate-700">Forma de pagamento
            <select value={method} onChange={event => setMethod(event.target.value as PaymentMethod)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              {(['PIX', 'Boleto', 'Cartão', 'Transferência', 'Dinheiro', 'Outro'] as PaymentMethod[]).map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">Data do recebimento
            <input type="date" value={paymentDate} max={today()} onChange={event => setPaymentDate(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-xs font-semibold text-slate-700">Recebido de mão de obra (R$)
            <input type="number" min="0" step="0.01" value={laborAmount} onChange={event => setLaborAmount(event.target.value)} placeholder="0,00" className="mt-1 w-full rounded-lg border border-emerald-300 bg-white px-3 py-2.5 text-base font-bold" />
            <span className="mt-1 block text-[11px] font-normal text-emerald-800">Saldo selecionado: {formatCurrency(selectedLaborBalance)}</span>
          </label>
          <label className="block text-xs font-semibold text-slate-700">Recebido de Nota Fiscal / materiais (R$)
            <input type="number" min="0" step="0.01" value={materialAmount} onChange={event => setMaterialAmount(event.target.value)} placeholder="0,00" className="mt-1 w-full rounded-lg border border-purple-300 bg-white px-3 py-2.5 text-base font-bold" />
            <span className="mt-1 block text-[11px] font-normal text-purple-800">Saldo selecionado: {formatCurrency(selectedMaterialBalance)}</span>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
          <span className="text-sm font-extrabold text-slate-900">Total recebido: {formatCurrency(totalPayment)}</span>
          <button type="button" disabled={saving || !selectedIds.length || totalPayment <= 0}
            onClick={() => void confirm()}
            className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
            {saving ? 'Registrando...' : 'Registrar recebimento'}
          </button>
        </div>
      </div>
      {message && <p role="status" className="text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg p-3">{message}</p>}
    </section>
  );
};
