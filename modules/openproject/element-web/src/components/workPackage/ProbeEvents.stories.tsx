import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  AnchorMessageViewModel,
  type AnchorProbeState,
  type AnchorViewModel,
  type AnchorViewSnapshot,
} from "../../viewmodels/workPackage/AnchorMessageViewModel";
import { minimalAnchorContent } from "../../../storybook/fixtures";
import { AnchorView } from "./AnchorView";

function ProbeEventStory({ probe }: { probe: AnchorProbeState }) {
  const snapshot = new AnchorMessageViewModel({
    data: minimalAnchorContent,
  }).getSnapshot();
  if (!snapshot) {
    return null;
  }

  const probeSnapshot: AnchorViewSnapshot = { ...snapshot, probe };
  const vm: AnchorViewModel = {
    getSnapshot: () => probeSnapshot,
    subscribe: () => () => {},
    retry: () => {},
  };

  return <AnchorView vm={vm} />;
}

const meta = {
  title: "OpenProject/Work package/Probe events",
  component: AnchorView,
  tags: ["autodocs"],
} satisfies Meta<typeof AnchorView>;

export default meta;
type Story = StoryObj;

export const Loading: Story = {
  render: () => <ProbeEventStory probe={{ kind: "loading" }} />,
};

export const Verified: Story = {
  render: () => <ProbeEventStory probe={{ kind: "result", result: "ok" }} />,
};

export const NotConnected: Story = {
  render: () => (
    <ProbeEventStory probe={{ kind: "result", result: "not_connected" }} />
  ),
};

export const NotActive: Story = {
  render: () => (
    <ProbeEventStory probe={{ kind: "result", result: "not_active" }} />
  ),
};

export const NotAuthorized: Story = {
  render: () => (
    <ProbeEventStory probe={{ kind: "result", result: "not_authorized" }} />
  ),
};

export const Unavailable: Story = {
  render: () => <ProbeEventStory probe={{ kind: "unavailable" }} />,
};

export const Disabled: Story = {
  render: () => <ProbeEventStory probe={{ kind: "disabled" }} />,
};
