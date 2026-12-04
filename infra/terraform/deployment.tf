data "aws_caller_identity" "current" {}
data "aws_partition" "current" {}

data "tls_certificate" "github_actions" {
  url = "https://token.actions.githubusercontent.com"
}

locals {
  ecs_service_arn_prefix = "arn:${data.aws_partition.current.partition}:ecs:${var.aws_region}:${data.aws_caller_identity.current.account_id}:service/${aws_ecs_cluster.this.name}"
  api_service_arn        = "${local.ecs_service_arn_prefix}/${aws_ecs_service.api.name}"
  worker_service_arn     = "${local.ecs_service_arn_prefix}/${aws_ecs_service.worker.name}"
}

# One OIDC provider per URL per AWS account: only the stack with
# manage_shared_resources=true creates it; the others look it up.
resource "aws_iam_openid_connect_provider" "github_actions" {
  count           = var.manage_shared_resources ? 1 : 0
  url             = "https://token.actions.githubusercontent.com"
  client_id_list  = ["sts.amazonaws.com"]
  thumbprint_list = [data.tls_certificate.github_actions.certificates[0].sha1_fingerprint]
}

moved {
  from = aws_iam_openid_connect_provider.github_actions
  to   = aws_iam_openid_connect_provider.github_actions[0]
}

data "aws_iam_openid_connect_provider" "github_actions" {
  count = var.manage_shared_resources ? 0 : 1
  url   = "https://token.actions.githubusercontent.com"
}

locals {
  github_oidc_provider_arn = var.manage_shared_resources ? aws_iam_openid_connect_provider.github_actions[0].arn : data.aws_iam_openid_connect_provider.github_actions[0].arn
  # staging keeps its existing trust (including the legacy Production subject);
  # production trusts only the approval-gated Production GitHub Environment.
  github_deploy_subjects = var.environment == "production" ? [
    "repo:miceplans@297952556/demochal@1361046246:environment:Production",
    ] : [
    "repo:miceplans@297952556/demochal@1361046246:environment:staging",
    "repo:miceplans@297952556/demochal@1361046246:environment:Production",
  ]
}

data "aws_iam_policy_document" "github_actions_assume_role" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [local.github_oidc_provider_arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    # The staging GitHub Environment must be restricted to main. Its
    # GitHub uses immutable repository IDs for this repository's OIDC subject.
    # Keep the trust environment-scoped and exact rather than adding a legacy
    # or branch-wide fallback.
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      # TODO: remove the legacy Production subject once the staging Environment
      # deploy has succeeded (issue #863).
      values = local.github_deploy_subjects
    }
  }
}

resource "aws_iam_role" "github_actions_deploy" {
  name               = "${local.name_prefix}-github-deploy"
  assume_role_policy = data.aws_iam_policy_document.github_actions_assume_role.json
}

data "aws_iam_policy_document" "github_actions_deploy" {
  statement {
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }
  statement {
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:CompleteLayerUpload",
      "ecr:InitiateLayerUpload",
      "ecr:PutImage",
      "ecr:UploadLayerPart",
    ]
    resources = [aws_ecr_repository.api.arn, aws_ecr_repository.worker.arn]
  }
  statement {
    actions   = ["ecr:BatchGetImage", "ecr:DescribeImages"]
    resources = [aws_ecr_repository.api.arn, aws_ecr_repository.worker.arn]
  }
  statement {
    actions   = ["ecs:DescribeServices", "ecs:DescribeTaskDefinition", "ecs:DescribeTasks"]
    resources = ["*"]
  }
  statement {
    actions   = ["ecs:RegisterTaskDefinition"]
    resources = ["*"]
  }
  statement {
    actions = ["iam:PassRole"]
    resources = [
      aws_iam_role.execution.arn,
      aws_iam_role.api_task.arn,
      aws_iam_role.worker_task.arn,
      aws_iam_role.migrate_task.arn,
    ]
    condition {
      test     = "StringEquals"
      variable = "iam:PassedToService"
      values   = ["ecs-tasks.amazonaws.com"]
    }
  }
  statement {
    actions   = ["ecs:UpdateService"]
    resources = [local.api_service_arn, local.worker_service_arn]
  }
  statement {
    actions   = ["ecs:RunTask"]
    resources = ["arn:${data.aws_partition.current.partition}:ecs:${var.aws_region}:${data.aws_caller_identity.current.account_id}:task-definition/${aws_ecs_task_definition.migrate.family}:*"]
  }
}

