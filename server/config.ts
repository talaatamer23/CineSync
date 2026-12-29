export function getSocketPort(env: Readonly<Record<string, string | undefined>>): number {
  return Number(env.SOCKET_PORT || env.PORT || 3001);
}
