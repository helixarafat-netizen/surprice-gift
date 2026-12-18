import {useState} from 'react';
import {createPortal} from 'react-dom';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  variant?: 'pill' | 'menuItem';
  onAction?: () => void;
}

export function PWAInstallButton({
  compact = false,
  variant = 'pill',
  onAction,
}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = () => {
    onAction?.();
    void install();
  };

  const handleIOSClick = () => {
    setShowIOSGuide(true);
  };

  if (isInstallable) {
    if (variant === 'menuItem') {
      return (
        <button
          type="button"
          role="menuitem"
          onClick={handleInstallClick}
          className="glass-menu-item flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-[#b8295c] hover:text-[#9e1f53]"
        >
          <Download className="h-4 w-4 shrink-0 text-[#c93b6b]" />
          <span>Install App</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={handleInstallClick}
        aria-label="Install app on home screen"
        className={`glass-menu-btn inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c4d6] bg-gradient-to-r from-[#ffe6f0] via-white to-[#f6ecff] font-semibold text-[#b8295c] shadow-[0_6px_16px_rgba(201,59,107,0.16)] transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:text-[#9e1f53] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] ${
          compact
            ? 'px-3 py-1.5 text-[11px] sm:px-3.5 sm:text-xs'
            : 'px-3.5 py-2 text-xs sm:px-4 sm:py-2 sm:text-sm'
        }`}
      >
        <Download className="h-3.5 w-3.5 shrink-0 text-[#c93b6b]" />
        <span className="whitespace-nowrap">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        {variant === 'menuItem' ? (
          <button
            type="button"
            role="menuitem"
            onClick={handleIOSClick}
            className="glass-menu-item flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-[#b8295c] hover:text-[#9e1f53]"
          >
            <Smartphone className="h-4 w-4 shrink-0 text-[#c93b6b]" />
            <span>Install App</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleIOSClick}
            aria-label="Install app on iPhone or iPad"
            className={`glass-menu-btn inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c4d6] bg-white/90 font-semibold text-[#8d3a5c] shadow-[0_4px_12px_rgba(184,72,117,0.1)] transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:text-[#b8295c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b] ${
              compact
                ? 'px-3 py-1.5 text-[11px] sm:px-3.5 sm:text-xs'
                : 'px-3.5 py-2 text-xs sm:px-4 sm:py-2 sm:text-sm'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#c93b6b]" />
            <span className="whitespace-nowrap">Install App</span>
          </button>
        )}

        {showIOSGuide && typeof document !== 'undefined'
          ? createPortal(
              <div
                className="fixed inset-0 z-[100] flex items-center justify-center bg-[#4a2535]/40 p-4 backdrop-blur-sm"
                role="dialog"
                aria-modal="true"
                aria-label="Install on iPhone or iPad"
              >
                <div className="animate-pop-in relative w-full max-w-sm rounded-[26px] border border-[#f5d5e1] bg-gradient-to-b from-white via-[#fff8fb] to-[#fff1f6] p-6 text-center shadow-[0_22px_60px_rgba(184,72,117,0.28)]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowIOSGuide(false);
                      onAction?.();
                    }}
                    aria-label="Close install guide"
                    className="no-glass absolute top-3.5 right-3.5 grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-white text-[#8d3a5c] hover:bg-[#fff0f6]"
                  >
                    <X className="h-4 w-4" />
                  </button>

                  <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-[#f3c8da] bg-gradient-to-br from-[#ffe2f0] to-[#efe3ff] text-[#c93b6b]">
                    <Smartphone className="h-6 w-6" />
                  </div>

                  <h3 className="font-display text-xl font-bold italic text-[#6a2c48]">
                    Add to Home Screen 💗
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#6b394f]">
                    1. Tap the{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-[#b8295c]">
                      <Share className="inline h-3.5 w-3.5" /> Share
                    </span>{' '}
                    button in Safari.
                    <br />
                    2. Scroll down and tap{' '}
                    <strong className="text-[#b8295c]">Add to Home Screen</strong>.
                    <br />
                    3. Open it anytime like a real app!
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      setShowIOSGuide(false);
                      onAction?.();
                    }}
                    className="mt-5 w-full cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(201,59,107,0.28)] transition-transform hover:-translate-y-0.5"
                  >
                    Got it 💕
                  </button>
                </div>
              </div>,
              document.body,
            )
          : null}
      </>
    );
  }

  return null;
}