resource "aws_iam_role_policy" "github_actions_deploy" {
  name   = "deploy-api-worker"
  role   = aws_iam_role.github_actions_deploy.id
  policy = data.aws_iam_policy_document.github_actions_deploy.json
}

locals {
  # RDS 관리형 시크릿 이름(rds!db-…)은 ARN의 secret: 뒤에서 6자리 랜덤 접미사를 뗀 값이다.
  db_master_secret_name = regex("secret:(.+)-[A-Za-z0-9]{6}$", local.db_master_secret_arn)[0]
}

resource "aws_cloudwatch_log_group" "secret_redeploy" {
  name              = "/aws/lambda/${local.name_prefix}-secret-redeploy"
  retention_in_days = 7
}

data "aws_iam_policy_document" "secret_redeploy_assume_role" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "secret_redeploy" {
  name               = "${local.name_prefix}-secret-redeploy"
  assume_role_policy = data.aws_iam_policy_document.secret_redeploy_assume_role.json
}

data "aws_iam_policy_document" "secret_redeploy" {
  statement {
    actions   = ["ecs:UpdateService"]
    resources = [local.api_service_arn, local.worker_service_arn]
  }
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.secret_redeploy.arn}:*"]
  }
}

resource "aws_iam_role_policy" "secret_redeploy" {
  name   = "force-new-deployment"
  role   = aws_iam_role.secret_redeploy.id
  policy = data.aws_iam_policy_document.secret_redeploy.json
}

data "archive_file" "secret_redeploy" {
  type        = "zip"
  source_file = "${path.module}/lambda/secret-redeploy.mjs"
  output_path = "${path.module}/lambda/secret-redeploy.zip"
}

resource "aws_lambda_function" "secret_redeploy" {
  function_name    = "${local.name_prefix}-secret-redeploy"
  role             = aws_iam_role.secret_redeploy.arn
  handler          = "secret-redeploy.handler"
  runtime          = "nodejs24.x"
  filename         = data.archive_file.secret_redeploy.output_path
  source_code_hash = data.archive_file.secret_redeploy.output_base64sha256
  timeout          = 30

  environment {
    variables = {
      ECS_CLUSTER     = aws_ecs_cluster.this.name
      API_SERVICE     = aws_ecs_service.api.name
      WORKER_SERVICE  = aws_ecs_service.worker.name
      APP_SECRET_ARN  = aws_secretsmanager_secret.app.arn
      APP_SECRET_NAME = aws_secretsmanager_secret.app.name
      DB_SECRET_ARN   = local.db_master_secret_arn
      DB_SECRET_NAME  = local.db_master_secret_name
    }
  }

  depends_on = [aws_cloudwatch_log_group.secret_redeploy]
}

resource "aws_cloudwatch_event_rule" "app_secret_value_changed" {
  name        = "${local.name_prefix}-app-secret-value-changed"
  description = "Restart API and worker when the active app secret or RDS master password changes."
  event_pattern = jsonencode({
    source        = ["aws.secretsmanager"]
    "detail-type" = ["Secret Label Updated"]
    resources     = [aws_secretsmanager_secret.app.arn, local.db_master_secret_arn]
    detail = {
      name         = [aws_secretsmanager_secret.app.name, local.db_master_secret_name]
      labelUpdated = ["AWSCURRENT"]
    }
  })
}

resource "aws_cloudwatch_event_target" "app_secret_value_changed" {
  rule = aws_cloudwatch_event_rule.app_secret_value_changed.name
  arn  = aws_lambda_function.secret_redeploy.arn
}

resource "aws_lambda_permission" "allow_eventbridge_secret_redeploy" {
  statement_id  = "AllowEventBridgeSecretValueChange"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.secret_redeploy.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.app_secret_value_changed.arn
}
