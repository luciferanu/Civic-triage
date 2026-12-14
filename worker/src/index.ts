import {
  DeleteMessageCommand, GetQueueUrlCommand, ReceiveMessageCommand, SendMessageCommand, type Message,
} from "@aws-sdk/client-sqs";
import { TriageJobSchema } from "@civic/shared";
import { ai } from "./ai/index.js";
import { loadPhoto, sqs } from "./aws.js";
import { config } from "./config.js";
import { pool } from "./db.js";
import { triageTicket } from "./triage.js";

const MAX_ATTEMPTS = 3;
const SWEEP_MS = 60_000;
const stop = new AbortController();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function handle(queueUrl: string, message: Message) {
  const remove = () => sqs.send(new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: message.ReceiptHandle }));

  let ticketId: string;
  try {
    ticketId = TriageJobSchema.parse(JSON.parse(message.Body ?? "")).ticketId;
  } catch {
    console.error("Dropping malformed message:", message.Body);
    await remove();
    return;
  }

  const attempt = Number(message.Attributes?.ApproximateReceiveCount ?? 1);
  try {
    const done = await triageTicket(ticketId, ai, loadPhoto);
    console.log(done ? `Triaged ${ticketId}` : `Skipped ${ticketId} (not pending)`);
  } catch (err) {
    const reason = (err as Error).message;
    console.error(`Triage attempt ${attempt} for ${ticketId} failed: ${reason}`);
    await pool.query("UPDATE tickets SET triage_error = $2 WHERE id = $1 AND status = 'PENDING_TRIAGE'",
      [ticketId, reason.slice(0, 500)]);
    if (attempt < MAX_ATTEMPTS) return; // visibility timeout expires and SQS redelivers
    await triageTicket(ticketId, ai, loadPhoto, true);
    console.warn(`Triaged ${ticketId} with the rule-based fallback`);
  }
  await remove();
}

/** Re-queues tickets whose message was never published or was lost. Duplicate messages are harmless. */
async function sweep(queueUrl: string) {
  const { rows } = await pool.query(
    `SELECT id FROM tickets WHERE status = 'PENDING_TRIAGE'
       AND created_at < now() - interval '10 minutes'
     ORDER BY created_at LIMIT 50`,
  );
  for (const row of rows) {
    await sqs.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify({ ticketId: row.id }) }));
  }
}

async function main() {
  const { QueueUrl } = await sqs.send(new GetQueueUrlCommand({ QueueName: config.queueName }));
  console.log(`Worker polling ${config.queueName} using AI provider "${ai.label}"`);
  let lastSweep = 0;

  while (!stop.signal.aborted) {
    try {
      if (Date.now() - lastSweep > SWEEP_MS) {
        lastSweep = Date.now();
        await sweep(QueueUrl!);
      }
      const { Messages = [] } = await sqs.send(new ReceiveMessageCommand({
        QueueUrl,
        MaxNumberOfMessages: 1,
        WaitTimeSeconds: 10,
        VisibilityTimeout: 120,
        MessageSystemAttributeNames: ["ApproximateReceiveCount"],
      }), { abortSignal: stop.signal });
      for (const message of Messages) await handle(QueueUrl!, message);
    } catch (err) {
      if (stop.signal.aborted) break;
      console.error("Worker loop error:", (err as Error).message);
      await sleep(3000);
    }
  }
  await pool.end();
}

for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => stop.abort());

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
