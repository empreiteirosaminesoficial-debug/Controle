import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  CreditCard,
  Filter,
  Landmark,
  Package,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import type {
  FinanceSettings,
  FinancialPaymentRecord,
  MaterialPurchaseRecord,
  ServiceRecord,
  StoreProfile,
} from '../../types';
import { calculateServiceFinancialBalance } from '../../utils/financeCalculations';
import { formatCurrency } from '../../utils/formatters';

interface FinanceiroPageProps {
  services: ServiceRecord[];
  stores: StoreProfile[];
  purchases: MaterialPurchaseRecord[];
  payments: FinancialPaymentRecord[];
  settings: FinanceSettings | null;
  loading: boolean;
  loadError?: string | null;
}

interface ServiceBalanceRow {
  service: ServiceRecord;
  laborPending: number;
  materialPending: number;
  totalPending: number;
  calculationError?: boolean;
}

const todayIso = () => {
  // Usa o calendário local: toISOString() muda para UTC e pode avançar o dia
  // no Brasil depois das 21h, classificando vencimentos incorretamente.
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const monthIso = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return year + '-' + month;
};

export const FinanceiroPage: React.FC<FinanceiroPageProps> = ({
  services,
  stores,
  purchases,
  payments,
  settings,
  loading,
  loadError = null,
}) => {
  const [storeFilter, setStoreFilter] = useState('todas');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [activeSection, setActiveSection] = useState<'resumo' | 'receber' | 'materiais'>('resumo');

  const effectiveSettings = useMemo<FinanceSettings>(() => settings ?? {
    enabled: false,
    ratePercent: 38,
    intervalDays: 30,
  }, [settings]);

  const filteredServices = useMemo(() => services.filter((service) => {
    if (storeFilter !== 'todas' && service.storeId !== storeFilter) return false;
    if (startDate && service.date < startDate) return false;
    if (endDate && service.date > endDate) return false;
    if (service.paymentStatus === 'cancelado') return false;
    return true;
  }), [services, storeFilter, startDate, endDate]);

  const balanceRows = useMemo<ServiceBalanceRow[]>(() => filteredServices.map((service) => {
    try {
      const balance = calculateServiceFinancialBalance(
        service,
        purchases,
        payments,
        effectiveSettings,
        new Date().toISOString(),
      );
      return {
        service,
        laborPending: balance.laborBalance,
        materialPending: balance.materialBalance,
        totalPending: balance.totalDue,
      };
    } catch (error) {
      console.error('[Financeiro] Não foi possível calcular o serviço ' + service.id, error);
      return {
        service,
        laborPending: 0,
        materialPending: 0,
        totalPending: 0,
        calculationError: true,
      };
    }
  }), [filteredServices, purchases, payments, effectiveSettings]);

  const totals = useMemo(() => balanceRows.reduce((acc, row) => {
    try {
      const balance = calculateServiceFinancialBalance(
        row.service,
        purchases,
        payments,
        effectiveSettings,
        new Date().toISOString(),
      );
      acc.laborCharged += balance.laborTotal;
      acc.laborPaid += balance.laborPaid;
      acc.laborPending += balance.laborBalance;
      acc.materialTotal += balance.materialTotal;
      acc.materialPaid += balance.materialPaid;
      acc.materialPending += balance.materialBalance;
      acc.totalPending += balance.totalDue;
    } catch {
      // A linha inválida permanece identificada na lista, sem contaminar os totais.
    }
    return acc;
  }, {
    laborCharged: 0,
    laborPaid: 0,
    laborPending: 0,
    materialTotal: 0,
    materialPaid: 0,
    materialPending: 0,
    totalPending: 0,
  }), [balanceRows, purchases, payments, effectiveSettings]);

  const filteredPayments = useMemo(() => payments.filter((payment) => {
    if (storeFilter !== 'todas' && payment.storeId !== storeFilter) return false;
    if (startDate && payment.date < startDate) return false;
    if (endDate && payment.date > endDate) return false;
    return true;
  }), [payments, storeFilter, startDate, endDate]);

  const receivedInPeriod = filteredPayments.reduce((sum, payment) => sum + payment.amount, 0);
  const overdueRows = balanceRows.filter((row) =>
    row.totalPending > 0.009 &&
    Boolean(row.service.dueDate) &&
    Boolean(row.service.dueDate && row.service.dueDate < todayIso())
  );
  const upcomingRows = balanceRows.filter((row) =>
    row.totalPending > 0.009 &&
    Boolean(row.service.dueDate) &&
    Boolean(row.service.dueDate && row.service.dueDate >= todayIso())
  );

  const monthlyReceipts = useMemo(() => {
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() - (5 - index));
      return monthIso(date);
    });
    return months.map((month) => ({
      month,
      total: payments
        .filter((payment) =>
          payment.date.startsWith(month) &&
          (storeFilter === 'todas' || payment.storeId === storeFilter) &&
          (!startDate || payment.date >= startDate) &&
          (!endDate || payment.date <= endDate)
        )
        .reduce((sum, payment) => sum + payment.amount, 0),
    }));
  }, [payments, storeFilter, startDate, endDate]);

  const maxMonthlyReceipt = Math.max(1, ...monthlyReceipts.map((item) => item.total));

  const storePending = useMemo(() => {
    const totalsByStore = new Map<string, { name: string; total: number; count: number }>();
    balanceRows.forEach((row) => {
      const current = totalsByStore.get(row.service.storeId) ?? {
        name: row.service.storeName || 'Cliente sem identificação',
        total: 0,
        count: 0,
      };
      current.total += row.totalPending;
      if (row.totalPending > 0.009) current.count += 1;
      totalsByStore.set(row.service.storeId, current);
    });
    return Array.from(totalsByStore.entries())
      .map(([id, value]) => ({ id, ...value }))
      .filter((item) => item.total > 0.009)
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [balanceRows]);

  const currencyCard = (
    title: string,
    value: number,
    description: string,
    icon: React.ReactNode,
    tone: 'green' | 'amber' | 'blue' | 'rose',
  ) => {
    const tones = {
      green: 'bg-emerald-50 text-emerald-700 border-emerald-100',
      amber: 'bg-amber-50 text-amber-700 border-amber-100',
      blue: 'bg-sky-50 text-sky-700 border-sky-100',
      rose: 'bg-rose-50 text-rose-700 border-rose-100',
    };
    return (
      <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-slate-500">{title}</p>
          <span className={'flex h-9 w-9 items-center justify-center rounded-xl border ' + tones[tone]}>{icon}</span>
        </div>
        <p className="mt-3 text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 break-words">{formatCurrency(value)}</p>
        <p className="mt-1 text-[11px] text-slate-500">{description}</p>
      </article>
    );
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-emerald-800">
            <Wallet className="h-5 w-5" />
            <span className="text-xs font-extrabold uppercase tracking-wider">Área administrativa</span>
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-black text-slate-900">Financeiro</h1>
          <p className="mt-1 text-sm text-slate-500">Visão financeira integrada aos serviços, clientes e compras cadastrados.</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
          <Landmark className="h-4 w-4" />
          Dados internos do ADM
        </div>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
          <Filter className="h-4 w-4 text-emerald-700" />
          Filtros financeiros
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="space-y-1 text-xs font-semibold text-slate-600">
            Cliente / estabelecimento
            <select value={storeFilter} onChange={(event) => setStoreFilter(event.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800">
              <option value="todas">Todos os clientes</option>
              {stores.map((store) => <option key={store.id} value={store.id}>{store.nomeFantasia}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-600">
            Data inicial
            <input type="date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800"/>
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-600">
            Data final
            <input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800"/>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setStoreFilter('todas'); setStartDate(''); setEndDate(''); }} className="rounded-lg px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100">Limpar filtros</button>
          <span className="ml-auto text-[11px] text-slate-400">{filteredServices.length} serviço(s) no filtro</span>
        </div>
      </section>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
          <RefreshCw className="h-4 w-4 animate-spin" /> Carregando registros financeiros privados...
        </div>
      ) : loadError ? (
        <section role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <h2 className="font-extrabold">Não foi possível carregar os dados financeiros</h2>
              <p className="mt-1 text-xs leading-relaxed">O painel não exibirá valores zerados como se não houvesse movimentações. Verifique a conexão e as permissões do Firestore antes de utilizar os indicadores.</p>
              <p className="mt-2 break-words text-xs font-semibold">Detalhe: {loadError}</p>
            </div>
          </div>
        </section>
      ) : (
        <>
          {balanceRows.some((row) => row.calculationError) && (
            <section role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              <p className="font-extrabold">Atenção: cálculo financeiro incompleto</p>
              <p className="mt-1 text-xs leading-relaxed">{balanceRows.filter((row) => row.calculationError).length} serviço(s) não puderam ser calculados. Esses registros foram excluídos dos totais para evitar valores incorretos. Confira os dados e o console antes de usar estes indicadores como fechamento financeiro.</p>
            </section>
          )}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {currencyCard('A receber — total', totals.totalPending, 'Saldo calculado por categoria e por serviço', <ArrowDownRight className="h-5 w-5"/>, 'amber')}
            {currencyCard('Entradas registradas', receivedInPeriod, 'Pagamentos financeiros no período selecionado', <ArrowUpRight className="h-5 w-5"/>, 'green')}
            {currencyCard('Mão de obra pendente', totals.laborPending, 'Somente saldo de serviços', <CreditCard className="h-5 w-5"/>, 'blue')}
            {currencyCard('Materiais pendentes', totals.materialPending, 'Inclui débitos legados e saldo atualizado das compras', <Package className="h-5 w-5"/>, 'rose')}
          </section>

          <div className="flex flex-wrap gap-2">
            {([
              ['resumo', 'Visão geral'],
              ['receber', 'Contas a receber'],
              ['materiais', 'Materiais e juros'],
            ] as const).map(([key, label]) => (
              <button key={key} type="button" onClick={() => setActiveSection(key)} className={'rounded-xl px-4 py-2.5 text-xs font-extrabold transition ' + (activeSection === key ? 'bg-emerald-800 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}>
                {label}
              </button>
            ))}
          </div>

          {activeSection === 'resumo' && (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-extrabold text-slate-900">Entradas por mês</h2>
                    <p className="text-xs text-slate-500">Últimos seis meses, respeitando loja e período selecionados</p>
                  </div>
                  <Activity className="h-5 w-5 text-emerald-700"/>
                </div>
                <div className="mt-5 flex h-44 items-end gap-2">
                  {monthlyReceipts.map((item) => (
                    <div key={item.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                      <span className="max-w-full truncate text-[9px] font-bold text-slate-500">{item.total > 0 ? formatCurrency(item.total) : '—'}</span>
                      <div className="flex h-28 w-full items-end overflow-hidden rounded-t-lg bg-slate-100">
                        <div className="w-full rounded-t-lg bg-emerald-600 transition-all" style={{ height: Math.max(item.total > 0 ? 5 : 0, (item.total / maxMonthlyReceipt) * 100) + '%' }}/>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-500">{item.month.slice(5)}</span>
                    </div>
                  ))}
                </div>
              </section>
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-extrabold text-slate-900">Saldo pendente por cliente</h2>
                    <p className="text-xs text-slate-500">Maiores saldos em aberto</p>
                  </div>
                  <Wallet className="h-5 w-5 text-amber-600"/>
                </div>
                <div className="mt-4 space-y-3">
                  {storePending.map((item) => (
                    <button key={item.id} type="button"
                      onClick={() => { setStoreFilter(item.id); setActiveSection('receber'); }}
                      className="w-full rounded-lg p-2 text-left transition hover:bg-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-400">
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                        <span className="min-w-0 truncate font-semibold text-slate-700">{item.name}</span>
                        <span className="shrink-0 font-extrabold text-slate-900">{formatCurrency(item.total)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-amber-500" style={{ width: Math.max(2, (item.total / Math.max(1, storePending[0]?.total || 1)) * 100) + '%' }}/>
                      </div>
                      <p className="mt-1 text-[10px] text-slate-400">{item.count} serviço(s) com saldo • Clique para ver contas</p>
                    </button>
                  ))}
                  {storePending.length === 0 && <p className="py-8 text-center text-xs text-slate-400">Nenhum saldo pendente no filtro.</p>}
                </div>
              </section>
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                <h2 className="font-extrabold text-slate-900">Vencimentos</h2>
                <p className="text-xs text-slate-500">Serviços com saldo e data de vencimento</p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-rose-50 p-3">
                    <p className="text-xs font-bold text-rose-700">Em atraso</p>
                    <p className="mt-1 text-2xl font-black text-rose-800">{overdueRows.length}</p>
                  </div>
                  <div className="rounded-xl bg-sky-50 p-3">
                    <p className="text-xs font-bold text-sky-700">A vencer</p>
                    <p className="mt-1 text-2xl font-black text-sky-800">{upcomingRows.length}</p>
                  </div>
                </div>
                <p className="mt-3 text-[11px] text-slate-500">A classificação utiliza o vencimento cadastrado no serviço e o saldo financeiro calculado.</p>
              </section>
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"/>
                  <div>
                    <h2 className="font-extrabold text-amber-950">Conferência de histórico</h2>
                    <p className="mt-1 text-xs leading-relaxed text-amber-900">Recebimentos antigos sem rateio explícito entre mão de obra e materiais não são redistribuídos automaticamente. Eles precisam ser conferidos antes de compor os indicadores de entradas por categoria.</p>
                  </div>
                </div>
              </section>
            </div>
          )}

          {activeSection === 'receber' && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 p-4">
                <h2 className="font-extrabold text-slate-900">Contas a receber</h2>
                <p className="text-xs text-slate-500">Serviços existentes com saldo calculado; os lançamentos originais não são duplicados.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr><th className="p-3">Cliente</th><th className="p-3">Serviço</th><th className="p-3">Vencimento</th><th className="p-3 text-right">Mão de obra</th><th className="p-3 text-right">Materiais</th><th className="p-3 text-right">Total pendente</th></tr>
                  </thead>
                  <tbody>
                    {balanceRows.filter((row) => row.totalPending > 0.009).sort((a, b) => (a.service.dueDate || '9999').localeCompare(b.service.dueDate || '9999')).map((row) => (
                      <tr key={row.service.id} className="border-t border-slate-100">
                        <td className="p-3 font-semibold text-slate-700">{row.service.storeName}</td>
                        <td className="p-3 text-slate-600">{row.service.serviceTitle || row.service.description}</td>
                        <td className="p-3 whitespace-nowrap text-slate-500">{row.service.dueDate || 'Não informado'}</td>
                        <td className="p-3 text-right whitespace-nowrap">{formatCurrency(row.laborPending)}</td>
                        <td className="p-3 text-right whitespace-nowrap">{formatCurrency(row.materialPending)}</td>
                        <td className="p-3 text-right whitespace-nowrap font-extrabold text-amber-700">{formatCurrency(row.totalPending)}</td>
                      </tr>
                    ))}
                    {balanceRows.every((row) => row.totalPending <= 0.009) && <tr><td colSpan={6} className="p-8 text-center text-slate-400">Nenhuma conta pendente neste filtro.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeSection === 'materiais' && (
            <section className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {currencyCard('Total de materiais', totals.materialTotal, 'Débitos legados + compras com juros calculados', <Package className="h-5 w-5"/>, 'blue')}
                {currencyCard('Materiais já alocados', totals.materialPaid, 'Pagamentos vinculados a débitos de materiais', <ArrowUpRight className="h-5 w-5"/>, 'green')}
                {currencyCard('Saldo de materiais', totals.materialPending, 'Saldo restante após rateio cronológico', <ArrowDownRight className="h-5 w-5"/>, 'amber')}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-5 w-5 text-emerald-700"/>
                  <div>
                    <h2 className="font-extrabold text-slate-900">Regra de atualização dos materiais</h2>
                    <p className="text-xs text-slate-500">Configuração atualmente carregada pelo sistema</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Juros</p><p className="text-lg font-black text-slate-900">{effectiveSettings.ratePercent}%</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Intervalo</p><p className="text-lg font-black text-slate-900">{effectiveSettings.intervalDays} dias</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Ativação</p><p className="text-sm font-bold text-slate-900">{effectiveSettings.enabled ? (effectiveSettings.activationDate || 'Data não informada') : 'Desativados'}</p></div>
                </div>
                <p className="mt-3 text-[11px] text-slate-500">Os valores são calculados em memória a partir das compras e pagamentos existentes. Esta tela não aplica juros nem grava ajustes.</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <h2 className="font-extrabold text-slate-900">Compras cadastradas</h2>
                <p className="mt-1 text-xs text-slate-500">{purchases.filter((purchase) => storeFilter === 'todas' || purchase.storeId === storeFilter).length} compra(s) no cliente selecionado.</p>
                <div className="mt-3 space-y-2">
                  {purchases.filter((purchase) => storeFilter === 'todas' || purchase.storeId === storeFilter).slice(0, 12).map((purchase) => {
                    const service = services.find((item) => item.id === purchase.serviceId && item.storeId === purchase.storeId);
                    return <div key={purchase.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs"><div><p className="font-bold text-slate-800">{service?.storeName || 'Cliente não localizado'}</p><p className="text-slate-500">{purchase.description} · {purchase.createdAt.slice(0, 10)}</p></div><p className="font-extrabold text-slate-900">{formatCurrency(purchase.baseAmount)}</p></div>;
                  })}
                  {purchases.length === 0 && <p className="py-5 text-center text-xs text-slate-400">Nenhuma compra de material registrada.</p>}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
