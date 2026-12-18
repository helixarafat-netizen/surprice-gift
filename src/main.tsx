import {Component, ErrorInfo, ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {MusicProvider} from './context/MusicContext';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{children: ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {hasError: false};

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {hasError: true};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="grid min-h-screen place-items-center bg-[#fff9fb] p-6 text-center text-[#5e2942]">
          <div className="max-w-md rounded-3xl border border-[#f5d5e1] bg-white p-8 shadow-xl">
            <h1 className="font-display text-3xl font-bold text-[#a83160]">
              Oops, something went wrong 💗
            </h1>
            <p className="mt-2 text-sm text-[#7f4e64]">
              Please tap reload to open your gift again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 cursor-pointer rounded-full bg-[#c93b6b] px-6 py-2.5 text-sm font-semibold text-white"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

(window as unknown as {__APP_MOUNTED__?: boolean}).__APP_MOUNTED__ = true;

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <MusicProvider>
      <App />
    </MusicProvider>
  </AppErrorBoundary>,
);
