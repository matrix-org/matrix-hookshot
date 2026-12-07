import { Button } from "../elements";
import { useTranslation } from "../../i18n/TranslationProvider";

export default function GeneralConfig() {
  const { t } = useTranslation("common.widget.admin");
  return (
    <div>
      <h2>{t("general_configuration")}</h2>
      <hr />
      <section>
        <h3> {t("filters")} </h3>
        <p> {t("no_filters")} </p>
        <Button> {t("add_filter")} </Button>
      </section>
    </div>
  );
}
