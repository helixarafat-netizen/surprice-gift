import {useEffect, useState} from 'react';
import {WifiOff} from 'lucide-react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-3 z-[80] inline-flex items-center gap-2 rounded-full border border-[#f5c2d4] bg-[#fff5f9]/95 px-3.5 py-1.5 text-xs font-semibold text-[#9e1f53] shadow-[0_10px_24px_rgba(184,72,117,0.2)] backdrop-blur-md"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#d6336c]" />
      <span>Offline Mode — Saved version active</span>
    </div>
  );
}
