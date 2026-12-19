// Adapted from shadcn/ui, New York style. See LICENSE.md.
import { forwardRef } from "react";
import * as Primitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { motion as Motion } from "motion/react";
import { cn } from "../../lib/utils";

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogTitle = Primitive.Title;
export const DialogDescription = Primitive.Description;
export const DialogContent = forwardRef(function DialogContent(
  { className, children, ...props }, ref
) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm">
        <Primitive.Content ref={ref} asChild {...props}>
          <Motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.18 }}
            className={cn("relative w-full max-w-lg rounded-2xl border border-sand bg-white p-6 text-ink shadow-xl", className)}>
            {children}
            <Primitive.Close aria-label="Close" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full hover:bg-sand/50">
              <X size={18} aria-hidden="true" />
            </Primitive.Close>
          </Motion.div>
        </Primitive.Content>
      </Primitive.Overlay>
    </Primitive.Portal>
  );
});
