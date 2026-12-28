/** Paddle.js from Paddle's CDN, loaded on the billing page only. */
type PaddleJs = {
  Environment: { set: (e: "sandbox" | "production") => void };
  Initialize: (o: { token: string; eventCallback?: (e: { name?: string }) => void }) => void;
  Checkout: { open: (o: { transactionId: string; settings?: Record<string, unknown> }) => void };
};
declare global { interface Window { Paddle?: PaddleJs } }
let ready: Promise<PaddleJs> | null = null;

export function loadPaddle(env: "sandbox" | "production", token: string, onEvent: (name?: string) => void) {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    const init = () => {
      const P = window.Paddle;
      if (!P) return reject(new Error("paddle_missing"));
      if (env === "sandbox") P.Environment.set("sandbox");
      P.Initialize({ token, eventCallback: (e) => onEvent(e.name) });
      resolve(P);
    };
    if (window.Paddle) return init();
    const s = document.createElement("script");
    s.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    s.onload = init;
    s.onerror = () => { ready = null; reject(new Error("paddle_load_failed")); };
    document.head.appendChild(s);
  });
  return ready;
}
