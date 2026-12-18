/** '# 게임'처럼 #과 글자 사이를 띄워 저장한 예전 주제를 '#게임'으로 맞춘다. */
export const normalizeTopic = (topic: string) => topic.replace(/^#\s+/, '#');
