const userTimestamps = new Map<string, number[]>();

export function checkChatRateLimit(userId: string, maxMessages = 5, windowMs = 10_000): boolean {
  const now = Date.now();
  const existing = userTimestamps.get(userId) ?? [];
  const recent = existing.filter((ts) => now - ts < windowMs);

  if (recent.length >= maxMessages) {
    userTimestamps.set(userId, recent);
    return false;
  }

  recent.push(now);
  userTimestamps.set(userId, recent);
  return true;
}
