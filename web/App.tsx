import { Component } from "preact";
import WA, { MatrixCapabilities } from "matrix-widget-api";
import {
  BridgeAPI,
  BridgeAPIError,
  EmbedType,
  embedTypeParameter,
} from "./BridgeAPI";
import { BridgeRoomState } from "../src/widgets/BridgeWidgetInterface";
import { LoadingSpinner } from "./components/elements/LoadingSpinner";
import AdminSettings from "./components/AdminSettings";
import RoomConfigView from "./components/RoomConfigView";
import { Alert } from "@vector-im/compound-web";
import { BridgeContext } from "./context";
import { selectWebCatalog } from "./i18n/catalogs";
import {
  TranslationProvider,
  useTranslation,
} from "./i18n/TranslationProvider";

interface IMinimalState {
  error: string | null;
  errorKey?: string;
  errorParam?: string;
  busy: boolean;
}
interface ICompleteState extends IMinimalState {
  roomId: string;
  userId: string;
  roomState: BridgeRoomState;
  supportedServices: {
    [sectionName: string]: boolean;
  };
  serviceScope?: string;
  embedType: EmbedType;
  kind: "invite" | "admin" | "roomConfig";
  widgetApi: WA.WidgetApi;
  bridgeApi: BridgeAPI;
  locale: string;
}

type IState = IMinimalState | ICompleteState;

function parseFragment() {
  const fragmentString = window.location.hash || "?";
  return new URLSearchParams(
    fragmentString.substring(Math.max(fragmentString.indexOf("?"), 0)),
  );
}

class LocalWidgetError extends Error {
  constructor(
    message: string,
    readonly key: string,
    readonly parameter?: string,
  ) {
    super(message);
  }
}

function WidgetError({
  id,
  name,
  message,
}: {
  id?: string;
  name?: string;
  message?: string;
}) {
  const { t } = useTranslation("common.widget.app");
  return (
    <Alert type="critical" title={t("error_title")}>
      {id ? t(id, name === undefined ? undefined : { name }) : message}
    </Alert>
  );
}

function assertParam(fragment: URLSearchParams, name: string) {
  const val = fragment.get(name);
  if (!val)
    throw new LocalWidgetError(
      `${name} is not present in URL - cannot load widget`,
      "missing_parameter",
      name,
    );
  return val;
}

export default class App extends Component<Record<string, never>, IState> {
  private readonly translation = selectWebCatalog(
    parseFragment().get("clientLanguage"),
    navigator.languages?.length ? navigator.languages : [navigator.language],
  );

  constructor() {
    super();
    this.state = {
      error: null,
      busy: true,
    };
  }

  async componentDidMount() {
    try {
      // Start widgeting
      const qs = parseFragment();
      const widgetId = assertParam(qs, "widgetId");
      const roomId = assertParam(qs, "roomId");
      const widgetKind = qs.get("kind") as "invite" | "admin" | "roomConfig";
      const serviceScope = qs.get("serviceScope");
      const embedType = qs.get(embedTypeParameter);
      // Fetch via config.
      const widgetApi = new WA.WidgetApi(widgetId, "*");
      widgetApi.requestCapability(MatrixCapabilities.RequiresClient);
      const widgetReady = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () =>
            reject(
              new LocalWidgetError(
                "Communication timed out to your Matrix client. Your browser may be blocking access.",
                "timeout",
              ),
            ),
          5000,
        );
        widgetApi.on("ready", () => {
          clearTimeout(timeout);
          resolve();
        });
      });
      widgetApi.on(
        `action:${WA.WidgetApiToWidgetAction.NotifyCapabilities}`,
        (ev) => {
          console.log(`${WA.WidgetApiToWidgetAction.NotifyCapabilities}`, ev);
        },
      );
      widgetApi.on(`action:${WA.WidgetApiToWidgetAction.SendEvent}`, (ev) => {
        console.log(`${WA.WidgetApiToWidgetAction.SendEvent}`, ev);
      });
      // Start the widget as soon as possible too, otherwise the client might time us out.
      widgetApi.start();

      // Assuming the hosted widget is on the same API path.
      const widgetApiUrl = new URL(
        `${window.location.origin}${window.location.pathname.replace("/widgetapi/v1/static", "")}`,
      );
      const bridgeApi = await BridgeAPI.getBridgeAPI(
        widgetApiUrl.toString(),
        widgetApi,
      );
      const { userId } = await bridgeApi.verify();
      const roomState =
        widgetKind === "admin" ? await bridgeApi.state() : undefined;
      const supportedServices = await bridgeApi.getEnabledConfigSections();
      await widgetReady;
      this.setState({
        userId,
        roomState,
        roomId,
        supportedServices,
        serviceScope: serviceScope || undefined,
        embedType:
          embedType === EmbedType.IntegrationManager
            ? EmbedType.IntegrationManager
            : EmbedType.Default,
        kind: widgetKind,
        busy: false,
        widgetApi,
        bridgeApi,
        locale: this.translation.locale,
      });
    } catch (ex) {
      console.error(`Failed to set up widget:`, ex);
      let error = ex instanceof Error ? ex.message : "undefined";
      let errorKey = ex instanceof LocalWidgetError ? ex.key : undefined;
      const errorParam =
        ex instanceof LocalWidgetError ? ex.parameter : undefined;
      if (!(ex instanceof Error)) errorKey = "undefined_error";
      if (ex instanceof BridgeAPIError) {
        if (ex.errcode === "M_AS_BAD_OPENID") {
          error =
            "Could not contact your homeserver. Your instance may be misconfigured.";
          errorKey = "bad_openid";
        }
      }
      this.setState({
        error,
        ...(errorKey
          ? { errorKey, ...(errorParam ? { errorParam } : {}) }
          : {}),
        busy: false,
      });
    }
  }

  render() {
    return (
      <TranslationProvider
        catalog={this.translation.catalog}
        locale={this.translation.locale}
      >
        {this.renderContent()}
      </TranslationProvider>
    );
  }

  private renderContent() {
    const style = {
      padding:
        "embedType" in this.state &&
        this.state.embedType === EmbedType.IntegrationManager
          ? "0"
          : "16px",
    };
    if (this.state.error) {
      return (
        <div style={style}>
          <WidgetError
            id={this.state.errorKey}
            name={this.state.errorParam}
            message={this.state.error}
          />
        </div>
      );
    } else if (this.state.busy) {
      return (
        <div style={style}>
          <LoadingSpinner />
        </div>
      );
    } else if ("kind" in this.state === false) {
      console.warn("invalid state", this.state);
      return (
        <div style={style}>
          <WidgetError id="invalid_state" />
        </div>
      );
    }

    // Return the App component.
    let content;

    if (this.state.kind === "admin") {
      content = (
        <AdminSettings
          roomState={this.state.roomState}
          bridgeApi={this.state.bridgeApi}
        />
      );
    } else if (this.state.kind === "roomConfig") {
      content = (
        <RoomConfigView
          roomId={this.state.roomId}
          supportedServices={this.state.supportedServices}
          serviceScope={this.state.serviceScope}
          embedType={this.state.embedType}
        />
      );
    } else {
      return (
        <div style={style}>
          <WidgetError id="unknown_kind" />
        </div>
      );
    }

    return (
      <div style={style}>
        <BridgeContext.Provider value={{ bridgeApi: this.state.bridgeApi }}>
          {content}
        </BridgeContext.Provider>
      </div>
    );
  }
}
