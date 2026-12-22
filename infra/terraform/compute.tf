resource "aws_ecr_repository" "api" {
  name                 = "${local.name_prefix}-api"
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration { scan_on_push = true }
}

resource "aws_ecr_lifecycle_policy" "api" {
  repository = aws_ecr_repository.api.name
  # A count-only "keep 2" rule over tagStatus=any can expire the immutable
  # digest an active or rollback ECS task definition still references. Only
  # disposable `test-`-tagged pushes get aggressively pruned; `deploy-`-tagged
  # release images (see infra/README.md's push instructions) keep a bounded
  # rollback set, and untagged manifests from failed pushes are swept
  # separately. Anything tagged outside these two prefixes is left alone.
  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Expire orphaned untagged images"
        selection    = { tagStatus = "untagged", countType = "imageCountMoreThan", countNumber = 1 }
        action       = { type = "expire" }
      },
      {
        rulePriority = 2
        description  = "Expire disposable test- images beyond the 2 most recent"
        selection = {
          tagStatus     = "tagged",
          tagPrefixList = ["test-"],
          countType     = "imageCountMoreThan",
          countNumber   = 2
        }
        action = { type = "expire" }
      },
      {
        rulePriority = 3
        description  = "Keep a bounded rollback set of deploy- release images"
        selection = {
          tagStatus     = "tagged",
          tagPrefixList = ["deploy-"],
          countType     = "imageCountMoreThan",
          countNumber   = 10
        }
        action = { type = "expire" }
      },
    ]
  })
}

resource "aws_ecr_repository" "worker" {
  name                 = "${local.name_prefix}-worker"
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration { scan_on_push = true }
}

resource "aws_ecr_lifecycle_policy" "worker" {
  repository = aws_ecr_repository.worker.name
  # See aws_ecr_lifecycle_policy.api above for why this is split by tag prefix
  # instead of a single count-only rule.
  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Expire orphaned untagged images"
        selection    = { tagStatus = "untagged", countType = "imageCountMoreThan", countNumber = 1 }
        action       = { type = "expire" }
      },
      {
        rulePriority = 2
        description  = "Expire disposable test- images beyond the 2 most recent"
        selection = {
          tagStatus     = "tagged",
          tagPrefixList = ["test-"],
          countType     = "imageCountMoreThan",
          countNumber   = 2
        }
        action = { type = "expire" }
      },
      {
        rulePriority = 3
        description  = "Keep a bounded rollback set of deploy- release images"
        selection = {
          tagStatus     = "tagged",
          tagPrefixList = ["deploy-"],
          countType     = "imageCountMoreThan",
          countNumber   = 10
        }
        action = { type = "expire" }
      },
    ]
  })
}

resource "aws_ecs_cluster" "this" { name = local.name_prefix }

resource "aws_cloudwatch_log_group" "api" {
  name              = "/ecs/${local.name_prefix}/api"
  retention_in_days = 7
}

resource "aws_cloudwatch_log_group" "worker" {
  name              = "/ecs/${local.name_prefix}/worker"
  retention_in_days = 7
}

resource "aws_cloudwatch_log_group" "migrate" {
  name              = "/ecs/${local.name_prefix}/migrate"
  retention_in_days = 7
}

resource "aws_cloudwatch_log_group" "db_admin" {
  count             = var.enable_db_admin ? 1 : 0
  name              = "/ecs/${local.name_prefix}/db-admin"
  retention_in_days = 7
}

data "aws_iam_policy_document" "task_assume_role" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "execution" {
  name               = "${local.name_prefix}-ecs-execution"
  assume_role_policy = data.aws_iam_policy_document.task_assume_role.json
}

resource "aws_iam_role_policy_attachment" "execution" {
  role       = aws_iam_role.execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

data "aws_iam_policy_document" "execution_secrets" {
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.app.arn, local.db_master_secret_arn]
  }
}

