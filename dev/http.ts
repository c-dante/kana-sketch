import type { IncomingMessage } from "node:http";

export class RequestError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

// A request's body as text, rejecting it once it passes the size limit.
export function readBody(req: IncomingMessage, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk;
      if (body.length > maxBytes) reject(new RequestError(`Body exceeds ${maxBytes} bytes`, 413));
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}
