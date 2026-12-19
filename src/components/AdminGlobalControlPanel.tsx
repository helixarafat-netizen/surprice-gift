import {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  HardDrive,
  Laptop,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  getActiveDevicesAndSessions,
  getDeviceIdentity,
  removeDeviceRecord,
  subscribeToSyncStatus,
  syncNowFromAuthority,
  triggerForceLogoutAllUsers,
  triggerGlobalCacheClear,
  triggerGlobalUpdateAllDevices,
  triggerRemoveOldContentGlobally,
  triggerResetAllDevices,
  type ActiveDeviceInfo,
  type ActiveSessionInfo,
  type SyncStatusSnapshot,
} from '../utils/appSync';
import {BOOTSTRAPPED_ADMIN_EMAIL} from '../firebase/firestoreSync';

interface AdminGlobalControlPanelProps {
  isCloudAdmin: boolean;
  onToast: (message: string) => void;
}

type ConfirmAction =
  | null
  | 'clear-cache'
  | 'remove-content'
  | 'force-logout'
  | 'reset-all';

function formatRelativeTime(ts: number | null): string {
  if (!ts) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleString();
}

export function AdminGlobalControlPanel({
  isCloudAdmin,
  onToast,
}: AdminGlobalControlPanelProps) {
  const [syncSnap, setSyncSnap] = useState<SyncStatusSnapshot | null>(null);
  const [activeDevices, setActiveDevices] = useState<ActiveDeviceInfo[]>([]);
  const [allDevices, setAllDevices] = useState<ActiveDeviceInfo[]>([]);
  const [activeSessions, setActiveSessions] = useState<ActiveSessionInfo[]>([]);
  const [connectedStreams, setConnectedStreams] = useState(0);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [resetContentChecked, setResetContentChecked] = useState(false);
  const [resetDeletedPhotosChecked, setResetDeletedPhotosChecked] =
    useState(false);

  const currentDeviceId = getDeviceIdentity().deviceId;

  useEffect(() => {
    return subscribeToSyncStatus((next) => setSyncSnap(next));
  }, []);

  const refreshDevices = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const res = await getActiveDevicesAndSessions();
      setActiveDevices(res.activeDevices);
      setAllDevices(res.allDevices);
      setActiveSessions(res.activeSessions);
      setConnectedStreams(res.connectedStreams);
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
  }, [refreshDevices, isCloudAdmin]);

  const handleSyncNow = async () => {
    setBusyAction('sync');
    setStatusMessage(null);
    const res = await syncNowFromAuthority();
    await refreshDevices();
    setBusyAction(null);
    if (res.ok) {
      setStatusMessage({
        type: 'ok',
        text: `Synced latest authoritative data (${res.source}).`,
      });
      onToast('All data synchronized with central server');
    } else {
      setStatusMessage({
        type: 'err',
        text: res.error || 'Synchronization failed.',
      });
    }
  };

  const handleUpdateAllDevices = async () => {
    setBusyAction('update-all');
    setStatusMessage(null);
    const res = await triggerGlobalUpdateAllDevices();
    await refreshDevices();
    setBusyAction(null);
    if (res.ok) {
      setStatusMessage({
        type: 'ok',
        text: 'Update signal broadcast to all connected devices.',
      });
      onToast('All devices instructed to update');
    } else {
      setStatusMessage({
        type: 'err',
        text: res.error || 'Failed to update all devices.',
      });
    }
  };

  const executeConfirmedAction = async () => {
    const action = confirmAction;
    if (!action) return;
    setConfirmAction(null);
    setBusyAction(action);
    setStatusMessage(null);

    if (action === 'clear-cache') {
      const res = await triggerGlobalCacheClear();
      setBusyAction(null);
      if (res.ok) {
        setStatusMessage({
          type: 'ok',
          text: 'Global cache cleared. Connected devices will reload cleanly.',
        });
        onToast('Global cache cleared across all devices');
      } else {
        setStatusMessage({
          type: 'err',
          text: res.error || 'Could not clear global cache.',
        });
      }
      return;
    }

    if (action === 'remove-content') {
      const res = await triggerRemoveOldContentGlobally({
        resetDeletedPhotos: resetDeletedPhotosChecked,
      });
      setResetDeletedPhotosChecked(false);
      await refreshDevices();
      setBusyAction(null);
      if (res.ok) {
        setStatusMessage({
          type: 'ok',
          text: 'Old admin-managed content removed globally across all devices.',
        });
        onToast('Old content removed from all devices');
      } else {
        setStatusMessage({
          type: 'err',
          text: res.error || 'Could not remove old content.',
        });
      }
      return;
    }

    if (action === 'force-logout') {
      const res = await triggerForceLogoutAllUsers();
      await refreshDevices();
      setBusyAction(null);
      if (res.ok) {
        setStatusMessage({
          type: 'ok',
          text: `All other sessions logged out${typeof res.revokedSessions === 'number' ? ` (${res.revokedSessions} server session(s) revoked)` : ''}.`,
        });
        onToast('All users logged out & sessions revoked');
      } else {
        setStatusMessage({
          type: 'err',
          text: res.error || 'Could not log out all users.',
        });
      }
      return;
    }

    if (action === 'reset-all') {
      const res = await triggerResetAllDevices({
        resetContent: resetContentChecked,
      });
      setResetContentChecked(false);
      if (!res.ok) {
        setBusyAction(null);
        setStatusMessage({
          type: 'err',
          text: res.error || 'Could not complete global reset.',
        });
      } else {
        onToast('Global reset triggered — locking & reloading...');
      }
    }
  };

  const handleRemoveDevice = async (deviceId: string) => {
    await removeDeviceRecord(deviceId);
    await refreshDevices();
    onToast('Removed stale device entry');
  };

  const isOffline = !syncSnap?.isOnline || syncSnap?.status === 'offline';
  const versions = syncSnap?.versions;

  return (
    <div className="space-y-4">
      {/* Sync Status & Global Version Control */}
      <div className="rounded-2xl border border-[#f2c8d8] bg-[#fff7fb] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#5e2942]">
              <Database className="h-4 w-4 text-[#c93b6b]" />
              <span>Global Sync Status &amp; Versions</span>
            </h3>
            <p className="mt-0.5 text-[11px] text-[#8f5770]">
              Last synchronized: {formatRelativeTime(syncSnap?.lastSyncedAt ?? null)}
              {syncSnap?.lastSource && syncSnap.lastSource !== 'none'
                ? ` · via ${syncSnap.lastSource}`
                : ''}
              {connectedStreams > 0 ? ` · ${connectedStreams} live stream(s)` : ''}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
              isOffline
                ? 'border border-[#f1c4b8] bg-[#fff2ee] text-[#a33b22]'
                : syncSnap?.status === 'syncing'
                  ? 'border border-[#f2d6a2] bg-[#fff9ec] text-[#94600a]'
                  : syncSnap?.status === 'live'
                    ? 'border border-[#b9e2c9] bg-[#eefaf3] text-[#226a40]'
                    : 'border border-[#f2c8d8] bg-white text-[#7d3655]'
            }`}
          >
            {isOffline ? (
              <WifiOff className="h-3.5 w-3.5" />
            ) : syncSnap?.status === 'live' ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Wifi className="h-3.5 w-3.5" />
            )}
            <span>
              {isOffline
                ? 'Offline (Outdated)'
                : syncSnap?.status === 'syncing'
                  ? 'Syncing...'
                  : syncSnap?.status === 'live'
                    ? 'Live & Synced'
                    : syncSnap?.status === 'stale'
                      ? 'Reconnecting'
                      : 'Checking'}
            </span>
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[
            {label: 'Config Version', value: versions?.app_config_version ?? 0},
            {label: 'Content Version', value: versions?.content_version ?? 0},
            {label: 'Reset Version', value: versions?.global_reset_version ?? 0},
            {label: 'Session Version', value: versions?.session_version ?? 1},
            {label: 'Cache Version', value: versions?.clear_cache_version ?? 0},
            {label: 'Update Version', value: versions?.force_update_version ?? 0},
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-[#f3d4e0] bg-white px-3 py-2"
            >
              <p className="text-[10px] font-medium tracking-wide text-[#9c6680] uppercase">
                {item.label}
              </p>
              <p className="mt-0.5 text-sm font-bold text-[#5e2942]">
                v{item.value}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Global Control Actions */}
      <div className="space-y-3 rounded-2xl border border-[#f2c8d8] bg-[#fff7fb] p-4">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#5e2942]">
            <Smartphone className="h-4 w-4 text-[#c93b6b]" />
            <span>All-Device Remote Control</span>
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[#8f5770]">
            Every button executes real backend and cloud database actions across Android, PC, tablets, and browsers.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={busyAction !== null || isOffline}
            onClick={() => void handleSyncNow()}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#e7b4c8] bg-white px-3 text-xs font-semibold text-[#6a2c48] transition-colors hover:bg-[#ffeef5] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${busyAction === 'sync' ? 'animate-spin' : ''}`}
            />
            <span>{busyAction === 'sync' ? 'Syncing...' : 'Sync All Devices'}</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null || isOffline}
            onClick={() => void handleUpdateAllDevices()}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5 disabled:opacity-50"
          >
            <RotateCcw
              className={`h-3.5 w-3.5 ${busyAction === 'update-all' ? 'animate-spin' : ''}`}
            />
            <span>
              {busyAction === 'update-all' ? 'Updating...' : 'Update All Devices'}
            </span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null || isOffline}
            onClick={() => setConfirmAction('clear-cache')}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#e7b4c8] bg-white px-3 text-xs font-semibold text-[#7d3655] transition-colors hover:bg-[#ffeef5] disabled:opacity-50"
          >
            <HardDrive className="h-3.5 w-3.5" />
            <span>Clear Global Cache</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null || isOffline}
            onClick={() => setConfirmAction('remove-content')}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#e5a8be] bg-white px-3 text-xs font-semibold text-[#a52855] transition-colors hover:bg-[#fff0f5] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Remove Old Content Globally</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null || isOffline}
            onClick={() => setConfirmAction('force-logout')}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#e39db8] bg-white px-3 text-xs font-semibold text-[#b8295c] transition-colors hover:bg-[#ffeef5] disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Force Logout All Users</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null || isOffline}
            onClick={() => {
              setResetContentChecked(false);
              setConfirmAction('reset-all');
            }}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#c42b4f] to-[#991b3b] px-3 text-xs font-bold tracking-wide text-white shadow-sm transition-transform hover:-translate-y-0.5 disabled:opacity-50"
          >
            <ShieldAlert className="h-4 w-4" />
            <span>RESET ALL DEVICES</span>
          </button>
        </div>

        {!isCloudAdmin ? (
          <p className="text-[11px] font-medium text-[#8a4319]">
            Tip: Sign in with owner account ({BOOTSTRAPPED_ADMIN_EMAIL}) to broadcast commands to devices on GitHub Pages and Android as well as this server.
          </p>
        ) : null}

        {statusMessage ? (
          <p
            className={`text-xs font-medium ${
              statusMessage.type === 'ok' ? 'text-[#226a40]' : 'text-[#c93b6b]'
            }`}
          >
            {statusMessage.text}
          </p>
        ) : null}
      </div>

      {/* Active Devices & Logged-In Sessions */}
      <div className="space-y-3 rounded-2xl border border-[#f2c8d8] bg-[#fff7fb] p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#5e2942]">
              <Laptop className="h-4 w-4 text-[#c93b6b]" />
              <span>
                Active Devices ({activeDevices.length}) &amp; Sessions (
                {activeSessions.length})
              </span>
            </h3>
            <p className="mt-0.5 text-[11px] text-[#8f5770]">
              Non-PII heartbeat registry. Tokens, emails, and IPs are never stored here.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingDevices}
            onClick={() => void refreshDevices()}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#e7b4c8] bg-white px-3 text-[11px] font-semibold text-[#7d3655] hover:bg-[#ffeef5] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${loadingDevices ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>

        <div className="space-y-1.5">
          {allDevices.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#eac2d2] bg-white px-3 py-3 text-center text-xs text-[#9c6680]">
              {loadingDevices
                ? 'Loading connected devices...'
                : 'No devices reported yet. Open the app on other devices to see them here.'}
            </p>
          ) : (
            allDevices.slice(0, 12).map((device) => {
              const isSelf = device.deviceId === currentDeviceId;
              const isRecentlyActive =
                device.isOnline && Date.now() - device.lastSeenAt <= 5 * 60 * 1000;
              return (
                <div
                  key={device.deviceId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#f3d4e0] bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#5e2942]">
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          isRecentlyActive ? 'bg-[#22a055]' : 'bg-[#caa7b5]'
                        }`}
                      />
                      <span className="truncate">{device.label}</span>
                      {isSelf ? (
                        <span className="rounded-full bg-[#ffe8f1] px-2 py-0.5 text-[10px] font-semibold text-[#b8295c]">
                          This device
                        </span>
                      ) : null}
                      {device.role === 'admin' ? (
                        <span className="rounded-full bg-[#eefaf3] px-2 py-0.5 text-[10px] font-semibold text-[#226a40]">
                          Admin
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[#9c6680]">
                      {device.platform} · v{device.appVersion} · s{device.sessionVersion} ·{' '}
                      {formatRelativeTime(device.lastSeenAt)} · {device.source}
                    </p>
                  </div>
                  {!isSelf ? (
                    <button
                      type="button"
                      onClick={() => void handleRemoveDevice(device.deviceId)}
                      aria-label={`Remove ${device.label}`}
                      className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full text-[#9c6680] hover:bg-[#ffeef5] hover:text-[#b8295c]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        {activeSessions.length > 0 ? (
          <div className="border-t border-[#f3d4e0] pt-3">
            <p className="mb-1.5 text-[11px] font-semibold text-[#6a2c48]">
              Active Server Admin Sessions
            </p>
            <div className="space-y-1.5">
              {activeSessions.map((sess) => (
                <div
                  key={sess.sessionId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f3d4e0] bg-white px-3 py-2 text-[11px]"
                >
                  <span className="font-semibold text-[#5e2942]">
                    {sess.label} ({sess.platform})
                  </span>
                  <span className="text-[#9c6680]">
                    {sess.sessionId} · s{sess.sessionVersion} · active{' '}
                    {formatRelativeTime(sess.lastActiveAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* In-App Confirmation Dialog for Destructive Global Actions */}
      {confirmAction ? (
        <div
          className="fixed inset-0 z-[90] grid place-items-center bg-[#3d1828]/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm global action"
          onClick={() => setConfirmAction(null)}
        >
          <div
            className="animate-pop-in w-full max-w-md rounded-3xl border border-[#f5d5e1] bg-white p-5 shadow-[0_24px_70px_rgba(61,24,40,0.4)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-[#991b3b]">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <h4 className="font-display text-lg font-bold">
                  {confirmAction === 'reset-all'
                    ? 'Confirm RESET ALL DEVICES'
                    : confirmAction === 'force-logout'
                      ? 'Confirm Force Logout All Users'
                      : confirmAction === 'remove-content'
                        ? 'Confirm Remove Old Content'
                        : 'Confirm Clear Global Cache'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                aria-label="Cancel"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-[#8f5770] hover:bg-[#fff0f6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[#6f4458]">
              {confirmAction === 'reset-all'
                ? 'This will increment global_reset_version and session_version, immediately revoke every logged-in session on all devices, clear outdated local caches, redirect every user to the lock/login screen, and force fresh data download.'
                : confirmAction === 'force-logout'
                  ? 'This will increment session_version, revoke all existing admin sessions, and force every logged-in device back to the lock/login screen.'
                  : confirmAction === 'remove-content'
                    ? 'This will replace old admin-managed content (home banner, welcome splash, secret gifts, questions, special days, love letters, and diary pages) with clean defaults on ALL devices and clear outdated local caches.'
                    : 'This will increment clear_cache_version and force every connected device to clear its cached app data and reload cleanly.'}
            </p>

            {confirmAction === 'reset-all' ? (
              <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-[#f2c8d8] bg-[#fff7fb] p-3 text-xs text-[#5e2942]">
                <input
                  type="checkbox"
                  checked={resetContentChecked}
                  onChange={(e) => setResetContentChecked(e.target.checked)}
                  className="mt-0.5 accent-[#c93b6b]"
                />
                <span>
                  Also reset old admin-managed content (text, letters, diary, questions, gifts) back to clean defaults on all devices.
                </span>
              </label>
            ) : null}

            {confirmAction === 'remove-content' ? (
              <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-[#f2c8d8] bg-[#fff7fb] p-3 text-xs text-[#5e2942]">
                <input
                  type="checkbox"
                  checked={resetDeletedPhotosChecked}
                  onChange={(e) =>
                    setResetDeletedPhotosChecked(e.target.checked)
                  }
                  className="mt-0.5 accent-[#c93b6b]"
                />
                <span>
                  Also clear the deleted photos blocklist (restores default Bubu &amp; Dudu photos).
                </span>
              </label>
            ) : null}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="h-9 cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#7d3655] hover:bg-[#fff5f9]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeConfirmedAction()}
                className={`h-9 cursor-pointer rounded-full px-5 text-xs font-bold text-white shadow-sm ${
                  confirmAction === 'reset-all' || confirmAction === 'remove-content'
                    ? 'bg-gradient-to-r from-[#c42b4f] to-[#991b3b]'
                    : 'bg-gradient-to-r from-[#df5382] to-[#c93b6b]'
                }`}
              >
                {confirmAction === 'reset-all'
                  ? 'Reset All Devices Now'
                  : confirmAction === 'force-logout'
                    ? 'Logout All Devices'
                    : confirmAction === 'remove-content'
                      ? 'Remove Globally'
                      : 'Clear Cache Globally'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
