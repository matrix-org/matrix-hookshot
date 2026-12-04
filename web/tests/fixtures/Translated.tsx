import { useTranslation } from "../../i18n/TranslationProvider";

export function Translated() {
  const { t } = useTranslation("common.widget");
  return <span>{t("room_config.integrations")}</span>;
}
