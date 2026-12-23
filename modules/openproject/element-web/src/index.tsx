import * as React from "react";
import "./../css/index.css";
import type {
  Api,
  CustomMessageComponentProps,
  Module,
  ModuleFactory,
} from "@element-hq/element-web-module-api";
import { TranslationProvider } from "./i18n/TranslationProvider";
import { OpenProjectMessageRenderer } from "./OpenProjectMessageRenderer";
import type { OpenProjectContent } from "./models/OpenProjectMatrixEventContent";

class HookshotOpenProjectModule implements Module {
  public static readonly moduleApiVersion = "^2.0.0";

  public constructor(private readonly api: Api) {}

  public async load(): Promise<void> {
    function shouldRender(
      mxEvent: CustomMessageComponentProps["mxEvent"],
    ): boolean {
      if (mxEvent.type !== "m.room.message") {
        return false;
      }
      const content = mxEvent.content;
      return !!content["org.matrix.matrix-hookshot.openproject.work_package"];
    }

    this.api.customComponents.registerMessageRenderer(
      shouldRender,
      (props) => {
        const content = props.mxEvent.content;
        return (
          <TranslationProvider clientLanguage={this.api.i18n?.language}>
            <OpenProjectMessageRenderer data={content as OpenProjectContent} />
          </TranslationProvider>
        );
      },
      { allowEditingEvent: false },
    );
  }
}

export default HookshotOpenProjectModule satisfies ModuleFactory;
