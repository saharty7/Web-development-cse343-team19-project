// Adapted from shadcn/ui, New York style. See LICENSE.md.
import { forwardRef } from "react";
import * as Primitive from "@radix-ui/react-popover";
import { motion as Motion } from "motion/react";
import { cn } from "../../lib/utils";

export const Popover = Primitive.Root;
export const PopoverTrigger = Primitive.Trigger;
export const PopoverContent = forwardRef(function PopoverContent(
  { className, align = "center", sideOffset = 6, children, ...props }, ref
) {
  return (
    <Primitive.Portal>
      <Primitive.Content ref={ref} align={align} sideOffset={sideOffset}
        collisionPadding={10} asChild {...props}>
        <Motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
          className={cn("z-50 max-h-[var(--radix-popover-content-available-height)] w-64 max-w-[calc(100vw-20px)] overflow-y-auto rounded-2xl border border-sand bg-white p-2 text-ink shadow-xl outline-none dark:bg-cream", className)}>
          {children}
        </Motion.div>
      </Primitive.Content>
    </Primitive.Portal>
  );
});
