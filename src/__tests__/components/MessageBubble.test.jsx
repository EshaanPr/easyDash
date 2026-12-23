import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import MessageBubble from "../../components/Messaging/MessageBubble";

const renderMessage = (content) =>
  render(
    <MessageBubble
      message={{
        event_id: "$1",
        sender: "@alice:matrix.org",
        content,
        timestamp: "2026-01-15T12:00:00.000Z",
      }}
      isOwnMessage={false}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      formatTimestamp={() => "12:00"}
      getUserColor={() => "#1976d2"}
      getInitials={() => "A"}
    />,
  );

describe("MessageBubble content", () => {
  it.each([
    "it's",
    'Tom & Jerry said "hi"',
    "https://example.com/a/b",
    "1 < 2 > 0",
    "&#x27; typed literally",
  ])("displays %s exactly as written", (content) => {
    renderMessage(content);
    expect(screen.getByText(content)).toBeInTheDocument();
  });

  it.each([
    "<img src=x onerror=alert(1)>",
    "<script>alert(1)</script>",
    '<a href="javascript:alert(1)">click</a>',
  ])("shows %s as text without creating the element", (content) => {
    const { container } = renderMessage(content);
    expect(screen.getByText(content)).toBeInTheDocument();
    expect(container.querySelector("img, script, a")).toBeNull();
  });

  it("truncates very long messages", () => {
    renderMessage("a".repeat(50001));
    expect(
      screen.getByText("a".repeat(50000) + "... (truncated)"),
    ).toBeInTheDocument();
  });
});
