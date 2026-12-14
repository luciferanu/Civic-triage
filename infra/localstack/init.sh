#!/bin/bash
# Runs inside LocalStack once it is ready. Safe to re-run.
set -euo pipefail

BUCKET="${S3_BUCKET:-civic-triage-photos}"
QUEUE="${SQS_QUEUE_NAME:-civic-triage-queue}"
ORIGIN="${CORS_ORIGIN:-http://localhost:5173}"

awslocal s3api head-bucket --bucket "$BUCKET" 2>/dev/null || awslocal s3 mb "s3://$BUCKET"

awslocal s3api put-bucket-cors --bucket "$BUCKET" --cors-configuration "{
  \"CORSRules\": [{
    \"AllowedOrigins\": [\"$ORIGIN\"],
    \"AllowedMethods\": [\"GET\", \"PUT\", \"HEAD\"],
    \"AllowedHeaders\": [\"*\"],
    \"ExposeHeaders\": [\"ETag\"]
  }]
}"

awslocal sqs create-queue --queue-name "${QUEUE}-dlq" >/dev/null
DLQ_URL=$(awslocal sqs get-queue-url --queue-name "${QUEUE}-dlq" --query QueueUrl --output text)
DLQ_ARN=$(awslocal sqs get-queue-attributes --queue-url "$DLQ_URL" --attribute-names QueueArn --query Attributes.QueueArn --output text)

# maxReceiveCount is above the worker's 3 attempts so the worker can apply its rule-based fallback first.
awslocal sqs create-queue --queue-name "$QUEUE" --attributes "{
  \"VisibilityTimeout\": \"120\",
  \"RedrivePolicy\": \"{\\\"deadLetterTargetArn\\\":\\\"$DLQ_ARN\\\",\\\"maxReceiveCount\\\":\\\"5\\\"}\"
}" >/dev/null

echo "LocalStack init complete: bucket=$BUCKET queue=$QUEUE"
