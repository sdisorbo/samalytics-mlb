import { useSyncExternalStore } from "react";

// "Pinpoint mode" is a per-device preference; it grants nothing (the server checks every save).
const KEY = "mlb_pinpoint";
const EVENT = "mlb-pinpoint";

const read = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

const subscribe = (changed: () => void) => {
  window.addEventListener(EVENT, changed);
  window.addEventListener("storage", changed);
  return () => {
    window.removeEventListener(EVENT, changed);
    window.removeEventListener("storage", changed);
  };
};

export const usePinSetting = () => useSyncExternalStore(subscribe, read, () => false);

export function setPinSetting(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}
