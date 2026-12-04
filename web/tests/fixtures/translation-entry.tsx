import { render } from "preact";
import english from "../../../i18n/en.json";
import { TranslationProvider } from "../../i18n/TranslationProvider";
import { Translated } from "./Translated";

render(
  <TranslationProvider catalog={english} locale="en">
    <Translated />
  </TranslationProvider>,
  document.body,
);
