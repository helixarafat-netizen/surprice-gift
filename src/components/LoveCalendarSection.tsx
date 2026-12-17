import {useEffect, useMemo, useState} from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Cake,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flower2,
  Grid3X3,
  Heart,
  Lock,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import {
  DHAKA_TIMEZONE,
  getDaysCountForDhakaDate,
  getDaysInMonth,
  getDhakaNow,
  getFirstWeekdayOfMonth,
  getMonthlyAnniversaryWish,
  getMonthSpecialInfo,
  getNextAnniversaryCountdown,
  getNextBirthdayCountdown,
  getRelationshipStats,
  isLeapYear,
  MONTH_NAMES,
  pad2,
  SpecialDaysSettings,
  SpecialDayType,
  WEEKDAY_LABELS,
} from '../utils/loveCalendar';
import {
  clearAllNotificationHistory,
  deleteNotificationHistoryEntry,
  getNotificationHistory,
  getNotificationStatus,
  NOTIF_HISTORY_CHANGED_EVENT,
  NotificationHistoryEntry,
  NotificationStatusInfo,
  requestPermissionAndSubscribe,
  sendTestNotification,
  syncNotificationHistoryFromBackend,
  syncSettingsWithBackend,
  unsubscribePush,
} from '../utils/notificationService';

interface LoveCalendarSectionProps {
  settings: SpecialDaysSettings;
  isAdmin?: boolean;
  onOpenAdminNotifications?: () => void;
  onUpdateSettings: (next: SpecialDaysSettings) => void;
  onOpenSpecialDay: (type: SpecialDayType) => void;
  onOpenBirthdayCelebration: () => void;
  onToast: (message: string) => void;
}

function CountdownTiles({
  days,
  hours,
  minutes,
  seconds,
  accent,
}: {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  accent: 'pink' | 'purple';
}) {
  const units = [
    {label: 'Days', value: String(days)},
    {label: 'Hours', value: pad2(hours)},
    {label: 'Minutes', value: pad2(minutes)},
    {label: 'Seconds', value: pad2(seconds)},
  ];

  return (
    <div className="mt-4 grid grid-cols-4 gap-2 sm:gap-3">
      {units.map((u) => (
        <div
          key={u.label}
          className={`rounded-2xl border px-2 py-3 text-center shadow-sm ${
            accent === 'pink'
              ? 'border-[#f5c4d7] bg-white/90'
              : 'border-[#dfd0f7] bg-white/90'
          }`}
        >
          <div
            className={`font-display text-2xl leading-none font-bold tabular-nums sm:text-3xl ${
              accent === 'pink' ? 'text-[#c93b6b]' : 'text-[#7e3af2]'
            }`}
          >
            {u.value}
          </div>
          <div className="mt-1.5 text-[10px] font-semibold tracking-wider text-[#8d5a76] uppercase sm:text-[11px]">
            {u.label}
          </div>
        </div>
      ))}
    </div>
  );
}

