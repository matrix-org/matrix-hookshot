import * as React from "react";
import { Avatar } from "@vector-im/compound-web";
import { LinkView } from "./LinkView";
import { safeUrl } from "../../utils/validation";
import styles from "./WorkPackage.module.css";
import openProjectAvatar from "../../../../../../assets/openproject_avatar.png";

export function HeaderView({
  id,
  url,
  project,
  isInactive,
}: {
  id: number;
  url?: string;
  project?: string;
  isInactive?: boolean;
}) {
  // `url` originates in untrusted event content and is sanitised here
  const sanitizedUrl = safeUrl(url);
  const headerPrefix = "OpenProject · ";
  const headerSuffix = isInactive
    ? " · This card is no longer being updated"
    : "";
  const headerLink = (project ? `${project} · ` : "") + "#" + id;

  return (
    <div className={styles.header}>
      <Avatar
        src={openProjectAvatar}
        id="OpenProject"
        name="OpenProject"
        type="square"
        size="var(--cpd-space-7x)"
      />
      <span>
        <span>{headerPrefix}</span>
        <LinkView url={sanitizedUrl}>{headerLink}</LinkView>
        <span>{headerSuffix}</span>
      </span>
    </div>
  );
}
