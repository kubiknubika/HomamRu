import type { ReactNode } from "react";
import { ConfirmNewScreen, ProblemScreen, StartScreen, UnreadableScreen } from "./StartScreens.tsx";

interface StartupFlowProps {
  readonly kind: "start" | "problem" | "unreadable";
  readonly adapted: boolean;
  readonly confirming: boolean;
  readonly note: string | null;
  readonly content?: ReactNode;
  readonly onContinue: () => void;
  readonly onAskNew: () => void;
  readonly onNew: () => void;
  readonly onConfirmNew: () => void;
  readonly onCancel: () => void;
  readonly onDump: () => void;
  readonly onRetry: () => void;
  readonly onUpdates: () => void;
  readonly onMultiplayer: () => void;
  readonly onBugReport?: () => void;
  readonly onBugTracker?: () => void;
}

/** Собирает стартовые и восстановительные экраны, не смешивая их с партией на карте. */
export function StartupFlow(props: StartupFlowProps) {
  let screen: ReactNode;
  if (props.kind === "start") {
    screen = (
      <StartScreen
        adapted={props.adapted}
        confirming={props.confirming}
        onContinue={props.onContinue}
        onAskNew={props.onAskNew}
        onNew={props.onNew}
        onCancel={props.onCancel}
        onUpdates={props.onUpdates}
        onMultiplayer={props.onMultiplayer}
        {...(props.onBugReport === undefined ? {} : { onBugReport: props.onBugReport })}
        {...(props.onBugTracker === undefined ? {} : { onBugTracker: props.onBugTracker })}
      />
    );
  } else if (props.kind === "problem") {
    screen = (
      <ProblemScreen
        note={props.note}
        onNew={props.onNew}
        onDump={props.onDump}
        {...(props.onBugReport === undefined ? {} : { onBugReport: props.onBugReport })}
      />
    );
  } else if (props.confirming) {
    screen = <ConfirmNewScreen onNew={props.onConfirmNew} onCancel={props.onCancel} />;
  } else {
    screen = (
      <UnreadableScreen
        note={props.note}
        onNew={props.onAskNew}
        onDump={props.onDump}
        onRetry={props.onRetry}
        {...(props.onBugReport === undefined ? {} : { onBugReport: props.onBugReport })}
      />
    );
  }
  return (
    <>
      {screen}
      {props.content}
    </>
  );
}
