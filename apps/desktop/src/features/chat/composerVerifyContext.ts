import { createContext } from "react";

export const ComposerVerifyContext = createContext<(() => void) | null>(null);
