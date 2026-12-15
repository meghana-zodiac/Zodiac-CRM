import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LinkedInLink } from "./linkedin-link";
describe("LinkedIn profile links", () => {
  it("opens the saved profile in a protected new tab", () => {
    const html = renderToStaticMarkup(<LinkedInLink value="www.linkedin.com/in/priya-hr" />);
    expect(html).toContain('href="https://www.linkedin.com/in/priya-hr"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });
  it("never renders an unsafe stored value as a link", () => {
    expect(renderToStaticMarkup(<LinkedInLink value="javascript:alert(1)" />)).not.toContain(
      "href=",
    );
  });
});
