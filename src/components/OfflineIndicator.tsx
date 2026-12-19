import {useEffect, useState} from 'react';
import {AlertTriangle, WifiOff} from 'lucide-react';
import {
  subscribeToSyncStatus,
  type SyncStatusSnapshot,
} from '../utils/appSync';

export function OfflineIndicator() {
  const [snap, setSnap] = useState<SyncStatusSnapshot | null>(null);

  useEffect(() => {
    return subscribeToSyncStatus((next) => setSnap(next));
  }, []);

  if (!snap || (snap.isOnline && snap.status !== 'stale')) {
    return null;
  }

  const isOffline = !snap.isOnline || snap.status === 'offline';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-3 z-[80] inline-flex items-center gap-2 rounded-full border border-[#f5c2d4] bg-[#fff5f9]/95 px-3.5 py-1.5 text-xs font-semibold text-[#9e1f53] shadow-[0_10px_24px_rgba(184,72,117,0.2)] backdrop-blur-md"
    >
      {isOffline ? (
        <WifiOff className="h-3.5 w-3.5 text-[#d6336c]" />
      ) : (
        <AlertTriangle className="h-3.5 w-3.5 text-[#c77700]" />
      )}
      <span>
        {isOffline
          ? 'Offline — Showing cached data (may be outdated)'
          : 'Reconnecting — Data may be outdated'}
      </span>
    </div>
  );
}
