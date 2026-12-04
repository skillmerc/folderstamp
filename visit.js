// Counts one view of the product page (src/app/count.js has the rules: no cookies, our own tests and CI left out).
import config from "./app/config.js";
import { createCounter } from "./app/count.js";
createCounter(config, "landing").view();