export function LoveCalendarSection({
  settings,
  isAdmin = false,
  onOpenAdminNotifications,
  onUpdateSettings,
  onOpenSpecialDay,
  onOpenBirthdayCelebration,
  onToast,
}: LoveCalendarSectionProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const dhakaNow = useMemo(() => getDhakaNow(nowMs), [nowMs]);

  const [viewMode, setViewMode] = useState<'month' | 'year'>('month');
  const [selectedYear, setSelectedYear] = useState(() => dhakaNow.year);
  const [selectedMonth, setSelectedMonth] = useState(() => dhakaNow.month);
  const [selectedDay, setSelectedDay] = useState<number>(() => dhakaNow.day);

  const [notifStatus, setNotifStatus] = useState<NotificationStatusInfo | null>(
    null,
  );
  const [notifHistory, setNotifHistory] = useState<NotificationHistoryEntry[]>(
    () => getNotificationHistory(),
  );
  const [busyNotif, setBusyNotif] = useState(false);

  // Live 1-second timer for Asia/Dhaka clock and countdowns
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const refreshNotificationStatus = async () => {
    const status = await getNotificationStatus();
    setNotifStatus(status);
    const merged = await syncNotificationHistoryFromBackend();
    setNotifHistory(merged);
  };

  useEffect(() => {
    void refreshNotificationStatus();
    const onHistoryChanged = () => {
      setNotifHistory(getNotificationHistory());
    };
    window.addEventListener(NOTIF_HISTORY_CHANGED_EVENT, onHistoryChanged);
    return () =>
      window.removeEventListener(NOTIF_HISTORY_CHANGED_EVENT, onHistoryChanged);
  }, []);

  const birthdayCountdown = useMemo(
    () => getNextBirthdayCountdown(nowMs),
    [nowMs],
  );
  const anniversaryCountdown = useMemo(
    () => getNextAnniversaryCountdown(nowMs),
    [nowMs],
  );
  const relationshipStats = useMemo(
    () => getRelationshipStats(nowMs),
    [nowMs],
  );

  const selectedMonthKey = `${selectedYear}-${pad2(selectedMonth)}`;
  const selectedMonthWish = useMemo(
    () => getMonthlyAnniversaryWish(selectedMonthKey, settings.anniversaryWishes),
    [selectedMonthKey, settings.anniversaryWishes],
  );

  const selectedDayInfo = useMemo(
    () => getMonthSpecialInfo(selectedYear, selectedMonth, selectedDay),
    [selectedYear, selectedMonth, selectedDay],
  );
  const selectedDayTotalDays = useMemo(
    () => getDaysCountForDhakaDate(selectedYear, selectedMonth, selectedDay),
    [selectedYear, selectedMonth, selectedDay],
  );

  const daysInSelectedMonth = getDaysInMonth(selectedYear, selectedMonth);
  const firstWeekday = getFirstWeekdayOfMonth(selectedYear, selectedMonth);
  const leap = isLeapYear(selectedYear);

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedYear((y) => y - 1);
      setSelectedMonth(12);
    } else {
      setSelectedMonth((m) => m - 1);
    }
    setSelectedDay(23);
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedYear((y) => y + 1);
      setSelectedMonth(1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
    setSelectedDay(23);
  };

  const handleJumpToday = () => {
    const current = getDhakaNow();
    setSelectedYear(current.year);
    setSelectedMonth(current.month);
    setSelectedDay(current.day);
  };

  const handleEnableNotifications = async () => {
    setBusyNotif(true);
    const nextSettings: SpecialDaysSettings = {
      ...settings,
      notificationsEnabled: true,
    };
    onUpdateSettings(nextSettings);
    const result = await requestPermissionAndSubscribe(nextSettings);
    await refreshNotificationStatus();
    setBusyNotif(false);
    onToast(result.message);
  };

  const handleToggleEnabled = async () => {
    setBusyNotif(true);
    const nextEnabled = !settings.notificationsEnabled;
    const nextSettings: SpecialDaysSettings = {
      ...settings,
      notificationsEnabled: nextEnabled,
    };
    onUpdateSettings(nextSettings);

    if (!nextEnabled) {
      await unsubscribePush();
      await syncSettingsWithBackend(nextSettings);
      await refreshNotificationStatus();
      setBusyNotif(false);
      onToast('Special day notifications paused 🔕');
      return;
    }

    if (notifStatus?.permission !== 'granted') {
      const res = await requestPermissionAndSubscribe(nextSettings);
      await refreshNotificationStatus();
      setBusyNotif(false);
      onToast(res.message);
      return;
    }

    await syncSettingsWithBackend(nextSettings);
    await refreshNotificationStatus();
    setBusyNotif(false);
    onToast('Special day notifications enabled 🔔');
  };

  const handleSendTest = async (type: 'birthday' | 'anniversary' | 'test') => {
    setBusyNotif(true);
    const res = await sendTestNotification(type, settings);
    await refreshNotificationStatus();
    setBusyNotif(false);
    onToast(res.message);
  };

  return (
    <div className="space-y-6">
      {/* Romantic Hero Header Card */}
      <section className="relative overflow-hidden rounded-[32px] border border-[#f2c6db] bg-gradient-to-br from-[#ffe5f0] via-[#fff8fb] to-[#f2e8ff] p-6 shadow-[0_20px_50px_rgba(196,84,130,0.14)] sm:p-8">
        <span
          aria-hidden="true"
          className="animate-celebration-float pointer-events-none absolute top-4 right-6 text-2xl opacity-75 select-none"
        >
          🌸
        </span>
        <span
          aria-hidden="true"
          className="animate-beat pointer-events-none absolute right-16 bottom-4 text-xl opacity-80 select-none"
        >
          💗
        </span>
        <span
          aria-hidden="true"
          className="animate-celebration-float pointer-events-none absolute bottom-5 left-6 text-xl opacity-70 select-none"
        >
          ✨
        </span>

        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-[0.18em] text-[#9b4579] uppercase">
              <Heart className="h-3.5 w-3.5 fill-[#e0487e] text-[#e0487e]" />
              <span>Our Special Dates</span>
              <span>·</span>
              <span>{DHAKA_TIMEZONE}</span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#8f2454] sm:text-4xl">
              Love Calendar &amp; Countdowns
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#6b3957]">
              Every <strong className="font-semibold text-[#c93b6b]">23rd</strong> marks our monthly anniversary, and{' '}
              <strong className="font-semibold text-[#7e3af2]">February 10</strong> celebrates Anisha&apos;s Birthday.
            </p>
          </div>

          <div className="glass-touch-card rounded-2xl border border-white/80 bg-white/80 px-4 py-3 text-left shadow-sm backdrop-blur-md lg:text-right">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#9b4579] uppercase lg:justify-end">
              <Clock className="h-3.5 w-3.5 text-[#c93b6b]" />
              <span>Today in Dhaka</span>
            </div>
            <p className="mt-1 text-sm font-bold text-[#5e2942] tabular-nums">
              {dhakaNow.formattedDate}
            </p>
            <p className="text-xs font-semibold text-[#8c4775] tabular-nums">
              {dhakaNow.formattedTime}
            </p>
          </div>
        </div>

        {/* Today's Special Banner if Feb 10 or 23rd */}
        {birthdayCountdown.isToday || anniversaryCountdown.isToday ? (
          <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f2b3cd] bg-gradient-to-r from-[#ffd6e6]/90 via-white/95 to-[#eadcff]/90 p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="animate-beat grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#e74b83] to-[#9b51e0] text-xl text-white shadow-md">
                {birthdayCountdown.isToday ? '🎂' : '💗'}
              </span>
              <div>
                <p className="font-display text-lg font-bold text-[#8f2454]">
                  {birthdayCountdown.isToday
                    ? settings.birthdayTitle
                    : settings.anniversaryTitle}
                </p>
                <p className="text-xs text-[#6e3a59]">
                  {birthdayCountdown.isToday
                    ? 'Today is February 10 — Tap to open Anisha’s full-screen birthday surprise!'
                    : selectedMonthWish}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                birthdayCountdown.isToday
                  ? onOpenBirthdayCelebration()
                  : onOpenSpecialDay('anniversary')
              }
              className="h-10 shrink-0 cursor-pointer rounded-full bg-gradient-to-r from-[#e0487e] to-[#9b51e0] px-5 text-xs font-semibold text-white whitespace-nowrap shadow-md transition-transform hover:-translate-y-0.5"
            >
              {birthdayCountdown.isToday
                ? 'Open Birthday Celebration 🎂'
                : 'Open Anniversary Card 💌'}
            </button>
          </div>
        ) : null}
      </section>

      {/* Relationship Love Counter (Since February 23, 2026) */}
      <section className="rounded-[30px] border border-[#f2c6db] bg-gradient-to-r from-[#fff1f7] via-white to-[#f5eeff] p-5 shadow-[0_14px_38px_rgba(196,84,130,0.1)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f4d7e5] pb-3">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.2em] text-[#b45b81] uppercase">
              <Heart className="animate-beat h-3.5 w-3.5 fill-[#e0487e] text-[#e0487e]" />
              <span>Our Love Journey · Since February 23, 2026</span>
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-[#6a2c48] sm:text-2xl">
              Every Day With You Counts 💗
            </h2>
          </div>
          <span className="text-xs font-semibold text-[#7e3af2] tabular-nums">
            Day #{relationshipStats.dayNumber}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Together So Far */}
          <div className="rounded-2xl border border-[#f4cde0] bg-white/90 p-4 shadow-sm">
            <p className="text-[11px] font-semibold tracking-wider text-[#b45b81] uppercase">
              Together So Far (Until Today)
            </p>
            <div className="mt-2 grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-[#fff3f8] px-2 py-2.5">
                <div className="font-display text-xl font-bold text-[#c93b6b] tabular-nums sm:text-2xl">
                  {relationshipStats.totalDays}
                </div>
                <div className="text-[10px] font-semibold text-[#8d5a76] uppercase">
                  Total Days
                </div>
              </div>
              <div className="rounded-xl bg-[#fff3f8] px-2 py-2.5">
                <div className="font-display text-xl font-bold text-[#c93b6b] tabular-nums sm:text-2xl">
                  {relationshipStats.totalMonths}
                </div>
                <div className="text-[10px] font-semibold text-[#8d5a76] uppercase">
                  Months
                </div>
              </div>
              <div className="rounded-xl bg-[#fff3f8] px-2 py-2.5">
                <div className="font-display text-xl font-bold text-[#c93b6b] tabular-nums sm:text-2xl">
                  {relationshipStats.days}
                </div>
                <div className="text-[10px] font-semibold text-[#8d5a76] uppercase">
                  Extra Days
                </div>
              </div>
              <div className="rounded-xl bg-[#fff3f8] px-2 py-2.5">
                <div className="font-display text-lg font-bold text-[#c93b6b] tabular-nums sm:text-xl">
                  {pad2(relationshipStats.hours)}:{pad2(relationshipStats.minutes)}
                </div>
                <div className="text-[10px] font-semibold text-[#8d5a76] uppercase">
                  Hr : Min
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-xs text-[#73425c] tabular-nums">
              Started February 23, 2026 —{' '}
              <strong>
                {relationshipStats.years > 0
                  ? `${relationshipStats.years} Year${relationshipStats.years === 1 ? '' : 's'}, `
                  : ''}
                {relationshipStats.months}{' '}
                {relationshipStats.months === 1 ? 'Month' : 'Months'},{' '}
                {relationshipStats.days}{' '}
                {relationshipStats.days === 1 ? 'Day' : 'Days'}
              </strong>{' '}
              ({relationshipStats.totalDays} days total).
            </p>
          </div>

          {/* Upcoming 23rd Milestone */}
          <div className="rounded-2xl border border-[#e3cef8] bg-white/90 p-4 shadow-sm">
            <p className="text-[11px] font-semibold tracking-wider text-[#7e3af2] uppercase">
              {relationshipStats.is23rdToday && relationshipStats.today23rd
                ? `Today's Milestone · ${relationshipStats.today23rd.formattedDate}`
                : `On Upcoming 23rd · ${relationshipStats.next23rd.formattedDate}`}
            </p>
            {(() => {
              const milestone =
                relationshipStats.today23rd ?? relationshipStats.next23rd;
              return (
                <>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-[#f7f1ff] px-2 py-2.5">
                      <div className="font-display text-xl font-bold text-[#7e3af2] tabular-nums sm:text-2xl">
                        {milestone.totalDays}
                      </div>
                      <div className="text-[10px] font-semibold text-[#735189] uppercase">
                        Days Total
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#f7f1ff] px-2 py-2.5">
                      <div className="font-display text-xl font-bold text-[#7e3af2] tabular-nums sm:text-2xl">
                        {milestone.totalMonths}
                      </div>
                      <div className="text-[10px] font-semibold text-[#735189] uppercase">
                        Total Months
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#f7f1ff] px-2 py-2.5">
                      <div className="font-display text-xl font-bold text-[#7e3af2] tabular-nums sm:text-2xl">
                        {relationshipStats.is23rdToday
                          ? relationshipStats.next23rd.totalDays
                          : Math.max(0, milestone.totalDays - relationshipStats.totalDays)}
                      </div>
                      <div className="text-[10px] font-semibold text-[#735189] uppercase">
                        {relationshipStats.is23rdToday ? 'Next 23rd' : 'Days Left'}
                      </div>
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs text-[#634182] tabular-nums">
                    {relationshipStats.is23rdToday ? (
                      <>
                        Today completes <strong>{milestone.totalMonths} months</strong> ({milestone.totalDays} days)! Next on{' '}
                        {relationshipStats.next23rd.formattedDate}:{' '}
                        <strong>{relationshipStats.next23rd.totalMonths} months</strong> ({relationshipStats.next23rd.totalDays} days).
                      </>
                    ) : (
                      <>
                        On <strong>{milestone.formattedDate}</strong>, we will complete{' '}
                        <strong>
                          {milestone.years > 0
                            ? `${milestone.years} Year${milestone.years === 1 ? '' : 's'} `
                            : ''}
                          {milestone.remainingMonths > 0 || milestone.years === 0
                            ? `${milestone.remainingMonths} Month${milestone.remainingMonths === 1 ? '' : 's'}`
                            : ''}
                        </strong>{' '}
                        — <strong>{milestone.totalDays} days together</strong>!
                      </>
                    )}
                  </p>
                </>
              );
            })()}
          </div>
        </div>
      </section>

      {/* Dual Live Countdown Section */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* A. Next Monthly Anniversary Countdown */}
        <div className="glass-touch-card relative overflow-hidden rounded-[28px] border border-[#f4c7d9] bg-gradient-to-br from-[#fff0f6] via-white to-[#ffe6f0] p-5 shadow-[0_14px_36px_rgba(201,59,107,0.1)] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.2em] text-[#c93b6b] uppercase">
                <Heart className="animate-beat h-3.5 w-3.5 fill-[#c93b6b]" />
                <span>Next Monthly Anniversary</span>
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-[#6a2c48] sm:text-2xl">
                {anniversaryCountdown.isToday
                  ? 'Happy 23rd Today! 💗'
                  : `${MONTH_NAMES[anniversaryCountdown.targetMonth - 1]} 23, ${anniversaryCountdown.targetYear}`}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onOpenSpecialDay('anniversary')}
              className="shrink-0 cursor-pointer rounded-full border border-[#f2c8d8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#b8295c] whitespace-nowrap shadow-sm hover:border-[#df6798]"
            >
              Preview Wish 💌
            </button>
          </div>

          <CountdownTiles
            days={anniversaryCountdown.days}
            hours={anniversaryCountdown.hours}
            minutes={anniversaryCountdown.minutes}
            seconds={anniversaryCountdown.seconds}
            accent="pink"
          />

          <p className="mt-3 text-xs text-[#8b556e] tabular-nums">
            Started Feb 23, 2026 ·{' '}
            {(relationshipStats.today23rd ?? relationshipStats.next23rd).formattedDate}{' '}
            will be{' '}
            <strong className="font-semibold text-[#b8295c]">
              {(relationshipStats.today23rd ?? relationshipStats.next23rd).totalMonths}{' '}
              months ({(relationshipStats.today23rd ?? relationshipStats.next23rd).totalDays} days)
            </strong>
            .
          </p>
        </div>

        {/* B. Anisha's Birthday Countdown */}
        <div className="glass-touch-card relative overflow-hidden rounded-[28px] border border-[#e3cef8] bg-gradient-to-br from-[#f8f1ff] via-white to-[#ffe9f3] p-5 shadow-[0_14px_36px_rgba(126,58,242,0.1)] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.2em] text-[#7e3af2] uppercase">
                <Cake className="h-3.5 w-3.5" />
                <span>Anisha&apos;s Birthday</span>
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-[#52236b] sm:text-2xl">
                {birthdayCountdown.isToday
                  ? 'Happy Birthday Today! 🎂'
                  : `February 10, ${birthdayCountdown.targetYear}`}
              </h2>
            </div>

            <button
              type="button"
              onClick={onOpenBirthdayCelebration}
              className="shrink-0 cursor-pointer rounded-full border border-[#dfc5fa] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#7e3af2] whitespace-nowrap shadow-sm hover:border-[#b589f6]"
            >
              Birthday Preview 🎂
            </button>
          </div>

          <CountdownTiles
            days={birthdayCountdown.days}
            hours={birthdayCountdown.hours}
            minutes={birthdayCountdown.minutes}
            seconds={birthdayCountdown.seconds}
            accent="purple"
          />

          <p className="mt-3 text-xs text-[#735189]">
            Celebrated every February 10 in Asia/Dhaka time — with confetti, music &amp; a birthday surprise.
          </p>
        </div>
      </section>

      {/* Main Love Calendar */}
      <section className="rounded-[32px] border border-[#f2c8dc] bg-white/95 p-5 shadow-[0_18px_46px_rgba(184,72,117,0.11)] sm:p-7">
        {/* Calendar Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f5dce7] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold whitespace-nowrap ${
                viewMode === 'month'
                  ? 'glass-menu-btn-active'
                  : 'border-[#f0c7d9] bg-[#fff8fb] text-[#7d3655] hover:text-[#b8295c]'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>Month View</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('year')}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold whitespace-nowrap ${
                viewMode === 'year'
                  ? 'glass-menu-btn-active'
                  : 'border-[#f0c7d9] bg-[#fff8fb] text-[#7d3655] hover:text-[#b8295c]'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
              <span>All 12 Months</span>
            </button>
            <button
              type="button"
              onClick={handleJumpToday}
              className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full border border-[#e3cef8] bg-[#f9f3ff] px-3.5 text-xs font-semibold text-[#6b34a6] whitespace-nowrap hover:border-[#b995f5]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Today</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {viewMode === 'month' ? (
              <>
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Previous month"
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-[#fff8fb] text-[#7d3655] hover:text-[#b8295c]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="min-w-[148px] text-center font-display text-lg font-bold text-[#6a2c48] tabular-nums sm:text-xl">
                  {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
                </div>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Next month"
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-[#fff8fb] text-[#7d3655] hover:text-[#b8295c]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedYear((y) => y - 1)}
                  aria-label="Previous year"
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-[#fff8fb] text-[#7d3655] hover:text-[#b8295c]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="min-w-[96px] text-center font-display text-xl font-bold text-[#6a2c48] tabular-nums">
                  {selectedYear} {leap ? '· Leap' : ''}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedYear((y) => y + 1)}
                  aria-label="Next year"
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-[#f2c8d8] bg-[#fff8fb] text-[#7d3655] hover:text-[#b8295c]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Legend */}
        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs font-medium text-[#7c4864]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full bg-gradient-to-r from-[#ee4f87] to-[#c93b6b] shadow-[0_0_8px_rgba(238,79,135,0.6)]" />
            <span>23rd · Monthly Anniversary 💗</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full bg-gradient-to-r from-[#9b51e0] to-[#ec4899] shadow-[0_0_8px_rgba(155,81,224,0.5)]" />
            <span>Feb 10 · Anisha&apos;s Birthday 🎂</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border-2 border-[#7e3af2] bg-[#f3e8ff]" />
            <span>Today ({dhakaNow.dateKey})</span>
          </span>
        </div>

        {viewMode === 'month' ? (
          /* Single Month Detailed Calendar */
          <div className="mt-5">
            <div className="grid grid-cols-7 gap-1.5 text-center sm:gap-2.5">
              {WEEKDAY_LABELS.map((dayName) => (
                <div
                  key={dayName}
                  className="py-2 text-[11px] font-bold tracking-wider text-[#9d5979] uppercase sm:text-xs"
                >
                  {dayName}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1.5 sm:gap-2.5">
              {Array.from({length: firstWeekday}).map((_, idx) => (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[62px] rounded-2xl bg-[#fff8fb]/50 sm:min-h-[88px]"
                />
              ))}

              {Array.from({length: daysInSelectedMonth}, (_, idx) => idx + 1).map(
                (dayNum) => {
                  const info = getMonthSpecialInfo(
                    selectedYear,
                    selectedMonth,
                    dayNum,
                  );
                  const isToday =
                    selectedYear === dhakaNow.year &&
                    selectedMonth === dhakaNow.month &&
                    dayNum === dhakaNow.day;
                  const isSelected = selectedDay === dayNum;

                  let cellClasses =
                    'border-[#f5dce7] bg-[#fffbfd] text-[#5e2942] hover:border-[#e698ba] hover:bg-[#fff3f8]';
                  if (info.isBirthday) {
                    cellClasses =
                      'border-[#d59bf8] bg-gradient-to-br from-[#ffe2f0] via-[#f5e7ff] to-[#ffe9f6] text-[#6d1b64] shadow-[0_6px_18px_rgba(155,81,224,0.2)]';
                  } else if (info.isMonthlyAnniversary) {
                    cellClasses =
                      'border-[#f295b7] bg-gradient-to-br from-[#ffdbe9] via-[#fff2f7] to-[#ffe7f0] text-[#9b2152] shadow-[0_6px_18px_rgba(224,72,126,0.2)]';
                  }

                  return (
                    <button
                      key={dayNum}
                      type="button"
                      onClick={() => setSelectedDay(dayNum)}
                      className={`group relative flex min-h-[64px] cursor-pointer flex-col items-start justify-between rounded-2xl border p-1.5 text-left transition-all sm:min-h-[92px] sm:p-2.5 ${cellClasses} ${
                        isToday ? 'ring-2 ring-[#7e3af2] ring-offset-1' : ''
                      } ${
                        isSelected && !isToday
                          ? 'ring-2 ring-[#c93b6b]/55'
                          : ''
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="text-xs font-bold tabular-nums sm:text-sm">
                          {dayNum}
                        </span>

                        {info.isBirthday ? (
                          <span className="animate-beat text-sm sm:text-base" title="Anisha's Birthday">
                            🎂
                          </span>
                        ) : info.isMonthlyAnniversary ? (
                          <Heart className="animate-beat h-3.5 w-3.5 fill-[#e0487e] text-[#e0487e] drop-shadow-[0_0_6px_rgba(224,72,126,0.6)] sm:h-4 sm:w-4" />
                        ) : isToday ? (
                          <Star className="h-3 w-3 fill-[#7e3af2] text-[#7e3af2]" />
                        ) : null}
                      </div>

                      {info.label ? (
                        <span
                          className={`mt-1 line-clamp-2 w-full text-[9px] leading-tight font-bold sm:text-[11px] ${
                            info.isBirthday ? 'text-[#7e22ce]' : 'text-[#b8295c]'
                          }`}
                        >
                          {info.label}
                        </span>
                      ) : isToday ? (
                        <span className="mt-1 text-[9px] font-bold text-[#7e3af2] sm:text-[11px]">
                          Today
                        </span>
                      ) : null}
                    </button>
                  );
                },
              )}
            </div>

            {/* Selected Day Details Card */}
            <div className="mt-5 rounded-2xl border border-[#f2cde0] bg-gradient-to-r from-[#fff6fa] via-white to-[#f8f2ff] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.2em] text-[#a04c7e] uppercase tabular-nums">
                    {MONTH_NAMES[selectedMonth - 1]} {selectedDay}, {selectedYear}
                    {selectedDayTotalDays !== null
                      ? ` · Day #${selectedDayTotalDays + 1} (${selectedDayTotalDays} days from Feb 23, 2026)`
                      : ''}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-bold text-[#6a2c48] sm:text-xl">
                    {selectedDayInfo.isBirthday
                      ? settings.birthdayTitle
                      : selectedDayInfo.isMonthlyAnniversary
                        ? selectedDayInfo.milestone &&
                          !selectedDayInfo.milestone.isBeforeStart
                          ? selectedDayInfo.milestone.isStartDay
                            ? 'Relationship Start Day · Feb 23, 2026 💗'
                            : `${selectedDayInfo.milestone.totalMonths} Month${selectedDayInfo.milestone.totalMonths === 1 ? '' : 's'} Anniversary · ${selectedDayInfo.milestone.totalDays} Days Together 💗`
                          : `${selectedDayInfo.label} 💗`
                        : 'A Sweet Day Together'}
                  </h3>
                  <p className="mt-1 text-sm text-[#73425c]">
                    {selectedDayInfo.isBirthday
                      ? settings.birthdayMessage
                      : selectedDayInfo.isMonthlyAnniversary
                        ? selectedMonthWish
                        : 'Every ordinary day beside you feels magical. Tap the 23rd or February 10 for our special celebrations!'}
                  </p>
                </div>

                {selectedDayInfo.isBirthday ? (
                  <button
                    type="button"
                    onClick={onOpenBirthdayCelebration}
                    className="h-10 shrink-0 cursor-pointer rounded-full bg-gradient-to-r from-[#9b51e0] to-[#e0487e] px-5 text-xs font-semibold text-white whitespace-nowrap shadow-md"
                  >
                    Open Birthday Surprise 🎂
                  </button>
                ) : selectedDayInfo.isMonthlyAnniversary ? (
                  <button
                    type="button"
                    onClick={() => onOpenSpecialDay('anniversary')}
                    className="h-10 shrink-0 cursor-pointer rounded-full bg-gradient-to-r from-[#df5382] to-[#c93b6b] px-5 text-xs font-semibold text-white whitespace-nowrap shadow-md"
                  >
                    View Anniversary Popup 💌
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          /* All 12 Months Romantic Overview */
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MONTH_NAMES.map((monthName, monthIndex) => {
              const m = monthIndex + 1;
              const daysCount = getDaysInMonth(selectedYear, m);
              const startDay = getFirstWeekdayOfMonth(selectedYear, m);
              const isCurrentMonth =
                selectedYear === dhakaNow.year && m === dhakaNow.month;

              return (
                <div
                  key={monthName}
                  className={`rounded-2xl border p-4 transition-all ${
                    isCurrentMonth
                      ? 'border-[#c984e8] bg-gradient-to-br from-[#fff5fa] to-[#f8f0ff] shadow-md'
                      : 'border-[#f4d7e5] bg-[#fffbfd]'
                  }`}
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMonth(m);
                        setSelectedDay(m === 2 ? 10 : 23);
                        setViewMode('month');
                      }}
                      className="cursor-pointer font-display text-base font-bold text-[#7c2652] hover:text-[#c93b6b]"
                    >
                      {monthName}
                    </button>
                    <span className="text-[11px] font-semibold text-[#9a5c7e]">
                      {m === 2 ? 'Feb 10 🎂 · 23rd 💗' : '23rd 💗'}
                    </span>
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#ad7792]">
                    {WEEKDAY_LABELS.map((w) => (
                      <div key={w}>{w.slice(0, 1)}</div>
                    ))}
                  </div>

                  <div className="mt-1 grid grid-cols-7 gap-1 text-center text-xs tabular-nums">
                    {Array.from({length: startDay}).map((_, i) => (
                      <div key={`e-${i}`} />
                    ))}
                    {Array.from({length: daysCount}, (_, i) => i + 1).map((d) => {
                      const sp = getMonthSpecialInfo(selectedYear, m, d);
                      const isTodayCell =
                        selectedYear === dhakaNow.year &&
                        m === dhakaNow.month &&
                        d === dhakaNow.day;

                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            setSelectedMonth(m);
                            setSelectedDay(d);
                            setViewMode('month');
                          }}
                          title={sp.label ?? undefined}
                          className={`grid h-7 w-full cursor-pointer place-items-center rounded-lg text-[11px] font-semibold transition-colors ${
                            sp.isBirthday
                              ? 'bg-gradient-to-br from-[#9b51e0] to-[#e0487e] text-white shadow-sm'
                              : sp.isMonthlyAnniversary
                                ? 'bg-[#ffe0ec] font-bold text-[#b8295c] ring-1 ring-[#f28eb5]'
                                : isTodayCell
                                  ? 'bg-[#f3e8ff] font-bold text-[#7e3af2] ring-1 ring-[#7e3af2]'
                                  : 'text-[#6a3b52] hover:bg-[#fff0f6]'
                          }`}
                        >
                          {sp.isBirthday ? '🎂' : sp.isMonthlyAnniversary ? '💗' : d}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Notification System & Web Push Settings */}
      <section className="rounded-[32px] border border-[#e7cff5] bg-gradient-to-br from-[#fff7fb] via-white to-[#f6efff] p-5 shadow-[0_16px_42px_rgba(126,58,242,0.09)] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.2em] text-[#8d429f] uppercase">
              <BellRing className="h-3.5 w-3.5" />
              <span>Special Day Notifications</span>
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#5e2948]">
              Never Miss February 10 or the 23rd 🔔
            </h2>
            <p className="mt-1 text-sm text-[#734563]">
              Scheduled in <strong className="font-semibold">Asia/Dhaka</strong> at{' '}
              <strong className="font-semibold tabular-nums">
                {settings.notificationTime}
              </strong>{' '}
              with duplicate prevention so each special day notifies cleanly once.
            </p>
          </div>

          <button
            type="button"
            disabled={busyNotif}
            onClick={() => void handleToggleEnabled()}
            className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-xs font-semibold whitespace-nowrap ${
              settings.notificationsEnabled
                ? 'border-[#e7b2cb] bg-white text-[#b8295c]'
                : 'border-[#ddd6fe] bg-[#f8f5ff] text-[#6d28d9]'
            }`}
          >
            {settings.notificationsEnabled ? (
              <>
                <Bell className="h-4 w-4 text-[#c93b6b]" />
                <span>Notifications On</span>
              </>
            ) : (
              <>
                <BellOff className="h-4 w-4 text-[#7e3af2]" />
                <span>Notifications Paused</span>
              </>
            )}
          </button>
        </div>

        {/* Status Grid */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#f2d6e4] bg-white/90 p-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#9c657d] uppercase">
              Browser Permission
            </p>
            <p className="mt-1 text-sm font-bold text-[#5e2942]">
              {notifStatus?.permission === 'granted'
                ? 'Allowed ✅'
                : notifStatus?.permission === 'denied'
                  ? 'Blocked in Browser ⚠️'
                  : notifStatus?.permission === 'unsupported'
                    ? 'Not Supported'
                    : 'Not Enabled Yet'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#e7d6f8] bg-white/90 p-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#8455a1] uppercase">
              Closed-Browser Push
            </p>
            <p className="mt-1 text-sm font-bold text-[#52236b]">
              {notifStatus?.isSubscribedToPush && notifStatus?.backendPushAvailable
                ? 'Subscribed via Web Push 🚀'
                : notifStatus?.backendPushAvailable
                  ? 'Ready — Tap Enable 🔔'
                  : 'Open-App Mode Only'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#f2d6e4] bg-white/90 p-4">
            <p className="text-[11px] font-semibold tracking-wider text-[#9c657d] uppercase">
              Duplicate Protection
            </p>
            <p className="mt-1 text-sm font-bold text-[#5e2942] tabular-nums">
              {notifHistory.length} reminder{notifHistory.length === 1 ? '' : 's'} logged
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          {notifStatus?.permission !== 'granted' ||
          (notifStatus?.backendPushAvailable && !notifStatus?.isSubscribedToPush) ? (
            <button
              type="button"
              disabled={busyNotif}
              onClick={() => void handleEnableNotifications()}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#e0487e] to-[#9b51e0] px-5 text-xs font-semibold text-white whitespace-nowrap shadow-md"
            >
              <BellRing className="h-4 w-4" />
              <span>Enable Browser &amp; Push Notifications</span>
            </button>
          ) : null}

          <button
            type="button"
            disabled={busyNotif}
            onClick={() => void handleSendTest('test')}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#7d3655] whitespace-nowrap hover:border-[#df6798] hover:text-[#b8295c]"
          >
            <Flower2 className="h-3.5 w-3.5 text-[#c93b6b]" />
            <span>Send Test Notification</span>
          </button>

          <button
            type="button"
            disabled={busyNotif}
            onClick={() => void handleSendTest('anniversary')}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#f2c8d8] bg-white px-4 text-xs font-semibold text-[#7d3655] whitespace-nowrap hover:border-[#df6798] hover:text-[#b8295c]"
          >
            <Heart className="h-3.5 w-3.5 text-[#e0487e]" />
            <span>Test 23rd Notif</span>
          </button>

          <button
            type="button"
            disabled={busyNotif}
            onClick={() => void handleSendTest('birthday')}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#e3cef8] bg-white px-4 text-xs font-semibold text-[#6b34a6] whitespace-nowrap hover:border-[#b995f5]"
          >
            <Cake className="h-3.5 w-3.5 text-[#7e3af2]" />
            <span>Test Feb 10 Notif</span>
          </button>
        </div>

        <p className="mt-4 flex items-start gap-2 rounded-2xl border border-[#f3dce7] bg-[#fff9fc] p-3.5 text-xs leading-relaxed text-[#7c4a64]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#c93b6b]" />
          <span>
            {notifStatus?.backendPushAvailable
              ? 'Real Web Push (VAPID) server is active: when you subscribe above, notifications can arrive even while this tab or browser is closed. Note: if browser notifications are unavailable on a device, opening the app still displays your romantic popup automatically.'
              : 'Static hosting fallback active: browser notifications while the browser is completely closed require the Express Web Push server (server.ts). Whenever you open the app on February 10 or the 23rd, your animated celebration and popup appear automatically.'}
          </span>
        </p>

        {notifHistory.length > 0 ? (
          <div className="mt-4 space-y-2.5 border-t border-[#f3dce7] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#6a2c48]">
                Recent Sent Notifications ({notifHistory.length})
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin ? (
                  <button
                    type="button"
                    disabled={busyNotif}
                    onClick={async () => {
                      setBusyNotif(true);
                      await clearAllNotificationHistory();
                      setNotifHistory([]);
                      setBusyNotif(false);
                      onToast('All sent notifications deleted 🗑️');
                    }}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[#f2c2d6] bg-white px-2.5 text-[11px] font-semibold text-[#b8295c] hover:bg-[#fff0f6]"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Delete All</span>
                  </button>
                ) : null}
                {onOpenAdminNotifications ? (
                  <button
                    type="button"
                    onClick={onOpenAdminNotifications}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[#ebd0de] bg-white px-2.5 text-[11px] font-semibold text-[#7d3655] hover:border-[#df6798] hover:text-[#b8295c]"
                  >
                    {!isAdmin ? <Lock className="h-3 w-3" /> : null}
                    <span>Admin Panel → Delete</span>
                  </button>
                ) : null}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {notifHistory.slice(0, 8).map((entry) => (
                <div
                  key={entry.key}
                  className="flex items-start justify-between gap-2.5 rounded-xl border border-[#f3dce7] bg-white px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 font-semibold text-[#8f2454]">
                      <span className="truncate">{entry.title}</span>
                      <span className="shrink-0 text-[10px] text-[#9c657d] tabular-nums">
                        {entry.type === 'test' ? 'Test 🔔' : entry.key}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-1 text-[#73425c]">
                      {entry.body}
                    </p>
                  </div>
                  {isAdmin ? (
                    <button
                      type="button"
                      disabled={busyNotif}
                      onClick={async () => {
                        setBusyNotif(true);
                        const next = await deleteNotificationHistoryEntry(
                          entry.key,
                        );
                        setNotifHistory(next);
                        setBusyNotif(false);
                        onToast('Notification deleted 🗑️');
                      }}
                      aria-label={`Delete ${entry.title}`}
                      className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg border border-[#f2c8d8] bg-[#fff8fb] text-[#b8295c] hover:bg-[#ffe8f1]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
