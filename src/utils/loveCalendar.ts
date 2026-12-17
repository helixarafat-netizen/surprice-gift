export const DHAKA_TIMEZONE = 'Asia/Dhaka';
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000; // Asia/Dhaka is UTC+06:00 (no DST)

export interface DhakaDateTime {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  second: number; // 0-59
  dateKey: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  formattedDate: string;
  formattedTime: string;
}

export const RELATIONSHIP_START_YEAR = 2026;
export const RELATIONSHIP_START_MONTH = 2; // February
export const RELATIONSHIP_START_DAY = 23;

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
  targetYear: number;
  targetMonth: number;
  targetDay: number;
  isToday: boolean;
}

export interface TwentyThirdMilestone {
  year: number;
  month: number;
  day: 23;
  formattedDate: string;
  totalMonths: number;
  years: number;
  remainingMonths: number;
  totalDays: number;
  isBeforeStart: boolean;
  isStartDay: boolean;
  shortLabel: string;
}

export interface RelationshipStats {
  started: boolean;
  totalDays: number;
  dayNumber: number;
  hours: number;
  minutes: number;
  seconds: number;
  years: number;
  months: number;
  days: number;
  totalMonths: number;
  is23rdToday: boolean;
  next23rd: TwentyThirdMilestone;
  today23rd: TwentyThirdMilestone | null;
}

export type SpecialDayType = 'birthday' | 'anniversary';

export interface SpecialDaysSettings {
  birthdayTitle: string;
  birthdayMessage: string;
  anniversaryTitle: string;
  anniversaryWishes: string[];
  notificationsEnabled: boolean;
  notificationTime: string; // HH:MM in Asia/Dhaka
}

const SETTINGS_KEY = 'sweetheartSpecialDaysSettings_v1';
const MONTHLY_WISH_MAP_KEY = 'sweetheartMonthlyWishMap_v1';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const DEFAULT_BIRTHDAY_MESSAGE =
  'Happy Birthday to the brightest light in my life, my sweet Anisha! May every dream in your heart bloom into reality, and may we celebrate a lifetime of birthdays side by side. You are endlessly loved today and always. 🎂💗✨';

export const DEFAULT_ANNIVERSARY_WISHES: string[] = [
  'Happy Anniversary, My Love! ❤️',
  'Another month, another beautiful memory with you. 💗',
  'You are my favorite person forever. 🥰',
  'Every 23rd reminds me how lucky I am to have you. 💕',
  'Forever starts with you, my Anisha. 💍',
  'Every single month with you feels sweeter than the last. 🌸',
  'My heart still skips a beat every time I see your smile. 💓',
  'Thank you for turning ordinary days into my favorite love story. ✨',
  'With every passing 23rd, I fall even deeper in love with you. 💞',
  'You are my safe place, my happiness, and my whole heart. 🏡💗',
  'No distance or time could ever dim how much I adore you. 🌙✨',
  'Holding your hand in spirit today and always, my Pakhi. 🕊️💕',
  'Another chapter of laughter, warmth, and endless love together. 📖❤️',
  'If I had to choose all over again, I would still choose you every time. 🌹',
  'You make life softer, brighter, and infinitely more magical. 🦋💗',
  'Happy 23rd, my sweetheart — every moment with you is a blessing. 🎀',
  'My favorite view in the entire world will always be your happy face. 😊💖',
  'Cheers to all the sweet memories we made and all the ones waiting for us. 🥂💕',
  'You are the wish my heart keeps making every single night. 🌟❤️',
  'Every month beside you feels like home, warmth, and pure magic. 🔥💗',
  'I love your laugh, your kindness, and the way you light up my soul. 🌷',
  'Happy monthly anniversary to the queen of my heart, my Anisha! 👑💖',
  'Today we celebrate us — one more month of love that keeps growing. 🌱💞',
  'Even on quiet days, just knowing you are mine makes everything glow. ✨💗',
  'You are my forever favorite notification, thought, and heartbeat. 💌❤️',
  'Thank you for loving me in the sweetest, gentlest way imaginable. 🧸💕',
  'Every 23rd is marked with a pink heart because you own every beat of mine. 💗',
  'My love for you grows stronger with every sunrise we share. 🌅💖',
  'You deserve all the flowers, stars, and happiness in the universe. 🌸🌟',
  'Here is to a thousand more 23rds filled with hugs, smiles, and love. 🤗❤️',
  'Nothing compares to the peace I feel when I hear your voice. 🎶💗',
  'Forever yours, today on our 23rd and every single day after. 💍✨',
];

