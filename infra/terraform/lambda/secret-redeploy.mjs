// 앱 시크릿 값 변경과 RDS 관리형 마스터 시크릿의 7일 자동 교체(DATABASE_PASSWORD) 모두
// 태스크가 새 값을 읽도록 재시작해야 한다.
function isWatchedSecret(event, env) {
  return [
    [env.APP_SECRET_NAME, env.APP_SECRET_ARN],
    [env.DB_SECRET_NAME, env.DB_SECRET_ARN],
  ].some(
    ([name, arn]) =>
      Boolean(name && arn) && event?.detail?.name === name && event?.resources?.includes(arn),
  );
}

function changesCurrentValue(event) {
  return (
    event?.['detail-type'] === 'Secret Label Updated' &&
    event?.detail?.labelUpdated === 'AWSCURRENT'
  );
}

export function createHandler({ requestDeployment, logger = console, env = process.env }) {
  return async function handleSecretChange(event) {
    if (!isWatchedSecret(event, env) || !changesCurrentValue(event)) {
      logger.info('Ignored a non-value or unwatched-secret event.');
      return;
    }

    await Promise.all(
      [env.API_SERVICE, env.WORKER_SERVICE].map((service) =>
        requestDeployment(env.ECS_CLUSTER, service),
      ),
    );
    logger.info('Requested new deployments for the API and worker services.');
  };
}

export function createAwsRequestDeployment({ send, UpdateServiceCommand }) {
  return (cluster, service) =>
    send(new UpdateServiceCommand({ cluster, service, forceNewDeployment: true }));
}

export async function handler(event) {
  // AWS Lambda Node.js runtimes include AWS SDK for JavaScript v3. Keeping the
  // import here allows the event-routing logic to be unit-tested without a
  // packaged SDK or access to the secret value.
  const { ECSClient, UpdateServiceCommand } = await import('@aws-sdk/client-ecs');
  const ecs = new ECSClient({});
  return createHandler({
    requestDeployment: createAwsRequestDeployment({
      send: (command) => ecs.send(command),
      UpdateServiceCommand,
    }),
  })(event);
}
