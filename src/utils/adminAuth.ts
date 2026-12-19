export interface QuestionItem {
  id: number;
  prompt: string;
  yesLabel: string;
  noLabel: string;
  yesReply: string;
  noReply: string;
}

export interface SecretGiftItem {
  id: string;
  title: string;
  teaser: string;
  message: string;
}

export interface SecretGiftConfig {
  title: string;
  teaser: string;
  message: string;
  gifts: SecretGiftItem[];
}

export interface HomeScreenConfig {
  eyebrow: string;
  heading: string;
  subtitle: string;
}

export interface WelcomeCelebrationConfig {
  eyebrow: string;
  heading: string;
  subtitle: string;
  buttonLabel: string;
}

const SECRET_GIFT_KEY = 'sweetheartSecretGiftMessage_v1';
const SECRET_GIFT_CONFIG_KEY = 'sweetheartSecretGiftConfig_v1';
const HOME_SCREEN_CONFIG_KEY = 'sweetheartHomeScreenConfig_v1';
const WELCOME_CELEBRATION_CONFIG_KEY = 'sweetheartWelcomeCelebrationConfig_v1';
const QUESTIONS_KEY = 'sweetheartQuestions_v1';

export const DEFAULT_SECRET_GIFT_MESSAGE =
  'Anisha Phaki, you are my favourite person to make memories with. I hope this little corner makes you feel as special as you are. I love you, Lokki! 💗🌷✨';

export const DEFAULT_SECRET_GIFT_CONFIG: SecretGiftConfig = {
  title: 'Open Your Secret Gift 🎁',
  teaser: 'There is one more tiny message waiting for you...',
  message: DEFAULT_SECRET_GIFT_MESSAGE,
  gifts: [
    {
      id: 'gift-default-1',
      title: 'Open Your Secret Gift 🎁',
      teaser: 'There is one more tiny message waiting for you...',
      message: DEFAULT_SECRET_GIFT_MESSAGE,
    },
    {
      id: 'gift-default-2',
      title: 'A Sweet Promise 💍',
      teaser: 'A tiny promise written just for your heart...',
      message:
        'No matter how busy or quiet the day gets, I promise to always listen, make you smile, and love you a little more every single day. 💞✨',
    },
    {
      id: 'gift-default-3',
      title: 'Always Yours 🌷',
      teaser: 'Open this whenever you miss me a little...',
      message:
        'Whenever you miss me, just open this page and remember — you are my favorite thought, my happiest place, and my forever Lokki. 🧸💗',
    },
  ],
};

export const DEFAULT_HOME_SCREEN_CONFIG: HomeScreenConfig = {
  eyebrow: 'A special little place',
  heading: 'WELLCOME ANISHA MADAM 💗',
  subtitle:
    'Every picture holds a memory, every little moment means the world. Welcome to our tiny corner of happiness.',
};

export const DEFAULT_WELCOME_CELEBRATION_CONFIG: WelcomeCelebrationConfig = {
  eyebrow: 'Secret Unlocked · I Love You Lokki',
  heading: 'WELLCOME ANISHA MADAM 💗',
  subtitle:
    'Every picture holds a memory, every little moment means the world. Welcome to our tiny corner of happiness.',
  buttonLabel: 'Enter Our World 💗',
};

export const DEFAULT_QUESTIONS: QuestionItem[] = [
  {
    id: 0,
    prompt: '1. Do you love me? 🥺',
    yesLabel: 'Yes 💗',
    noLabel: 'No 🙈',
    yesReply: 'Yayy! Bubu & Dudu are dancing with joy! 💗✨',
    noReply:
      'Hmph! Wrong answer — Bubu & Dudu are mad now! 💢 Click Yes to cheer them up!',
  },
  {
    id: 1,
    prompt: '2. Do I make you smile? 😊',
    yesLabel: 'Yes 🌸',
    noLabel: 'No 😅',
    yesReply: 'Hehe! Bubu & Dudu love seeing your cute smile! 😊💕',
    noReply:
      'Grrr! Wrong answer — Bubu & Dudu are pouting! 💢 Try the happy button!',
  },
  {
    id: 2,
    prompt: '3. Will you make more memories with me? 📸',
    yesLabel: 'Of course! 💕',
    noLabel: 'Not sure 🙊',
    yesReply: 'Woohoo! Bubu & Dudu cannot wait for more memories! 📸💗',
    noReply: 'Hey! Bubu & Dudu crossed their arms angrily! 💢 Say Of course!',
  },
  {
    id: 3,
    prompt: '4. Can I be your favourite notification? 💌',
    yesLabel: 'Always! 🥰',
    noLabel: 'Maybe later 😄',
    yesReply: 'Aww! Bubu & Dudu are melting with happiness! 💌✨',
    noReply: 'Bubu & Dudu are grumpy now! 💢 Tap Always to make them smile!',
  },
  {
    id: 4,
    prompt: '5. One more hug in our next meet? 🧸',
    yesLabel: 'Yes please! 🤗',
    noLabel: "Let's see 🙈",
    yesReply: 'Sending a giant happy Bubu & Dudu hug! 🧸💞',
    noReply: 'No hug?! Bubu & Dudu are super mad! 💢 Click Yes please!',
  },
];



