import { info, warning, debug } from "@actions/core";
import { getExecOutput } from "@actions/exec";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";


const ENDPOINT_FILE = "/tmp/invpw-ws-endpoint.txt";
const VENV_PYTHON = "/tmp/invpw-venv/bin/python";
const HELPER = fileURLToPath(new URL("../helper/invpw_render.py", import.meta.url));

interface Rendered {
  html?: string;
  cookies?: string;
  user_agent?: string;
  status?: number;
  title?: string;
}

// invisible-playwright render request, used as the Cloudflare bypass
export async function invpwGet(session: Session, url: string): Promise<string> {
  const endpoint = process.env.INVPW_WS || (await readFile(ENDPOINT_FILE, "utf8").catch(() => "")).trim();
  if (!endpoint)
    throw new Error(`invisible-playwright endpoint missing (${ENDPOINT_FILE})`);
  if (!existsSync(HELPER))
    throw new Error(`invisible-playwright helper missing: ${HELPER}`);

  const python = existsSync(VENV_PYTHON) ? VENV_PYTHON : "python3";
  const proxy = "";
  const result = await getExecOutput(python, [HELPER, endpoint, url, proxy, session.cookies], {
    silent: true,
    ignoreReturnCode: true,
  });
  if (result.exitCode !== 0) {
    warning(result.stderr.replace(/^/gm, "    "));
    throw new Error(`invisible-playwright helper failed (exit ${result.exitCode}): ${url}`);
  }

  const rendered: Rendered = JSON.parse(result.stdout);
  debug(JSON.stringify({ ...rendered, html: undefined }));
  if ((rendered.status ?? 0) >= 400)
    throw new Error(`invisible-playwright HTTP ${rendered.status}${rendered.title ? ` (title: ${rendered.title})` : ""} for ${url}`);
  if (!rendered.html)
    throw new Error(`invisible-playwright returned empty HTML for ${url}`);

  info(`[+] Cloudflare bypass succeeded: ${url}`);
  if (rendered.cookies) session.cookies = rendered.cookies;
  if (rendered.user_agent) session.userAgent = rendered.user_agent;
  return rendered.html;
}
