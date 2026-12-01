# Montage-Check 2.2 · Solarbau24

**English** · [Deutsch](README.de.md)

## Install and switch languages

Install Node.js 24.22.3 or a later Node.js 24 release with npm. Stop any running demo and run the following in the project folder. The first start installs n8n 2.49.9 and the inbox dependencies. Allow about 5 GB of free space, internet access and several minutes.

~~~sh
npm run build
npm start
~~~

Open **http://127.0.0.1:8765**. Select **English** or **Deutsch** in the header of the inbox, delivery worksheet or interview guide. The browser remembers the choice. Switching an open result preserves its original email, execution and review status. The selected language determines the language of the next simulated email. Each fixture has a manually translated counterpart. For an incoming email written by someone else, the original text is the evidence.

## Give the demo

1. Choose **Cölbe · Partial delivery** and click **Send sample via SMTP**. The project needs 24 modules by Monday. Only 20 were promised in time, so the shortfall is four.
2. Open **Delivery lots and source evidence**. Inspect the supplier’s sentence for the remaining four and download the original .eml. Switch to German and back while the case is open.
3. Open **Data sources and n8n execution**. See the workflow steps, mock order and project, and the link to the actual execution. The header opens the workflow definition in the selected language. The execution link identifies the original run. n8n manages its own editor menus and account screens. Its first visit may prompt you to create a local owner account.
4. Open **Draft reply** and choose **Mark as reviewed**. Then send **Cölbe · Revised promise**. All 24 are now promised in time and the shortfall is zero. **Unclear date** and **Unknown purchase order** go to manual review. **Marburg · Partial delivery** yields four missing out of 16 for a different cutoff.
5. The footer opens the **Interview guide** and **Delivery worksheet**. In the worksheet, edit a supported delivery clause to try your own quantity or date.

## What runs locally

| Component                      | Role                                                                                                                                                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SMTP + Nodemailer + Mailparser | Port 2525 receives original MIME emails addressed to einkauf@solarbau24.example. Five fixtures per language are stored in live/fixtures.                                                                                 |
| Node.js + SQLite               | The inbox at 8770 stores original bytes, queue state, attempts, decisions, source snapshots and review times in data/inbox.sqlite. The entry point at 8765 also serves the worksheet.                                    |
| n8n                            | Four published workflows cover English and German for the inbox and worksheet. An email webhook requests extraction, fetches the PDS order and Pipedrive project over HTTP, validates the result and returns a decision. |
| Mock APIs                      | The PDS order service at 8772 and Pipedrive project service at 8771 run as separate processes. Open /orders/MB-208 or /projects/PD-DEMO-08 on the corresponding service.                                                 |
| Rules + optional local Qwen    | Language-aware extraction identifies quantities, dates and original clauses. The validator checks every proposed lot and calculates the shortfall using the project’s cutoff.                                           |

**Local model.** On Windows, stop the demo with Ctrl+C, build the HTML with `npm run build` and run **Start-AI.cmd**. The first run downloads checksum-verified llama.cpp CPU binaries and Qwen2.5-1.5B-Instruct Q4_K_M (allow about another 1.5 GB). Choose **Local model** in the inbox. You can also configure an existing loopback inference service with MODEL_URL and MODEL_NAME or start your own model with GGUF_PATH and LLAMA_SERVER_BIN.

**Audit and replay.** SMTP persists accepted mail before acknowledgment. Resending an identical .eml reuses its record. Reusing an existing Message-ID with different content is rejected. Each email represents one delivery snapshot. Failures are retried up to three times, then can be retried manually. After an interrupted workflow call, n8n may record another execution, while the inbox keeps one result per original. Date expressions use the email date in Europe/Berlin. Unsupported wording goes to human review. Draft approval writes a timestamp. All suppliers, projects, orders and emails are fictional.

**Verification.** After building the HTML, run the commands below from the project folder. The live checks require a running demo, add synthetic messages and mark a draft as reviewed. Add **--model** to the second command when the model-enabled demo is running.

```powershell
npm test
node live/verify.mjs
```
