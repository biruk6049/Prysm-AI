import { z } from "zod";

// Configure Zod before constructing any schemas shared with the browser.
// Its default code generation probe conflicts with the document script policy.
if (typeof window !== "undefined") z.config({ jitless: true });

export { z };
