import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { chromium } from "playwright-core";

const CDP_URL = "http://127.0.0.1:9222";

const server = new McpServer({
  name: "chromium-browser",
  version: "0.1.0",
});

async function getBrowser() {
  return await chromium.connectOverCDP(CDP_URL);
}

function isRealWebsite(url) {
  return (
    url.startsWith("http://") ||
    url.startsWith("https://")
  );
}

async function getPage() {
  const browser = await getBrowser();

  const pages = [];

  for (const context of browser.contexts()) {
    for (const page of context.pages()) {
      const url = page.url();

      if (isRealWebsite(url)) {
        pages.push(page);
      }
    }
  }

  if (pages.length === 0) {
    throw new Error(
      "No normal website found. Open an http:// or https:// website in Chromium first."
    );
  }

  // Use the last normal website found
  return pages[pages.length - 1];
}

server.tool(
  "browser_list_tabs",
  "List all currently open Chromium tabs",
  {},
  async () => {
    const browser = await getBrowser();

    const tabs = [];

    for (const context of browser.contexts()) {
      for (const page of context.pages()) {
        tabs.push({
          title: await page.title().catch(() => ""),
          url: page.url(),
        });
      }
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(tabs, null, 2),
        },
      ],
    };
  }
);

server.tool(
  "browser_get_current_page",
  "Get information about the current website",
  {},
  async () => {
    const page = await getPage();

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            title: await page.title(),
            url: page.url(),
          }, null, 2),
        },
      ],
    };
  }
);

server.tool(
  "browser_get_page_text",
  "Get visible text from the current website",
  {},
  async () => {
    const page = await getPage();

    const text = await page.locator("body").innerText();

    return {
      content: [
        {
          type: "text",
          text: text.slice(0, 50000),
        },
      ],
    };
  }
);

server.tool(
  "browser_get_dom",
  "Get the HTML DOM from the current website",
  {},
  async () => {
    const page = await getPage();

    const html = await page.content();

    return {
      content: [
        {
          type: "text",
          text: html.slice(0, 100000),
        },
      ],
    };
  }
);

const transport = new StdioServerTransport();

await server.connect(transport);