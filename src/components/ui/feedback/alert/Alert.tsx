import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import type { ComponentMeta } from "@/types/component-meta";
import { Icon } from "@/components/ui/media/icon/Icon";
import { IconButton } from "@/components/ui/actions/icon-button/IconButton";

export const meta: ComponentMeta = {
  name: "Alert",
  description:
    "Dismissible inline alert banner with error/success/warning/primary/secondary variants, an optional trailing action slot, and an optional reload control",
};

export type AlertVariant =
  | "error"
  | "success"
  | "warning"
  | "primary"
  | "secondary";

export interface AlertProps {
  variant: AlertVariant;
  title?: string;
  children: ReactNode;
  className?: string;
  onDismiss?: () => void;
  /** Accessible name for the dismiss control. Defaults to "Dismiss". */
  dismissLabel?: string;
  /** Override the default icon for this variant. */
  icon?: string;
  /** Override the default icon size (default: 20). */
  iconSize?: number;
  /** Hide the leading icon entirely. Useful when the alert sits inside a
   * dialog or section that already conveys severity. */
  hideIcon?: boolean;
  /** Optional action (e.g. a Button). Below the text on narrow screens; from `sm`
   * up it trails the text, before the dismiss control when both are present. */
  action?: ReactNode;
  /** When set, renders a trailing reload icon button. Use for an alert that reports a failed
   *  READ, where re-running the fetch is the recovery. */
  onReload?: () => void;
  /** Accessible name for the reload control. Defaults to "Reload". */
  reloadLabel?: string;
  /** Disables the reload control and shows a pending spinner while a refetch is in flight. */
  reloadPending?: boolean;
}

const variantStyles: Record<AlertVariant, string> = {
  error: "bg-error/10 border-error/30 text-error",
  success: "bg-success/10 border-success/30 text-success",
  warning: "bg-warning/10 border-warning/30 text-warning",
  primary: "bg-primary/10 border-primary/30 text-primary",
  secondary: "bg-secondary/10 border-secondary/30 text-secondary",
};

const variantIcons: Record<AlertVariant, string> = {
  error: "error",
  success: "check_circle",
  warning: "warning",
  primary: "info",
  secondary: "info",
};

export function Alert({
  variant,
  title,
  children,
  className,
  onDismiss,
  dismissLabel = "Dismiss",
  icon,
  iconSize,
  hideIcon,
  action,
  onReload,
  reloadLabel = "Reload",
  reloadPending,
}: AlertProps) {
  return (
    <div
      className={cn(
        "rounded-xl border px-4 py-3",
        variantStyles[variant],
        className,
      )}
      role="alert"
    >
      <div className={cn("flex", action ? "items-start sm:items-center" : "items-center")}>
        {!hideIcon && (
          <Icon
            name={icon ?? variantIcons[variant]}
            size={iconSize ?? 20}
            className="shrink-0"
          />
        )}
        {/* Text and action stack on a phone, so the button cannot squeeze the
            text. Reload and dismiss stay on the first line. */}
        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3",
            !hideIcon && "ml-3",
          )}
        >
          <div className="min-w-0 self-stretch sm:flex-1 sm:self-auto">
            {title && <h3 className="text-sm font-medium">{title}</h3>}
            <div className={cn("text-sm", title && "mt-1.5")}>{children}</div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
        {onReload && (
          <IconButton
            icon="refresh"
            variant="text"
            size="sm"
            className="-my-1 ml-1 text-current"
            onClick={onReload}
            aria-label={reloadLabel}
            loading={reloadPending}
          />
        )}
        {onDismiss && (
          <IconButton
            icon="close"
            variant="text"
            size="sm"
            className="-my-1 ml-auto text-current"
            onClick={onDismiss}
            aria-label={dismissLabel}
          />
        )}
      </div>
    </div>
  );
}
