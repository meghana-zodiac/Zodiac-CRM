import { Children, isValidElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WhatsAppPilotDeliveryControls } from "./whatsapp-pilot-delivery-controls";

const { mutate, state } = vi.hoisted(() => ({
  mutate: vi.fn(),
  state: { paused: false, optedOut: false, sendingEnabled: false },
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({
    data: {
      ...state,
      status: "snapshot",
      canRecordOptOut: true,
      testTarget: { name: "Aarav Test Contact", suffix: "0011" },
    },
  }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: () => ({ mutate, isPending: false }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/aisensy-pilot.functions", () => ({ whatsappPilotDelivery: vi.fn() }));
vi.mock("@/components/ui/button", () => ({ Button: "mock-button" }));

type ControlProps = { children?: ReactNode; onClick?: () => void; disabled?: boolean };

function findControl(node: ReactNode, title: string): ControlProps | undefined {
  if (!isValidElement<ControlProps>(node)) return undefined;
  if (node.type === "mock-button" && node.props.children === title) return node.props;
  for (const child of Children.toArray(node.props.children)) {
    const match = findControl(child, title);
    if (match) return match;
  }
}

describe("WhatsApp pilot pause button", () => {
  beforeEach(() => {
    mutate.mockClear();
    state.paused = false;
    state.optedOut = false;
    state.sendingEnabled = false;
  });

  it("submits pause and resume as separate actions without enabling sending", () => {
    const current = () => WhatsAppPilotDeliveryControls({ leadId: "test-lead" });
    expect(findControl(current(), "Send internal test")?.disabled).toBe(true);

    findControl(current(), "Pause pilot")?.onClick?.();
    expect(mutate).toHaveBeenLastCalledWith("pause");

    state.paused = true;
    findControl(current(), "Resume pilot")?.onClick?.();
    expect(mutate).toHaveBeenLastCalledWith("resume");
    expect(findControl(current(), "Send internal test")?.disabled).toBe(true);
  });

  it("disables the opt-out action when the number is already recorded", () => {
    state.optedOut = true;
    const view = WhatsAppPilotDeliveryControls({ leadId: "test-lead" });
    expect(findControl(view, "Opt-out recorded")?.disabled).toBe(true);
  });
});
