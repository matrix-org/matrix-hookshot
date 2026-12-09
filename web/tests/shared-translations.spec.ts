import { h } from "preact";
import render from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import { TranslationProvider } from "../i18n/TranslationProvider";
import { BridgeContext } from "../context";
import { ServiceAuth } from "../components/roomConfig/Auth";
import { ProjectSearch } from "../components/elements/ConnectionSearch";
import RoomConfigView from "../components/RoomConfigView";
import GitHubState from "../components/GitHubState";
import { EmbedType } from "../BridgeAPI";
import type { BridgeAPI } from "../BridgeAPI";

const catalog = {
  feeds: { widget: { description: "Suivre un flux" } },
  github: { widget: { name: "Nom GitHub" } },
  webhook_inbound: {
    widget: { name: "Entrant", description: "Webhook entrant" },
  },
  webhook_outbound: {
    widget: { name: "Sortant", description: "Webhook sortant" },
  },
  openproject: {
    widget: { name: "Nom OpenProject", description: "Connecter OpenProject" },
  },
  common: {
    widget: {
      auth: {
        logged_in_as: "{name} est connecté.",
        logout: "Déconnexion",
      },
      search: {
        project: "Projet",
        loading: "Chargement",
        project_placeholder: "Projet : {name}",
      },
    },
  },
};

function translated(child: preact.ComponentChildren) {
  return render(h(TranslationProvider, { catalog, locale: "fr" }, child));
}

describe("shared widget translations", () => {
  it("translates navigation while falling back for missing messages", () => {
    const output = translated(
      h(RoomConfigView, {
        supportedServices: { feeds: true },
        embedType: EmbedType.Default,
        roomId: "!room",
      }),
    );
    expect(output).toContain("RSS/Atom Feeds");
    expect(output).toContain("Suivre un flux");
    expect(output).toContain("Integrations");
  });

  it("selects each integration catalog for navigation labels", () => {
    const output = translated(
      h(RoomConfigView, {
        supportedServices: {
          github: true,
          generic: true,
          genericOutbound: true,
          openproject: true,
        },
        embedType: EmbedType.Default,
        roomId: "!room",
      }),
    );
    expect(output).toContain("Entrant");
    expect(output).toContain("Sortant");
    expect(output).toContain("Connecter OpenProject");
    expect(output).toContain("Nom GitHub");
    expect(output).toContain("Nom OpenProject");
    expect(output).toContain("Webhook entrant");
    expect(output).toContain("Webhook sortant");
  });

  it("translates the authentication sentence and action and escapes the external user name", () => {
    const output = translated(
      h(
        BridgeContext.Provider,
        { value: { bridgeApi: {} as BridgeAPI } },
        h(ServiceAuth, {
          service: "github",
          authState: {
            authenticated: true,
            user: { name: "<Alice>" },
          } as never,
          onAuthSucceeded: () => {},
        }),
      ),
    );
    expect(output).toContain("Déconnexion");
    expect(output).toContain("&lt;Alice>");
    expect(output).toContain("est connecté.");
    expect(output.indexOf("&lt;Alice>")).toBeLessThan(
      output.indexOf("Déconnexion"),
    );
  });

  it("uses the same translated login message in admin settings", () => {
    const output = translated(
      h(GitHubState, { config: { identity: { name: "<Alice>" } } as never }),
    );
    expect(output).toContain("&lt;Alice> est connecté.");
    expect(output).not.toContain("<strong>");
  });

  it("preserves each integration-specific project description", () => {
    const output = translated(
      h(RoomConfigView, {
        supportedServices: { github: true, gitlab: true, jira: true },
        embedType: EmbedType.Default,
        roomId: "!room",
      }),
    );
    expect(output).toContain("Connect the room to a GitHub project");
    expect(output).toContain("Connect the room to a GitLab project");
    expect(output).toContain("Connect the room to a Jira project");
  });

  it("translates the search label and loading placeholder", () => {
    const output = translated(
      h(ProjectSearch, {
        currentInstance: "instance",
        serviceName: "GitLab",
        getProjects: async () => [],
        onPicked: () => {},
        onClear: () => {},
      }),
    );
    expect(output).toContain("Projet");
    expect(output).toContain("Projet : Chargement");
  });
  it("preserves quotes around the English search example", () => {
    const output = render(
      h(
        TranslationProvider,
        { catalog: {}, locale: "en" },
        h(ProjectSearch, {
          currentInstance: "instance",
          serviceName: "GitLab",
          getProjects: async () => [],
          onPicked: () => {},
          onClear: () => {},
        }),
      ),
    );
    expect(output).toContain("Your project name, such as 'Loading...'");
  });
});
