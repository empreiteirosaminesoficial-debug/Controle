import React, { useState } from 'react';
import {
  LayoutDashboard,
  HardHat,
  ClipboardList,
  CalendarClock,
  Users,
  Receipt,
  CreditCard,
  Wallet,
  Building2,
  FileSpreadsheet,
  FilePlus2,
  FileSignature,
  ChevronDown,
} from 'lucide-react';
import { AppPage } from '../types';

export interface AppNavigationCounts {
  services?: number;
  obras?: number;
  visitas?: number;
  stores?: number;
  comprovantes?: number;
  contracts?: number;
}

interface AppNavigationProps {
  currentPage: AppPage;
  onPageChange: (page: AppPage) => void;
  counts?: AppNavigationCounts;
  isClient?: boolean;
}

export interface NavItemConfig {
  id: AppPage;
  label: string;
  icon: React.FC<{ className?: string }>;
  description: string;
  badge?: number;
}

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    description: 'Visão executiva com indicadores financeiros, faturamento e gráficos analíticos',
  },
  {
    id: 'obras',
    label: 'Obras',
    icon: HardHat,
    description: 'Gestão de canteiros, cronogramas, custos e progresso das obras em execução',
  },
  {
    id: 'servicos',
    label: 'Serviços',
    icon: ClipboardList,
    description: 'Lançamentos analíticos, pagamentos, débitos de materiais e controle diário',
  },
  {
    id: 'visitas',
    label: 'Visitas',
    icon: CalendarClock,
    description: 'Agendamento e controle de vistorias técnicas, orçamentos e medições',
  },
  {
    id: 'clientes',
    label: 'Clientes',
    icon: Users,
    description: 'Cadastro detalhado de clientes, lojas e pessoas físicas (CNPJ e CPF)',
  },
  {
    id: 'pagamentos',
    label: 'Pagamentos',
    icon: CreditCard,
    description: 'Registro de pagamentos, rateio cronológico e acompanhamento de saldos',
  },
  {
    id: 'financeiro',
    label: 'Financeiro',
    icon: Wallet,
    description: 'Painel financeiro interno do ADM, contas a receber e acompanhamento de materiais',
  },
  {
    id: 'comprovantes',
    label: 'Comprovantes',
    icon: Receipt,
    description: 'Central de comprovantes de pagamento e fotos de antes/durante/depois das obras',
  },
  {
    id: 'relatorios',
    label: 'Relatorios',
    icon: FileSpreadsheet,
    description: 'Consulta, filtros e exportacao de servicos e visitas',
  },
  {
    id: 'gerador-pdf',
    label: 'Gerador PDF',
    icon: FilePlus2,
    description: 'Criação de orçamentos, relatórios técnicos, recibos e documentos em PDF',
  },
  {
    id: 'contratos',
    label: 'Contratos',
    icon: FileSignature,
    description: 'Contratos liberados para clientes, assinatura eletrônica e links de compartilhamento',
  },
  {
    id: 'empresa',
    label: 'Nossa Empresa',
    icon: Building2,
    description: 'Identidade institucional, dados cadastrais oficiais, garantias e canais de contato',
  },
];

