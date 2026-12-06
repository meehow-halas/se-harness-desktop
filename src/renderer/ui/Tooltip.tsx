import type { ReactElement } from 'react';
import { Tooltip as AriaTooltip, TooltipTrigger } from 'react-aria-components';

// A tooltip on one control (026 D10, requirement 14): React Aria Tooltip, opened by hover and by keyboard focus,
// closed by Esc and blur. `children` is the single pressable control (a Button from ui/Button).
export function Tooltip({ text, children }: { text: string; children: ReactElement }) {
  return (
    <TooltipTrigger delay={400} closeDelay={0}>
      {children}
      <AriaTooltip className="tooltip">{text}</AriaTooltip>
    </TooltipTrigger>
  );
}
