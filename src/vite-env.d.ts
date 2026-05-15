/// <reference types="vite/client" />

declare global {
  const __APP_VERSION__: string;

  interface Window {
    MathJax?: {
      tex?: Record<string, unknown>;
      chtml?: Record<string, unknown>;
      svg?: Record<string, unknown>;
      startup?: {
        typeset?: boolean;
        promise?: Promise<void>;
        adaptor?: {
          outerHTML?: (node: unknown) => string;
        };
      };
      tex2svg?: (latex: string, options?: { display?: boolean }) => unknown;
      tex2svgPromise?: (latex: string, options?: { display?: boolean }) => Promise<unknown>;
      typesetPromise?: (elements?: HTMLElement[]) => Promise<void>;
      typesetClear?: (elements?: HTMLElement[]) => void;
    };
  }
}

export {};
