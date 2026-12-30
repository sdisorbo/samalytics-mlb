"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { createChange } from "@/app/admin/changes/actions";
import { describePinned, type Rect } from "@/lib/pin-describe";
import { usePinSetting } from "@/lib/pin-setting";

/** Where the box lives: an element, plus the box as fractions of that element. */
type Pin = { anchor: HTMLElement; x: number; y: number; w: number; h: number; fixed: boolean; text: string };
type Phase = { name: "off" } | { name: "selecting" } | { name: "typing"; pin: Pin } | { name: "saved" };

const isFixed = (el: Element | null) => {
  for (; el && el !== document.body; el = el.parentElement) if (getComputedStyle(el).position === "fixed") return true;
  return false;
};

function pinTo(box: Rect): Pin {
  // the element under the middle of the box (the drawing layer is out of the way by now)
  let el: Element | null = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  while (el && !(el instanceof HTMLElement)) el = el.parentElement; // e.g. a path inside a map
  const anchor = (el as HTMLElement | null) ?? document.body;
  const r = anchor.getBoundingClientRect();
  return {
    anchor,
    x: (box.left - r.left) / (r.width || 1),
    y: (box.top - r.top) / (r.height || 1),
    w: box.width / (r.width || 1),
    h: box.height / (r.height || 1),
    fixed: isFixed(anchor),
    text: describePinned(box, anchor),
  };
}

/**
 * The finished box. A page box is absolutely positioned in the page, so it scrolls natively with
 * its content; a box on a fixed bar is fixed and kept on screen. Positions are always the
 * difference between two getBoundingClientRect readings, so it doesn't matter which viewport
 * the browser measures from (iOS changes that when the keyboard is up).
 */
