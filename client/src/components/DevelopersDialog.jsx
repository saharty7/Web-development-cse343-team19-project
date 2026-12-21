import { Code2 } from "lucide-react";
import Hint from "./Hint";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";

const developers = [
  "Ahmed Amr Ibrahim Abdelkader Elsaharty",
  "Mostafa Mohammed Shawki Morsi Moubasher",
  "Beshoy Emad Wahib Zaki Rouman",
  "Abdelrahman Mohamed Salah Abdelhamid Othman",
  "Khaled Mohamed Nabel Mostafa ElMorsy AboulNaga",
  "Kerolos Ayman Naiem Nashed",
];

export default function DevelopersDialog({ compact = false, mobileNav }) {
  const trigger = (
    <DialogTrigger asChild>
      <button
        type="button"
        aria-label="Developers"
        className={compact ? "side-link justify-center gap-0 px-0" : "side-link"}
      >
        <Code2 size={18} aria-hidden="true" />
        {!compact && "Developers"}
      </button>
    </DialogTrigger>
  );

  return (
    <div className="mt-auto pt-3">
      <div className="border-t border-sand pt-2">
        <Dialog onOpenChange={(open) => {
          if (open && mobileNav?.current) mobileNav.current.open = false;
        }}>
          {compact ? <Hint label="Developers" side="right">{trigger}</Hint> : trigger}
          <DialogContent
            className="max-h-[calc(100dvh-1.5rem)] max-w-xl overflow-y-auto p-4 sm:p-6"
            onCloseAutoFocus={(event) => {
              const summary = mobileNav?.current?.querySelector("summary");
              if (summary) {
                event.preventDefault();
                summary.focus();
              }
            }}
          >
            <DialogTitle className="pr-8 text-xl font-bold tracking-tight sm:text-2xl">
              Meet the Developers
            </DialogTitle>
            <DialogDescription className="mt-2 text-sm leading-relaxed text-muted">
              Developed by students of the Computer and AI Engineering Program, Faculty of Engineering, Ain Shams University.
            </DialogDescription>
            <ul className="mt-5 grid gap-2 sm:grid-cols-2">
              {developers.map((name) => (
                <li key={name} className="flex items-center rounded-xl border border-sand bg-cream px-3 py-2.5 text-sm font-semibold leading-snug">
                  {name}
                </li>
              ))}
            </ul>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
