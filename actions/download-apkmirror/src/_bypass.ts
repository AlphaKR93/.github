import { info, warning, debug } from "@actions/core";


async function cfBypass(session: Session, url: string, maxRetries: number = 5): Promise<string> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const data = await fetch(`http://localhost:8000/html?url=${encodeURI(url)}`);
    const cookies_ = await fetch(`http://localhost:8000/cookies?url=${encodeURI(url)}`);

    if (data.ok && cookies_.ok) {
      const text = await data.text();
      const meta = await cookies_.json();
      info(`[+] Cloudflare bypass succeeded: ${Object.entries(data.headers.keys())}`);
      debug(text);
      debug(JSON.stringify(meta));
      session.cookies = Object.entries(meta.cookies!).map(([k, v]) => `${k}: ${v}`).join('; ');
      session.userAgent = data.headers.get("x-cf-bypasser-user-agent")!;
      return text;
    }

    warning(`[!] Cloudflare bypass attempt ${attempt}/${maxRetries} failed: ${url}`);
    await sleep(10_000);
  }

  throw new Error(`Cloudflare bypass failed after ${maxRetries} attempts: ${url}`);
}

export async function get(session: Session, url: string, maxRetries: number = 5): Promise<string> {
  return await cfBypass(session, url, maxRetries);
}

