import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, DollarSign, Calendar, AlertCircle, Loader2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import { PaymentMethod, ServiceRecord } from '../types';
import { ServiceFinancialBalance } from '../utils/financeCalculations';
import { formatCurrency } from '../utils/formatters';

interface QuickPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  service: ServiceRecord | null;
  financialBalance?: ServiceFinancialBalance;
  isLoading?: boolean;
  onConfirm: (
    service: ServiceRecord,
    laborAmount: number,
    materialAmount: number,
    method: PaymentMethod,
    paymentDate: string
  ) => Promise<boolean>;
}

export const QuickPaymentModal: React.FC<QuickPaymentModalProps> = ({
  isOpen,
  onClose,
  service,
  financialBalance,
  isLoading = false,
  onConfirm,
}) => {
  const [laborAmount, setLaborAmount] = useState('');
  const [materialAmount, setMaterialAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('PIX');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const laborBalance = financialBalance?.laborBalance ?? 0;
  const materialBalance = financialBalance?.materialBalance ?? 0;
  const totalBalance = laborBalance + materialBalance;

  const laborValue = Number(laborAmount) || 0;
  const materialValue = Number(materialAmount) || 0;
  const totalReceived = laborValue + materialValue;

  useEffect(() => {
    if (service && isOpen) {
      setLaborAmount(financialBalance ? String(financialBalance.laborBalance) : '');
      setMaterialAmount(financialBalance ? String(financialBalance.materialBalance) : '');
      setMethod(service.paymentMethod || 'PIX');
      setPaymentDate(new Date().toISOString().slice(0, 10));
      setError('');
      setSubmitting(false);
    }
  }, [service, financialBalance, isOpen]);

  if (!isOpen || !service) return null;

  const handleFillBalances = () => {
    if (!financialBalance || isLoading) return;
    setLaborAmount(String(laborBalance));
    setMaterialAmount(String(materialBalance));
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isLoading || !financialBalance) {
      setError('Aguarde o carregamento dos dados financeiros do ADM.');
      return;
    }

    if (!Number.isFinite(laborValue) || !Number.isFinite(materialValue) ||
        laborValue < 0 || materialValue < 0) {
      setError('Informe valores válidos para as duas categorias.');
      return;
    }

    if (laborValue <= 0 && materialValue <= 0) {
      setError('Informe um valor para mão de obra ou materiais.');
      return;
    }

    if (laborValue > laborBalance + 0.009) {
      setError(`O pagamento de mão de obra excede o saldo disponível de ${formatCurrency(laborBalance)}.`);
      return;
    }

    if (materialValue > materialBalance + 0.009) {
      setError(`O pagamento de materiais excede o saldo disponível de ${formatCurrency(materialBalance)}.`);
      return;
    }

    if (!paymentDate) {
      setError('Informe a data do recebimento.');
      return;
    }

    setSubmitting(true);

    try {
      const confirmed = await onConfirm(
        service,
        Math.round(laborValue * 100) / 100,
        Math.round(materialValue * 100) / 100,
        method,
        paymentDate
      );

      if (!confirmed) {
        setError('O pagamento não foi confirmado. Verifique a conexão e tente novamente.');
        setSubmitting(false);
        return;
      }

      if (laborValue + materialValue >= totalBalance - 0.009) {
        try {
          confetti({
            particleCount: 80,
            spread: 70,
            origin: { y: 0.6 },
            colors: ['#10b981', '#0ea5e9', '#6366f1', '#f59e0b'],
          });
        } catch {
          // Falha visual não interfere no recebimento.
        }
      }

      onClose();
    } catch (err) {
      console.error('[Pagamento] Falha ao confirmar recebimento:', err);
      setError('Ocorreu um erro ao registrar o pagamento. Nenhuma confirmação foi exibida.');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-emerald-50/50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Registrar Pagamento</h3>
              <p className="text-[11px] text-slate-500">Recebimento separado por categoria</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 bg-slate-50 border-b border-slate-200 text-xs space-y-2">
          <p className="font-bold text-slate-800">{service.description}</p>
          <p className="text-slate-500">Loja: <strong className="text-slate-700">{service.storeName}</strong></p>

          {isLoading || !financialBalance ? (
            <div className="flex items-center gap-2 py-3 text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              Carregando saldos financeiros do ADM...
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-center">
              <div className="bg-white p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 block font-medium">Saldo de mão de obra</span>
                <span className="font-bold text-slate-800">{formatCurrency(laborBalance)}</span>
              </div>
              <div className="bg-white p-2 rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 block font-medium">Saldo de materiais / NF</span>
                <span className="font-bold text-slate-800">{formatCurrency(materialBalance)}</span>
              </div>
            </div>
          )}
          {!isLoading && financialBalance && financialBalance.historicalUncategorizedReceipts > 0.009 && (
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] leading-relaxed text-amber-800">
              Atenção: existem {formatCurrency(financialBalance.historicalUncategorizedReceipts)} em recebimentos históricos sem categoria. Eles não foram abatidos automaticamente para evitar atribuir valores à mão de obra ou aos materiais sem confirmação.
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">Recebido de mão de obra / serviço (R$)</label>
              <span className="text-[10px] text-slate-500">Saldo: {formatCurrency(laborBalance)}</span>
            </div>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-slate-400 font-bold">R$</span>
              <input
                type="number"
                step="0.01"
                min="0"
                max={laborBalance}
                value={laborAmount}
                onChange={(e) => setLaborAmount(e.target.value)}
                placeholder="0,00"
                disabled={isLoading || !financialBalance || submitting}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold text-base text-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500 transition disabled:opacity-50"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700">Recebido de materiais / Nota Fiscal (R$)</label>
              <span className="text-[10px] text-slate-500">Saldo: {formatCurrency(materialBalance)}</span>
            </div>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-slate-400 font-bold">R$</span>
              <input
                type="number"
                step="0.01"
                min="0"
                max={materialBalance}
                value={materialAmount}
                onChange={(e) => setMaterialAmount(e.target.value)}
                placeholder="0,00"
                disabled={isLoading || !financialBalance || submitting}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold text-base text-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500 transition disabled:opacity-50"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
            <div>
              <span className="block text-[10px] text-emerald-700 font-medium">TOTAL RECEBIDO</span>
              <span className="text-lg font-extrabold text-emerald-800">{formatCurrency(totalReceived)}</span>
            </div>
            <button
              type="button"
              onClick={handleFillBalances}
              disabled={isLoading || !financialBalance || submitting || totalBalance <= 0}
              className="text-[11px] font-bold text-emerald-800 underline disabled:opacity-40"
            >
              Preencher saldos
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Forma de Pagamento</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                disabled={submitting}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-medium focus:bg-white focus:ring-2 focus:ring-emerald-500 transition"
              >
                <option value="PIX">PIX</option>
                <option value="Boleto">Boleto Bancário</option>
                <option value="Cartão">Cartão</option>
                <option value="Transferência">Transferência</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Outro">Outro</option>
              </select>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Data do Recebimento</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                required
                disabled={submitting}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 transition"
              />
            </div>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600">
            O valor de mão de obra será abatido somente do serviço. O valor de materiais será abatido somente dos débitos e compras de materiais, começando pelos mais antigos.
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3.5 py-1.5 text-slate-600 hover:bg-slate-100 font-medium rounded-lg disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isLoading || !financialBalance || submitting || totalReceived <= 0}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-sm shadow-emerald-600/20 flex items-center gap-1.5 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{submitting ? 'Salvando...' : 'Confirmar Pagamento'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
