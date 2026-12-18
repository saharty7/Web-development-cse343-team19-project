import ProfileLink from "../components/ProfileLink";
import { SafetyButton } from "../components/UserSafety";
import { ProfileShowcase } from "../components/ProfileRewards";
import ZoomImage from "../components/ZoomImage";
import { useConfirm } from "../hooks/useConfirm";
import Skeleton from "../components/Skeleton";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  deleteMessage,
  editMessage,
  getChatAttachment,
  getMessages,
  listConversations,
  markConversationRead,
  openConversation,
  setConversationTheme,
  sendMessage,
  toggleMessageReaction,
  uploadChatAttachment,
} from "../api/chat";
import Avatar from "../components/Avatar";
import { useAuth } from "../hooks/useAuth";
import { searchAll } from "../api/search";
import { useDebouncedValue } from "../hooks/useDebouncedValue";

const EDIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTACHMENT_BYTES = 12 * 1024 * 1024;
const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const GIFS = [
  "https://media.giphy.com/media/111ebonMs90YLu/giphy.gif",
  "https://media.giphy.com/media/xT0xeJpnrWC4XWblEk/giphy.gif",
  "https://media.giphy.com/media/10JhviFuU2gWD6/giphy.gif",
];
const GIPHY_KEY = (import.meta.env.VITE_GIPHY_API_KEY || "").trim();
const CHAT_THEMES = {
  classic: { background: "bg-white", own: "bg-orange-100", other: "bg-cream", accent: "#e85d2a" },
  ocean: { background: "bg-sky-50", own: "bg-sky-200", other: "bg-white", accent: "#2581a8" },
  lavender: { background: "bg-violet-50", own: "bg-violet-200", other: "bg-white", accent: "#8356a8" },
  mint: { background: "bg-emerald-50", own: "bg-emerald-100", other: "bg-white", accent: "#398a67" },
};

function ComposerIcon({ name }) {
  const paths = {
    camera: <><path d="M4 7.5h3l1.3-2h7.4l1.3 2h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
    gallery: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="9.5" r="1.5" /><path d="m5 17 4.5-4 3 2.5 2.5-2 4 3.5" /></>,
    file: <><path d="M7 3.5h7l4 4V20H7z" /><path d="M14 3.5V8h4M10 12h5M10 15.5h5" /></>,
    mic: <><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-3 0h6" /></>,
    stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
    discard: <><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" /></>,
    rerecord: <><path d="M20 7v5h-5" /><path d="M19 12a7 7 0 1 1-2-5l3 5" /></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">{paths[name]}</svg>;
}

function ActionIcon({ name }) {
  const paths = {
    plus: <path d="M12 5v14M5 12h14" />,
    more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
    edit: <><path d="m4 16.5-.8 4.3 4.3-.8L19 8.5 15.5 5z" /><path d="m13.8 6.8 3.4 3.4" /></>,
    delete: <><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" /></>,
    play: <path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none" />,
    pause: <><path d="M8 5h3v14H8z" fill="currentColor" stroke="none" /><path d="M14 5h3v14h-3z" fill="currentColor" stroke="none" /></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">{paths[name]}</svg>;
}

function ChatThemeDoodles({ color }) {
  return <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.075] transition-opacity duration-500" viewBox="0 0 260 210" preserveAspectRatio="xMidYMid slice">
    <defs><pattern id="chat-doodles" width="260" height="210" patternUnits="userSpaceOnUse">
      <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 37c8-11 17-11 24 0s16 11 24 0 17-11 25 0" />
        <path d="M166 26c8-10 20-10 27 0l6 8-6 8c-7 10-19 10-27 0l-6-8z" />
        <circle cx="48" cy="128" r="18" /><path d="M41 125h.5m12 0h.5m-13 7c4 5 9 5 13 0" />
        <path d="m164 106 4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" />
        <path d="M201 160c0-12 9-20 21-20h14c12 0 20 8 20 20s-8 20-20 20h-10l-11 8 2-10c-10-3-16-9-16-18z" />
        <path d="M97 170c7-9 15-9 22 0s15 9 22 0" />
      </g>
    </pattern></defs>
    <rect width="100%" height="100%" fill="url(#chat-doodles)" />
  </svg>;
}

function CameraCapture({ onCapture, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is unavailable in this browser or connection.");
      return undefined;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      .then((stream) => {
        if (!active) { stream.getTracks().forEach((track) => track.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      })
      .catch(() => setError("Camera access was blocked or is unavailable. Check browser permissions."));
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function capture() {
    const video = videoRef.current;
    if (!video?.videoWidth || !video?.videoHeight) { setError("The camera is not ready yet."); return; }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (blob) onCapture(new File([blob], `photo-${Date.now()}.jpg`, { type: "image/jpeg" }));
      else setError("Could not capture this photo.");
    }, "image/jpeg", 0.9);
  }

  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Take a photo">
    <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white p-3 shadow-xl">
      <div className="flex items-center justify-between px-1 pb-3"><h2 className="font-bold">Take a photo</h2><button type="button" onClick={onClose} className="button-secondary min-h-9 px-3 py-1 text-sm">Close</button></div>
      {error ? <div className="grid min-h-64 place-items-center p-5 text-center text-sm text-red-700">{error}</div> : <video ref={videoRef} autoPlay muted playsInline className="max-h-[65vh] w-full rounded-xl bg-black object-contain" />}
      <button type="button" onClick={capture} disabled={Boolean(error)} className="button-primary mt-3 w-full">Capture photo</button>
    </div>
  </div>;
}

function AudioWaveform({ stream, onLevel }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    if (!stream || !canvasRef.current) return undefined;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return undefined;
    const context = new AudioContextClass();
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    const source = context.createMediaStreamSource(stream);
    source.connect(analyser);
    context.resume().catch(() => {});
    const samples = new Uint8Array(analyser.frequencyBinCount);
    const canvas = canvasRef.current;
    const drawing = canvas.getContext("2d");
    let frame;
    const draw = () => {
      const bounds = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(bounds.width * ratio) || canvas.height !== Math.round(bounds.height * ratio)) {
        canvas.width = Math.round(bounds.width * ratio);
        canvas.height = Math.round(bounds.height * ratio);
      }
      drawing.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawing.clearRect(0, 0, bounds.width, bounds.height);
      analyser.getByteTimeDomainData(samples);
      let energy = 0;
      for (let index = 0; index < samples.length; index += 1) energy += ((samples[index] - 128) / 128) ** 2;
      onLevel(Math.sqrt(energy / samples.length) > 0.015);
      const count = 48;
      const slot = bounds.width / count;
      drawing.fillStyle = "#e85d2a";
      for (let index = 0; index < count; index += 1) {
        const sampleIndex = Math.floor(index * samples.length / count);
        const amplitude = Math.abs(samples[sampleIndex] - 128) / 128;
        const height = Math.max(3, amplitude * bounds.height * 1.8);
        drawing.beginPath();
        drawing.roundRect(index * slot + 1, (bounds.height - height) / 2, Math.max(2, slot - 2), height, 2);
        drawing.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      source.disconnect();
      context.close().catch(() => {});
    };
  }, [stream, onLevel]);
  return <canvas ref={canvasRef} aria-label="Live microphone waveform" className="h-10 min-w-0 flex-1" />;
}

