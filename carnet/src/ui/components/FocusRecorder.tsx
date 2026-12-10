import { useEffect, useRef } from "react";
import { dayOf } from "../../core/dates";
import { addFocusLine, focusLines, journalPath } from "../../core/journal";
import { noteFor } from "../../core/views";
import { useToday, useWs } from "../context";
import { doneWritten, useFocus } from "../focus";

const MIN = 60_000;
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/**
 * Writes each focus session finished in the note of the day it started (« ## Concentration »), so
 * the history goes with the journal to every device. A line already there is not written twice
 * (two tabs, or a session ended while the Carnet was closed).
 */
export function FocusRecorder() {
  const ws = useWs();
  const today = useToday();
  const { pending } = useFocus();
  const busy = useRef(false);
  useEffect(() => {
    if (!pending.length || busy.current) return;
    busy.current = true;
    void (async () => {
      const written: number[] = [];
      try {
        for (const d of pending) {
          const begin = new Date(d.fin - d.minutes * MIN);
          const day = dayOf(begin);
          const heure = hhmm(begin);
          const note = noteFor(ws, day, today).content;
          if (!focusLines(note).some((f) => f.heure === heure && f.minutes === d.minutes)) await ws.write(journalPath(day), addFocusLine(note, { heure, minutes: d.minutes, sujet: d.sujet }));
          written.push(d.fin);
        }
      } finally {
        busy.current = false;
        // What was not written stays in the queue for the next try.
        doneWritten(written);
      }
    })();
  }, [pending, ws, today]);
  return null;
}
