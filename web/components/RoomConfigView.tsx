import { lazy, Suspense } from "preact/compat";
import { useState } from "preact/hooks";
import { BridgeConfig, EmbedType } from "../BridgeAPI";
import style from "./RoomConfigView.module.scss";
import { ConnectionCard } from "./ConnectionCard";
import FeedsIcon from "../icons/feeds.png";
import GitHubIcon from "../icons/github.png";
import GitLabIcon from "../icons/gitlab.png";
import JiraIcon from "../icons/jira.png";
import WebhookIcon from "../icons/webhook.png";
import OpenProjectIcon from "../icons/openproject.png";
import { ChevronLeftIcon } from "@vector-im/compound-design-tokens/assets/web/icons";
import { useTranslation } from "../i18n/TranslationProvider";

interface IProps {
  supportedServices: { [service: string]: boolean };
  serviceScope?: string;
  embedType: EmbedType;
  roomId: string;
}

enum ConnectionType {
  Feeds = "feeds",
  Generic = "generic",
  GenericOutbound = "genericOutbound",
  Github = "github",
  Gitlab = "gitlab",
  Jira = "jira",
  OpenProject = "openproject",
}

interface IConnectionProps {
  scope:
    | "feeds"
    | "github"
    | "gitlab"
    | "jira"
    | "openproject"
    | "webhook_inbound"
    | "webhook_outbound";
  icon: string;
  darkIcon?: true;
  component: BridgeConfig;
}

const connections: Record<ConnectionType, IConnectionProps> = {
  [ConnectionType.Feeds]: {
    scope: "feeds",
    icon: FeedsIcon,
    component: lazy(() => import("./roomConfig/FeedsConfig")),
  },
  [ConnectionType.Github]: {
    scope: "github",
    icon: GitHubIcon,
    darkIcon: true,
    component: lazy(() => import("./roomConfig/GithubRepoConfig")),
  },
  [ConnectionType.Gitlab]: {
    scope: "gitlab",
    icon: GitLabIcon,
    component: lazy(() => import("./roomConfig/GitlabRepoConfig")),
  },
  [ConnectionType.Jira]: {
    scope: "jira",
    icon: JiraIcon,
    component: lazy(() => import("./roomConfig/JiraProjectConfig")),
  },
  [ConnectionType.Generic]: {
    scope: "webhook_inbound",
    icon: WebhookIcon,
    darkIcon: true,
    component: lazy(() => import("./roomConfig/GenericWebhookConfig")),
  },
  [ConnectionType.GenericOutbound]: {
    scope: "webhook_outbound",
    icon: WebhookIcon,
    darkIcon: true,
    component: lazy(() => import("./roomConfig/OutboundWebhookConfig")),
  },
  [ConnectionType.OpenProject]: {
    scope: "openproject",
    icon: OpenProjectIcon,
    darkIcon: true,
    component: lazy(() => import("./roomConfig/OpenProjectConfig")),
  },
};

export default function RoomConfigView(props: IProps) {
  const { t } = useTranslation("common.widget.room_config");
  const { t: feeds } = useTranslation("feeds.widget");
  const { t: github } = useTranslation("github.widget");
  const { t: gitlab } = useTranslation("gitlab.widget");
  const { t: jira } = useTranslation("jira.widget");
  const { t: inbound } = useTranslation("webhook_inbound.widget");
  const { t: outbound } = useTranslation("webhook_outbound.widget");
  const { t: openproject } = useTranslation("openproject.widget");
  const translations = {
    feeds,
    github,
    gitlab,
    jira,
    webhook_inbound: inbound,
    webhook_outbound: outbound,
    openproject,
  };
  const serviceScope =
    props.serviceScope &&
    props.supportedServices[props.serviceScope] &&
    Object.hasOwn(connections, props.serviceScope)
      ? (props.serviceScope as ConnectionType)
      : null;
  const [activeConnectionType, setActiveConnectionType] =
    useState<ConnectionType | null>(serviceScope);

  let content;

  if (activeConnectionType) {
    const ConfigComponent = connections[activeConnectionType].component;
    content = (
      <Suspense fallback={t("loading")}>
        <ConfigComponent
          roomId={props.roomId}
          showHeader={props.embedType !== EmbedType.IntegrationManager}
        />
      </Suspense>
    );
  } else {
    content = (
      <>
        <section>
          <h2> {t("integrations")} </h2>
          {(Object.keys(connections) as Array<ConnectionType>)
            .filter((service) => props.supportedServices[service])
            .map((connectionType: ConnectionType) => {
              const connection = connections[connectionType];
              return (
                <ConnectionCard
                  serviceName={translations[connection.scope]("name")}
                  description={translations[connection.scope]("description")}
                  key={connectionType}
                  imageSrc={connection.icon}
                  darkImage={connection.darkIcon}
                  onClick={() => setActiveConnectionType(connectionType)}
                />
              );
            })}
        </section>
      </>
    );
  }

  return (
    <div className={style.root}>
      {!serviceScope && activeConnectionType && (
        <header>
          <span
            className={style.backButton}
            onClick={() => setActiveConnectionType(null)}
          >
            <ChevronLeftIcon /> {t("browse_integrations")}
          </span>
        </header>
      )}
      {content}
    </div>
  );
}
