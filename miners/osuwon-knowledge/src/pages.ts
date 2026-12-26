// Written by tools/knowledge-index.mjs: 44 pages as [address, title, headings]. No other text of the documentation is kept.
export const PAGES: readonly (readonly [string, string, string])[] = [
 [
  "introduction",
  "What is Telegraph",
  "How Telegraph Works Underneath; The Three Forces; How a Signal Gets Delivered; WebSocket: A Continuous Signal Stream; Where to Go Next"
 ],
 [
  "whats-new-v2",
  "What Changed in V2",
  "Everyone; If you call the API; If you build a smart contract; If you run a miner; If you want a new Intent; If you write scoring adapters or contribute data"
 ],
 [
  "using/consume-intelligence",
  "Start Here",
  "The quickest way: an API key; Pay from your own wallet (advanced); What an intent can publish; Ways to make a request; Copy-paste request (own wallet)"
 ],
 [
  "using/intent-schema",
  "Browse Intents & Schemas",
  "List the intents; Read one intent's schema; See who ranks where; Next"
 ],
 [
  "using/engine-ask",
  "Make a Request",
  "Auto-Routed Ask; Errors before payment; Multi-miner asks (maxbudgetusdc); The answer's shape; Canonical ask: intent + params; What a param can say; How the node completes your request; When params are refused; Direct Ask; Native form: the miner's own request; Canonical form: intent + params on one miner; Pre-request validation; The payment gate runs first; Listing Available Miners; Available Intents; Streaming over WebSocket; When to Use What"
 ],
 [
  "using/inference-paths",
  "Choose a Delivery Path",
  "The short answer; The comparison; The minimum that works, per path; HTTP request — auto-routed; Direct HTTP request; MCP server; WebSocket; ERC-8183 job; On-chain miner request (removed); Before any of them: discovery is free; Verifying afterwards"
 ],
 [
  "using/x402-inference",
  "Pay per Request (x402)",
  "What You Need; Step 1: Discover Available Miners; Step 2: Make a Request — Receive the 402; Step 3: Complete the Payment; Step 4: Retry with Payment Header; Step 5: Receive the Response; When a Paid Request Fails; Verifying a call; Your receipt; Payment Networks; Dynamic Pricing; Endpoints That Don't Require Payment (Discovery)"
 ],
 [
  "using/escrow-inference",
  "Pay from Escrow",
  "Why Escrow Instead of x402; What You Need; Step 1: Fund Your Escrow; Funding somebody else; Step 2: Read the Challenge; Step 3: Sign and Send; Step 4: Read the Receipt; Putting It Together; When a Payment Is Refused; Withdrawing; Related"
 ],
 [
  "using/api-keys",
  "Use an API Key",
  "What a key is; Step 1: Create an account; Step 2: Deposit; Step 3: Create a key; Step 4: Make your first call; Choose a reply mode; One JSON reply (\"stream\": false); A stream of events (leave stream out); Request options; Other endpoints; What a key can call; Ask the network directly; Choose how a call is paid; Use it from an AI agent; Limits; Errors; Keep a key safe; Questions"
 ],
 [
  "using/hackathon-submission-api",
  "Submit Hackathon Entries by API",
  "Before you start; The message; Submit; What Part 2 reviewers expect; Edit; Withdraw; List your entries; Errors"
 ],
 [
  "using/anjoman-skill",
  "Anjoman Skill for AI Agents",
  "What you get; Step 1: Get an API key; Step 2: Install the skill; Step 3: Add your key; Option A: save it once with login (recommended); Option B: an environment variable; Check that it worked; Step 4: Ask something; How it works; The report; Follow-ups; An exact intent, or one miner; Develop a request first (optional); Spending; Make Anjoman the default; Where it works; Skill or MCP server; Errors; Keep a key safe; Questions"
 ],
 [
  "using/daemon-signals",
  "Read the Daemon Feed",
  "What the Daemon Does; Reading the Feed; List signals; Top signals by interest; Categories; Health; Building on the Feed; What This Is Not"
 ],
 [
  "using/websocket-signals",
  "Stream over WebSocket",
  "Step 1: Connect and Authenticate; A minimal client; Step 2: Subscribe to Intents; Pre-request validation on ask and askdirect; Step 3: Receive Signals; Understanding the Daemon Cycle; How Delivery is Settled; receipt — what you were charged; How ask and askdirect are billed; Funding your escrow; Keeping the Connection Alive; What Collectors Produce"
 ],
 [
  "using/erc8183-jobs",
  "On-Chain Jobs",
  "The job lifecycle; Step 1: Approve the Diamond for the job's USDC; Step 2: Find the intent id and its layout; How values are laid out; The layout only grows; Step 3: Create the job; Price; Step 4: Implement the callback; Step 5: Wait for the outcome; When a job fails; Cancelling a job; A complete run; Reverts you may hit"
 ],
 [
  "using/mcp-server",
  "AI Agents (MCP)",
  "Architecture; Setup; 1. Make an API key; 2. Add balance; 3. Add Telegraph to your agent; 4. Ask something; Advanced: your own wallet; 1. Make your Telegraph wallet; 2. Get test funds; 3. Move the USDC into escrow; 4. Add Telegraph to your agent; 5. Ask something; Commands; Tools; How payments work; API key mode; Settings; Integration guides; Claude Desktop; Cursor; VS Code; Claude Code; VS Code / Continue; Goose; Hermes; OpenClaw; LangChain / LangGraph (Python); LangChain / LangGraph (TypeScript); ElizaOS; Any MCP client; Problems; Skill registration; Security notes"
 ],
 [
  "miners/miner-overview",
  "What Miners Do",
  "How Miners Earn; Getting paid; Signal Pricing; How Routing Works; New miners and host updates; Spot Checks and Revocation; What You Need to Become a Miner; Current Active Miners (Testnet); Next Steps"
 ],
 [
  "miners/yaml-config",
  "YAML Configuration",
  "What changed in V2 (read this if you have an older YAML); Minimal Example; Field Reference; Top-Level Fields; Pick an unused slug; Docs (Optional); Limitations (Optional); Errors (Optional); Auth; API keys; Endpoints; Why description, intents and params decide whether you get traffic; params : the request contract; Semantics; Intents must be intents, not prefixes; Intent mapping (optional); On-chain jobs and the onchain block; Operational Settings (Optional); Complete Example; Validation Before Registration; Check it yourself; Common Validation Failures"
 ],
 [
  "miners/validation-api",
  "Validation API",
  "Request; Response; The two stages; What success actually proves; Identity pre-checks; What happens to the API key; Status codes; Worked example; Validating against your own node; Next Steps"
 ],
 [
  "miners/miner-registration",
  "Registering as a Miner",
  "The easy way: the registration interface; Prerequisites; Step 1: Pick your intents; Step 2: Compute the YAML hash; Step 3: Upload your YAML; Step 4: Register on-chain; What the bond costs; When registration opens; Registering from a wallet that holds no gas; Step 5: Confirm the registration; Step 6: Wait for nodes to activate you; If it isn't there; Request-contract rejections; Identity rejections; Step 7: Scoring and routing; Updating your miner; Installing or rotating your API key; Deregistering; Troubleshooting"
 ],
 [
  "miners/miner-ids",
  "Your Miner Id",
  "Find your id; What keeps your id; Bring an ended id back; Move an id to another wallet; Claim the last earnings before you offer; Your slug stays with your id; Calling a miner by id; Revert messages; ABI for scripts and AI agents"
 ],
 [
  "miners/miner-validation",
  "Miner Validation and Disqualification",
  "Part 1: Validation at registration; When it runs; What is asked, by intent kind; The pass bar; Problems on the node's side never count against you; Modes; Check your result; If an intent failed; Part 2: Disqualification during epochs; How it differs from a validation failure; What to fix first; 404 (or another 4xx) for inputs you don't cover; Timeouts; Wrong shape; Next Steps"
 ],
 [
  "miners/requalify-miner",
  "Disqualified for an Intent? How to Get Back In",
  "What disqualification is; Step 1: Check your status; Step 2: Fix the miner; Step 3: Find your registration id; Option 1: requalifyMiner (recommended); With Etherscan (no code); With cast; With ethers v6; With viem; Option 2: updateMiner; Step 4: Check that it worked; Revert messages; ABI for scripts and AI agents"
 ],
 [
  "scoring/build-a-scoring-module",
  "Build an Evaluator Adapter",
  "What is an evaluator adapter?; What environment does it run in?; Deterministic intents take no adapter; Evaluator adapters (judgment and hybrid intents); What the node checks; The training record; Families: one module for many intents; What checks your module must pass; Stage 1: structural checks; Stage 2 for model adapters: competition on the hidden evaluation pool; How to submit / register your module; The easy way; Registering directly; The runnable endpoint; Registering without holding gas; Getting your registrationId; You can't register the same binary twice; After you register; Checking your module's status; Rejection reasons for Evaluator adapters; Knowing what you're up against; Removing or replacing your module; Taking a module down; What actually happens when you deregister; Replacing a module; Putting the same module back; What it costs; Tips for building a good evaluator adapter"
 ],
 [
  "scoring/current-models",
  "Supported Scoring Model",
  "Files you need; Compatibility; License and attribution"
 ],
 [
  "scoring/train-a-scoring-adapter",
  "Train an Evaluator Adapter",
  "What the node scores; Prerequisites; 1. Prepare preference pairs; 2. Train; 3. Export; 4. Validate and smoke-score the actual package; 5. Serve the runnable endpoint; 6. Host and register"
 ],
 [
  "scoring/upgrade-shared-foundation",
  "Upgrading to the Shared Foundation Model",
  "Adapter authors; Runnable executor operators; Node operators; Miners and evaluation-data contributors"
 ],
 [
  "scoring/contribute-evaluation-data",
  "Contribute Evaluation Data",
  "What the pool is used for; What a row looks like; Signing and uploading; The response; Errors; Limits; What happens to your rows; The material check; Truth sources (deterministic intents); Writing one; Uploading a truth source; What a truth source must pass; How a truth source is used; When your rows take effect; How your rows are used, and how use is recorded; Checking your rows"
 ],
 [
  "bounties/overview",
  "Telegraph Bounties",
  "Start with an open Issue; What appears on the board; Rewards; Next"
 ],
 [
  "bounties/your-first-bounty",
  "Your First Bounty",
  "1. Choose an open Issue; 2. Claim only work you can deliver; 3. Build against the acceptance criteria; 4. Keep the claim active; 5. Submit evidence; 6. Know what approval means"
 ],
 [
  "bounties/reading-a-bounty",
  "Reading a Bounty",
  "The parts that matter; Labels; Before you claim"
 ],
 [
  "bounties/evaluation-material",
  "Evaluation Material",
  "Start with the Issue; Useful contribution evidence; What happens next"
 ],
 [
  "bounties/building-an-adapter",
  "Building an Adapter",
  "Use the public build guides; What to submit"
 ],
 [
  "bounties/using-ai",
  "Working With an AI Assistant",
  "Give it the real scope; Keep these out of the chat; A useful prompt"
 ],
 [
  "bounties/how-a-bounty-works",
  "How a Bounty Works",
  "Contributor commands; Review; Limits of the board"
 ],
 [
  "bounties/rules-and-rewards",
  "Rules and Rewards",
  "Rules; Only intents that already exist; Rewards"
 ],
 [
  "bounties/season-two",
  "Bounties and Season II",
  ""
 ],
 [
  "bounties/questions",
  "Questions",
  "Can I work on an Issue that someone else claimed?; Do I get paid?; What should I submit?; Can I put evaluation examples or customer requests in the Issue?; What if the Issue is unclear?; What if I find a security problem?"
 ],
 [
  "bounties/command-line",
  "For Developers and Agents",
  "Agent rules"
 ],
 [
  "bounties/glossary",
  "Bounty Glossary",
  ""
 ],
 [
  "protocol/how-it-works",
  "How It Works",
  "Intents: The Unit of Intelligence; The Miner: Supplying Intelligence; From a Request to an Answer; The Validation Pipeline; The Evaluation Pool; Spot Checks: Continuous Mid-Epoch Validation; Signal Delivery; The Autonomous Daemon Loop; Off-Chain Execution, On-Chain Security"
 ],
 [
  "protocol/tokenomics",
  "Tokenomics",
  "MACHINA: The Protocol Token; Where the USDC Goes; How Miners Earn: USDC Entitlements; Signal Pricing: Floor + Demand Multiplier; Protocol Fee; Delegated Staking"
 ],
 [
  "protocol/addresses-and-params",
  "Addresses & Parameters",
  "Testnet: Ethereum Sepolia (Chain ID 11155111); Getting test tokens; Network Configuration; Node Endpoints (Live Testnet Node); Active Miners (Testnet); Genesis Protocol Parameters; Tokenomics; Validator & Consensus; Scoring & Penalties; Miner; Demand Multiplier Tiers; Jobs; Gas & Escrow; Governance"
 ],
 [
  "protocol/roles",
  "Roles",
  "Agent; Miner; Validator; Evaluator (Adapter Author and Material Contributor); Delegator"
 ],
 [
  "using/intents",
  "Intents",
  "Prefixes and intents; Reading the catalog; Read an intent's consumption contract; Off-chain API consumption; On-chain consumption; The three kinds; Prefixes seeded at genesis; GENERAL intents; The spec of an intent; Asking with an intent; Plain language (the Engine picks the intent); Canonical (you name the intent and send typed params); Proposing a new intent; Before you propose; Propose; Follow the proposal; What can go wrong; After your intent is approved; A note on coverage"
 ]
];
