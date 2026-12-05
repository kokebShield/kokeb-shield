import { USSD_MENU } from '@safe-path/content';
import type {
  UssdRequest,
  UssdResponse,
  UssdSimulatorRequest,
  UssdSimulatorResponse,
} from '@safe-path/shared';

const sessions = new Map<string, number>();
const SESSION_TIMEOUT_MS = 2 * 60 * 1000;
const EXIT_SCREEN =
  'Session ended. Dial again to start. Call history may still record a real call.';

function expireSessions(now = Date.now()): void {
  for (const [id, lastSeen] of sessions) {
    if (now - lastSeen > SESSION_TIMEOUT_MS) sessions.delete(id);
  }
}

function withControls(text: string): string {
  const controls = ' 9 Back 0 Exit';
  return `${text.slice(0, 160 - controls.length)}${controls}`;
}

function invalidScreen(language: string): string {
  const menu = USSD_MENU.menus[language] ?? USSD_MENU.menus.en!;
  return withControls(`Invalid choice.\n${menu.main}`);
}

export function handleUssdSimulator(input: UssdSimulatorRequest): UssdSimulatorResponse {
  const now = Date.now();
  expireSessions(now);
  sessions.set(input.sessionId, now);
  const raw = input.input.trim();
  if (raw === '0' || raw === '00') {
    sessions.delete(input.sessionId);
    return { screen: EXIT_SCREEN, end: true };
  }

  const path = raw ? raw.split('*').filter(Boolean) : [];
  if (path.length === 0) {
    return {
      screen: withControls(`${USSD_MENU.title} ${USSD_MENU.serviceCode}\n1 Language\n2 Main menu`),
      end: false,
    };
  }
  if (path.at(-1) === '9') {
    if (path[0] === '1' && path.length >= 3) path.splice(2);
    else if (path[0] === '2' && path.length >= 2) path.splice(1);
    else path.pop();
    if (path.length === 0) {
      return {
        screen: withControls(
          `${USSD_MENU.title} ${USSD_MENU.serviceCode}\n1 Language\n2 Main menu`,
        ),
        end: false,
      };
    }
  }

  let language = 'en';
  let menuChoice: string | undefined;
  if (path[0] === '1') {
    if (!path[1]) return { screen: withControls(USSD_MENU.language.screen), end: false };
    language = USSD_MENU.language.options[path[1]] ?? '';
    if (!language) return { screen: invalidScreen('en'), end: false };
    menuChoice = path[2];
  } else if (path[0] === '2') {
    menuChoice = path[1];
  } else {
    return { screen: invalidScreen('en'), end: false };
  }

  const menu = USSD_MENU.menus[language] ?? USSD_MENU.menus.en!;
  if (!menuChoice) {
    return {
      screen: withControls(
        language === 'en' ? menu.main! : `${USSD_MENU.language.warning}\n${menu.main!}`,
      ),
      end: false,
    };
  }
  const leaf = menu[menuChoice];
  if (!leaf) return { screen: invalidScreen(language), end: false };
  return { screen: withControls(leaf), end: false };
}

/**
 * SIMULATED USSD menu engine — no live telecom integration.
 */
export function handleSimulatedUssd(input: UssdRequest): UssdResponse {
  const step = input.text.trim();

  if (step === '') {
    return {
      simulated: true,
      directive: 'CON',
      message:
        'SIMULATED USSD MENU (SYNTHETIC)\n1. Immediate info\n2. Synthetic directory\n3. Exit',
      contentIds: ['rightnow-placeholder-01'],
    };
  }

  if (step === '1') {
    return {
      simulated: true,
      directive: 'END',
      message: 'SIMULATED USSD (SYNTHETIC): Immediate safety placeholder card. Not monitored.',
      contentIds: ['rightnow-placeholder-01'],
    };
  }

  if (step === '2') {
    return {
      simulated: true,
      directive: 'END',
      message: 'SIMULATED USSD (SYNTHETIC): Synthetic directory placeholder.',
      contentIds: ['care-placeholder-01'],
    };
  }

  return {
    simulated: true,
    directive: 'END',
    message: 'SIMULATED USSD (SYNTHETIC): Session closed.',
    contentIds: [],
  };
}
