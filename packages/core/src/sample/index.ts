import type { Message, Period } from '../types.ts';
import { generateSampleMessages } from './generate.ts';

export interface SampleChat {
  me: string;
  friend: string;
  timeZone: string;
  period: Period;
  messages: Message[];
}

export function createSampleChat(): SampleChat {
  return {
    me: 'Aida',
    friend: 'Dana',
    timeZone: 'Asia/Almaty',
    period: { from: '2026-01-01', to: '2027-01-01' },
    messages: generateSampleMessages(),
  };
}
