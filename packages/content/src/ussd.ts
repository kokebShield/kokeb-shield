import menu from '../ussd-menu.json' with { type: 'json' };

export interface UssdMenuContent {
  serviceCode: string;
  title: string;
  language: {
    screen: string;
    warning: string;
    options: Record<string, string>;
  };
  menus: Record<string, Record<string, string>>;
}

export const USSD_MENU = menu as UssdMenuContent;
