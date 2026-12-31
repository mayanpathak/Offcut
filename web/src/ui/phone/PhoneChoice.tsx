// App (docs/app §8.5a, D-1075; P515): a recording that could stay whole asks what it should become. It stands at the gate's
// place, once the gate has nothing left to say, and names the shorts that go when another video takes their place.

import { useEffect, useState } from "react";

import { messages } from "../../copy/messages";
import { phoneWords } from "../../copy/phone-words";
import { shortsCopy } from "../../copy/shorts";
import { useSourceStore } from "../../state/source-store";
import { canBeOneVideo, chooseOneVideo, roomForOneVideo, startOneVideo } from "../../usecases/one-video";
import { SourceGate } from "../components/SourceGate";
import styles from "./long-video.module.css";
import { useStylings } from "./use-stylings";

const words = phoneWords.oneVideo;

function Choice({ durationMs, onShorts }: { durationMs: number; onShorts: () => void }) {
  const replaces = useSourceStore((s) => s.replaces);
  const [room, setRoom] = useState(true);
  const [busy, setBusy] = useState(false);
  const uses = useStylings(durationMs);
  useEffect(() => {
    let live = true;
    void roomForOneVideo(durationMs).then((is) => { if (live) setRoom(is); });
    return () => { live = false; };
  }, [durationMs]);
  // Room may have gone, or been made, while the question stood here.
  const one = async (): Promise<void> => {
    setBusy(true);
    const is = await roomForOneVideo(durationMs);
    setRoom(is);
    if (is) await startOneVideo();
    setBusy(false);
  };
  return (
    <section data-testid="phone-choice">
      <h2 className={styles.question}>{words.question}</h2>
      {replaces === null ? null : <p className={styles.said} data-testid="source-replaces">{shortsCopy.replace(replaces.count, replaces.since)}</p>}
      <button type="button" className={styles.way} disabled={busy} aria-describedby={room ? undefined : "one-video-room"} onClick={() => { void one(); }} data-testid="choose-one">
        <strong>{words.one}</strong>
        <span>{words.oneSays}</span>
        {uses === undefined ? null : <span data-testid="one-video-uses">{uses}</span>}
      </button>
      {room ? null : <p className={styles.said} id="one-video-room" role="alert">{words.noRoom}</p>}
      <button type="button" className={styles.way} disabled={busy} onClick={() => { chooseOneVideo("shorts"); onShorts(); }} data-testid="choose-shorts">
        <strong>{words.shorts}</strong>
        <span>{words.shortsSay}</span>
      </button>
      <p className={styles.said}>{messages.long.gate.sends}</p>
    </section>
  );
}

/** The gate, and the question in its place where there is one. */
export function PhoneGate({ onSignIn }: { onSignIn: () => void }) {
  const ready = useSourceStore((s) => s.status === "gated" && s.gate?.reason === "ready");
  const durationMs = useSourceStore((s) => s.info?.duration);
  const [shorts, setShorts] = useState(false);
  if (ready && !shorts && durationMs !== undefined && canBeOneVideo(durationMs)) {
    return <Choice durationMs={durationMs} onShorts={() => { setShorts(true); }} />;
  }
  return <SourceGate onSignIn={onSignIn} />;
}
