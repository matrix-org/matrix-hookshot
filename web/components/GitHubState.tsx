import { FunctionComponent } from "preact";
import { BridgeRoomStateGitHub } from "../../src/widgets/BridgeWidgetInterface";
import "./GitHubState.css";
import { useTranslation } from "../i18n/TranslationProvider";

const GitHubState: FunctionComponent<{ config: BridgeRoomStateGitHub }> = ({
  config,
}) => {
  const { t } = useTranslation("common.widget.admin");
  const { t: auth } = useTranslation("common.widget.auth");
  return (
    <div className="container login-card">
      <div className="row">
        <div className="col-sm-2">
          <img alt={t("avatar")} src={config.identity?.avatarUrl as string} />
        </div>
        <div className="col-sm-9">
          {auth("logged_in_as", { name: config.identity?.name ?? "" })}
          <p>
            {t(
              config.notifications
                ? "notifications_enabled"
                : "notifications_disabled",
            )}
          </p>
        </div>
      </div>
    </div>
  );
};

export default GitHubState;
