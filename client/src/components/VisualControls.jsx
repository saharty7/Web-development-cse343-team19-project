import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { FilePlus2, Plus, Users } from "lucide-react";
import { AnimatePresence, motion as Motion, useReducedMotion } from "motion/react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

export function Counter({ value }) {
  const reduced = useReducedMotion();
  if (reduced) return <span className="tabular-nums">{value}</span>;
  return (
    <span className="relative inline-grid overflow-hidden align-bottom tabular-nums">
      <span className="sr-only">{value}</span>
      <AnimatePresence initial={false}>
        <Motion.span key={value} aria-hidden="true" className="col-start-1 row-start-1"
          initial={{ y: "95%", opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          exit={{ y: "-95%", opacity: 0 }} transition={{ duration: 0.21, ease: "easeOut" }}>
          {value}
        </Motion.span>
      </AnimatePresence>
    </span>
  );
}

export function VoteEffect({ pulse, children }) {
  return (
    <span className="relative inline-flex align-middle">
      <span key={pulse} className={pulse ? "vote-pop" : ""}>
        {children}
        {pulse > 0 && Array.from({ length: 7 }, (_, i) => (
          <i key={i} aria-hidden="true" style={{ "--angle": (360 * i / 7) + "deg" }} />
        ))}
      </span>
    </span>
  );
}

export function CreateMenu() {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Create" className="fixed bottom-5 right-4 z-20 grid h-12 w-12 place-items-center rounded-full bg-brand text-white shadow-lg hover:bg-brand-dark motion-safe:transition-transform motion-safe:hover:scale-105 sm:right-7">
          <Plus size={24} className={open ? "rotate-45" : ""} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label="Create" align="end" side="top" sideOffset={10} className="w-56">
        <Link to="/submit" className="menu-item flex items-center gap-3" onClick={() => setOpen(false)}>
          <FilePlus2 size={18} aria-hidden="true" />Create post
        </Link>
        <Link to="/communities/new" className="menu-item flex items-center gap-3" onClick={() => setOpen(false)}>
          <Users size={18} aria-hidden="true" />Start a community
        </Link>
      </PopoverContent>
    </Popover>
  );
}

export function ReadingProgress({ article }) {
  const bar = useRef(null);
  useEffect(() => {
    const element = article.current;
    const header = document.querySelector(".topbar");
    if (!element || !header) return;
    let frame;
    function update() {
      frame = null;
      const rect = element.getBoundingClientRect();
      const top = header.getBoundingClientRect().bottom;
      const distance = rect.height - (window.innerHeight - top);
      const progress = distance > 0 ? Math.min(1, Math.max(0, (top - rect.top) / distance)) : 0;
      bar.current.style.transform = "scaleX(" + progress + ")";
      bar.current.hidden = distance <= 0 || rect.bottom <= top;
    }
    function schedule() {
      if (frame == null) frame = requestAnimationFrame(update);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    observer.observe(header);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, [article]);
  return createPortal(
    <div ref={bar} aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-14 z-30 h-[3px] origin-left scale-x-0 bg-brand" />,
    document.body
  );
}
