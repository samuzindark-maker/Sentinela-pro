import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { ShieldAlert } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Erro inesperado na interface.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Sentinela Pro ErrorBoundary:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#090A0B] p-6 text-[#F2F4F3]">
          <div className="w-full max-w-md rounded-2xl border border-red-500/30 bg-[#16191D] p-6 text-center">
            <ShieldAlert className="mx-auto h-10 w-10 text-red-400" />
            <h2 className="mt-4 font-display text-xl font-semibold text-white">
              Ocorreu uma falha de operação
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              {this.state.message.startsWith('{')
                ? 'Erro de permissão ou validação de dados no banco.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[44px] w-full rounded-lg bg-[#2E5339] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#3D6B4B]"
            >
              Recarregar Plataforma
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