export const DEFAULT_SPECIAL_DAYS_SETTINGS: SpecialDaysSettings = {
  birthdayTitle: 'HAPPY BIRTHDAY ANISHA 🎂❤️',
  birthdayMessage: DEFAULT_BIRTHDAY_MESSAGE,
  anniversaryTitle: 'Happy Anniversary, My Love! 💗',
  anniversaryWishes: DEFAULT_ANNIVERSARY_WISHES,
  notificationsEnabled: true,
  notificationTime: '09:00',
};

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, month1to12: number): number {
  if (month1to12 === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  if ([4, 6, 9, 11].includes(month1to12)) {
    return 30;
  }
  return 31;
}

export function getFirstWeekdayOfMonth(year: number, month1to12: number): number {
  return new Date(Date.UTC(year, month1to12 - 1, 1)).getUTCDay();
}

export function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function dhakaWallClockToUtcMs(
  year: number,
  month1to12: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): number {
  return Date.UTC(year, month1to12 - 1, day, hour, minute, second) - DHAKA_OFFSET_MS;
}

const dhakaPartsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: DHAKA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const dhakaDateLabelFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: DHAKA_TIMEZONE,
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const dhakaTimeLabelFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: DHAKA_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

export function getDhakaNow(nowMs: number = Date.now()): DhakaDateTime {
  const date = new Date(nowMs);
  const parts = dhakaPartsFormatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((p) => p.type === type)?.value ?? '0';
    return Number.parseInt(found, 10) || 0;
  };

  const year = lookup('year');
  const month = lookup('month');
  const day = lookup('day');
  const rawHour = lookup('hour');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = lookup('minute');
  const second = lookup('second');

  const dateKey = `${year}-${pad2(month)}-${pad2(day)}`;
  const monthKey = `${year}-${pad2(month)}`;

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateKey,
    monthKey,
    formattedDate: dhakaDateLabelFormatter.format(date),
    formattedTime: dhakaTimeLabelFormatter.format(date),
  };
}

export function getTodaySpecialDay(nowMs: number = Date.now()): SpecialDayType | null {
  const now = getDhakaNow(nowMs);
  if (now.month === 2 && now.day === 10) {
    return 'birthday';
  }
  if (now.day === 23) {
    return 'anniversary';
  }
  return null;
}

function diffMsToCountdownParts(
  targetUtcMs: number,
  nowMs: number,
  targetYear: number,
  targetMonth: number,
  targetDay: number,
  isToday: boolean,
): CountdownParts {
  const totalMs = Math.max(0, targetUtcMs - nowMs);
  const totalSeconds = Math.floor(totalMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    days,
    hours,
    minutes,
    seconds,
    totalMs,
    targetYear,
    targetMonth,
    targetDay,
    isToday,
  };
}

export function getNextBirthdayCountdown(nowMs: number = Date.now()): CountdownParts {
  const now = getDhakaNow(nowMs);
  const isToday = now.month === 2 && now.day === 10;

  if (isToday) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalMs: 0,
      targetYear: now.year,
      targetMonth: 2,
      targetDay: 10,
      isToday: true,
    };
  }

  const targetYear =
    now.month < 2 || (now.month === 2 && now.day < 10) ? now.year : now.year + 1;
  const targetUtcMs = dhakaWallClockToUtcMs(targetYear, 2, 10, 0, 0, 0);
  return diffMsToCountdownParts(targetUtcMs, nowMs, targetYear, 2, 10, false);
}

