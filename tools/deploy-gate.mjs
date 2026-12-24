// Run by every wrangler.toml as its build step, so no `wrangler deploy` goes out unless the type check and all tests pass.
// A failure stops the deploy. `wrangler dev` is left alone.
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

if (process.env.WRANGLER_COMMAND !== "dev") {
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  for (const command of ["npm run typecheck", "npm test"]) {
    try {
      execSync(command, { cwd, stdio: "pipe" });
      console.log(`deploy gate: ${command} passed`);
    } catch (error) {
      process.stderr.write(`${error.stdout ?? ""}${error.stderr ?? ""}`.slice(-6000));
      console.error(`deploy gate: ${command} FAILED. Nothing is deployed.`);
      process.exit(1);
    }
  }
}
