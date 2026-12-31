import { ArrowDownRight, ArrowUpRight, Clock, Minus } from "lucide-react";

const icons = { BUY: ArrowUpRight, SELL: ArrowDownRight, HOLD: Minus, WAIT: Clock };
const iconSizes = { sm: 16, lg: 28, xl: 40 };

export function SignalBadge({
  action,
  size = "lg",
}: {
  action: keyof typeof icons;
  size?: keyof typeof iconSizes;
}) {
  const Icon = icons[action];
  return (
    <span
      className="signalBadge"
      data-action={action}
      data-size={size}
      role="status"
      aria-label={`Signal: ${action}`}
    >
      <Icon size={iconSizes[size]} aria-hidden="true" />
      {action}
    </span>
  );
}