export function getNextAnniversaryCountdown(nowMs: number = Date.now()): CountdownParts {
  const now = getDhakaNow(nowMs);
  const isToday = now.day === 23;

  if (isToday) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalMs: 0,
      targetYear: now.year,
      targetMonth: now.month,
      targetDay: 23,
      isToday: true,
    };
  }

  let targetYear = now.year;
  let targetMonth = now.month;
  if (now.day > 23) {
    if (now.month === 12) {
      targetYear += 1;
      targetMonth = 1;
    } else {
      targetMonth += 1;
    }
  }

  const targetUtcMs = dhakaWallClockToUtcMs(targetYear, targetMonth, 23, 0, 0, 0);
  return diffMsToCountdownParts(targetUtcMs, nowMs, targetYear, targetMonth, 23, false);
}

export function getMilestoneFor23rd(
  year: number,
  month1to12: number,
): TwentyThirdMilestone {
  const startUtcMs = dhakaWallClockToUtcMs(
    RELATIONSHIP_START_YEAR,
    RELATIONSHIP_START_MONTH,
    RELATIONSHIP_START_DAY,
    0,
    0,
    0,
  );
  const targetUtcMs = dhakaWallClockToUtcMs(year, month1to12, 23, 0, 0, 0);
  const totalMonths =
    (year - RELATIONSHIP_START_YEAR) * 12 +
    (month1to12 - RELATIONSHIP_START_MONTH);
  const isBeforeStart = totalMonths < 0;
  const isStartDay = totalMonths === 0;
  const safeMonths = Math.max(0, totalMonths);
  const years = Math.floor(safeMonths / 12);
  const remainingMonths = safeMonths % 12;
  const totalDays = isBeforeStart
    ? 0
    : Math.max(0, Math.round((targetUtcMs - startUtcMs) / 86_400_000));

  let shortLabel = 'Monthly Anniversary';
  if (isStartDay) {
    shortLabel = 'Our Start Day 💗';
  } else if (!isBeforeStart) {
    if (years > 0 && remainingMonths === 0) {
      shortLabel = `${years} ${years === 1 ? 'Year' : 'Years'} (${totalDays}d)`;
    } else {
      shortLabel = `${safeMonths} ${safeMonths === 1 ? 'Month' : 'Months'} (${totalDays}d)`;
    }
  }

  return {
    year,
    month: month1to12,
    day: 23,
    formattedDate: `${MONTH_NAMES[month1to12 - 1]} 23, ${year}`,
    totalMonths: safeMonths,
    years,
    remainingMonths,
    totalDays,
    isBeforeStart,
    isStartDay,
    shortLabel,
  };
}

export function getDaysCountForDhakaDate(
  year: number,
  month1to12: number,
  day: number,
): number | null {
  const startUtcMs = dhakaWallClockToUtcMs(
    RELATIONSHIP_START_YEAR,
    RELATIONSHIP_START_MONTH,
    RELATIONSHIP_START_DAY,
    0,
    0,
    0,
  );
  const dateUtcMs = dhakaWallClockToUtcMs(year, month1to12, day, 0, 0, 0);
  if (dateUtcMs < startUtcMs) return null;
  return Math.round((dateUtcMs - startUtcMs) / 86_400_000);
}

