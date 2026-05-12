import { useEffect, useRef, useState } from "react";

let mathJaxLoading: Promise<void> | null = null;

function loadMathJax(): Promise<void> {
  if (window.MathJax?.typesetPromise) return Promise.resolve();
  if (!mathJaxLoading) {
    window.MathJax = {
      tex: {
        inlineMath: [
          ["\\(", "\\)"],
          ["$", "$"],
        ],
        displayMath: [["\\[", "\\]"]],
      },
      chtml: {
        scale: 1,
      },
      startup: {
        typeset: false,
      },
    };
    mathJaxLoading = import("mathjax/tex-chtml-nofont.js")
      .then(() => window.MathJax?.startup?.promise)
      .then(() => {
        if (!window.MathJax?.typesetPromise) {
          throw new Error("MathJax did not expose typesetPromise.");
        }
      });
  }
  return mathJaxLoading;
}

type MathBlockProps = {
  latex: string;
  compact?: boolean;
};

export function MathBlock({ latex, compact = false }: MathBlockProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    loadMathJax()
      .then(() => {
        const element = ref.current;
        if (!element) return undefined;
        window.MathJax?.typesetClear?.([element]);
        return window.MathJax?.typesetPromise?.([element]);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [latex]);

  return (
    <div ref={ref} className={compact ? "math-block math-block-compact" : "math-block"}>
      {failed ? <code>{latex}</code> : <span key={latex}>{`\\[${latex}\\]`}</span>}
    </div>
  );
}
