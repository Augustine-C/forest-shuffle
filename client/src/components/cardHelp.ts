import { createContext } from 'react';
import type { RulesContext } from './RulesPage';

export const CardHelp = createContext<((context: RulesContext) => void) | undefined>(undefined);
