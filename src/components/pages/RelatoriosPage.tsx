import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarRange,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Filter,
} from 'lucide-react';
import { FinanceSettings, FinancialPaymentRecord, MaterialPurchaseRecord, ServiceRecord, StoreProfile, VisitaRecord } from '../../types';
import { calculateServiceFinancialBalance } from '../../utils/financeCalculations';
import {
  exportMonthlyBalanceConsolidatedPdf,
  exportServicesToExcel,
  exportServicesToPdf,
} from '../../utils/exporter';
import { formatCurrency } from '../../utils/formatters';

interface RelatoriosPageProps {
  services: ServiceRecord[];
  visits: VisitaRecord[];
  stores: StoreProfile[];
  purchases?: MaterialPurchaseRecord[];
  payments?: FinancialPaymentRecord[];
  financeSettings?: FinanceSettings | null;
  initialStoreFilter?: string;
  isClient?: boolean;
}

export const RelatoriosPage: React.FC<RelatoriosPageProps> = ({
  services,
  visits,
  stores,
  purchases = [],
  payments = [],
  financeSettings = null,
  initialStoreFilter = 'todas',
  isClient = false,
}) => {
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('todos');
  const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (initialStoreFilter && initialStoreFilter !== 'todas') {
      setSelectedStoreIds([initialStoreFilter]);
    } else {
      setSelectedStoreIds([]);
    }
  }, [initialStoreFilter]);

  const allStoresSelected =
    selectedStoreIds.length === 0 || selectedStoreIds.length >= stores.length;

  const toggleAllStores = () => setSelectedStoreIds([]);

  const toggleStore = (storeId: string) => {
    setSelectedStoreIds((current) => {
      // Lista vazia representa "todas"; ao desmarcar uma loja, mantém as demais.
      const base = current.length === 0 || current.length >= stores.length
        ? stores.map((store) => store.id)
        : current;
      const next = base.includes(storeId)
        ? base.filter((id) => id !== storeId)
        : [...base, storeId];

      return next.length === stores.length ? [] : next;
    });
  };

  const storeIsSelected = (storeId: string) =>
    allStoresSelected || selectedStoreIds.includes(storeId);

  const selectedStoreFilter = allStoresSelected
    ? 'todas'
    : selectedStoreIds.length === 1
      ? selectedStoreIds[0]
      : 'multiplas';

  const selectedStoreObj =
    selectedStoreIds.length === 1 && !allStoresSelected
      ? stores.find((store) => store.id === selectedStoreIds[0])
      : undefined;

  const isInsideDateRange = (date: string) => {
    if (startDate && date < startDate) return false;
    if (endDate && date > endDate) return false;
    return true;
  };

  const filteredServices = useMemo(() => services.filter((service) => {
    if (!allStoresSelected && !selectedStoreIds.includes(service.storeId)) return false;
    if (!isInsideDateRange(service.date)) return false;
    if (selectedStatus !== 'todos' && service.paymentStatus !== selectedStatus) return false;
    return true;
  }), [services, allStoresSelected, selectedStoreIds, startDate, endDate, selectedStatus]);

  const filteredVisits = useMemo(() => visits.filter((visit) => {
    if (!allStoresSelected) {
      if (!visit.storeId || !selectedStoreIds.includes(visit.storeId)) return false;
    }
    if (!isInsideDateRange(visit.date)) return false;
    return true;
  }), [visits, allStoresSelected, selectedStoreIds, startDate, endDate]);

  const financialSummary = useMemo(() => {
    if (isClient) {
      const totalCharged = filteredServices.reduce((sum, service) => sum + (service.publicNotaFiscalTotal ?? service.valueCharged ?? 0), 0);
      const totalPaid = filteredServices.reduce((sum, service) => sum + (service.valuePaid || 0), 0);
      return { totalCharged, totalPaid, totalPending: Math.max(0, totalCharged - totalPaid), issues: 0 };
    }
    const settings: FinanceSettings = financeSettings ?? { enabled: false, ratePercent: 38, intervalDays: 30 };
    return filteredServices.reduce((totals, service) => {
      try {
        const balance = calculateServiceFinancialBalance(service, purchases, payments, settings);
        totals.totalCharged += balance.laborTotal + balance.materialTotal;
        totals.totalPaid += balance.totalAllocated;
        totals.totalPending += balance.totalDue;
      } catch (error) {
        totals.issues += 1;
        console.error('[Relatórios] Falha no cálculo financeiro do serviço ' + service.id, error);
      }
      return totals;
    }, { totalCharged: 0, totalPaid: 0, totalPending: 0, issues: 0 });
  }, [filteredServices, isClient, purchases, payments, financeSettings]);


  const totalCharged = financialSummary.totalCharged;
  const totalPaid = financialSummary.totalPaid;
  const totalGross = totalCharged;
  const pendingBalance = financialSummary.totalPending;

  const availableMonths = Array.from(
    new Set(services.map((service) => service.date.slice(0, 7)).filter(Boolean))
  ).sort().reverse();

  const consolidatedServices = services.filter((service) => {
    if (!allStoresSelected && !selectedStoreIds.includes(service.storeId)) return false;
    if (consolidatedMonth !== 'todos' && !service.date.startsWith(consolidatedMonth)) return false;
    if (selectedStatus !== 'todos' && service.paymentStatus !== selectedStatus) return false;
    return true;
  });

  const exportOptions = {
    storeName: selectedStoreObj?.nomeFantasia,
    statusFilter: selectedStatus,
  };

  const handleExportPdf = () => {
    if (filteredServices.length === 0 && filteredVisits.length === 0) return;
    exportServicesToPdf(filteredServices, stores, exportOptions, filteredVisits);
    setFeedback('Relatório PDF gerado com sucesso.');
  };

  const handleExportExcel = async () => {
    if (isGeneratingExcel || (filteredServices.length === 0 && filteredVisits.length === 0)) return;
    setIsGeneratingExcel(true);
    try {
      await exportServicesToExcel(filteredServices, stores, exportOptions, filteredVisits);
      setFeedback('Planilha Excel gerada com sucesso.');
    } catch (error) {
      console.error('Erro ao exportar relatório:', error);
      window.alert('Não foi possível gerar a planilha Excel. Tente novamente.');
    } finally {
      setIsGeneratingExcel(false);
    }
  };

  const handleExportConsolidated = () => {
    if (consolidatedServices.length === 0 || isGeneratingConsolidated) return;
    setIsGeneratingConsolidated(true);
    try {
      exportMonthlyBalanceConsolidatedPdf(consolidatedServices, stores, {
        storeFilter: selectedStoreFilter === 'multiplas' ? 'todas' : selectedStoreFilter,
        storeName: selectedStoreObj?.nomeFantasia,
        monthFilter: consolidatedMonth,
        clientDocument: selectedStoreObj?.cnpj,
      });
      setFeedback('Balanço mensal consolidado gerado com sucesso.');
    } finally {
      setIsGeneratingConsolidated(false);
    }
  };

  const dateDescription = startDate || endDate
    ? `${startDate || 'Início livre'} até ${endDate || 'data atual'}`
    : 'Todo o período';

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Relatórios</h1>
          <p className="text-sm text-slate-500 mt-1">
            Consulte, filtre e exporte serviços e visitas.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
          <FileSpreadsheet className="w-4 h-4" />
          Prévia em tempo real
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-emerald-700" />
          <h2 className="font-bold text-slate-900">Filtros do relatório</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
              <Building2 className="w-4 h-4" />
              Lojas e estabelecimentos
            </div>
            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 p-3 space-y-2">
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allStoresSelected}
                  onChange={toggleAllStores}
                  className="w-4 h-4 accent-emerald-700"
                />
                Todas as lojas
              </label>
              <div className="border-t border-slate-100 pt-2 space-y-2">
                {stores.map((store) => (
                  <label key={store.id} className="flex items-start gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={storeIsSelected(store.id)}
                      onChange={() => toggleStore(store.id)}
                      className="w-4 h-4 mt-0.5 accent-emerald-700"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium">{store.nomeFantasia}</span>
                      <span className="block text-xs text-slate-400">{store.cnpj}</span>
                    </span>
                  </label>
                ))}
                {stores.length === 0 && (
                  <p className="text-xs text-slate-500">Nenhuma loja disponível.</p>
                )}
              </div>
            </div>
            <p className="text-xs text-slate-500">
              {allStoresSelected
                ? 'Todas as lojas estão incluídas.'
                : `${selectedStoreIds.length} loja(s) selecionada(s).`}
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
              <CalendarRange className="w-4 h-4" />
              Período de competência
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-slate-600 space-y-1">
                Data inicial
                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
                />
              </label>
              <label className="text-xs font-semibold text-slate-600 space-y-1">
                Data final
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(event) => setEndDate(event.target.value)}
                  className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
                />
              </label>
            </div>

            <label className="block text-xs font-semibold text-slate-600 space-y-1">
              Situação do pagamento (somente serviços)
              <select
                value={selectedStatus}
                onChange={(event) => setSelectedStatus(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 bg-white"
              >
                <option value="todos">Todas as situações</option>
                <option value="pago">Pago</option>
                <option value="pendente">Pendente</option>
                <option value="parcial">Parcial</option>
                <option value="atrasado">Atrasado</option>
                <option value="cancelado">Cancelado</option>
              </select>
            </label>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-xs text-slate-500">Serviços encontrados</p>
          <p className="text-2xl font-extrabold text-slate-900">{filteredServices.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-xs text-slate-500">Visitas encontradas</p>
          <p className="text-2xl font-extrabold text-slate-900">{filteredVisits.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-xs text-slate-500">Total calculado</p>
          <p className="text-lg font-extrabold text-slate-900">{formatCurrency(totalGross)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-xs text-slate-500">Recebido / alocado</p>
          <p className="text-lg font-extrabold text-emerald-700">{formatCurrency(totalPaid)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <p className="text-xs text-slate-500">Saldo pendente calculado</p>
          <p className="text-lg font-extrabold text-amber-700">{formatCurrency(pendingBalance)}</p>
        </div>
      </section>

      {!isClient && financialSummary.issues > 0 && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          {financialSummary.issues} serviço(s) não puderam ser calculados e foram excluídos dos totais. Confira os registros antes de usar este relatório como fechamento.
        </p>
      )}
      {!isClient && (
        <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
          O resumo usa compras e pagamentos com rateio financeiro explícito. Recebimentos antigos sem alocação não são redistribuídos automaticamente.
        </p>
      )}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <h2 className="font-bold text-slate-900">Prévia dos registros</h2>
            <p className="text-xs text-slate-500">{dateDescription}</p>
          </div>
          <span className="text-xs text-slate-500">
            {filteredServices.length + filteredVisits.length} registro(s)
          </span>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-700 mb-2">Serviços</h3>
            <div className="overflow-x-auto border border-slate-100 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="p-2">Data</th>
                    <th className="p-2">Loja</th>
                    <th className="p-2">Serviço</th>
                    <th className="p-2 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredServices.slice(0, 8).map((service) => (
                    <tr key={service.id} className="border-t border-slate-100">
                      <td className="p-2 whitespace-nowrap">{service.date}</td>
                      <td className="p-2">{service.storeName}</td>
                      <td className="p-2">
                        <div>{service.serviceTitle || service.description}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Execução: {service.executionStatus === 'finalizado' ? 'Finalizado' : service.executionStatus === 'pendente' ? `Pendente (${Math.min(100, Math.max(0, service.progressPercent || 0))}%)` : 'Iniciado'}
                        </div>
                      </td>
                      <td className="p-2 text-right whitespace-nowrap">{formatCurrency(service.valueCharged)}</td>
                    </tr>
                  ))}
                  {filteredServices.length === 0 && (
                    <tr><td colSpan={4} className="p-4 text-center text-slate-400">Nenhum serviço neste filtro.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {filteredServices.length > 8 && (
              <p className="text-xs text-slate-400 mt-1">Mostrando 8 de {filteredServices.length} serviços. A exportação inclui todos.</p>
            )}
          </div>

          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-700 mb-2">Visitas</h3>
            <div className="overflow-x-auto border border-slate-100 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="p-2">Data</th>
                    <th className="p-2">Cliente</th>
                    <th className="p-2">Horário</th>
                    <th className="p-2">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVisits.slice(0, 8).map((visit) => (
                    <tr key={visit.id} className="border-t border-slate-100">
                      <td className="p-2 whitespace-nowrap">{visit.date}</td>
                      <td className="p-2">{visit.clientName}</td>
                      <td className="p-2">{visit.time}</td>
                      <td className="p-2">{visit.status}</td>
                    </tr>
                  ))}
                  {filteredVisits.length === 0 && (
                    <tr><td colSpan={4} className="p-4 text-center text-slate-400">Nenhuma visita neste filtro.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {filteredVisits.length > 8 && (
              <p className="text-xs text-slate-400 mt-1">Mostrando 8 de {filteredVisits.length} visitas. A exportação inclui todas.</p>
            )}
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div>
          <h2 className="font-bold text-slate-900">Exportar relatório</h2>
          <p className="text-xs text-slate-500 mt-1">Os arquivos usam os filtros e registros exibidos na prévia.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={filteredServices.length === 0 && filteredVisits.length === 0}
            className="flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-bold text-sm px-4 py-3"
          >
            <FileText className="w-4 h-4" /> Gerar PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isGeneratingExcel || (filteredServices.length === 0 && filteredVisits.length === 0)}
            className="flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white font-bold text-sm px-4 py-3"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {isGeneratingExcel ? 'Gerando Excel...' : 'Gerar Excel'}
          </button>

        </div>
        {feedback && (
          <p role="status" className="flex items-center gap-2 text-sm text-emerald-700 font-semibold">
            <CheckCircle2 className="w-4 h-4" /> {feedback}
          </p>
        )}
      </section>

      {!isClient && (
        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
          O balanço mensal em PDF está temporariamente fora desta tela enquanto a exportação é alinhada aos lançamentos financeiros privados e aos juros por compra. O resumo acima já utiliza os cálculos financeiros atuais.
        </section>
      )}

      {isClient && (
        <p className="text-xs text-slate-400 text-center">
          Os relatórios exibem somente os dados e estabelecimentos autorizados para este perfil.
        </p>
      )}
    </div>
  );
};
