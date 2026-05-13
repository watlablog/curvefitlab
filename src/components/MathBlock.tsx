import { useEffect, useRef, useState } from "react";

let mathJaxLoading: Promise<void> | null = null;
let mathJaxRenderQueue: Promise<unknown> = Promise.resolve();

function loadMathJax(): Promise<void> {
  if (window.MathJax?.tex2svg && window.MathJax.startup?.adaptor) return Promise.resolve();
  if (!mathJaxLoading) {
    window.MathJax = {
      tex: {
        inlineMath: [
          ["\\(", "\\)"],
          ["$", "$"],
        ],
        displayMath: [["\\[", "\\]"]],
      },
      svg: {
        fontCache: "local",
      },
      startup: {
        typeset: false,
      },
    };
    mathJaxLoading = import("mathjax/tex-svg-nofont.js")
      .then(() => window.MathJax?.startup?.promise)
      .then(() => {
        if (!window.MathJax?.tex2svg || !window.MathJax.startup?.adaptor) {
          throw new Error("MathJax did not expose SVG rendering APIs.");
        }
      });
  }
  return mathJaxLoading;
}

function renderLatex(latex: string): Promise<string> {
  const render = mathJaxRenderQueue.then(async () => {
    await loadMathJax();
    const node = window.MathJax?.tex2svg?.(latex, { display: true });
    const adaptor = window.MathJax?.startup?.adaptor;
    if (!node || !adaptor?.outerHTML) {
      throw new Error("MathJax did not return a rendered equation.");
    }
    return adaptor.outerHTML(node);
  });
  mathJaxRenderQueue = render.catch(() => undefined);
  return render;
}

type MathBlockProps = {
  latex: string;
  compact?: boolean;
  fallbackText?: string;
};

export function MathBlock({ latex, compact = false, fallbackText = "Equation unavailable" }: MathBlockProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setHtml(null);
    setFailed(false);
    renderLatex(latex)
      .then((renderedHtml) => {
        if (!cancelled) setHtml(renderedHtml);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [latex]);

  return (
    <div ref={ref} className={compact ? "math-block math-block-compact" : "math-block"} aria-label={fallbackText}>
      {html ? (
        <span className="math-rendered" dangerouslySetInnerHTML={{ __html: html }} />
      ) : failed ? (
        <span className="math-fallback">{fallbackText}</span>
      ) : (
        <span className="math-loading">Rendering equation...</span>
      )}
    </div>
  );
}
