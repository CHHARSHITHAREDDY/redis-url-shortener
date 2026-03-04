export function encodeBase62(num) {
  const chars =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

  let shortUrl = "";

  while (num > 0) {
    shortUrl = chars[num % 62] + shortUrl;
    num = Math.floor(num / 62);
  }

  return shortUrl;
}