import { Check, X } from "lucide-react";
import { useEffect, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import type { FitModel } from "../types";
import { MathBlock } from "./MathBlock";

type ModelPickerDialogProps = {
  open: boolean;
  models: FitModel[];
  selectedModelId: string;
  onSelect: (modelId: string) => void;
  onClose: () => void;
};

export function ModelPickerDialog({
  open,
  models,
  selectedModelId,
  onSelect,
  onClose,
}: ModelPickerDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  const dialog = (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="model-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="model-dialog-title"
        onMouseDown={(event) => event.stopPropagation()}>
        <div className="model-dialog-header">
          <div>
            <h2 id="model-dialog-title">Choose Model</h2>
            <p>Select by equation form and domain notation.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close model picker">
            <X size={16} />
          </button>
        </div>
        <div className="model-card-grid">
          {models.map((model) => (
            <ModelCard
              key={model.id}
              model={model}
              selected={model.id === selectedModelId}
              onSelect={() => {
                onSelect(model.id);
                onClose();
              }}
            />
          ))}
        </div>
      </section>
    </div>
  );

  const portal = document.getElementById("portal");
  return portal ? createPortal(dialog, portal) : dialog;
}

function ModelCard({
  model,
  selected,
  onSelect,
}: {
  model: FitModel;
  selected: boolean;
  onSelect: () => void;
}) {
  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onSelect();
  }

  return (
    <article
      className={selected ? "model-card selected" : "model-card"}
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={handleKeyDown}
      aria-pressed={selected}>
      <div className="model-card-title">
        <div>
          <strong>{model.name}</strong>
          <span>{model.description}</span>
        </div>
        {selected ? <Check size={17} /> : null}
      </div>
      <MathBlock latex={model.equationLatex} fallbackText={model.equationText} compact />
      <div className="model-axis-note">
        <span>{model.axisLabels.x}</span>
        <span>input</span>
        <span>{model.axisLabels.y}</span>
        <span>output</span>
      </div>
    </article>
  );
}
