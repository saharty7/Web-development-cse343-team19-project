import * as Tooltip from "@radix-ui/react-tooltip";

export default function Hint({ label, children, side = "bottom" }) {
  return (
    <Tooltip.Root delayDuration={350}>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className="z-[70] max-w-60 break-words rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium text-white shadow-lg dark:text-black"
        >
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