export const AppNavigation: React.FC<AppNavigationProps> = ({
  currentPage,
  onPageChange,
  counts,
  isClient = false,
}) => {
  const [isFinanceiroMenuOpen, setIsFinanceiroMenuOpen] = useState(false);
  const visibleNavItems = NAV_ITEMS.filter((item) => {
    // Admin-only pages are completely hidden from the client portal
    if (isClient && (item.id === 'configuracao' || item.id === 'clientes' || item.id === 'pagamentos' || item.id === 'financeiro' || item.id === 'gerador-pdf')) {
      return false;
    }
    return true;
  });

  return (
    <nav
      aria-label="Navegação Principal do Sistema"
      className="bg-white border border-slate-200 rounded-2xl p-1.5 shadow-xs overflow-x-auto scrollbar-none touch-pan-x [overscroll-behavior-x:contain] w-full"
    >
      <div className="flex items-center gap-1.5 min-w-max">
        {visibleNavItems.map((item) => {
          // No portal administrativo, estas páginas ficam agrupadas dentro de Financeiro.
          if (!isClient && ['pagamentos', 'comprovantes', 'relatorios'].includes(item.id)) {
            return null;
          }

          if (!isClient && item.id === 'financeiro') {
            const FinanceiroIcon = item.icon;
            const isFinanceiroActive = ['financeiro', 'pagamentos', 'relatorios', 'comprovantes'].includes(currentPage);
            const financeiroSubItems = [
              { id: 'financeiro' as AppPage, label: 'Visão geral', icon: Wallet },
              { id: 'pagamentos' as AppPage, label: 'Pagamentos', icon: CreditCard },
              { id: 'relatorios' as AppPage, label: 'Relatórios', icon: FileSpreadsheet },
              { id: 'comprovantes' as AppPage, label: 'Comprovantes', icon: Receipt },
            ];

            return (
              <div key={item.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsFinanceiroMenuOpen((open) => !open)}
                  aria-expanded={isFinanceiroMenuOpen}
                  aria-haspopup="true"
                  className={`relative flex items-center ${isClient ? "gap-2 px-3.5" : "justify-center gap-0 px-2.5 sm:gap-2 sm:px-3.5"} py-2.5 rounded-xl font-bold text-xs transition-all duration-200 cursor-pointer select-none ${
                    isFinanceiroActive
                      ? 'bg-linear-to-r from-[#14532d] to-[#166534] text-white shadow-md shadow-emerald-900/25 ring-2 ring-emerald-600/40 border border-emerald-600/40'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/90 active:scale-95'
                  }`}
                  title="Abrir opções do Financeiro"
                >
                  <FinanceiroIcon className={`w-4 h-4 shrink-0 ${isFinanceiroActive ? 'text-amber-300' : 'text-slate-500'}`} />
                  <span className="hidden sm:inline tracking-tight whitespace-nowrap">Financeiro</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isFinanceiroMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                {isFinanceiroMenuOpen && (
                  <div className="flex items-center gap-1 rounded-xl border border-emerald-100 bg-emerald-50/80 p-1">
                    {financeiroSubItems.map((subItem) => {
                      const SubIcon = subItem.icon;
                      const isSubActive = currentPage === subItem.id;
                      return (
                        <button
                          key={subItem.id}
                          aria-label={subItem.label}
                          title={subItem.label}
                          type="button"
                          onClick={() => {
                            onPageChange(subItem.id);
                            setIsFinanceiroMenuOpen(false);
                          }}
                          aria-current={isSubActive ? 'page' : undefined}
                          className={`flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                            isSubActive
                              ? 'bg-emerald-800 text-white shadow-sm'
                              : 'text-emerald-950 hover:bg-white'
                          }`}
                        >
                          <SubIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span className="hidden sm:inline">{subItem.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          const Icon = item.icon;
          const isActive = currentPage === item.id;
          const displayLabel = isClient
            ? (item.id === 'obras' ? 'Minhas Obras' :
               item.id === 'servicos' ? 'Serviços Executados' :
               item.id === 'visitas' ? 'Visitas Feitas' :
               item.id === 'comprovantes' ? 'Meus Comprovantes' : item.label)
            : item.label;
          const badgeCount =
            item.id === 'servicos' ? counts?.services :
            item.id === 'obras' ? counts?.obras :
            item.id === 'visitas' ? counts?.visitas :
            item.id === 'clientes' ? counts?.stores :
            item.id === 'comprovantes' ? counts?.comprovantes :
            item.id === 'contratos' ? counts?.contracts : undefined;

          const countToDisplay = badgeCount;

          return (
            <button
              key={item.id}
              id={`nav-btn-${item.id}`}
              aria-label={displayLabel}
              type="button"
              onClick={() => onPageChange(item.id)}
              className={`relative flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-bold text-xs transition-all duration-200 cursor-pointer select-none ${
                isActive
                  ? 'bg-linear-to-r from-[#14532d] to-[#166534] text-white shadow-md shadow-emerald-900/25 scale-[1.02] ring-2 ring-emerald-600/40 border border-emerald-600/40'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/90 active:scale-95'
              }`}
              title={`${displayLabel} ${countToDisplay !== undefined ? `(${countToDisplay})` : ''}`}
            >
              <Icon className={`w-5 h-5 sm:w-4 sm:h-4 shrink-0 transition-transform ${isActive ? 'scale-110 text-amber-300' : 'text-slate-500'}`} />
              <span className={`${isClient ? "inline" : "hidden sm:inline"} tracking-tight whitespace-nowrap`}>{displayLabel}</span>

              {typeof countToDisplay === 'number' && countToDisplay > 0 && (
                <span
                  className={`ml-1 px-1.5 py-0.5 text-[10px] font-extrabold rounded-full transition-colors ${
                    isActive
                      ? 'bg-amber-400 text-emerald-950 font-black shadow-2xs'
                      : 'bg-slate-200/80 text-slate-700 group-hover:bg-slate-300'
                  } ${countToDisplay > 0 ? 'animate-pulse ring-2 ring-amber-400/50' : ''}`}
                >
                  {countToDisplay}
                </span>
              )}

              {/* Micro highlight indicator for active item */}
              {isActive && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-4 h-1 bg-amber-400 rounded-full shadow-xs animate-in fade-in" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
