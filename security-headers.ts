// Single source for the page's security headers. Used by `vite preview` (so Playwright runs
// under the real CSP) and by any server entry; a unit test keeps a host config file in sync.

const contentSecurityPolicy = [
  "default-src 'none'",
  // wasm-unsafe-eval e o que permite compilar WebAssembly sem liberar eval() de JS.
  // Sem isto o Inkvec nao instancia, e o erro aparece como falha do motor, nao da CSP.
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "font-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const deniedFeatures = [
  "accelerometer",
  "autoplay",
  "camera",
  "geolocation",
  "gyroscope",
  "magnetometer",
  "microphone",
  "payment",
  "usb",
];

const permissionsPolicy = deniedFeatures
  .map((feature) => `${feature}=()`)
  .join(", ");

export const pageHeaders: Readonly<Record<string, string>> = {
  "Content-Security-Policy": contentSecurityPolicy,
  "Permissions-Policy": permissionsPolicy,
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  // No includeSubDomains: not every subdomain of a future custom domain is known to be HTTPS.
  "Strict-Transport-Security": "max-age=63072000",
};
