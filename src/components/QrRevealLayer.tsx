import {useEffect, useMemo, useRef, useState} from 'react';
import {Check, ChevronDown, Copy, Heart, QrCode, Sparkles} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {HoverText} from './HoverText';

const HEART_BADGE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><rect width="36" height="36" rx="18" fill="#ffffff"/><path d="M18 28.2s-9.2-5.5-11.1-11C5.3 12.7 8.4 8.6 13 8.6c2.2 0 4 1.1 5 2.7 1-1.6 2.8-2.7 5-2.7 4.6 0 7.7 4.1 6.1 8.6-1.9 5.5-11.1 11-11.1 11z" fill="#e14c82"/></svg>',
  );

const BURST_HEARTS = [
  {id: 1, glyph: '💗', left: '16%', delay: '0ms', drift: '-14px'},
  {id: 2, glyph: '✨', left: '30%', delay: '90ms', drift: '10px'},
  {id: 3, glyph: '💕', left: '50%', delay: '40ms', drift: '-6px'},
  {id: 4, glyph: '🌸', left: '70%', delay: '120ms', drift: '12px'},
  {id: 5, glyph: '💖', left: '84%', delay: '60ms', drift: '-10px'},
];

export function QrRevealLayer() {
  const [open, setOpen] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const appUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const origin = window.location.origin;
    try {
      const parsed = new URL(origin);
      if (parsed.hostname.startsWith('ais-dev-')) {
        parsed.hostname = parsed.hostname.replace(/^ais-dev-/, 'ais-pre-');
        return parsed.origin;
      }
    } catch {
      // Fallback to raw origin
    }
    return origin;
  }, []);

  const displayUrl = useMemo(() => {
    if (!appUrl) return '';
    try {
      const parsed = new URL(appUrl);
      return parsed.host;
    } catch {
      return appUrl;
    }
  }, [appUrl]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setBurstKey((k) => k + 1);
      }
      return next;
    });
  };

  const handleCopy = async () => {
    if (!appUrl) return;
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(appUrl);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      try {
        const temp = document.createElement('textarea');
        temp.value = appUrl;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        ok = document.execCommand('copy');
        document.body.removeChild(temp);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="relative z-40 w-full">
      {/* Sweet Pocket Layer */}
      <div className="relative rounded-[22px] border border-[#f2c4d6] bg-gradient-to-b from-[#fff7fa]/95 via-white/95 to-[#ffeff5]/95 shadow-[0_12px_30px_rgba(184,72,117,0.1)] backdrop-blur-md transition-shadow duration-300 hover:shadow-[0_16px_36px_rgba(184,72,117,0.16)] sm:rounded-[24px]">
        {/* Decorative top lace/stitch edge */}
        <div
          className="pointer-events-none h-1 w-full rounded-t-[21px] bg-gradient-to-r from-[#f7c8da] via-[#e26293] to-[#f7c8da] opacity-75 sm:rounded-t-[23px]"
          aria-hidden="true"
        />

        {/* Pull-tab Trigger */}
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={open}
          aria-controls="qr-secret-layer"
          className={`group flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#fff0f6]/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#c93b6b] sm:px-5 sm:py-3.5 ${
            open ? '' : 'rounded-b-[21px] sm:rounded-b-[23px]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-2xl border border-[#f1bfd3] bg-gradient-to-br from-white to-[#ffe3ee] text-[#c93b6b] shadow-[0_4px_12px_rgba(201,59,107,0.16)] transition-transform duration-300 group-hover:scale-105">
              <QrCode className="h-4 w-4 stroke-[2]" />
              <Heart
                className="animate-beat absolute -top-1 -right-1 h-3 w-3 fill-[#e14c82] text-white"
                aria-hidden="true"
              />
            </span>

            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#b85a80] uppercase">
                <Sparkles className="h-3 w-3 shrink-0 text-[#df5382]" />
                <span className="truncate">Secret QR Layer</span>
              </p>
              <p className="truncate text-[13px] font-semibold text-[#6a2c48] sm:text-sm">
                <HoverText
                  text={
                    open
                      ? 'Tap to tuck our QR back in 💗'
                      : 'Tap to reveal our app QR code 💌'
                  }
                />
              </p>
            </div>
          </div>

          <span
            className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#f2c8d8] bg-white/90 text-[#b8295c] transition-transform duration-300 ${
              open ? 'rotate-180 bg-[#ffe8f1]' : ''
            }`}
            aria-hidden="true"
          >
            <ChevronDown className="h-4 w-4" />
          </span>
        </button>

        {/* Rising hearts burst when the layer opens */}
        {open && burstKey > 0 ? (
          <div
            key={burstKey}
            className="pointer-events-none relative h-0 overflow-visible"
            aria-hidden="true"
          >
            {BURST_HEARTS.map((item) => (
              <span
                key={item.id}
                className="animate-qr-heart absolute -top-1 text-sm select-none"
                style={{
                  left: item.left,
                  animationDelay: item.delay,
                  ['--qr-drift' as string]: item.drift,
                }}
              >
                {item.glyph}
              </span>
            ))}
          </div>
        ) : null}

        {/* Smooth Unfolding Inner Layer */}
        <div
          id="qr-secret-layer"
          className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
          aria-hidden={!open}
        >
          <div className="overflow-hidden">
            <div className="border-t border-dashed border-[#f2c6d8] px-4 pt-4 pb-4 sm:px-5 sm:pb-5">
              {/* Inner QR Card emerging from pocket */}
              <div
                className={`mx-auto flex max-w-[290px] flex-col items-center gap-3 rounded-[20px] border border-[#f4d0df] bg-white/95 p-4 text-center shadow-[0_12px_28px_rgba(201,59,107,0.14)] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  open
                    ? 'translate-y-0 scale-100 opacity-100'
                    : 'translate-y-4 scale-95 opacity-0'
                }`}
              >
                <div className="relative rounded-2xl border border-[#f6d9e5] bg-white p-2.5 shadow-[inset_0_0_0_1px_rgba(244,198,215,0.45),0_6px_18px_rgba(201,59,107,0.1)]">
                  {appUrl ? (
                    <QRCodeSVG
                      value={appUrl}
                      size={136}
                      level="H"
                      marginSize={2}
                      bgColor="#ffffff"
                      fgColor="#5c1d36"
                      imageSettings={{
                        src: HEART_BADGE,
                        height: 26,
                        width: 26,
                        excavate: true,
                      }}
                    />
                  ) : null}
                </div>

                <div className="space-y-0.5">
                  <p className="font-display text-base font-bold italic text-[#6a2c48]">
                    Scan to visit our little world 💗
                  </p>
                  {displayUrl ? (
                    <p className="max-w-[240px] truncate text-[11px] font-medium text-[#ad778e]">
                      {displayUrl}
                    </p>
                  ) : null}
                </div>

                <div className="flex w-full items-center justify-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleCopy}
                    tabIndex={open ? 0 : -1}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-4 py-1.5 text-xs font-semibold text-white shadow-[0_6px_14px_rgba(201,59,107,0.24)] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleToggle}
                    tabIndex={open ? 0 : -1}
                    className="inline-flex cursor-pointer items-center rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-3.5 py-1.5 text-xs font-semibold text-[#8d3a5c] transition-colors hover:bg-[#ffe8f1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c93b6b]"
                  >
                    Hide
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
