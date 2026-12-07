import "./fonts/fonts.scss";
import "./styling.scss";
import "./oauth.scss";
import { render } from "preact";
import "preact/devtools";
import type { OAuthPageParams } from "../src/github/Router";
import { selectWebCatalog } from "./i18n/catalogs";
import {
  TranslationProvider,
  useTranslation,
} from "./i18n/TranslationProvider";

const root = document.getElementsByTagName("main")[0];

const ServiceToName: Record<string, string> = {
  github: "GitHub",
  gitlab: "GitLab",
  default: "",
};

export function RenderOAuth() {
  const { t } = useTranslation("common.widget.oauth");
  const params = new URLSearchParams(window.location.search);
  const service =
    (params.get("service") as OAuthPageParams["service"]) ?? "default";
  const error = params.get("error") as OAuthPageParams["error"];
  const errcode = params.get("errcode") as OAuthPageParams["errcode"];
  const oauthKind =
    (params.get("oauth-kind") as OAuthPageParams["oauth-kind"]) ?? "account";
  const result = params.get("result") as OAuthPageParams["result"];

  const serviceName = ServiceToName[service] ?? "";
  const values = { service: serviceName, kind: oauthKind };

  if (result === "error") {
    return (
      <>
        <h1>{t("error_title", values)}</h1>
        <p>
          <code>{errcode}</code> {error}
        </p>
      </>
    );
    // Pending / update are mostly the same thing. Pending means a new app install, update means updating the existing app install.
  } else if (result === "pending" || result === "update") {
    return (
      <>
        <h1>{t("pending_title", values)}</h1>
        <p>{t("pending_message", values)}</p>
      </>
    );
  } else if (result === "success") {
    return (
      <>
        <h1>{t("success_title", values)}</h1>
        <p>{t("success_message")}</p>
      </>
    );
  }
  return (
    <>
      <h1>{t("unknown_title", { ...values, result: result ?? "" })}</h1>
      <p>{t("unknown_message")}</p>
    </>
  );
}

if (root) {
  const { catalog, locale } = selectWebCatalog(
    undefined,
    navigator.languages?.length ? navigator.languages : [navigator.language],
  );
  render(
    <TranslationProvider catalog={catalog} locale={locale}>
      <RenderOAuth />
    </TranslationProvider>,
    root,
  );
}
