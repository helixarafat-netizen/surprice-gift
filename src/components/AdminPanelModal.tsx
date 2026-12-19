import {ChangeEvent, FormEvent, useEffect, useState} from 'react';
import {
  Bell,
  BookOpen,
  Cake,
  Calendar,
  Camera,
  Eye,
  EyeOff,
  Gift,
  Heart,
  HelpCircle,
  Home,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Music2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_HOME_SCREEN_CONFIG,
  DEFAULT_SECRET_GIFT_CONFIG,
  DEFAULT_WELCOME_CELEBRATION_CONFIG,
  getHomeScreenConfig,
  getQuestions,
  getSecretGiftConfig,
  getWelcomeCelebrationConfig,
  HomeScreenConfig,
  QuestionItem,
  resetQuestions,
  saveHomeScreenConfig,
  saveQuestions,
  saveSecretGiftConfig,
  saveWelcomeCelebrationConfig,
  SecretGiftConfig,
  WelcomeCelebrationConfig,
} from '../utils/adminAuth';
import {
  DEFAULT_SPECIAL_DAYS_SETTINGS,
  getSpecialDaysSettings,
  saveSpecialDaysSettings,
  type SpecialDaysSettings,
  type SpecialDayType,
} from '../utils/loveCalendar';
import {useMusic} from '../context/MusicContext';
import {
  APP_STATE_SYNCED_EVENT,
  checkAdminSetupStatus,
  fetchPinFromServer,
  hardRefreshCurrentDevice,
  loginAdminOnServer,
  PUSH_HISTORY_SYNC_EVENT,
  pushSharedStatePatch,
  saveAppLockPin,
  setupFirstRunAdmin,
  triggerForceLockAllDevices,
  triggerForceRefreshAllDevices,
  updateAdminPasswordOnServer,
} from '../utils/appSync';
import {
  clearAllNotificationHistory,
  deleteNotificationHistoryEntry,
  getNotificationHistory,
  NOTIF_HISTORY_CHANGED_EVENT,
  NotificationHistoryEntry,
  sendTestNotification,
  syncNotificationHistoryFromBackend,
  syncSettingsWithBackend,
} from '../utils/notificationService';
import {GiftPageId} from './HubPage';
import {AdminPhotoManager} from './AdminPhotoManager';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  signInCloudAdminWithEmailPassword,
  signInCloudAdminWithGoogle,
  signOutCloudAdmin,
} from '../firebase/firestoreSync';

interface AdminPanelModalProps {
  open: boolean;
  isAdmin: boolean;
  isCloudAdmin?: boolean;
  cloudAdminEmail?: string | null;
  initialTab?: 'controls' | 'photos' | 'questions' | 'specialDays' | 'security';
  onClose: () => void;
  onLoginSuccess: () => void;
  onLogout: () => void;
  onNavigate: (page: GiftPageId) => void;
  onHomeConfigUpdated: (nextConfig: HomeScreenConfig) => void;
  onWelcomeConfigUpdated: (nextConfig: WelcomeCelebrationConfig) => void;
  onSecretGiftUpdated: (nextConfig: SecretGiftConfig) => void;
  onQuestionsUpdated: (nextQuestions: QuestionItem[]) => void;
  onSpecialDaysUpdated: (nextSettings: SpecialDaysSettings) => void;
  onPreviewSpecialDay: (type: SpecialDayType, fullCelebration?: boolean) => void;
  onToast: (message: string) => void;
}

