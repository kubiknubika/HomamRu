import type { KeyboardEventHandler, ReactNode, Ref } from "react";

interface DialogProps {
  readonly title: string;
  readonly children?: ReactNode;
  readonly className?: string;
  readonly backdropClassName?: string;
  readonly ref?: Ref<HTMLDivElement>;
  readonly modal?: boolean;
  readonly onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
}

/** Окно посреди экрана. Затемнение под ним не пропускает касания к карте. */
export function Dialog({
  title,
  children,
  className,
  backdropClassName,
  ref,
  modal,
  onKeyDown,
}: DialogProps) {
  return (
    <div className={backdropClassName === undefined ? "backdrop" : `backdrop ${backdropClassName}`}>
      <div
        ref={ref}
        className={className === undefined ? "dialog" : `dialog ${className}`}
        role={modal === true ? "dialog" : undefined}
        aria-modal={modal === true ? true : undefined}
        aria-label={modal === true ? title : undefined}
        onKeyDown={onKeyDown}
      >
        <div className="dialog-title">{title}</div>
        {children}
      </div>
    </div>
  );
}

interface DialogButtonProps {
  readonly label: string;
  readonly onClick: () => void;
}

export function DialogButton({ label, onClick }: DialogButtonProps) {
  return (
    <button type="button" className="dialog-button" onClick={onClick}>
      {label}
    </button>
  );
}
