import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SignalBadge } from "../components/signal/signal-badge";

for (const action of ["BUY", "SELL", "HOLD", "WAIT"] as const) {
  for (const size of ["sm", "lg", "xl"] as const) {
    test(`${action} (${size}) has visible text and an accessible status`, () => {
      const html = renderToStaticMarkup(<SignalBadge action={action} size={size} />);
      assert.ok(html.includes(`</svg>${action}</span>`));
      assert.ok(html.includes(`aria-label="Signal: ${action}"`));
      assert.ok(html.includes(`data-size="${size}"`));
      assert.match(html, /role="status"/);
      assert.match(html, /<svg [^>]*aria-hidden="true"/);
    });
  }
}