export function AdminPanelModal({
  open,
  isAdmin,
  isCloudAdmin = false,
  cloudAdminEmail = null,
  initialTab = 'controls',
  onClose,
  onLoginSuccess,
  onLogout,
  onNavigate,
  onHomeConfigUpdated,
  onWelcomeConfigUpdated,
  onSecretGiftUpdated,
  onQuestionsUpdated,
  onSpecialDaysUpdated,
  onPreviewSpecialDay,
  onToast,
}: AdminPanelModalProps) {
  const {
    bgTracks: welcomeTracks,
    bgActiveTrackId: activeWelcomeTrackId,
    bgIsPlaying: isWelcomePlaying,
    bgTrackTitle,
    playBackground,
    pauseBackground,
    selectBackgroundTrack: onSelectWelcomeTrack,
    uploadBackgroundFiles,
    deleteBackgroundTrack,
    playlistTracks: musicTracks,
    playlistActiveTrackId: activeMusicTrackId,
    playlistIsPlaying: isMusicListPlaying,
    togglePlaylistPlay,
    selectPlaylistTrack: onSelectMusicTrack,
    uploadPlaylistFiles,
    deletePlaylistTrack,
  } = useMusic();
  // Login / first-run setup state
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [cloudConnecting, setCloudConnecting] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const [ownerEmailInput, setOwnerEmailInput] = useState(
    BOOTSTRAPPED_ADMIN_EMAIL,
  );
  const [ownerEmailPassword, setOwnerEmailPassword] = useState('');
  const [showOwnerEmailPassword, setShowOwnerEmailPassword] = useState(false);
  const [emailSigningIn, setEmailSigningIn] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [setupPin, setSetupPin] = useState('7890');

  // Admin panel tabs
  const [activeTab, setActiveTab] = useState<
    'controls' | 'photos' | 'questions' | 'specialDays' | 'security'
  >(initialTab);

  // Home Screen Text editor
  const [homeDraft, setHomeDraft] = useState<HomeScreenConfig>(
    DEFAULT_HOME_SCREEN_CONFIG,
  );

  // Welcome Celebration (After Fingerprint) editor
  const [welcomeDraft, setWelcomeDraft] = useState<WelcomeCelebrationConfig>(
    DEFAULT_WELCOME_CELEBRATION_CONFIG,
  );

  // Secret Gift editor
  const [giftDraft, setGiftDraft] = useState<SecretGiftConfig>(
    DEFAULT_SECRET_GIFT_CONFIG,
  );

  // Questions editor
  const [questionsDraft, setQuestionsDraft] = useState<QuestionItem[]>([]);

  // Love Calendar & Special Days settings
  const [specialDraft, setSpecialDraft] = useState<SpecialDaysSettings>(() =>
    getSpecialDaysSettings(),
  );
  const [newWishInput, setNewWishInput] = useState('');
  const [testingPush, setTestingPush] = useState(false);
  const [notifHistory, setNotifHistory] = useState<NotificationHistoryEntry[]>(
    () => getNotificationHistory(),
  );
  const [deletingNotifKey, setDeletingNotifKey] = useState<string | null>(null);
  const [clearingHistory, setClearingHistory] = useState(false);

  // Change Admin Password fields + hide/unhide toggles
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [pwMessage, setPwMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Change App PIN + hide/unhide toggle
  const [pinDraft, setPinDraft] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinMessage, setPinMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Remote device controls
  const [refreshingDevices, setRefreshingDevices] = useState(false);
  const [lockingDevices, setLockingDevices] = useState(false);
  const [deviceActionMessage, setDeviceActionMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoginPassword('');
    setShowLoginPassword(false);
    setLoginError('');
    setPwMessage(null);
    setPinMessage(null);
    setDeviceActionMessage(null);
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
    setShowCurrentPw(false);
    setShowNewPw(false);
    setShowConfirmPw(false);
    setShowPin(false);
    setHomeDraft(getHomeScreenConfig());
    setWelcomeDraft(getWelcomeCelebrationConfig());
    setGiftDraft(getSecretGiftConfig());
    setQuestionsDraft(getQuestions());
    setSpecialDraft(getSpecialDaysSettings());
    setNewWishInput('');
    setPinDraft('');
    setSetupPin('7890');
    setActiveTab(initialTab);
    setNotifHistory(getNotificationHistory());
    if (isAdmin) {
      setNeedsSetup(false);
      void fetchPinFromServer().then((serverPin) => {
        if (serverPin) setPinDraft(serverPin);
      });
      void syncNotificationHistoryFromBackend().then((merged) => {
        setNotifHistory(merged);
      });
    } else {
      void checkAdminSetupStatus().then((status) => {
        setNeedsSetup(status.needsSetup);
      });
    }
  }, [open, isAdmin, initialTab]);

  useEffect(() => {
    const syncLocal = () => setNotifHistory(getNotificationHistory());
    const syncRemoteHistory = () => {
      void syncNotificationHistoryFromBackend().then((merged) => {
        setNotifHistory(merged);
      });
    };
    const syncRemoteDrafts = () => {
      if (!open) return;
      setHomeDraft(getHomeScreenConfig());
      setWelcomeDraft(getWelcomeCelebrationConfig());
      setGiftDraft(getSecretGiftConfig());
      setQuestionsDraft(getQuestions());
      setSpecialDraft(getSpecialDaysSettings());
    };
    window.addEventListener(NOTIF_HISTORY_CHANGED_EVENT, syncLocal);
    window.addEventListener(PUSH_HISTORY_SYNC_EVENT, syncRemoteHistory);
    window.addEventListener(APP_STATE_SYNCED_EVENT, syncRemoteDrafts);
    return () => {
      window.removeEventListener(NOTIF_HISTORY_CHANGED_EVENT, syncLocal);
      window.removeEventListener(PUSH_HISTORY_SYNC_EVENT, syncRemoteHistory);
      window.removeEventListener(APP_STATE_SYNCED_EVENT, syncRemoteDrafts);
    };
  }, [open]);

  if (!open) return null;

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!loginPassword.trim()) {
      setLoginError('Please enter the admin password.');
      return;
    }
    if (needsSetup) {
      if (loginPassword.trim().length < 6) {
        setLoginError('Choose an admin password with at least 6 characters.');
        return;
      }
      if (!/^\d{4}$/.test(setupPin.trim())) {
        setLoginError('Choose a 4-digit app unlock PIN.');
        return;
      }
      setVerifying(true);
      const setupRes = await setupFirstRunAdmin(loginPassword, setupPin.trim());
      setVerifying(false);
      if (!setupRes.ok) {
        setLoginError(setupRes.error || 'Could not complete admin setup.');
        return;
      }
      setNeedsSetup(false);
      setLoginPassword('');
      setSetupPin('');
      setLoginError('');
      onLoginSuccess();
      onToast('Admin password & PIN saved securely 🔐');
      return;
    }

    setVerifying(true);
    const serverRes = await loginAdminOnServer(loginPassword);
    setVerifying(false);
    if (!serverRes.ok) {
      setLoginError(
        serverRes.error || 'Wrong admin password. Please try again.',
      );
      return;
    }
    setLoginPassword('');
    setLoginError('');
    onLoginSuccess();
    onToast('Admin panel unlocked · Cross-device sync active 🔐');
  };

  const handleConnectGoogleCloud = async () => {
    setCloudError('');
    setLoginError('');
    setCloudConnecting(true);
    const res = await signInCloudAdminWithGoogle();
    setCloudConnecting(false);
    if (!res.ok) {
      const msg = res.error || 'Could not connect Google Cloud Sync.';
      setCloudError(msg);
      if (!isAdmin) setLoginError(msg);
      return;
    }
    onToast('Live all-device Cloud Sync connected! ☁️✨');
  };

  const handleDisconnectGoogleCloud = async () => {
    await signOutCloudAdmin();
    onToast('Cloud Sync disconnected.');
  };

  const handleOwnerEmailSignIn = async () => {
    setCloudError('');
    setLoginError('');
    setEmailSigningIn(true);
    const res = await signInCloudAdminWithEmailPassword(
      ownerEmailInput,
      ownerEmailPassword,
    );
    setEmailSigningIn(false);
    if (!res.ok) {
      const msg = res.error || 'Could not sign in with owner email.';
      setCloudError(msg);
      setLoginError(msg);
      return;
    }
    setOwnerEmailPassword('');
    setShowOwnerEmailPassword(false);
    onToast('Owner signed in · Live all-device Cloud Sync active! ☁️✨');
  };

  const handleForceRefreshAllDevices = async () => {
    setDeviceActionMessage(null);
    setRefreshingDevices(true);
    const res = await triggerForceRefreshAllDevices();
    setRefreshingDevices(false);
    if (!res.ok) {
      const msg = res.error || 'Could not send refresh signal.';
      setDeviceActionMessage({type: 'err', text: msg});
      onToast(msg);
      return;
    }
    const okMsg =
      'Refresh signal sent! All other open devices will clear cache & reload now.';
    setDeviceActionMessage({type: 'ok', text: okMsg});
    onToast('Hard refresh sent to all other devices 🔄');
  };

  const handleForceLockAllDevices = async () => {
    setDeviceActionMessage(null);
    setLockingDevices(true);
    const res = await triggerForceLockAllDevices();
    setLockingDevices(false);
    if (!res.ok) {
      const msg = res.error || 'Could not send lock signal.';
      setDeviceActionMessage({type: 'err', text: msg});
      onToast(msg);
      return;
    }
    const okMsg =
      'Lock signal sent! All other open devices will sign out, lock & reload now.';
    setDeviceActionMessage({type: 'ok', text: okMsg});
    onToast('All other devices locked & refreshed 🔒');
  };

  const handleHardRefreshThisDevice = () => {
    onToast('Clearing cache & hard refreshing this device...');
    window.setTimeout(() => {
      void hardRefreshCurrentDevice();
    }, 250);
  };

  const handleWelcomeAudioPick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (picked.length > 0) {
      void uploadBackgroundFiles(picked, isAdmin);
    }
  };

  const handleMusicListPick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (picked.length > 0) {
      void uploadPlaylistFiles(picked, isAdmin);
    }
  };

  const handleSaveHome = async () => {
    const saved = saveHomeScreenConfig(homeDraft);
    setHomeDraft(saved);
    onHomeConfigUpdated(saved);
    const sync = await pushSharedStatePatch({homeConfig: saved});
    onToast(
      sync.synced
        ? 'Home screen updated on all devices 💗'
        : 'Home screen updated locally 💗',
    );
  };

  const handleResetHome = async () => {
    const saved = saveHomeScreenConfig(DEFAULT_HOME_SCREEN_CONFIG);
    setHomeDraft(saved);
    onHomeConfigUpdated(saved);
    const sync = await pushSharedStatePatch({homeConfig: saved});
    onToast(
      sync.synced
        ? 'Home screen reset on all devices 💗'
        : 'Home screen text reset to default 💗',
    );
  };

  const handleSaveWelcome = async () => {
    const saved = saveWelcomeCelebrationConfig(welcomeDraft);
    setWelcomeDraft(saved);
    onWelcomeConfigUpdated(saved);
    const sync = await pushSharedStatePatch({welcomeCelebrationConfig: saved});
    onToast(
      sync.synced
        ? 'Welcome page updated on all devices 💗'
        : 'Welcome page updated locally 💗',
    );
  };

  const handleResetWelcome = async () => {
    const saved = saveWelcomeCelebrationConfig(
      DEFAULT_WELCOME_CELEBRATION_CONFIG,
    );
    setWelcomeDraft(saved);
    onWelcomeConfigUpdated(saved);
    const sync = await pushSharedStatePatch({welcomeCelebrationConfig: saved});
    onToast(
      sync.synced
        ? 'Welcome page reset on all devices 💗'
        : 'Welcome page reset to default 💗',
    );
  };

  const handleSaveGift = async () => {
    const first = giftDraft.gifts[0];
    const saved = saveSecretGiftConfig({
      title: first?.title || giftDraft.title,
      teaser: first?.teaser || giftDraft.teaser,
      message: first?.message || giftDraft.message,
      gifts: giftDraft.gifts,
    });
    setGiftDraft(saved);
    onSecretGiftUpdated(saved);
    const sync = await pushSharedStatePatch({secretGiftConfig: saved});
    onToast(
      sync.synced
        ? `Saved ${saved.gifts.length} gift(s) on all devices 🎁`
        : `Saved ${saved.gifts.length} surprise gift(s) locally 🎁`,
    );
  };

  const handleResetGift = async () => {
    const saved = saveSecretGiftConfig(DEFAULT_SECRET_GIFT_CONFIG);
    setGiftDraft(saved);
    onSecretGiftUpdated(saved);
    const sync = await pushSharedStatePatch({secretGiftConfig: saved});
    onToast(
      sync.synced
        ? 'Secret gifts reset on all devices 🎁'
        : 'Secret gifts reset to default 🎁',
    );
  };

  const handleAddGiftInAdmin = () => {
    setGiftDraft((prev) => ({
      ...prev,
      gifts: [
        ...prev.gifts,
        {
          id: `gift-${Date.now()}-${prev.gifts.length + 1}`,
          title: `Surprise Gift #${prev.gifts.length + 1} 🎁`,
          teaser: 'Another sweet surprise waiting for you...',
          message: 'You make every moment brighter just by being you. I love you always! 💗✨',
        },
      ],
    }));
  };

  const handleRemoveGiftInAdmin = (idx: number) => {
    if (giftDraft.gifts.length <= 1) return;
    setGiftDraft((prev) => ({
      ...prev,
      gifts: prev.gifts.filter((_, i) => i !== idx),
    }));
  };

  const updateQuestionField = (
    index: number,
    field: keyof Omit<QuestionItem, 'id'>,
    value: string,
  ) => {
    setQuestionsDraft((prev) =>
      prev.map((q, idx) => (idx === index ? {...q, [field]: value} : q)),
    );
  };

  const handleAddQuestion = () => {
    setQuestionsDraft((prev) => [
      ...prev,
      {
        id: prev.length,
        prompt: `${prev.length + 1}. Write your sweet question here? 💗`,
        yesLabel: 'Yes 💗',
        noLabel: 'No 🙈',
        yesReply: 'Yayy! Bubu & Dudu are dancing with joy! 💗✨',
        noReply: 'Hmph! Wrong answer — click Yes to cheer them up! 💢',
      },
    ]);
  };

  const handleDeleteQuestion = (index: number) => {
    if (questionsDraft.length <= 1) return;
    setQuestionsDraft((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((q, idx) => ({...q, id: idx})),
    );
  };

  const handleSaveQuestions = async () => {
    const saved = saveQuestions(questionsDraft);
    setQuestionsDraft(saved);
    onQuestionsUpdated(saved);
    const sync = await pushSharedStatePatch({questions: saved});
    onToast(
      sync.synced
        ? 'Questions updated on all devices 💞'
        : 'Questions updated locally 💞',
    );
  };

  const handleResetQuestions = async () => {
    const defaults = resetQuestions();
    setQuestionsDraft(defaults);
    onQuestionsUpdated(defaults);
    const sync = await pushSharedStatePatch({questions: defaults});
    onToast(
      sync.synced
        ? 'Questions reset on all devices 💞'
        : 'Questions reset to default 💞',
    );
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPwMessage(null);
    if (newPw !== confirmPw) {
      setPwMessage({type: 'err', text: 'New passwords do not match.'});
      return;
    }
    if (newPw.trim().length < 6) {
      setPwMessage({
        type: 'err',
        text: 'New password must be at least 6 characters.',
      });
      return;
    }
    const serverRes = await updateAdminPasswordOnServer(currentPw, newPw);
    if (!serverRes.ok) {
      setPwMessage({
        type: 'err',
        text:
          serverRes.error ||
          (serverRes.offline
            ? 'Server unavailable. Please try again when connected.'
            : 'Could not update password.'),
      });
      return;
    }
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
    setPwMessage({
      type: 'ok',
      text: 'Admin password updated for all devices.',
    });
    onToast('Admin password updated on all devices 🔐');
  };

  const handlePinSave = async (e: FormEvent) => {
    e.preventDefault();
    setPinMessage(null);
    const cleanPin = pinDraft.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      setPinMessage({
        type: 'err',
        text: 'App unlock PIN must be exactly 4 digits.',
      });
      return;
    }
    const res = await saveAppLockPin(cleanPin);
    if (!res.ok) {
      setPinMessage({
        type: 'err',
        text: res.error || 'Could not update PIN.',
      });
      return;
    }
    if (res.cloudSynced || res.serverSynced) {
      setPinMessage({
        type: 'ok',
        text: res.cloudSynced
          ? 'Lock screen PIN updated for ALL devices!'
          : 'Lock screen PIN updated on server.',
      });
      onToast(
        res.cloudSynced
          ? 'Lock screen PIN updated on all devices 🔑'
          : 'Lock screen PIN updated 🔑',
      );
    } else {
      setPinMessage({
        type: 'ok',
        text: res.error
          ? `PIN saved on this device (${res.error}).`
          : 'PIN saved on this device. Sign in with owner email to sync to all devices.',
      });
      onToast('Lock screen PIN saved locally 🔑');
    }
  };

  const jumpToPage = (page: GiftPageId) => {
    onNavigate(page);
    onClose();
  };

  const handleSaveSpecialDays = async () => {
    const saved = saveSpecialDaysSettings(specialDraft);
    setSpecialDraft(saved);
    onSpecialDaysUpdated(saved);
    await syncSettingsWithBackend(saved);
    const sync = await pushSharedStatePatch({specialDaysSettings: saved});
    onToast(
      sync.synced
        ? 'Special Days & Notifications synced to all devices 💖'
        : 'Birthday, Anniversary & Notification settings saved 💖',
    );
  };

  const handleResetSpecialDays = async () => {
    const saved = saveSpecialDaysSettings({
      ...DEFAULT_SPECIAL_DAYS_SETTINGS,
      anniversaryWishes: [...DEFAULT_SPECIAL_DAYS_SETTINGS.anniversaryWishes],
    });
    setSpecialDraft(saved);
    onSpecialDaysUpdated(saved);
    await syncSettingsWithBackend(saved);
    const sync = await pushSharedStatePatch({specialDaysSettings: saved});
    onToast(
      sync.synced
        ? 'Special Days reset on all devices 💗'
        : 'Special Days settings reset to defaults 💗',
    );
  };

  const handleAddWish = () => {
    const trimmed = newWishInput.trim();
    if (!trimmed) return;
    setSpecialDraft((prev) => ({
      ...prev,
      anniversaryWishes: [trimmed, ...prev.anniversaryWishes],
    }));
    setNewWishInput('');
  };

  const handleRemoveWish = (idx: number) => {
    if (specialDraft.anniversaryWishes.length <= 1) return;
    setSpecialDraft((prev) => ({
      ...prev,
      anniversaryWishes: prev.anniversaryWishes.filter((_, i) => i !== idx),
    }));
  };

  const handleAdminTestNotification = async (
    type: 'birthday' | 'anniversary' | 'test',
  ) => {
    setTestingPush(true);
    const saved = saveSpecialDaysSettings(specialDraft);
    onSpecialDaysUpdated(saved);
    await syncSettingsWithBackend(saved);
    const res = await sendTestNotification(type, saved);
    setNotifHistory(getNotificationHistory());
    setTestingPush(false);
    onToast(res.message);
  };

  const handleDeleteNotification = async (key: string) => {
    setDeletingNotifKey(key);
    const next = await deleteNotificationHistoryEntry(key);
    setNotifHistory(next);
    setDeletingNotifKey(null);
    onToast('Sent notification deleted 🗑️');
  };

  const handleClearAllNotifications = async () => {
    setClearingHistory(true);
    await clearAllNotificationHistory();
    setNotifHistory([]);
    setClearingHistory(false);
    onToast('All sent notifications cleared 🗑️');
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[#3d1828]/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isAdmin ? 'Admin Panel' : 'Admin Login'}
      onClick={onClose}
    >
      <div
        className="animate-pop-in max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[28px] border border-[#f5d5e1] bg-[#fffdfd] p-5 shadow-[0_24px_70px_rgba(61,24,40,0.38)] sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#f4d6e2] pb-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#b45b81] uppercase">
              {isAdmin ? 'Owner Controls' : 'Protected Area'}
            </p>
            <h2 className="mt-1 flex items-center gap-2 font-display text-2xl font-bold text-[#6a2c48] sm:text-3xl">
              {isAdmin ? (
                <>
                  <ShieldCheck className="h-6 w-6 text-[#c93b6b]" />
                  <span>Admin Panel</span>
                </>
              ) : (
                <>
                  <Lock className="h-5 w-5 text-[#c93b6b]" />
                  <span>Admin Login</span>
                </>
              )}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin modal"
            className="grid h-10 w-10 cursor-pointer place-items-center rounded-full text-[#8f5770] transition-colors hover:bg-[#fff0f6] hover:text-[#b8295c]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!isAdmin ? (
          /* Admin Login / First-Run Setup Form with Password Hide / Unhide + Google Live Cloud Sync */
          <form onSubmit={(e) => void handleLoginSubmit(e)} className="mt-5">
            <div className="mb-4 rounded-2xl border border-[#f2c8d8] bg-[#fff5f9] p-3.5">
              <p className="text-xs font-semibold text-[#6a2c48]">
                Recommended · Live Sync Across All Devices
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#7f4e64]">
                Sign in with Google ({BOOTSTRAPPED_ADMIN_EMAIL}) to edit from any device and push updates live to every device (including GitHub Pages).
              </p>
              <button
                type="button"
                disabled={cloudConnecting}
                onClick={() => void handleConnectGoogleCloud()}
                className="mt-3 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-xs font-semibold text-white shadow-[0_6px_16px_rgba(201,59,107,0.24)] transition-transform hover:-translate-y-0.5 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {cloudConnecting
                    ? 'Connecting Google...'
                    : 'Sign in with Google (All-Device Sync)'}
                </span>
              </button>

              <div className="mt-3.5 space-y-2 border-t border-[#f3d4e0] pt-3">
                <p className="text-[11px] font-semibold text-[#6a2c48]">
                  Or Owner Email &amp; Firebase App Password
                </p>
                <p className="text-[10px] leading-snug text-[#8f5770]">
                  Use the separate password set in Firebase Console (do not enter your real Gmail password).
                </p>
                <input
                  type="email"
                  value={ownerEmailInput}
                  onChange={(e) => {
                    setOwnerEmailInput(e.target.value);
                    setLoginError('');
                  }}
                  placeholder={BOOTSTRAPPED_ADMIN_EMAIL}
                  className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                />
                <div className="relative flex items-center">
                  <input
                    type={showOwnerEmailPassword ? 'text' : 'password'}
                    value={ownerEmailPassword}
                    onChange={(e) => {
                      setOwnerEmailPassword(e.target.value);
                      setLoginError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleOwnerEmailSignIn();
                      }
                    }}
                    placeholder="Enter Firebase admin password..."
                    className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-white pr-20 pl-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOwnerEmailPassword((prev) => !prev)}
                    aria-label={
                      showOwnerEmailPassword ? 'Hide password' : 'Show password'
                    }
                    className="absolute right-1.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[#f2c8d8] bg-[#fff5f9] px-2 text-[11px] font-semibold text-[#7d3655]"
                  >
                    {showOwnerEmailPassword ? (
                      <>
                        <EyeOff className="h-3 w-3" />
                        <span>Hide</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3 w-3" />
                        <span>Show</span>
                      </>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={emailSigningIn}
                  onClick={() => void handleOwnerEmailSignIn()}
                  className="inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-full border border-[#e69eb9] bg-white px-4 text-xs font-semibold text-[#b8295c] shadow-sm transition-colors hover:bg-[#ffeef5] disabled:opacity-60"
                >
                  {emailSigningIn
                    ? 'Signing in...'
                    : 'Sign in with Email & App Password'}
                </button>
              </div>
            </div>

            <div className="relative my-4 flex items-center justify-center">
              <span className="h-px w-full bg-[#f3d4e0]" aria-hidden="true" />
              <span className="shrink-0 bg-[#fffdfd] px-3 text-[11px] font-medium text-[#ad778e]">
                or use server password
              </span>
              <span className="h-px w-full bg-[#f3d4e0]" aria-hidden="true" />
            </div>

            <p className="text-sm leading-relaxed text-[#7f4e64]">
              {needsSetup
                ? 'First-time setup: create a strong admin password (at least 6 characters) and a 4-digit app unlock PIN. They are hashed and stored securely on the server.'
                : 'Only the admin can add, edit, or delete photos, music, questions, secret gift, love letters, and diary pages. Enter the admin password to unlock editing.'}
            </p>

            <div className="mt-5">
              <label
                htmlFor="admin-login-password"
                className="mb-1.5 block text-xs font-semibold text-[#6a2c48]"
              >
                {needsSetup ? 'Create Admin Password' : 'Admin Password'}
              </label>

              <div className="relative flex items-center">
                <input
                  id="admin-login-password"
                  type={showLoginPassword ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => {
                    setLoginPassword(e.target.value);
                    setLoginError('');
                  }}
                  autoFocus
                  placeholder={
                    needsSetup
                      ? 'Choose a strong password...'
                      : 'Enter admin password...'
                  }
                  className="h-12 w-full rounded-2xl border border-[#f0c5d6] bg-[#fff8fb] pr-28 pl-4 text-sm text-[#4a2535] outline-none transition-colors focus:border-[#c93b6b] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  aria-label={
                    showLoginPassword ? 'Hide password' : 'Show password'
                  }
                  className="absolute right-1.5 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#7d3655] transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
                >
                  {showLoginPassword ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>Hide</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      <span>Show</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {needsSetup ? (
              <div className="mt-4">
                <label
                  htmlFor="admin-setup-pin"
                  className="mb-1.5 block text-xs font-semibold text-[#6a2c48]"
                >
                  Initial 4-Digit App Unlock PIN
                </label>
                <input
                  id="admin-setup-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={setupPin}
                  onChange={(e) => {
                    setSetupPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setLoginError('');
                  }}
                  placeholder="4 digits (default: 7890)"
                  className="h-12 w-full rounded-2xl border border-[#f0c5d6] bg-[#fff8fb] px-4 text-sm text-[#4a2535] outline-none transition-colors focus:border-[#c93b6b] focus:bg-white"
                />
              </div>
            ) : null}

            {loginError ? (
              <p className="mt-3 text-xs font-medium text-[#c93b6b]" role="alert">
                {loginError}
              </p>
            ) : null}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="h-10 cursor-pointer rounded-full border border-[#f0cbd9] bg-white px-4 text-sm font-medium text-[#7c485f] transition-colors hover:bg-[#fff2f7]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={verifying}
                className="h-10 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-6 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(201,59,107,0.28)] transition-transform hover:-translate-y-0.5 disabled:opacity-60"
              >
                {verifying
                  ? 'Checking...'
                  : needsSetup
                    ? 'Save & Unlock Admin'
                    : 'Unlock Admin'}
              </button>
            </div>
          </form>
        ) : (
          /* Authenticated Admin Panel */
          <div className="mt-5">
            {/* Live Cross-Device Cloud Sync Banner */}
            <div
              className={`mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs ${
                isCloudAdmin
                  ? 'border-[#bde6cd] bg-[#f2fcf6] text-[#1f633a]'
                  : 'border-[#f4c9a8] bg-[#fff8f2] text-[#8a4319]'
              }`}
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {isCloudAdmin
                    ? 'Live All-Device Cloud Sync Active ✓'
                    : 'Connect Owner Account for Live Sync'}
                </p>
                <p className="mt-0.5 truncate text-[11px] opacity-90">
                  {isCloudAdmin
                    ? `Updates & device controls sync live (${cloudAdminEmail ?? BOOTSTRAPPED_ADMIN_EMAIL}).`
                    : `Sign in with ${BOOTSTRAPPED_ADMIN_EMAIL} so edits update on every phone & browser instantly.`}
                </p>
                {cloudError ? (
                  <p className="mt-1 text-[11px] font-medium text-[#c93b6b]">
                    {cloudError}
                  </p>
                ) : null}
              </div>

              {isCloudAdmin ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={refreshingDevices}
                    onClick={() => void handleForceRefreshAllDevices()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#1f633a] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#19502f] disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${refreshingDevices ? 'animate-spin' : ''}`}
                    />
                    <span>{refreshingDevices ? 'Sending...' : 'Refresh All'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDisconnectGoogleCloud()}
                    className="cursor-pointer rounded-full border border-[#a8d9bc] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#1f633a] hover:bg-[#eaf9f0]"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={cloudConnecting}
                  onClick={() => void handleConnectGoogleCloud()}
                  className="shrink-0 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-sm disabled:opacity-60"
                >
                  {cloudConnecting ? 'Connecting...' : 'Connect Google'}
                </button>
              )}
            </div>

            {/* Segmented Tab Switcher (wraps cleanly on Android mobile so all tabs stay visible) */}
            <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-[#f2c8d8] bg-[#fff7fa] p-1.5 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => setActiveTab('controls')}
                className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors sm:flex-1 ${
                  activeTab === 'controls'
                    ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
                    : 'text-[#7d3655] hover:text-[#b8295c]'
                }`}
              >
                Home &amp; Music
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('photos')}
                className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors sm:flex-1 ${
                  activeTab === 'photos'
                    ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
                    : 'text-[#7d3655] hover:text-[#b8295c]'
                }`}
              >
                Photos &amp; Music 🎵
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('questions')}
                className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors sm:flex-1 ${
                  activeTab === 'questions'
                    ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
                    : 'text-[#7d3655] hover:text-[#b8295c]'
                }`}
              >
                Questions ({questionsDraft.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('specialDays')}
                className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors sm:flex-1 ${
                  activeTab === 'specialDays'
                    ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
                    : 'text-[#7d3655] hover:text-[#b8295c]'
                }`}
              >
                {notifHistory.length > 0
                  ? `Love Days (${notifHistory.length})`
                  : 'Love Days'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('security')}
                className={`col-span-2 cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors sm:col-span-1 sm:flex-1 ${
                  activeTab === 'security'
                    ? 'bg-gradient-to-r from-[#df5382] to-[#c93b6b] text-white shadow-sm'
                    : 'text-[#7d3655] hover:text-[#b8295c]'
                }`}
              >
                Security &amp; Devices
              </button>
            </div>

            {activeTab === 'controls' ? (
              <div className="space-y-6">
                {notifHistory.length > 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#f2c8d8] bg-[#fff5f9] px-4 py-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-[#6a2c48]">
                        <Bell className="h-3.5 w-3.5 text-[#c93b6b]" />
                        <span>
                          Sent Calendar Notifications ({notifHistory.length})
                        </span>
                      </p>
                      <p className="truncate text-[11px] text-[#8f5770]">
                        Delete individual reminders or clear all sent logs.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('specialDays')}
                        className="h-8 cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
                      >
                        Manage
                      </button>
                      <button
                        type="button"
                        disabled={clearingHistory}
                        onClick={() => void handleClearAllNotifications()}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3 text-xs font-semibold text-white shadow-sm disabled:opacity-60"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>
                          {clearingHistory ? 'Clearing...' : 'Delete All'}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Quick Section Shortcuts */}
                <div>
                  <h3 className="text-xs font-semibold tracking-wider text-[#9c657d] uppercase">
                    Manage Pages (Editing Unlocked)
                  </h3>
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => jumpToPage('memories')}
                      className="flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-[#f2c8d8] bg-white p-3.5 text-xs font-semibold text-[#6a2c48] transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#fff5f9]"
                    >
                      <Camera className="h-4.5 w-4.5 text-[#c93b6b]" />
                      <span>Photos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToPage('melody')}
                      className="flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-[#f2c8d8] bg-white p-3.5 text-xs font-semibold text-[#6a2c48] transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#fff5f9]"
                    >
                      <Music2 className="h-4.5 w-4.5 text-[#c93b6b]" />
                      <span>Music</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToPage('letter')}
                      className="flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-[#f2c8d8] bg-white p-3.5 text-xs font-semibold text-[#6a2c48] transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#fff5f9]"
                    >
                      <Mail className="h-4.5 w-4.5 text-[#c93b6b]" />
                      <span>Letter</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToPage('diary')}
                      className="flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-[#f2c8d8] bg-white p-3.5 text-xs font-semibold text-[#6a2c48] transition-all hover:-translate-y-0.5 hover:border-[#df6798] hover:bg-[#fff5f9]"
                    >
                      <BookOpen className="h-4.5 w-4.5 text-[#c93b6b]" />
                      <span>Diary</span>
                    </button>
                  </div>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('photos')}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#efbcd0] bg-gradient-to-r from-[#fff3f8] to-[#fff8fb] px-4 py-2.5 text-xs font-bold text-[#b8295c] shadow-xs transition-colors hover:border-[#df6798]"
                    >
                      <Camera className="h-4 w-4 shrink-0" />
                      <span>Upload Photo &amp; Music 🎵</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('security')}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#efbcd0] bg-white px-4 py-2.5 text-xs font-bold text-[#7d3655] shadow-xs transition-colors hover:border-[#df6798] hover:text-[#b8295c]"
                    >
                      <KeyRound className="h-4 w-4 shrink-0 text-[#c93b6b]" />
                      <span>Change Lock PIN &amp; Devices 🔑</span>
                    </button>
                  </div>
                </div>

                {/* Section 1: Background Music List */}
                <div className="space-y-3 border-t border-[#f4d6e2] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#5e2942]">
                        Background Music List ({welcomeTracks.length})
                      </h3>
                      <p className="truncate text-xs text-[#8f5770]">
                        Current: {bgTrackTitle} (plays independently of Playlist)
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (isWelcomePlaying) {
                            pauseBackground();
                          } else {
                            void playBackground();
                          }
                        }}
                        className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3.5 text-xs font-semibold text-[#7d3655] whitespace-nowrap hover:border-[#df6798] hover:text-[#b8295c]"
                      >
                        {isWelcomePlaying ? (
                          <>
                            <Pause className="h-3.5 w-3.5 text-[#c93b6b]" />
                            <span>Pause BG</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5 text-[#c93b6b]" />
                            <span>Play BG</span>
                          </>
                        )}
                      </button>

                      <label className="no-glass relative inline-flex h-10 cursor-pointer items-center gap-1.5 overflow-hidden rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-4 text-xs font-semibold text-white whitespace-nowrap shadow-sm transition-transform hover:-translate-y-0.5">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Add Background</span>
                        <input
                          type="file"
                          accept="audio/*"
                          multiple
                          onChange={handleWelcomeAudioPick}
                          className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                        />
                      </label>
                    </div>
                  </div>

                  {welcomeTracks.length > 0 ? (
                    <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                      <div
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                          activeWelcomeTrackId === null
                            ? 'border-[#df6798] bg-[#fff3f8]'
                            : 'border-[#f2d8e3] bg-[#fffafc]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectWelcomeTrack(null, true)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left font-medium text-[#5e2942] hover:text-[#b8295c]"
                        >
                          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#c93b6b]" />
                          <span className="truncate">
                            Romantic Melody (Built-in Default)
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectWelcomeTrack(null, true)}
                          className="cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#8d3a5c] hover:border-[#df6798]"
                        >
                          {activeWelcomeTrackId === null ? 'Active' : 'Use'}
                        </button>
                      </div>

                      {welcomeTracks.map((track, idx) => {
                        const isSelected = track.id === activeWelcomeTrackId;
                        return (
                          <div
                            key={track.id}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                              isSelected
                                ? 'border-[#df6798] bg-[#fff3f8]'
                                : 'border-[#f2d8e3] bg-[#fffafc]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onSelectWelcomeTrack(track.id, true)
                              }
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left font-medium text-[#5e2942] hover:text-[#b8295c]"
                            >
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[#ffe8f1] text-[11px] font-bold text-[#b8295c] tabular-nums">
                                {isSelected && isWelcomePlaying ? (
                                  <Pause className="h-3 w-3" />
                                ) : isSelected ? (
                                  <Play className="h-3 w-3" />
                                ) : (
                                  idx + 1
                                )}
                              </span>
                              <span className="truncate">{track.name}</span>
                            </button>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  onSelectWelcomeTrack(track.id, true)
                                }
                                className="cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#8d3a5c] hover:border-[#df6798]"
                              >
                                {isSelected && isWelcomePlaying
                                  ? 'Playing'
                                  : isSelected
                                    ? 'Active'
                                    : 'Play'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void deleteBackgroundTrack(track.id, isAdmin)
                                }
                                aria-label={`Delete background song ${track.name}`}
                                className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[#9c657d] hover:bg-[#ffe5ef] hover:text-[#b8295c]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                {/* Section 2: Playlist Music List (Independent Player) */}
                <div className="space-y-3 border-t border-[#f4d6e2] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#5e2942]">
                        Playlist Music List ({musicTracks.length} saved)
                      </h3>
                      <p className="truncate text-xs text-[#8f5770]">
                        Independent playlist player (can play together with Background Music)
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {musicTracks.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => void togglePlaylistPlay()}
                          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3.5 text-xs font-semibold text-[#7d3655] whitespace-nowrap hover:border-[#df6798] hover:text-[#b8295c]"
                        >
                          {isMusicListPlaying ? (
                            <>
                              <Pause className="h-3.5 w-3.5 text-[#c93b6b]" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5 text-[#c93b6b]" />
                              <span>Play</span>
                            </>
                          )}
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => jumpToPage('melody')}
                        className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-3.5 text-xs font-semibold text-[#7d3655] whitespace-nowrap hover:border-[#df6798] hover:text-[#b8295c]"
                      >
                        <Music2 className="h-3.5 w-3.5 text-[#c93b6b]" />
                        <span>Open Studio</span>
                      </button>

                      <label className="no-glass relative inline-flex h-10 cursor-pointer items-center gap-1.5 overflow-hidden rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-4 text-xs font-semibold text-white whitespace-nowrap shadow-sm transition-transform hover:-translate-y-0.5">
                        <Upload className="h-3.5 w-3.5" />
                        <span>Add Playlist Song</span>
                        <input
                          type="file"
                          accept="audio/*"
                          multiple
                          onChange={handleMusicListPick}
                          className="no-glass absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                        />
                      </label>
                    </div>
                  </div>

                  {musicTracks.length > 0 ? (
                    <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                      {musicTracks.map((track, idx) => {
                        const isSelected = track.id === activeMusicTrackId;
                        return (
                          <div
                            key={track.id}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                              isSelected
                                ? 'border-[#df6798] bg-[#fff3f8]'
                                : 'border-[#f2d8e3] bg-[#fffafc]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onSelectMusicTrack(track.id)}
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left font-medium text-[#5e2942] hover:text-[#b8295c]"
                            >
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[#ffe8f1] text-[11px] font-bold text-[#b8295c] tabular-nums">
                                {isSelected && isMusicListPlaying ? (
                                  <Pause className="h-3 w-3" />
                                ) : isSelected ? (
                                  <Play className="h-3 w-3" />
                                ) : (
                                  idx + 1
                                )}
                              </span>
                              <span className="truncate">{track.name}</span>
                            </button>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onSelectMusicTrack(track.id)}
                                className="cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#8d3a5c] hover:border-[#df6798]"
                              >
                                {isSelected && isMusicListPlaying
                                  ? 'Playing'
                                  : isSelected
                                    ? 'Active'
                                    : 'Play'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void deletePlaylistTrack(track.id, isAdmin)
                                }
                                aria-label={`Delete playlist track ${track.name}`}
                                className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[#9c657d] hover:bg-[#ffe5ef] hover:text-[#b8295c]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                {/* Home Screen Text Editor */}
                <div className="space-y-3 border-t border-[#f4d6e2] pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#5e2942]">
                      <Home className="h-4 w-4 text-[#c93b6b]" />
                      <span>Home Screen Text</span>
                    </h3>
                    <button
                      type="button"
                      onClick={handleResetHome}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#8f5770] hover:text-[#b8295c]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="admin-home-eyebrow"
                        className="mb-1 block text-xs font-medium text-[#7f4e64]"
                      >
                        Top Small Line
                      </label>
                      <input
                        id="admin-home-eyebrow"
                        type="text"
                        maxLength={60}
                        value={homeDraft.eyebrow}
                        onChange={(e) =>
                          setHomeDraft((prev) => ({
                            ...prev,
                            eyebrow: e.target.value,
                          }))
                        }
                        className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] px-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="admin-home-heading"
                        className="mb-1 block text-xs font-medium text-[#7f4e64]"
                      >
                        Main Home Title
                      </label>
                      <input
                        id="admin-home-heading"
                        type="text"
                        maxLength={80}
                        value={homeDraft.heading}
                        onChange={(e) =>
                          setHomeDraft((prev) => ({
                            ...prev,
                            heading: e.target.value,
                          }))
                        }
                        className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] px-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-home-subtitle"
                      className="mb-1 block text-xs font-medium text-[#7f4e64]"
                    >
                      Home Message
                    </label>
                    <textarea
                      id="admin-home-subtitle"
                      rows={3}
                      maxLength={400}
                      value={homeDraft.subtitle}
                      onChange={(e) =>
                        setHomeDraft((prev) => ({
                          ...prev,
                          subtitle: e.target.value,
                        }))
                      }
                      className="w-full resize-y rounded-2xl border border-[#f0c5d6] bg-[#fff8fb] p-3 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveHome}
                      className="h-9 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5"
                    >
                      Save Home Text
                    </button>
                  </div>
                </div>

                {/* Welcome Page (After Fingerprint) Editor */}
                <div className="space-y-3 border-t border-[#f4d6e2] pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#5e2942]">
                      <Sparkles className="h-4 w-4 text-[#c93b6b]" />
                      <span>Welcome Page (After Fingerprint)</span>
                    </h3>
                    <button
                      type="button"
                      onClick={handleResetWelcome}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#8f5770] hover:text-[#b8295c]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="admin-welcome-eyebrow"
                        className="mb-1 block text-xs font-medium text-[#7f4e64]"
                      >
                        Top Small Line
                      </label>
                      <input
                        id="admin-welcome-eyebrow"
                        type="text"
                        maxLength={100}
                        value={welcomeDraft.eyebrow}
                        onChange={(e) =>
                          setWelcomeDraft((prev) => ({
                            ...prev,
                            eyebrow: e.target.value,
                          }))
                        }
                        className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] px-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="admin-welcome-heading"
                        className="mb-1 block text-xs font-medium text-[#7f4e64]"
                      >
                        Main Welcome Title
                      </label>
                      <input
                        id="admin-welcome-heading"
                        type="text"
                        maxLength={120}
                        value={welcomeDraft.heading}
                        onChange={(e) =>
                          setWelcomeDraft((prev) => ({
                            ...prev,
                            heading: e.target.value,
                          }))
                        }
                        className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] px-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-welcome-subtitle"
                      className="mb-1 block text-xs font-medium text-[#7f4e64]"
                    >
                      Welcome Message
                    </label>
                    <textarea
                      id="admin-welcome-subtitle"
                      rows={3}
                      maxLength={500}
                      value={welcomeDraft.subtitle}
                      onChange={(e) =>
                        setWelcomeDraft((prev) => ({
                          ...prev,
                          subtitle: e.target.value,
                        }))
                      }
                      className="w-full resize-y rounded-2xl border border-[#f0c5d6] bg-[#fff8fb] p-3 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-welcome-button"
                      className="mb-1 block text-xs font-medium text-[#7f4e64]"
                    >
                      Enter Button Text
                    </label>
                    <input
                      id="admin-welcome-button"
                      type="text"
                      maxLength={60}
                      value={welcomeDraft.buttonLabel}
                      onChange={(e) =>
                        setWelcomeDraft((prev) => ({
                          ...prev,
                          buttonLabel: e.target.value,
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] px-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveWelcome}
                      className="h-9 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5"
                    >
                      Save Welcome Page
                    </button>
                  </div>
                </div>

                {/* Secret Gifts Multi-Editor */}
                <div className="space-y-3 border-t border-[#f4d6e2] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#5e2942]">
                      <Gift className="h-4 w-4 text-[#c93b6b]" />
                      <span>
                        Surprise Gift Section ({giftDraft.gifts.length})
                      </span>
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleResetGift}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#8f5770] hover:text-[#b8295c]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reset</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAddGiftInAdmin}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-2.5 text-xs font-semibold text-[#b8295c] hover:border-[#df6798]"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Add Gift</span>
                      </button>
                    </div>
                  </div>

                  <div className="max-h-60 space-y-3 overflow-y-auto pr-1">
                    {giftDraft.gifts.map((item, idx) => (
                      <div
                        key={item.id}
                        className="space-y-2.5 rounded-2xl border border-[#f2c8d8] bg-[#fff8fb] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#b8295c] tabular-nums">
                            Gift {idx + 1}
                          </span>
                          {giftDraft.gifts.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => handleRemoveGiftInAdmin(idx)}
                              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#9c657d] hover:text-[#b8295c]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Remove</span>
                            </button>
                          ) : null}
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <input
                            type="text"
                            maxLength={80}
                            value={item.title}
                            onChange={(e) =>
                              setGiftDraft((prev) => ({
                                ...prev,
                                gifts: prev.gifts.map((g, i) =>
                                  i === idx ? {...g, title: e.target.value} : g,
                                ),
                              }))
                            }
                            placeholder="Gift Heading"
                            aria-label={`Gift ${idx + 1} heading`}
                            className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs font-semibold text-[#4a2535] outline-none focus:border-[#c93b6b]"
                          />
                          <input
                            type="text"
                            maxLength={120}
                            value={item.teaser}
                            onChange={(e) =>
                              setGiftDraft((prev) => ({
                                ...prev,
                                gifts: prev.gifts.map((g, i) =>
                                  i === idx ? {...g, teaser: e.target.value} : g,
                                ),
                              }))
                            }
                            placeholder="Gift Teaser Line"
                            aria-label={`Gift ${idx + 1} teaser`}
                            className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                          />
                        </div>

                        <textarea
                          rows={2}
                          maxLength={600}
                          value={item.message}
                          onChange={(e) =>
                            setGiftDraft((prev) => ({
                              ...prev,
                              gifts: prev.gifts.map((g, i) =>
                                i === idx ? {...g, message: e.target.value} : g,
                              ),
                            }))
                          }
                          placeholder="Revealed Surprise Message"
                          aria-label={`Gift ${idx + 1} message`}
                          className="w-full resize-y rounded-xl border border-[#f0c5d6] bg-white p-2.5 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveGift}
                      className="h-9 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5"
                    >
                      Save All Gifts ({giftDraft.gifts.length})
                    </button>
                  </div>
                </div>
              </div>
            ) : activeTab === 'photos' ? (
              <AdminPhotoManager
                onToast={onToast}
                onOpenGallery={() => jumpToPage('memories')}
              />
            ) : activeTab === 'questions' ? (
              /* Questions Editor Tab */
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs text-[#7f4e64]">
                    <HelpCircle className="h-4 w-4 text-[#c93b6b]" />
                    <span>
                      Edit, add, or remove the questions shown after PIN unlock.
                    </span>
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleResetQuestions}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddQuestion}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-[#fff5f9] px-3 text-xs font-semibold text-[#b8295c] hover:border-[#df6798]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Question</span>
                    </button>
                  </div>
                </div>

                <div className="max-h-[44vh] space-y-3 overflow-y-auto pr-1">
                  {questionsDraft.map((q, idx) => (
                    <div
                      key={idx}
                      className="space-y-2.5 rounded-2xl border border-[#f4d6e2] bg-[#fff9fb] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#b8295c] tabular-nums">
                          Question {idx + 1}
                        </span>
                        {questionsDraft.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteQuestion(idx)}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#9c657d] hover:text-[#b8295c]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove</span>
                          </button>
                        ) : null}
                      </div>

                      <input
                        type="text"
                        value={q.prompt}
                        onChange={(e) =>
                          updateQuestionField(idx, 'prompt', e.target.value)
                        }
                        placeholder="Question text..."
                        aria-label={`Question ${idx + 1} prompt`}
                        className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-sm font-medium text-[#4a2535] outline-none focus:border-[#c93b6b]"
                      />

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={q.yesLabel}
                          onChange={(e) =>
                            updateQuestionField(idx, 'yesLabel', e.target.value)
                          }
                          placeholder="Sweet button label"
                          aria-label={`Question ${idx + 1} yes button label`}
                          className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                        />
                        <input
                          type="text"
                          value={q.noLabel}
                          onChange={(e) =>
                            updateQuestionField(idx, 'noLabel', e.target.value)
                          }
                          placeholder="Teasing button label"
                          aria-label={`Question ${idx + 1} no button label`}
                          className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={q.yesReply}
                          onChange={(e) =>
                            updateQuestionField(idx, 'yesReply', e.target.value)
                          }
                          placeholder="Reply when sweet option picked"
                          aria-label={`Question ${idx + 1} yes reply`}
                          className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                        />
                        <input
                          type="text"
                          value={q.noReply}
                          onChange={(e) =>
                            updateQuestionField(idx, 'noReply', e.target.value)
                          }
                          placeholder="Reply when teasing option picked"
                          aria-label={`Question ${idx + 1} no reply`}
                          className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleSaveQuestions}
                    className="h-10 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-6 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5"
                  >
                    Save Questions
                  </button>
                </div>
              </div>
            ) : activeTab === 'specialDays' ? (
              /* Love Calendar, Birthday & Anniversary Settings Tab */
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#6a2c48]">
                    <Calendar className="h-4 w-4 text-[#c93b6b]" />
                    <span>
                      Birthday (Feb 10), Anniversary (23rd) &amp; Notifications
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleResetSpecialDays()}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#7d3655] hover:text-[#b8295c]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset All</span>
                  </button>
                </div>

                {/* Notification Toggle & Dhaka Time */}
                <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#f2d5e3] bg-[#fff8fb] p-4 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-[#5e2942]">
                        Special Day Reminders
                      </p>
                      <p className="text-[11px] text-[#8f5770]">
                        Enable Feb 10 &amp; 23rd notifications
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSpecialDraft((prev) => ({
                          ...prev,
                          notificationsEnabled: !prev.notificationsEnabled,
                        }))
                      }
                      className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold whitespace-nowrap ${
                        specialDraft.notificationsEnabled
                          ? 'border-[#df6798] bg-[#fff0f6] text-[#b8295c]'
                          : 'border-[#e5d6ea] bg-white text-[#7c485f]'
                      }`}
                    >
                      <Bell className="h-3.5 w-3.5" />
                      <span>
                        {specialDraft.notificationsEnabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-notif-time"
                      className="mb-1 block text-xs font-bold text-[#5e2942]"
                    >
                      Notification Time (Asia/Dhaka)
                    </label>
                    <input
                      id="admin-notif-time"
                      type="time"
                      value={specialDraft.notificationTime}
                      onChange={(e) =>
                        setSpecialDraft((prev) => ({
                          ...prev,
                          notificationTime: e.target.value || '09:00',
                        }))
                      }
                      className="h-9 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-sm font-semibold text-[#4a2535] tabular-nums outline-none focus:border-[#c93b6b]"
                    />
                  </div>
                </div>

                {/* Birthday Editor */}
                <div className="space-y-2.5 rounded-2xl border border-[#e7d3f7] bg-[#faf6ff] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#6d28d9]">
                      <Cake className="h-4 w-4" />
                      <span>February 10 · Anisha&apos;s Birthday Message</span>
                    </span>
                  </div>
                  <input
                    type="text"
                    value={specialDraft.birthdayTitle}
                    onChange={(e) =>
                      setSpecialDraft((prev) => ({
                        ...prev,
                        birthdayTitle: e.target.value,
                      }))
                    }
                    placeholder="Birthday title..."
                    aria-label="Birthday popup title"
                    className="h-10 w-full rounded-xl border border-[#dec7f7] bg-white px-3 text-sm font-semibold text-[#4a2535] outline-none focus:border-[#8b5cf6]"
                  />
                  <textarea
                    rows={3}
                    value={specialDraft.birthdayMessage}
                    onChange={(e) =>
                      setSpecialDraft((prev) => ({
                        ...prev,
                        birthdayMessage: e.target.value,
                      }))
                    }
                    placeholder="Write a heartfelt birthday message..."
                    aria-label="Birthday message"
                    className="w-full resize-y rounded-xl border border-[#dec7f7] bg-white p-3 text-xs leading-relaxed text-[#4a2535] outline-none focus:border-[#8b5cf6]"
                  />
                </div>

                {/* Anniversary Title & Wishes Editor */}
                <div className="space-y-2.5 rounded-2xl border border-[#f2c8d8] bg-[#fff8fb] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#b8295c]">
                      <Heart className="h-4 w-4 fill-[#c93b6b]" />
                      <span>
                        Every 23rd · Anniversary Wishes (
                        {specialDraft.anniversaryWishes.length})
                      </span>
                    </span>
                  </div>

                  <input
                    type="text"
                    value={specialDraft.anniversaryTitle}
                    onChange={(e) =>
                      setSpecialDraft((prev) => ({
                        ...prev,
                        anniversaryTitle: e.target.value,
                      }))
                    }
                    placeholder="Anniversary popup title..."
                    aria-label="Anniversary popup title"
                    className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-white px-3 text-sm font-semibold text-[#4a2535] outline-none focus:border-[#c93b6b]"
                  />

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newWishInput}
                      onChange={(e) => setNewWishInput(e.target.value)}
                      placeholder="Add another romantic 23rd anniversary wish..."
                      className="h-9 flex-1 rounded-xl border border-[#f0c5d6] bg-white px-3 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                    />
                    <button
                      type="button"
                      onClick={handleAddWish}
                      className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-3.5 text-xs font-semibold text-white whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add</span>
                    </button>
                  </div>

                  <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                    {specialDraft.anniversaryWishes.map((wish, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="w-6 shrink-0 text-right text-[11px] font-bold text-[#9c657d] tabular-nums">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={wish}
                          onChange={(e) =>
                            setSpecialDraft((prev) => ({
                              ...prev,
                              anniversaryWishes: prev.anniversaryWishes.map(
                                (item, i) => (i === idx ? e.target.value : item),
                              ),
                            }))
                          }
                          aria-label={`Anniversary wish ${idx + 1}`}
                          className="h-8 flex-1 rounded-lg border border-[#f0c5d6] bg-white px-2.5 text-xs text-[#4a2535] outline-none focus:border-[#c93b6b]"
                        />
                        {specialDraft.anniversaryWishes.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => handleRemoveWish(idx)}
                            aria-label={`Delete wish ${idx + 1}`}
                            className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg text-[#9c657d] hover:bg-[#fff0f6] hover:text-[#b8295c]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Preview Popups & Test Notifications */}
                <div className="space-y-2.5 rounded-2xl border border-[#f2d5e3] bg-white p-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#5e2942]">
                    <Sparkles className="h-3.5 w-3.5 text-[#c93b6b]" />
                    <span>Preview Popups &amp; Send Test Notifications</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onPreviewSpecialDay('anniversary', false);
                      }}
                      className="h-8 cursor-pointer rounded-full border border-[#f2c8d8] bg-[#fff8fb] px-3 text-xs font-semibold text-[#b8295c]"
                    >
                      Preview 23rd Popup
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onPreviewSpecialDay('birthday', false);
                      }}
                      className="h-8 cursor-pointer rounded-full border border-[#dec7f7] bg-[#f8f3ff] px-3 text-xs font-semibold text-[#6d28d9]"
                    >
                      Preview Feb 10 Popup
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onPreviewSpecialDay('birthday', true);
                      }}
                      className="h-8 cursor-pointer rounded-full border border-[#dec7f7] bg-[#f8f3ff] px-3 text-xs font-semibold text-[#6d28d9]"
                    >
                      Preview Birthday Celebration
                    </button>
                    <button
                      type="button"
                      disabled={testingPush}
                      onClick={() => void handleAdminTestNotification('test')}
                      className="h-8 cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-3 text-xs font-semibold text-[#7d3655]"
                    >
                      Send Test Notif 🔔
                    </button>
                  </div>
                </div>

                {/* Sent Notifications History (Delete individual or clear all) */}
                <div className="space-y-2.5 rounded-2xl border border-[#f2d5e3] bg-[#fff9fc] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-[#5e2942]">
                      <Bell className="h-3.5 w-3.5 text-[#c93b6b]" />
                      <span>
                        Sent Calendar Notifications ({notifHistory.length})
                      </span>
                    </p>
                    {notifHistory.length > 0 ? (
                      <button
                        type="button"
                        disabled={clearingHistory}
                        onClick={() => void handleClearAllNotifications()}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[#f2c2d6] bg-white px-3 text-[11px] font-semibold text-[#b8295c] hover:bg-[#fff0f6] disabled:opacity-60"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>
                          {clearingHistory ? 'Clearing...' : 'Delete All'}
                        </span>
                      </button>
                    ) : null}
                  </div>

                  {notifHistory.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#ebd0de] bg-white/80 px-3.5 py-3 text-xs text-[#8d5a76]">
                      No sent notifications logged right now. Notifications sent
                      from the Calendar or Admin Panel can be deleted here.
                    </p>
                  ) : (
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {notifHistory.map((entry) => {
                        const formattedDate = (() => {
                          const d = new Date(entry.sentAt);
                          return Number.isNaN(d.getTime())
                            ? entry.sentAt
                            : d.toLocaleString('en-US', {
                                timeZone: 'Asia/Dhaka',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              });
                        })();
                        return (
                          <div
                            key={entry.key}
                            className="flex items-start justify-between gap-3 rounded-xl border border-[#f0d5e2] bg-white p-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    entry.type === 'birthday'
                                      ? 'bg-[#f3e8ff] text-[#6d28d9]'
                                      : entry.type === 'anniversary'
                                        ? 'bg-[#ffe8f1] text-[#b8295c]'
                                        : 'bg-[#fff4e8] text-[#9a5520]'
                                  }`}
                                >
                                  {entry.type === 'birthday'
                                    ? 'Birthday 🎂'
                                    : entry.type === 'anniversary'
                                      ? '23rd 💗'
                                      : 'Test 🔔'}
                                </span>
                                <span className="text-[10px] font-medium text-[#8d5a76] tabular-nums">
                                  {formattedDate}
                                </span>
                              </div>
                              <p className="mt-1 truncate text-xs font-bold text-[#5e2942]">
                                {entry.title}
                              </p>
                              <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#7c485f]">
                                {entry.body}
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={deletingNotifKey === entry.key}
                              onClick={() =>
                                void handleDeleteNotification(entry.key)
                              }
                              aria-label={`Delete notification ${entry.title}`}
                              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#f2c8d8] bg-[#fff8fb] px-2.5 text-[11px] font-semibold text-[#b8295c] hover:bg-[#ffe8f1] disabled:opacity-60"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleSaveSpecialDays()}
                    className="h-10 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-6 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5"
                  >
                    Save Love Days Settings
                  </button>
                </div>
              </div>
            ) : (
              /* Security & Remote Device Controls Tab */
              <div className="space-y-6">
                <form
                  onSubmit={(e) => void handlePinSave(e)}
                  className="space-y-3 rounded-2xl border border-[#f2c8d8] bg-[#fff5f9] p-4"
                >
                  <div>
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#5e2942]">
                      <KeyRound className="h-4 w-4 text-[#c93b6b]" />
                      <span>Change Lock Screen PIN (4 Digits)</span>
                    </h3>
                    <p className="mt-0.5 text-xs text-[#8f5770]">
                      Update the 4-digit PIN used on the lock screen across all devices (default: 7890).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex w-48 items-center">
                      <input
                        type={showPin ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={4}
                        value={pinDraft}
                        onChange={(e) => {
                          setPinDraft(
                            e.target.value.replace(/\D/g, '').slice(0, 4),
                          );
                          setPinMessage(null);
                        }}
                        placeholder="4-digit PIN"
                        aria-label="4-digit app unlock PIN"
                        className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-white pr-16 pl-3.5 text-sm font-semibold tracking-widest text-[#4a2535] tabular-nums outline-none focus:border-[#c93b6b]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPin((p) => !p)}
                        aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                        className="absolute right-1.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#7d3655] hover:bg-[#fff0f6] hover:text-[#b8295c]"
                      >
                        {showPin ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    <button
                      type="submit"
                      className="h-10 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5"
                    >
                      Save New PIN
                    </button>
                  </div>

                  {pinMessage ? (
                    <p
                      className={`text-xs font-medium ${
                        pinMessage.type === 'ok'
                          ? 'text-[#2b7a4b]'
                          : 'text-[#c93b6b]'
                      }`}
                    >
                      {pinMessage.text}
                    </p>
                  ) : null}
                </form>

                <div className="space-y-3 rounded-2xl border border-[#f2c8d8] bg-[#fff7fb] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#5e2942]">
                        <Smartphone className="h-4 w-4 text-[#c93b6b]" />
                        <span>All-Device Remote Control</span>
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#8f5770]">
                        Force every open phone or laptop to clear stale cache and load the latest version — or lock and sign out all other devices immediately.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={refreshingDevices || !isCloudAdmin}
                      onClick={() => void handleForceRefreshAllDevices()}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-4 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5 disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${refreshingDevices ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {refreshingDevices
                          ? 'Refreshing Devices...'
                          : 'Hard Refresh All Other Devices'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={lockingDevices || !isCloudAdmin}
                      onClick={() => void handleForceLockAllDevices()}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#e39db8] bg-white px-4 text-xs font-semibold text-[#b8295c] hover:bg-[#ffeef5] disabled:opacity-50"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>
                        {lockingDevices
                          ? 'Locking Devices...'
                          : 'Lock & Refresh All Other Devices'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleHardRefreshThisDevice}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Hard Refresh This Device</span>
                    </button>
                  </div>

                  {!isCloudAdmin ? (
                    <p className="text-[11px] font-medium text-[#8a4319]">
                      Sign in with the owner account ({BOOTSTRAPPED_ADMIN_EMAIL}) via Google or Email &amp; App Password to enable remote control of other devices.
                    </p>
                  ) : null}

                  {deviceActionMessage ? (
                    <p
                      className={`text-xs font-medium ${
                        deviceActionMessage.type === 'ok'
                          ? 'text-[#2b7a4b]'
                          : 'text-[#c93b6b]'
                      }`}
                    >
                      {deviceActionMessage.text}
                    </p>
                  ) : null}
                </div>

                <form
                  onSubmit={(e) => void handlePasswordChange(e)}
                  className="space-y-3 border-t border-[#f4d6e2] pt-5"
                >
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#5e2942]">
                    <KeyRound className="h-4 w-4 text-[#c93b6b]" />
                    <span>Change Admin Password</span>
                  </h3>

                  <div>
                    <label
                      htmlFor="admin-current-pw"
                      className="mb-1 block text-xs font-medium text-[#7f4e64]"
                    >
                      Current Password
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="admin-current-pw"
                        type={showCurrentPw ? 'text' : 'password'}
                        value={currentPw}
                        onChange={(e) => setCurrentPw(e.target.value)}
                        placeholder="Enter current password"
                        className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] pr-20 pl-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPw((p) => !p)}
                        aria-label={
                          showCurrentPw
                            ? 'Hide current password'
                            : 'Show current password'
                        }
                        className="absolute right-1.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#7d3655] hover:bg-[#fff0f6] hover:text-[#b8295c]"
                      >
                        {showCurrentPw ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            <span>Hide</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            <span>Show</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="admin-new-pw"
                        className="mb-1 block text-xs font-medium text-[#7f4e64]"
                      >
                        New Password
                      </label>
                      <div className="relative flex items-center">
                        <input
                          id="admin-new-pw"
                          type={showNewPw ? 'text' : 'password'}
                          value={newPw}
                          onChange={(e) => setNewPw(e.target.value)}
                          placeholder="Min 6 characters"
                          className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] pr-16 pl-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPw((p) => !p)}
                          aria-label={
                            showNewPw
                              ? 'Hide new password'
                              : 'Show new password'
                          }
                          className="absolute right-1.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#7d3655] hover:bg-[#fff0f6] hover:text-[#b8295c]"
                        >
                          {showNewPw ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="admin-confirm-pw"
                        className="mb-1 block text-xs font-medium text-[#7f4e64]"
                      >
                        Confirm New Password
                      </label>
                      <div className="relative flex items-center">
                        <input
                          id="admin-confirm-pw"
                          type={showConfirmPw ? 'text' : 'password'}
                          value={confirmPw}
                          onChange={(e) => setConfirmPw(e.target.value)}
                          placeholder="Repeat password"
                          className="h-10 w-full rounded-xl border border-[#f0c5d6] bg-[#fff8fb] pr-16 pl-3.5 text-sm text-[#4a2535] outline-none focus:border-[#c93b6b] focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPw((p) => !p)}
                          aria-label={
                            showConfirmPw
                              ? 'Hide confirm password'
                              : 'Show confirm password'
                          }
                          className="absolute right-1.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#7d3655] hover:bg-[#fff0f6] hover:text-[#b8295c]"
                        >
                          {showConfirmPw ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {pwMessage ? (
                    <p
                      className={`text-xs font-medium ${
                        pwMessage.type === 'ok'
                          ? 'text-[#2b7a4b]'
                          : 'text-[#c93b6b]'
                      }`}
                    >
                      {pwMessage.text}
                    </p>
                  ) : null}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="h-9 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-xs font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5"
                    >
                      Update Password
                    </button>
                  </div>
                </form>

              </div>
            )}

            {/* Footer Actions: Exit Admin Mode */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#f4d6e2] pt-4">
              <p className="text-xs text-[#8f5770]">
                Lock Admin mode when done so others can only view &amp; listen.
              </p>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#b8295c] whitespace-nowrap transition-colors hover:border-[#df6798] hover:bg-[#fff3f8]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Lock Admin Mode</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