export function getRelationshipStats(
  nowMs: number = Date.now(),
): RelationshipStats {
  const now = getDhakaNow(nowMs);
  const startUtcMs = dhakaWallClockToUtcMs(
    RELATIONSHIP_START_YEAR,
    RELATIONSHIP_START_MONTH,
    RELATIONSHIP_START_DAY,
    0,
    0,
    0,
  );
  const todayMidnightMs = dhakaWallClockToUtcMs(
    now.year,
    now.month,
    now.day,
    0,
    0,
    0,
  );

  const started = todayMidnightMs >= startUtcMs;
  const totalDays = started
    ? Math.max(0, Math.round((todayMidnightMs - startUtcMs) / 86_400_000))
    : 0;

  let rawMonths =
    (now.year - RELATIONSHIP_START_YEAR) * 12 +
    (now.month - RELATIONSHIP_START_MONTH);
  let days = now.day - RELATIONSHIP_START_DAY;

  if (!started) {
    rawMonths = 0;
    days = 0;
  } else if (days < 0) {
    rawMonths -= 1;
    const prevMonth = now.month === 1 ? 12 : now.month - 1;
    const prevYear = now.month === 1 ? now.year - 1 : now.year;
    days = getDaysInMonth(prevYear, prevMonth) - RELATIONSHIP_START_DAY + now.day;
  }

  const safeMonths = Math.max(0, rawMonths);
  const years = Math.floor(safeMonths / 12);
  const months = safeMonths % 12;

  const is23rdToday = now.day === 23 && started;
  const today23rd = is23rdToday ? getMilestoneFor23rd(now.year, now.month) : null;

  // Next upcoming 23rd (if today is 23rd, compute next month's 23rd so user sees what's coming next)
  let nextYear = now.year;
  let nextMonth = now.month;
  if (!started) {
    nextYear = RELATIONSHIP_START_YEAR;
    nextMonth = RELATIONSHIP_START_MONTH;
  } else if (now.day >= 23) {
    if (now.month === 12) {
      nextYear += 1;
      nextMonth = 1;
    } else {
      nextMonth += 1;
    }
  }

  return {
    started,
    totalDays,
    dayNumber: started ? totalDays + 1 : 0,
    hours: started ? now.hour : 0,
    minutes: started ? now.minute : 0,
    seconds: started ? now.second : 0,
    years,
    months,
    days,
    totalMonths: safeMonths,
    is23rdToday,
    next23rd: getMilestoneFor23rd(nextYear, nextMonth),
    today23rd,
  };
}

export function getSpecialDaysSettings(): SpecialDaysSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SpecialDaysSettings>;
      const wishes =
        Array.isArray(parsed.anniversaryWishes) && parsed.anniversaryWishes.length > 0
          ? parsed.anniversaryWishes.map((w) => String(w).trim()).filter(Boolean)
          : [...DEFAULT_ANNIVERSARY_WISHES];

      return {
        birthdayTitle:
          parsed.birthdayTitle?.trim() || DEFAULT_SPECIAL_DAYS_SETTINGS.birthdayTitle,
        birthdayMessage:
          parsed.birthdayMessage?.trim() || DEFAULT_SPECIAL_DAYS_SETTINGS.birthdayMessage,
        anniversaryTitle:
          parsed.anniversaryTitle?.trim() ||
          DEFAULT_SPECIAL_DAYS_SETTINGS.anniversaryTitle,
        anniversaryWishes: wishes.length > 0 ? wishes : [...DEFAULT_ANNIVERSARY_WISHES],
        notificationsEnabled:
          typeof parsed.notificationsEnabled === 'boolean'
            ? parsed.notificationsEnabled
            : true,
        notificationTime: /^\d{2}:\d{2}$/.test(parsed.notificationTime ?? '')
          ? (parsed.notificationTime as string)
          : '09:00',
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    ...DEFAULT_SPECIAL_DAYS_SETTINGS,
    anniversaryWishes: [...DEFAULT_ANNIVERSARY_WISHES],
  };
}

