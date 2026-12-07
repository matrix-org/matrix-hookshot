import { FunctionComponent } from "preact";
import style from "./ServiceCard.module.scss";
import { useTranslation } from "../i18n/TranslationProvider";

export const ServiceCard: FunctionComponent<{
  serviceName: string;
  iconUrl: string;
  onConfigure: () => void;
}> = ({ serviceName, iconUrl, onConfigure }) => {
  const { t } = useTranslation("common.widget.admin");
  return (
    <div className={`card ${style.serviceCard}`}>
      <img className={style.invert} src={iconUrl} />
      <div>
        <span>{serviceName}</span>
        <button onClick={onConfigure}>{t("configure")}</button>
      </div>
    </div>
  );
};
