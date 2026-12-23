import * as React from "react";
import { IconButton } from "@vector-im/compound-web";
import {
  CheckCircleIcon,
  SpinnerIcon,
  InfoIcon,
  RestartIcon,
} from "@vector-im/compound-design-tokens/assets/web/icons";
import type { AnchorProbeState } from "../../viewmodels/workPackage/AnchorMessageViewModel";
import styles from "./WorkPackage.module.css";

export function ProbeStatusView({
  state,
  onRetry,
}: {
  state: AnchorProbeState;
  onRetry: () => void;
}) {
  if (state.kind === "disabled") {
    return null;
  }

  let label = "OpenProject connection unavailable. Click to retry.";
  let icon = <RestartIcon />;
  let canRetry = true;

  if (state.kind === "loading") {
    label = "Checking OpenProject connection...";
    icon = <SpinnerIcon className={styles.spinner} />;
    canRetry = false;
  } else if (state.kind === "result" && state.response.result === "ok") {
    label = "OpenProject connection verified.";
    icon = <CheckCircleIcon />;
    canRetry = false;
  } else if (
    state.kind === "result" &&
    state.response.result === "not_connected"
  ) {
    const loginState = state.response.login;
    label =
      loginState === "available"
        ? "OpenProject account not connected. Account linking is available."
        : loginState === "not_authorized"
          ? "OpenProject account not connected. Account linking is not authorized."
          : loginState === "unavailable"
            ? "OpenProject account not connected. Account linking is unavailable."
            : "OpenProject account not connected.";
    icon = <InfoIcon />;
    canRetry = false;
  } else if (
    state.kind === "result" &&
    state.response.result === "not_authorized"
  ) {
    label = "OpenProject account not authorized. Click to retry.";
  }

  return (
    <div aria-live="polite">
      <IconButton
        aria-label={label}
        tooltip={label}
        className={canRetry ? undefined : styles.statusIconButton}
        disabled={!canRetry}
        noBackground={!canRetry}
        destructive={canRetry}
        onClick={canRetry ? onRetry : undefined}
      >
        {icon}
      </IconButton>
    </div>
  );
}
