import { useEffect, useState } from "preact/hooks";
import { LoadingSpinner } from "./elements/LoadingSpinner";
import { BridgeRoomState } from "../../src/widgets/BridgeWidgetInterface";
import GeneralConfig from "./configs/GeneralConfig";
import style from "./AdminSettings.module.scss";
import { BridgeAPI } from "../BridgeAPI";
import GitHubState from "../components/GitHubState";
import { useTranslation } from "../i18n/TranslationProvider";
interface IProps {
  roomState: BridgeRoomState;
  bridgeApi: BridgeAPI;
}

enum AdminSettingsTab {
  General = 0,
  GitHub = 1,
  GitLab = 2,
  Jira = 3,
  Figma = 4,
}

export default function AdminSettings(props: IProps) {
  const { t } = useTranslation("common.widget.admin");
  const { t: github } = useTranslation("github.widget");
  const { t: gitlab } = useTranslation("gitlab.widget");
  const { t: jira } = useTranslation("jira.widget");
  const { t: figma } = useTranslation("figma.widget");
  const [currentTab, setCurrentTab] = useState<AdminSettingsTab>(
    AdminSettingsTab.General,
  );
  const [busy, setBusy] = useState<boolean>(true);
  const [activeSections, setActiveSections] = useState<{
    [sectionName: string]: boolean;
  }>({});
  useEffect(() => {
    props.bridgeApi.getEnabledConfigSections().then((sections) => {
      setActiveSections(sections);
    });
    setBusy(false);
  }, [setBusy, setActiveSections, props.bridgeApi]);
  if (busy) {
    return (
      <div className={style.root}>
        <LoadingSpinner />
      </div>
    );
  }
  return (
    <div className={style.root}>
      <h1 className={style.header}> {t("title")}</h1>
      <div className={style.contents}>
        <aside className={style.sidebar}>
          <ul>
            {activeSections.general && (
              <a onClick={() => setCurrentTab(AdminSettingsTab.General)}>
                <li
                  className={
                    currentTab === AdminSettingsTab.General
                      ? style.active
                      : null
                  }
                >
                  {t("general")}
                </li>
              </a>
            )}
            {activeSections.github && (
              <a onClick={() => setCurrentTab(AdminSettingsTab.GitHub)}>
                <li
                  className={
                    currentTab === AdminSettingsTab.GitHub ? style.active : null
                  }
                >
                  {github("name")}
                </li>
              </a>
            )}
            {activeSections.gitlab && (
              <a onClick={() => setCurrentTab(AdminSettingsTab.GitLab)}>
                <li
                  className={
                    currentTab === AdminSettingsTab.GitLab ? style.active : null
                  }
                >
                  {gitlab("name")}
                </li>
              </a>
            )}
            {activeSections.jira && (
              <a onClick={() => setCurrentTab(AdminSettingsTab.Jira)}>
                <li
                  className={
                    currentTab === AdminSettingsTab.Jira ? style.active : null
                  }
                >
                  {jira("name")}
                </li>
              </a>
            )}
            {activeSections.figma && (
              <a onClick={() => setCurrentTab(AdminSettingsTab.Figma)}>
                <li
                  className={
                    currentTab === AdminSettingsTab.Figma ? style.active : null
                  }
                >
                  {figma("name")}
                </li>
              </a>
            )}
          </ul>
        </aside>
        <div className={style.content}>
          {currentTab === AdminSettingsTab.General && <GeneralConfig />}
          {currentTab === AdminSettingsTab.GitHub && (
            <GitHubState config={props.roomState.github} />
          )}
        </div>
      </div>
    </div>
  );
}