function normalizeGiftList(
  gifts: Partial<SecretGiftItem>[] | undefined,
  fallbackTitle: string,
  fallbackTeaser: string,
  fallbackMessage: string,
): SecretGiftItem[] {
  if (Array.isArray(gifts) && gifts.length > 0) {
    const mapped = gifts
      .map((g, idx) => ({
        id: g.id?.trim() || `gift-${idx + 1}`,
        title: g.title?.trim() || `Surprise Gift ${idx + 1} 🎁`,
        teaser: g.teaser?.trim() || 'A sweet little surprise waiting for you...',
        message: g.message?.trim() || DEFAULT_SECRET_GIFT_MESSAGE,
      }))
      .filter((g) => g.title || g.message);
    if (mapped.length > 0) return mapped;
  }
  return [
    {
      id: 'gift-default-1',
      title: fallbackTitle,
      teaser: fallbackTeaser,
      message: fallbackMessage,
    },
  ];
}

export function getSecretGiftConfig(): SecretGiftConfig {
  try {
    const raw = localStorage.getItem(SECRET_GIFT_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SecretGiftConfig>;
      const fallbackTitle =
        parsed.title?.trim() || DEFAULT_SECRET_GIFT_CONFIG.title;
      const fallbackTeaser =
        parsed.teaser?.trim() || DEFAULT_SECRET_GIFT_CONFIG.teaser;
      const fallbackMessage =
        parsed.message?.trim() || DEFAULT_SECRET_GIFT_CONFIG.message;
      const gifts = normalizeGiftList(
        parsed.gifts,
        fallbackTitle,
        fallbackTeaser,
        fallbackMessage,
      );
      return {
        title: gifts[0].title,
        teaser: gifts[0].teaser,
        message: gifts[0].message,
        gifts,
      };
    }
    const legacy = localStorage.getItem(SECRET_GIFT_KEY);
    if (legacy && legacy.trim()) {
      const msg = legacy.trim();
      return {
        ...DEFAULT_SECRET_GIFT_CONFIG,
        message: msg,
        gifts: [
          {
            id: 'gift-default-1',
            title: DEFAULT_SECRET_GIFT_CONFIG.title,
            teaser: DEFAULT_SECRET_GIFT_CONFIG.teaser,
            message: msg,
          },
        ],
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    ...DEFAULT_SECRET_GIFT_CONFIG,
    gifts: DEFAULT_SECRET_GIFT_CONFIG.gifts.map((g) => ({...g})),
  };
}

export function saveSecretGiftConfig(config: SecretGiftConfig): SecretGiftConfig {
  const fallbackTitle =
    config.title.trim() || DEFAULT_SECRET_GIFT_CONFIG.title;
  const fallbackTeaser =
    config.teaser.trim() || DEFAULT_SECRET_GIFT_CONFIG.teaser;
  const fallbackMessage =
    config.message.trim() || DEFAULT_SECRET_GIFT_CONFIG.message;
  const gifts = normalizeGiftList(
    config.gifts,
    fallbackTitle,
    fallbackTeaser,
    fallbackMessage,
  );
  const cleaned: SecretGiftConfig = {
    title: gifts[0].title,
    teaser: gifts[0].teaser,
    message: gifts[0].message,
    gifts,
  };
  try {
    localStorage.setItem(SECRET_GIFT_CONFIG_KEY, JSON.stringify(cleaned));
    localStorage.setItem(SECRET_GIFT_KEY, cleaned.message);
  } catch {
    // Ignore storage errors
  }
  return cleaned;
}

export function getSecretGiftMessage(): string {
  return getSecretGiftConfig().message;
}

export function saveSecretGiftMessage(message: string): void {
  const current = getSecretGiftConfig();
  const updatedGifts = current.gifts.map((g, i) =>
    i === 0 ? {...g, message} : g,
  );
  saveSecretGiftConfig({
    ...current,
    message,
    gifts: updatedGifts,
  });
}

export function getHomeScreenConfig(): HomeScreenConfig {
  try {
    const raw = localStorage.getItem(HOME_SCREEN_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<HomeScreenConfig>;
      return {
        eyebrow:
          parsed.eyebrow?.trim() || DEFAULT_HOME_SCREEN_CONFIG.eyebrow,
        heading:
          parsed.heading?.trim() || DEFAULT_HOME_SCREEN_CONFIG.heading,
        subtitle:
          parsed.subtitle?.trim() || DEFAULT_HOME_SCREEN_CONFIG.subtitle,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {...DEFAULT_HOME_SCREEN_CONFIG};
}

export function saveHomeScreenConfig(
  config: HomeScreenConfig,
): HomeScreenConfig {
  const cleaned: HomeScreenConfig = {
    eyebrow: config.eyebrow.trim() || DEFAULT_HOME_SCREEN_CONFIG.eyebrow,
    heading: config.heading.trim() || DEFAULT_HOME_SCREEN_CONFIG.heading,
    subtitle: config.subtitle.trim() || DEFAULT_HOME_SCREEN_CONFIG.subtitle,
  };
  try {
    localStorage.setItem(HOME_SCREEN_CONFIG_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore storage errors
  }
  return cleaned;
}

export function getWelcomeCelebrationConfig(): WelcomeCelebrationConfig {
  try {
    const raw = localStorage.getItem(WELCOME_CELEBRATION_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WelcomeCelebrationConfig>;
      return {
        eyebrow:
          parsed.eyebrow?.trim() || DEFAULT_WELCOME_CELEBRATION_CONFIG.eyebrow,
        heading:
          parsed.heading?.trim() || DEFAULT_WELCOME_CELEBRATION_CONFIG.heading,
        subtitle:
          parsed.subtitle?.trim() || DEFAULT_WELCOME_CELEBRATION_CONFIG.subtitle,
        buttonLabel:
          parsed.buttonLabel?.trim() ||
          DEFAULT_WELCOME_CELEBRATION_CONFIG.buttonLabel,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {...DEFAULT_WELCOME_CELEBRATION_CONFIG};
}

export function saveWelcomeCelebrationConfig(
  config: WelcomeCelebrationConfig,
): WelcomeCelebrationConfig {
  const cleaned: WelcomeCelebrationConfig = {
    eyebrow:
      config.eyebrow.trim() || DEFAULT_WELCOME_CELEBRATION_CONFIG.eyebrow,
    heading:
      config.heading.trim() || DEFAULT_WELCOME_CELEBRATION_CONFIG.heading,
    subtitle:
      config.subtitle.trim() || DEFAULT_WELCOME_CELEBRATION_CONFIG.subtitle,
    buttonLabel:
      config.buttonLabel.trim() ||
      DEFAULT_WELCOME_CELEBRATION_CONFIG.buttonLabel,
  };
  try {
    localStorage.setItem(
      WELCOME_CELEBRATION_CONFIG_KEY,
      JSON.stringify(cleaned),
    );
  } catch {
    // Ignore storage errors
  }
  return cleaned;
}

export function getQuestions(): QuestionItem[] {
  try {
    const raw = localStorage.getItem(QUESTIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as QuestionItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((q, idx) => ({
          id: idx,
          prompt: q.prompt?.trim() || DEFAULT_QUESTIONS[idx % DEFAULT_QUESTIONS.length].prompt,
          yesLabel: q.yesLabel?.trim() || 'Yes 💗',
          noLabel: q.noLabel?.trim() || 'No 🙈',
          yesReply: q.yesReply?.trim() || 'Yayy! Bubu & Dudu are happy! 💗',
          noReply: q.noReply?.trim() || 'Hmph! Try the sweet answer! 💢',
        }));
      }
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_QUESTIONS.map((q) => ({...q}));
}

export function saveQuestions(questions: QuestionItem[]): QuestionItem[] {
  const normalized = (questions.length > 0 ? questions : DEFAULT_QUESTIONS).map(
    (q, idx) => ({
      id: idx,
      prompt: q.prompt.trim() || `Question ${idx + 1}`,
      yesLabel: q.yesLabel.trim() || 'Yes 💗',
      noLabel: q.noLabel.trim() || 'No 🙈',
      yesReply: q.yesReply.trim() || 'Yayy! Bubu & Dudu are dancing with joy! 💗',
      noReply: q.noReply.trim() || 'Hmph! Wrong answer — click Yes to cheer them up! 💢',
    }),
  );
  try {
    localStorage.setItem(QUESTIONS_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

export function resetQuestions(): QuestionItem[] {
  try {
    localStorage.removeItem(QUESTIONS_KEY);
  } catch {
    // Ignore
  }
  return DEFAULT_QUESTIONS.map((q) => ({...q}));
}
