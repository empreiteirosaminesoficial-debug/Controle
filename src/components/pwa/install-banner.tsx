import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { usePWA } from '../../hooks/use-pwa';

export const InstallBanner: React.FC = () => {
  const { isOnline, isCheckingUpdate, checkForUpdates } = usePWA();

  return (
    <>
      {/* 1. Alerta de Modo Offline */}
      {!isOnline && (
        <div className="bg-amber-600 text-white px-4 py-2 text-xs font-medium flex flex-wrap items-center justify-between gap-2 shadow-xs relative z-40 border-b border-amber-700/50">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-amber-200 shrink-0 animate-pulse" />
            <span>
              <strong>Modo Offline Ativo:</strong> Você pode visualizar, criar e editar tudo normalmente. Suas alterações ficam salvas no dispositivo e sincronizarão com a nuvem assim que a internet voltar.
            </span>
          </div>
          <button
            type="button"
            onClick={() => checkForUpdates()}
            disabled={isCheckingUpdate}
            className="px-2.5 py-1 bg-amber-700/60 hover:bg-amber-700 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition cursor-pointer shrink-0 ml-auto sm:ml-0"
          >
            <RefreshCw className={`w-3 h-3 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
            <span>Testar Conexão</span>
          </button>
        </div>
      )}
    </>
  );
};