resource "aws_iam_role_policy" "execution_secrets" {
  name   = "read-app-secrets"
  role   = aws_iam_role.execution.id
  policy = data.aws_iam_policy_document.execution_secrets.json
}

resource "aws_iam_role" "api_task" {
  name               = "${local.name_prefix}-api-task"
  assume_role_policy = data.aws_iam_policy_document.task_assume_role.json
}

data "aws_iam_policy_document" "api_task" {
  statement {
    # PutObjectTagging: a submitted business document is tagged so the private
    # bucket lifecycle rule enforces its retention cap (data.tf).
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:PutObjectTagging"]
    resources = ["${aws_s3_bucket.private.arn}/*"]
  }
  statement {
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.public.arn}/*"]
  }
  # No SQS access: the API only writes outbox rows in the request transaction;
  # the worker's OutboxRelayService is the sole SQS sender.
}

resource "aws_iam_role_policy" "api_task" {
  name   = "api-s3-send-verifications"
  role   = aws_iam_role.api_task.id
  policy = data.aws_iam_policy_document.api_task.json
}

resource "aws_iam_role" "worker_task" {
  name               = "${local.name_prefix}-worker-task"
  assume_role_policy = data.aws_iam_policy_document.task_assume_role.json
}

data "aws_iam_policy_document" "worker_task" {
  statement {
    # The retention scan deletes business documents past their retention period
    # (VerificationDocumentRetentionService). The worker reads no private objects.
    actions   = ["s3:DeleteObject"]
    resources = ["${aws_s3_bucket.private.arn}/*"]
  }
  statement {
    # ChangeMessageVisibility (here and on inbound_emails): the consumer heartbeat
    # keeps a slow batch invisible past the 120s timeout (server/src/queue/worker-loops.ts).
    # The worker relays notification email outbox rows to this queue and
    # consumes them; the API task only writes outbox rows and gets no access.
    actions   = ["sqs:SendMessage", "sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:ChangeMessageVisibility", "sqs:GetQueueAttributes"]
    resources = [aws_sqs_queue.emails.arn]
  }
  statement {
    actions   = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:ChangeMessageVisibility", "sqs:GetQueueAttributes"]
    resources = [aws_sqs_queue.inbound_emails.arn]
  }
  statement {
    # Business metrics (user counts etc.) for Grafana (BusinessMetricsService).
    # PutMetricData has no resource-level ARN; the namespace condition scopes it.
    actions   = ["cloudwatch:PutMetricData"]
    resources = ["*"]
    condition {
      test     = "StringEquals"
      variable = "cloudwatch:namespace"
      values   = [local.business_metrics_namespace]
    }
  }
  dynamic "statement" {
    # Only once a sender is configured; limited to the verified sending
    # identity and the approved From addresses. The API task has no SES access.
    for_each = local.ses_enabled && length([for address in [var.ses_from_email, var.ses_support_from_email, var.ses_promotion_from_email] : address if address != ""]) > 0 ? [1] : []
    content {
      actions = ["ses:SendEmail"]
      # identity에 기본 설정 세트가 연결돼 있으면 SES가 설정 세트 권한도 함께 검사한다.
      resources = compact([
        local.ses_identity_arn,
        var.ses_configuration_set_name == null || var.ses_configuration_set_name == "" ? "" : "arn:${data.aws_partition.current.partition}:ses:${var.aws_region}:${data.aws_caller_identity.current.account_id}:configuration-set/${var.ses_configuration_set_name}",
      ])
      condition {
        test     = "StringEquals"
        variable = "ses:FromAddress"
        values   = [for address in [var.ses_from_email, var.ses_support_from_email, var.ses_promotion_from_email] : address if address != ""]
      }
    }
  }

  lifecycle {
    precondition {
      condition = alltrue([
        for address in [var.ses_from_email, var.ses_support_from_email, var.ses_promotion_from_email] :
        address == "" || (local.ses_enabled && endswith(address, "@${var.ses_domain}"))
      ])
      error_message = "Configured SES sender addresses require ses_domain to be set to the sender's domain."
    }
  }
}

resource "aws_iam_role_policy" "worker_task" {
  name   = "worker-sqs-private-files"
  role   = aws_iam_role.worker_task.id
  policy = data.aws_iam_policy_document.worker_task.json
}

resource "aws_iam_role" "db_admin_task" {
  count              = var.enable_db_admin ? 1 : 0
  name               = "${local.name_prefix}-db-admin-task"
  assume_role_policy = data.aws_iam_policy_document.task_assume_role.json
}

data "aws_iam_policy_document" "db_admin_task" {
  count = var.enable_db_admin ? 1 : 0
  statement {
    # ECS Exec uses the SSM message channel. No Secrets Manager, S3, or other
    # application permissions are needed by the psql container.
    actions = [
      "ssmmessages:CreateControlChannel",
      "ssmmessages:CreateDataChannel",
      "ssmmessages:OpenControlChannel",
      "ssmmessages:OpenDataChannel",
    ]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "db_admin_task" {
  count  = var.enable_db_admin ? 1 : 0
  name   = "ecs-exec-ssm-messages"
  role   = aws_iam_role.db_admin_task[0].id
  policy = data.aws_iam_policy_document.db_admin_task[0].json
}

# One-off migration task role: no AWS API calls happen inside the container
# (Drizzle connects to Postgres over the network using DATABASE_URL), so this
# role carries no inline policy beyond the assume-role trust relationship.
resource "aws_iam_role" "migrate_task" {
  name               = "${local.name_prefix}-migrate-task"
  assume_role_policy = data.aws_iam_policy_document.task_assume_role.json
}

resource "aws_lb" "api" {
  name               = "${local.name_prefix}-api"
  load_balancer_type = "application"
  internal           = false
  security_groups    = [aws_security_group.alb.id]
  subnets            = values(aws_subnet.public)[*].id
}

resource "aws_lb_target_group" "api" {
  name        = "${local.name_prefix}-api"
  port        = 3001
  protocol    = "HTTP"
  target_type = "ip"
  vpc_id      = aws_vpc.this.id
  health_check {
    path    = "/health"
    matcher = "200"
  }
}

resource "aws_acm_certificate" "api" {
  domain_name       = var.api_domain_name
  validation_method = "DNS"
}

resource "aws_route53_record" "certificate" {
  for_each = { for dvo in aws_acm_certificate.api.domain_validation_options : dvo.domain_name => dvo }
  zone_id  = var.hosted_zone_id
  name     = each.value.resource_record_name
  type     = each.value.resource_record_type
  records  = [each.value.resource_record_value]
  ttl      = 60
}

resource "aws_route53_record" "api" {
  zone_id = var.hosted_zone_id
  name    = var.api_domain_name
  type    = "A"
  alias {
    name                   = aws_lb.api.dns_name
    zone_id                = aws_lb.api.zone_id
    evaluate_target_health = true
  }
}

# Pre-stage a certificate for a hostname another stack still serves, so the later
# traffic cutover is only a DNS change. ACM validation CNAMEs are identical per
# account and domain, so the existing record is reused (allow_overwrite).
resource "aws_acm_certificate" "api_alternate" {
  count             = var.api_alternate_domain_name != "" ? 1 : 0
  domain_name       = var.api_alternate_domain_name
  validation_method = "DNS"
  lifecycle { create_before_destroy = true }
}

resource "aws_route53_record" "certificate_alternate" {
  count           = var.api_alternate_domain_name != "" ? 1 : 0
  allow_overwrite = true
  zone_id         = var.hosted_zone_id
  name            = tolist(aws_acm_certificate.api_alternate[0].domain_validation_options)[0].resource_record_name
  type            = tolist(aws_acm_certificate.api_alternate[0].domain_validation_options)[0].resource_record_type
  records         = [tolist(aws_acm_certificate.api_alternate[0].domain_validation_options)[0].resource_record_value]
  ttl             = 60
}

resource "aws_acm_certificate_validation" "api_alternate" {
  count                   = var.api_alternate_domain_name != "" ? 1 : 0
  certificate_arn         = aws_acm_certificate.api_alternate[0].arn
  validation_record_fqdns = [aws_route53_record.certificate_alternate[0].fqdn]
}

resource "aws_lb_listener_certificate" "api_alternate" {
  count           = var.api_alternate_domain_name != "" ? 1 : 0
  listener_arn    = aws_lb_listener.https.arn
  certificate_arn = aws_acm_certificate_validation.api_alternate[0].certificate_arn
}

# The cutover: UPSERTs the alternate hostname onto this stack's load balancer.
resource "aws_route53_record" "api_alternate" {
  count           = var.api_alternate_domain_cutover ? 1 : 0
  allow_overwrite = true
  zone_id         = var.hosted_zone_id
  name            = var.api_alternate_domain_name
  type            = "A"
  alias {
    name                   = aws_lb.api.dns_name
    zone_id                = aws_lb.api.zone_id
    evaluate_target_health = true
  }
}

resource "aws_acm_certificate_validation" "api" {
  certificate_arn         = aws_acm_certificate.api.arn
  validation_record_fqdns = values(aws_route53_record.certificate)[*].fqdn
}

resource "aws_lb_listener" "https" {
  load_balancer_arn = aws_lb.api.arn
  port              = 443
  protocol          = "HTTPS"
  certificate_arn   = aws_acm_certificate_validation.api.certificate_arn
  # 미지정 시 기본값(ELBSecurityPolicy-2016-08)이 TLS 1.0/1.1까지 허용한다 — TLS 1.2/1.3 전용 정책을 명시한다.
  ssl_policy = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }
}

locals {
  secret_keys = ["DATABASE_URL", "JWT_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI", "NAVER_CLIENT_ID", "NAVER_CLIENT_SECRET", "NAVER_REDIRECT_URI", "KAKAO_CLIENT_ID", "KAKAO_CLIENT_SECRET", "KAKAO_REDIRECT_URI", "TOSS_SECRET_KEY", "TOSS_WEBHOOK_ALLOWED_IPS", "NAVERPAY_CLIENT_ID", "NAVERPAY_CLIENT_SECRET", "NAVERPAY_CHAIN_ID", "KCP_SITE_CD", "KCP_CERT_INFO", "KCP_PRIVATE_KEY", "KCP_PRIVATE_KEY_PASSWORD", "KCP_MOBILE_RETURN_URL", "NTS_API_KEY", "SOLAPI_API_KEY", "SOLAPI_API_SECRET", "KAKAO_CHANNEL_PF_ID", "ALIMTALK_TEMPLATE_IDS", "KAKAO_LOGIN_SCOPE"]
  # RDS rotates its managed master password weekly and cannot be told not to. The
  # password changes about a minute before the secret event fires, so even
  # restarting tasks on that event leaves an outage. API and worker therefore log
  # in as app_db_user, whose password lives in the app secret and never rotates;
  # the migrate task (master credentials, read fresh at start-up) creates the role
  # and syncs its password on every deploy (server/src/db/app-role.ts).
  # DATABASE_URL only supplies host/db (server/src/config/database-url.ts).
  app_db_user          = "semochal_app"
  app_db_password_from = "${aws_secretsmanager_secret.app.arn}:APP_DATABASE_PASSWORD::"
  db_master_secret_arn = aws_db_instance.postgres.master_user_secret[0].secret_arn
  app_secrets = concat(
    [for key in local.secret_keys : { name = key, valueFrom = "${aws_secretsmanager_secret.app.arn}:${key}::" }],
    [{ name = "DATABASE_PASSWORD", valueFrom = local.app_db_password_from }],
  )
  common_environment = [
    { name = "DATABASE_USERNAME", value = local.app_db_user },
    { name = "NODE_ENV", value = "production" }, { name = "AWS_REGION", value = var.aws_region },
    { name = "DATABASE_SSL_CA_PATH", value = "/app/certs/global-bundle.pem" },
    { name = "KCP_PRODUCTION", value = "false" },
    # 새 결제 시작 스위치(payments-enabled.ts). 토스 테스트 키 상태에서는 운영 승인이 usesLiveTossKey로 막혀 청구가 없다.
    { name = "PAYMENTS_ENABLED", value = var.payments_enabled },
    { name = "S3_PUBLIC_BUCKET", value = aws_s3_bucket.public.id }, { name = "S3_PRIVATE_BUCKET", value = aws_s3_bucket.private.id },
    { name = "SQS_EMAILS_QUEUE_URL", value = aws_sqs_queue.emails.url }, { name = "SES_FROM_EMAIL", value = var.ses_from_email }, { name = "FRONTEND_ORIGIN", value = var.frontend_origin },
    { name = "SQS_INBOUND_EMAILS_QUEUE_URL", value = aws_sqs_queue.inbound_emails.url },
    { name = "API_PUBLIC_URL", value = "https://${var.api_domain_name}" },
    { name = "PUBLIC_ASSETS_BASE_URL", value = "https://${aws_cloudfront_distribution.public.domain_name}" }
  ]
  # No REDIS_URL: with a single API task the server's in-memory throttler store
  # is equivalent. Add a shared store before scaling the API beyond one task
  # (issue #569).
  api_environment = local.common_environment
  worker_environment = concat(local.common_environment, [
    { name = "SES_SUPPORT_FROM_EMAIL", value = var.ses_support_from_email },
    { name = "SES_PROMOTION_FROM_EMAIL", value = var.ses_promotion_from_email },
    { name = "PROMOTION_SHEET_CSV_URL", value = var.promotion_sheet_csv_url },
    { name = "VERIFICATION_DOCUMENT_RETENTION_DAYS", value = tostring(var.business_document_retention_days) },
    { name = "VERIFICATION_DOCUMENT_MAX_RETENTION_DAYS", value = tostring(var.business_document_max_retention_days) },
    { name = "BUSINESS_METRICS_NAMESPACE", value = local.business_metrics_namespace }
  ])
  # The migration task only needs DB credentials, not the full application
  # secret set (Toss/NTS/OAuth keys are irrelevant to `drizzle-orm` migrate).
  migrate_secrets = [
    { name = "DATABASE_URL", valueFrom = "${aws_secretsmanager_secret.app.arn}:DATABASE_URL::" },
    { name = "DATABASE_USERNAME", valueFrom = "${local.db_master_secret_arn}:username::" },
    { name = "DATABASE_PASSWORD", valueFrom = "${local.db_master_secret_arn}:password::" },
    { name = "APP_DATABASE_PASSWORD", valueFrom = local.app_db_password_from },
  ]
}

resource "aws_ecs_task_definition" "api" {
  family                   = "${local.name_prefix}-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 256
  memory                   = 512
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.api_task.arn
  container_definitions    = jsonencode([{ name = "api", image = var.api_image != "" ? var.api_image : "public.ecr.aws/docker/library/busybox:latest", essential = true, portMappings = [{ containerPort = 3001 }], environment = local.api_environment, secrets = local.app_secrets, logConfiguration = { logDriver = "awslogs", options = { awslogs-group = aws_cloudwatch_log_group.api.name, awslogs-region = var.aws_region, awslogs-stream-prefix = "api" } } }])
}

resource "aws_ecs_task_definition" "worker" {
  family                   = "${local.name_prefix}-worker"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 256
  memory                   = 512
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.worker_task.arn
  container_definitions    = jsonencode([{ name = "worker", image = var.worker_image != "" ? var.worker_image : "public.ecr.aws/docker/library/busybox:latest", essential = true, environment = local.worker_environment, secrets = local.app_secrets, logConfiguration = { logDriver = "awslogs", options = { awslogs-group = aws_cloudwatch_log_group.worker.name, awslogs-region = var.aws_region, awslogs-stream-prefix = "worker" } } }])
}

# One-off DB migration task. Reuses the API image (same server/ source,
# server/src/migrate.ts is built into the same dist/) with the CMD overridden
# to apply pending Drizzle migrations and exit. Never run as an
# aws_ecs_service — operators launch it on demand with `aws ecs run-task`
# after pushing api_image and before enable_runtime=true (infra/README.md
# step 5) so the schema exists before API/worker queries hit it.
resource "aws_ecs_task_definition" "migrate" {
  family                   = "${local.name_prefix}-migrate"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 256
  memory                   = 512
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.migrate_task.arn
  container_definitions = jsonencode([{
    name        = "migrate"
    image       = var.api_image != "" ? var.api_image : "public.ecr.aws/docker/library/busybox:latest"
    essential   = true
    command     = ["node", "dist/migrate.js"]
    environment = [{ name = "NODE_ENV", value = "production" }, { name = "DATABASE_SSL_CA_PATH", value = "/app/certs/global-bundle.pem" }, { name = "APP_DATABASE_USERNAME", value = local.app_db_user }]
    secrets     = local.migrate_secrets
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.migrate.name
        awslogs-region        = var.aws_region
        awslogs-stream-prefix = "migrate"
      }
    }
  }])
}

# On-demand database administration task. This is intentionally a task
# definition only: operators launch it with `aws ecs run-task --enable-execute-command`
# when they need psql access and stop it afterwards.
resource "aws_ecs_task_definition" "db_admin" {
  count                    = var.enable_db_admin ? 1 : 0
  family                   = "${local.name_prefix}-db-admin"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 256
  memory                   = 512
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.db_admin_task[0].arn
  container_definitions = jsonencode([{
    name      = "db-admin"
    image     = "postgres:16-bookworm"
    essential = true
    command   = ["sleep", "infinity"]
    secrets   = local.migrate_secrets
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.db_admin[0].name
        awslogs-region        = var.aws_region
        awslogs-stream-prefix = "db-admin"
      }
    }
  }])
}

resource "aws_ecs_service" "api" {
  name            = "api"
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.api.arn
  desired_count   = var.enable_runtime ? var.api_desired_count : 0
  launch_type     = "FARGATE"
  network_configuration {
    subnets          = [aws_subnet.public["0"].id]
    security_groups  = [aws_security_group.api_task.id]
    assign_public_ip = true
  }
  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = 3001
  }
  depends_on = [aws_lb_listener.https]
  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }
  lifecycle {
    # External deployment tooling owns the deployed revision and runtime scale.
    # ECS Exec is intentionally left untouched by Terraform changes.
    ignore_changes = [task_definition, desired_count, enable_execute_command]
    precondition {
      condition     = !var.enable_runtime || var.api_desired_count == 0 || can(regex("@sha256:[0-9a-f]{64}$", var.api_image))
      error_message = "When the API runtime is enabled, api_image must be an immutable ECR digest."
    }
  }
}

resource "aws_ecs_service" "worker" {
  name            = "worker"
  cluster         = aws_ecs_cluster.this.id
  task_definition = aws_ecs_task_definition.worker.arn
  desired_count   = var.enable_runtime ? var.worker_desired_count : 0
  launch_type     = "FARGATE"
  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }
  network_configuration {
    subnets          = [aws_subnet.public["0"].id]
    security_groups  = [aws_security_group.worker_task.id]
    assign_public_ip = true
  }
  lifecycle {
    ignore_changes = [task_definition, desired_count]
    precondition {
      condition     = !var.enable_runtime || var.worker_desired_count == 0 || can(regex("@sha256:[0-9a-f]{64}$", var.worker_image))
      error_message = "When the worker runtime is enabled, worker_image must be an immutable ECR digest."
    }
  }
}
