import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#1B3022] px-4 py-2 text-xs font-semibold text-[#F2F4F3] transition-colors hover:bg-[#2E5339] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4 text-[#D4AF37]" />
        {compact ? 'Instalar App' : 'Instalar no Android / PC'}
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/15 bg-[#16191D] px-3.5 py-2 text-xs font-medium text-[#D6DBD8] transition-colors hover:border-[#D4AF37]/40 hover:text-white whitespace-nowrap shrink-0"
      >
        <Smartphone className="h-4 w-4 text-[#D4AF37]" />
        {compact ? 'Instalar App' : 'Instalar PWA'}
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#16191D] p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-white">Instalar SENTINELA PRO</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/5 hover:text-white"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {isIOS ? (
              <ol className="mt-4 space-y-2 text-sm text-zinc-300">
                <li>1. Toque no ícone de <strong>Compartilhar</strong> na barra do Safari.</li>
                <li>2. Role para baixo e selecione <strong>Adicionar à Tela de Início</strong>.</li>
                <li>3. Confirme em <strong>Adicionar</strong> para abrir em modo tela cheia.</li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2 text-sm text-zinc-300">
                <li>1. No Chrome (Android ou Desktop), abra o menu do navegador (<strong>⋮</strong>).</li>
                <li>2. Selecione <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.</li>
                <li>3. O Sentinela Pro funcionará como aplicativo independente com cache offline.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-lg bg-[#2E5339] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#3D6B4B]"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-[#1D2126] px-3 py-2 text-xs font-medium text-amber-300 shadow-lg lg:bottom-4">
      <span className="h-2 w-2 rounded-full bg-amber-400" />
      Modo Offline — Conteúdo em cache disponível
    </div>
  );
};