export function saveSpecialDaysSettings(
  next: SpecialDaysSettings,
): SpecialDaysSettings {
  const cleanedWishes = next.anniversaryWishes
    .map((w) => w.trim())
    .filter(Boolean);
  const normalized: SpecialDaysSettings = {
    birthdayTitle:
      next.birthdayTitle.trim() || DEFAULT_SPECIAL_DAYS_SETTINGS.birthdayTitle,
    birthdayMessage:
      next.birthdayMessage.trim() || DEFAULT_SPECIAL_DAYS_SETTINGS.birthdayMessage,
    anniversaryTitle:
      next.anniversaryTitle.trim() || DEFAULT_SPECIAL_DAYS_SETTINGS.anniversaryTitle,
    anniversaryWishes:
      cleanedWishes.length > 0 ? cleanedWishes : [...DEFAULT_ANNIVERSARY_WISHES],
    notificationsEnabled: Boolean(next.notificationsEnabled),
    notificationTime: /^\d{2}:\d{2}$/.test(next.notificationTime)
      ? next.notificationTime
      : '09:00',
  };

  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage write errors
  }
  return normalized;
}

interface StoredWishMap {
  [monthKey: string]: {
    index: number;
    text: string;
  };
}

export function getMonthlyAnniversaryWish(
  monthKey: string,
  wishes: string[],
  forceNewRandom = false,
): string {
  const pool = wishes.length > 0 ? wishes : DEFAULT_ANNIVERSARY_WISHES;
  let map: StoredWishMap = {};
  try {
    const raw = localStorage.getItem(MONTHLY_WISH_MAP_KEY);
    if (raw) {
      map = JSON.parse(raw) as StoredWishMap;
    }
  } catch {
    map = {};
  }

  if (!forceNewRandom && map[monthKey]?.text) {
    // Return persisted wish for this month if it is still valid
    const idx = map[monthKey].index;
    if (idx >= 0 && idx < pool.length) {
      return pool[idx];
    }
    return map[monthKey].text;
  }

  // Pick a random index avoiding recently used months
  const usedIndices = new Set(
    Object.values(map)
      .map((entry) => entry.index)
      .filter((idx) => idx >= 0 && idx < pool.length),
  );
  const availableIndices = pool
    .map((_, idx) => idx)
    .filter((idx) => !usedIndices.has(idx));

  const candidatePool =
    availableIndices.length > 0
      ? availableIndices
      : pool
          .map((_, idx) => idx)
          .filter((idx) => idx !== map[monthKey]?.index || pool.length === 1);

  const chosenIndex =
    candidatePool[Math.floor(Math.random() * candidatePool.length)] ?? 0;
  const chosenText = pool[chosenIndex] ?? pool[0];

  map[monthKey] = {index: chosenIndex, text: chosenText};
  try {
    localStorage.setItem(MONTHLY_WISH_MAP_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }

  return chosenText;
}

export function getMonthSpecialInfo(
  year: number,
  month1to12: number,
  day: number,
): {
  isBirthday: boolean;
  isMonthlyAnniversary: boolean;
  isFirstYearAnniversary: boolean;
  label: string | null;
  milestone: TwentyThirdMilestone | null;
} {
  const isBirthday = month1to12 === 2 && day === 10;
  const isMonthlyAnniversary = day === 23;
  const isFirstYearAnniversary = month1to12 === 2 && day === 23;

  if (isBirthday) {
    return {
      isBirthday: true,
      isMonthlyAnniversary: false,
      isFirstYearAnniversary: false,
      label: "Anisha's Birthday",
      milestone: null,
    };
  }
  if (isMonthlyAnniversary) {
    const milestone = getMilestoneFor23rd(year, month1to12);
    return {
      isBirthday: false,
      isMonthlyAnniversary: true,
      isFirstYearAnniversary,
      label: milestone.isStartDay
        ? 'Start Day 💗'
        : isFirstYearAnniversary
          ? milestone.isBeforeStart
            ? `Our Anniversary (${year})`
            : milestone.shortLabel
          : milestone.isBeforeStart
            ? 'Monthly Anniversary'
            : milestone.shortLabel,
      milestone,
    };
  }
  return {
    isBirthday: false,
    isMonthlyAnniversary: false,
    isFirstYearAnniversary: false,
    label: null,
    milestone: null,
  };
}
