import type { Language } from '../languages';
import { en } from './en';
import { fr, type Messages } from './fr';
import { ko } from './ko';
import { th } from './th';

export type { Messages };

export const MESSAGES: Record<Language, Messages> = { fr, en, ko, th };