function Marker({ pin, boxRef, panel }: { pin: Pin; boxRef: React.RefObject<HTMLDivElement>; panel: React.RefObject<HTMLDivElement> }) {
  const origin = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let frame = 0;
    const place = () => {
      const box = boxRef.current, zero = origin.current;
      if (box && zero && pin.anchor.isConnected) {
        const a = pin.anchor.getBoundingClientRect(), o = zero.getBoundingClientRect();
        const width = pin.w * a.width, height = pin.h * a.height;
        let left = a.left - o.left + pin.x * a.width;
        let top = a.top - o.top + pin.y * a.height;
        if (pin.fixed) {
          const vv = window.visualViewport;
          const minTop = vv?.offsetTop ?? 0;
          const bottom = minTop + (vv?.height ?? window.innerHeight) - (panel.current?.offsetHeight ?? 0);
          top = Math.max(minTop, Math.min(top, bottom - height));
          left = Math.max(0, Math.min(left, window.innerWidth - width));
        }
        Object.assign(box.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [pin, boxRef, panel]);

  return (
    <div data-pin-ui className={pin.fixed ? "pin-layer fixed" : "pin-layer"}>
      <div ref={origin} className="pin-origin" />
      <div ref={boxRef} className="pin-box" />
    </div>
  );
}

const touch = () => window.matchMedia("(pointer: coarse)").matches;

function Composer({ pin, onReselect, onCancel, onSaved }: { pin: Pin; onReselect: () => void; onCancel: () => void; onSaved: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const holding = useRef(0); // timer set while the panel waits at the top for the keyboard

  // Scroll the selection into the space between the top bar and the type box.
  const reveal = useCallback(() => {
    const p = panel.current, b = box.current;
    if (!p || !b || pin.fixed || holding.current) return;
    const vv = window.visualViewport;
    const seen = vv?.height ?? window.innerHeight;
    const panelTop = seen - p.offsetHeight; // where the panel appears on screen
    const pr = p.getBoundingClientRect(), br = b.getBoundingClientRect();
    const boxTop = br.top - pr.top + panelTop; // measured against the panel, so any viewport frame works
    const nav = document.querySelector(".nav")?.getBoundingClientRect().height ?? 0;
    const room = panelTop - nav;
    // leave the page alone if the box can already be seen
    if (boxTop >= nav && boxTop + br.height <= panelTop) return;
    const want = br.height < room ? nav + (room - br.height) / 2 : nav + 8;
    window.scrollBy({ top: boxTop - want, behavior: "instant" });
  }, [pin]);

  // Keep the panel just above the keyboard.
  useLayoutEffect(() => {
    // extra room at the end of the page, so even the last lines can scroll above the keyboard
    const pad = document.createElement("div");
    pad.dataset.pinUi = "";
    pad.style.height = `${window.innerHeight}px`;
    document.body.appendChild(pad);

    const vv = window.visualViewport;
    let timers: number[] = [];
    const place = () => {
      const p = panel.current;
      if (!p || holding.current) return;
      const bottomOfScreen = vv ? vv.offsetTop + vv.height : window.innerHeight;
      p.style.transform = `translateY(${bottomOfScreen - p.offsetHeight}px)`;
    };
    const settle = () => {
      place();
      timers.forEach(clearTimeout);
      // the keyboard animates; look again once it has finished
      timers = [60, 350].map((ms) => window.setTimeout(() => { place(); reveal(); }, ms));
    };
    settle();
    vv?.addEventListener("resize", settle);
    vv?.addEventListener("scroll", place);
    window.addEventListener("resize", settle);
    const ro = new ResizeObserver(place);
    ro.observe(panel.current!);
    return () => {
      timers.forEach(clearTimeout);
      vv?.removeEventListener("resize", settle);
      vv?.removeEventListener("scroll", place);
      window.removeEventListener("resize", settle);
      ro.disconnect();
      pad.remove();
    };
  }, [reveal]);

  useEffect(() => {
    if (!touch()) field.current?.focus({ preventScroll: true });
  }, []);

  // iOS pans the page to "reveal" a field focused near the bottom, and decides that just after
  // the keyboard arrives (which can be well over half a second after focus). So the panel waits,
  // unseen, at the top of the screen until then, and only then drops to just above the keyboard.
  const focusInPlace = (e: React.TouchEvent) => {
    const f = field.current!, p = panel.current!;
    if (document.activeElement === f) return;
    e.preventDefault();
    p.style.transform = `translateY(${window.visualViewport?.offsetTop ?? 0}px)`;
    p.style.opacity = "0";
    const vv = window.visualViewport;
    const release = () => {
      holding.current = 0;
      vv?.removeEventListener("resize", arrived);
      p.style.opacity = "";
      window.dispatchEvent(new Event("resize")); // place the panel and reveal the box
    };
    const arrived = () => {
      clearTimeout(holding.current);
      holding.current = window.setTimeout(release, 250);
    };
    clearTimeout(holding.current);
    holding.current = window.setTimeout(release, 1200); // no on-screen keyboard to wait for
    vv?.addEventListener("resize", arrived, { once: true });
    f.focus({ preventScroll: true });
    f.setSelectionRange(f.value.length, f.value.length);
  };

  useEffect(() => () => clearTimeout(holding.current), []);

  // put the keyboard away before the page is scrolled back
  const leave = (then: () => void) => () => { field.current?.blur(); then(); };

  const save = () =>
    start(async () => {
      try {
        const r = await createChange(text, pin.text);
        if (r.error) return setError(r.error);
        field.current?.blur();
        onSaved();
      } catch {
        setError("Couldn't reach the server. Your text is still here.");
      }
    });

  return createPortal(
    <>
      <Marker pin={pin} boxRef={box} panel={panel} />
      <div data-pin-ui ref={panel} className="pin-panel" role="dialog" aria-label="Describe the change">
        <textarea
          ref={field}
          rows={3}
          value={text}
          maxLength={4000}
          placeholder="What should change here?"
          aria-label="What should change here?"
          onTouchEnd={focusInPlace}
          onChange={(e) => setText(e.target.value)}
        />
        {error && <p className="pin-err">{error}</p>}
        <div className="pin-actions mono">
          <button type="button" onClick={leave(onCancel)}>Cancel</button>
          <button type="button" onClick={leave(onReselect)}>Reselect</button>
          <button type="button" className="pin-go" disabled={pending || !text.trim()} onClick={save}>{pending ? "Saving…" : "Save"}</button>
        </div>
      </div>
    </>,
    document.body,
  );
}

function Selector({ onBox, onCancel, toggle }: { onBox: (box: Rect) => void; onCancel: () => void; toggle: React.RefObject<HTMLButtonElement> }) {
  const [drag, setDrag] = useState<Rect | null>(null);
  const from = useRef<{ x: number; y: number; id: number } | null>(null);
  const layer = useRef<HTMLDivElement>(null);

  const rectTo = (x: number, y: number): Rect => {
    const s = from.current!;
    return { left: Math.min(s.x, x), top: Math.min(s.y, y), width: Math.abs(x - s.x), height: Math.abs(y - s.y) };
  };

  return createPortal(
    <div
      data-pin-ui
      ref={layer}
      className="pin-select"
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button > 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerMove={(e) => from.current?.id === e.pointerId && setDrag(rectTo(e.clientX, e.clientY))}
      onPointerCancel={() => { from.current = null; setDrag(null); }}
      onPointerUp={(e) => {
        if (from.current?.id !== e.pointerId) return;
        const box = rectTo(e.clientX, e.clientY);
        from.current = null;
        setDrag(null);
        if (box.width >= 12 && box.height >= 12) {
          layer.current!.style.display = "none"; // so we can see what's underneath
          return onBox(box);
        }
        // a plain tap on the crosshair (which sits under this layer) switches it off
        const t = toggle.current?.getBoundingClientRect();
        if (t && e.clientX >= t.left && e.clientX <= t.right && e.clientY >= t.top && e.clientY <= t.bottom) onCancel();
      }}
    >
      {drag && <div className="pin-drag" style={drag} />}
      <p className="pin-hint mono">Drag a box over what should change. Tap ⌖<span className="pin-esc"> or press Esc</span> to cancel.</p>
    </div>,
    document.body,
  );
}

export default function PinMode() {
  const enabled = usePinSetting();
  const path = usePathname();
  const [phase, setPhase] = useState<Phase>({ name: "off" });
  const startedAt = useRef(0);
  const [slot, setSlot] = useState<Element | null>(null); // header spot for the crosshair
  useEffect(() => setSlot(document.getElementById("pin-slot")), []);
  const toggle = useRef<HTMLButtonElement>(null);

  // leaving the page, or switching the mode off, drops anything half done
  const [seen, setSeen] = useState({ path, enabled });
  if (seen.path !== path || seen.enabled !== enabled) {
    setSeen({ path, enabled });
    setPhase({ name: "off" });
  }

  // put the page back where it was; again after the keyboard has gone, which can move it
  const restore = () => {
    const y = startedAt.current;
    const go = () => window.scrollTo({ top: y, behavior: "instant" });
    requestAnimationFrame(go);
    setTimeout(go, 350);
  };
  const cancel = () => { if (phase.name === "typing") restore(); setPhase({ name: "off" }); };

  const cancelRef = useRef(cancel);
  useEffect(() => { cancelRef.current = cancel; });
  const active = phase.name === "selecting" || phase.name === "typing";
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cancelRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  useEffect(() => {
    if (phase.name !== "saved") return;
    const t = setTimeout(() => setPhase({ name: "off" }), 2500);
    return () => clearTimeout(t);
  }, [phase.name]);

  if (!enabled || !slot) return null;
  return (
    <>
      {createPortal(<button
        ref={toggle}
        type="button"
        data-pin-ui
        className="pill pin-switch"
        aria-label="Pinpoint a change"
        aria-pressed={active}
        onClick={() => {
          if (active) return cancel();
          startedAt.current = window.scrollY;
          setPhase({ name: "selecting" });
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="7" />
          <path d="M12 1.5v7M12 15.5v7M1.5 12h7M15.5 12h7" />
        </svg>
      </button>, slot)}
      {phase.name === "selecting" && <Selector toggle={toggle} onCancel={cancel} onBox={(box) => setPhase({ name: "typing", pin: pinTo(box) })} />}
      {phase.name === "typing" && (
        <Composer
          pin={phase.pin}
          onCancel={cancel}
          onReselect={() => { restore(); setPhase({ name: "selecting" }); }}
          onSaved={() => { restore(); setPhase({ name: "saved" }); }}
        />
      )}
      {phase.name === "saved" && createPortal(<p data-pin-ui className="pin-saved mono" role="status">Saved to Changes</p>, document.body)}
    </>
  );
}
