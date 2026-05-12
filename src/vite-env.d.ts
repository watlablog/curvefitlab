/// <reference types="vite/client" />

declare global {
  interface Window {
    MathJax?: {
      tex?: Record<string, unknown>;
      chtml?: Record<string, unknown>;
      startup?: {
        typeset?: boolean;
        promise?: Promise<void>;
      };
      typesetPromise?: (elements?: HTMLElement[]) => Promise<void>;
      typesetClear?: (elements?: HTMLElement[]) => void;
    };
  }
}

export {};
