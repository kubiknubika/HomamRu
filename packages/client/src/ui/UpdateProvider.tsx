import { createContext, useContext, useRef, useState } from "react";
import type { ReactNode } from "react";
import { readChannel, writeChannel } from "../update/update.ts";
import type { UpdateChannel } from "../update/update.ts";

interface UpdateSettings {
  channel: UpdateChannel;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  setChannel: (channel: UpdateChannel) => void;
  storageError: boolean;
}

const Context = createContext<UpdateSettings | null>(null);

export function UpdateProvider({ children }: { readonly children: ReactNode }) {
  const [channel, setChannelState] = useState<UpdateChannel>(() => readChannel());
  const [settingsOpen, setSettingsOpenState] = useState(false);
  const settingsOrigin = useRef<HTMLElement>(null);
  function setSettingsOpen(open: boolean): void {
    if (open) {
      const active = document.activeElement;
      settingsOrigin.current =
        active instanceof HTMLElement && active !== document.body ? active : null;
    }
    setSettingsOpenState(open);
    if (!open && settingsOrigin.current?.isConnected === true) settingsOrigin.current.focus();
  }
  const [storageError, setStorageError] = useState(false);
  function setChannel(value: UpdateChannel): void {
    try {
      writeChannel(value);
      setChannelState(value);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  return (
    <Context.Provider value={{ channel, settingsOpen, setSettingsOpen, setChannel, storageError }}>
      {children}
    </Context.Provider>
  );
}

export function useUpdateSettings(): UpdateSettings {
  const settings = useContext(Context);
  if (settings === null) throw new Error("Нет настроек обновлений");
  return settings;
}