function errorText(error, fallback) {
  return error?.response?.data?.error?.message || fallback;
}

function attachmentObjectId(message) {
  return typeof message.attachmentId === "object"
    ? message.attachmentId?._id
    : message.attachmentId;
}

function Attachment({ message }) {
  const [url, setUrl] = useState("");
  const attachmentId = attachmentObjectId(message);
  useEffect(() => {
    setUrl("");
    if (!attachmentId) return undefined;
    let active = true;
    let objectUrl;
    getChatAttachment(attachmentId).then((blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => setUrl(""));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachmentId]);

  if (!url) return <p className="mt-2 text-xs text-muted">Loading attachment…</p>;
  if (message.type === "image")
    return <ZoomImage src={url} alt="Shared image" className="mt-2 max-h-80 max-w-full rounded-xl object-contain" />;
  if (message.type === "video")
    return <ZoomImage video src={url} className="max-h-80 max-w-full rounded-xl" alt="Shared video" />;
  return <a className="text-link mt-2 inline-block" href={url} download={message.attachmentId?.filename || "shared-file"}>Download {message.attachmentId?.filename || "shared file"}</a>;
}

function makeFallbackWaveform(seed) {
  let value = [...String(seed || "voice")].reduce((sum, character) => sum + character.charCodeAt(0), 0) || 13;
  return Array.from({ length: 48 }, () => {
    value = (value * 9301 + 49297) % 233280;
    return 9 + Math.round((value / 233280) * 25);
  });
}

function formatAudioTime(value) {
  const seconds = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function formatBytes(value) {
  if (value < 1024 * 1024) return `${Math.max(1, Math.ceil(value / 1024))} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function VoiceNotePlayer({ message, readStatus }) {
  const audioRef = useRef(null);
  const [url, setUrl] = useState("");
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [waveform, setWaveform] = useState(() => makeFallbackWaveform(message._id));
  const attachmentId = attachmentObjectId(message);
  const progress = duration > 0 ? currentTime / duration : 0;

  // Keep the playhead in sync while audio is playing. `timeupdate` alone is
  // emitted infrequently by some browsers, which makes the marker look stuck.
  useEffect(() => {
    if (!playing) return undefined;

    let frameId;
    const updatePlayhead = () => {
      const audio = audioRef.current;
      if (!audio) return;
      setCurrentTime(audio.currentTime);
      if (!audio.paused && !audio.ended) {
        frameId = window.requestAnimationFrame(updatePlayhead);
      }
    };

    frameId = window.requestAnimationFrame(updatePlayhead);
    return () => window.cancelAnimationFrame(frameId);
  }, [playing, url]);

  useEffect(() => {
    let active = true;
    let objectUrl;
    if (!attachmentId) return undefined;
    getChatAttachment(attachmentId).then(async (blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      try {
        const decoded = await context.decodeAudioData(await blob.arrayBuffer());
        if (!active) return;
        if (Number.isFinite(decoded.duration) && decoded.duration > 0) setDuration(decoded.duration);
        const samples = decoded.getChannelData(0);
        const count = 48;
        const chunkSize = Math.max(1, Math.floor(samples.length / count));
        const peaks = Array.from({ length: count }, (_, index) => {
          let peak = 0;
          const end = Math.min(samples.length, (index + 1) * chunkSize);
          for (let cursor = index * chunkSize; cursor < end; cursor += 1) peak = Math.max(peak, Math.abs(samples[cursor]));
          return 8 + Math.round(peak * 35);
        });
        setWaveform(peaks);
      } catch {
        // Keep the stable fallback waveform if this browser cannot decode the codec.
      } finally {
        context.close().catch(() => {});
      }
    }).catch(() => setUrl(""));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachmentId]);

  function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) audio.play().catch(() => setPlaying(false));
    else audio.pause();
  }

  function cyclePlaybackRate() {
    const rates = [1, 1.5, 2];
    const nextRate = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(nextRate);
    if (audioRef.current) audioRef.current.playbackRate = nextRate;
  }

  function seek(event) {
    if (!audioRef.current || !duration) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const nextTime = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)) * duration;
    audioRef.current.currentTime = nextTime;
    setCurrentTime(nextTime);
  }

  const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(message.createdAt));
  return <div className="mt-1 min-w-[17rem] max-w-[20rem]">
    {!url ? <p className="py-3 text-xs text-muted">Loading voice note…</p> : <>
      <div className="flex items-center gap-2.5">
        <Avatar username={message.senderId?.username || "user"} avatarUrl={message.senderId?.avatarUrl} />
        <button type="button" onClick={togglePlayback} aria-label={playing ? "Pause voice note" : "Play voice note"} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink hover:bg-black/5"><ActionIcon name={playing ? "pause" : "play"} /></button>
        <button type="button" onClick={seek} onKeyDown={(event) => { if ((event.key === "ArrowRight" || event.key === "ArrowLeft") && audioRef.current) { event.preventDefault(); audioRef.current.currentTime = Math.max(0, Math.min(duration, currentTime + (event.key === "ArrowRight" ? 5 : -5))); } }} aria-label="Seek voice note" aria-valuemin={0} aria-valuemax={duration || 0} aria-valuenow={currentTime} role="slider" tabIndex={0} className="relative flex h-10 min-w-0 flex-1 items-center gap-[2px] overflow-hidden">
          {waveform.map((height, index) => <span key={index} className={`min-w-[2px] flex-1 rounded-full transition-colors ${index / waveform.length <= progress ? "bg-sky-600" : "bg-emerald-800/50"}`} style={{ height: `${height}px` }} />)}
          <span aria-hidden="true" className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-600 shadow" style={{ left: `${Math.min(100, Math.max(0, progress * 100))}%` }} />
        </button>
      </div>
      <audio ref={audioRef} src={url} preload="metadata" className="hidden" onLoadedMetadata={(event) => { const value = event.currentTarget.duration; if (Number.isFinite(value) && value > 0) setDuration(value); }} onDurationChange={(event) => { const value = event.currentTarget.duration; if (Number.isFinite(value) && value > 0) setDuration(value); }} onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)} onSeeked={(event) => setCurrentTime(event.currentTarget.currentTime)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setCurrentTime(0); }} />
      <div className="mt-1 flex items-center justify-between pl-[3.4rem] text-[10px] text-muted">
        <span className="flex items-center gap-2"><button type="button" onClick={cyclePlaybackRate} aria-label={`Playback speed ${playbackRate} times; change speed`} className="rounded px-1 py-0.5 font-bold text-ink hover:bg-black/5">{playbackRate}×</button><span>{playing ? formatAudioTime(currentTime) : formatAudioTime(duration)}</span></span>
        <span>{time}{readStatus && <span className="ml-1 font-semibold text-sky-700">{readStatus}</span>}</span>
      </div>
    </>}
  </div>;
}

function MessageBubble({ message, own, onEdit, onDelete, onReact, themeClass, readStatus }) {
  const [editing, setEditing] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const pickerRef = useRef(null);
  useLayoutEffect(() => {
    const picker = pickerRef.current;
    const chat = picker?.closest("[data-chat-scroll]");
    if (!reactionsOpen || !chat) return;
    const anchor = picker.parentElement;
    function position() {
      const bounds = chat.getBoundingClientRect();
      const button = anchor.getBoundingClientRect();
      const inset = 6;
      picker.style.maxWidth = Math.max(0, chat.clientWidth - 2 * inset) + "px";
      const rightLimit = bounds.left + chat.clientWidth - inset - picker.offsetWidth;
      const desired = button.left + (button.width - picker.offsetWidth) / 2;
      const left = Math.max(bounds.left + inset, Math.min(desired, rightLimit));
      picker.style.left = left - button.left + "px";
      const above = button.top - bounds.top;
      const below = bounds.top + chat.clientHeight - button.bottom;
      picker.style.top = below < picker.offsetHeight + inset && above > below
        ? -(picker.offsetHeight + 4) + "px"
        : "calc(100% + 4px)";
    }
    function dismiss(event) {
      if (!anchor.contains(event.target)) setReactionsOpen(false);
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(chat);
    observer.observe(picker);
    observer.observe(anchor.closest("article"));
    chat.addEventListener("scroll", position);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      observer.disconnect();
      chat.removeEventListener("scroll", position);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [reactionsOpen]);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [body, setBody] = useState(message.body || "");
  const [error, setError] = useState("");
  const canEdit = own && !message.deletedAt && Date.now() - Date.parse(message.createdAt) < EDIT_WINDOW_MS;
  const reactionsByEmoji = new Map();
  for (const { emoji, userId } of message.reactions ?? []) {
    if (!reactionsByEmoji.has(emoji)) reactionsByEmoji.set(emoji, []);
    reactionsByEmoji.get(emoji).push(userId);
  }

  async function saveEdit(event) {
    event.preventDefault();
    setError("");
    try {
      await onEdit(message._id, body);
      setEditing(false);
    } catch (err) {
      setError(errorText(err, "Could not edit this message."));
    }
  }

  return (
    <article className={`group relative my-1 w-fit max-w-[88%] rounded-xl px-3 py-2 transition-colors duration-300 sm:max-w-[75%] ${own ? `ml-auto ${themeClass.own}` : `mr-auto ${themeClass.other}`}`}>
      {!message.deletedAt && !editing && <div className={`absolute -right-2 -top-3 flex items-center gap-1 transition-opacity ${reactionsOpen || actionsOpen ? "z-30" : "z-20 sm:pointer-events-none sm:opacity-0 sm:group-hover:pointer-events-auto sm:group-hover:opacity-100 sm:group-focus-within:pointer-events-auto sm:group-focus-within:opacity-100"}`}>
        <div className="relative">
          <button type="button" aria-label="Add reaction" aria-expanded={reactionsOpen} onClick={() => { setActionsOpen(false); setReactionsOpen((open) => !open); }} className="grid h-7 w-7 place-items-center rounded-full border border-sand bg-white text-sm font-bold shadow-sm hover:text-brand"><ActionIcon name="plus" /></button>
          {reactionsOpen && <div ref={pickerRef} className="absolute flex w-max flex-wrap justify-center rounded-3xl border border-sand bg-white p-1 shadow-lg">
            {REACTIONS.map((emoji) => <button key={emoji} type="button" onClick={() => { onReact(message._id, emoji); setReactionsOpen(false); }} aria-label={`React ${emoji}`} className="grid h-8 w-8 place-items-center rounded-full text-lg hover:bg-cream">{emoji}</button>)}
          </div>}
        </div>
        {own && <div className="relative">
          <button type="button" aria-label="More message actions" aria-expanded={actionsOpen} onClick={() => { setReactionsOpen(false); setActionsOpen((open) => !open); }} className="grid h-7 w-7 place-items-center rounded-full border border-sand bg-white shadow-sm hover:text-brand"><ActionIcon name="more" /></button>
          {actionsOpen && <div className="absolute right-0 top-full mt-1 min-w-36 rounded-lg border border-sand bg-white p-1 shadow-lg">
            {canEdit && <button type="button" onClick={() => { setBody(message.body || ""); setEditing(true); setActionsOpen(false); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-cream"><ActionIcon name="edit" /> Edit</button>}
            <button type="button" onClick={() => { setActionsOpen(false); onDelete(message._id); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50"><ActionIcon name="delete" /> Delete</button>
          </div>}
        </div>}
      </div>}
      {message.deletedAt ? (
        <p className="text-sm italic text-muted">This message was deleted</p>
      ) : editing ? (
        <form onSubmit={saveEdit} className="space-y-2">
          <textarea autoFocus rows={2} maxLength={2000} value={body} onChange={(event) => setBody(event.target.value)} className="field min-w-[14rem] bg-white" />
          {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
          <div className="flex gap-2"><button className="button-primary min-h-8 px-3 py-1 text-xs">Save</button><button type="button" onClick={() => setEditing(false)} className="button-secondary min-h-8 px-3 py-1 text-xs">Cancel</button></div>
        </form>
      ) : (
        <>
          {message.body && <p className="whitespace-pre-wrap break-words text-sm">{message.body}</p>}
          {message.type === "gif" && <ZoomImage src={message.gifUrl} alt="Shared GIF" loading="lazy" className="mt-2 max-h-72 max-w-full rounded-xl object-contain" />}
          {message.type === "voice" && <VoiceNotePlayer message={message} readStatus={readStatus} />}
          {["image", "video", "file"].includes(message.type) && <Attachment message={message} />}
          {reactionsByEmoji.size > 0 && <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {Array.from(reactionsByEmoji, ([emoji, users]) => {
              const mine = users.some((user) => user && (user._id ?? user) === message.currentUserId);
              const names = users.map((user) => user?.username ? `u/${user.username}` : "Unknown user");
              return (
                <button
                  key={emoji}
                  type="button"
                  aria-pressed={mine}
                  onClick={() => onReact(message._id, emoji)}
                  className={`inline-flex items-center gap-1 rounded-full border bg-white px-2 py-0.5 text-xs ${mine ? "border-brand" : "border-sand"}`}
                  title={names.join(", ")}
                >
                  {emoji} <span className="font-semibold tabular-nums">{users.length}</span>
                </button>
              );
            })}
          </div>}
          {message.type !== "voice" && <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-muted">
            {message.editedAt && <span>Edited ·</span>}
            <time dateTime={message.createdAt}>{new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(message.createdAt))}</time>
            {readStatus && <span className="font-semibold text-sky-700">{readStatus}</span>}
          </div>}
        </>
      )}
    </article>
  );
}

export default function ChatPage() {
  const ask = useConfirm();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [newUsername, setNewUsername] = useState("");
  const [userSearchOpen, setUserSearchOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [fileError, setFileError] = useState("");
  const [gifOpen, setGifOpen] = useState(false);
  const [gifSearch, setGifSearch] = useState("");
  const [gifs, setGifs] = useState(GIFS.map((url, index) => ({ id: `fallback-${index}`, url, title: "GIF" })));
  const [gifLoading, setGifLoading] = useState(false);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordingError, setRecordingError] = useState("");
  const [voiceDraft, setVoiceDraft] = useState(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState("");
  const [recordingStream, setRecordingStream] = useState(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [hasAudioInput, setHasAudioInput] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [chatTheme, setChatTheme] = useState("classic");
  const [pending, setPending] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSize, setUploadSize] = useState(0);
  const [uploadLabel, setUploadLabel] = useState("Uploading file");
  const recorderRef = useRef(null);
  const recordingFailedRef = useRef(false);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const fileRef = useRef(null);
  const galleryRef = useRef(null);
  const bottomRef = useRef(null);
  const startingRef = useRef("");
  const recordingStartedRef = useRef(0);
  const hasAudioInputRef = useRef(false);
  const readMarkerRef = useRef("");
  const updateAudioLevel = useCallback((hasInput) => {
    hasAudioInputRef.current = hasInput;
    setHasAudioInput(hasInput);
  }, []);
  const toUsername = searchParams.get("to")?.trim().toLowerCase();
  const selectedId = searchParams.get("conversation");
  const currentChat = useRef(selectedId);
  useEffect(() => {
    currentChat.current = selectedId;
    setDraft("");
    setAttachment(null);
    setFileError("");
    setVoiceDraft(null);
    setGifOpen(false);
    setCameraOpen(false);
    setRecordingError("");
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, [selectedId]);

  useEffect(() => {
    if (!attachment?.file || attachment.type === "file") return undefined;
    const url = URL.createObjectURL(attachment.file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [attachment]);
  const debouncedUsername = useDebouncedValue(newUsername.trim(), 250);
  const userSearch = useQuery({
    queryKey: ["chat-user-search", debouncedUsername],
    queryFn: ({ signal }) => searchAll(debouncedUsername, "users", signal),
    enabled: userSearchOpen && debouncedUsername.length > 0,
    staleTime: 15000,
    retry: false,
  });

  const conversations = useQuery({
    queryKey: ["chat-conversations"],
    queryFn: ({ signal }) => listConversations(signal),
    refetchInterval: 30000,
  });
  const activeConversation = conversations.data?.find((item) => item._id === selectedId);
  // Reset the composer and release the microphone if a block hides the open chat.
  useEffect(() => {
    if (selectedId && !toUsername && conversations.isSuccess && !conversations.isFetching && !activeConversation) {
      setSearchParams({}, { replace: true });
    }
  }, [selectedId, toUsername, conversations.isSuccess, conversations.isFetching, activeConversation, setSearchParams]);
  const themeClass = CHAT_THEMES[chatTheme] || CHAT_THEMES.classic;
  const messages = useQuery({
    queryKey: ["chat-messages", selectedId],
    queryFn: ({ signal }) => getMessages(selectedId, signal),
    enabled: Boolean(activeConversation),
    refetchInterval: 5000,
  });
  const messageCount = messages.data?.messages?.length || 0;
  const startMutation = useMutation({ mutationFn: openConversation });
  const cacheConversation = useCallback((conversation) => {
    queryClient.setQueryData(["chat-conversations"], (current = []) => {
      if (current.some((item) => item._id === conversation._id)) return current;
      return [conversation, ...current];
    });
  }, [queryClient]);

  useEffect(() => {
    if (!toUsername) {
      startingRef.current = "";
      return;
    }
    if (startingRef.current === toUsername) return;
    startingRef.current = toUsername;
    startMutation.mutate(toUsername, {
      onSuccess: (conversation) => {
        cacheConversation(conversation);
        queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
        setSearchParams({ conversation: conversation._id }, { replace: true });
      },
      onError: (err) => {
        setError(errorText(err, "Could not start this conversation."));
        setSearchParams({}, { replace: true });
      },
    });
  }, [toUsername, startMutation, queryClient, setSearchParams, cacheConversation]);

  useEffect(() => {
    if (messageCount) bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messageCount, selectedId]);

  useEffect(() => {
    setChatTheme(activeConversation?.theme || "classic");
  }, [selectedId, activeConversation?.theme]);

  useEffect(() => {
    const markRead = () => {
      if (!activeConversation || !selectedId || minimized || document.visibilityState !== "visible" || !messages.data?.messages) return;
      const latestId = messages.data.messages.at(-1)?._id || "empty";
      const marker = `${selectedId}:${latestId}`;
      if (readMarkerRef.current === marker) return;
      readMarkerRef.current = marker;
      markConversationRead(selectedId)
        .then(() => queryClient.invalidateQueries({ queryKey: ["chat-conversations"] }))
        .catch((err) => setError(errorText(err, "Could not update read status.")));
    };
    markRead();
    document.addEventListener("visibilitychange", markRead);
    return () => document.removeEventListener("visibilitychange", markRead);
  }, [messages.data, selectedId, minimized, queryClient, activeConversation]);

  useEffect(() => {
    if (!gifOpen || !GIPHY_KEY) return undefined;
    const timer = setTimeout(async () => {
      setGifLoading(true);
      try {
        const endpoint = gifSearch.trim()
          ? `https://api.giphy.com/v1/gifs/search?api_key=${GIPHY_KEY}&q=${encodeURIComponent(gifSearch.trim())}&limit=12&rating=pg-13`
          : `https://api.giphy.com/v1/gifs/trending?api_key=${GIPHY_KEY}&limit=12&rating=pg-13`;
        const response = await fetch(endpoint);
        const payload = await response.json();
        if (response.ok && Array.isArray(payload.data)) setGifs(payload.data.map((gif) => ({ id: gif.id, url: gif.images.fixed_height.url, title: gif.title || "GIF" })));
      } catch { /* Keep the built-in GIF choices available if Giphy is offline. */ }
      finally { setGifLoading(false); }
    }, 250);
    return () => clearTimeout(timer);
  }, [gifOpen, gifSearch]);

  const messageMutation = useMutation({
    mutationFn: sendMessage,
    onSuccess: (_, { conversationId }) => {
      if (currentChat.current === conversationId) {
        setDraft("");
        setAttachment(null);
      }
      queryClient.invalidateQueries({ queryKey: ["chat-messages", conversationId] });
      queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
    },
  });

  const editMutation = useMutation({
    mutationFn: editMessage,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["chat-messages", selectedId] }),
  });
  const deleteMutation = useMutation({
    mutationFn: deleteMessage,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-messages", selectedId] });
      queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
    },
  });
  const reactionMutation = useMutation({
    mutationFn: toggleMessageReaction,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["chat-messages", selectedId] }),
  });
  const themeMutation = useMutation({
    mutationFn: setConversationTheme,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["chat-conversations"] }),
  });

  const sortedMessages = useMemo(() => messages.data?.messages || [], [messages.data]);

  useEffect(() => {
    if (!voiceDraft) {
      setVoicePreviewUrl("");
      return undefined;
    }
    const objectUrl = URL.createObjectURL(voiceDraft);
    setVoicePreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [voiceDraft]);

  function selectConversation(id) {
    setError("");
    setMinimized(false);
    setSearchParams({ conversation: id });
  }

  const sending = pending || messageMutation.isPending;
  const pickerDisabled = sending || recording || Boolean(voiceDraft);

  function chooseAttachment(next) {
    if (pickerDisabled) return;
    setError("");
    setFileError("");
    setGifOpen(false);
    setPreviewUrl("");
    if (next?.file?.size > MAX_ATTACHMENT_BYTES) {
      setAttachment(null);
      setFileError("This file exceeds 12 MB. Choose a smaller file.");
      return;
    }
    setAttachment(next);
  }

  async function sendDraft(event) {
    event.preventDefault();
    if (!selectedId || pickerDisabled || (!attachment && !draft.trim())) return;
    setError("");
    setFileError("");
    if (attachment?.file) {
      const sent = await sendFile(attachment.file, attachment.type);
      if (sent && currentChat.current === selectedId) setAttachment(null);
      return;
    }
    messageMutation.mutate({
      conversationId: selectedId,
      type: attachment?.type || "text",
      gifUrl: attachment?.gifUrl,
      body: draft.trim(),
    }, {
      onError: (err) => setError(errorText(err, "Could not send the message.")),
    });
  }

  async function sendFile(file, typeOverride) {
    if (!selectedId || !file) return false;
    if (file.size > MAX_ATTACHMENT_BYTES) { setError("Files must be 12 MB or smaller."); return false; }
    setPending(true);
    setUploadProgress(0);
    setUploadSize(file.size);
    setUploadLabel(typeOverride === "voice" ? "Uploading voice note" : typeOverride === "image" ? "Uploading photo" : typeOverride === "video" ? "Uploading video" : "Uploading file");
    setError("");
    try {
      const attachment = await uploadChatAttachment({
        conversationId: selectedId,
        file,
        onProgress: (loaded, total) => setUploadProgress(total ? Math.min(100, Math.round((loaded / total) * 100)) : 0),
      });
      setUploadProgress(100);
      setUploadLabel("Sending message");
      await sendMessage({
        conversationId: selectedId,
        type: typeOverride || (file.type.startsWith("image/") ? "image" : "file"),
        attachmentId: attachment._id,
        body: draft.trim(),
      });
      if (currentChat.current === selectedId) setDraft("");
      queryClient.invalidateQueries({ queryKey: ["chat-messages", selectedId] });
      queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
      return true;
    } catch (err) { setError(errorText(err, "Could not upload this file.")); return false; }
    finally { setPending(false); window.setTimeout(() => setUploadProgress(0), 800); }
  }

  async function startRecording() {
    setRecordingError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        throw new Error("This browser cannot record voice notes.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (currentChat.current !== selectedId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const supportedTypes = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];
      const mimeType = supportedTypes.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recordingFailedRef.current = false;
      recordingStartedRef.current = Date.now();
      setRecordingSeconds(0);
      setHasAudioInput(false);
      hasAudioInputRef.current = false;
      setRecordingStream(stream);
      recorder.ondataavailable = (event) => {
        if (event.data?.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        recordingFailedRef.current = true;
        setRecordingError("The browser could not record audio. Check microphone access and try again.");
        setRecording(false);
        setRecordingStream(null);
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setRecording(false);
        setRecordingStream(null);
        if (currentChat.current !== selectedId || recordingFailedRef.current) return;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || chunksRef.current[0]?.type || "audio/webm" });
        if (!blob.size) {
          setRecordingError("No audio data was captured. Check your microphone input and try again.");
          return;
        }
        if (blob.size > MAX_ATTACHMENT_BYTES) {
          setRecordingError("This voice note is over 12 MB. Record a shorter note and try again.");
          return;
        }
        const extension = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
        const voiceFile = new File([blob], `voice-note.${extension}`, { type: blob.type });
        setVoiceDraft(voiceFile);
        if (!hasAudioInputRef.current) {
          setRecordingError("No microphone sound was detected. Play the preview to check it before sending.");
        }
      };
      recorder.start(250);
      setRecording(true);
    } catch (err) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setRecordingStream(null);
      setRecordingError(err?.message || "Microphone access was unavailable. Check browser permissions and try again.");
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") {
      try { recorderRef.current.requestData(); } catch { /* stop still flushes a final data event */ }
      recorderRef.current.stop();
    }
  }

  async function sendVoicePreview() {
    if (!voiceDraft || !voicePreviewUrl) return;
    const sent = await sendFile(voiceDraft, "voice");
    if (sent) setVoiceDraft(null);
  }

  function discardVoicePreview() {
    setVoiceDraft(null);
    setRecordingError("");
  }

  useEffect(() => () => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (!recording) return undefined;
    const timer = window.setInterval(() => setRecordingSeconds(Math.floor((Date.now() - recordingStartedRef.current) / 1000)), 250);
    return () => window.clearInterval(timer);
  }, [recording]);

  function beginConversation(username) {
    const target = username.trim();
    if (!target) {
      setError("Enter a username or choose a user from the search suggestions.");
      setUserSearchOpen(true);
      return;
    }
    setUserSearchOpen(false);
    setError("");
    startMutation.mutate(target, {
      onSuccess: (conversation) => {
        setNewUsername("");
        cacheConversation(conversation);
        queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
        selectConversation(conversation._id);
      },
      onError: (err) => setError(errorText(err, "Could not find that user.")),
    });
  }

  function startNewConversation(event) {
    event.preventDefault();
    beginConversation(newUsername);
  }

  return (
    <section className="panel overflow-hidden">
      <header className="flex items-center justify-between border-b border-sand px-4 py-3 sm:px-5">
        <div>
          <h1 className="text-xl font-bold">Messages</h1>
          <p className="text-xs text-muted">
            {conversations.isSuccess
              ? `${conversations.data.reduce((sum, chat) => sum + chat.totalCount, 0)} messages · ${conversations.data.reduce((sum, chat) => sum + chat.unreadCount, 0)} unread`
              : "Private chats between you and another user"}
          </p>
        </div>
      </header>
      {error && <p role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{error}</p>}
      <div className={`grid md:grid-cols-[17rem_minmax(0,1fr)] ${minimized ? "" : "min-h-[70vh]"}`}>
        <aside className="border-b border-sand md:border-b-0 md:border-r" aria-label="Conversations">
          <form onSubmit={startNewConversation} className="relative flex gap-2 border-b border-sand p-3">
            <input value={newUsername} onFocus={() => setUserSearchOpen(true)} onChange={(event) => { setNewUsername(event.target.value); setUserSearchOpen(true); }} placeholder="Find a person" aria-label="Search users to start a chat" autoComplete="off" className="field min-w-0 bg-white text-sm" />
            <button type="submit" className="button-primary min-h-10 shrink-0 px-3 py-2 text-xs" disabled={startMutation.isPending}>New</button>
            {userSearchOpen && debouncedUsername && <ul className="absolute left-3 right-3 top-[calc(100%-0.35rem)] z-30 max-h-60 overflow-y-auto rounded-xl border border-sand bg-white p-1 shadow-lg">
              {debouncedUsername !== newUsername.trim() || userSearch.isPending ? <li className="px-3 py-2 text-sm text-muted">Searching users…</li> : userSearch.isError ? <li className="px-3 py-2 text-sm text-red-700">User search is unavailable.</li> : (userSearch.data?.users || []).filter((person) => person._id !== user?._id).length ? (userSearch.data.users.filter((person) => person._id !== user?._id).map((person) => <li key={person._id}><button type="button" onClick={() => beginConversation(person.username)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-cream"><Avatar username={person.username} avatarUrl={person.avatarUrl} /><span className="min-w-0"><span className="block truncate text-sm font-semibold">u/{person.username}</span>{person.bio && <span className="block truncate text-xs text-muted">{person.bio}</span>}</span></button></li>)) : <li className="px-3 py-2 text-sm text-muted">No matching users.</li>}
            </ul>}
          </form>
          {conversations.isPending ? <p className="p-4 text-sm text-muted">Loading chats…</p> : conversations.isError ? <button className="p-4 text-left text-sm text-red-700" onClick={() => conversations.refetch()}>Could not load chats. Retry.</button> : conversations.data?.length ? (
            <ul className="max-h-64 overflow-y-auto md:max-h-[calc(70vh-4.5rem)]">
              {conversations.data.map((conversation) => (
                <li key={conversation._id}>
                  <button type="button" onClick={() => selectConversation(conversation._id)} className={`flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-cream ${selectedId === conversation._id ? "bg-cream" : ""}`}>
                    <Avatar username={conversation.user?.username || "user"} avatarUrl={conversation.user?.avatarUrl} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">u/{conversation.user?.username}</span><span className="block truncate text-xs text-muted">{conversation.lastMessage?.body || (conversation.lastMessage?.type === "image" ? "Photo" : conversation.lastMessage?.type === "video" ? "Video" : conversation.lastMessage?.type === "voice" ? "Voice note" : conversation.lastMessage?.type === "file" ? "File" : conversation.lastMessage?.type === "gif" ? "GIF" : "Start a conversation")}</span></span>
                    {conversation.unreadCount > 0 && <span aria-label={`${conversation.unreadCount} unread messages`} className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-white">{conversation.unreadCount}</span>}
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="p-4 text-sm text-muted">No chats yet. Start one by username.</p>}
        </aside>

        <div className={`flex min-w-0 flex-col ${minimized ? "min-h-0" : "min-h-[60vh]"}`}>
          {activeConversation ? (
            <>
              <header className="flex items-center gap-3 border-b border-sand px-4 py-3">
                <Avatar username={activeConversation.user?.username || "user"} avatarUrl={activeConversation.user?.avatarUrl} />
                <span className="min-w-0 flex-1">
                  <ProfileLink username={activeConversation.user?.username} className="font-bold hover:underline">u/{activeConversation.user?.username}</ProfileLink>
                  <span className="block text-xs text-muted">{activeConversation.user?.username && <ProfileShowcase statusOnly username={activeConversation.user.username} />}{activeConversation.totalCount} messages</span>
                </span>
                {activeConversation.user && <SafetyButton account={activeConversation.user} />}
                <label className="sr-only" htmlFor="chat-theme">Chat theme</label>
                <select id="chat-theme" aria-label="Chat theme" value={chatTheme} onChange={(event) => { const theme = event.target.value; setChatTheme(theme); themeMutation.mutate({ conversationId: selectedId, theme }, { onError: (err) => setError(errorText(err, "Could not save the chat theme.")) }); }} className="field w-auto min-w-0 bg-white px-2 py-1 text-xs">
                  <option value="classic">Classic</option><option value="ocean">Ocean</option><option value="lavender">Lavender</option><option value="mint">Mint</option>
                </select>
                <button type="button" onClick={() => setMinimized((value) => !value)} aria-label={minimized ? "Restore chat" : "Minimize chat"} title={minimized ? "Restore chat" : "Minimize chat"} className="grid h-9 w-9 place-items-center rounded-full border border-sand text-lg hover:bg-cream">{minimized ? "□" : "−"}</button>
              </header>
              {!minimized && <>
                <div data-chat-scroll className={`relative flex-1 overflow-y-auto px-3 py-4 transition-colors duration-500 sm:px-5 ${themeClass.background}`} aria-live="polite">
                  <ChatThemeDoodles color={themeClass.accent} />
                  <div className="relative z-10 space-y-2">
                  {messages.isPending ? <Skeleton compact count={5} label="Loading messages" /> : messages.isError ? <button className="mx-auto block text-sm text-red-700" onClick={() => messages.refetch()}>Could not load messages. Retry.</button> : sortedMessages.length ? sortedMessages.map((message) => {
                    const own = message.senderId?._id === user?._id;
                    const lastOwn = own && message._id === [...sortedMessages].reverse().find((item) => item.senderId?._id === user?._id)?._id;
                    const peerReadAt = messages.data?.peerReadAt ? Date.parse(messages.data.peerReadAt) : 0;
                    const readStatus = lastOwn ? (peerReadAt >= Date.parse(message.createdAt) ? "Read" : "Sent") : null;
                    return <MessageBubble key={message._id} message={{ ...message, currentUserId: user?._id }} own={own} themeClass={themeClass} readStatus={readStatus} onEdit={(messageId, body) => editMutation.mutateAsync({ messageId, body })} onDelete={(messageId) => { ask("Delete this message for both people?", "Delete", () => deleteMutation.mutate(messageId)); }} onReact={(messageId, emoji) => reactionMutation.mutate({ messageId, emoji })} />;
                  }) : <p className="py-10 text-center text-sm text-muted">No messages yet. Say hello.</p>}
                  <div ref={bottomRef} />
                  </div>
                </div>
              {recordingError && <p role="alert" className="mx-3 mb-2 text-sm text-red-700">{recordingError}</p>}
              {pending && <div className="mx-3 mb-2 rounded-lg bg-cream px-3 py-2" role="status">
                <div className="flex items-center justify-between gap-3 text-xs text-muted"><span>{uploadLabel} · {uploadProgress < 100 ? `${uploadProgress}%` : "Finishing…"}</span><span>{formatBytes(uploadSize)} / 12 MB max</span></div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sand"><div className="h-full rounded-full bg-brand transition-[width] duration-200" style={{ width: `${uploadProgress}%` }} /></div>
              </div>}
              {recording && <div className="mx-3 flex items-center gap-3 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2" role="status"><span className="animate-pulse text-xs font-bold text-red-700">REC</span><AudioWaveform stream={recordingStream} onLevel={updateAudioLevel} /><span className="w-10 text-right font-mono text-xs">{String(Math.floor(recordingSeconds / 60)).padStart(2, "0")}:{String(recordingSeconds % 60).padStart(2, "0")}</span><span className="hidden text-[10px] text-muted sm:inline">{hasAudioInput ? "Sound detected" : "Waiting for sound"}</span></div>}
              {voiceDraft && <div className="mx-3 mb-2 rounded-xl border border-sand bg-white p-3">
                <div className="mb-2 flex items-center justify-between text-xs text-muted"><span className="font-semibold text-ink">Voice note preview</span><span>{formatBytes(voiceDraft.size)} / 12 MB max</span></div>
                <audio controls preload="metadata" src={voicePreviewUrl} className="w-full" onPlay={() => setRecordingError("")} onError={() => setRecordingError("This recording could not be previewed. Re-record it before sending.")} />
                <div className="mt-2 flex flex-wrap justify-end gap-2">
                  <button type="button" disabled={pending} onClick={discardVoicePreview} aria-label="Discard voice recording" className="button-secondary inline-flex min-h-9 items-center gap-1.5 px-3 py-1 text-xs"><ComposerIcon name="discard" />Discard</button>
                  <button type="button" disabled={pending} onClick={() => { discardVoicePreview(); void startRecording(); }} aria-label="Record voice note again" className="button-secondary inline-flex min-h-9 items-center gap-1.5 px-3 py-1 text-xs"><ComposerIcon name="rerecord" />Re-record</button>
                  <button type="button" disabled={pending || !voicePreviewUrl} onClick={sendVoicePreview} className="button-primary min-h-9 px-3 py-1 text-xs">{pending ? "Sending…" : "Send voice note"}</button>
                </div>
              </div>}
              {gifOpen && <div className="border-t border-sand bg-cream p-3">
                <div className="mb-2 flex gap-2"><input className="field bg-white text-sm" placeholder="Search GIFs" value={gifSearch} onChange={(event) => setGifSearch(event.target.value)} /><button type="button" onClick={() => setGifOpen(false)} className="button-secondary min-h-10">Close</button></div>
                {gifLoading && <p className="text-xs text-muted">Searching GIFs…</p>}
                <div className="grid max-h-44 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">{gifs.map((gif) => <button type="button" key={gif.id} onClick={() => chooseAttachment({ type: "gif", gifUrl: gif.url })} title={gif.title} className="overflow-hidden rounded-lg border border-sand bg-white"><img src={gif.url} alt={gif.title} className="h-20 w-full object-cover" /></button>)}</div>
                {!GIPHY_KEY && <p className="mt-2 text-xs text-muted">Add VITE_GIPHY_API_KEY to the client .env for GIF search. Featured GIFs are available now.</p>}
              </div>}
              <form onSubmit={sendDraft} className="border-t border-sand p-3 sm:p-4">
                {fileError && <p role="alert" className="mb-2 text-sm text-red-700">{fileError}</p>}
                {attachment && (
                  <div className="mb-2 flex items-center gap-3 rounded-xl border border-sand bg-cream p-2">
                    {attachment.type === "video" && previewUrl && <video controls playsInline src={previewUrl} className="max-h-32 max-w-[45%] rounded-lg" />}
                    {attachment.type === "gif" && <img src={attachment.gifUrl} alt="GIF preview" className="max-h-28 max-w-[40%] rounded-lg" />}
                    {attachment.type === "image" && previewUrl && <img src={previewUrl} alt="Photo preview" className="max-h-28 max-w-[40%] rounded-lg" />}
                    {attachment.type === "file" && <ComposerIcon name="file" />}
                    <div className="min-w-0 flex-1 text-xs">
                      <p className="truncate font-semibold">{attachment.file?.name || "GIF"}</p>
                      {attachment.file && <p className="text-muted">{formatBytes(attachment.file.size)} / 12 MB max</p>}
                    </div>
                    <button type="button" disabled={sending} onClick={() => chooseAttachment(null)} className="button-secondary px-2 text-xs">Remove</button>
                  </div>
                )}
                <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={2} maxLength={2000} disabled={sending} placeholder={attachment || voiceDraft ? "Add a caption (optional)…" : "Write a message…"} className="field resize-y bg-white" />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setCameraOpen(true)} disabled={pickerDisabled} aria-label="Open camera" title="Camera" className="grid h-10 w-10 place-items-center rounded-full border border-sand bg-white text-ink hover:bg-cream"><ComposerIcon name="camera" /></button>
                  <button type="button" onClick={() => galleryRef.current?.click()} disabled={pickerDisabled} aria-label="Open gallery" title="Gallery" className="grid h-10 w-10 place-items-center rounded-full border border-sand bg-white text-ink hover:bg-cream"><ComposerIcon name="gallery" /></button>
                  <input ref={galleryRef} type="file" accept="image/*,video/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) { const type = file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : "file"; chooseAttachment({ file, type }); } event.target.value = ""; }} />
                  <button type="button" onClick={() => setGifOpen((open) => !open)} disabled={pickerDisabled} aria-label="Choose a GIF" title="GIF" className="button-secondary min-h-10 px-3 py-1 text-xs">GIF</button>
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={pickerDisabled} aria-label="Upload a file" title="Document" className="grid h-10 w-10 place-items-center rounded-full border border-sand bg-white text-ink hover:bg-cream"><ComposerIcon name="file" /></button>
                  <input ref={fileRef} type="file" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) chooseAttachment({ file, type: "file" }); event.target.value = ""; }} />
                  {!voiceDraft && (recording ? <button type="button" onClick={stopRecording} aria-label="Stop recording and preview voice note" title="Stop recording" className="grid h-10 w-10 place-items-center rounded-full bg-red-600 text-white hover:bg-red-700"><ComposerIcon name="stop" /></button> : <button type="button" onClick={startRecording} disabled={sending || Boolean(attachment) || gifOpen} aria-label="Record voice note" title="Record voice note" className="grid h-10 w-10 place-items-center rounded-full border border-sand bg-white text-ink hover:bg-cream"><ComposerIcon name="mic" /></button>)}
                  <span className="ml-auto text-xs text-muted">{draft.length}/2000</span>
                  {!voiceDraft && <button type="submit" className="button-primary min-h-9 px-4 py-1 text-xs" disabled={pickerDisabled || (!attachment && !draft.trim())}>{messageMutation.isPending ? "Sending…" : "Send"}</button>}
                </div>
              </form>
              </>}
            </>
          ) : <div className="activity-state flex-1"><span className="thread-mark activity-mark"><i /><i /></span><h2 className="text-lg font-bold">Choose a conversation</h2><p className="mt-1 text-sm text-muted">Select a chat or start one with a username.</p></div>}
        </div>
      </div>
      {cameraOpen && <CameraCapture onClose={() => setCameraOpen(false)} onCapture={(file) => { setCameraOpen(false); chooseAttachment({ file, type: "image" }); }} />}
    </section>
  );
}
